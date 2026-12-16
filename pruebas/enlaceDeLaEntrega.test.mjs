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
} from "../api/_entregaDelExterno.js";
import { correoDeLaLista, puntosDelUsuario, puntosDelExterno, porQueNoSirveSuEnlace, fechaLarga, cuentaDeLaLista } from "../api/_avisoDeEntrega.js";
import {
  nombreLlano, nombraA, esCorreo, diaCorto, diaLargo, diaConBarras, enlaceDelExternoDice, aQuienesMandar, porQueNoPorCorreo, vaMarcado, cuantoLeFalta,
  enlaceDe, mensajeConElEnlace, ESTADO_PARA_EL_EXTERNO, cuantoFaltaDeLaLista, loSuyoDice, enQueQuedo, nombreParaSubir,
} from "../src/modules/observaciones/entrega/responsablesDeEntrega.js";
import { ENTREGA as ENTREGA_DE_LA_APP, numerosDeLaLista } from "../src/modules/observaciones/entrega/listaDeEntrega.js";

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
  // Las cuentas son de lo que ve, sin lo anulado.
  assert.deepEqual({ total: lista.total, faltan: lista.faltan, mios: lista.mios, meFaltan: lista.meFaltan, porHacer: lista.porHacer }, { total: 4, faltan: 3, mios: 2, meFaltan: 2, porHacer: 1 });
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
  assert.deepEqual({ titulo: suyo.titulo, ubicacion: suyo.ubicacion, limite: suyo.limite, vencido: suyo.vencido, estado: suyo.estado }, { titulo: "Punto 102", ubicacion: "Dormitorio 2", limite: "2026-12-10", vencido: true, estado: "abierta" });
  assert.deepEqual(suyo.quienes, ["Ana Mora", "carpinteria ruiz"], "los del equipo y el contratista, como quedó escrito");
  assert.deepEqual(suyo.antes, [{ id: 1, url: "https://deposito.test/f1" }], "solo las fotos que se pudieron firmar");
  const deOtro = lista.puntos.find(p => p.id === 107);
  assert.deepEqual({ urgente: deOtro.urgente, quienes: deOtro.quienes }, { urgente: true, quienes: ["Estructuras SA"] });
  assert.equal(lista.puntos.find(p => p.id === 101).urgente, false);
});

test("por el enlace no sale nada de más: ni rutas de archivo, ni quién anotó, ni lo que el cliente dijo de un punto ajeno", () => {
  const [lista] = laDeRuiz();
  const todo = JSON.stringify(lista);
  for (const prohibido of ["storage_path", "obs-102/", "created_by", "responsable_id", "resuelta_por", "lead_id", "La mancha se sigue viendo", "visible_cliente", "participantes"]) {
    assert.ok(!todo.includes(prohibido), `no tiene que salir «${prohibido}»`);
  }
  // Lo que contestó el cliente lo lee solo en lo suyo; del punto de otro, nada.
  assert.deepEqual(lista.puntos.find(p => p.id === 104).cliente, { conforme: false, nota: "Sigue rozando" });
  const deOtro = lista.puntos.find(p => p.id === 101);
  for (const campo of ["cliente", "puedeSubir", "puedeMarcar", "faltaLaFoto", "resueltaPor"]) assert.equal(campo in deOtro, false, campo);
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
  // Al marcar: tiene que haber una foto de cómo quedó, y la base no pisa lo que el equipo ya cambió.
  assert.match(servidor, /momento=eq\.solucion&select=id&limit=1/);
  assert.match(servidor, /obra_observaciones\?id=eq\.\$\{punto\.id\}&lead_id=eq\.\$\{acceso\.lead_id\}&estado=in\.\(abierta,en_proceso\)/);
  // Lo único que escribe en la observación es «resuelta», con su firma. Nunca verificada ni anulada.
  assert.match(servidor, /estado: "resuelta"/);
  assert.ok(!/estado: "(verificada|anulada|abierta|en_proceso)"/.test(servidor));
  assert.ok(!/method: "DELETE"/.test(servidor), "no borra nada");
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
  assert.deepEqual(q.equipo.map(f => [f.id, f.nombre, f.puntos, f.faltan, f.porArreglar]), [[5, "Ana Mora", 1, 1, 1], [4, "Luis Paredes", 1, 0, 0]]);
  assert.deepEqual(q.externos.map(f => [f.id, f.nombre, f.puntos, f.faltan, f.porArreglar]), [[31, "Carpintería Ruiz", 2, 2, 1], [32, "Ing. Pérez", 1, 1, 1]], "lo anulado no cuenta, y el mismo nombre escrito de dos maneras es uno");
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
    ["faltan 2 de 3", "falta 1 de 1", "el suyo está verificado", "sus 4 están verificados"]);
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
  assert.deepEqual(cuentaDeLaLista(deLaLista, ruiz), { total: suPagina.total, faltan: suPagina.faltan });
  assert.deepEqual(cuentaDeLaLista(deLaLista, ruiz), { total: 4, faltan: 3 });
  assert.deepEqual(cuentaDeLaLista(deLaLista), { total: 5, faltan: 4 }, "para el equipo cuenta también lo que es solo para adentro");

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
  assert.match(aviso, /responsable_externo,visible_cliente&order=id/);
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
  assert.ok(afuera.cuerpo.includes(">Abierto<") && afuera.cuerpo.includes(">Resuelto: falta verificarlo<"), "al externo se le habla de «puntos», como en su página");
  assert.match(afuera.cuerpo, /La lista tiene 11 puntos en total; faltan 8\./);
  assert.match(afuera.cuerpo, /El enlace es personal: no lo reenvíe\. Vale hasta el 15 de enero de 2027\./);
  assert.ok(afuera.cuerpo.includes("Puerta &lt;b&gt;roza&lt;/b&gt; el piso") && !afuera.cuerpo.includes("<b>roza</b>"), "el título va escapado");
  assert.ok(!afuera.cuerpo.includes("Abrir FOREMAN"));

  const adentro = correoDeLaLista({ nombre: "Luis Paredes", proyecto: "Casa Lasso", fecha: "2026-12-14", puntos: [puntos[1]], total: 11, faltan: 8, enlace, manda: "Hernán", app: "https://foreman.test" });
  assert.equal(adentro.asunto, "Casa Lasso · Lista de entrega: 1 punto a tu cargo");
  assert.match(adentro.cuerpo, /te manda la lista de entrega/);
  assert.ok(adentro.cuerpo.includes(">Resuelta: falta verificarla<"), "adentro, de «observaciones», como en la pantalla");
  assert.match(adentro.cuerpo, /Tenés <strong>1 punto<\/strong> a tu cargo: ya están resueltos, falta que el equipo los verifique\./);
  assert.ok(adentro.cuerpo.includes('href="https://foreman.test"') && adentro.cuerpo.includes("Abrir FOREMAN"));
  assert.ok(!adentro.cuerpo.includes("docs="), "al del equipo no le va el enlace de nadie");
  assert.equal(fechaLarga("2026-12-14"), "14 de diciembre de 2026");
  assert.equal(fechaLarga(""), "");
});

