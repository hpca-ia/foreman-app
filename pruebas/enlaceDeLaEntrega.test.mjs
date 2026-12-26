// La lista de entrega (el punch list), para sus responsables (CDE).
//
// Hernán, 16/12/2026: «El punch list llega a todos los responsables mediante un
// link, así todos tienen la misma info hecha en el recorrido?». Eligió la «A»:
// cada responsable ve la lista ENTERA, con lo suyo arriba. El 9/12 había
// aprobado que el contratista suba la foto de cómo quedó y marque lo suyo.
//
// Los del equipo la ven en FOREMAN. Un externo, por su enlace, sin cuenta: lo
// que ve y lo que puede tocar lo decide el servidor en cada pedido. Si esa
// cuenta falla, un contratista marca el punto de otro o lee lo que era solo
// para adentro: estas reglas no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENTREGA, ES_DE_LA_ENTREGA, nombreLlano as llanoDelServidor, nombraA as nombraDelServidor, numerosDe, puedeSubirFoto, puedeMarcar,
  puntosQueSalen, listasQueVe, rutaDeLaFoto, esFotoDeEsteAcceso, porQueNoEntraLaFoto, firmaDe,
  SE_DEVOLVIO, devolucionesDe, tieneFotoQueSirve, porQueNoQuedaLaFoto, yaSubioMucho, leTocaElPermiso,
} from "../api/_entregaDelExterno.js";
import {
  correoDeLaLista, puntosDelUsuario, puntosDelExterno, porQueNoSirveSuEnlace, fechaLarga, cuentaDeLaLista, comoVanSusPuntos, estadoEnElCorreo,
  tieneElPunchList as tieneElPunchListEnElServidor, PERMISOS_DEL_PUNCH_LIST,
} from "../api/_avisoDeEntrega.js";
import { rutaDeRecibido, esRutaDeEsteAcceso } from "../api/_externo.js";
import {
  nombreLlano, nombraA, esCorreo, diaCorto, diaLargo, diaConBarras, enlaceDelExternoDice, aQuienesMandar, porQueNoPorCorreo, vaMarcado, cuantoLeFalta,
  enlaceDe, mensajeConElEnlace, estadoParaElExterno, cuantoFaltaDeLaLista, estaCompleta, loSuyoDice, enQueQuedo, nombreParaSubir,
  devueltoDice, faltaLaFotoDice, diaDeUnMomento,
} from "../src/modules/observaciones/entrega/responsablesDeEntrega.js";
import { ENTREGA as ENTREGA_DE_LA_APP, numerosDeLaLista, tieneElPunchList, PERMISO_DEL_CDE, PERMISO_DEL_PUNCH_LIST } from "../src/modules/observaciones/entrega/listaDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

// ── La obra de las pruebas ──
// Una lista de entrega (recorrido 7) con siete puntos, un recorrido interno (8) y otra lista (9) donde Ruiz no figura.
const ruiz = { id: 31, lead_id: 15, nombre: "Carpintería Ruiz", empresa: "", email: "ruiz@ejemplo.test", token: "a".repeat(48), vence_el: "2027-01-15", cortado_at: null };
const perez = { id: 32, lead_id: 15, nombre: "Ing. Pérez", empresa: "Estructuras S.A.", email: "", token: "b".repeat(48), vence_el: null, cortado_at: null };
const recorridos = [
  { id: 7, fecha: "2026-12-14", tipo: "entrega", cerrada_at: null },
  { id: 8, fecha: "2026-12-10", tipo: "interna", cerrada_at: null },
  { id: 9, fecha: "2026-12-15", tipo: "entrega", cerrada_at: null },
];
const punto = (id, mas = {}) => ({ id, recorrida_id: 7, titulo: `Punto ${id}`, detalle: null, ubicacion: null, estado: "abierta", prioridad: "media", fecha_limite: null,
  responsable_id: null, responsable_nombre: null, responsable_externo: null, visible_cliente: true, resuelta_at: null, resuelta_nombre: null, verificada_at: null,
  cliente_visto_at: null, cliente_conforme: null, cliente_nota: null, ...mas });
const observaciones = [
  punto(101, { responsable_id: 4, responsable_nombre: "Luis Paredes", estado: "verificada", cliente_visto_at: "2026-12-15T15:00:00Z", cliente_conforme: false, cliente_nota: "La mancha se sigue viendo" }),
  punto(102, { responsable_externo: "carpinteria ruiz", fecha_limite: "2026-12-10", ubicacion: "Dormitorio 2" }),
  punto(103, { responsable_externo: "Pintor Gómez", visible_cliente: false }),                     // de otro, y solo para adentro
  punto(104, { responsable_externo: "Carpintería Ruiz", visible_cliente: false, estado: "resuelta", resuelta_at: "2026-12-16T02:30:00Z", resuelta_nombre: "Carpintería Ruiz",
    cliente_visto_at: "2026-12-16T15:00:00Z", cliente_conforme: false, cliente_nota: "Sigue rozando" }),   // suyo, y solo para adentro
  punto(105, { responsable_externo: "Pintor Gómez", estado: "anulada" }),                           // de otro, anulado
  punto(106, { responsable_externo: "CARPINTERÍA  RUIZ", estado: "anulada" }),                      // suyo, anulado
  punto(107, { responsable_externo: "Estructuras SA", estado: "en_proceso", prioridad: "urgente" }),
  punto(201, { recorrida_id: 8, responsable_externo: "Carpintería Ruiz" }),                         // de un recorrido interno: no es una lista de entrega
  punto(301, { recorrida_id: 9, responsable_externo: "Pintor Gómez" }),                             // otra lista, donde Ruiz no figura
];
const fotos = [
  { id: 1, observacion_id: 102, momento: "problema", storage_path: "obs-102/problema-1-a.jpg" },
  { id: 2, observacion_id: 104, momento: "solucion", storage_path: "obs-104/solucion-2-b.jpg" },
  { id: 3, observacion_id: 101, momento: "problema", storage_path: "obs-101/problema-3-c.jpg" },
  { id: 4, observacion_id: 102, momento: "problema", storage_path: "obs-102/problema-4-sin-firmar.jpg" },
];
const firmadas = { "obs-102/problema-1-a.jpg": "https://deposito.test/f1", "obs-104/solucion-2-b.jpg": "https://deposito.test/f2", "obs-101/problema-3-c.jpg": "https://deposito.test/f3" };
const responsables = [{ observacion_id: 101, usuario_id: 4, nombre: "Luis Paredes" }, { observacion_id: 102, usuario_id: 5, nombre: "Ana Mora" }];
const laDeRuiz = () => listasQueVe({ acceso: ruiz, recorridos, observaciones, fotos, responsables, firmadas, hoy: "2026-12-16" });

// ── De quién es cada punto ──

test("un punto es del externo que se llama como quedó escrito a mano: sin mirar tildes, mayúsculas, espacios ni signos, y también por su empresa", () => {
  for (const escrito of ["Carpintería Ruiz", "carpinteria ruiz", "  CARPINTERIA   RUIZ ", "Carpintería-Ruiz."]) assert.equal(nombraA(escrito, ruiz), true, escrito);
  for (const escrito of ["Ruiz", "Carpintería Ruiz e hijos", "Carpintero Ruiz", "", null, "·"]) assert.equal(nombraA(escrito, ruiz), false, String(escrito));
  // Por el nombre, por la empresa o por los dos juntos, en cualquier orden.
  for (const escrito of ["Ing. Pérez", "ing perez", "Estructuras S.A.", "estructuras sa", "Ing. Pérez · Estructuras S.A.", "Estructuras SA, Ing Perez"]) assert.equal(nombraA(escrito, perez), true, escrito);
  assert.equal(nombraA("Estructuras", perez), false, "un pedazo del nombre no alcanza");
  assert.equal(nombraA("Carpintería Ruiz", null), false);
  // Una sola letra no nombra a nadie, aunque alguien se llame así.
  assert.equal(nombraA("A", { nombre: "A" }), false);
});

test("la regla de los nombres es la misma en el servidor y en la pantalla: si no, el panel diría «tiene enlace» y el enlace no le mostraría sus puntos", () => {
  const escritos = ["Carpintería Ruiz", "carpinteria ruiz", "Ruiz", "Ing. Pérez", "Estructuras S.A.", "ESTRUCTURAS SA", "Estructuras", "Ing. Pérez · Estructuras S.A.", "", "ñandú & cía.", "Pintor Gómez", "  x  "];
  for (const acceso of [ruiz, perez, { nombre: "Ñandú & Cía" }, { nombre: "", empresa: "" }, null]) {
    for (const escrito of escritos) assert.equal(nombraDelServidor(escrito, acceso), nombraA(escrito, acceso), `${escrito} / ${acceso?.nombre}`);
  }
  for (const escrito of escritos) assert.equal(llanoDelServidor(escrito), nombreLlano(escrito));
  assert.equal(ENTREGA, ENTREGA_DE_LA_APP, "el servidor y la app llaman igual al tipo de recorrido");
});

// ── Qué ve por su enlace ──

test("el externo ve solo las listas de entrega donde tiene un punto vivo: ni los otros recorridos, ni una lista donde no figura", () => {
  const listas = laDeRuiz();
  assert.deepEqual(listas.map(l => l.id), [7]);
  // Quien no figura en ninguna no ve nada; tampoco quien solo tiene un punto anulado.
  assert.deepEqual(listasQueVe({ acceso: { id: 40, nombre: "Vidriería Central" }, recorridos, observaciones, fotos, responsables, firmadas }), []);
  const soloAnulado = observaciones.filter(o => o.id !== 102 && o.id !== 104);
  assert.deepEqual(listasQueVe({ acceso: ruiz, recorridos, observaciones: soloAnulado, fotos, responsables, firmadas }), []);
  // El pintor figura en las dos listas: la más nueva va primero.
  assert.deepEqual(listasQueVe({ acceso: { id: 41, nombre: "Pintor Gómez" }, recorridos, observaciones, fotos, responsables, firmadas }).map(l => l.id), [9, 7]);
});

