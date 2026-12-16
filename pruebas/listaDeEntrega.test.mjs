// La lista de entrega, o punch list (CDE).
//
// Hernán preguntó por el punch list el 9/12/2026 y aprobó la propuesta («Sí,
// con tus propuestas»); el 16/12/2026 volvió a preguntar —«Hay algo relacionado
// a punch list?»— y dijo «Sí punch list». Es un recorrido más, de tipo
// «Entrega»: lo que falta para entregar la obra. Cada punto es una observación
// de obra, con su foto de cómo estaba y de cómo quedó, quién la arregla y su
// estado. El tipo agrega cuánto falta —«faltan 7 de 32», y por responsable—,
// el PDF de la lista, que el cliente la vea por su enlace, y cerrarla.
//
// Un número de la lista que se corre manda a arreglar otra cosa, y un «faltan»
// que cuenta mal entrega una obra con pendientes: estas reglas no se dejan a ojo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ENTREGA, esEntrega, estaCerrada, laVeElCliente, TIPOS_QUE_VE_EL_CLIENTE, ESTADO_DE_LA_OBSERVACION, esDeUnaEntrega,
  numerosDeLaLista, avanceDe, fraseDelAvance, detalleDelAvance, loQueDijoElClienteDeLaLista, quienesLaArreglan, avancePorResponsable, SIN_RESPONSABLE,
  loQueDijoElCliente, leFalta, pinesDeLaLista, hojasDeLaLista, avanceParaElCliente,
} from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { filasDeLaLista, nombreDelPdfDeLaLista, resumenDeLaLista, textoDeLaFila, estadoDeLaFila } from "../src/modules/observaciones/entrega/filasDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const obs = (id, estado = "abierta", mas = {}) => ({ id, estado, titulo: `Observación ${id}`, ...mas });

// ── Qué es ──