// ── Lo que lee el externo ──

test("al externo se le dice cuánto falta de la lista, cuánto de lo suyo, y en qué quedó cada punto", () => {
  assert.deepEqual([{ total: 11, faltan: 8 }, { total: 11, faltan: 1 }, { total: 3, faltan: 0 }, { total: 1, faltan: 0 }, { total: 0, faltan: 0 }].map(cuantoFaltaDeLaLista),
    ["Faltan 8 de 11", "Falta 1 de 11", "Los 3 puntos están verificados.", "El único punto está verificado.", ""]);
  assert.equal(loSuyoDice({ mios: 3, meFaltan: 3, porHacer: 2 }), "Tenés 3 puntos a tu cargo: 2 por arreglar.");
  assert.equal(loSuyoDice({ mios: 2, meFaltan: 2, porHacer: 0 }), "Tenés 2 puntos a tu cargo: ya los marcaste, falta que el equipo los verifique.");
  assert.equal(loSuyoDice({ mios: 1, meFaltan: 1, porHacer: 0 }), "Tenés 1 punto a tu cargo: ya lo marcaste, falta que el equipo lo verifique.");
  assert.equal(loSuyoDice({ mios: 2, meFaltan: 0, porHacer: 0 }), "Tenés 2 puntos a tu cargo: ya están verificados.");
  assert.equal(loSuyoDice({ mios: 0 }), "");
  // Las nueve y media de la noche del 15, en Ecuador, es el 15: no el 16 de Londres.
  assert.equal(enQueQuedo({ mio: true, estado: "resuelta", resueltaEl: "2026-12-16T02:30:00Z", resueltaPor: "Carpintería Ruiz" }), "Marcado como resuelto el 15 dic por Carpintería Ruiz. Falta que el equipo lo verifique.");
  assert.equal(enQueQuedo({ mio: true, estado: "verificada", verificadaEl: "2026-12-17T15:00:00Z" }), "El equipo lo verificó el 17 dic: quedó bien.");
  assert.equal(enQueQuedo({ mio: true, estado: "anulada" }), "Anulado: ya no hace falta.");
  assert.equal(enQueQuedo({ mio: true, estado: "abierta" }), "");
  assert.equal(enQueQuedo({ mio: false, estado: "resuelta" }), "", "de un punto ajeno no se dice quién lo marcó");
  assert.deepEqual(Object.keys(ESTADO_PARA_EL_EXTERNO).sort(), ["abierta", "anulada", "en_proceso", "resuelta", "verificada"]);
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
  // Las reglas no traen nada de afuera: las usan el panel y la página del externo.
  assert.ok(!/^\s*import\s/m.test(leer("../src/modules/observaciones/entrega/responsablesDeEntrega.js")));
  // Y lo que se carga de entrada con Observaciones y con el enlace del cliente sigue sin traer nada de esto.
  for (const archivo of ["../src/modules/observaciones/observaciones.js", "../src/modules/observaciones/ModuloObservaciones.jsx", "../src/portal/PortalCliente.jsx"]) {
    assert.ok(!/^import [^;]*(responsablesDeEntrega|datosDeResponsables|MandarALosResponsables|ListaDelExterno)/m.test(leer(archivo)), archivo);
  }
});

test("en la página del externo, el botón dice qué falta en vez de apagarse: primero la foto, después «Ya lo arreglé»", () => {
  const pagina = leer("../src/modules/observaciones/entrega/ListaDelExterno.jsx");
  assert.match(pagina, /p\.faltaLaFoto \? avisar\(p, "Subí primero la foto de cómo quedó/);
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
  // Si el navegador no deja copiar solo, el enlace queda a la vista para copiarlo a mano.
  assert.match(mandar, /catch \{[^}]*setALaVista\(f\.id\);/);
});
