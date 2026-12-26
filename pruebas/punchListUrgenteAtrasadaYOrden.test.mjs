// El punch list: TERMINADA NO ES URGENTE NI ESTÁ ATRASADA, Y EL LISTADO VA POR NÚMERO (CDE).
//
// Hernán, 26/12/2026: «Una actividad si ya está terminada ya no es urgente. Así
// mismo si ya está terminada ya no está atrasada, solo está atrasada si es que
// sigue en ejecutando o a la espera de confirmación. Poner el listado en el
// mismo orden siempre, debería ser en su orden numérico».
//
// Hasta ese día la etiqueta «URGENTE» salía mirando solo lo guardado —una
// terminada la seguía mostrando—; «VENCIÓ» (así se llamaba) salía también en la
// terminada que esperaba el visto bueno, y la contaba el aviso de arriba; y las
// tarjetas iban por apuro: lo vencido y lo urgente primero. Al terminar un
// punto, cambiaba de lugar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { esUrgente, estaAtrasada, hastaCuando, atrasadasDice, hoyEnEcuador, estadoDelPunto } from "../src/modules/observaciones/entrega/estadosDelPunto.js";
import * as delServidor from "../api/_estadosDelPunto.js";
import { enOrdenDeNumero, numerosDeLaLista } from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { listasQueVe } from "../api/_entregaDelExterno.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
const ficha = leer("../src/modules/observaciones/entrega/FichaDelPunto.jsx");
const matriz = leer("../src/modules/observaciones/entrega/TablaParaCompletar.jsx");
const servidor = leer("../api/_entregaDelExterno.js");
const pagina = leer("../src/modules/observaciones/entrega/ListaDelExterno.jsx");

const HOY = "2026-12-26";
// Una actividad marcada urgente, en cada uno de los seis estados. Lo del punto va en la misma fila, como le llega al cliente.
const urgente = (mas = {}) => ({ id: 1, estado: "abierta", prioridad: "urgente", titulo: "Gotea la llave", ...mas });
const abierta = urgente();
const enEspera = urgente({ espera_confirmacion: true });
const ejecutando = urgente({ fecha_limite: "2026-12-24", hora_ingreso: "08:00" });
const terminada = urgente({ estado: "resuelta", resuelta_at: "2026-12-25T15:00:00Z", fecha_limite: "2026-12-24", hora_ingreso: "08:00" });
const cerrada = urgente({ estado: "verificada", resuelta_at: "2026-12-25T15:00:00Z", cliente_visto_at: "2026-12-25T18:00:00Z", cliente_conforme: true, fecha_limite: "2026-12-24", hora_ingreso: "08:00" });
const cancelada = urgente({ estado: "anulada", fecha_limite: "2026-12-24", hora_ingreso: "08:00" });

test("los datos de estas pruebas son uno de cada estado", () => {
  assert.deepEqual([abierta, enEspera, ejecutando, terminada, cerrada, cancelada].map(o => estadoDelPunto(o)), ["abierta", "confirmar", "ejecutando", "terminada", "cerrada", "cancelada"]);
});

// ── Urgente ──────────────────────────────────────────────────────────────────

test("una actividad terminada ya no es urgente; tampoco la cerrada ni la cancelada", () => {
  assert.equal(esUrgente(terminada), false);
  assert.equal(esUrgente(cerrada), false);
  assert.equal(esUrgente(cancelada), false);
});

test("mientras está por resolver, lo marcado urgente sigue siéndolo: abierta, en espera de confirmación o ejecutándose", () => {
  assert.equal(esUrgente(abierta), true);
  assert.equal(esUrgente(enEspera), true);
  assert.equal(esUrgente(ejecutando), true);
  // Solo lo que alguien marcó: las otras prioridades no son «urgente».
  for (const prioridad of ["alta", "media", "baja", null, undefined]) assert.equal(esUrgente({ ...abierta, prioridad }), false, String(prioridad));
  assert.equal(esUrgente(null), false);
});

