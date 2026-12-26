// El punch list desde un documento, con NOVA (CDE, migración 520).
//
// Hernán, 22/12/2026: «me envió un cliente unas observaciones del proyecto en
// un pdf, yo tengo otro con las mías… me gustaría subir documentos, que NOVA
// los organice y de ahí fechas y acuerdos las organizo manualmente… es para no
// ingresar todo de manera manual». Y decidió: va en el punch list; es UNA sola
// lista («los dos listados se pueden unir, no es necesario que los dividas»); y
// el cliente la ve entera («las dos debe ver el cliente»).
//
// LEE NOVA, JUZGA EL CÓDIGO. Lo que NOVA contesta no entra tal cual: una página
// que no se le mandó, un punto sin texto, dos observaciones del mismo documento
// dadas por la misma… todo eso lo frena el código, y eso es lo que se prueba
// acá. Un punto que se pierde es algo que no se arregla antes de entregar; uno
// que se junta mal, también.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import {
  SIN_520, CARPETA, TOPE_DE_ARCHIVO_MB, TOPE_DE_PAGINAS, esPdf, esFoto, porQueNoEntra, porQueNoSeLee, rutaDelDocumento, etiquetasDe, paginasDice,
  PAGINAS_POR_TANDA, TECHO_DE_LA_TANDA, entraEnLaTanda, PEDIDO_DE_LECTURA, contenidoDeLaTanda, interpretarLectura, ultimoLugar, paginasDicen,
  hayQueComparar, PEDIDO_DE_COMPARACION, renglonesParaComparar, interpretarComparacion, estabaRepetido, FILTROS, pasaElFiltro, resumenDelBorrador,
  fraseDelBorrador, fraseDeRepetidos, porLugar, deDondeSalio, pasarDice, documentoDice, FALTAS, leFaltaCompletar, loQueFaltaCompletar, arreglanDe,
} from "../src/modules/observaciones/entrega/reglasDeDocumentos.js";
import { numerosDeLaLista } from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { filasDeLaLista, celdasDeLaFila, COLUMNAS_DE_LA_MATRIZ } from "../src/modules/observaciones/entrega/filasDeEntrega.js";
import { TECHO_PEDIDO } from "../src/lib/imagenes.js";
import { acuerdosDe, numerosPorLista, conLoDelPunchList, conSusAcuerdos } from "../api/_acuerdosDeEntrega.js";
import { listasQueVe } from "../api/_entregaDelExterno.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const MB = 1024 * 1024;
const archivo = (name, type, size = 300000) => ({ name, type, size });

// ── Los documentos ──