test("ve la lista entera, con lo suyo arriba: de los demás, lo que también ve el cliente; lo que es solo para adentro y lo anulado de otros no sale", () => {
  const [lista] = laDeRuiz();
  // Primero lo suyo —lo que tiene que hacer, lo resuelto, lo anulado— y después los demás, por número.
  assert.deepEqual(lista.puntos.map(p => [p.id, p.mio]), [[102, true], [104, true], [106, true], [101, false], [107, false]]);
  assert.ok(!lista.puntos.some(p => p.id === 103), "el del pintor que es solo para adentro no sale");
  assert.ok(!lista.puntos.some(p => p.id === 105), "el anulado de otro no sale");
  assert.ok(lista.puntos.some(p => p.id === 104), "lo suyo sale aunque el cliente no lo vea: lo tiene que arreglar él");
  // Las cuentas son de lo que ve, sin lo cancelado. FALTA lo que nadie marcó terminado; lo terminado que no está cerrado
  // ESPERA EL VISTO BUENO (Hernán, 25/12/2026): el 101 tiene el visto bueno del equipo, pero el cliente dijo «todavía no».
  // De lo suyo, `meFaltan` sigue siendo lo que no está cerrado: de ahí sale «ya los marcaste, falta el visto bueno».
  assert.deepEqual({ total: lista.total, faltan: lista.faltan, esperan: lista.esperan, mios: lista.mios, meFaltan: lista.meFaltan, porHacer: lista.porHacer }, { total: 4, faltan: 2, esperan: 2, mios: 2, meFaltan: 2, porHacer: 1 });
  // Cada punto lleva su estado, uno de los cinco: el mismo que ve el equipo.
  assert.deepEqual(lista.puntos.map(p => [p.id, p.estadoDelPunto]), [[102, "abierta"], [104, "terminada"], [106, "cancelada"], [101, "terminada"], [107, "abierta"]]);
});

test("cada punto lleva el mismo número que en la pantalla y en el PDF, aunque él no vea todos", () => {
  const deLaLista = observaciones.filter(o => o.recorrida_id === 7);
  assert.deepEqual(numerosDe(deLaLista), numerosDeLaLista(deLaLista));
  const [lista] = laDeRuiz();
  assert.deepEqual(Object.fromEntries(lista.puntos.map(p => [p.id, p.numero])), { 102: 2, 104: 4, 106: 6, 101: 1, 107: 7 });
});

test("de cada punto ve lo que se anotó en el recorrido: qué, dónde, para cuándo, quién lo arregla, en qué está y sus fotos", () => {
  const [lista] = laDeRuiz();
  const suyo = lista.puntos.find(p => p.id === 102);
  // ATRASADO (Hernán, 26/12/2026: «solo está atrasada si es que sigue en ejecutando o a la espera de confirmación»). El 102
  // tiene fecha pero no hora de ingreso: sigue «Abierta», y no sale atrasado aunque su fecha ya pasó.
  assert.deepEqual({ titulo: suyo.titulo, ubicacion: suyo.ubicacion, limite: suyo.limite, vencido: suyo.vencido, estado: suyo.estado }, { titulo: "Punto 102", ubicacion: "Dormitorio 2", limite: "2026-12-10", vencido: false, estado: "abierta" });
  // Con su hora de ingreso ya se está ejecutando: pasó su día y sigue sin terminarse, así que está atrasado.
  const [conHora] = listasQueVe({ acceso: ruiz, recorridos, observaciones, fotos, responsables, firmadas, horarios: { 102: { hora_ingreso: "08:00" } }, hoy: "2026-12-16" });
  assert.deepEqual([conHora.puntos.find(p => p.id === 102).estadoDelPunto, conHora.puntos.find(p => p.id === 102).vencido], ["ejecutando", true]);
  assert.deepEqual(suyo.quienes, ["Ana Mora", "carpinteria ruiz"], "los del equipo y el contratista, como quedó escrito");
  assert.deepEqual(suyo.antes, [{ id: 1, url: "https://deposito.test/f1" }], "solo las fotos que se pudieron firmar");
  const deOtro = lista.puntos.find(p => p.id === 107);
  assert.deepEqual({ urgente: deOtro.urgente, quienes: deOtro.quienes }, { urgente: true, quienes: ["Estructuras SA"] });
  assert.equal(lista.puntos.find(p => p.id === 101).urgente, false);
});

test("por el enlace no sale nada de más: ni la ruta de cada archivo como dato, ni quién anotó, ni lo que el cliente dijo de un punto ajeno", () => {
  // De cada foto sale solo su enlace temporal. (Ese enlace lo arma el depósito y lleva adentro la carpeta y el nombre
  // del archivo: acá los enlaces son inventados. No es una llave, y vence solo.)
  const [lista] = laDeRuiz();
  const todo = JSON.stringify(lista);
  for (const prohibido of ["storage_path", "obs-102/", "created_by", "responsable_id", "resuelta_por", "lead_id", "La mancha se sigue viendo", "visible_cliente", "participantes"]) {
    assert.ok(!todo.includes(prohibido), `no tiene que salir «${prohibido}»`);
  }
  // Lo que contestó el cliente lo lee solo en lo suyo; del punto de otro, nada. Y si el punto no se le muestra al cliente
  // (el 104 es solo para adentro), lo que haya contestado antes ya no cuenta.
  assert.equal(lista.puntos.find(p => p.id === 104).cliente, null);
  const [conElCliente] = listasQueVe({ acceso: ruiz, recorridos, observaciones: observaciones.map(o => (o.id === 104 ? { ...o, visible_cliente: true } : o)), fotos, responsables, firmadas, hoy: "2026-12-16" });
  const suyo = conElCliente.puntos.find(p => p.id === 104);
  assert.deepEqual(suyo.cliente, { conforme: false, nota: "Sigue rozando" });
  assert.deepEqual([suyo.estadoDelPunto, suyo.queLeFalta], ["terminada", "El cliente dice que todavía no; falta también el visto bueno del equipo"]);
  const deOtro = lista.puntos.find(p => p.id === 101);
  for (const campo of ["cliente", "puedeSubir", "puedeMarcar", "faltaLaFoto", "resueltaPor", "queLeFalta", "motivo"]) assert.equal(campo in deOtro, false, campo);
  // Y al pedir los datos no se piden los participantes del recorrido, ni nada del usuario que anotó.
  const servidor = sinComentarios(leer("../api/_entregaDelExterno.js"));
  assert.ok(!/participantes|created_by|created_nombre/.test(servidor));
});

// ── Qué puede hacer ──