test("la marca no se borra: si la actividad vuelve a abrirse («No quedó bien»), vuelve a ser urgente", () => {
  assert.equal(terminada.prioridad, "urgente", "lo guardado no se toca al terminarla");
  const devuelta = { ...terminada, estado: "en_proceso", resuelta_at: null };
  assert.equal(esUrgente(devuelta), true);
});

// ── Atrasada ─────────────────────────────────────────────────────────────────

test("una actividad terminada ya no está atrasada, por más que su fecha haya pasado; tampoco la cerrada ni la cancelada", () => {
  assert.equal(estaAtrasada(terminada, terminada, HOY), false);
  assert.equal(estaAtrasada(cerrada, cerrada, HOY), false);
  assert.equal(estaAtrasada(cancelada, cancelada, HOY), false);
});

test("está atrasada solo si se está ejecutando o está en espera de confirmación, y ya pasó su día", () => {
  assert.equal(estaAtrasada(ejecutando, ejecutando, HOY), true, "entró el 24, hoy es 26 y sigue sin terminarse");
  const esperaConFecha = { ...enEspera, fecha_limite: "2026-12-20" };
  assert.equal(estaAtrasada(esperaConFecha, esperaConFecha, HOY), true, "espera confirmación desde antes de su fecha, que ya pasó");
  // En su día todavía no: recién al día siguiente.
  const deHoy = { ...ejecutando, fecha_limite: HOY };
  assert.equal(estaAtrasada(deHoy, deHoy, HOY), false);
  assert.equal(estaAtrasada(deHoy, deHoy, "2026-12-27"), true);
  // En espera de confirmación y sin fecha: no hay día contra el cual atrasarse.
  assert.equal(estaAtrasada(enEspera, enEspera, HOY), false);
});

test("una «Abierta» no está atrasada aunque tenga una fecha pasada: todavía no está coordinada (le falta la hora)", () => {
  const conFechaSola = { ...abierta, fecha_limite: "2026-12-10" };
  assert.equal(estadoDelPunto(conFechaSola), "abierta");
  assert.equal(estaAtrasada(conFechaSola, conFechaSola, HOY), false);
  // Con su hora ya se está ejecutando, y entonces sí.
  assert.equal(estaAtrasada(conFechaSola, { hora_ingreso: "09:00" }, HOY), true);
});

test("un trabajo que entra un día y termina otro no está atrasado hasta que pasa la terminación que se le escribió", () => {
  const punto = { hora_ingreso: "08:00", culmino_fecha: "2026-12-27" };
  const o = { ...abierta, fecha_limite: "2026-12-24" };
  assert.equal(hastaCuando(o, punto), "2026-12-27");
  assert.equal(estaAtrasada(o, punto, HOY), false, "entró el 24 y termina el 27: el 26 está en su plazo");
  assert.equal(estaAtrasada(o, punto, "2026-12-27"), false);
  assert.equal(estaAtrasada(o, punto, "2026-12-28"), true);
  // Sin terminación escrita, el día es el de su ingreso.
  assert.equal(hastaCuando(o, { hora_ingreso: "08:00" }), "2026-12-24");
  // Una terminación anterior al ingreso es una fecha mal puesta (la matriz ya lo avisa): cuenta la que cae más tarde.
  assert.equal(hastaCuando(o, { culmino_fecha: "2026-12-20" }), "2026-12-24");
  // Sin ninguna fecha, nada.
  assert.equal(hastaCuando(abierta, {}), "");
  assert.equal(hastaCuando({ ...abierta, fecha_limite: "mañana" }, {}), "", "lo que no es una fecha no cuenta");
});

test("el día de hoy es el de Ecuador: de noche allá ya es mañana en hora universal, y no por eso se atrasa nada", () => {
  // Las 23:30 del 26 en Ecuador son las 04:30 del 27 en hora universal.
  assert.equal(hoyEnEcuador(new Date("2026-12-27T04:30:00Z")), "2026-12-26");
  assert.equal(hoyEnEcuador(new Date("2026-12-27T05:00:00Z")), "2026-12-27");
  const deHoy = { ...ejecutando, fecha_limite: "2026-12-26" };
  assert.equal(estaAtrasada(deHoy, deHoy, hoyEnEcuador(new Date("2026-12-27T04:30:00Z"))), false);
  // Con el día vacío no se dice que nada esté atrasado.
  assert.equal(estaAtrasada(ejecutando, ejecutando, ""), false);
  assert.equal(estaAtrasada(null, null, HOY), false);
});

