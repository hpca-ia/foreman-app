// EL PUNCH LIST POR RESPONSABLE: ver y mandar a cada uno solo lo suyo (CDE).
//
// Hernán, 23/12/2026: «TAMBIEN elegido la lista por responsables para poder
// enviar solo a cada quien sus responsabilidades.»
//
// En «Por responsable», cada persona tiene «Ver lo suyo» —la lista de abajo
// queda solo con sus puntos— y «PDF de lo suyo», que arma el PDF con sus puntos
// y nada de los demás. Lo que cada Externo ve en su enlace no cambió: el
// 16/12/2026 eligió la «A» (cada uno ve la lista entera).
//
// Si esto falla, a un contratista le llega el PDF con los puntos de otro, o le
// falta uno de los suyos, o el número de un punto en su PDF no es el mismo que
// ve el resto. Los nombres de acá son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { esDe, losDe, avancePorResponsable, numerosDeLaLista, avanceDe, SIN_RESPONSABLE } from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { filasDeLaLista, nombreDelPdfDeLaLista, resumenDeLaLista } from "../src/modules/observaciones/entrega/filasDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const obs = (id, estado = "abierta", mas = {}) => ({ id, estado, titulo: `Punto ${id}`, fecha_visto: "2026-12-20", visible_cliente: true, ...mas });

// Una lista inventada de nueve puntos: dos personas del equipo, un Externo escrito de tres maneras, uno sin nadie y uno cancelado.
const responsables = { 1: [{ usuario_id: 7, nombre: "Ana Mora" }, { usuario_id: 9, nombre: "Pedro Solís" }], 2: [{ usuario_id: 9, nombre: "Pedro Solís" }] };
const lista = [
  obs(1), obs(2, "resuelta"),
  obs(3, "abierta", { responsable_externo: "Gasfitero  López " }), obs(4, "en_proceso", { responsable_externo: "gasfitero lopez" }),
  obs(5, "verificada", { responsable_externo: "GASFITERO LÓPEZ", cliente_conforme: true, cliente_visto_at: "2026-12-22T10:00:00Z" }),
  obs(6), obs(7, "abierta", { responsable_id: 7, responsable_nombre: "Ana Mora" }),
  obs(8, "anulada", { responsable_externo: "Gasfitero López", cierre_nota: "El cliente lo deja como está" }),
  obs(9, "abierta", { responsable_externo: "Pinturas del Valle" }),
];
const ids = puntos => puntos.map(o => o.id);

test("de quién es cada punto: del equipo por la lista de responsables, del Externo como quedó escrito —sin mirar tildes, mayúsculas ni espacios— y el de dos personas, de las dos", () => {
  assert.deepEqual(ids(losDe(lista, responsables, "Pedro Solís")), [1, 2]);
  assert.deepEqual(ids(losDe(lista, responsables, "Ana Mora")), [1, 7], "el 1 es de los dos; el 7, por el responsable de antes");
  assert.deepEqual(ids(losDe(lista, responsables, "Gasfitero López")), [3, 4, 5, 8]);
  assert.deepEqual(ids(losDe(lista, responsables, "gasfitero lopez")), [3, 4, 5, 8], "se elija como se elija, es el mismo");
  assert.deepEqual(ids(losDe(lista, responsables, "Pinturas del Valle")), [9]);
  assert.equal(esDe(lista[2], responsables, "Gasfitero"), false, "una parte del nombre no es esa persona");
  assert.equal(esDe(lista[0], responsables, "Gasfitero López"), false);
  assert.equal(esDe(null, responsables, "Ana Mora"), false);
});