test("solo en lo suyo sube la foto de cómo quedó y lo marca resuelto: una vez, y con la foto subida; no verifica ni anula", () => {
  assert.deepEqual(["abierta", "en_proceso", "resuelta", "verificada", "anulada"].map(estado => puedeSubirFoto({ estado })), [true, true, true, false, false]);
  assert.deepEqual(["abierta", "en_proceso", "resuelta", "verificada", "anulada"].map(estado => puedeMarcar({ estado })), [true, true, false, false, false]);
  const [lista] = laDeRuiz();
  const abierto = lista.puntos.find(p => p.id === 102), resuelto = lista.puntos.find(p => p.id === 104), anulado = lista.puntos.find(p => p.id === 106);
  assert.deepEqual([abierto.puedeSubir, abierto.puedeMarcar, abierto.faltaLaFoto], [true, true, true], "sin la foto de cómo quedó, todavía no lo puede marcar");
  assert.deepEqual([resuelto.puedeSubir, resuelto.puedeMarcar, resuelto.faltaLaFoto], [true, false, false]);
  assert.deepEqual([anulado.puedeSubir, anulado.puedeMarcar], [false, false]);

  const servidor = sinComentarios(leer("../api/_entregaDelExterno.js"));
  // El punto se busca entre los de las listas de SU proyecto y con SU nombre: el id de otro no abre nada.
  assert.match(servidor, /todo\.observaciones\.find\(o => o\.id === id && nombraA\(o\.responsable_externo, acceso\)\)/);
  assert.match(servidor, /obra_recorridas\?lead_id=eq\.\$\{acceso\.lead_id\}&tipo=eq\.\$\{ENTREGA\}/);
  assert.match(servidor, /obra_observaciones\?lead_id=eq\.\$\{acceso\.lead_id\}&recorrida_id=/);
  // Al marcar: tiene que haber una foto de cómo quedó que sirva, y la base no pisa lo que el equipo ya cambió.
  assert.match(servidor, /if \(!tieneFotoQueSirve\(punto, fotos, devuelto\)\) \{\s*return res\.status\(400\)/);
  assert.match(servidor, /obra_observaciones\?id=eq\.\$\{punto\.id\}&lead_id=eq\.\$\{acceso\.lead_id\}&estado=in\.\(abierta,en_proceso\)/);
  // Lo único que escribe en la observación es «resuelta», con su firma. Nunca verificada ni anulada.
  assert.match(servidor, /estado: "resuelta"/);
  assert.ok(!/estado: "(verificada|anulada|abierta|en_proceso)"/.test(servidor));
  // Lo único que saca es su propia foto recién subida: el renglón repetido de esa misma ruta, o el archivo que no va.
  const saca = servidor.split("\n").filter(l => /method: "DELETE"/.test(l));
  assert.equal(saca.length, 2);
  assert.ok(saca.some(l => /observacion_fotos\?storage_path=eq\.\$\{encodeURIComponent\(ruta\)\}&id=/.test(l)));
  assert.ok(saca.some(l => /const sacarDelDeposito = ruta => alDeposito\(`object\/\$\{DEPOSITO\}\//.test(l)));
  const comprueba = servidor.indexOf("if (!esFotoDeEsteAcceso(ruta, acceso, punto.id))");
  assert.ok(comprueba > 0 && comprueba < servidor.indexOf("await sacarDelDeposito(ruta)"), "y solo después de comprobar que esa ruta es de este enlace y de este punto");
  assert.ok(!/obra_observaciones[^`]*`, \{ method: "DELETE"/.test(servidor), "una observación no se borra nunca");
  assert.equal(firmaDe(perez), "Ing. Pérez · Estructuras S.A.");
  assert.equal(firmaDe(ruiz), "Carpintería Ruiz");
});

test("la foto sube a una ruta que arma el servidor, en la carpeta de esa observación, y solo esa ruta se acepta para ese punto y ese enlace", () => {
  const ruta = rutaDeLaFoto(102, 31, "Foto de la puerta (después).JPG", 1765900000000);
  assert.equal(ruta, "obs-102/solucion-1765900000000-x31-Foto_de_la_puerta__despues_.JPG");
  assert.equal(esFotoDeEsteAcceso(ruta, ruiz, 102), true);
  assert.equal(esFotoDeEsteAcceso(ruta, ruiz, 104), false, "no sirve para otro punto");
  assert.equal(esFotoDeEsteAcceso(ruta, perez, 102), false, "ni para otro enlace");
  for (const mala of ["obs-102/problema-1765900000000-x31-a.jpg", "obs-102/solucion-1765900000000-a.jpg", "obs-102/../obs-104/solucion-1765900000000-x31-a.jpg",
    "proyecto-15/documentos/recibidos/31/1765900000000-a.jpg", "obs-102/solucion-1765900000000-x31-a b.jpg", "", null, 7]) {
    assert.equal(esFotoDeEsteAcceso(mala, ruiz, 102), false, String(mala));
  }
  // Un nombre raro no rompe la ruta ni se sale de la carpeta.
  assert.match(rutaDeLaFoto(102, 31, "../../etc/passwd", 1765900000000), /^obs-102\/solucion-1765900000000-x31-[\w.-]+$/);
  assert.equal(esFotoDeEsteAcceso(rutaDeLaFoto(102, 31, "ñandú á.heic", 1765900000000), ruiz, 102), true);
  assert.equal(rutaDeLaFoto(102, 31, "", 1765900000000), "obs-102/solucion-1765900000000-x31-foto.jpg");
});

test("un nombre con dos puntos seguidos («… p. m..png») también sube: la ruta que arma el servidor pasa su propia comprobación", () => {
  const acceso = { id: 31, lead_id: 15 };
  for (const nombre of ["Captura de pantalla 2026-12-16 a la(s) 1.43.22 p. m..png", "foto..jpg", "...oculta.jpeg", "a...b....heic"]) {
    const ruta = rutaDeLaFoto(102, 31, nombre, 1797400000000);
    assert.ok(!ruta.includes(".."), ruta);
    assert.equal(esFotoDeEsteAcceso(ruta, acceso, 102), true, ruta);
    assert.equal(porQueNoQuedaLaFoto({ ruta }), "", "y sigue siendo una foto por su nombre");
  }
  // Lo mismo en los documentos que sube un externo: «Plano rev..pdf» no se podía adjuntar.
  const recibido = rutaDeRecibido(15, 31, "Plano rev..pdf", 1797400000000);
  assert.equal(esRutaDeEsteAcceso(recibido, acceso), true, recibido);
});

test("lo que sube tiene tope: los permisos se cuentan, y al anotar la foto se mira lo que quedó de verdad", () => {
  // Por día: 20 permisos por punto y 300 por enlace. Cada permiso deja subir un archivo, se anote después o no.
  const dados = (n, punto) => Array.from({ length: n }, () => ({ observacion_id: punto }));
  assert.equal(yaSubioMucho(dados(19, 102), 102), false);
  assert.equal(yaSubioMucho(dados(20, 102), 102), true);
  assert.equal(yaSubioMucho(dados(20, 104), 102), false, "los de otro punto no le cuentan a este");
  assert.equal(yaSubioMucho([...dados(150, 104), ...dados(150, 107)], 102), true, "pero sí al enlace entero");
  assert.equal(yaSubioMucho(null, 102), false);
  // El pedido se anota y después se mira en qué lugar quedó: le toca a los primeros 20 del punto y a los primeros 300 del enlace.
  const enOrden = (n, punto, desde = 1) => Array.from({ length: n }, (_, i) => ({ id: desde + i, observacion_id: punto }));
  const veintitres = enOrden(23, 102);   // 18 de antes y 5 que llegaron a la vez
  assert.deepEqual([19, 20, 21, 22, 23].map(id => leTocaElPermiso(veintitres, id, 102)), [true, true, false, false, false], "de cinco a la vez con 18 dados, salen dos");
  assert.equal(leTocaElPermiso([...enOrden(299, 104), { id: 900, observacion_id: 102 }, { id: 901, observacion_id: 102 }], 900, 102), true, "el 300 del enlace");
  assert.equal(leTocaElPermiso([...enOrden(299, 104), { id: 900, observacion_id: 102 }, { id: 901, observacion_id: 102 }], 901, 102), false, "el 301, no");
  assert.equal(leTocaElPermiso(veintitres, 999, 102), false, "si su pedido no está entre los que se leyeron, no");
  assert.equal(leTocaElPermiso(null, 1, 102), false);
  assert.equal(leTocaElPermiso([{ observacion_id: 102 }], undefined, 102), false);
  // Lo que dijo que iba a subir no alcanza: vale lo que guardó el depósito.
  const ruta = "obs-102/solucion-1797400000000-x31-foto.jpg";
  assert.equal(porQueNoQuedaLaFoto({ ruta, bytes: 3 * 1024 * 1024, tipo: "image/jpeg" }), "");
  assert.match(porQueNoQuedaLaFoto({ ruta, bytes: 21 * 1024 * 1024, tipo: "image/jpeg" }), /pesa 21,0 MB y el tope es 20 MB/);
  assert.match(porQueNoQuedaLaFoto({ ruta, bytes: 1000, tipo: "text/html" }), /Tiene que ser una foto/);
  assert.match(porQueNoQuedaLaFoto({ ruta, bytes: 1000, tipo: "application/pdf" }), /Tiene que ser una foto/);
  assert.match(porQueNoQuedaLaFoto({ ruta, bytes: 1000, tipo: "image/svg+xml" }), /Tiene que ser una foto/, "un SVG no es una foto, aunque se llame .jpg");
  assert.equal(porQueNoQuedaLaFoto({ ruta, bytes: 1000, tipo: "IMAGE/JPEG; charset=binary" }), "");
  assert.equal(porQueNoQuedaLaFoto({ ruta: ruta.replace(".jpg", ".heic"), bytes: 1000, tipo: "image/heic" }), "");
  assert.equal(porQueNoQuedaLaFoto({ ruta: ruta.replace(".jpg", ".heic"), bytes: 1000, tipo: "application/octet-stream" }), "", "un HEIC que el teléfono mandó sin tipo pasa por su nombre");
  assert.match(porQueNoQuedaLaFoto({ ruta: ruta.replace(".jpg", ".exe"), bytes: 1000, tipo: "image/jpeg" }), /Tiene que ser una foto/);
  assert.equal(porQueNoQuedaLaFoto({ ruta }), "", "lo que el depósito no informa no se rechaza");

  const servidor = sinComentarios(leer("../api/_entregaDelExterno.js"));
  // El permiso: primero la cuenta (si no se puede contar, no se da), después se anota, y recién ahí se pide al depósito.
  const cuenta = servidor.indexOf("entrega_subidas?acceso_id=eq.${Number(acceso.id)}&created_at=gte.${desde}");
  const anota = servidor.indexOf('rest("entrega_subidas", { method: "POST"');
  const permiso = servidor.indexOf("object/upload/sign/${DEPOSITO}/${porPartes(ruta)}");
  assert.ok(cuenta > 0 && cuenta < anota && anota < permiso);
  assert.match(servidor, /if \(!antes\.ok\) return noSePuede\(\);\s*if \(yaSubioMucho\(await antes\.json\(\)\.catch\(\(\) => \[\]\), punto\.id\)\) return sonMuchas\(\);/);
  assert.match(servidor, /if \(mio\?\.id == null\) return noSePuede\(\);\s*const despues = await losDeHoy\(\);\s*if \(!despues\.ok\) return noSePuede\(\);\s*if \(!leTocaElPermiso\(await despues\.json\(\)\.catch\(\(\) => \[\]\), mio\.id, punto\.id\)\) return sonMuchas\(\);/);
  assert.match(servidor, /const noSePuede = \(\) => res\.status\(503\)/);
  assert.match(servidor, /const sonMuchas = \(\) => res\.status\(429\)/);
  assert.ok(servidor.indexOf("leTocaElPermiso(await despues.json()") < servidor.indexOf("object/upload/sign/${DEPOSITO}/${porPartes(ruta)}"), "y recién si le toca se pide el permiso al depósito");
  // Al anotarla: se mira lo que quedó, se vuelve a contar el tope de fotos, y lo que no va se saca del depósito.
  assert.match(servidor, /const noQueda = porQueNoQuedaLaFoto\(\{ ruta, \.\.\.\(quedo \|\| \{\}\) \}\);\s*if \(noQueda\) \{ await sacarDelDeposito\(ruta\); return res\.status\(400\)/);
  assert.match(servidor, /if \(yaTiene\.length >= FOTOS_POR_PUNTO\) \{ await sacarDelDeposito\(ruta\); return res\.status\(429\)/);
  assert.ok(servidor.indexOf("const gemela = yaTiene.find(f => f.storage_path === ruta);") > 0 && servidor.indexOf("if (gemela) return res.status(200)") < servidor.indexOf("if (yaTiene.length >= FOTOS_POR_PUNTO) { await sacarDelDeposito(ruta)"), "una foto que ya quedó anotada no se saca");
  // Y lo que puede pasar de 1.000 filas se pide por tandas: una foto recién subida no se pierde por el corte de la base.
  assert.match(servidor, /porIds\(ids, lista => `observacion_fotos\?observacion_id=\$\{lista\}&select=id,observacion_id,momento,storage_path,created_at&order=id`\)/);
  assert.match(servidor, /`\$\{ruta\}&limit=\$\{TANDA\}&offset=\$\{desde\}`/);

  // La 518: la cuenta de los permisos. La escribe y la lee solo el servidor.
  const sql = leer("../supabase/migrations/518_lo_que_sube_un_externo_a_la_lista_de_entrega.sql").replace(/--.*$/gm, "");
  assert.match(sql, /create table if not exists public\.entrega_subidas/);
  assert.match(sql, /organizacion_id bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\)/);
  assert.match(sql, /acceso_id\s+bigint not null references public\.documento_accesos\(id\) on delete cascade/);
  assert.match(sql, /alter table public\.entrega_subidas enable row level security/);
  assert.match(sql, /revoke all on public\.entrega_subidas from public, anon, authenticated/);
  assert.ok(!/create policy/.test(sql) && !/to (anon|authenticated)/.test(sql), "sin ninguna regla: ni el equipo ni nadie de afuera la lee");
  assert.ok(!/alter table public\.(?!entrega_subidas)/.test(sql) && !/drop table|drop column/i.test(sql), "no toca nada de lo que ya existe");
});

test("si el equipo devuelve un punto, la foto de antes ya no alcanza: hace falta una nueva, y se le dice por qué", () => {
  // Lo que anota FOREMAN al devolverlo es lo que busca el servidor: si un día cambia la frase, esta prueba avisa.
  assert.ok(leer("../src/modules/observaciones/observaciones.js").includes("await anotar(obs.id, `" + SE_DEVOLVIO + "${motivo ? `: ${motivo}` : \".\"}`, quien);"));
  const notas = [
    { observacion_id: 102, texto: "Se revisó y no quedó bien: sigue rozando abajo", de_cliente: false, created_at: "2026-12-16T15:00:00+00:00" },
    { observacion_id: 102, texto: "Se revisó y no quedó bien.", de_cliente: false, created_at: "2026-12-14T15:00:00+00:00" },
    { observacion_id: 102, texto: "Lo marcó resuelto desde su enlace. Falta verificarlo.", de_cliente: false, created_at: "2026-12-16T18:00:00+00:00" },
    { observacion_id: 107, texto: "Se revisó y no quedó bien: lo dice el cliente", de_cliente: true, created_at: "2026-12-16T15:00:00+00:00" },
    { observacion_id: 104, texto: "Se revisó y no quedó bien.", de_cliente: false, created_at: "2026-12-15T10:00:00+00:00" },
  ];
  const devueltas = devolucionesDe(notas);
  assert.deepEqual(devueltas[102], { el: "2026-12-16T15:00:00+00:00", motivo: "sigue rozando abajo" }, "vale la última devolución");
  assert.deepEqual(devueltas[104], { el: "2026-12-15T10:00:00+00:00", motivo: "" });
  assert.equal(devueltas[107], undefined, "lo que escribió el cliente no es una devolución del equipo");

  const antes = { observacion_id: 102, momento: "solucion", created_at: "2026-12-15T20:00:00+00:00" };
  const despues = { observacion_id: 102, momento: "solucion", created_at: "2026-12-16T15:00:01.5+00:00" };
  assert.equal(tieneFotoQueSirve({ id: 102 }, [antes], null), true, "sin devolución, cualquier foto de cómo quedó sirve");
  assert.equal(tieneFotoQueSirve({ id: 102 }, [antes], devueltas[102]), false, "la de antes ya la vieron");
  assert.equal(tieneFotoQueSirve({ id: 102 }, [antes, despues], devueltas[102]), true);
  assert.equal(tieneFotoQueSirve({ id: 102 }, [{ ...despues, momento: "problema" }], devueltas[102]), false);
  assert.equal(tieneFotoQueSirve({ id: 102 }, [{ ...despues, observacion_id: 104 }], devueltas[102]), false);

  // En su página: el punto dice que se lo devolvieron y pide la foto, aunque tenga una de antes.
  const conFotoVieja = [...fotos, { id: 9, observacion_id: 102, momento: "solucion", storage_path: "obs-102/solucion-9-x31-a.jpg", created_at: "2026-12-15T20:00:00+00:00" }];
  const ver = fotosDe => listasQueVe({ acceso: ruiz, recorridos, observaciones, fotos: fotosDe, responsables, firmadas: { ...firmadas, "obs-102/solucion-9-x31-a.jpg": "https://deposito.test/f9" }, devueltas, hoy: "2026-12-16" })[0];
  const devuelto = ver(conFotoVieja).puntos.find(p => p.id === 102);
  assert.deepEqual([devuelto.despues.length, devuelto.faltaLaFoto, devuelto.devuelto], [1, true, { el: "2026-12-16T15:00:00+00:00", motivo: "sigue rozando abajo" }]);
  const conLaNueva = ver([...conFotoVieja, { id: 10, observacion_id: 102, momento: "solucion", storage_path: "obs-102/solucion-10-x31-b.jpg", created_at: "2026-12-16T19:00:00+00:00" }]).puntos.find(p => p.id === 102);
  assert.equal(conLaNueva.faltaLaFoto, false);
  // Solo mientras lo tiene que arreglar: el que ya volvió a marcar (104, resuelto) no lleva el cartel. Y nunca en el punto de otro.
  assert.equal("devuelto" in ver(conFotoVieja).puntos.find(p => p.id === 104), false);
  assert.equal("devuelto" in ver(conFotoVieja).puntos.find(p => p.id === 107), false);
  assert.equal("devuelto" in laDeRuiz()[0].puntos.find(p => p.id === 102), false, "sin devolución, nada");

  assert.equal(devueltoDice(devueltas[102]), "El equipo lo revisó el 16 dic y no quedó bien: «sigue rozando abajo»");
  assert.equal(devueltoDice(devueltas[104]), "El equipo lo revisó el 15 dic y no quedó bien.");
  assert.equal(devueltoDice(null), "");
  assert.match(faltaLaFotoDice({ devuelto: devueltas[102], despues: [{ id: 9 }] }), /Subí una foto nueva de cómo quedó: la anterior ya la vio el equipo/);
  assert.match(faltaLaFotoDice({ devuelto: devueltas[102], despues: [] }), /Subí primero la foto de cómo quedó/, "si nunca subió ninguna, no hay «anterior»");
  assert.match(faltaLaFotoDice({}), /Subí primero la foto de cómo quedó/);
  // De lo que se conversó se leen solo SUS puntos por arreglar; lo de los demás no se pide.
  const servidor = sinComentarios(leer("../api/_entregaDelExterno.js"));
  assert.match(servidor, /const porArreglar = observaciones\.filter\(o => puedeMarcar\(o\) && nombraA\(o\.responsable_externo, acceso\)\)\.map\(o => o\.id\);/);
  assert.match(servidor, /porIds\(porArreglar, lista => `observacion_notas\?observacion_id=\$\{lista\}/);
});

test("un momento guardado en la base se dice con el día de Ecuador, no con el de Londres", () => {
  assert.equal(diaDeUnMomento("2026-12-17T01:30:00+00:00"), "2026-12-16", "las 20:30 del 16");
  assert.equal(diaDeUnMomento("2026-12-16T15:00:00Z"), "2026-12-16");
  assert.equal(diaDeUnMomento("2026-12-16"), "2026-12-16", "una fecha sola queda como está");
  assert.equal(diaDeUnMomento(""), "");
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "terminada", resueltaEl: "2026-12-17T01:30:00+00:00", queLeFalta: "Falta el visto bueno del equipo" }), "Terminada el 16 dic. Falta el visto bueno del equipo.");
});

test("por ahí entra solo una foto, de hasta 20 MB", () => {
  assert.equal(porQueNoEntraLaFoto({ nombre: "quedo.jpg", tamano: 900000 }), "");
  assert.equal(porQueNoEntraLaFoto({ nombre: "IMG_0042.HEIC", tamano: 3e6 }), "");
  assert.match(porQueNoEntraLaFoto({ nombre: "factura.pdf", tamano: 900000 }), /Tiene que ser una foto/);
  assert.match(porQueNoEntraLaFoto({ nombre: "quedo.jpg", tamano: 21 * 1024 * 1024 }), /pesa 21,0 MB y el tope es 20 MB/);
  assert.match(porQueNoEntraLaFoto({ nombre: "", tamano: 10 }), /Falta la foto/);
  assert.match(porQueNoEntraLaFoto({ nombre: "quedo.jpg", tamano: 0 }), /Falta la foto/);
});

test("lo de la lista entra por el mismo enlace de sus documentos: primero se comprueba la llave, y sus pedidos no cargan los documentos", () => {
  assert.deepEqual(["entregas", "punto-foto-permiso", "punto-foto-lista", "punto-resuelto", "ver", "archivo", "comentar", "subir-permiso", undefined].map(ES_DE_LA_ENTREGA),
    [true, true, true, true, false, false, false, false, false]);
  const externo = sinComentarios(leer("../api/_externo.js"));
  const llave = externo.indexOf("const motivo = porQueNoSirve(acceso);");
  const rechazo = externo.indexOf("if (motivo) return res.status(acceso ? 410 : 404)");
  const lista = externo.indexOf("if (ES_DE_LA_ENTREGA(que)) return entregaDelExterno(req, res, acceso);");
  const documentos = externo.indexOf("const todo = await cargar(acceso);");
  assert.ok(llave > 0 && rechazo > llave && lista > rechazo && documentos > lista, "llave → lista de entrega → documentos, en ese orden");
  // Al abrir el enlace salen las listas junto con los documentos; si las listas fallan, los documentos se ven igual.
  assert.match(externo, /entregasDelExterno\(acceso\)\.catch\(\(\) => \[\]\)/);
  // Sigue siendo una sola función de Vercel: el plan deja doce.
  const puerta = leer("../api/documentos.js");
  assert.match(puerta, /const HACE = \{ traer, externo, entrega \};/);
});

// ── A quién se le manda ──

const usuarios = [{ id: 4, nombre: "Luis Paredes", email: "luis@ejemplo.test", activo: true }, { id: 5, nombre: "Ana Mora", email: "", activo: true }];
const porObservacion = { 101: [{ usuario_id: 4, nombre: "Luis Paredes" }], 102: [{ usuario_id: 5, nombre: "Ana Mora" }] };
const deLaLista = observaciones.filter(o => o.recorrida_id === 7);
const paraMandar = (mas = {}) => aQuienesMandar({ observaciones: deLaLista, responsables: porObservacion, usuarios, accesos: [ruiz, perez, { id: 33, nombre: "Vidriería Central", token: "c".repeat(48) }], avisos: [], hoy: "2026-12-16", ...mas });

test("a quién se le puede mandar: los del equipo, los externos que se llaman como quedó escrito, y los escritos a mano que no son de nadie", () => {
  const q = paraMandar();
  // De cada uno: cuántos tiene, cuántos le FALTAN (nadie los marcó terminados), cuántos ESPERAN el visto bueno, cuántos están sin cerrar y cuántos tiene por arreglar.
  const cuenta = f => [f.id, f.nombre, f.puntos, f.faltan, f.esperan, f.sinCerrar, f.porArreglar];
  assert.deepEqual(q.equipo.map(cuenta), [[5, "Ana Mora", 1, 1, 0, 1, 1], [4, "Luis Paredes", 1, 0, 1, 1, 0]], "al de Luis no le falta ni le queda nada por arreglar: espera el visto bueno (el cliente dijo «todavía no»)");
  assert.deepEqual(q.externos.map(cuenta), [[31, "Carpintería Ruiz", 2, 1, 1, 2, 1], [32, "Ing. Pérez", 1, 1, 0, 1, 1]], "lo anulado no cuenta, y el mismo nombre escrito de dos maneras es uno");
  assert.deepEqual(q.sueltos.map(f => [f.nombre, f.puntos, f.ids]), [["Pintor Gómez", 1, [103]]], "el pintor está escrito a mano y no es ningún externo");
  assert.equal(q.sinNadie, 0);
  assert.deepEqual(q.libres.map(a => a.id), [33], "el externo del proyecto que no figura en la lista queda para elegirlo");
  // Sin responsable de ninguna clase: se dice cuántos son, porque no le llegan a nadie.
  assert.equal(aQuienesMandar({ observaciones: [punto(1), punto(2, { estado: "anulada" }), punto(3, { responsable_id: 4, responsable_nombre: "Luis" })] }).sinNadie, 1);
  // Si la observación no tiene la lista de responsables, vale el responsable de antes.
  assert.deepEqual(aQuienesMandar({ observaciones: [punto(3, { responsable_id: 4, responsable_nombre: "Luis" })], usuarios }).equipo.map(f => [f.id, f.nombre]), [[4, "Luis Paredes"]]);
});

test("un punto escrito con el nombre de la empresa es de todos los externos de esa empresa", () => {
  const socio = { id: 34, nombre: "Arq. Gómez", empresa: "Estructuras S.A.", token: "d".repeat(48) };
  const q = paraMandar({ accesos: [ruiz, perez, socio] });
  assert.deepEqual(q.externos.map(f => f.id).sort(), [31, 32, 34]);
  assert.deepEqual(q.externos.filter(f => f.id !== 31).map(f => f.puntos), [1, 1]);
});

test("va marcado quien tiene algo por arreglar y se le puede mandar; al que no se puede, se le dice por qué", () => {
  const q = paraMandar();
  const [ana, luis] = q.equipo, [deRuiz, dePerez] = q.externos;
  assert.equal(porQueNoPorCorreo(luis), "");
  assert.equal(vaMarcado(luis), false, "ya no tiene nada por arreglar");
  assert.match(porQueNoPorCorreo(ana), /No tiene correo en su ficha/);
  assert.equal(vaMarcado(ana), false);
  assert.equal(porQueNoPorCorreo(deRuiz), "");
  assert.equal(vaMarcado(deRuiz), true);
  assert.match(porQueNoPorCorreo(dePerez), /No tiene correo: ponéselo, o copiá el enlace/);
  assert.match(porQueNoPorCorreo(q.sueltos[0]), /Todavía no tiene enlace/);
  // El enlace vale todo el día en que vence; vencido o desactivado, no se manda.
  assert.deepEqual(enlaceDelExternoDice({ token: "x", vence_el: "2026-12-16" }, "2026-12-16"), { vale: true, dice: "enlace hasta el 16/12/2026" });
  assert.deepEqual(enlaceDelExternoDice({ token: "x", vence_el: "2026-12-15" }, "2026-12-16"), { vale: false, vencido: true, dice: "su enlace venció el 15/12/2026" });
  assert.deepEqual(enlaceDelExternoDice({ token: "x", cortado_at: "2026-12-01T00:00:00Z" }, "2026-12-16"), { vale: false, cortado: true, dice: "su enlace está desactivado" });
  assert.deepEqual(enlaceDelExternoDice({ token: "x" }, "2026-12-16"), { vale: true, dice: "enlace sin vencimiento" });
  const vencido = paraMandar({ accesos: [{ ...ruiz, vence_el: "2026-12-01" }] }).externos[0];
  assert.equal(porQueNoPorCorreo(vencido), "Su enlace venció el 1/12/2026: extendelo para que pueda entrar.");
  assert.equal(vaMarcado(vencido), false);
  assert.match(porQueNoPorCorreo(paraMandar({ accesos: [{ ...ruiz, cortado_at: "2026-12-01T00:00:00Z" }] }).externos[0]), /desactivado/);
  assert.deepEqual([esCorreo("a@b.co"), esCorreo(" a@b.co "), esCorreo("a@b"), esCorreo(""), esCorreo(null)], [true, true, false, false, false]);
});

test("de cada uno se ve cuánto le falta, y cuándo se le mandó por última vez", () => {
  const q = paraMandar({ avisos: [
    { usuario_id: 4, acceso_id: null, created_at: "2026-12-15T10:00:00Z" }, { usuario_id: 4, acceso_id: null, created_at: "2026-12-16T09:00:00Z" },
    { usuario_id: null, acceso_id: 31, created_at: "2026-12-14T18:00:00Z" },
  ] });
  assert.equal(q.equipo.find(f => f.id === 4).mandadoEl, "2026-12-16T09:00:00Z");
  assert.equal(q.equipo.find(f => f.id === 5).mandadoEl, null);
  assert.equal(q.externos.find(f => f.id === 31).mandadoEl, "2026-12-14T18:00:00Z");
  assert.equal(q.externos.find(f => f.id === 32).mandadoEl, null);
  // A quien ya se le mandó no le queda la casilla puesta: volver a mandársela se decide a mano.
  const deRuiz = q.externos.find(f => f.id === 31);
  assert.deepEqual([deRuiz.porArreglar, porQueNoPorCorreo(deRuiz), vaMarcado(deRuiz)], [1, "", false]);
  assert.equal(vaMarcado({ ...deRuiz, mandadoEl: null }), true);
  assert.deepEqual([{ puntos: 3, faltan: 2 }, { puntos: 1, faltan: 1 }, { puntos: 1, faltan: 0 }, { puntos: 4, faltan: 0 }].map(cuantoLeFalta),
    ["faltan 2 de 3", "falta 1 de 1", "el suyo está cerrado", "sus 4 están cerrados"]);
  // Lo que terminó y todavía no está cerrado no le falta: espera el visto bueno (Hernán, 25/12/2026).
  assert.deepEqual([{ puntos: 3, faltan: 2, esperan: 1 }, { puntos: 4, faltan: 0, esperan: 3 }, { puntos: 1, faltan: 0, esperan: 1 }].map(cuantoLeFalta),
    ["faltan 2 de 3 · 1 espera visto bueno", "todo terminado · 3 esperan visto bueno", "todo terminado · 1 espera visto bueno"]);
  // En verde, recién con todo lo suyo cerrado.
  assert.equal((leer("../src/modules/observaciones/entrega/MandarALosResponsables.jsx").match(/color: f\.sinCerrar \? colors\.inkSoft : colors\.success \}\}>\{cuantoLeFalta\(f\)\}<\/span>/g) || []).length, 2);
});

test("el servidor no le cree a la pantalla: de cada persona vuelve a contar sus puntos, y el enlace de un externo tiene que servir", () => {
  const filas = [{ observacion_id: 101, usuario_id: 4 }, { observacion_id: 102, usuario_id: 5 }];
  assert.deepEqual(puntosDelUsuario(4, deLaLista, filas).map(o => o.id), [101]);
  assert.deepEqual(puntosDelUsuario(9, deLaLista, filas), []);
  // El responsable de antes vale solo si la observación no tiene a nadie en la lista de responsables.
  const viejas = [punto(1, { responsable_id: 4 }), punto(2, { responsable_id: 4 }), punto(3, { responsable_id: 4, estado: "anulada" })];
  assert.deepEqual(puntosDelUsuario(4, viejas, [{ observacion_id: 2, usuario_id: 5 }]).map(o => o.id), [1]);
  assert.deepEqual(puntosDelExterno(ruiz, deLaLista).map(o => o.id), [102, 104], "lo anulado no se manda");
  assert.deepEqual(puntosDelExterno({ nombre: "Vidriería Central" }, deLaLista), []);
  assert.equal(porQueNoSirveSuEnlace(ruiz, "2026-12-16"), "");
  assert.match(porQueNoSirveSuEnlace({ ...ruiz, vence_el: "2026-12-15" }, "2026-12-16"), /venció/);
  assert.match(porQueNoSirveSuEnlace({ ...ruiz, cortado_at: "2026-12-01T00:00:00Z" }, "2026-12-16"), /desactivado/);
  assert.match(porQueNoSirveSuEnlace({ ...ruiz, token: "" }, "2026-12-16"), /No tiene enlace/);
  // El correo le dice a cada uno los mismos números que ve: el externo, los de su página; el del equipo, los de la lista entera.
  const [suPagina] = laDeRuiz();
  assert.deepEqual(cuentaDeLaLista(deLaLista, ruiz), { total: suPagina.total, faltan: suPagina.faltan, esperan: suPagina.esperan });
  assert.deepEqual(cuentaDeLaLista(deLaLista, ruiz), { total: 4, faltan: 2, esperan: 2 });
  assert.deepEqual(cuentaDeLaLista(deLaLista), { total: 5, faltan: 3, esperan: 2 }, "para el equipo cuenta también lo que es solo para adentro");
  // Falta lo que nadie marcó terminado; lo terminado espera el visto bueno hasta estar cerrado: con el del equipo y el del cliente, ese punto ya no espera.
  const conElVistoDelCliente = deLaLista.map(o => (o.id === 101 ? { ...o, cliente_visto_at: "2026-12-16T20:00:00Z", cliente_conforme: true } : o));
  assert.deepEqual(cuentaDeLaLista(conElVistoDelCliente), { total: 5, faltan: 3, esperan: 1 });

  const aviso = sinComentarios(leer("../api/_avisoDeEntrega.js"));
  assert.match(aviso, /if \(!cuenta\) return res\.status\(401\)/, "mandar pide la sesión de alguien del equipo");
  assert.match(aviso, /if \(recorrido\.tipo !== ENTREGA\) return res\.status\(400\)/);
  // El correo sale al que está guardado, nunca a uno que venga en el pedido; y el enlace tiene que ser de ESE proyecto.
  assert.ok(!/req\.body\?\.(email|correo|para)/.test(aviso));
  assert.match(aviso, /documento_accesos\?id=\$\{enLista\(accesoIds\)\}&lead_id=eq\.\$\{recorrido\.lead_id\}/);
  assert.match(aviso, /usuarios\?id=\$\{enLista\(usuarioIds\)\}&select=id,nombre,email,activo/, "de `usuarios` se piden las columnas por su nombre");
  assert.ok(!/usuarios\?[^`]*select=\*/.test(aviso));
  // Queda la constancia, y en pruebas no sale nada ni se anota como mandado.
  assert.match(aviso, /\.\.\.cuentaDeLaLista\(observaciones, a\)/, "al externo, la cuenta de lo que le sale por su enlace");
  // No alcanza con tener sesión: la manda quien tiene el punch list (el Director, siempre), y el servidor lo vuelve a mirar:
  // lo de su cargo y lo que se le puso a esa persona.
  assert.match(aviso, /if \(!\(await tieneElPunchListEnLaBase\(quien\)\)\) return res\.status\(403\)/);
  assert.match(aviso, /if \(usuario\.rol === "owner"\) return true;/);
  assert.match(aviso, /permisos_rol\?rol=eq\.\$\{encodeURIComponent\(usuario\.rol \|\| ""\)\}&permiso=\$\{cuales\}&select=permiso,activo/);
  assert.match(aviso, /usuario_permisos\?usuario_id=eq\.\$\{Number\(usuario\.id\) \|\| 0\}&permiso=\$\{cuales\}&select=permiso,activo/);
  assert.match(aviso, /return tieneElPunchList\(usuario, delCargo, deLaPersona\);/);
  assert.ok(aviso.indexOf("await tieneElPunchListEnLaBase(quien)") < aviso.indexOf("obra_recorridas?id=eq."), "antes de leer nada de la lista");
  // Los correos salen de a uno y con una pausa (el servicio acepta dos por segundo); si igual choca, un reintento.
  assert.match(aviso, /if \(salioAlguno\) await pausa\(PAUSA_MS\);/);
  assert.match(aviso, /if \(r\?\.error && esTope\(r\.error\)\) \{ await pausa\(1500\); r = await enviar\(\); \}/);
  // A la misma persona: ni dos veces seguidas, ni más de cinco en un día. Y si no llegó a salir, se dice.
  assert.match(aviso, /return dice\(false, "Se le acaba de mandar\."\)/);
  assert.match(aviso, /if \(yaSeLeMando\.length >= VECES_AL_DIA\) return dice\(false, `Hoy ya se le mandó \$\{VECES_AL_DIA\} veces\.`\)/);
  assert.match(aviso, /if \(Date\.now\(\) - empezo > TIEMPO_MS\) return dice\(false, "No se llegó a mandar/);
  // La llave va al correo solo si tiene forma de llave, y escrita para una dirección.
  assert.match(aviso, /if \(!acceso\?\.token \|\| !esLlave\(acceso\.token\)\) return "No tiene enlace\."/);
  assert.match(aviso, /enlace: `\$\{APP\}\/\?docs=\$\{encodeURIComponent\(a\.token\)\}`/);
  assert.match(porQueNoSirveSuEnlace({ ...ruiz, token: 'aaaa"><script>' }, "2026-12-16"), /No tiene enlace/);
  // De cada punto pide también lo que hace falta para saber en cuál de los seis estados está: su hora de ingreso y si
  // alguien lo puso en espera de confirmación.
  assert.match(aviso, /responsable_externo,visible_cliente,resuelta_at,cliente_visto_at,cliente_conforme&order=id/);
  assert.match(aviso, /const \[horarios, enEspera\] = await Promise\.all\(\[horariosDe\(observaciones\.map\(o => o\.id\)\), enEsperaDe\(observaciones\.map\(o => o\.id\)\)\]\);/);
  assert.match(aviso, /rest\("entrega_avisos", \{ method: "POST"/);
  assert.ok(aviso.indexOf("if (r?.vistaPrevia)") < aviso.indexOf('rest("entrega_avisos", { method: "POST"'), "lo que no salió no queda anotado como mandado");
});

test("el correo: al externo, de usted y con su enlace; al del equipo, con la puerta de FOREMAN y sin ninguna llave; lo que escribió una persona va escapado", () => {
  const puntos = [{ numero: 2, titulo: "Puerta <b>roza</b> el piso", ubicacion: "Dormitorio 2", fecha_limite: "2026-12-20", estado: "abierta" }, { numero: 4, titulo: "Zócalo suelto", estado: "resuelta" }];
  const enlace = "https://foreman.test/?docs=" + "a".repeat(48);
  const afuera = correoDeLaLista({ nombre: "Carpintería Ruiz", deAfuera: true, proyecto: "Casa Lasso", fecha: "2026-12-14", puntos, total: 11, faltan: 8, enlace, venceEl: "2027-01-15", manda: "Hernán" });
  assert.equal(afuera.asunto, "Casa Lasso · Lista de entrega: 2 puntos a su cargo");
  assert.ok(afuera.cuerpo.includes(`href="${enlace}"`));
  assert.match(afuera.cuerpo, /le envía la lista de entrega \(punch list\)/);
  assert.match(afuera.cuerpo, /Tiene <strong>2 puntos<\/strong> a su cargo; por arreglar, <strong>1<\/strong>\./);
  assert.match(afuera.cuerpo, /del recorrido del 14 de diciembre de 2026/);
  assert.match(afuera.cuerpo, /Para el 20 de diciembre/);
  assert.ok(afuera.cuerpo.includes(">Abierta<") && afuera.cuerpo.includes(">Terminada: falta el visto bueno<"), "los estados, con las mismas palabras que en su página");
  // Con su fecha y su hora de ingreso, el punto «se está ejecutando»: el correo lo dice igual que la pantalla.
  assert.ok(correoDeLaLista({ nombre: "Carpintería Ruiz", deAfuera: true, puntos: [{ ...puntos[0], hora_ingreso: "08:00" }], total: 1, faltan: 1, enlace }).cuerpo.includes(">Se está ejecutando<"));
  assert.equal(estadoEnElCorreo({ estado: "verificada", visible_cliente: false }), "Cerrada");
  assert.match(afuera.cuerpo, /puede subir la foto de cómo quedó y marcarlo terminado; después el equipo le da el visto bueno en obra\./);
  assert.match(afuera.cuerpo, /La lista tiene 11 puntos en total; faltan 8\./);
  // El pie del correo dice la misma cuenta que la pantalla: lo que falta, y lo terminado que espera el visto bueno (25/12/2026).
  const pie = cuenta => correoDeLaLista({ nombre: "Carpintería Ruiz", deAfuera: true, puntos, enlace, ...cuenta }).cuerpo.match(/La lista tiene [^<]*\./)[0];
  assert.equal(pie({ total: 40, faltan: 25, esperan: 15 }), "La lista tiene 40 puntos en total; faltan 25 y 15 esperan visto bueno.");
  assert.equal(pie({ total: 40, faltan: 1, esperan: 1 }), "La lista tiene 40 puntos en total; falta 1 y 1 espera visto bueno.");
  assert.equal(pie({ total: 40, faltan: 0, esperan: 40 }), "La lista tiene 40 puntos en total: están todos terminados y 40 esperan visto bueno.");
  assert.equal(pie({ total: 40, faltan: 0, esperan: 0 }), "La lista tiene 40 puntos en total: están todos cerrados.");
  assert.match(afuera.cuerpo, /El enlace es personal: no lo reenvíe\. Vale hasta el 15 de enero de 2027\./);
  assert.ok(afuera.cuerpo.includes("Puerta &lt;b&gt;roza&lt;/b&gt; el piso") && !afuera.cuerpo.includes("<b>roza</b>"), "el título va escapado");
  assert.ok(!afuera.cuerpo.includes("Abrir FOREMAN"));

  const adentro = correoDeLaLista({ nombre: "Luis Paredes", proyecto: "Casa Lasso", fecha: "2026-12-14", puntos: [puntos[1]], total: 11, faltan: 8, enlace, manda: "Hernán", app: "https://foreman.test" });
  assert.equal(adentro.asunto, "Casa Lasso · Lista de entrega: 1 punto a tu cargo");
  assert.match(adentro.cuerpo, /te manda la lista de entrega/);
  assert.ok(adentro.cuerpo.includes(">Terminada: falta el visto bueno<"), "adentro, lo mismo");
  assert.match(adentro.cuerpo, /Tenés <strong>1 punto<\/strong> a tu cargo: ya está terminado, falta el visto bueno\./);
  // Cómo sigue la frase, según en qué están sus puntos: en singular y en plural, y sin decir «terminados» de lo ya cerrado.
  // «cerrada» es un punto con el visto bueno del equipo que no necesita el del cliente, o que ya lo tiene.
  const en = (...estados) => comoVanSusPuntos(estados.map(estado => (estado === "cerrada" ? { estado: "verificada", visible_cliente: false } : { estado })));
  assert.equal(en("abierta", "en_proceso", "resuelta"), "; por arreglar, <strong>2</strong>");
  assert.equal(en("resuelta", "resuelta"), ": ya están terminados, falta el visto bueno");
  assert.equal(en("cerrada"), ": ya está cerrado");
  assert.equal(en("cerrada", "cerrada"), ": ya están todos cerrados");
  assert.equal(en("cerrada", "resuelta", "cerrada"), ": no queda ninguno por arreglar; falta el visto bueno de <strong>1</strong>");
  // Con el visto bueno del equipo y sin el del cliente, todavía está terminado: falta uno.
  assert.equal(en("verificada"), ": ya está terminado, falta el visto bueno");
  assert.ok(adentro.cuerpo.includes('href="https://foreman.test"') && adentro.cuerpo.includes("Abrir FOREMAN"));
  assert.ok(!adentro.cuerpo.includes("docs="), "al del equipo no le va el enlace de nadie");
  // Dónde está, adentro de FOREMAN: en «Punch list», su entrada del menú (16/12/2026). Y quien no tiene esa
  // entrada —es del CDE— la ve en Observaciones: el correo dice las dos cosas, porque no sabe cuál le toca.
  assert.match(adentro.cuerpo, /La lista completa está en el menú, en «Punch list», adentro de Casa Lasso\. Ahí se sube la foto de cómo quedó cada punto y se marca terminado\./);
  assert.match(adentro.cuerpo, /Si en tu menú no está «Punch list», buscala en «Observaciones», en el mismo proyecto: es el recorrido «Punch list» del 14 de diciembre de 2026\. Ahí, terminado se marca con el botón «Resuelta»\./);
  assert.ok(!adentro.cuerpo.includes("recorrido «Entrega»"), "ya no se llama «Entrega»");
  assert.ok(!afuera.cuerpo.includes("«Punch list»") && !afuera.cuerpo.includes("Observaciones"), "al externo no se le habla del menú de FOREMAN: entra por su enlace");
  assert.equal(fechaLarga("2026-12-14"), "14 de diciembre de 2026");
  assert.equal(fechaLarga(""), "");
});

// ── Lo que lee el externo ──

test("al externo se le dice cuánto falta de la lista, cuánto de lo suyo, y en qué quedó cada punto", () => {
  assert.deepEqual([{ total: 11, faltan: 8 }, { total: 11, faltan: 1 }, { total: 3, faltan: 0 }, { total: 1, faltan: 0 }, { total: 0, faltan: 0 }].map(cuantoFaltaDeLaLista),
    ["Faltan 8 de 11", "Falta 1 de 11", "Los 3 puntos están cerrados.", "El único punto está cerrado.", ""]);
  // Lo terminado que no está cerrado no falta: espera el visto bueno. Y la lista está completa, en verde, recién con todo cerrado.
  assert.deepEqual([{ total: 11, faltan: 8, esperan: 2 }, { total: 11, faltan: 0, esperan: 11 }, { total: 11, faltan: 0, esperan: 1 }].map(cuantoFaltaDeLaLista),
    ["Faltan 8 de 11 · 2 esperan visto bueno", "Todo terminado · 11 esperan visto bueno", "Todo terminado · 1 espera visto bueno"]);
  assert.deepEqual([{ total: 3, faltan: 0, esperan: 0 }, { total: 3, faltan: 0, esperan: 1 }, { total: 3, faltan: 1, esperan: 0 }, { total: 0 }, null].map(estaCompleta), [true, false, false, false, false]);
  assert.match(leer("../src/modules/observaciones/entrega/ListaDelExterno.jsx"), /color: estaCompleta\(l\) \? colors\.success : colors\.ink, lineHeight: 1\.25 \}\}>\{cuantoFaltaDeLaLista\(l\)\}<\/div>/);
  assert.equal(loSuyoDice({ mios: 3, meFaltan: 3, porHacer: 2 }), "Tenés 3 puntos a tu cargo: 2 por arreglar.");
  assert.equal(loSuyoDice({ mios: 2, meFaltan: 2, porHacer: 0 }), "Tenés 2 puntos a tu cargo: ya los marcaste, falta el visto bueno.");
  assert.equal(loSuyoDice({ mios: 1, meFaltan: 1, porHacer: 0 }), "Tenés 1 punto a tu cargo: ya lo marcaste, falta el visto bueno.");
  assert.equal(loSuyoDice({ mios: 2, meFaltan: 0, porHacer: 0 }), "Tenés 2 puntos a tu cargo: ya están cerrados.");
  assert.equal(loSuyoDice({ mios: 1, meFaltan: 0, porHacer: 0 }), "Tenés 1 punto a tu cargo: ya está cerrado.");
  assert.equal(loSuyoDice({ mios: 0 }), "");
  // Las nueve y media de la noche del 15, en Ecuador, es el 15: no el 16 de Londres.
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "terminada", resueltaEl: "2026-12-16T02:30:00Z", resueltaPor: "Carpintería Ruiz", queLeFalta: "Faltan los dos vistos buenos" }),
    "Terminada el 15 dic por Carpintería Ruiz. Faltan los dos vistos buenos.");
  // El «todavía no» del cliente se le dice en su propio renglón, con lo que escribió: acá no se repite.
  const dijoQueNo = { mio: true, estadoDelPunto: "terminada", estado: "resuelta", cliente: { conforme: false, nota: "Sigue goteando" }, queLeFalta: "El cliente dice que todavía no; falta también el visto bueno del equipo" };
  assert.equal(enQueQuedo(dijoQueNo), "Terminada. Falta también el visto bueno del equipo.");
  assert.equal(enQueQuedo({ ...dijoQueNo, estado: "verificada", queLeFalta: "El cliente dice que todavía no" }), "Terminada.");
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "terminada", estado: "resuelta", cliente: { conforme: true, nota: "" }, queLeFalta: "Falta el visto bueno del equipo" }), "Terminada. Falta el visto bueno del equipo.");
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "cerrada" }), "Cerrada: ya tiene el visto bueno.");
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "cancelada", motivo: "El cliente la deja como está" }), "Cancelada: no se hace. Motivo: El cliente la deja como está");
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "cancelada" }), "Cancelada: no se hace.");
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "abierta" }), "");
  assert.equal(enQueQuedo({ mio: true, estadoDelPunto: "ejecutando" }), "");
  assert.equal(enQueQuedo({ mio: false, estadoDelPunto: "terminada" }), "", "de un punto ajeno no se dice quién lo marcó");
  // El sello de cada punto: los mismos cinco estados, con las mismas palabras y el mismo color, que ve el equipo.
  assert.deepEqual(["abierta", "ejecutando", "terminada", "cerrada", "cancelada"].map(e => estadoParaElExterno({ estadoDelPunto: e }).dice), ["Abierta", "Se está ejecutando", "Terminada", "Cerrada", "Cancelada"]);
  assert.deepEqual(Object.keys(estadoParaElExterno({ estadoDelPunto: "terminada" })).sort(), ["dice", "pista", "tinta"]);
  assert.deepEqual([diaCorto("2026-12-20"), diaLargo("2026-12-14"), diaConBarras("2026-01-05"), diaCorto(""), diaCorto(null)], ["20 dic", "14 de diciembre de 2026", "5/1/2026", "", ""]);
});