test("el aviso de arriba de la lista dice cuántas están atrasadas, y sin ninguna no dice nada", () => {
  assert.equal(atrasadasDice(1), "1 está atrasada: ya pasó su fecha y sigue sin terminarse.");
  assert.equal(atrasadasDice(3), "3 están atrasadas: ya pasó su fecha y siguen sin terminarse.");
  assert.equal(atrasadasDice(0), "");
});

test("el servidor usa la misma regla: su copia dice lo mismo de cada actividad", () => {
  for (const o of [abierta, enEspera, ejecutando, terminada, cerrada, cancelada]) {
    assert.equal(delServidor.esUrgente(o), esUrgente(o), estadoDelPunto(o));
    assert.equal(delServidor.estaAtrasada(o, o, HOY), estaAtrasada(o, o, HOY), estadoDelPunto(o));
  }
});

// ── El orden ─────────────────────────────────────────────────────────────────

test("el listado va siempre en el orden de sus números: ni el apuro, ni la fecha, ni el estado mueven a nadie", () => {
  const lista = [
    { id: 14, estado: "abierta", prioridad: "urgente", fecha_limite: "2026-12-01" },
    { id: 11, estado: "verificada", prioridad: "media" },
    { id: 13, estado: "anulada", prioridad: "media" },
    { id: 15, estado: "resuelta", prioridad: "urgente" },
    { id: 12, estado: "en_proceso", prioridad: "baja" },
  ];
  const enOrden = enOrdenDeNumero(lista);
  assert.deepEqual(enOrden.map(o => o.id), [11, 12, 13, 14, 15]);
  // Es el mismo orden de los números que lleva cada una: el 1, el 2, el 3…
  const numeros = numerosDeLaLista(lista);
  assert.deepEqual(enOrden.map(o => numeros[o.id]), [1, 2, 3, 4, 5]);
  // Terminar la 14 o marcar urgente la 12 no cambia nada.
  const despues = lista.map(o => (o.id === 14 ? { ...o, estado: "resuelta" } : o.id === 12 ? { ...o, prioridad: "urgente" } : o));
  assert.deepEqual(enOrdenDeNumero(despues).map(o => o.id), [11, 12, 13, 14, 15]);
  // No toca la lista que recibe, y lo que no es un punto no entra.
  assert.deepEqual(lista.map(o => o.id), [14, 11, 13, 15, 12]);
  assert.deepEqual(enOrdenDeNumero([null, { id: 2 }, undefined, { id: 1 }, {}]).map(o => o.id), [1, 2]);
  assert.deepEqual(enOrdenDeNumero(null), []);
});