test("Entran un PDF y una foto; un Word no, y se dice qué hacer con él", () => {
  assert.equal(porQueNoEntra(archivo("Observaciones.pdf", "application/pdf")), "");
  assert.equal(porQueNoEntra(archivo("IMG_2041.HEIC", "")), "");
  assert.equal(porQueNoEntra(archivo("foto", "image/jpeg")), "");
  // Un PDF que el teléfono manda sin decir su tipo se reconoce por el nombre.
  assert.equal(porQueNoEntra(archivo("lista final.PDF", "")), "");
  const word = porQueNoEntra(archivo("observaciones.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
  assert.match(word, /no es un PDF ni una foto/);
  assert.match(word, /guardalo como PDF/);
  assert.ok(esPdf({ nombre: "a.pdf" }) && !esFoto({ nombre: "a.pdf" }) && esFoto({ nombre: "a.JPG" }));
});

test("Un archivo vacío no entra, ni uno de más de 25 MB", () => {
  assert.match(porQueNoEntra(archivo("a.pdf", "application/pdf", 0)), /vacío/);
  assert.match(porQueNoEntra(null), /vacío/);
  assert.equal(TOPE_DE_ARCHIVO_MB, 25);
  assert.equal(porQueNoEntra(archivo("a.pdf", "application/pdf", 25 * MB)), "");
  assert.match(porQueNoEntra(archivo("a.pdf", "application/pdf", 25 * MB + 1)), /pesa más de 25 MB/);
});

test("Un documento de más de 60 páginas no se lee entero: se pide subirlo en partes", () => {
  assert.equal(TOPE_DE_PAGINAS, 60);
  assert.equal(porQueNoSeLee("a.pdf", 60), "");
  assert.match(porQueNoSeLee("a.pdf", 61), /61 páginas.*hasta 60.*en partes/);
  // Un PDF con clave no se puede abrir: no tiene páginas que contar.
  assert.match(porQueNoSeLee("a.pdf", 0), /con clave/);
});

test("Cada documento se llama por su lugar en la lista: «PDF 1», «Foto 2»", () => {
  // En el orden en que se subieron, vengan como vengan.
  assert.deepEqual(etiquetasDe([{ id: 9, nombre: "cuaderno.jpg" }, { id: 4, nombre: "cliente.pdf" }, { id: 12, nombre: "sin-extension" }]), { 4: "PDF 1", 9: "Foto 2", 12: "PDF 3" });
  assert.deepEqual(etiquetasDe([]), {});
  assert.deepEqual(etiquetasDe(null), {});
  assert.equal(paginasDice(1), "1 página");
  assert.equal(paginasDice(6), "6 páginas");
});

test("El documento se guarda en la carpeta de su lista, con un nombre que cualquier sistema acepta", () => {
  const ruta = rutaDelDocumento({ id: 6, lead_id: 15 }, "Observaciones del señor Pérez (final).pdf", 1700000000000, 2);
  assert.equal(ruta, "entrega/15/6/1700000000000-2-Observaciones_del_senor_Perez_final_.pdf");
  // Dos archivos del mismo nombre subidos juntos no se pisan: llevan su orden.
  assert.notEqual(rutaDelDocumento({ id: 6, lead_id: 15 }, "a.pdf", 5, 1), rutaDelDocumento({ id: 6, lead_id: 15 }, "a.pdf", 5, 2));
  assert.equal(CARPETA, "Punch list");
});

// ── Lo que se le manda a NOVA ──

test("Un pedido lleva pocas páginas y pesa menos de lo que el servidor acepta", () => {
  assert.equal(PAGINAS_POR_TANDA, 3);
  // El servidor corta en 4,5 MB; lib/imagenes.js lo redondea en 4,2 millones de letras. Acá queda lugar para el pedido.
  assert.ok(TECHO_DE_LA_TANDA < TECHO_PEDIDO);
  const tres = [{ letras: 1e5 }, { letras: 1e5 }, { letras: 1e5 }];
  assert.equal(entraEnLaTanda(tres.slice(0, 2), 1e5), true);
  assert.equal(entraEnLaTanda(tres, 1e5), false, "la cuarta página va en otro pedido");
  assert.equal(entraEnLaTanda([{ letras: 2e6 }], 1.5e6), false, "dos páginas pesadas no van juntas");
});

test("Una sola página siempre va, pese lo que pese: si no, no se leería nunca", () => {
  assert.equal(entraEnLaTanda([], 9e6), true);
});

test("Cada página viaja con su número adelante, para que NOVA diga de cuál salió cada observación", () => {
  const partes = contenidoDeLaTanda([{ pagina: 4, datos: "AAA", tipo: "image/jpeg" }, { pagina: 5, datos: "BBB" }], { documento: "cliente.pdf", lugarAnterior: " Cocina " });
  assert.deepEqual(partes.map(p => p.type), ["text", "image", "text", "image", "text"]);
  assert.equal(partes[0].text, "PÁGINA 4");
  assert.deepEqual(partes[1].source, { type: "base64", media_type: "image/jpeg", data: "AAA" });
  assert.equal(partes[2].text, "PÁGINA 5");
  assert.equal(partes[3].source.media_type, "image/jpeg");
  // Al final, de qué documento son y de dónde venía la página anterior.
  assert.match(partes[4].text, /Documento: «cliente\.pdf»\. Las observaciones de las páginas 4, 5, en JSON\./);
  assert.match(partes[4].text, /lugar «Cocina»/);
  // Sin lugar anterior, no se inventa uno.
  assert.doesNotMatch(contenidoDeLaTanda([{ pagina: 1, datos: "A" }], { documento: "x.pdf" })[2].text, /página anterior/);
});

test("A NOVA se le prohíbe inventar fechas, responsables, acuerdos y lugares", () => {
  assert.match(PEDIDO_DE_LECTURA, /NO inventes nada: ni fechas, ni responsables, ni acuerdos, ni lugares/);
  // Lo que el documento marca como resuelto no se pierde: llega marcado para revisar.
  assert.match(PEDIDO_DE_LECTURA, /ya resuelta.*ponela igual.*"dudoso": true/);
  // Y al comparar, ante la duda no junta.
  assert.match(PEDIDO_DE_COMPARACION, /Si dudás, NO las juntes/);
  assert.match(PEDIDO_DE_COMPARACION, /Dos del mismo documento, nunca/);
});

// ── Lo que se acepta de lo que contesta ──

const contesta = observaciones => JSON.stringify({ observaciones });

test("De cada observación se guardan el qué, el lugar, el detalle, la página y si quedó dudosa; nada más", () => {
  const r = interpretarLectura("```json\n" + contesta([
    { pagina: 2, titulo: "  Tomacorriente   sin tapa ", lugar: "Cocina", detalle: "Junto al mesón", fecha: "2027-01-15", responsable: "Luis", acuerdo: "lo paga el cliente" },
  ]) + "\n```", [1, 2, 3]);
  assert.equal(r.ilegible, false);
  assert.equal(r.cortado, false);
  // La fecha, el responsable y el acuerdo que NOVA haya puesto por su cuenta no entran.
  assert.deepEqual(r.puntos, [{ titulo: "Tomacorriente sin tapa", ubicacion: "Cocina", detalle: "Junto al mesón", pagina: 2, dudoso: false, duda: "" }]);
});

test("Una página que no se le mandó no existe: el punto queda sin página, salvo que se haya mandado una sola", () => {
  const varias = interpretarLectura(contesta([{ pagina: 99, titulo: "Entregar las llaves" }, { pagina: "2", titulo: "Limpiar vidrios" }, { titulo: "Sin página" }]), [1, 2]);
  assert.deepEqual(varias.puntos.map(p => p.pagina), [null, 2, null]);
  const una = interpretarLectura(contesta([{ pagina: 99, titulo: "Entregar las llaves" }, { titulo: "Sin página" }]), [4]);
  assert.deepEqual(una.puntos.map(p => p.pagina), [4, 4]);
});

test("Un punto sin texto no entra, y lo que no es un punto tampoco", () => {
  const r = interpretarLectura(contesta([{ pagina: 1, titulo: "   " }, null, "suelto", { pagina: 1, lugar: "Sala" }, { pagina: 1, titulo: "Fisura" }]), [1]);
  assert.deepEqual(r.puntos.map(p => p.titulo), ["Fisura"]);
});

test("Un título larguísimo se recorta en una palabra, y entero va al detalle: no se pierde nada", () => {
  const largo = "palabra ".repeat(60).trim();
  const [p] = interpretarLectura(contesta([{ pagina: 1, titulo: largo, detalle: "Y esto ya venía" }]), [1]).puntos;
  assert.ok(p.titulo.length <= 300);
  assert.ok(p.titulo.endsWith("palabra…"));
  assert.ok(p.detalle.startsWith(largo));
  assert.ok(p.detalle.endsWith("Y esto ya venía"));
});

test("Las comillas de las pulgadas sin escapar no rompen la lectura", () => {
  const r = interpretarLectura('{"observaciones":[{"pagina":2,"titulo":"Cambiar el tubo de 3/4" de la cocina","lugar":"Cocina"}]}', [2]);
  assert.equal(r.ilegible, false);
  assert.equal(r.puntos[0].titulo, 'Cambiar el tubo de 3/4" de la cocina');
});

test("Si la respuesta llegó cortada, se sabe, y lo que llegó entero no se tira", () => {
  const r = interpretarLectura('{"observaciones":[{"pagina":1,"titulo":"Uno","lugar":"Sala"},{"pagina":1,"titulo":"Dos","lug', [1, 2]);
  assert.equal(r.cortado, true);
  assert.equal(r.ilegible, false);
  assert.deepEqual(r.puntos.map(p => p.titulo), ["Uno"]);
});

test("Lo que no es el JSON pedido es ilegible; un documento sin observaciones, no", () => {
  assert.equal(interpretarLectura("Perdón, no puedo leer esta página.", [3]).ilegible, true);
  assert.equal(interpretarLectura("", [3]).ilegible, true);
  assert.equal(interpretarLectura('{"otra_cosa":[]}', [3]).ilegible, true);
  assert.deepEqual(interpretarLectura('{"observaciones":[]}', [3]), { puntos: [], cortado: false, ilegible: false });
});

test("La duda se guarda solo si el punto viene marcado como dudoso", () => {
  const r = interpretarLectura(contesta([
    { pagina: 1, titulo: "Mancha de humedad", dudoso: true, duda: "La letra está borrosa" },
    { pagina: 1, titulo: "Fisura", duda: "esto no cuenta" },
    { pagina: 1, titulo: "Zócalo", dudoso: "true" },
  ]), [1]);
  assert.deepEqual(r.puntos.map(p => [p.dudoso, p.duda]), [[true, "La letra está borrosa"], [false, ""], [true, ""]]);
});

test("A la página siguiente se le dice de qué lugar venía la anterior", () => {
  assert.equal(ultimoLugar([{ ubicacion: "Sala" }, { ubicacion: " Cocina " }, { ubicacion: "" }]), "Cocina");
  assert.equal(ultimoLugar([]), "");
});

test("Las páginas que no se pudieron leer se dicen de corrido", () => {
  assert.equal(paginasDicen([]), "");
  assert.equal(paginasDicen([3]), "la página 3");
  assert.equal(paginasDicen([5, 2]), "las páginas 2 y 5");
  assert.equal(paginasDicen([7, 2, 5, 5]), "las páginas 2, 5 y 7");
});

// ── Lo que está en más de un documento ──

// Como quedan en el borrador: cada una con de dónde salió.
const leida = (id, documento, titulo, extra = {}) => ({ id, orden: id, titulo, ubicacion: "Sala", fuentes: [{ documento_id: documento, pagina: 1 }], comparado: false, incluido: true, ...extra });

test("Se compara solo si hay algo sin comparar y lo leído viene de más de un documento", () => {
  assert.equal(hayQueComparar([leida(1, 10, "Fisura"), leida(2, 10, "Zócalo")]), false, "un solo documento");
  assert.equal(hayQueComparar([leida(1, 10, "Fisura"), leida(2, 20, "Fisura en la pared")]), true);
  assert.equal(hayQueComparar([leida(1, 10, "Fisura", { comparado: true }), leida(2, 20, "Fisura", { comparado: true })]), false, "ya estaba comparado");
  assert.equal(hayQueComparar([]), false);
});

test("A NOVA se le dice de qué documento es cada renglón", () => {
  const texto = renglonesParaComparar([leida(1, 10, "Fisura"), leida(2, 20, "Zócalo  suelto", { ubicacion: "" })], { 10: "PDF 1", 20: "PDF 2" });
  assert.equal(texto, "[1] (PDF 1) Sala | Fisura\n[2] (PDF 2) sin lugar | Zócalo suelto");
});

test("Dos observaciones del MISMO documento nunca se juntan: quien lo escribió las puso dos veces", () => {
  const filas = [leida(1, 10, "Fisura en la sala"), leida(2, 10, "Fisura junto a la ventana"), leida(3, 20, "Fisura")];
  // NOVA dice que las tres son la misma: se juntan la primera del cliente y la de la oficina; la otra del cliente queda.
  assert.deepEqual(interpretarComparacion('{"iguales":[[1,2,3]]}', filas).juntar, [{ queda: 1, seVan: [3] }]);
  // Y si solo nombra las dos del mismo documento, no se junta nada.
  assert.deepEqual(interpretarComparacion('{"iguales":[[1,2]]}', filas).juntar, []);
});

test("Un punto que NOVA inventa no entra, y un grupo de uno no es un grupo", () => {
  const filas = [leida(1, 10, "Fisura"), leida(2, 20, "Vidrios")];
  assert.deepEqual(interpretarComparacion('{"iguales":[[999,2],[1]]}', filas), { juntar: [], ilegible: false });
});

test("Cada punto se junta una sola vez, aunque NOVA lo ponga en dos grupos", () => {
  const filas = [leida(1, 10, "Fisura"), leida(2, 20, "Fisura"), leida(3, 30, "Fisura")];
  assert.deepEqual(interpretarComparacion('{"iguales":[[1,2],[2,3]]}', filas).juntar, [{ queda: 1, seVan: [2] }]);
});

test("Queda el primero en el orden del documento, y los demás se le suman", () => {
  const filas = [leida(7, 20, "Humedad en el tumbado", { orden: 16 }), leida(5, 10, "Mancha de humedad", { orden: 7 }), leida(9, 30, "Humedad", { orden: 20 })];
  assert.deepEqual(interpretarComparacion('{"iguales":[["7","5",9]]}', filas).juntar, [{ queda: 5, seVan: [7, 9] }]);
});

test("Lo que ya se comparó no se vuelve a juntar: si alguien separó dos, no se le juntan de nuevo", () => {
  const separadas = [leida(1, 10, "Tomacorriente sin tapa", { comparado: true }), leida(2, 20, "Falta la tapa del tomacorriente", { comparado: true })];
  assert.deepEqual(interpretarComparacion('{"iguales":[[1,2]]}', separadas).juntar, []);
  // Pero un documento nuevo sí se compara contra lo que ya estaba.
  const conNuevo = [...separadas.slice(0, 1), leida(3, 30, "Tomacorriente")];
  assert.deepEqual(interpretarComparacion('{"iguales":[[1,3]]}', conNuevo).juntar, [{ queda: 1, seVan: [3] }]);
});

test("Si NOVA no contesta lo pedido al comparar, no se junta nada y se sabe", () => {
  assert.deepEqual(interpretarComparacion("No encuentro repetidas.", [leida(1, 10, "a"), leida(2, 20, "a")]), { juntar: [], ilegible: true });
  assert.deepEqual(interpretarComparacion('{"iguales":[]}', [leida(1, 10, "a")]), { juntar: [], ilegible: false });
});

// ── El borrador ──

// Dos documentos (10: seis páginas; 20: cuatro), 31 observaciones que quedaron en 27 puntos: las cuentas del dibujo que vio Hernán.
const BORRADOR = [
  ...Array.from({ length: 4 }, (_, i) => leida(i + 1, 10, `Repetida ${i + 1}`, { fuentes: [{ documento_id: 10, pagina: 2 }, { documento_id: 20, pagina: 1 }] })),
  ...Array.from({ length: 20 }, (_, i) => leida(i + 5, i % 2 ? 10 : 20, `Punto ${i + 5}`)),
  leida(25, 10, "Sin lugar 1", { ubicacion: "" }), leida(26, 10, "Sin lugar 2", { ubicacion: "  " }), leida(27, 20, "Sin lugar 3", { ubicacion: null, dudoso: true }),
];
const DOCUMENTOS = [{ id: 10, nombre: "cliente.pdf", paginas: 6 }, { id: 20, nombre: "oficina.pdf", paginas: 4 }, { id: 30, nombre: "sin-leer.pdf", paginas: 9 }];

test("Las cuentas del borrador salen de lo guardado: documentos, páginas, observaciones y puntos", () => {
  const r = resumenDelBorrador(BORRADOR, DOCUMENTOS);
  // El documento que todavía no se leyó no suma páginas.
  assert.deepEqual({ documentos: r.documentos, paginas: r.paginas, observaciones: r.observaciones, puntos: r.puntos, marcados: r.marcados }, { documentos: 2, paginas: 10, observaciones: 31, puntos: 27, marcados: 27 });
  assert.deepEqual(r.porFiltro, { todos: 27, repetidos: 4, revisar: 1, sinLugar: 3 });
  assert.equal(fraseDelBorrador(r), "2 documentos · 10 páginas · 31 observaciones → 27 puntos");
  assert.equal(fraseDeRepetidos(r), "4 estaban en los dos documentos: quedaron una sola vez.");
});

test("Sin repetidos no se habla de observaciones y puntos como si fueran dos cuentas", () => {
  const r = resumenDelBorrador([leida(1, 10, "a"), leida(2, 10, "b", { incluido: false })], DOCUMENTOS);
  assert.equal(fraseDelBorrador(r), "1 documento · 6 páginas · 2 puntos");
  assert.equal(fraseDeRepetidos(r), "");
  // Lo que se quitó a mano sigue en el borrador, pero no pasa.
  assert.equal(r.marcados, 1);
  assert.equal(fraseDelBorrador(resumenDelBorrador([], DOCUMENTOS)), "");
});

test("Con tres documentos no se dice «los dos»", () => {
  const una = leida(1, 10, "a", { fuentes: [{ documento_id: 10, pagina: 1 }, { documento_id: 20, pagina: 1 }] });
  const r = resumenDelBorrador([una, leida(2, 30, "b")], DOCUMENTOS);
  assert.equal(fraseDeRepetidos(r), "1 estaba en más de un documento: quedó una sola vez.");
});

test("Los filtros del borrador: repetidos, para revisar y sin lugar", () => {
  assert.deepEqual(FILTROS.map(f => f.id), ["todos", "repetidos", "revisar", "sinLugar"]);
  assert.equal(estabaRepetido(BORRADOR[0]), true);
  assert.equal(estabaRepetido(BORRADOR[5]), false);
  assert.equal(pasaElFiltro(BORRADOR[26], "revisar"), true);
  assert.equal(pasaElFiltro(BORRADOR[25], "sinLugar"), true, "un lugar de puros espacios es no tener lugar");
  assert.equal(pasaElFiltro(BORRADOR[5], "sinLugar"), false);
  assert.equal(pasaElFiltro(BORRADOR[5], "todos"), true);
});

test("El borrador se agrupa por lugar con las palabras del documento, y lo que no dice dónde va al final", () => {
  const grupos = porLugar([
    leida(1, 10, "a", { ubicacion: "" }), leida(2, 10, "b", { ubicacion: "Sala" }), leida(3, 20, "c", { ubicacion: "COCINA" }),
    leida(4, 20, "d", { ubicacion: " sala " }), leida(5, 20, "e", { ubicacion: "Cocína" }), leida(6, 20, "f", { ubicacion: null }),
  ]);
  // «Sala» y « sala » son el mismo lugar; «COCINA» y «Cocína» también. Se muestra como vino escrito la primera vez.
  assert.deepEqual(grupos.map(g => [g.lugar, g.filas.map(f => f.id)]), [["Sala", [2, 4]], ["COCINA", [3, 5]], ["", [1, 6]]]);
});

test("Cada punto dice de qué documento y página salió; un documento que ya no está en la lista no se nombra", () => {
  const etiquetas = { 10: "PDF 1", 20: "PDF 2" };
  assert.deepEqual(deDondeSalio([{ documento_id: 10, pagina: 2 }, { documento_id: 20, pagina: null }, { documento_id: 99, pagina: 1 }], etiquetas), [
    { documentoId: 10, pagina: 2, dice: "PDF 1 · pág. 2" }, { documentoId: 20, pagina: null, dice: "PDF 2" },
  ]);
  assert.deepEqual(deDondeSalio(null, etiquetas), []);
  assert.deepEqual(deDondeSalio([{ documento_id: 10, pagina: 2 }], {}), []);
});

test("El botón de pasar dice cuántos pasan, y cada documento dice cómo va", () => {
  assert.equal(pasarDice(1), "Pasar el punto al punch list");
  assert.equal(pasarDice(27), "Pasar los 27 puntos al punch list");
  assert.equal(documentoDice({ id: 30, paginas: 9, leido_at: null }, BORRADOR), "9 páginas · sin leer");
  assert.equal(documentoDice({ id: 10, paginas: 6, leido_at: "2026-12-22", paginas_sin_leer: [] }, [leida(1, 10, "a")]), "6 páginas · leído · 1 punto en el borrador");
  assert.equal(documentoDice({ id: 10, paginas: 6, leido_at: "2026-12-22", paginas_sin_leer: [3] }, []), "6 páginas · leído · no se pudo leer la página 3");
});

// ── La tabla para completar ──

test("En la matriz se ve qué le falta a cada punto: la fecha, la hora, quién lo arregla o el comentario", () => {
  const observaciones = [
    { id: 1, fecha_limite: "2027-01-15", responsable_externo: "Pinturas del Valle" },
    { id: 2, fecha_limite: null },
    { id: 3, fecha_limite: null, responsable_id: 5, responsable_nombre: "Luis Andrade" },
    { id: 4, fecha_limite: "2027-01-20" },
  ];
  const datos = { puntos: { 1: { acuerdo: "Se pinta la pared entera", hora_ingreso: "22:00:00" }, 2: { acuerdo: "   ", hora_salida: "17:00:00" }, 3: { acuerdo: null } }, responsables: { 4: [{ usuario_id: 6, nombre: "Ana Paredes" }] } };
  // En el orden de las columnas. «Sin comentario» es el «Sin acuerdo» de antes: el comentario de la matriz es el acuerdo con el cliente.
  // LA FICHA SENCILLA (Hernán, 23/12/2026: «Fecha de ingreso, fecha de terminación, con hora»): la fecha y la hora que faltan son las del
  // INGRESO. La terminación no tiene filtro —si nadie la escribe, la pone FOREMAN al marcar el punto terminado— y la realización ya no se pide.
  assert.deepEqual(FALTAS.map(f => [f.id, f.dice]), [["todos", "Todos"], ["sinFecha", "Sin fecha"], ["sinHorario", "Sin hora"], ["sinResponsable", "Sin responsable"], ["sinAcuerdo", "Sin comentario"]]);
  // Un acuerdo de puros espacios no es un acuerdo. La hora de salida ya no se pide: con esa sola, al punto 2 le sigue faltando la hora.
  assert.deepEqual(loQueFaltaCompletar(observaciones, datos), { todos: 4, sinAcuerdo: 3, sinFecha: 2, sinHorario: 3, sinResponsable: 1 });
  assert.equal(leFaltaCompletar(observaciones[0], "sinHorario", datos), false);
  assert.equal(leFaltaCompletar(observaciones[1], "sinHorario", datos), true);
  assert.equal(leFaltaCompletar(observaciones[1], "sinResponsable", datos), true);
  assert.equal(leFaltaCompletar(observaciones[3], "sinResponsable", datos), false);
  assert.equal(leFaltaCompletar(observaciones[0], "todos", datos), true);
});

test("Quién lo arregla: los del equipo y el contratista escrito a mano, cada uno en su casillero", () => {
  assert.deepEqual(arreglanDe({ id: 4, responsable_externo: "  Pinturas del  Valle " }, { 4: [{ usuario_id: 6, nombre: "Ana Paredes" }] }), { delEquipo: [{ id: 6, name: "Ana Paredes" }], externo: "Pinturas del Valle" });
  // El responsable de antes, anotado en la observación, sigue valiendo.
  assert.deepEqual(arreglanDe({ id: 3, responsable_id: 5, responsable_nombre: "Luis Andrade" }, {}), { delEquipo: [{ id: 5, name: "Luis Andrade" }], externo: "" });
  assert.deepEqual(arreglanDe({ id: 9 }, {}), { delEquipo: [], externo: "" });
});

// ── El PDF de la lista ──

test("El acuerdo va escrito en el PDF de la lista, en su columna: «Comentarios», como en la matriz de la pantalla", () => {
  const observaciones = [{ id: 7, titulo: "Fisura junto a la ventana", ubicacion: "Sala", estado: "abierta", fecha_limite: "2027-01-15" }, { id: 8, titulo: "Zócalo suelto", estado: "abierta" }];
  const [con, sin] = filasDeLaLista(observaciones, { puntos: { 7: { acuerdo: " Se resana y se pinta toda la pared " } } });
  assert.equal(con.acuerdo, "Se resana y se pinta toda la pared");
  assert.equal(sin.acuerdo, "");
  const columna = nombre => COLUMNAS_DE_LA_MATRIZ.indexOf(nombre);
  assert.equal(celdasDeLaFila(con)[columna("Lo solicitado")], "Fisura junto a la ventana\nDónde: Sala");
  assert.equal(celdasDeLaFila(con)[columna("Comentarios")], "Se resana y se pinta toda la pared");
  assert.equal(celdasDeLaFila(sin)[columna("Comentarios")], "");
  // Varios comentarios, uno por renglón (comentarios.js), salen todos en su columna.
  const [varios] = filasDeLaLista(observaciones, { puntos: { 7: { acuerdo: "23/12 Hernán: se resana\n24/12 Ana: ya está pintado" } } });
  assert.equal(celdasDeLaFila(varios)[columna("Comentarios")], "23/12 Hernán: se resana\n24/12 Ana: ya está pintado");
  // Sin los datos nuevos, el PDF sale como antes.
  assert.equal(filasDeLaLista(observaciones)[0].acuerdo, "");
});

// ── Lo que ve el cliente por su enlace, y el responsable externo por el suyo ──

const RECORRIDAS = [{ id: 3, tipo: "entrega" }, { id: 2, tipo: "cliente" }];
const VISIBLES = [
  { id: 104, recorrida_id: 3, titulo: "Sello de la ventana", fecha_limite: "2027-01-15" },
  { id: 106, recorrida_id: 3, titulo: "Pintura manchada", fecha_limite: null },
  { id: 10, recorrida_id: 2, titulo: "Fisura en la losa", fecha_limite: "2027-02-01" },
];

test("El cliente ve el acuerdo, la fecha, el horario y el número solo en los puntos del punch list", () => {
  const [a, b, visita] = conLoDelPunchList(VISIBLES, RECORRIDAS, { 104: "Se sella y se prueba con manguera" }, { 104: 4, 106: 6 }, { 104: { hora_ingreso: "22:00", hora_salida: "05:30" }, 10: { hora_ingreso: "08:00" } });
  // Y los cuatro casilleros de la realización y de cuándo culminó (523), vacíos si nadie los escribió; y si alguien lo
  // puso en espera de confirmación (526): acá, nadie.
  const sinRealizar = { realizacion_fecha: "", realizacion_hora: "", culmino_fecha: "", culmino_hora: "", espera_confirmacion: false };
  assert.deepEqual(a, { id: 104, recorrida_id: 3, titulo: "Sello de la ventana", fecha_limite: "2027-01-15", acuerdo: "Se sella y se prueba con manguera", numero: 4, hora_ingreso: "22:00", hora_salida: "05:30", ...sinRealizar });
  assert.deepEqual(b, { id: 106, recorrida_id: 3, titulo: "Pintura manchada", fecha_limite: null, acuerdo: "", numero: 6, hora_ingreso: "", hora_salida: "", ...sinRealizar });
  // En la observación de una visita, la fecha es interna: no sale.
  assert.deepEqual(visita, { id: 10, recorrida_id: 2, titulo: "Fisura en la losa" });
});

test("El número que ve el cliente es el de la lista entera, también contando lo que él no ve", () => {
  // La lista 3 tiene cinco puntos; el cliente ve dos. La lista 5 empieza su cuenta de nuevo.
  const todos = [{ id: 106, recorrida_id: 3 }, { id: 101, recorrida_id: 3 }, { id: 104, recorrida_id: 3 }, { id: 102, recorrida_id: 3 }, { id: 103, recorrida_id: 3 }, { id: 300, recorrida_id: 5 }];
  const numeros = numerosPorLista(todos);
  assert.deepEqual(numeros, { 101: 1, 102: 2, 103: 3, 104: 4, 106: 5, 300: 1 });
  // Es la misma cuenta que usan la pantalla y el PDF.
  assert.deepEqual(Object.fromEntries(Object.entries(numeros).filter(([id]) => id !== "300")), numerosDeLaLista(todos.filter(o => o.recorrida_id === 3)));
});

const respuesta = filas => ({ ok: true, json: async () => filas });

test("El enlace del cliente pide los acuerdos solo si hay puntos de un punch list", async () => {
  const pedidos = [];
  const soloVisita = await conSusAcuerdos([VISIBLES[2]], RECORRIDAS, async ruta => { pedidos.push(ruta); return respuesta([]); });
  assert.deepEqual(pedidos, [], "sin puntos de una lista de entrega no se lee nada");
  assert.deepEqual(soloVisita, [{ id: 10, recorrida_id: 2, titulo: "Fisura en la losa" }]);

  const leerDeLaBase = async ruta => {
    pedidos.push(ruta);
    if (ruta.startsWith("obra_observaciones")) return respuesta([{ id: 101, recorrida_id: 3 }, { id: 104, recorrida_id: 3 }, { id: 106, recorrida_id: 3 }]);
    if (ruta.includes("hora_ingreso")) return respuesta([{ observacion_id: 104, hora_ingreso: "22:00:00", hora_salida: null }]);
    if (ruta.includes("realizacion_fecha")) return respuesta([{ observacion_id: 104, realizacion_fecha: "2027-01-15", realizacion_hora: "22:10:00", culmino_fecha: null, culmino_hora: null }]);
    if (ruta.includes("espera_confirmacion")) return respuesta([{ observacion_id: 106 }]);
    return respuesta([{ observacion_id: 104, acuerdo: " Se sella " }, { observacion_id: 106, acuerdo: "  " }]);
  };
  const r = await conSusAcuerdos(VISIBLES, RECORRIDAS, leerDeLaBase);
  // Cinco pedidos: los puntos de la lista (para el número), los acuerdos y, cada uno aparte, los horarios (migración 521),
  // la realización (523) y cuáles están en espera de confirmación (526): si falta una migración, lo demás sale igual.
  assert.equal(pedidos.length, 5);
  assert.match(pedidos[4], /^entrega_puntos\?observacion_id=in\.\(104,106\)&espera_confirmacion=is\.true&select=observacion_id$/);
  assert.deepEqual(r.map(o => [o.id, o.espera_confirmacion ?? null]), [[104, false], [106, true], [10, null]]);
  assert.match(pedidos[3], /^entrega_puntos\?observacion_id=in\.\(104,106\)&select=observacion_id,realizacion_fecha,realizacion_hora,culmino_fecha,culmino_hora$/);
  assert.deepEqual(r.map(o => [o.id, o.realizacion_fecha ?? null, o.realizacion_hora ?? null, o.culmino_fecha ?? null]), [[104, "2027-01-15", "22:10", ""], [106, "", "", ""], [10, null, null, null]]);
  assert.match(pedidos[2], /^entrega_puntos\?observacion_id=in\.\(104,106\)&select=observacion_id,hora_ingreso,hora_salida$/);
  assert.deepEqual(r.map(o => [o.id, o.hora_ingreso ?? null, o.hora_salida ?? null]), [[104, "22:00", ""], [106, "", ""], [10, null, null]]);
  // De cada punto de la lista, también su estado y su nota de cierre: el motivo de uno cancelado le llega al cliente (punchListEstados.test.mjs).
  assert.match(pedidos[0], /^obra_observaciones\?recorrida_id=in\.\(3\)&select=id,recorrida_id,estado,cierre_nota&order=id/);
  assert.match(pedidos[1], /^entrega_puntos\?observacion_id=in\.\(104,106\)&acuerdo=not\.is\.null&select=observacion_id,acuerdo$/);
  assert.deepEqual(r.map(o => [o.id, o.numero ?? null, o.acuerdo ?? null]), [[104, 2, "Se sella"], [106, 3, ""], [10, null, null]]);
});

test("Si la tabla de los acuerdos no contesta, el enlace del cliente sale igual, sin acuerdos", async () => {
  const caida = async ruta => { if (ruta.startsWith("entrega_puntos")) throw new Error("relation does not exist"); return { ok: false, json: async () => ({ message: "x" }) }; };
  const r = await conSusAcuerdos(VISIBLES, RECORRIDAS, caida);
  assert.deepEqual(r.map(o => o.titulo), VISIBLES.map(o => o.titulo));
  assert.deepEqual(r.slice(0, 2).map(o => [o.acuerdo, o.numero]), [["", null], ["", null]]);
  assert.deepEqual(await acuerdosDe([104], async () => ({ ok: false })), {});
  assert.deepEqual(await acuerdosDe([], caida), {});
});

test("Los acuerdos se piden de a 150 puntos: una lista larga no entra en una dirección", async () => {
  const pedidos = [];
  await acuerdosDe(Array.from({ length: 320 }, (_, i) => i + 1), async ruta => { pedidos.push(ruta); return respuesta([]); });
  assert.equal(pedidos.length, 3);
  // Y lo que no es un número no llega a la dirección.
  pedidos.length = 0;
  await acuerdosDe(["7", "8); drop table x;--", null, 7], async ruta => { pedidos.push(ruta); return respuesta([]); });
  assert.deepEqual(pedidos, ["entrega_puntos?observacion_id=in.(7)&acuerdo=not.is.null&select=observacion_id,acuerdo"]);
});

test("El responsable externo ve el acuerdo de cada punto de la lista: es lo que tiene que cumplir", () => {
  const acceso = { id: 31, lead_id: 15, nombre: "Gasfitero López", empresa: "" };
  const observaciones = [
    { id: 1, recorrida_id: 3, titulo: "Gotea la llave", estado: "abierta", responsable_externo: "Gasfitero López" },
    { id: 2, recorrida_id: 3, titulo: "Pintura manchada", estado: "abierta", responsable_externo: "Pinturas del Valle", visible_cliente: true },
    // Un punto ajeno que es solo para adentro no le sale, y su acuerdo tampoco.
    { id: 3, recorrida_id: 3, titulo: "Revisar la garantía del piso", estado: "abierta", responsable_externo: "Pinturas del Valle", visible_cliente: false },
  ];
  const acuerdos = { 1: "Se cambia la llave entera", 2: "Se pinta la pared entera", 3: "Se descuenta de la planilla" };
  const [lista] = listasQueVe({ acceso, recorridos: [{ id: 3, tipo: "entrega", fecha: "2026-12-16" }], observaciones, acuerdos });
  assert.deepEqual(lista.puntos.map(p => [p.numero, p.mio, p.acuerdo]), [[1, true, "Se cambia la llave entera"], [2, false, "Se pinta la pared entera"]]);
  assert.doesNotMatch(JSON.stringify(lista), /planilla/);
  // Sin acuerdos, como antes.
  assert.equal(listasQueVe({ acceso, recorridos: [{ id: 3, tipo: "entrega", fecha: "2026-12-16" }], observaciones })[0].puntos[0].acuerdo, "");
});

// ── Cómo está conectado ──

const CARPETA_DE_ENTREGA = "../src/modules/observaciones/entrega/";
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const datos = leer(`${CARPETA_DE_ENTREGA}datosDeDocumentos.js`);
const deLosPuntos = leer(`${CARPETA_DE_ENTREGA}datosDePuntos.js`);
const sql = leer("../supabase/migrations/520_punch_list_desde_un_documento.sql");

test("Lo de los documentos se trae recién cuando se usa: la pantalla de Observaciones no lo carga de entrada", () => {
  for (const pieza of ["DesdeUnDocumento", "TablaParaCompletar", "FichaDelPunto", "PaginaDelDocumento"]) {
    assert.match(modulo, new RegExp(`const ${pieza} = lazy\\(\\(\\) => import\\("\\./entrega/${pieza}"\\)\\)`), pieza);
  }
  // Ni NOVA, ni subir archivos, ni las reglas de lectura entran con la pantalla.
  assert.doesNotMatch(modulo, /^import [^;]*(datosDeDocumentos|reglasDeDocumentos|paginasDelDocumento|datosDeFotos|reglasDeFotos|Casilleros)/m);
  // Lo único que entra de entrada es lo que lee el acuerdo y la procedencia, y eso solo habla con la base.
  assert.match(modulo, /import \{ usePuntosDeLaLista \} from "\.\/entrega\/datosDePuntos"/);
  assert.deepEqual([...deLosPuntos.matchAll(/^import [^;]* from "([^"]+)"/gm)].map(m => m[1]), ["react", "../../../lib/supabase"]);
});

test("«Desde un documento» está en el punch list, para quien anota puntos y con la lista abierta", () => {
  assert.match(modulo, /\{enPunchList && entregaSel && puedeAnotar && !cerradoSel && !desdeDocumento && !deLosPuntos\.sinTablas && \(\s*<Button[^>]*className="desde-un-documento-boton"/);
  // El acuerdo y la procedencia se piden solo en «Punch list» y con una lista a la vista.
  assert.match(modulo, /const listaALaVista = enPunchList && recorridas\.some\(x => x\.id === recorridaSel && esEntrega\(x\)\) \? recorridaSel : null;/);
  // Y la tabla la completa quien edita el proyecto.
  assert.match(modulo, /<TablaParaCompletar [^>]*editable=\{editable\}/s);
  assert.match(modulo, /<PanelDeEntrega [^>]*puntos=\{deLosPuntos\.puntos\}/s);
});

test("En una base sin la migración 520, la pantalla del punch list sigue como estaba", () => {
  assert.equal(SIN_520, "Falta la migración 520 del CDE en esta base.");
  // Sin las tablas no hay botón ni tabla: nada que toque lo nuevo.
  assert.match(modulo, /\{enPunchList && deLaEntrega\.length > 0 && !deLosPuntos\.sinTablas && \(\s*<div className="como-se-ve"/);
  assert.match(deLosPuntos, /sinTablas: p\.sinTablas \|\| d\.sinTablas/);
  assert.match(deLosPuntos, /relation\|does not exist\|schema cache\|Could not find/);
});

test("La app nunca escribe a mano en las tablas nuevas: todo pasa por las funciones de la 520, la 521 y la 523, y todas existen", () => {
  const deLasFotos = leer(`${CARPETA_DE_ENTREGA}datosDeFotos.js`);
  // Cada función, como quedó en la última migración que la define.
  const sql521 = leer("../supabase/migrations/521_punch_list_fotos_y_horario.sql");
  const sql523 = leer("../supabase/migrations/523_punch_list_realizacion.sql");
  const ultima = funcion => [sql523, sql521].find(s => s.includes(`create or replace function public.${funcion}(`)) || sql;
  for (const fuente of [datos, deLosPuntos, deLasFotos]) {
    for (const [, tabla, resto] of fuente.matchAll(/\.from\("(entrega_[a-z_]+)"\)([^;]*)/g)) {
      assert.doesNotMatch(resto, /\.(insert|update|upsert|delete)\(/, `${tabla} se escribe a mano`);
    }
  }
  const llamadas = [...new Set([...`${datos}\n${deLasFotos}`.matchAll(/llamar\("(entrega_[a-z_]+)"/g)].map(m => m[1]))].sort();
  assert.deepEqual(llamadas, ["entrega_acordar", "entrega_documento_quitar", "entrega_documento_sumar", "entrega_fotos_guardar", "entrega_horario", "entrega_leido_cambiar",
    "entrega_leido_foto_quitar", "entrega_leido_guardar", "entrega_leido_juntar", "entrega_leido_separar", "entrega_leidos_comparados", "entrega_leidos_descartar", "entrega_leidos_pasar",
    "entrega_realizado"]);
  for (const funcion of llamadas) {
    assert.match(ultima(funcion), new RegExp(`create or replace function public\\.${funcion}\\(`), funcion);
    // Y cada una firma con quien entró: la pantalla le pasa quién es, y la base decide.
    assert.match(ultima(funcion), new RegExp(`create or replace function public\\.${funcion}\\([^)]*p_autor_id\\s+bigint\\s+default null,\\s+p_autor_nombre\\s+text\\s+default null\\s*\\)`), funcion);
  }
});

test("NOVA lee por la puerta de siempre, de a pocas páginas y sin pasarse del corte del servidor", () => {
  assert.match(datos, /import \{ pedirANova, textoDeNova, LECTURA, JUICIO \} from "\.\.\/\.\.\/\.\.\/lib\/modelos"/);
  // Ningún pedido directo al servidor desde lo nuevo: no hay una función más en /api.
  for (const archivo of readdirSync(new URL(CARPETA_DE_ENTREGA, import.meta.url)).filter(n => /Document|Punto|Pagina|Tabla/i.test(n))) {
    assert.doesNotMatch(leer(`${CARPETA_DE_ENTREGA}${archivo}`), /fetch\(["'`]\/api\//, archivo);
  }
  assert.match(datos, /model: LECTURA, max_tokens: 6000, porPartes: true, system: PEDIDO_DE_LECTURA/);
  assert.match(datos, /model: JUICIO, max_tokens: 4000, system: PEDIDO_DE_COMPARACION/);
  // Si se pide parar, no sale ni un pedido más.
  assert.match(datos, /const leer = async tanda => \{\s*\/\/[^\n]*\n\s*if \(!seguir\(\)\) return \{ parado: true \};/);
});

test("En /api no hay una función de más: Vercel deja doce", () => {
  const funciones = readdirSync(new URL("../api/", import.meta.url)).filter(n => /\.js$/.test(n) && !n.startsWith("_"));
  assert.ok(funciones.length <= 12, `hay ${funciones.length}`);
  // Lo del enlace del cliente va en un archivo de apoyo, y portal.js solo lo llama.
  const portal = leer("../api/portal.js");
  assert.match(portal, /import \{ conSusAcuerdos \} from "\.\/_acuerdosDeEntrega\.js";/);
  assert.match(portal, /observaciones = await conSusAcuerdos\(await json\(await rest\(/);
  assert.match(portal, /prioridad,fecha_visto,fecha_limite,/);
  assert.doesNotMatch(portal, /entrega_puntos/);
});

test("En el enlace del cliente, cada punto del punch list lleva su número, su acuerdo, su fecha y su horario, en el orden de la lista", () => {
  const portal = leer("../src/portal/PortalCliente.jsx");
  assert.match(portal, /if \(esEntrega\(rec\)\) suyas\.sort\(\(a, b\) => \(a\.numero \?\? 1e9\) - \(b\.numero \?\? 1e9\)\);/);
  assert.match(portal, /\{o\.numero != null && <span className="numero-del-punto"/);
  assert.match(portal, /\{o\.acuerdo && \(\s*<div className="acuerdo-del-punto"/);
  // La fecha y el horario van juntos: «Para el 27 dic · 22:00 a 05:30». Sin fecha, el horario sale igual.
  assert.match(portal, /\{paraCuandoDice\(o\.fecha_limite \? dia\(o\.fecha_limite\) : "", o\) && \(\s*<div className="para-cuando"/);
  const externo = leer(`${CARPETA_DE_ENTREGA}ListaDelExterno.jsx`);
  assert.match(externo, /\{p\.acuerdo && <div className="acuerdo-del-punto"/);
  // Quien lo arregla ve a qué hora ingresa y sale, en lo suyo y en lo de los demás.
  assert.equal(externo.split('paraCuandoDice(p.limite ? diaCorto(p.limite) : "", p)').length, 3);
});

test("La matriz y la ficha se guardan solas: al salir del casillero, al dejar de escribir y al cerrarlas", () => {
  const tabla = leer(`${CARPETA_DE_ENTREGA}TablaParaCompletar.jsx`);
  // Los casilleros son los mismos en las dos (Casilleros.jsx): lo que se completa en una se completa igual en la otra.
  const casilleros = leer(`${CARPETA_DE_ENTREGA}Casilleros.jsx`);
  for (const pantalla of [tabla, leer(`${CARPETA_DE_ENTREGA}FichaDelPunto.jsx`)]) {
    assert.match(pantalla, /import \{ Casillero, Momento, EligiendoQuien, Estado, useGuardarDelPunto,[^}]*\} from "\.\/Casilleros";/);
    assert.match(pantalla, /const guardar = useGuardarDelPunto\(\{ quien, numeros, puntos, onCambio, onPunto \}\);/);
  }
  assert.match(casilleros, /onBlur: \(\) => \{ estado\.current\.enfocado = false; guardar\(\); \}/);
  // Al dejar de escribir un momento; la hora, que se elige de una lista, se guarda sin esperar.
  assert.match(casilleros, /const espera = tipo === "hora" \? 0 : PAUSA_MS;/);
  assert.match(casilleros, /pausa\.current = setTimeout\(guardar, espera\)/);
  assert.match(casilleros, /useEffect\(\(\) => \(\) => \{ guardar\(\); \}, \[guardar\]\)/);
  // Lo que no se pudo guardar no se borra del casillero.
  assert.match(casilleros, /if \(pudo === false\) \{ if \(e\.guardado === ahora\) e\.guardado = antes; setFallo\(true\); \}/);
  // El comentario (el acuerdo) y el horario van por sus funciones; la fecha y quién lo arregla son los de la observación, los de siempre.
  assert.match(casilleros, /await acordar\(o\.id, texto, quien\)/);
  assert.match(casilleros, /await ponerHorario\(o\.id, \{ \[cual\]: valor \}, quien\)/);
  assert.match(casilleros, /await asignarResponsables\(o\.id, quienes\)/);
  assert.match(tabla, /guardar\.enLaObservacion\(o, \{ fecha_limite: v \|\| null \}, "la fecha de ingreso"\)/);
});

test("En esa carpeta no hay dos archivos que se distingan solo por las mayúsculas: en una Mac serían el mismo", () => {
  // Pasó el 22/12/2026: «./DesdeUnDocumento» traía las reglas en vez de la pantalla.
  const nombres = readdirSync(new URL(CARPETA_DE_ENTREGA, import.meta.url)).map(n => n.replace(/\.[^.]+$/, "").toLowerCase());
  assert.deepEqual(nombres.filter((n, i) => nombres.indexOf(n) !== i), []);
});

// ── La migración ──

test("Las tres tablas nacen protegidas: con su organización, con sus reglas y sin escritura directa desde la app", () => {
  for (const tabla of ["entrega_documentos", "entrega_leidos", "entrega_puntos"]) {
    const crear = sql.match(new RegExp(`create table if not exists public\\.${tabla} \\(([\\s\\S]*?)\\n\\);`));
    assert.ok(crear, tabla);
    assert.match(crear[1], /organizacion_id\s+bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\)/, tabla);
    assert.match(sql, new RegExp(`alter table public\\.${tabla} enable row level security;`), tabla);
    assert.match(sql, new RegExp(`revoke all on [^;]*public\\.${tabla}\\b[^;]* from public, anon, authenticated;`), tabla);
    assert.match(sql, new RegExp(`grant select on [^;]*public\\.${tabla}\\b[^;]* to authenticated;`), tabla);
    // Escribir, solo el servidor: a quien entra a la app no se le da.
    assert.doesNotMatch(sql, new RegExp(`grant[^;]*\\b(insert|update|delete|all)\\b[^;]*on [^;]*public\\.${tabla}\\b[^;]* to [^;]*\\b(authenticated|anon|public)\\b`), tabla);
  }
});

test("Las funciones corren con sus propias reglas y ninguna queda abierta a quien no entró", () => {
  const funciones = [...sql.matchAll(/create or replace function public\.([a-z_]+)\(/g)].map(m => m[1]);
  assert.ok(funciones.length >= 15, `hay ${funciones.length}`);
  for (const [, cuerpo] of sql.matchAll(/create or replace function public\.[a-z_]+\(([\s\S]*?)\nas \$\$/g)) {
    if (/security definer/.test(cuerpo)) assert.match(cuerpo, /set search_path = public/);
  }
  assert.doesNotMatch(sql, /grant execute[^;]*to[^;]*\banon\b/);
  assert.match(sql, /revoke (all|execute) on function[^;]*from public/);
});

test("Pasar el borrador a la lista crea puntos que el cliente ve, en el orden del documento y con de dónde salieron", () => {
  const pasar = sql.match(/create or replace function public\.entrega_leidos_pasar\(([\s\S]*?)\n\$\$;/)[1];
  assert.match(pasar, /x\.pasado_at is null and x\.incluido\s+order by x\.orden, x\.id/);
  assert.match(pasar, /'media', 'recorrida', r\.fecha, true, firma\.id, firma\.nombre/);
  assert.match(pasar, /insert into public\.entrega_puntos \(observacion_id, fuentes\)/);
  // Solo a una lista abierta, y cada punto una sola vez.
  assert.match(pasar, /r := public\.entrega_lista\(p_recorrida, true\);/);
  assert.match(pasar, /set observacion_id = o, pasado_at = now\(\)/);
});

test("La migración es del CDE: va del 500 en adelante y se puede correr dos veces", () => {
  const migraciones = readdirSync(new URL("../supabase/migrations/", import.meta.url));
  assert.ok(migraciones.includes("520_punch_list_desde_un_documento.sql"));
  assert.equal(migraciones.filter(n => n.startsWith("520_")).length, 1);
  assert.doesNotMatch(sql, /create table (?!if not exists)/);
  assert.doesNotMatch(sql, /create (?!or replace )function/);
  assert.doesNotMatch(sql, /create policy (?![^;]*;)/);
  // No toca el cronograma ni las tablas de ADMIN que no le corresponden.
  assert.doesNotMatch(sql, /cronograma_/);
});