test("el enlace que se copia o va por WhatsApp es el de sus documentos, con un mensaje de usted", () => {
  assert.equal(enlaceDe(ruiz, "https://foreman.test/"), `https://foreman.test/?docs=${"a".repeat(48)}`);
  const mensaje = mensajeConElEnlace({ nombre: "Carpintería Ruiz", proyecto: "Casa Lasso", puntos: 2, enlace: "https://foreman.test/?docs=abc" });
  assert.match(mensaje, /^Hola, Carpintería Ruiz\. Le paso la lista de entrega \(punch list\) de Casa Lasso: tiene 2 puntos a su cargo\./);
  assert.ok(mensaje.endsWith("https://foreman.test/?docs=abc"));
  assert.match(mensajeConElEnlace({ puntos: 1, enlace: "x" }), /^Hola\. Le paso la lista de entrega \(punch list\): tiene 1 punto a su cargo\./);
  // Es la misma dirección que arma Documentos → Externos.
  assert.match(leer("../src/modules/documentos/datos.js"), /enlaceDelExterno = acceso => `\$\{window\.location\.origin\}\/\?docs=\$\{acceso\.token\}`/);
});

test("la foto sube con un nombre que el servidor reconoce: si el teléfono la entrega sin extensión de foto, se le pone la de su tipo", () => {
  assert.equal(nombreParaSubir("IMG_0042.HEIC", "image/heic"), "IMG_0042.HEIC");
  assert.equal(nombreParaSubir("quedo.jpg", "image/jpeg"), "quedo.jpg");
  assert.equal(nombreParaSubir("image", "image/jpeg"), "image.jpg");
  assert.equal(nombreParaSubir("foto.jfif", "image/jpeg"), "foto.jpg");
  assert.equal(nombreParaSubir("", "image/png"), "foto.png");
  assert.equal(nombreParaSubir("captura.JPEG", ""), "captura.JPEG");
  // Lo que no es una foto conocida se deja como viene: el servidor dice por qué no entra.
  assert.equal(nombreParaSubir("factura.pdf", "application/pdf"), "factura.pdf");
  assert.equal(nombreParaSubir("animacion.gif", "image/gif"), "animacion.gif");
  // Y con ese nombre, el servidor la recibe.
  for (const [nombre, tipo] of [["image", "image/jpeg"], ["foto.jfif", "image/jpeg"], ["x", "image/webp"], ["IMG_1.heic", "image/heic"]]) {
    assert.equal(porQueNoEntraLaFoto({ nombre: nombreParaSubir(nombre, tipo), tamano: 1000 }), "", nombre);
  }
  assert.match(porQueNoEntraLaFoto({ nombre: nombreParaSubir("animacion.gif", "image/gif"), tamano: 1000 }), /Tiene que ser una foto/);
});