test("en la pantalla, el punch list se ordena por número; Observaciones sigue con lo que más aprieta primero", () => {
  assert.match(modulo, /const lista = \(enPunchList \? enOrdenDeNumero\(observaciones\) : ordenarObservaciones\(observaciones\)\)\s+\.filter\(seVe\)/);
  // Lo cancelado que se ve con lo que falta entra en ese mismo orden.
  assert.match(modulo, /const loQueSeVe = canceladasTambien\.length \? enOrdenDeNumero\(\[\.\.\.lista, \.\.\.canceladasTambien\]\) : lista;/);
  // La matriz ya iba por número, y sigue.
  assert.match(matriz, /\.sort\(porNumero\);/);
  // El orden de Observaciones no se tocó.
  assert.match(leer("../src/modules/observaciones/observaciones.js"), /\/\*\* Primero lo que más aprieta: vencido, urgente, y lo más viejo\. \*\/\nexport function ordenarObservaciones\(/);
});

// ── La pantalla del equipo ───────────────────────────────────────────────────

test("en las tarjetas del punch list «URGENTE» y «ATRASADA» salen de la regla; en Observaciones, de lo de siempre", () => {
  assert.match(modulo, /const delPunto = deLosPuntos\.puntos\[o\.id\] \|\| \{\}, hasta = enPunchList \? hastaCuando\(o, delPunto\) : "";\s+const vencida = enPunchList \? estaAtrasada\(o, delPunto\) : o\.fecha_limite && o\.fecha_limite < hoyISO && ABIERTAS_OBS\.includes\(o\.estado\);/);
  assert.match(modulo, /\{\(enPunchList \? esUrgente\(o\) : o\.prioridad === "urgente"\) && chip\("URGENTE", "danger"\)\}/);
  // «para el 27 dic» se lee solo mientras la actividad está por resolver, y es el mismo día que mira «atrasada»: en una
  // terminada ya no dice para cuándo era, y un trabajo que termina el 27 no dice «para el 24» por haber entrado ese día.
  assert.match(modulo, /\{hasta && !vencida && estaPorResolver\(o\) \? ` · para el \$\{dia\(hasta\)\}` : ""\}/);
  // La etiqueta lleva sus palabras («atrasada») y el día hasta el que tenía.
  assert.match(modulo, /\{vencida && chip\(enPunchList \? `ATRASADA · \$\{dia\(hasta\)\}` : `VENCIÓ \$\{dia\(o\.fecha_limite\)\}`, "warning"\)\}/);
});

test("el aviso de arriba cuenta las atrasadas de la lista que se mira, con la misma regla", () => {
  assert.match(modulo, /const atrasadas = enPunchList \? deLaEntrega\.filter\(o => estaAtrasada\(o, deLosPuntos\.puntos\[o\.id\] \|\| \{\}\)\)\.length : r\.vencidas;/);
  assert.match(modulo, /\{atrasadas > 0 && \(\s+<div className="aviso-de-atrasadas"/);
  assert.match(modulo, /\{enPunchList \? atrasadasDice\(atrasadas\) : `\$\{atrasadas\} \$\{atrasadas === 1 \? "pasó" : "pasaron"\} la fecha que se había comprometido\.`\}/);
});

test("en la ficha, «Urgente» se puede marcar solo mientras la actividad está por resolver; terminada, ya no se ve", () => {
  assert.match(ficha, /const urgente = esUrgente\(o\), sePuedeApurar = estaPorResolver\(o\);/);
  assert.match(ficha, /\{completa && sePuedeApurar\s+\? <button className="urgente" aria-pressed=\{urgente\} title="Lo urgente se ve marcado en la lista, y quien lo arregla también lo ve"/);
  assert.match(ficha, /: urgente && <span style=\{\{ fontWeight: 700, color: colors\.danger \}\}>URGENTE<\/span>\}/);
  // Ya no promete que lo urgente va primero: la lista va por número.
  assert.doesNotMatch(ficha, /va primero en la lista/);
  // Marcarla y desmarcarla guarda lo mismo de siempre.
  assert.match(ficha, /guardar\.enLaObservacion\(o, \{ prioridad: urgente \? "media" : "urgente" \}, "si es urgente"\)/);
});

// ── El enlace del Externo ────────────────────────────────────────────────────

const ruiz = { id: 31, lead_id: 15, nombre: "Carpintería Ruiz", empresa: "", email: "", token: "a".repeat(48), vence_el: null, cortado_at: null };
const recorridos = [{ id: 7, fecha: "2026-12-14", tipo: "entrega", cerrada_at: null }];
const punto = (id, mas = {}) => ({ id, recorrida_id: 7, titulo: `Punto ${id}`, detalle: null, ubicacion: null, estado: "abierta", prioridad: "media", fecha_limite: null,
  responsable_id: null, responsable_nombre: null, responsable_externo: "Carpintería Ruiz", visible_cliente: true, resuelta_at: null, resuelta_nombre: null, verificada_at: null,
  cliente_visto_at: null, cliente_conforme: null, cliente_nota: null, ...mas });
const observaciones = [
  punto(101, { estado: "resuelta", prioridad: "urgente", fecha_limite: "2026-12-20", resuelta_at: "2026-12-22T15:00:00Z" }),   // terminado
  punto(102, { responsable_externo: "Pintor Gómez", prioridad: "urgente", fecha_limite: "2026-12-20" }),                          // de otro, se está ejecutando
  punto(103, { estado: "anulada", prioridad: "urgente", fecha_limite: "2026-12-20" }),                                            // cancelado
  punto(104, { prioridad: "urgente", fecha_limite: "2026-12-20" }),                                                               // se está ejecutando
  punto(105, { fecha_limite: "2026-12-20" }),                                                                                      // abierto: fecha sin hora
  punto(106, { estado: "en_proceso", fecha_limite: "2026-12-24" }),                                                               // entra el 24 y termina el 27
  punto(107, { fecha_limite: "2026-12-21" }),                                                                                      // en espera de confirmación
  punto(108, { responsable_externo: "Pintor Gómez", estado: "verificada", prioridad: "urgente" }),                                // de otro, terminado
];
const horarios = { 101: { hora_ingreso: "08:00" }, 102: { hora_ingreso: "08:00" }, 103: { hora_ingreso: "08:00" }, 104: { hora_ingreso: "08:00" }, 106: { hora_ingreso: "08:00" } };
const laDeRuiz = () => listasQueVe({ acceso: ruiz, recorridos, observaciones, horarios, realizados: { 106: { culmino_fecha: "2026-12-27" } }, enEspera: { 107: true }, hoy: HOY })[0];

test("al Externo, sus puntos le llegan en el orden de sus números, y después los demás, también por número: terminar uno no lo mueve", () => {
  const lista = laDeRuiz();
  assert.deepEqual(lista.puntos.map(p => [p.numero, p.mio]), [[1, true], [3, true], [4, true], [5, true], [6, true], [7, true], [2, false], [8, false]]);
  assert.deepEqual(lista.puntos.filter(p => p.mio).map(p => p.estadoDelPunto), ["terminada", "cancelada", "ejecutando", "abierta", "ejecutando", "confirmar"]);
  // Ya no hay un orden por estado: lo suyo sigue arriba (Hernán, 16/12/2026, la «A»), pero cada grupo va por número.
  assert.doesNotMatch(servidor, /ORDEN_DE_LO_SUYO/);
  assert.match(servidor, /puntos: \[\.\.\.\[\.\.\.suyos\]\.sort\(porNumero\), \.\.\.salen\.filter\(o => !esSuyo\.has\(o\.id\)\)\.sort\(porNumero\)\]\.map\(punto\),/);
});

test("al Externo no le sale «Urgente» en lo terminado ni en lo cancelado, sea suyo o de otro", () => {
  const urgentes = Object.fromEntries(laDeRuiz().puntos.map(p => [p.id, p.urgente]));
  assert.deepEqual(urgentes, { 101: false, 103: false, 104: true, 105: false, 106: false, 107: false, 102: true, 108: false });
  assert.match(servidor, /urgente: esUrgente\(o\), limite: o\.fecha_limite \|\| null,/);
});

test("al Externo le sale «Atrasado» solo en lo que se está ejecutando o espera confirmación y ya pasó su día", () => {
  const atrasados = Object.fromEntries(laDeRuiz().puntos.map(p => [p.id, p.vencido]));
  assert.deepEqual(atrasados, {
    101: false,   // terminado, aunque su fecha pasó
    103: false,   // cancelado
    104: true,    // se está ejecutando desde el 20
    105: false,   // abierto: tiene fecha pero no hora
    106: false,   // entró el 24 y termina el 27: está en su plazo
    107: true,    // espera confirmación y su fecha pasó
    102: true,    // el de otro, igual
    108: false,
  });
  assert.match(servidor, /vencido: estaAtrasada\(o, delPunto, hoy \|\| ""\),/);
  // Sin el día de hoy, el servidor no dice que nada esté atrasado.
  const sinHoy = listasQueVe({ acceso: ruiz, recorridos, observaciones, horarios, enEspera: { 107: true } })[0];
  assert.ok(sinHoy.puntos.every(p => p.vencido === false));
  // La página lo dice con la palabra de Hernán.
  assert.match(pagina, /\{p\.vencido && chip\("Atrasado", "warning"\)\}/);
  assert.doesNotMatch(pagina, /"Vencido"/);
});