test("la lista de entrega es un recorrido de tipo «Entrega», y al cliente le llega igual que uno «Con el cliente»", () => {
  assert.equal(ENTREGA, "entrega");
  assert.equal(esEntrega({ tipo: "entrega" }), true);
  assert.equal(esEntrega({ tipo: "cliente" }), false);
  assert.equal(esEntrega(null), false);
  assert.deepEqual([laVeElCliente("cliente"), laVeElCliente("entrega"), laVeElCliente("interna"), laVeElCliente(undefined)], [true, true, false, false]);
  // El servidor del enlace del cliente pide esos mismos tipos, y ninguno más.
  const portal = leer("../api/portal.js");
  assert.ok(portal.includes(`tipo=in.(${TIPOS_QUE_VE_EL_CLIENTE.join(",")})`), "el enlace del cliente trae los recorridos con el cliente y las listas de entrega");
  assert.ok(!/obra_recorridas\?[^`]*tipo=eq\.cliente/.test(portal), "ya no pide solo los «Con el cliente»");
});

test("no hay tablas nuevas: el tipo y el cierre van en columnas que el recorrido tiene desde la migración 072", () => {
  const m072 = leer("../supabase/migrations/072_recorridas_y_avance.sql");
  assert.match(m072, /tipo\s+text not null default 'interna'/);
  assert.match(m072, /cerrada_at\s+timestamptz/);
  assert.ok(!/check\s*\(\s*tipo/i.test(m072), "el tipo es texto libre: «entrega» entra sin cambiar la base");
  const datos = leer("../src/modules/observaciones/entrega/datosDeEntrega.js");
  assert.match(datos, /cerrarLaLista = recorrido => guardarRecorrida\(recorrido\.id, \{ cerrada_at: new Date\(\)\.toISOString\(\) \}\)/);
  assert.match(datos, /abrirLaLista = recorrido => guardarRecorrida\(recorrido\.id, \{ cerrada_at: null \}\)/);
  assert.equal(estaCerrada({ cerrada_at: "2026-12-16T15:00:00Z" }), true);
  assert.equal(estaCerrada({ cerrada_at: null }), false);
  assert.equal(estaCerrada(null), false);
});

test("los estados se leen igual que en Observaciones de obra", () => {
  const fuente = leer("../src/modules/observaciones/observaciones.js");
  for (const [id, dice] of Object.entries(ESTADO_DE_LA_OBSERVACION)) {
    assert.match(fuente, new RegExp(`${id}:\\s+\\{ label: "${dice}"`), `«${dice}»`);
  }
  assert.match(fuente, /entrega: \{ label: "Entrega"/, "el tipo está entre los de un recorrido");
  assert.match(fuente, /visible_cliente: datos\.visible_cliente \?\? laVeElCliente\(datos\.tipo_recorrida\)/, "anotada en una lista de entrega, la ve el cliente");
});

// ── Los números ──

test("cada observación tiene su número en la lista, en el orden en que se anotó; la anulada conserva el suyo", () => {
  const lista = [obs(40), obs(12), obs(31, "anulada"), obs(25, "verificada")];
  assert.deepEqual(numerosDeLaLista(lista), { 12: 1, 25: 2, 31: 3, 40: 4 });
  // Anular la 25 no le cambia el número a ninguna: el 4 de la hoja impresa sigue siendo el 4.
  assert.deepEqual(numerosDeLaLista(lista.map(o => (o.id === 25 ? { ...o, estado: "anulada" } : o))), { 12: 1, 25: 2, 31: 3, 40: 4 });
  assert.deepEqual(numerosDeLaLista([]), {});
  assert.deepEqual(numerosDeLaLista(null), {});
  assert.deepEqual(numerosDeLaLista([null, { titulo: "sin guardar" }, obs(3)]), { 3: 1 });
});

// ── Cuánto falta ──

test("falta lo que no está verificado: «resuelta» es que dicen que está, y todavía falta; lo anulado no cuenta", () => {
  const lista = [obs(1), obs(2), obs(3, "en_proceso"), obs(4, "resuelta"), obs(5, "verificada"), obs(6, "verificada"), obs(7, "anulada")];
  assert.deepEqual(avanceDe(lista), { total: 6, abiertas: 2, enProceso: 1, porVerificar: 1, verificadas: 2, anuladas: 1, faltan: 4, conformes: 0, noConformes: 0 });
  assert.deepEqual([leFalta(obs(1)), leFalta(obs(1, "resuelta")), leFalta(obs(1, "verificada")), leFalta(obs(1, "anulada")), leFalta(null)], [true, true, false, false, false]);
  assert.deepEqual(avanceDe([]), { total: 0, abiertas: 0, enProceso: 0, porVerificar: 0, verificadas: 0, anuladas: 0, faltan: 0, conformes: 0, noConformes: 0 });
  assert.equal(avanceDe(undefined).total, 0);
});

test("«Faltan 7 de 32»: cómo se dice cuánto falta", () => {
  const de = (faltan, total) => fraseDelAvance({ total, faltan });
  assert.equal(de(7, 32), "Faltan 7 de 32");
  assert.equal(de(1, 32), "Falta 1 de 32");
  assert.equal(de(0, 32), "Las 32 observaciones están verificadas.");
  assert.equal(de(0, 1), "La única observación está verificada.");
  assert.equal(de(0, 0), "Todavía no hay nada anotado.");
  assert.equal(fraseDelAvance(null), "Todavía no hay nada anotado.");
  // Con la cuenta de verdad: 32 anotadas, 25 verificadas.
  const lista = Array.from({ length: 32 }, (_, i) => obs(i + 1, i < 25 ? "verificada" : i < 27 ? "resuelta" : i < 29 ? "en_proceso" : "abierta"));
  assert.equal(fraseDelAvance(avanceDe(lista)), "Faltan 7 de 32");
  assert.equal(detalleDelAvance(avanceDe(lista)), "3 abiertas · 2 en proceso · 2 por verificar · 25 verificadas");
});

test("el detalle del avance dice solo lo que hay, en singular cuando es una", () => {
  assert.equal(detalleDelAvance(avanceDe([obs(1), obs(2, "verificada"), obs(3, "anulada")])), "1 abierta · 1 verificada · 1 anulada");
  assert.equal(detalleDelAvance(avanceDe([obs(1, "resuelta")])), "1 por verificar");
  assert.equal(detalleDelAvance(avanceDe([])), "");
  assert.equal(detalleDelAvance(null), "");
});

test("lo que contestó el cliente por su enlace se cuenta aparte, y solo si contestó", () => {
  const lista = [
    obs(1, "verificada", { cliente_visto_at: "2026-12-16T10:00:00Z", cliente_conforme: true }),
    obs(2, "resuelta", { cliente_visto_at: "2026-12-16T10:05:00Z", cliente_conforme: true }),
    obs(3, "resuelta", { cliente_visto_at: "2026-12-16T10:06:00Z", cliente_conforme: false, cliente_nota: "Sigue goteando" }),
    obs(4, "resuelta", { cliente_conforme: null }),
    obs(5, "anulada", { cliente_visto_at: "2026-12-16T10:07:00Z", cliente_conforme: true }),
  ];
  const a = avanceDe(lista);
  assert.deepEqual([a.conformes, a.noConformes], [2, 1], "la anulada no cuenta, y la que no contestó tampoco");
  assert.equal(loQueDijoElClienteDeLaLista(a), "El cliente dio por buenas 2 y dijo «todavía no» en 1");
  assert.equal(loQueDijoElClienteDeLaLista({ conformes: 1, noConformes: 0 }), "El cliente dio por buena 1");
  assert.equal(loQueDijoElClienteDeLaLista({ conformes: 0, noConformes: 3 }), "El cliente dijo «todavía no» en 3");
  assert.equal(loQueDijoElClienteDeLaLista(avanceDe([obs(1), obs(2, "resuelta")])), "", "si no contestó nada, no se dice nada");
  // En la carátula del PDF el renglón ya dice «Cliente».
  assert.equal(loQueDijoElClienteDeLaLista(a, { corto: true }), "Dio por buenas 2 y dijo «todavía no» en 1");
  assert.equal(loQueDijoElClienteDeLaLista({ conformes: 0, noConformes: 2 }, { corto: true }), "Dijo «todavía no» en 2");
  assert.equal(loQueDijoElClienteDeLaLista({}, { corto: true }), "");
  assert.deepEqual(lista.map(loQueDijoElCliente), ["Conforme", "Conforme", "Todavía no", "", "Conforme"]);
});

// ── Por responsable ──

test("quiénes la arreglan: los del equipo y el contratista por su nombre, sin repetir", () => {
  const responsables = { 1: [{ usuario_id: 7, nombre: "Johanna" }, { usuario_id: 9, nombre: "Pedro" }] };
  assert.deepEqual(quienesLaArreglan(obs(1, "abierta", { responsable_nombre: "Johanna", responsable_externo: " Gasfitero López " }), responsables), ["Johanna", "Pedro", "Gasfitero López"]);
  // Sin la lista de responsables, vale el que quedó anotado en la observación.
  assert.deepEqual(quienesLaArreglan(obs(2, "abierta", { responsable_nombre: "Pedro" }), responsables), ["Pedro"]);
  assert.deepEqual(quienesLaArreglan(obs(3, "abierta", { responsable_nombre: "Pedro", responsable_externo: "pedro" }), {}), ["Pedro"]);
  assert.deepEqual(quienesLaArreglan(obs(4), {}), []);
  assert.deepEqual(quienesLaArreglan(null, null), []);
});

test("por responsable: la de dos personas cuenta para las dos, el contratista escrito de dos maneras es uno, primero va a quien más le falta y al final lo que no tiene a nadie", () => {
  const responsables = { 1: [{ nombre: "Johanna" }, { nombre: "Pedro" }], 2: [{ nombre: "Pedro" }], 3: [{ nombre: "Pedro" }] };
  const lista = [
    obs(1), obs(2, "resuelta"), obs(3, "verificada"),
    obs(4, "abierta", { responsable_externo: "Gasfitero  López " }), obs(5, "en_proceso", { responsable_externo: "gasfitero  lopez" }), obs(6, "abierta", { responsable_externo: "GASFITERO LÓPEZ" }),
    obs(7), obs(8, "verificada"),
    obs(9, "anulada", { responsable_externo: "Pintor" }),
  ];
  assert.deepEqual(avancePorResponsable(lista, responsables), [
    { nombre: "Gasfitero López", total: 3, faltan: 3 },
    { nombre: "Pedro", total: 3, faltan: 2 },
    { nombre: "Johanna", total: 1, faltan: 1 },
    { nombre: SIN_RESPONSABLE, total: 2, faltan: 1 },
  ]);
  assert.equal(SIN_RESPONSABLE, "Sin responsable");
  assert.deepEqual(avancePorResponsable([], {}), []);
  assert.deepEqual(avancePorResponsable([obs(1, "anulada")], {}), [], "lo anulado no es de nadie");
});

// ── El PDF ──

test("las filas del PDF van en el orden de su número, cada una con su primera foto de cómo estaba y de cómo quedó", () => {
  const lista = [
    obs(30, "verificada", { titulo: "Zócalo suelto", ubicacion: "Dormitorio 2", cliente_visto_at: "2026-12-17T09:00:00Z", cliente_conforme: true }),
    obs(10, "abierta", { titulo: "Fisura en la losa", detalle: "Sobre el eje 3", ubicacion: "En el plano P2DC-ARQ-101 rev B · hoja 2", fecha_limite: "2026-12-20", responsable_externo: "Albañil Ruiz" }),
    obs(20, "anulada", { titulo: "Estaba repetida" }),
  ];
  const fotos = {
    10: [{ id: 1, momento: "problema" }, { id: 2, momento: "problema" }],
    30: [{ id: 5, momento: "solucion" }, { id: 4, momento: "problema" }, { id: 6, momento: "solucion" }],
  };
  const filas = filasDeLaLista(lista, { responsables: { 30: [{ nombre: "Johanna" }] }, fotos });
  assert.deepEqual(filas.map(f => [f.numero, f.que, f.estado]), [["1", "Fisura en la losa", "Abierta"], ["2", "Estaba repetida", "Anulada"], ["3", "Zócalo suelto", "Verificada"]]);
  assert.deepEqual(filas[0], {
    id: 10, numero: "1", falta: true, anulada: false, que: "Fisura en la losa", detalle: "Sobre el eje 3", donde: "En el plano P2DC-ARQ-101 rev B · hoja 2", quien: "Albañil Ruiz",
    limite: "20/12/2026", estado: "Abierta", color: "#C0392B", cliente: "", notaDelCliente: "", antes: { id: 1, momento: "problema" }, despues: null,
  });
  assert.deepEqual([filas[2].antes.id, filas[2].despues.id, filas[2].cliente, filas[2].quien, filas[2].color], [4, 5, "Conforme", "Johanna", "#15803D"]);
  assert.deepEqual([filas[1].color, filas[1].anulada, filas[1].falta], ["#6B7280", true, false], "la anulada, en gris");
  // En las hojas de plano el pin de una anulada no se dibuja, como en el plano: sus marcas ni se piden.
  assert.match(leer("../src/modules/observaciones/entrega/datosDeEntrega.js"), /marcasDeLaLista\(filas\.filter\(f => !f\.anulada\)\.map\(f => f\.id\)\)/);
});

test("con «solo lo que falta» salen sin las verificadas ni las anuladas, y cada una conserva su número", () => {
  const lista = [obs(1, "verificada"), obs(2, "abierta"), obs(3, "anulada"), obs(4, "resuelta"), obs(5, "en_proceso")];
  assert.deepEqual(filasDeLaLista(lista, { soloLoQueFalta: true }).map(f => f.numero), ["2", "4", "5"]);
  assert.deepEqual(filasDeLaLista(lista).map(f => f.numero), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(filasDeLaLista([obs(1, "verificada")], { soloLoQueFalta: true }), []);
});

test("lo escrito en cada renglón del PDF: qué es, dónde, quién la arregla y para cuándo; y su estado con lo que dijo el cliente", () => {
  const [f] = filasDeLaLista([obs(10, "resuelta", { titulo: "Fisura en la losa", detalle: "Sobre el eje 3", ubicacion: "Planta baja", fecha_limite: "2026-12-20", responsable_externo: "Albañil Ruiz",
    cliente_visto_at: "2026-12-21T09:00:00Z", cliente_conforme: false, cliente_nota: "Se sigue viendo" })]);
  assert.equal(textoDeLaFila(f), "Fisura en la losa\nSobre el eje 3\nDónde: Planta baja\nLa arregla: Albañil Ruiz\nPara el 20/12/2026");
  assert.equal(estadoDeLaFila(f), "Resuelta\nCliente: todavía no\n\"Se sigue viendo\"");
  // A la que le falta y no tiene a nadie, se le dice; a una verificada, no.
  assert.equal(textoDeLaFila(filasDeLaLista([obs(1, "abierta", { titulo: "Falta el sello" })])[0]), "Falta el sello\nSin responsable");
  assert.equal(textoDeLaFila(filasDeLaLista([obs(1, "verificada", { titulo: "Falta el sello" })])[0]), "Falta el sello");
  assert.equal(estadoDeLaFila(filasDeLaLista([obs(1, "verificada")])[0]), "Verificada");
});

test("el nombre del PDF no lleva signos que un teléfono o Windows no acepten", () => {
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "Casa Pérez / Cumbayá: etapa 2", hoy: "2026-12-16" }), "Lista de entrega - Casa Perez - Cumbaya- etapa 2 - 2026-12-16.pdf");
  assert.equal(nombreDelPdfDeLaLista({ proyecto: "", hoy: "2026-12-16" }), "Lista de entrega - proyecto - 2026-12-16.pdf");
  assert.match(nombreDelPdfDeLaLista({ proyecto: "x".repeat(200), hoy: "2026-12-16" }), /^Lista de entrega - x{60} - 2026-12-16\.pdf$/);
});

test("el mensaje con la lista dice cuánto falta, y si es muy largo se corta en un renglón entero", () => {
  const lista = [obs(1, "abierta", { titulo: "Fisura en la losa", ubicacion: "Planta baja", responsable_externo: "Albañil Ruiz" }), obs(2, "verificada", { titulo: "Zócalo suelto" })];
  const filas = filasDeLaLista(lista);
  assert.equal(resumenDeLaLista({ proyecto: "Casa Pérez", fecha: "2026-12-16", cerrada: true, avance: avanceDe(lista), filas }), [
    "Lista de entrega · Casa Pérez",
    "Recorrido del 16/12/2026 · lista cerrada",
    "Falta 1 de 2",
    "",
    "1. Fisura en la losa — Abierta — Albañil Ruiz — Planta baja",
    "2. Zócalo suelto — Verificada",
  ].join("\n"));
  const loQueFalta = resumenDeLaLista({ proyecto: "Casa Pérez", fecha: "2026-12-16", avance: avanceDe(lista), filas: filasDeLaLista(lista, { soloLoQueFalta: true }), soloLoQueFalta: true });
  assert.ok(loQueFalta.includes("Recorrido del 16/12/2026 · solo lo que falta") && !loQueFalta.includes("Zócalo"));
  const todoListo = [obs(1, "verificada")];
  assert.ok(resumenDeLaLista({ avance: avanceDe(todoListo), filas: filasDeLaLista(todoListo, { soloLoQueFalta: true }), soloLoQueFalta: true }).endsWith("No falta nada."));
  const muchas = Array.from({ length: 80 }, (_, i) => obs(i + 1, "abierta", { titulo: `Observación número ${i + 1} con un texto largo` }));
  const largo = resumenDeLaLista({ proyecto: "Casa Pérez", avance: avanceDe(muchas), filas: filasDeLaLista(muchas) });
  assert.ok(largo.length <= 1400 + 25 && largo.endsWith("\n… (sigue en el PDF)"));
  assert.match(largo.split("\n").at(-2), /^\d+\. Observación número \d+ con un texto largo — Abierta$/, "el último renglón está entero");
});

// ── Los pines ──

test("el pin que se dibuja es el de la revisión abierta de Observaciones; si ahí no tiene, el más nuevo; la observación general no tiene lugar", () => {
  const marca = (id, observacion_id, mas = {}) => ({ id, observacion_id, documento_id: 5, revision_id: 50, hoja: 1, x: 0.5, y: 0.5, tipo: "pin", borrada_at: null, ronda: { cerrada_at: null }, ...mas });
  const pines = pinesDeLaLista([
    // La 1 pasó de la revisión cerrada a la abierta, sobre una versión nueva del plano: vale la abierta.
    marca(10, 1, { revision_id: 50, x: 0.1, ronda: { cerrada_at: "2026-12-10T00:00:00Z" } }), marca(20, 1, { revision_id: 51, x: 0.2 }),
    // La 2 quedó en dos revisiones cerradas: la más nueva.
    marca(11, 2, { hoja: 2, x: 0.3, ronda: { cerrada_at: "2026-12-01T00:00:00Z" } }), marca(15, 2, { hoja: 3, x: 0.4, ronda: { cerrada_at: "2026-12-10T00:00:00Z" } }),
    // General, borrada, sin lugar, dibujo de un cambio o sobre una foto: no son un pin en un plano.
    marca(30, 3, { tipo: "general", x: null, y: null }), marca(31, 4, { borrada_at: "2026-12-11T00:00:00Z" }), marca(32, 5, { x: null }),
    marca(33, null, { cambio_id: 9, tipo: "nube" }), marca(34, 6, { documento_id: null, foto_id: 77, tipo: "flecha" }),
    null,
  ]);
  assert.deepEqual(pines, [
    { observacion_id: 1, documento_id: 5, revision_id: 51, hoja: 1, x: 0.2, y: 0.5 },
    { observacion_id: 2, documento_id: 5, revision_id: 50, hoja: 3, x: 0.4, y: 0.5 },
  ]);
  assert.deepEqual(pinesDeLaLista(null), []);
});

test("al PDF van las hojas de los planos que la persona ve, en la versión de cada pin; una anterior, solo si su cargo las ve", () => {
  const documentos = [
    { id: 5, codigo: "P2DC-ARQ-102", titulo: "Planta alta", revision_vigente_id: 51, revisiones: [{ id: 51, revision: "B" }, { id: 50, revision: "A" }] },
    { id: 4, codigo: "P2DC-ARQ-101", titulo: "Planta baja", revision_vigente_id: 40, revisiones: [{ id: 40, revision: "A", cad: true }] },
    { id: 9, codigo: "P2DC-ARQ-20", titulo: "Detalles", revision_vigente_id: 90, revisiones: [{ id: 90, revision: "0" }] },
  ];
  const pin = (observacion_id, documento_id, revision_id, hoja = 1) => ({ observacion_id, documento_id, revision_id, hoja, x: 0.5, y: 0.5 });
  const pines = [pin(1, 5, 51, 2), pin(2, 5, 51, 1), pin(3, 5, 51, 2), pin(4, 5, 50), pin(5, 9, 90), pin(6, 4, 40), pin(7, 77, 770), pin(8, 5, 999)];
  const quien = h => [h.documento.codigo, h.revision.revision, h.hoja, h.pines.map(p => p.observacion_id)];
  // En orden de código (el 20 antes que el 101) y de hoja; los de la misma hoja, juntos. El documento 77 no lo ve; la versión 999 no existe.
  assert.deepEqual(hojasDeLaLista(pines, documentos).map(quien), [
    ["P2DC-ARQ-20", "0", 1, [5]], ["P2DC-ARQ-101", "A", 1, [6]], ["P2DC-ARQ-102", "A", 1, [4]], ["P2DC-ARQ-102", "B", 1, [2]], ["P2DC-ARQ-102", "B", 2, [1, 3]],
  ]);
  // Su cargo no ve las versiones anteriores: la hoja del pin que quedó en la rev. A no sale.
  assert.deepEqual(hojasDeLaLista(pines, documentos, { verAnteriores: false }).map(quien).map(q => q.slice(0, 3)), [
    ["P2DC-ARQ-20", "0", 1], ["P2DC-ARQ-101", "A", 1], ["P2DC-ARQ-102", "B", 1], ["P2DC-ARQ-102", "B", 2],
  ]);
  // Un CAD solo no se puede dibujar: su hoja no sale (la observación queda igual en la tabla).
  assert.deepEqual(hojasDeLaLista(pines, documentos, { seDibuja: r => !r.cad }).map(h => h.documento.codigo), ["P2DC-ARQ-20", "P2DC-ARQ-102", "P2DC-ARQ-102", "P2DC-ARQ-102"]);
  assert.deepEqual(hojasDeLaLista([], documentos), []);
  assert.deepEqual(hojasDeLaLista(pines, []), []);
});

// ── El cliente ──

test("al cliente se le dice cuántos puntos son, cuántos ya se arreglaron y cuántos dio por buenos", () => {
  const visto = { cliente_visto_at: "2026-12-17T09:00:00Z" };
  assert.deepEqual(avanceParaElCliente([obs(1), obs(2, "en_proceso"), obs(3, "resuelta"), obs(4, "verificada", { ...visto, cliente_conforme: true }), obs(5, "resuelta", { ...visto, cliente_conforme: false }), obs(6, "anulada")]),
    { total: 5, arreglados: 3, conformes: 1, frase: "5 puntos · 3 arreglados · 1 que diste por bueno" });
  assert.equal(avanceParaElCliente([obs(1, "resuelta", { ...visto, cliente_conforme: true }), obs(2, "verificada", { ...visto, cliente_conforme: true })]).frase, "2 puntos · todos arreglados · 2 que diste por buenos");
  assert.equal(avanceParaElCliente([obs(1)]).frase, "1 punto · 0 arreglados");
  assert.equal(avanceParaElCliente([obs(1, "verificada")]).frase, "1 punto · ya arreglado");
  assert.equal(avanceParaElCliente([]).frase, "");
  const portal = leer("../src/portal/PortalCliente.jsx");
  assert.match(portal, /const entrega = esEntrega\(rec\) \? avanceParaElCliente\(suyas\) : null;/, "la cuenta es de lo que él ve");
  assert.match(portal, /\{entrega \? "Lista de entrega" : "Visita"\} del \{dia\(rec\.fecha\)\}/);
});

// ── En la pantalla de Observaciones ──

test("la lista de entrega es del CDE: el tipo se ofrece y su panel se ve solo con el permiso cde.ver", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const conPlanos = !!puede\?\.\("cde\.ver"\);/);
  assert.match(modulo, /Object\.entries\(TIPOS_RECORRIDA\)\.filter\(\(\[id\]\) => id !== ENTREGA \|\| conPlanos\)/, "sin el permiso, al empezar un recorrido no está «Entrega»");
  assert.match(modulo, /const entregaSel = conPlanos && esEntrega\(recorridoSel\) \? recorridoSel : null;/);
  assert.match(modulo, /const PanelDeEntrega = lazy\(\(\) => import\("\.\/entrega\/PanelDeEntrega"\)\);/, "el panel se carga recién cuando se usa");
  assert.match(modulo, /\{entregaSel && \(\s*<Suspense[\s\S]{0,200}?<PanelDeEntrega key=\{entregaSel\.id\}/);
  assert.match(modulo, /numeroEnLaLista = entregaSel \? numerosDeLaLista\(deLaEntrega\) : \{\}/, "cada observación de la lista lleva su número");
});

test("en una lista de entrega no falta ningún renglón: también se ven las anotadas en un plano sin pin, y cada punto lo ve el cliente", () => {
  const recorridos = [{ id: 1, tipo: "interna" }, { id: 2, tipo: "entrega" }, { id: 3, tipo: "cliente" }];
  assert.deepEqual([esDeUnaEntrega({ recorrida_id: 2 }, recorridos), esDeUnaEntrega({ recorrida_id: "2" }, recorridos), esDeUnaEntrega({ recorrida_id: 1 }, recorridos),
    esDeUnaEntrega({ recorrida_id: 3 }, recorridos), esDeUnaEntrega({ recorrida_id: null }, recorridos), esDeUnaEntrega({ recorrida_id: 2 }, null)], [true, true, false, false, false, false]);
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const soloEnSuPlano = o => sinPin\.has\(o\.id\) && !esDeUnaEntrega\(o, rec\.recorridas\);/);
  assert.match(modulo, /\.\.\.\(esEntrega\(rec\) \? \{ visible_cliente: true \} : \{\}\)/, "anotada desde la lista, la ve el cliente");
});

test("una lista cerrada ya no recibe observaciones ni pierde las que tiene: se siguen resolviendo y verificando", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /\? !cerradoSel && <Button variant="primary" size="sm"\s+onClick=\{\(\) => setNueva\(\{ \.\.\.NUEVA, recorrida_id: recorridaSel \}\)\}>/, "sin el botón «Observación»");
  assert.match(modulo, /if \(estaCerrada\(rec\)\) \{ setAviso\("Ese recorrido está cerrado: ya no recibe observaciones\."\); return; \}/, "y si el formulario ya estaba abierto, no la guarda");
  assert.match(modulo, /\{editable && !enListaCerrada\(o\) && \(\s*<button onClick=\{\(\) => \{ if \(window\.confirm\(`¿Borrar/, "de una lista cerrada no se borra: los números no se corren");
  // Desde un plano, «De qué recorrida» no ofrece las cerradas.
  assert.match(leer("../src/modules/observaciones/planos/ObservacionNueva.jsx"), /setRecorridas\(\(r\.recorridas \|\| \[\]\)\.filter\(x => !x\.cerrada_at\)\)/);
  // Cerrar no toca el estado de ninguna observación: solo anota cuándo se cerró el recorrido.
  const datos = leer("../src/modules/observaciones/entrega/datosDeEntrega.js");
  assert.ok(!/obra_observaciones/.test(datos), "cerrar la lista no escribe en las observaciones");
});

test("la cierra y la vuelve a abrir quien edita el proyecto, y se pregunta en la pantalla, sin la ventana del navegador", () => {
  const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
  assert.match(panel, /\{editable && !cerrada && !preguntando && \(/);
  assert.match(panel, /\{editable && cerrada && \(/);
  assert.match(panel, /onClick=\{\(\) => cambiar\(cerrarLaLista\)\}/);
  assert.match(panel, /onClick=\{\(\) => cambiar\(abrirLaLista\)\}/);
  assert.ok(!/window\.(confirm|prompt|alert)/.test(panel));
  assert.match(panel, /role="alertdialog"/);
});

test("el PDF de la lista usa lo mismo que el del plano: sus hojas con los pines, la ventana para mandarlo y la letra que el papel sabe escribir", () => {
  const pdf = leer("../src/modules/observaciones/entrega/pdfDeEntrega.js");
  assert.match(pdf, /import \{ hojaConMarcas, cargarImagen, papel, rgb \} from "\.\.\/planos\/exportarPlano\.js";/);
  assert.match(pdf, /imagen = await hojaConMarcas\(await plano\.hoja\(h\.hoja\), \{ marcas, ronda: null, numeros \}\);/, "el pin lleva el número de la lista, con el color de su estado de hoy");
  assert.match(pdf, /finally \{\s*for \(const plano of abiertos\.values\(\)\)/, "los planos abiertos se cierran aunque algo falle: en un iPad se comen la memoria");
  const panel = leer("../src/modules/observaciones/entrega/PanelDeEntrega.jsx");
  assert.match(panel, /<CompartirPlano fija dice="Mandar la lista de entrega"/);
  const compartir = leer("../src/modules/observaciones/planos/CompartirPlano.jsx");
  assert.match(compartir, /dice = "Mandar el plano con sus observaciones"/, "el del plano sigue diciendo lo suyo");
  assert.match(compartir, /position: fija \? "fixed" : "absolute"/);
});

test("las reglas que se cargan de entrada, con Observaciones y con el enlace del cliente, no traen nada de afuera: lo del PDF viene recién con el panel", () => {
  // `observaciones.js`, la pantalla de Observaciones y el enlace del cliente usan listaDeEntrega.js. Si ese archivo
  // trajera las reglas de los planos, cada cliente que abre su enlace desde el teléfono las bajaría sin usarlas.
  const reglas = leer("../src/modules/observaciones/entrega/listaDeEntrega.js");
  assert.ok(!/^\s*import\s/m.test(reglas) && !/\bimport\(/.test(reglas) && !/\brequire\(/.test(reglas), "listaDeEntrega.js no importa nada");
  // Lo que sí las necesita está aparte, y de entrada nadie lo pide: llega con el panel, que se carga cuando hace falta.
  const filas = leer("../src/modules/observaciones/entrega/filasDeEntrega.js");
  assert.match(filas, /from "\.\.\/planos\/marcas\.js";/);
  for (const ruta of ["../src/modules/observaciones/observaciones.js", "../src/modules/observaciones/ModuloObservaciones.jsx", "../src/portal/PortalCliente.jsx"]) {
    const fuente = leer(ruta);
    assert.ok(!/entrega\/(filasDeEntrega|pdfDeEntrega|datosDeEntrega)/.test(fuente), `${ruta} no trae lo del PDF`);
    assert.ok(!/from "[^"]*entrega\/PanelDeEntrega"/.test(fuente), `${ruta} no trae el panel de entrada`);
  }
  assert.match(leer("../src/modules/observaciones/ModuloObservaciones.jsx"), /const PanelDeEntrega = lazy\(\(\) => import\("\.\/entrega\/PanelDeEntrega"\)\);/);
});