// ── Dónde está puesto ──

test("la 517 guarda a quién se le mandó: la escribe el servidor, el equipo solo la lee, y nadie de afuera la toca", () => {
  const sql = leer("../supabase/migrations/517_a_quien_se_le_mando_la_lista_de_entrega.sql").replace(/--.*$/gm, "");
  assert.match(sql, /create table if not exists public\.entrega_avisos/);
  assert.match(sql, /organizacion_id bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\)/, "nace con su organización, como todo lo del CDE");
  assert.match(sql, /recorrida_id\s+bigint not null references public\.obra_recorridas\(id\) on delete cascade/);
  assert.match(sql, /acceso_id\s+bigint references public\.documento_accesos\(id\) on delete set null/);
  assert.match(sql, /alter table public\.entrega_avisos enable row level security/);
  assert.match(sql, /create policy "equipo foreman lee" on public\.entrega_avisos for select to authenticated using \(true\)/);
  assert.match(sql, /revoke all on public\.entrega_avisos from public, anon, authenticated/);
  assert.match(sql, /grant select on public\.entrega_avisos to authenticated;/);
  assert.ok(!/grant[^;]*\b(insert|update|delete)\b[^;]*to authenticated/i.test(sql), "desde la app no se escribe");
  assert.ok(!/to anon/.test(sql), "el externo no toca ninguna tabla: todo pasa por el servidor");
  // No toca nada de lo que ya existe.
  assert.ok(!/alter table public\.(?!entrega_avisos)/.test(sql));
  assert.ok(!/drop table|drop column/i.test(sql));
});