test("los que no tienen a nadie se ven aparte, con su nombre de siempre; y sin elegir a nadie, la lista entera", () => {
  assert.deepEqual(ids(losDe(lista, responsables, SIN_RESPONSABLE)), [6]);
  assert.deepEqual(ids(losDe(lista, responsables, "")), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(ids(losDe(lista, responsables, null)), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(losDe(null, responsables, "Ana Mora"), []);
  assert.equal(esDe(lista[5], responsables, ""), false, "sin nombre no se pregunta de quién es");
});

test("el punto cancelado sigue siendo de quien era —así ve que ya no se hace—, pero no cuenta: sus cuentas son las mismas de «Por responsable»", () => {
  const suyos = losDe(lista, responsables, "Gasfitero López");
  assert.ok(suyos.some(o => o.estado === "anulada"));
  const suAvance = avanceDe(suyos, {});
  assert.deepEqual([suAvance.total, suAvance.faltan, suAvance.canceladas], [3, 2, 1]);
  // Lo que dice el panel de cada uno es lo mismo que se ve al elegirlo.
  for (const g of avancePorResponsable(lista, responsables)) {
    const a = avanceDe(losDe(lista, responsables, g.nombre), {});
    assert.deepEqual([g.nombre, a.total, a.faltan], [g.nombre, g.total, g.faltan]);
  }
});

test("en el PDF de una persona cada punto lleva el número que tiene en la lista entera: el mismo que ve todo el mundo", () => {
  const numeros = numerosDeLaLista(lista);
  const suyos = losDe(lista, responsables, "Gasfitero López");
  const filas = filasDeLaLista(suyos, { responsables, numeros });
  assert.deepEqual(filas.map(f => f.numero), suyos.map(o => String(numeros[o.id])));
  assert.notDeepEqual(filas.map(f => f.numero), ["1", "2", "3", "4"], "no se vuelven a numerar del 1 en adelante");
  assert.ok(filas.every(f => /gasfitero/i.test(f.quien)));
  // Con «Solo sin cerrar» (hasta el 25/12/2026, «Solo lo que falta»), sin el cerrado ni el cancelado.
  assert.deepEqual(filasDeLaLista(suyos, { responsables, numeros, soloLoQueFalta: true }).map(f => f.id), [3, 4]);
});

test("el archivo de una persona lleva su nombre; el de la lista entera se llama como antes", () => {
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Oficinas Inventadas", hoy: "2026-12-23" }), "Lista de entrega - Oficinas Inventadas - 2026-12-23.pdf");
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Oficinas Inventadas", hoy: "2026-12-23", deQuien: "Gasfitero López" }), "Lista de entrega - Oficinas Inventadas - Gasfitero Lopez - 2026-12-23.pdf");
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Oficinas Inventadas", hoy: "2026-12-23", deQuien: SIN_RESPONSABLE }), "Lista de entrega - Oficinas Inventadas - Sin responsable - 2026-12-23.pdf");
  assert.match(nombreDelPdfDeLaLista({ proyecto: "P", hoy: "2026-12-23", deQuien: "Vidrios / Aluminios: «Ejemplo»" }), /^Lista de entrega - P - Vidrios - Aluminios- -Ejemplo- - 2026-12-23\.pdf$/, "sin signos que un archivo no acepta");
});

test("el mensaje que acompaña al PDF de una persona dice de quién es, y trae solo sus puntos", () => {
  const numeros = numerosDeLaLista(lista);
  const suyos = losDe(lista, responsables, "Pinturas del Valle");
  const texto = resumenDeLaLista({ proyecto: "Oficinas Inventadas", fecha: "2026-12-20", avance: avanceDe(suyos, {}), filas: filasDeLaLista(suyos, { responsables, numeros }), deQuien: "Pinturas del Valle" });
  assert.deepEqual(texto.split("\n").slice(0, 4), ["Lista de entrega · Oficinas Inventadas", "Los puntos a cargo de Pinturas del Valle", "Recorrido del 20/12/2026", "Falta 1 de 1"]);
  assert.match(texto, /Punto 9/);
  assert.doesNotMatch(texto, /Punto [1-8]\b/, "ningún punto de otro");
  const sinNadie = resumenDeLaLista({ proyecto: "Oficinas Inventadas", filas: [], deQuien: SIN_RESPONSABLE });
  assert.match(sinNadie, /^Lista de entrega · Oficinas Inventadas\nLos puntos sin responsable/);
  // El de la lista entera no cambió.
  assert.doesNotMatch(resumenDeLaLista({ proyecto: "Oficinas Inventadas", filas: [] }), /a cargo de|sin responsable/);
});

test("el PDF de una persona no trae nada de los demás: ni la tabla por responsable, ni lo que contestó el cliente de la lista entera; y lleva su nombre en el título", () => {
  const pdf = leer("../src/modules/observaciones/entrega/pdfDeEntrega.js");
  assert.match(pdf, /const porQuien = deQuien \? \[\] : avancePorResponsable\(observaciones, responsables\);/);
  assert.match(pdf, /const delCliente = deQuien \? "" : loQueDijoElClienteDeLaLista\(avance, \{ corto: true \}\);/);
  assert.match(pdf, /const elTitulo = `\$\{soloLoQueFalta \? "Lista de entrega: sin cerrar" : "Lista de entrega"\}\$\{deQuien \? ` · \$\{sinNadie \? "sin responsable" : papel\(deQuien\)\}` : ""\}`;/);
  assert.match(pdf, /deQuien && !sinNadie \? \["A cargo de", papel\(deQuien\)\] : null,/);
  // El avance que se escribe es el suyo: el panel le pasa solo sus puntos.
  assert.match(pdf, /\[deQuien \? \(sinNadie \? "Sin responsable" : "Lo suyo"\) : "Avance",/);
  assert.match(pdf, /nombreDelPdfDeLaLista\(\{ proyecto, hoy, deQuien, nombre: comoSeLlama \}\)/);
  assert.match(pdf, /resumenDeLaLista\(\{ proyecto, fecha: recorrido\?\.fecha, cerrada, avance, filas, soloLoQueFalta, deQuien, nombre: comoSeLlama \}\)/);
});

test("en «Por responsable» cada persona tiene «Ver lo suyo» y «PDF de lo suyo»; el PDF se arma con sus puntos y los números de la lista entera", () => {
  const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
  assert.match(panel, /className="ver-lo-suyo" aria-pressed=\{viendolo\} onClick=\{\(\) => onDeQuien\(viendolo \? null : g\.nombre\)\}/, "el mismo botón lo saca");
  assert.match(panel, /className="pdf-de-lo-suyo" disabled=\{!!mandando\} onClick=\{\(\) => armarElPdf\(g\.nombre\)\}/);
  assert.match(panel, /const numeros = numerosDeLaLista\(observaciones\);\s+const suyas = losDe\(observaciones, responsables, deEl\);\s+const filas = filasDeLaLista\(suyas, \{ responsables, fotos, puntos, numeros, soloLoQueFalta \}\);/);
  assert.match(panel, /observaciones: suyas, puntos, filas, numeros, responsables, enlaces, hojas, abrir: abrirPlano, soloLoQueFalta, deQuien: deEl, quien,/);
  // El botón de la lista entera no le pasa nada: antes le llegaba el toque como si fuera un nombre.
  assert.match(panel, /onClick=\{\(\) => armarElPdf\(\)\}><FileText size=\{13\} \/> PDF de la lista<\/Button>/);
  assert.doesNotMatch(panel, /onClick=\{armarElPdf\}/);
  // Las hojas de plano salen de las filas: solo donde están sus pines.
  assert.match(panel, /loQueLlevaElPdf\(\{ leadId: lead\.id, filas, verAnteriores \}\)/);
  // Al mandarlo se dice de quién es.
  assert.match(panel, /`Mandar lo de \$\{mandando\.deEl\}`/);
  assert.match(panel, /Para mandarle a alguien solo lo suyo: «PDF de lo suyo», en «Por responsable»\./);
});

test("la lista de abajo se ve de una sola persona, con las cuentas de cada estado solo de lo suyo, y vale para la lista en la que se eligió", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const deQuien = enPunchList && deQuienSel && deQuienSel\.lista === recorridaSel \? deQuienSel\.nombre : null;/, "al pasar a otra lista se vuelve a ver toda");
  assert.match(modulo, /&& \(!deQuien \|\| esDe\(o, responsables, deQuien\)\)/);
  // (Y, si además se mira una sola categoría, las de esa: punchListCategorias.test.mjs.)
  assert.match(modulo, /const deEsos = losDe\(deLaEntrega, responsables, deQuien\)\.filter\(o => esDeLaCategoria\(deLosPuntos\.puntos\[o\.id\], deCategoria\)\);\s+const cuantos = cuantosPorEstado\(deEsos, deLosPuntos\.puntos\);/);
  assert.match(modulo, /deQuien=\{enPunchList \? deQuien : null\} onDeQuien=\{enPunchList \? nombre => setDeQuienSel\(nombre \? \{ lista: entregaSel\.id, nombre \} : null\) : null\}/);
  // Arriba de la lista se dice de quién se está viendo, con cómo volver a verla entera.
  assert.match(modulo, /className="viendo-lo-de" role="status"/);
  assert.match(modulo, /`Solo lo de \$\{deQuien\}`/);
  assert.match(modulo, /onClick=\{\(\) => setDeQuienSel\(null\)\}[^>]*>Ver todos<\/button>/);
  // La pantalla sigue por debajo del tope de renglones (no se agrega código nuevo en archivos de más de 1.500).
  assert.ok(modulo.split("\n").length < 1500, "ModuloObservaciones.jsx sigue por debajo de 1.500 renglones");
});

test("lo que cada Externo ve en su enlace no cambió: la lista entera, con lo suyo arriba (la «A» del 16/12/2026)", () => {
  const mandar = leer("../src/modules/observaciones/entrega/MandarALosResponsables.jsx");
  assert.match(mandar, /Cada uno ve la lista entera, con lo suyo arriba\./);
  const servidor = leer("../api/_entregaDelExterno.js");
  assert.doesNotMatch(servidor, /soloLoSuyo|solo_lo_suyo/, "el servidor no recorta la lista del Externo: eso espera la palabra de Hernán");
});