test("la página del externo carga la lista recién cuando tiene alguna, y el panel carga el envío recién al abrirlo; mandarla, solo quien edita el proyecto", () => {
  const portal = leer("../src/modules/documentos/PortalExterno.jsx");
  assert.match(portal, /const ListaDelExterno = lazy\(\(\) => import\("\.\.\/observaciones\/entrega\/ListaDelExterno"\)\)/);
  assert.match(portal, /\{conListas && \(\s*<Suspense/);
  assert.ok(!/^import [^;]*ListaDelExterno/m.test(portal), "no se trae de entrada: quien solo ve documentos no la carga");
  const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
  assert.match(panel, /const MandarALosResponsables = lazy\(\(\) => import\("\.\/MandarALosResponsables"\)\)/);
  assert.match(panel, /\{editable && !aLosResponsables && \(/);
  assert.match(panel, /\{editable && aLosResponsables && \(/);
  // El panel recibe el equipo de la pantalla de Observaciones: no vuelve a leer la tabla de usuarios.
  assert.match(leer("../src/modules/observaciones/ModuloObservaciones.jsx"), /<PanelDeEntrega key=\{entregaSel\.id\}[^>]*\busers=\{users\}/s);
  const datos = sinComentarios(leer("../src/modules/observaciones/entrega/datosDeResponsables.js"));
  assert.ok(!/from\("usuarios"\)/.test(datos));
  assert.match(datos, /fetch\("\/api\/documentos\?hace=entrega"/);
  // Las reglas no traen nada de afuera, salvo las de los cinco estados (que tampoco traen nada): las usan el panel y la página del externo.
  assert.deepEqual([...leer("../src/modules/observaciones/entrega/responsablesDeEntrega.js").matchAll(/^\s*import\s[^;]*?from "([^"]+)";/gm)].map(m => m[1]), ["./estadosDelPunto.js"]);
  // Y lo que se carga de entrada con Observaciones y con el enlace del cliente sigue sin traer nada de esto.
  for (const archivo of ["../src/modules/observaciones/observaciones.js", "../src/modules/observaciones/ModuloObservaciones.jsx", "../src/portal/PortalCliente.jsx"]) {
    assert.ok(!/^import [^;]*(responsablesDeEntrega|datosDeResponsables|MandarALosResponsables|ListaDelExterno)/m.test(leer(archivo)), archivo);
  }
});

test("en la página del externo, el botón dice qué falta en vez de apagarse: primero la foto, después «Ya lo arreglé»", () => {
  const pagina = leer("../src/modules/observaciones/entrega/ListaDelExterno.jsx");
  assert.match(pagina, /p\.faltaLaFoto \? avisar\(p, faltaLaFotoDice\(p\)\)/);
  assert.match(pagina, /\{p\.devuelto && \(\s*<div className="devuelto"/);
  // La foto se achica antes de salir y sube directo al depósito, con el permiso de un solo uso que da el servidor.
  assert.match(pagina, /const foto = await comprimirImagen\(archivo\);/);
  // Pase lo que pase al subir, los botones vuelven: la página no se queda trabada en el teléfono de nadie.
  assert.match(pagina, /finally \{[^}]*setOcupado\(null\);/);
  assert.match(pagina, /que: "punto-foto-permiso"[\s\S]*uploadToSignedUrl\(permiso\.ruta, permiso\.token, foto\)[\s\S]*que: "punto-foto-lista"/);
  assert.match(pagina, /que: "punto-resuelto"/);
  // No pregunta con la ventana del navegador: en el teléfono tapa la pantalla. Tampoco el bloque para mandarla.
  assert.ok(!/window\.(confirm|prompt|alert)/.test(pagina));
  const mandar = leer("../src/modules/observaciones/entrega/MandarALosResponsables.jsx");
  assert.ok(!/window\.(confirm|prompt|alert)/.test(mandar));
  // A quien ya le salió no le queda la casilla puesta, haya quedado anotado o no; y se manda de a 20.
  assert.match(mandar, /const salieron = Object\.keys\(porPersona\)\.filter\(k => porPersona\[k\]\.ok\);\s*setTildados\([^\n]*\n\s*setDestildados\(v => \{ const n = new Set\(v\); salieron\.forEach\(k => n\.add\(k\)\); return n; \}\);/);
  assert.match(mandar, /for \(let i = 0; i < aMandar\.length; i \+= DE_A_CUANTOS\)/);
  // Si el navegador no deja copiar solo, el enlace queda a la vista para copiarlo a mano.
  assert.match(mandar, /catch \{[^}]*setALaVista\(f\.id\);/);
});

// ── Quién la manda: quien tiene el punch list (22/12/2026: el punch list tiene su interruptor) ──

test("la lista la manda quien tiene el punch list: con el CDE entero o con su interruptor, por su cargo o porque se le puso a esa persona", () => {
  const residente = { id: 7, rol: "residente", activo: true };
  const cargo = (...filas) => filas.map(([permiso, activo]) => ({ permiso, activo }));
  // De fábrica, los dos apagados: no la manda.
  assert.equal(tieneElPunchListEnElServidor(residente, [], []), false);
  // Por su cargo: con cualquiera de los dos.
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.punchList", true]), []), true);
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.ver", true]), []), true);
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.punchList", false], ["cde.ver", false]), []), false);
  // Porque se le puso a esa persona: el «Sí» alcanza aunque su cargo no lo tenga (antes el servidor miraba solo el cargo).
  assert.equal(tieneElPunchListEnElServidor(residente, [], cargo(["cde.punchList", true])), true);
  assert.equal(tieneElPunchListEnElServidor(residente, [], cargo(["cde.ver", true])), true);
  // Y el «No» puesto a esa persona le gana a su cargo, en ese interruptor.
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.punchList", true]), cargo(["cde.punchList", false])), false);
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.ver", true]), cargo(["cde.ver", false])), false);
  // Pero el «No» en uno no le saca lo que le da el otro.
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.ver", true]), cargo(["cde.punchList", false])), true);
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.punchList", true]), cargo(["cde.ver", false])), true);
  // Otro permiso no cuenta, ni algo que no sea un «sí» de verdad.
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["observaciones.ver", true], ["cde.anteriores", true]), []), false);
  assert.equal(tieneElPunchListEnElServidor(residente, cargo(["cde.punchList", "true"]), []), false);
  assert.equal(tieneElPunchListEnElServidor(residente, null, undefined), false);
  // El Director, siempre. Alguien que ya no está activo o que no se encontró, nunca.
  assert.equal(tieneElPunchListEnElServidor({ id: 1, rol: "owner", activo: true }, [], []), true);
  assert.equal(tieneElPunchListEnElServidor({ id: 7, rol: "residente", activo: false }, cargo(["cde.ver", true]), []), false);
  assert.equal(tieneElPunchListEnElServidor({ id: 1, rol: "owner", activo: false }, [], []), false);
  assert.equal(tieneElPunchListEnElServidor(undefined, cargo(["cde.ver", true]), []), false);
});

test("el servidor y la pantalla miran los mismos dos interruptores, y contestan lo mismo: si no, el botón «Mandar» diría que no hay permiso", () => {
  assert.deepEqual(PERMISOS_DEL_PUNCH_LIST, [PERMISO_DEL_CDE, PERMISO_DEL_PUNCH_LIST]);
  // La pantalla le pregunta a `puede` (src/lib/permisos.js → crearPuede): lo de la persona manda sobre lo de su cargo.
  const puedeDe = (delCargo, deLaPersona) => permiso => {
    const suyo = deLaPersona.find(f => f.permiso === permiso);
    return suyo ? suyo.activo : !!delCargo.find(f => f.permiso === permiso)?.activo;
  };
  assert.match(leer("../src/lib/permisos.js"), /const suyo = porUsuario\?\.\[usuario\.id\]\?\.\[permiso\];\s+if \(suyo !== undefined\) return suyo;\s+return !!mapa\?\.\[usuario\.role\]\?\.\[permiso\];\s+\};\s+\}\s*$/, "así contesta `puede`");
  const quien = { id: 7, rol: "residente", activo: true };
  const valores = [undefined, true, false];
  let casos = 0;
  for (const cargoCde of valores) for (const cargoPunch of valores) for (const suyoCde of valores) for (const suyoPunch of valores) {
    const filas = (cde, punch) => [...(cde === undefined ? [] : [{ permiso: "cde.ver", activo: cde }]), ...(punch === undefined ? [] : [{ permiso: "cde.punchList", activo: punch }])];
    const delCargo = filas(cargoCde, cargoPunch), deLaPersona = filas(suyoCde, suyoPunch);
    assert.equal(tieneElPunchListEnElServidor(quien, delCargo, deLaPersona), tieneElPunchList(puedeDe(delCargo, deLaPersona)),
      `cargo ${cargoCde}/${cargoPunch}, persona ${suyoCde}/${suyoPunch}`);
    casos += 1;
  }
  assert.equal(casos, 81);
});
