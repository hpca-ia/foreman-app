// La aprobación de materiales (submittals), módulo 4 del CDE. Primera parte.
//
// Hernán, 17/12/2026: «siguiente tema de el prompt CDE?» —el 4: «Aprobación de
// materiales (submittals): ficha técnica o muestra ligada a un rubro, ciclo
// técnico (aprobado, con observaciones, rechazado, reenviar) y luego, si
// corresponde, la aprobación del cliente con el mecanismo actual»—. Y sobre la
// cantidad: «la del presupuesto no es siempre la final, esta es la final y que
// se ejecuta, el presupuesto siempre es referencial».
//
// Un material que figura aprobado sin estarlo se compra mal, y una cantidad
// final mal leída se compra de más o de menos. Por eso estas reglas no se
// dejan a ojo: quién lo tiene, qué contestó el cliente y por cuál
// presentación, cómo se lee un número escrito a mano y qué se suma y qué no.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ESTADOS, estadoDice, RESPUESTAS, respuestaDice, estaAprobado, presentacionDice, DIAS_PARA_REVISAR, fechaPropuesta, plazoDe, comoLlegoLaRespuesta,
  clienteDe, clienteDeLaPresentacion, clienteDeAntesDice, tituloDelPedido, descripcionParaElCliente,
  situacionDe, quienLoTiene, loTieneDice, loTengoYo, losQueMeEsperan, esMio, teEsperanDice,
  FICHAS, fichaDe, cuentaDeFichas, cuentaPorProyecto, filtrarMateriales, enOrden, quienYCuandoDice, detalleDice,
  numeroDice, cantidadDice, cantidadDeTexto, noEsCantidad, unidadPelada, mismaUnidad, referenciaDe, rubrosDice, diferenciaDice, ORIGENES, origenDice,
  cantidadDelMaterial, cantidadParaGuardar, cambioLaCantidad,
  loPresentado, firmaDeLaRespuesta, archivosDe, movimientoDice,
  BORRADOR_VACIO, claveDelBorrador, claveDeLaPresentacion, borradorLimpio, hayBorrador, hayPresentacion, porQueNoSeAnota, porQueNoSePresenta, avisosAlPresentar,
  correoDelAviso, paraPresentar, borradorDesde, LO_ESCRITO_VACIO, claveDeLoEscrito, loEscritoLimpio, seAnotaDeOtro, porQueNoSeResponde, paraResponder,
  loEscritoPara, hayAlgoEscrito, seLePidioAlCliente, notaSinCantidad, tocoLaPresentacion,
  quePuedeHacer, CARPETA, carpetaDe, rutaDelArchivo, descripcionDelArchivo, constanciaDeMaterial, listaDeMateriales, aQuienDe, MEDIOS,
} from "../src/modules/materiales/reglas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const HOY = "2026-12-21"; // lunes

// Un material en revisión: lo presentó Hernán (1) el 16 y lo revisa Luis (5), para el 23.
const material = (extra = {}) => ({ id: 7, lead_id: 40, numero: 3, codigo: "RBG-MAT-003", nombre: "Porcelanato 60×60 gris mate", estado: "en_revision", con_cliente: false,
  revisor_id: 5, acceso_id: null, revisor_nombre: "Luis Andrade", revisor_empresa: null, fecha_limite: "2026-12-23",
  presentacion_id: 31, presentacion_numero: 1, presento_id: 1, presento_nombre: "Hernán Cueva", presentado_at: "2026-12-16T15:00:00Z", respondido_at: null, aprobacion_task_id: null,
  cantidad_final: null, cantidad_unidad: null, cantidad_origen: null, cantidad_nota: null, cantidad_por: null, cantidad_nombre: null, cantidad_at: null,
  creado_por: 1, creado_nombre: "Hernán Cueva", created_at: "2026-12-15T15:00:00Z", anulado_por: null, anulado_nombre: null, anulado_at: null, anulado_motivo: null, ...extra });
const aprobado = (extra = {}) => material({ estado: "aprobado", respondido_at: "2026-12-17T15:00:00Z", ...extra });
// Un pedido al cliente, en el registro de FOREMAN (`aprobaciones_cliente`): del punto 900, pedido el 18.
const pedido = (id, extra = {}) => ({ id, task_id: 900, pedida_at: "2026-12-18T15:00:00Z", created_at: "2026-12-18T15:00:01Z",
  respuesta: null, respuesta_at: null, respuesta_nota: null, retirada_at: null, vence_el: null, ...extra });
const puede = o => Object.entries(o).filter(([, v]) => v === true).map(([k]) => k).sort();

// ── Los estados y las cuatro respuestas ──

test("los estados son siete y «vencido» no es uno: es uno en revisión con la fecha pasada", () => {
  assert.deepEqual(Object.keys(ESTADOS), ["por_presentar", "en_revision", "aprobado", "aprobado_con_observaciones", "para_reenviar", "rechazado", "anulado"]);
  assert.equal(ESTADOS.vencido, undefined);
  assert.equal(estadoDice("en_revision"), "En revisión");
  assert.equal(estadoDice("aprobado_con_observaciones"), "Aprobado con observaciones");
  assert.equal(estadoDice("uno_nuevo"), "uno_nuevo", "uno que no se conoce se muestra tal cual, no en blanco");
  assert.equal(estadoDice(null), "—");
  // La base admite esos mismos estados, y ninguno más.
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  const enLaBase = [...sql.slice(sql.indexOf("add constraint materiales_estado check"), sql.indexOf("else false end);")).matchAll(/when '(\w+)'/g)].map(m => m[1]);
  assert.deepEqual([...enLaBase].sort(), Object.keys(ESTADOS).sort());
});

test("las respuestas de quien lo revisa son cuatro, y solo «Aprobado» no pide escribir nada", () => {
  assert.deepEqual(Object.keys(RESPUESTAS), ["aprobado", "aprobado_con_observaciones", "reenviar", "rechazado"]);
  assert.deepEqual(Object.values(RESPUESTAS).map(r => r.dice), ["Aprobado", "Aprobado con observaciones", "Reenviar", "Rechazado"]);
  assert.deepEqual(Object.entries(RESPUESTAS).filter(([, r]) => !r.pide).map(([k]) => k), ["aprobado"]);
  assert.deepEqual(Object.values(RESPUESTAS).map(r => r.tono), ["bien", "bien", "ojo", "mal"]);
  assert.equal(respuestaDice("reenviar"), "Reenviar");
  assert.equal(respuestaDice("quizás"), "");
  // «Aprobado» y «con observaciones» son aprobado: lo demás, no.
  assert.deepEqual(["aprobado", "aprobado_con_observaciones", "para_reenviar", "rechazado", "en_revision", "por_presentar", "anulado"].map(estado => estaAprobado({ estado })), [true, true, false, false, false, false, false]);
  assert.equal(estaAprobado(null), false);
  assert.equal(presentacionDice(1), "1ª presentación");
  assert.equal(presentacionDice(3), "3ª presentación");
  // La base admite esas mismas cuatro, y el texto es obligatorio salvo en «aprobado».
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  assert.match(sql, /respuesta in \('aprobado', 'aprobado_con_observaciones', 'reenviar', 'rechazado'\)/);
  assert.match(sql, /and \(respuesta = 'aprobado' or length\(btrim\(coalesce\(respuesta_texto, ''\)\)\) > 0\)/);
  // Por dónde llegó la respuesta que anota otro: los medios de la pantalla son los de la base, más «foreman».
  const medios = /respuesta_por_donde in \(([^)]+)\)/.exec(sql)[1].replace(/['\s]/g, "").split(",");
  assert.deepEqual(medios.filter(x => x !== "foreman").sort(), MEDIOS.map(m => m.id).sort());
});

// ── Las fechas ──

test("la fecha se propone a 5 días hábiles: no cuenta sábado ni domingo", () => {
  assert.equal(DIAS_PARA_REVISAR, 5);
  assert.equal(fechaPropuesta("2026-12-21"), "2026-12-28", "lunes → el lunes que sigue");
  assert.equal(fechaPropuesta("2026-12-18"), "2026-12-25", "viernes → el viernes que sigue");
  assert.equal(fechaPropuesta("2026-12-19"), "2026-12-25", "sábado → viernes");
  assert.equal(fechaPropuesta("2026-12-28"), "2027-01-04", "pasa de año");
});

test("solo uno en revisión puede estar vencido, y de un material se dice «vencido»", () => {
  assert.deepEqual(plazoDe(material(), HOY), { vencida: false, dias: 2, dice: "23 dic · en 2 días", tono: "" });
  assert.deepEqual(plazoDe(material({ fecha_limite: "2026-12-18" }), HOY), { vencida: true, dias: -3, dice: "Vencido hace 3 días", tono: "vencida" });
  assert.equal(plazoDe(material({ fecha_limite: "2026-12-20" }), HOY).dice, "Vencido hace 1 día");
  assert.deepEqual(plazoDe(material({ fecha_limite: HOY }), HOY), { vencida: false, dias: 0, dice: "Vence hoy", tono: "pronto" });
  assert.equal(plazoDe(material({ fecha_limite: "2026-12-22" }), HOY).dice, "Vence mañana");
  // Con la respuesta dada ya no vence nada, aunque la fecha haya pasado.
  for (const estado of ["aprobado", "aprobado_con_observaciones", "para_reenviar", "rechazado", "anulado", "por_presentar"]) {
    assert.equal(plazoDe(material({ estado, fecha_limite: "2026-12-10" }), HOY).vencida, false, estado);
  }
  // La respuesta dice si llegó a tiempo, contra la fecha de ESA presentación.
  assert.deepEqual(comoLlegoLaRespuesta({ respuesta_at: "2026-12-19T15:00:00Z", fecha_limite: "2026-12-18" }), { dia: "2026-12-19", tarde: true, dice: "1 día tarde" });
  assert.equal(comoLlegoLaRespuesta({ respuesta_at: "2026-12-17T15:00:00Z", fecha_limite: "2026-12-18" }).dice, "a tiempo");
  assert.equal(comoLlegoLaRespuesta({ fecha_limite: "2026-12-18" }), null, "sin respuesta no hay nada que decir");
});

// ── El cliente ──

test("al cliente no se le pide nada hasta que lo aprueba quien lo revisa, y un anulado no espera a nadie", () => {
  assert.equal(clienteDe(material(), []), null, "no está marcado: el cliente no lo aprueba");
  assert.deepEqual(clienteDe(material({ con_cliente: true }), []), { estado: "todavia_no" });
  for (const estado of ["por_presentar", "para_reenviar", "rechazado"]) assert.deepEqual(clienteDe(material({ con_cliente: true, estado }), []), { estado: "todavia_no" }, estado);
  assert.deepEqual(clienteDe(aprobado({ con_cliente: true }), []), { estado: "falta_pedir" });
  assert.deepEqual(clienteDe(aprobado({ con_cliente: true, estado: "aprobado_con_observaciones" }), []), { estado: "falta_pedir" });
  assert.equal(clienteDe(material({ con_cliente: true, estado: "anulado", aprobacion_task_id: 900 }), [pedido(1)]), null);
  assert.equal(clienteDe(null, []), null);
});

test("del registro del cliente vale el último pedido del punto: pendiente, aprobado, observado o retirado", () => {
  const m = aprobado({ con_cliente: true, aprobacion_task_id: 900 });
  assert.deepEqual(clienteDe(m, [pedido(1, { vence_el: "2026-12-24T00:00:00" })]), { estado: "pendiente", pedida_at: "2026-12-18T15:00:00Z", vence_el: "2026-12-24" });
  assert.deepEqual(clienteDe(m, [pedido(1, { respuesta: "aprobado", respuesta_at: "2026-12-19T16:00:00Z", respuesta_nota: " Adelante. " })]),
    { estado: "aprobado", cuando: "2026-12-19T16:00:00Z", nota: "Adelante.", pedida_at: "2026-12-18T15:00:00Z" });
  assert.equal(clienteDe(m, [pedido(1, { respuesta: "observado", respuesta_at: "2026-12-19T16:00:00Z", respuesta_nota: "Más claro." })]).estado, "observado");
  // Retirado: hay que pedírselo otra vez.
  assert.deepEqual(clienteDe(m, [pedido(1, { retirada_at: "2026-12-19T16:00:00Z" })]), { estado: "falta_pedir", retirado: true });
  // Lo observó, y se le volvió a pedir por lo mismo: vale el pedido nuevo. El orden en que llegan no importa.
  const dos = [pedido(2, { pedida_at: "2026-12-20T10:00:00Z", created_at: "2026-12-20T10:00:00Z" }), pedido(1, { respuesta: "observado", respuesta_at: "2026-12-19T16:00:00Z" })];
  assert.equal(clienteDe(m, dos).estado, "pendiente");
  assert.equal(clienteDe(m, [...dos].reverse()).estado, "pendiente");
  // Los pedidos de otro punto del checklist no son de este material.
  assert.deepEqual(clienteDe(m, [pedido(1, { task_id: 901, respuesta: "aprobado" })]), { estado: "pendiente", pedida_at: null, vence_el: null });
  // Se anotó el punto y el registro no llegó: sigue esperando; no se inventa una respuesta.
  assert.deepEqual(clienteDe(m, []), { estado: "pendiente", pedida_at: null, vence_el: null });
  assert.deepEqual(clienteDe(m, null), { estado: "pendiente", pedida_at: null, vence_el: null });
});

test("lo que el cliente contestó por una presentación anterior NUNCA se le cuenta a la nueva", () => {
  // El mismo punto del checklist sirve para la 1ª presentación y para la 2ª. El cliente aprobó la 1ª el 11;
  // el 16 se presentó de nuevo y la aprobó quien lo revisa. A la nueva todavía no la vio.
  const viejo = pedido(1, { pedida_at: "2026-12-10T10:00:00Z", created_at: "2026-12-10T10:00:00Z", respuesta: "aprobado", respuesta_at: "2026-12-11T10:00:00Z" });
  const m = aprobado({ con_cliente: true, aprobacion_task_id: 900, presentacion_numero: 2, presentado_at: "2026-12-16T15:00:00Z" });
  assert.deepEqual(clienteDe(m, [viejo]), { estado: "pendiente", pedida_at: null, vence_el: null }, "el «aprobado» de antes no es de esta");
  assert.equal(situacionDe(m, clienteDe(m, [viejo]), HOY).dice, "Espera al cliente");
  // Con el pedido nuevo, vale el nuevo.
  assert.equal(clienteDe(m, [viejo, pedido(2)]).estado, "pendiente");
  assert.equal(clienteDe(m, [viejo, pedido(2, { respuesta: "observado", respuesta_at: "2026-12-19T10:00:00Z" })]).estado, "observado");
  // A qué presentación le toca un pedido se decide con la hora de la BASE (`created_at`), no con la del
  // aparato de quien pidió (`pedida_at`): un reloj atrasado dos días no deja al pedido en la presentación anterior.
  const relojAtrasado = pedido(3, { pedida_at: "2026-12-15T10:00:00Z", created_at: "2026-12-18T10:00:00Z", respuesta: "aprobado", respuesta_at: "2026-12-19T10:00:00Z" });
  assert.equal(clienteDe(m, [relojAtrasado]).estado, "aprobado");
  // Y se piden esas dos horas a la base.
  assert.match(leer("../src/modules/materiales/datos.js"), /const APROBACION = "id,task_id,pedida_at,created_at,respuesta,respuesta_at,respuesta_nota,retirada_at,vence_el";/);
  // La base vacía el punto del material al presentar de nuevo, y fecha el material con la hora de esa presentación.
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  assert.match(sql, /presento_nombre = firma\.nombre, presentado_at = p\.created_at,\s+respondido_at = null, aprobacion_task_id = null/);
});

test("cada presentación anterior dice lo que el cliente contestó por ELLA", () => {
  const p1 = { id: 11, numero: 1, created_at: "2026-12-10T10:00:00Z", aprobacion_task_id: 900 };
  const p2 = { id: 12, numero: 2, created_at: "2026-12-16T15:00:00Z", aprobacion_task_id: 900 };
  const p3 = { id: 13, numero: 3, created_at: "2026-12-20T15:00:00Z", aprobacion_task_id: null };
  const filas = [
    pedido(1, { pedida_at: "2026-12-11T10:00:00Z", created_at: "2026-12-11T10:00:00Z", respuesta: "observado", respuesta_at: "2026-12-12T09:30:00Z", respuesta_nota: "Las quiero en luz cálida." }),
    pedido(2, { pedida_at: "2026-12-18T10:00:00Z", created_at: "2026-12-18T10:00:00Z", respuesta: "aprobado", respuesta_at: "2026-12-19T09:30:00Z" }),
  ];
  assert.deepEqual(clienteDeLaPresentacion(p1, p2, filas), { estado: "observado", cuando: "2026-12-12T09:30:00Z", nota: "Las quiero en luz cálida.", pedida_at: "2026-12-11T10:00:00Z" });
  assert.equal(clienteDeLaPresentacion(p2, p3, filas).estado, "aprobado", "la 2ª, con el mismo punto, tiene la suya");
  assert.equal(clienteDeLaPresentacion(p3, null, filas), null, "por la 3ª no se le pidió");
  assert.equal(clienteDeLaPresentacion({ id: 1, numero: 1 }, p2, filas), null);
  assert.equal(clienteDeLaPresentacion(null, p2, filas), null);
  // Las horas se dicen en la de Ecuador.
  assert.equal(clienteDeAntesDice(clienteDeLaPresentacion(p1, p2, filas)), "El cliente la observó el 12 dic 2026, 04:30: «Las quiero en luz cálida.»");
  assert.equal(clienteDeAntesDice(clienteDeLaPresentacion(p2, p3, filas)), "El cliente la aprobó el 19 dic 2026, 04:30.");
  // Se le pidió, y antes de que contestara se presentó de nuevo: el pedido se retiró.
  const retirado = [pedido(1, { pedida_at: "2026-12-11T10:00:00Z", created_at: "2026-12-11T10:00:00Z", retirada_at: "2026-12-16T15:00:00Z" })];
  assert.deepEqual(clienteDeLaPresentacion(p1, p2, retirado), { estado: "sin_respuesta", pedida_at: "2026-12-11T10:00:00Z" });
  assert.equal(clienteDeAntesDice(clienteDeLaPresentacion(p1, p2, retirado)), "Se le pidió al cliente el 11 dic 2026, 05:00 y no llegó a contestar: el pedido se retiró.");
  assert.equal(clienteDeAntesDice(null), "", "si no se le pidió, no se dice nada");
  // Se ve en la ficha, debajo de cada presentación anterior, y la ficha pide el registro de todos sus puntos.
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /const suyo = clienteDeLaPresentacion\(p, presentaciones\.find\(x => Number\(x\.numero\) === Number\(p\.numero\) \+ 1\), aprobaciones\);\s+return suyo \? <div className="cliente-de-antes"[^>]*>\{clienteDeAntesDice\(suyo\)\}<\/div>/);
  assert.match(leer("../src/modules/materiales/datos.js"), /const delCliente = await aprobacionesDe\(\[m\.data\.aprobacion_task_id, \.\.\.\(p\.data \|\| \[\]\)\.map\(x => x\.aprobacion_task_id\)\]\);/);
});

test("si no se pudo leer lo que contestó el cliente, la pantalla lo dice: no muestra «todavía no contestó» como si lo supiera", () => {
  // Sin las filas del registro, un material ya pedido se ve «espera al cliente», aunque el cliente lo haya
  // aprobado u observado. Es lo prudente —nunca da verde de más—, pero hay que avisar que puede no estar al día.
  const m = aprobado({ con_cliente: true, aprobacion_task_id: 900 });
  assert.equal(situacionDe(m, clienteDe(m, []), HOY).dice, "Espera al cliente");
  const datos = leer("../src/modules/materiales/datos.js");
  assert.match(datos, /export const SIN_REGISTRO = "No se pudo leer lo que contestó el cliente: lo que dice acá del cliente puede no estar al día\. Probá de nuevo en un momento\.";/);
  // La falla no se traga: sale junto con las filas que sí llegaron.
  assert.match(datos, /const \{ data, error \} = await supabase\.from\("aprobaciones_cliente"\)\.select\(APROBACION\)\.in\("task_id", tanda\)\.limit\(5000\);\s+if \(error\) fallo = true; else filas\.push\(\.\.\.\(data \|\| \[\]\)\);/);
  assert.match(datos, /return \{ filas, fallo \};/);
  assert.match(datos, /aprobaciones: delCliente\.filas, sinRegistro: delCliente\.fallo, sinTablas: false \};/, "en la lista");
  assert.match(datos, /aprobaciones: delCliente\.filas, sinRegistro: delCliente\.fallo \};/, "y en la ficha");
  // Se ve arriba de la lista, y en la ficha de un material que aprueba el cliente.
  const lista = leer("../src/modules/materiales/ModuloMateriales.jsx");
  assert.match(lista, /setSinRegistro\(!!r\.sinRegistro\);/);
  assert.match(lista, /\{sinRegistro && !abierto && !nuevo && <div role="status" className="sin-registro"[^>]*>\{SIN_REGISTRO\}<\/div>\}/);
  assert.match(leer("../src/modules/materiales/FichaDeMaterial.jsx"), /\{datos\.sinRegistro && m\.con_cliente && <div role="status" className="sin-registro"[^>]*>\{SIN_REGISTRO\}<\/div>\}/);
});

test("el pedido al cliente lleva el número y el nombre del material, y propone decirle qué se presentó", () => {
  assert.equal(tituloDelPedido(material()), "Aprobar material RBG-MAT-003 · Porcelanato 60×60 gris mate");
  assert.equal(descripcionParaElCliente({ marca: "FV", modelo: "Arizona", muestra: true, muestra_donde: "en la oficina" }), "Marca: FV. Modelo: Arizona. Hay una muestra para verla: en la oficina.");
  assert.equal(descripcionParaElCliente({ muestra: true }), "Hay una muestra física para verla.");
  assert.equal(descripcionParaElCliente({}), "", "sin nada que decir, no se inventa un texto");
  assert.equal(descripcionParaElCliente(null), "");
});

// ── Cómo está y quién lo tiene ──

test("«Aprobado», en verde, quiere decir con TODAS las aprobaciones que le tocan", () => {
  const dice = (m, c) => { const s = situacionDe(m, c, HOY); return [s.id, s.dice, s.tono, s.vencido]; };
  assert.deepEqual(dice(material({ estado: "por_presentar" }), null), ["por_presentar", "Por presentar", "nada", false]);
  assert.deepEqual(dice(material(), null), ["en_revision", "En revisión", "espera", false]);
  assert.deepEqual(dice(material({ fecha_limite: "2026-12-18" }), null), ["en_revision", "En revisión", "espera", true]);
  assert.deepEqual(dice(material({ estado: "para_reenviar" }), null), ["para_reenviar", "Para reenviar", "ojo", false]);
  assert.deepEqual(dice(material({ estado: "rechazado" }), null), ["rechazado", "Rechazado", "mal", false]);
  assert.deepEqual(dice(material({ estado: "anulado" }), null), ["anulado", "Anulado", "nada", false]);
  // Sin cliente, alcanza con quien lo revisa.
  assert.deepEqual(dice(aprobado(), null), ["aprobado", "Aprobado", "bien", false]);
  assert.deepEqual(dice(aprobado({ estado: "aprobado_con_observaciones" }), null), ["aprobado", "Aprobado con observaciones", "bien", false]);
  // Con cliente, mientras él no lo apruebe NO dice «Aprobado» ni va en verde.
  const conCliente = aprobado({ con_cliente: true });
  assert.deepEqual(dice(conCliente, { estado: "falta_pedir" }), ["falta_pedir", "Falta pedirle al cliente", "ojo", false]);
  assert.deepEqual(dice(conCliente, { estado: "pendiente", vence_el: "2026-12-24" }), ["espera_al_cliente", "Espera al cliente", "espera", false]);
  assert.deepEqual(dice(conCliente, { estado: "pendiente", vence_el: "2026-12-19" }), ["espera_al_cliente", "Espera al cliente", "espera", true], "con la fecha del pedido pasada");
  assert.deepEqual(dice(conCliente, { estado: "pendiente", vence_el: null }), ["espera_al_cliente", "Espera al cliente", "espera", false]);
  assert.deepEqual(dice(conCliente, { estado: "observado" }), ["observado", "Lo observó el cliente", "ojo", false]);
  assert.deepEqual(dice(conCliente, { estado: "aprobado" }), ["aprobado", "Aprobado", "bien", false]);
  // Lo que dice la pantalla con el registro de verdad: ningún camino da verde antes de tiempo.
  for (const filas of [[], [pedido(1)], [pedido(1, { retirada_at: "2026-12-19T10:00:00Z" })], [pedido(1, { respuesta: "observado", respuesta_at: "2026-12-19T10:00:00Z" })]]) {
    for (const punto of [null, 900]) {
      const m = aprobado({ con_cliente: true, aprobacion_task_id: punto });
      assert.notEqual(situacionDe(m, clienteDe(m, filas), HOY).tono, "bien", JSON.stringify({ punto, filas }));
    }
  }
});

test("a quién espera cada material, y a quien mira se le habla de vos", () => {
  const tiene = (m, c) => { const t = quienLoTiene(m, c); return [t.quien, t.id, t.nombre]; };
  assert.deepEqual(tiene(material({ estado: "por_presentar", presento_id: null, presento_nombre: null }), null), ["anoto", 1, "Hernán Cueva"]);
  assert.deepEqual(tiene(material(), null), ["revisor", 5, "Luis Andrade"]);
  assert.deepEqual(tiene(material({ estado: "para_reenviar" }), null), ["presento", 1, "Hernán Cueva"]);
  assert.deepEqual(tiene(material({ revisor_id: null, acceso_id: 44, revisor_nombre: "Arq. Paz" }), null), ["revisor", null, "Arq. Paz"], "un Externo: queda su nombre");
  // Aprobado por quien lo revisa: lo que falte es del cliente.
  const conCliente = aprobado({ con_cliente: true });
  assert.deepEqual(tiene(conCliente, { estado: "falta_pedir" }), ["presento", 1, "Hernán Cueva"]);
  assert.deepEqual(tiene(conCliente, { estado: "pendiente" }), ["cliente", null, "El cliente"]);
  assert.deepEqual(tiene(conCliente, { estado: "observado" }), ["presento", 1, "Hernán Cueva"]);
  // Con todo aprobado, rechazado o anulado no espera a nadie.
  for (const [m, c] of [[aprobado(), null], [conCliente, { estado: "aprobado" }], [material({ estado: "rechazado" }), null], [material({ estado: "anulado" }), null]]) assert.deepEqual(tiene(m, c), ["", null, ""]);

  assert.deepEqual(loTieneDice(material(), 5), { nombre: "Vos", nota: "te toca revisarlo", yo: true });
  assert.deepEqual(loTieneDice(material(), 1), { nombre: "Luis Andrade", nota: "lo está revisando", yo: false });
  assert.deepEqual(loTieneDice(material({ estado: "para_reenviar" }), 1), { nombre: "Vos", nota: "te toca presentarlo de nuevo", yo: true });
  assert.deepEqual(loTieneDice(material({ estado: "por_presentar" }), 1), { nombre: "Vos", nota: "te falta presentarlo", yo: true });
  assert.deepEqual(loTieneDice(conCliente, 1, { estado: "falta_pedir" }), { nombre: "Vos", nota: "te falta pedirle la aprobación al cliente", yo: true });
  assert.deepEqual(loTieneDice(conCliente, 1, { estado: "observado" }), { nombre: "Vos", nota: "el cliente lo observó: te toca presentarlo de nuevo o volver a pedírselo", yo: true });
  assert.deepEqual(loTieneDice(conCliente, 1, { estado: "pendiente" }), { nombre: "El cliente", nota: "tiene el pedido de aprobación", yo: false }, "el cliente nunca es «vos»");
});

test("el número del menú cuenta los que me toca revisar y los que me devolvieron para reenviar", () => {
  assert.equal(loTengoYo(material(), 5), true, "en revisión y lo reviso yo");
  assert.equal(loTengoYo(material(), 1), false, "lo presenté yo, pero lo tiene quien lo revisa");
  assert.equal(loTengoYo(material({ estado: "para_reenviar" }), 1), true, "me lo devolvieron");
  assert.equal(loTengoYo(material({ estado: "para_reenviar" }), 5), false);
  assert.equal(loTengoYo(aprobado(), 5), false);
  assert.equal(loTengoYo(material({ revisor_id: null }), null), false, "sin persona no hay «yo»");
  const varios = [material(), material({ id: 8, estado: "para_reenviar" }), material({ id: 9, revisor_id: 6 }), aprobado({ id: 10 })];
  assert.deepEqual(losQueMeEsperan(varios, 5).map(m => m.id), [7]);
  assert.deepEqual(losQueMeEsperan(varios, 1).map(m => m.id), [8]);
  assert.deepEqual(losQueMeEsperan(varios, 77), []);
  assert.equal(esMio(material(), 1), true);
  assert.equal(esMio(material(), 5), true);
  assert.equal(esMio(material(), 77), false);
  assert.equal(teEsperanDice(0), "");
  assert.equal(teEsperanDice(1), "1 material te espera");
  assert.equal(teEsperanDice(4), "4 materiales te esperan");
  // El menú pide solo esos estados, y por columnas.
  const datos = leer("../src/modules/materiales/datos.js");
  assert.match(datos, /\.select\("id,lead_id,codigo,nombre,estado,revisor_id,presento_id,fecha_limite"\)\s+\.in\("estado", \["en_revision", "para_reenviar"\]\)\s+\.or\(`revisor_id\.eq\.\$\{yo\},presento_id\.eq\.\$\{yo\}`\);/);
  assert.match(datos, /return error \? \[\] : losQueMeEsperan\(data \|\| \[\], yo\);/, "si la base no contesta, el menú no muestra un número: no rompe nada");
});

// ── La lista ──

// Los ocho de una obra: uno de cada cosa.
const laObra = () => {
  const materiales = [
    material(),
    material({ id: 8, numero: 4, codigo: "RBG-MAT-004", nombre: "Grifería de lavamanos", fecha_limite: "2026-12-18", revisor_id: null, acceso_id: 44, revisor_nombre: "Arq. Paz" }),
    material({ id: 9, numero: 5, codigo: "RBG-MAT-005", nombre: "Pintura interior", estado: "para_reenviar", presentacion_numero: 2, respondido_at: "2026-12-17T15:00:00Z" }),
    aprobado({ id: 10, numero: 1, codigo: "RBG-MAT-001", nombre: "Mesón de granito", con_cliente: true, aprobacion_task_id: 900, cantidad_final: 27.2, cantidad_unidad: "m²", cantidad_origen: "mano" }),
    material({ id: 11, numero: 6, codigo: "RBG-MAT-006", nombre: "Deck de madera", estado: "por_presentar", presentacion_id: null, presentacion_numero: 0, presento_id: null }),
    material({ id: 12, numero: 7, codigo: "RBG-MAT-007", nombre: "Cerámica de baños", estado: "rechazado", respondido_at: "2026-12-17T15:00:00Z" }),
    material({ id: 13, numero: 8, codigo: "RBG-MAT-008", nombre: "Tejas", estado: "anulado", anulado_at: "2026-12-19T15:00:00Z", anulado_motivo: "Era de otro proyecto.", presentacion_numero: 2 }),
    aprobado({ id: 14, numero: 9, codigo: "RBG-MAT-009", nombre: "Puertas lacadas", con_cliente: true }),
  ];
  const filas = [pedido(1, { respuesta: "aprobado", respuesta_at: "2026-12-19T16:30:00Z", respuesta_nota: "Me gusta." })];
  return { materiales, clientes: Object.fromEntries(materiales.map(m => [m.id, clienteDe(m, filas)])) };
};

test("las fichas de la lista: en cuál cae cada uno y cuántos hay; los anulados no cuentan en «Todos»", () => {
  assert.deepEqual(FICHAS.map(f => f.id), ["todos", "en_revision", "para_reenviar", "cliente", "aprobados", "por_presentar"]);
  const { materiales, clientes } = laObra();
  assert.deepEqual(Object.fromEntries(materiales.map(m => [m.codigo.slice(-3), fichaDe(m, clientes[m.id])])),
    { "003": "en_revision", "004": "en_revision", "005": "para_reenviar", "001": "aprobados", "006": "por_presentar", "007": "rechazado", "008": "anulado", "009": "cliente" });
  // Uno que observó el cliente vuelve a «para reenviar»; uno que lo espera, a «esperan al cliente».
  assert.equal(fichaDe(aprobado({ con_cliente: true }), { estado: "observado" }), "para_reenviar");
  assert.equal(fichaDe(aprobado({ con_cliente: true }), { estado: "pendiente" }), "cliente");
  assert.deepEqual(cuentaDeFichas(materiales, clientes, HOY), { todos: 7, en_revision: 2, para_reenviar: 1, cliente: 1, aprobados: 1, por_presentar: 1, vencidos: 1, rechazados: 1, anulados: 1 });
  assert.equal(cuentaDeFichas(materiales, clientes, "").vencidos, 0, "sin saber qué día es, no se dice que algo venció");
  const dos = cuentaPorProyecto([...materiales, material({ id: 99, lead_id: 41 })], clientes, HOY);
  assert.deepEqual(Object.keys(dos), ["40", "41"]);
  assert.equal(dos[40].todos, 7);
  assert.deepEqual([dos[41].todos, dos[41].en_revision, dos[41].vencidos], [1, 1, 0]);
  assert.deepEqual(cuentaDeFichas([], {}, HOY).todos, 0);
});

test("se busca por número, nombre, marca, modelo, rubro y por quien lo revisa, sin tildes ni mayúsculas", () => {
  const { materiales, clientes } = laObra();
  const codigos = (opciones) => filtrarMateriales(materiales, opciones).map(m => m.codigo.slice(-3));
  assert.deepEqual(codigos({ busca: "grifer" }), ["004"]);
  assert.deepEqual(codigos({ busca: "MESON" }), ["001"], "«Mesón», sin tilde y en mayúsculas");
  assert.deepEqual(codigos({ busca: "paz" }), ["004"], "por quien lo revisa");
  assert.deepEqual(codigos({ busca: "mat-00" }).length, 8, "por el número");
  assert.deepEqual(codigos({ busca: "graiman gris", presentaciones: { 7: { marca: "Graiman", modelo: "Gris mate" } } }), ["003"], "por la marca y el modelo de lo presentado");
  assert.deepEqual(codigos({ busca: "8.03", rubros: { 7: [{ rubro_numero: "8.03", rubro_nombre: "Porcelanato de pared" }] } }), ["003"], "por el rubro");
  assert.deepEqual(codigos({ busca: "graiman tejas" }), [], "todas las palabras tienen que estar");
  assert.deepEqual(codigos({ ficha: "cliente", clientes }), ["009"]);
  assert.deepEqual(codigos({ ficha: "aprobados", clientes }), ["001"]);
  assert.deepEqual(codigos({ ficha: "en_revision", clientes }), ["003", "004"]);
  assert.equal(codigos({ soloMios: true, usuarioId: 1 }).length, 8, "los que anoté o presenté");
  assert.equal(codigos({ soloMios: true, usuarioId: 5 }).length, 7, "los que reviso");
  assert.equal(codigos({ soloMios: true, usuarioId: 77 }).length, 0);
  assert.equal(codigos({}).length, 8);
});

test("la lista va primero con lo que espera algo; en revisión, lo que vence antes; los anulados, al final", () => {
  const { materiales, clientes } = laObra();
  assert.deepEqual(enOrden(materiales, clientes).map(m => m.codigo.slice(-3)), ["004", "003", "005", "009", "001", "007", "006", "008"]);
  assert.deepEqual(enOrden([...materiales].reverse(), clientes).map(m => m.codigo.slice(-3)), ["004", "003", "005", "009", "001", "007", "006", "008"], "venga como venga");
  // Adentro de un grupo, el más nuevo arriba.
  assert.deepEqual(enOrden([aprobado({ id: 1, numero: 1 }), aprobado({ id: 2, numero: 2 })]).map(m => m.numero), [2, 1]);
  assert.equal(materiales[0].codigo, "RBG-MAT-003", "y la lista que llega no se toca");
});

test("la columna «quién lo tiene» dice a quién espera y hasta cuándo, y ninguna frase queda cortada en «el»", () => {
  const dice = (m, cliente = null, usuarioId = 1) => { const q = quienYCuandoDice(m, { cliente, usuarioId, hoy: HOY }); return [q.nombre, q.nota, q.tono]; };
  assert.deepEqual(dice(material()), ["Luis Andrade", "para el 23 dic", ""]);
  assert.deepEqual(dice(material(), null, 5), ["Vos", "para el 23 dic", ""]);
  assert.deepEqual(dice(material({ fecha_limite: "2026-12-18" })), ["Luis Andrade", "vencido hace 3 días", "vencida"]);
  assert.deepEqual(dice(material({ fecha_limite: "2026-12-22" })), ["Luis Andrade", "vence mañana", "pronto"]);
  assert.deepEqual(dice(material({ revisor_id: null, acceso_id: 44, revisor_nombre: "Arq. Paz" })), ["Arq. Paz", "externo · para el 23 dic", ""]);
  assert.deepEqual(dice(material({ estado: "por_presentar" })), ["Vos", "te falta presentarlo", ""]);
  assert.deepEqual(dice(material({ estado: "por_presentar" }), null, 5), ["Sin presentar", "falta presentarlo", ""]);
  assert.deepEqual(dice(material({ estado: "para_reenviar" })), ["Vos", "te toca presentarlo de nuevo", ""]);
  assert.deepEqual(dice(material({ estado: "rechazado", respondido_at: "2026-12-17T15:00:00Z" })), ["Luis Andrade", "lo rechazó el 17 dic", ""]);
  assert.deepEqual(dice(material({ estado: "anulado", anulado_at: "2026-12-19T15:00:00Z" })), ["—", "anulado el 19 dic", ""]);
  assert.deepEqual(dice(aprobado()), ["Luis Andrade", "lo aprobó el 17 dic", ""]);
  const conCliente = aprobado({ con_cliente: true });
  assert.deepEqual(dice(conCliente, { estado: "pendiente", vence_el: "2026-12-24" }), ["El cliente", "tiene hasta el 24 dic", ""]);
  assert.deepEqual(dice(conCliente, { estado: "pendiente", vence_el: "2026-12-19" }), ["El cliente", "tenía hasta el 19 dic", "vencida"]);
  assert.deepEqual(dice(conCliente, { estado: "pendiente", vence_el: null }), ["El cliente", "todavía no contestó", ""]);
  assert.deepEqual(dice(conCliente, { estado: "falta_pedir" }), ["Vos", "te falta pedirle la aprobación al cliente", ""]);
  assert.deepEqual(dice(conCliente, { estado: "aprobado", cuando: "2026-12-19T16:30:00Z" }), ["Luis Andrade", "y el cliente, el 19 dic", ""]);
  // Si falta una fecha, la frase termina antes: no queda «…el».
  assert.deepEqual(dice(conCliente, { estado: "aprobado" }), ["Luis Andrade", "y el cliente", ""]);
  assert.deepEqual(dice(material({ estado: "rechazado" })), ["Luis Andrade", "lo rechazó", ""]);
  assert.deepEqual(dice(material({ estado: "anulado" })), ["—", "anulado", ""]);
});

test("el renglón chico de la lista: de qué rubro es, qué se presentó y en qué va", () => {
  const unRubro = [{ rubro_numero: "8.01", rubro_nombre: "Porcelanato de piso" }];
  const dosRubros = [...unRubro, { rubro_numero: "8.03", rubro_nombre: "Porcelanato de pared" }];
  assert.deepEqual(detalleDice(material(), { presentacion: { marca: "Graiman", modelo: "Gris mate 60×60" }, rubros: unRubro }), ["8.01 Porcelanato de piso", "Graiman Gris mate 60×60"]);
  assert.deepEqual(detalleDice(material({ presentacion_numero: 2, estado: "para_reenviar" }), { presentacion: { marca: "Graiman", respuesta_texto: "El beige no va\ncon la madera." }, rubros: dosRubros }),
    ["rubros 8.01 y 8.03", "Graiman", "2ª presentación", "«El beige no va con la madera.»"]);
  assert.deepEqual(detalleDice(material(), {}), ["sin rubro"]);
  // Qué aprobaciones tiene, dicho: no hay que adivinar si faltaba la del cliente.
  assert.deepEqual(detalleDice(aprobado(), {}), ["sin rubro", "solo revisión técnica"]);
  assert.deepEqual(detalleDice(aprobado({ con_cliente: true }), { cliente: { estado: "aprobado" } }), ["sin rubro", "revisión técnica y cliente"]);
  assert.deepEqual(detalleDice(aprobado({ con_cliente: true }), { cliente: { estado: "pendiente" } }), ["sin rubro"], "mientras espera al cliente no dice que tiene las dos");
  assert.deepEqual(detalleDice(aprobado({ con_cliente: true }), { cliente: { estado: "observado", nota: "Más claro." } }), ["sin rubro", "el cliente: «Más claro.»"]);
  assert.deepEqual(detalleDice(material({ estado: "anulado", anulado_motivo: "Era de otro proyecto.", presentacion_numero: 2 }), {}), ["sin rubro", "Era de otro proyecto."]);
  // Una respuesta larga se corta: el renglón es chico.
  const largo = detalleDice(material({ estado: "rechazado" }), { presentacion: { respuesta_texto: "x".repeat(200) } })[1];
  assert.equal(largo.length, 91);
  assert.ok(largo.endsWith("…»"));
});

// ── La cantidad final y la del presupuesto ──

test("un número se dice con coma y con los miles separados, hasta cuatro decimales y sin redondear lo escrito", () => {
  assert.deepEqual([25.6, 1250.5, 0.125, 1000000, 6, "7.50", 1234567.891, 2.375].map(numeroDice), ["25,6", "1.250,5", "0,125", "1.000.000", "6", "7,5", "1.234.567,891", "2,375"]);
  assert.equal(numeroDice(0.12345), "0,1235", "la base guarda cuatro");
  assert.deepEqual([null, "", "x", undefined, NaN].map(numeroDice), ["", "", "", "", ""], "sin número no se escribe nada: ni un cero");
  assert.equal(cantidadDice(27.2, "m²"), "27,2 m²");
  assert.equal(cantidadDice(6, ""), "6");
  assert.equal(cantidadDice(null, "m"), "", "sin cantidad no queda la unidad suelta");
});

test("un solo punto o una sola coma es el decimal; con los dos, o con el mismo repetido, son los miles", () => {
  const lee = textos => textos.map(cantidadDeTexto);
  assert.deepEqual(lee(["25,6", "25.6", "1250", " 7 ", "0,125", "0.125", ",5", ".5"]), [25.6, 25.6, 1250, 7, 0.125, 0.125, 0.5, 0.5]);
  // Una cantidad con tres decimales existe (2,375 m³): un solo signo nunca son miles. Así lee también la
  // calculadora de FOREMAN, y así se escribe en los casilleros del presupuesto.
  assert.deepEqual(lee(["1.250", "1,250", "2,375", "12,345", "10.000"]), [1.25, 1.25, 2.375, 12.345, 10]);
  assert.match(leer("../src/modules/presupuestos/calculadora.js"), /"12,5" y "12\.5" son lo mismo/);
  // Con los dos signos, el último es el decimal; con uno repetido, todos son miles.
  assert.deepEqual(lee(["1.250,5", "1,250.5", "1.234.567,89", "1.000.000,25", "12.345.678", "1,234,567"]), [1250.5, 1250.5, 1234567.89, 1000000.25, 12345678, 1234567]);
  // Los miles van de a tres: si no, no es un número y no se adivina.
  assert.deepEqual(lee(["1.2.3", "1,5,5", "1.2,5", "12.345.67", "1,250.5.3"]), [null, null, null, null, null]);
  // A medio escribir: «12,» es un 12, y «1.250,» es mil doscientos cincuenta.
  assert.deepEqual(lee(["12,", "12.", "1.250,"]), [12, 12, 1250]);
  // Más de cuatro decimales se redondean a cuatro —es lo que guarda la base— y la pantalla lo muestra al lado.
  assert.equal(cantidadDeTexto("0,12345"), 0.1235);
  assert.equal(cantidadDeTexto(7), 7);
});

test("en el casillero va SOLO el número: lo que no es una cantidad no se adivina", () => {
  // El 2 de «m2» no se le pega a la cantidad: antes «12,5 m2» se leía 12,52.
  assert.equal(cantidadDeTexto("12,5 m2"), null);
  assert.equal(cantidadDeTexto("7 u"), null);
  assert.equal(cantidadDeTexto("1 250"), null, "dos números");
  assert.equal(cantidadDeTexto("12 x 3"), null, "una cuenta");
  assert.equal(cantidadDeTexto("-5"), null, "una cantidad negativa no pasa a ser positiva");
  assert.equal(cantidadDeTexto("1e3"), null);
  for (const nada of ["", "  ", "abc", ",", ".", null, undefined]) assert.equal(cantidadDeTexto(nada), null, JSON.stringify(nada));
  // Cero no es una cantidad final, y un número imposible tampoco.
  assert.equal(cantidadDeTexto("0"), null);
  assert.equal(cantidadDeTexto("0,0"), null);
  assert.equal(cantidadDeTexto("99999999999"), null);
  // «No es una cantidad» es haber escrito algo que no se lee. Vacío no: vacío es «sin cantidad final».
  assert.deepEqual([{ cantidad: "abc" }, { cantidad: "0" }, { cantidad: "12,5 m2" }].map(noEsCantidad), [true, true, true]);
  assert.deepEqual([{ cantidad: "" }, { cantidad: "  " }, { cantidad: "12,5" }, {}, null].map(noEsCantidad), [false, false, false, false, false]);
});

test("lo guardado, puesto en el casillero y leído de nuevo, es el mismo número", () => {
  // La ficha muestra la cantidad guardada en su casillero. Si al tocar otra cosa —la nota— el número se
  // leyera distinto, se guardaría cambiado sin que nadie lo escriba: 12,345 m³ pasaba a ser 12.345.
  for (const n of [0.0001, 0.125, 0.5, 1, 1.25, 2.375, 6, 12.345, 27.2, 100.001, 123.456, 999.999, 1000, 1250, 1250.5, 12345.678, 1234567.8912, 9999999999.9999]) {
    const escrito = cantidadDelMaterial({ cantidad_final: n, cantidad_unidad: "m³" }).cantidad;
    assert.equal(cantidadDeTexto(escrito), n, `${n} se muestra «${escrito}»`);
    assert.doesNotMatch(escrito, /\./, "en el casillero va sin los puntos de los miles");
  }
  const m = material({ cantidad_final: 12.345, cantidad_unidad: "m³", cantidad_origen: "mano" });
  const conNota = { ...cantidadDelMaterial(m), nota: "medido en obra" };
  assert.deepEqual(cantidadParaGuardar(conNota), { cantidad: 12.345, unidad: "m³", nota: "medido en obra" }, "tocar la nota no cambia la cantidad");
  // Lo que llega de la base como texto («7.0000») es el mismo 7.
  assert.equal(cambioLaCantidad(material({ cantidad_final: "7.0000", cantidad_unidad: "u" }), { cantidad: "7", unidad: "u", nota: "" }), false);
});

test("la cantidad final se guarda con su unidad, y un error de tipeo no borra la que estaba", () => {
  assert.deepEqual(cantidadDelMaterial(material(), "m2"), { cantidad: "", unidad: "m2", nota: "" }, "sin cantidad, se propone la unidad del presupuesto");
  assert.deepEqual(cantidadDelMaterial(material({ cantidad_final: 1250.5, cantidad_unidad: "m²", cantidad_nota: "con desperdicio" }), "u"), { cantidad: "1250,5", unidad: "m²", nota: "con desperdicio" });
  assert.deepEqual(cantidadParaGuardar({ cantidad: "27,2", unidad: " m² ", nota: " con cortes " }), { cantidad: 27.2, unidad: "m²", nota: "con cortes" });
  assert.deepEqual(cantidadParaGuardar({ cantidad: "", unidad: "m²", nota: "algo" }), { cantidad: null, unidad: null, nota: null }, "sin número no queda ni la unidad ni la nota");
  assert.equal(cantidadParaGuardar({ cantidad: "7", unidad: "x".repeat(40), nota: "n".repeat(900) }).unidad.length, 20);
  assert.equal(cantidadParaGuardar({ cantidad: "7", unidad: "u", nota: "n".repeat(900) }).nota.length, 500);

  const sin = material(), con = material({ cantidad_final: 12.345, cantidad_unidad: "m³", cantidad_origen: "mano" });
  assert.equal(cambioLaCantidad(sin, { cantidad: "7", unidad: "", nota: "" }), false, "con número y sin unidad todavía no se guarda");
  assert.equal(cambioLaCantidad(sin, { cantidad: "7", unidad: "u", nota: "" }), true);
  assert.equal(cambioLaCantidad(sin, { cantidad: "", unidad: "u", nota: "una nota suelta" }), false, "sin número no hay nada que guardar");
  assert.equal(cambioLaCantidad(con, { cantidad: "12,345", unidad: "m³", nota: "" }), false, "igual a lo guardado: no se guarda de nuevo");
  assert.equal(cambioLaCantidad(con, { cantidad: "12,35", unidad: "m³", nota: "" }), true);
  assert.equal(cambioLaCantidad(con, { cantidad: "12,345", unidad: "m³", nota: "medido" }), true, "cambió la nota");
  // Se guarda sola mientras se escribe. Si lo escrito no se lee, NO se guarda ni se quita nada.
  for (const tipeo of ["12,3x", "0", "12,5 m3", "1.2.3"]) assert.equal(cambioLaCantidad(con, { cantidad: tipeo, unidad: "m³", nota: "" }), false, tipeo);
  // Se quita solo dejando el casillero vacío.
  assert.equal(cambioLaCantidad(con, { cantidad: "", unidad: "m³", nota: "" }), true);
});

test("la del presupuesto es una referencia: se lee del rubro y se suma SOLO lo que lleva la misma unidad", () => {
  const delMaterial = [
    { obra_rubro_id: 801, rubro_numero: "8.01", rubro_nombre: "Porcelanato de piso", rubro_unidad: "m2" },
    { obra_rubro_id: 803, rubro_numero: "8.03", rubro_nombre: "Porcelanato de pared", rubro_unidad: "m²" },
    { obra_rubro_id: 805, rubro_numero: "8.05", rubro_nombre: "Barredera", rubro_unidad: "m" },
    { obra_rubro_id: 999, rubro_numero: "9.99", rubro_nombre: "Uno que ya no está", rubro_unidad: "u" },
  ];
  const deLaObra = [
    { id: 801, numero: "8.01", descripcion: "Porcelanato de piso 60x60", unidad: "m2", cantidad: 18.4 },
    { id: 803, numero: "8.03", descripcion: "Porcelanato de pared", unidad: "m²", cantidad: "7.2" },
    { id: 805, numero: "8.05", descripcion: "Barredera", unidad: "m", cantidad: 22 },
  ];
  const r = referenciaDe(delMaterial, deLaObra);
  // Del rubro se lee lo de HOY: el nombre, la unidad y la cantidad del presupuesto.
  assert.deepEqual(r.rubros[0], { id: 801, esta: true, numero: "8.01", nombre: "Porcelanato de piso 60x60", unidad: "m2", cantidad: 18.4 });
  // El que ya no está en el presupuesto conserva su nombre, y no tiene cantidad: no se inventa.
  assert.deepEqual(r.rubros[3], { id: 999, esta: false, numero: "9.99", nombre: "Uno que ya no está", unidad: "u", cantidad: null });
  // m2 y m² son lo mismo y se suman; los metros de barredera van aparte. Nunca se suman m² con m.
  assert.deepEqual(r.sumas, [{ unidad: "m2", cantidad: 25.6, numeros: ["8.01", "8.03"] }, { unidad: "m", cantidad: 22, numeros: ["8.05"] }]);
  assert.deepEqual([mismaUnidad("m2", "m²"), mismaUnidad("M2", "m²"), mismaUnidad("u.", "U"), mismaUnidad("m 2", "m2")], [true, true, true, true]);
  assert.deepEqual([mismaUnidad("m", "m²"), mismaUnidad("ml", "m"), mismaUnidad("", ""), mismaUnidad("m", "")], [false, false, false, false], "no adivina más que eso");
  assert.equal(unidadPelada(" M³ "), "m3");
  // Un rubro sin cantidad en el presupuesto no suma nada.
  assert.deepEqual(referenciaDe([delMaterial[0]], [{ id: 801, numero: "8.01", descripcion: "X", unidad: "m2", cantidad: null }]).sumas, []);
  assert.deepEqual(referenciaDe([], deLaObra), { rubros: [], sumas: [] });
  assert.equal(rubrosDice([]), "");
  assert.equal(rubrosDice(["8.01"]), "rubro 8.01");
  assert.equal(rubrosDice(["8.03", "8.05"]), "rubros 8.03 y 8.05");
  assert.equal(rubrosDice(["8.01", "8.03", "8.05"]), "rubros 8.01, 8.03 y 8.05");
  // Del presupuesto se lee la cantidad y la unidad, y NINGÚN precio.
  const pedidoDeRubros = /from\("obra_rubros"\)\.select\("([^"]+)"\)/.exec(leer("../src/modules/materiales/datos.js"));
  assert.equal(pedidoDeRubros[1], "id,numero,descripcion,capitulo,capitulo_orden,orden,unidad,cantidad,oculto,anulado_por_oc");
});

test("la final contra la del presupuesto se compara solo con una sola unidad, y la misma: si no, no se dice nada", () => {
  const una = { sumas: [{ unidad: "m2", cantidad: 25.6, numeros: ["8.01", "8.03"] }] };
  const dos = { sumas: [...una.sumas, { unidad: "m", cantidad: 22, numeros: ["8.05"] }] };
  assert.equal(diferenciaDice(material({ cantidad_final: 27.2, cantidad_unidad: "m²" }), una), "la final es 1,6 m² más");
  assert.equal(diferenciaDice(material({ cantidad_final: 20, cantidad_unidad: "m2" }), una), "la final es 5,6 m2 menos");
  assert.equal(diferenciaDice(material({ cantidad_final: 25.6, cantidad_unidad: "m2" }), una), "igual a la del presupuesto");
  // Cajas contra metros cuadrados, o un presupuesto con dos unidades: no hay cuenta que hacer, y no se hace.
  assert.equal(diferenciaDice(material({ cantidad_final: 20, cantidad_unidad: "cajas" }), una), "");
  assert.equal(diferenciaDice(material({ cantidad_final: 20, cantidad_unidad: "m2" }), dos), "");
  assert.equal(diferenciaDice(material({ cantidad_final: 20, cantidad_unidad: "m2" }), { sumas: [] }), "");
  assert.equal(diferenciaDice(material(), una), "", "sin cantidad final no hay diferencia");
  // La resta no arrastra decimales de más.
  assert.equal(diferenciaDice(material({ cantidad_final: 0.3, cantidad_unidad: "m" }), { sumas: [{ unidad: "m", cantidad: 0.1, numeros: ["1"] }] }), "la final es 0,2 m más");
});

test("de dónde salió la cantidad final: hoy a mano, con quién la escribió; el plano y Revit vienen después", () => {
  assert.deepEqual(ORIGENES, { mano: "a mano", plano: "del plano", revit: "de Revit" });
  assert.equal(origenDice(material({ cantidad_final: 5, cantidad_origen: "mano", cantidad_nombre: "Hernán Cueva" })), "a mano · la escribió Hernán Cueva");
  assert.equal(origenDice(material({ cantidad_final: 5, cantidad_origen: "mano" })), "a mano");
  assert.equal(origenDice(material({ cantidad_final: 5, cantidad_origen: "plano" })), "del plano");
  assert.equal(origenDice(material()), "", "sin cantidad no hay origen");
  // La base anota «mano» en lo que escribe una persona, y admite los otros dos para las entregas que siguen.
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  assert.match(sql, /cantidad_origen in \('mano', 'plano', 'revit'\)/);
  assert.match(sql, /cantidad_origen = case when cuanto is null then null else 'mano' end,/);
});

// ── Lo presentado, la respuesta y la historia ──

test("lo presentado se muestra sin lo vacío, y la respuesta dice quién la dio, por dónde y quién la anotó", () => {
  assert.deepEqual(loPresentado({ marca: "Graiman", modelo: " ", proveedor_nombre: "Graiman SA", muestra: true, muestra_donde: "en la bodega" }),
    [["Marca", "Graiman"], ["Proveedor", "Graiman SA"], ["Muestra", "Hay una muestra física: en la bodega"]]);
  assert.deepEqual(loPresentado({ muestra: true }), [["Muestra", "Hay una muestra física"]]);
  assert.deepEqual(loPresentado({}), []);
  assert.equal(firmaDeLaRespuesta({ respuesta_de_nombre: "Luis Andrade", respuesta_por_donde: "foreman" }), "Luis Andrade", "escrita acá: solo el nombre");
  assert.equal(firmaDeLaRespuesta({ respuesta_de_nombre: "Arq. Paz", respuesta_de_empresa: "Estudio Paz", respuesta_por_donde: "whatsapp", respuesta_anotada_nombre: "Hernán Cueva" }),
    "Arq. Paz · Estudio Paz, por WhatsApp. La anotó Hernán Cueva.");
  assert.equal(firmaDeLaRespuesta({ respuesta_de_nombre: "Arq. Paz", respuesta_por_donde: "obra" }), "Arq. Paz, en obra.");
  assert.equal(firmaDeLaRespuesta({}), "—");
  // Los archivos de cada presentación, separados de los de su respuesta; los de otra presentación no se mezclan.
  const todos = [{ id: 1, presentacion_id: 31 }, { id: 2, presentacion_id: 31, de_la_respuesta: true }, { id: 3, presentacion_id: 30 }];
  assert.deepEqual(archivosDe({ id: 31 }, todos), { presentados: [todos[0]], deLaRespuesta: [todos[1]] });
  assert.deepEqual(archivosDe(null, todos), { presentados: [], deLaRespuesta: [] });
});

test("la historia dice cada paso con palabras", () => {
  const dice = m => movimientoDice(m, HOY);
  assert.equal(dice({ que: "creado" }), "anotó el material");
  assert.equal(dice({ que: "nombre", de: "Porcelanato", a: "Porcelanato 60×60" }), "cambió el nombre: «Porcelanato» → «Porcelanato 60×60»");
  assert.equal(dice({ que: "rubros", de: "", a: "8.01" }), "le puso el rubro 8.01");
  assert.equal(dice({ que: "rubros", de: "", a: "8.01, 8.03" }), "le puso los rubros 8.01, 8.03");
  assert.equal(dice({ que: "rubros", de: "8.01", a: "" }), "le quitó el rubro (8.01)");
  assert.equal(dice({ que: "rubros", de: "8.01", a: "8.01, 8.05" }), "cambió los rubros: de 8.01 a 8.01, 8.05");
  assert.equal(dice({ que: "presentado", a: "Luis Andrade", detalle: "1|2026-12-23" }), "lo presentó: lo revisa Luis Andrade, para el 23 dic");
  assert.equal(dice({ que: "presentado", a: "Arq. Paz", detalle: "2|2027-01-04" }), "lo presentó de nuevo (2ª presentación): lo revisa Arq. Paz, para el 4 ene 2027");
  assert.equal(dice({ que: "respuesta", a: "aprobado", detalle: "Luis Andrade|foreman" }), "respondió: Aprobado");
  assert.equal(dice({ que: "respuesta", a: "reenviar", detalle: "Arq. Paz|whatsapp" }), "anotó la respuesta de Arq. Paz, por WhatsApp: Reenviar");
  assert.equal(dice({ que: "respuesta", a: "rechazado", detalle: "|obra" }), "anotó la respuesta de quien lo revisa, en obra: Rechazado");
  assert.equal(dice({ que: "revisor", de: "Arq. Paz", a: "Luis Andrade" }), "cambió quién lo revisa: de Arq. Paz a Luis Andrade");
  assert.equal(dice({ que: "fecha", de: "2026-12-23", a: "2026-12-30" }), "cambió la fecha: del 23 dic al 30 dic");
  assert.equal(dice({ que: "con_cliente", a: "si" }), "marcó que también lo aprueba el cliente");
  assert.equal(dice({ que: "con_cliente", a: "no" }), "marcó que no hace falta la aprobación del cliente");
  assert.equal(dice({ que: "pedido_al_cliente", a: "1", detalle: "2026-12-24" }), "le pidió la aprobación al cliente, hasta el 24 dic");
  assert.equal(dice({ que: "pedido_al_cliente", a: "1" }), "le pidió la aprobación al cliente");
  // La cantidad: el antes y el después llegan como datos, y se dicen con su unidad.
  const j = o => JSON.stringify(o);
  assert.equal(dice({ que: "cantidad", de: j({ cantidad: null }), a: j({ cantidad: 27.2, unidad: "m²", origen: "mano" }) }), "anotó la cantidad final: 27,2 m²");
  assert.equal(dice({ que: "cantidad", de: j({ cantidad: 27.2, unidad: "m²" }), a: j({ cantidad: 28, unidad: "m²" }) }), "cambió la cantidad final: de 27,2 m² a 28 m²");
  assert.equal(dice({ que: "cantidad", de: j({ cantidad: 27.2, unidad: "m²" }), a: j({ cantidad: null }) }), "quitó la cantidad final (era 27,2 m²)");
  assert.equal(dice({ que: "cantidad", de: "roto", a: "roto" }), "quitó la cantidad final", "un dato que no se lee no rompe la historia");
  assert.equal(dice({ que: "anulado", detalle: "Se cambió por deck." }), "anuló el material: Se cambió por deck.");
  assert.equal(dice({ que: "aviso", a: "Luis Andrade" }), "le avisó por correo a Luis Andrade");
  assert.equal(dice({ que: "algo_nuevo" }), "algo_nuevo", "un paso que no se conoce se muestra, no se esconde");
  // Todo lo que la base puede anotar tiene su frase.
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  const pasos = /que in \(([^)]+)\)\);/.exec(sql.slice(sql.indexOf("add constraint material_movimientos_que check")))[1].replace(/['\s]/g, "").split(",");
  assert.equal(pasos.length, 12);
  for (const que of pasos) assert.notEqual(dice({ que, a: "x", de: "x", detalle: "1|2026-12-23" }), que, `falta decir «${que}»`);
});

// ── Anotar y presentar ──

test("lo escrito al anotar un material queda en el aparato, limpio; los rubros elegidos también cuentan", () => {
  assert.equal(claveDelBorrador(1), "foreman-material-nuevo-1");
  assert.equal(claveDeLaPresentacion(7, 1), "foreman-material-7-presentar-1");
  assert.equal(claveDeLoEscrito(7, 1), "foreman-material-7-1");
  assert.equal(new Set([claveDelBorrador(1), claveDelBorrador(2), claveDeLaPresentacion(7, 1), claveDeLoEscrito(7, 1), claveDeLoEscrito(8, 1)]).size, 5, "cada persona y cada material, lo suyo");
  assert.deepEqual(borradorLimpio(null), BORRADOR_VACIO);
  assert.deepEqual(borradorLimpio("basura"), BORRADOR_VACIO);
  const b = borradorLimpio({ leadId: 40, nombre: "x".repeat(300), rubros: ["801", 803, "abc", "801", null], conCliente: 1, proveedorId: "12; drop", para: "u:5", fecha: "2026-12-23", fechaTocada: true, avisar: "si", otraCosa: 1 });
  assert.equal(b.leadId, "40");
  assert.equal(b.nombre.length, 200);
  assert.deepEqual(b.rubros, ["801", "803"], "solo números, sin repetir");
  assert.deepEqual([b.conCliente, b.proveedorId, b.para, b.fecha, b.fechaTocada, b.avisar, b.otraCosa], [true, "", "u:5", "2026-12-23", true, true, undefined]);
  assert.deepEqual(Object.keys(b), Object.keys(BORRADOR_VACIO), "con la forma de hoy, y nada más");
  // A quién se le presenta: alguien del equipo, un Externo con enlace u otra persona. Cualquier otra cosa se descarta.
  assert.deepEqual(["u:5", "x:44", "otra", "z:5", "u:", "5"].map(para => borradorLimpio({ para }).para), ["u:5", "x:44", "otra", "", "", ""]);
  assert.deepEqual([borradorLimpio({ fecha: "23/12/2026", fechaTocada: true }).fecha, borradorLimpio({ fecha: "23/12/2026", fechaTocada: true }).fechaTocada], ["", false]);
  // El proyecto solo no es un borrador: se pone solo. Lo escrito y los rubros elegidos, sí.
  assert.equal(hayBorrador(BORRADOR_VACIO), false);
  assert.equal(hayBorrador({ ...BORRADOR_VACIO, leadId: "40" }), false);
  assert.equal(hayBorrador({ ...BORRADOR_VACIO, nombre: "  " }), false);
  assert.equal(hayBorrador({ ...BORRADOR_VACIO, nombre: "Porcelanato" }), true);
  assert.equal(hayBorrador({ ...BORRADOR_VACIO, rubros: ["801"] }), true);
  assert.equal(hayBorrador({ ...BORRADOR_VACIO, nota: "ver muestra" }), true);
  assert.equal(hayBorrador(null), false);
  // ¿Se empezó a escribir la presentación?
  assert.equal(hayPresentacion({ ...BORRADOR_VACIO, nombre: "Porcelanato" }), false);
  assert.equal(hayPresentacion({ ...BORRADOR_VACIO, para: "u:5" }), true);
  assert.equal(hayPresentacion({ ...BORRADOR_VACIO, muestra: true }), true);
});

test("para anotar alcanza con el proyecto y el nombre; para presentar hacen falta quién lo revisa y para cuándo", () => {
  const opciones = { usuarios: [{ id: 5, name: "Luis Andrade", email: "luis@x.com" }], accesos: [{ id: 44, nombre: "Arq. Paz", empresa: "Estudio Paz" }] };
  assert.equal(porQueNoSeAnota({}), "Falta elegir el proyecto.");
  assert.equal(porQueNoSeAnota({ leadId: "40", nombre: " " }), "Falta el nombre del material.");
  assert.equal(porQueNoSeAnota({ leadId: "40", nombre: "Porcelanato" }), "", "sin rubro, sin marca y sin archivos también se anota");
  assert.equal(porQueNoSePresenta({}, opciones), "Falta quién lo revisa.");
  assert.equal(porQueNoSePresenta({ para: "u:99" }, opciones), "Esa persona ya no está en la lista: elegí de nuevo quién lo revisa.");
  assert.equal(porQueNoSePresenta({ para: "otra" }, opciones), "Falta el nombre de quien lo revisa.");
  assert.equal(porQueNoSePresenta({ para: "u:5" }, opciones), "Falta para cuándo se necesita la respuesta.");
  assert.equal(porQueNoSePresenta({ para: "u:5", fecha: "2026-12-23" }, opciones), "");
  assert.equal(porQueNoSePresenta({ para: "x:44", fecha: "2026-12-23" }, opciones), "");
  assert.equal(porQueNoSePresenta({ para: "otra", paraNombre: "Ing. Mora", fecha: "2026-12-23" }, opciones), "");
  // Lo que conviene saber antes de presentar. No frena nada.
  assert.deepEqual(avisosAlPresentar({ fecha: "2026-12-23" }, { archivos: 0, hoy: HOY }), ["Va sin ficha, sin fotos y sin marca: quien lo revisa solo va a ver el nombre."]);
  assert.deepEqual(avisosAlPresentar({ fecha: "2026-12-18", marca: "Graiman" }, { archivos: 0, hoy: HOY }), ["Esa fecha ya pasó: va a nacer vencido."]);
  assert.deepEqual(avisosAlPresentar({ fecha: "2026-12-23" }, { archivos: 2, hoy: HOY }), []);
  assert.deepEqual(avisosAlPresentar({ fecha: HOY, muestra: true }, { hoy: HOY }), [], "para hoy no está vencido");
});

test("el aviso por correo se ofrece solo si quien lo revisa es del equipo, tiene correo y no es uno mismo", () => {
  const opciones = { usuarios: [{ id: 5, name: "Luis Andrade", email: " luis@x.com " }, { id: 1, name: "Hernán Cueva", email: "h@x.com" }, { id: 8, name: "Sin Correo", email: "" }],
    accesos: [{ id: 44, nombre: "Arq. Paz", empresa: "Estudio Paz", email: "paz@x.com" }] };
  const para = (b, yo = 1) => correoDelAviso(aQuienDe(b, opciones), yo);
  assert.equal(para({ para: "u:5" }), "luis@x.com");
  assert.equal(para({ para: "u:1" }), "", "a uno mismo no: quien presenta un material que revisa él ya lo sabe");
  assert.equal(para({ para: "u:8" }), "", "sin correo en su ficha");
  assert.equal(para({ para: "x:44" }), "", "a un Externo se le presenta por donde siempre: de acá no sale ningún correo para él");
  assert.equal(para({ para: "otra", paraNombre: "Ing. Mora" }), "");
  assert.equal(correoDelAviso(null, 1), "");
  // Las dos pantallas que presentan preguntan lo mismo, y el casillero sale solo cuando hay a quién avisarle.
  for (const archivo of ["MaterialNuevo.jsx", "FichaDeMaterial.jsx"]) assert.match(leer(`../src/modules/materiales/${archivo}`), /const correo = correoDelAviso\(aQuien, quien\.id\);/, archivo);
  assert.match(leer("../src/modules/materiales/FichaDeMaterial.jsx"), /if \(b\.avisar && correo\) \{\s+const a = await avisarElMaterial\(m\.id\);/);
  // Si el correo no salió, se dice por qué; y en PRUEBAS, donde no sale ninguno, también se dice.
  for (const archivo of ["MaterialNuevo.jsx", "FichaDeMaterial.jsx"]) {
    assert.match(leer(`../src/modules/materiales/${archivo}`), /if \(!a\.ok\) nota \+= ` El correo de aviso no salió\$\{a\.motivo \? `: \$\{a\.motivo\}` : "\."\}`; else if \(a\.motivo\) nota \+= ` \$\{a\.motivo\}`;/, archivo);
  }
  assert.match(leer("../api/_aviso-material.js"), /if \(r\?\.vistaPrevia\) return res\.status\(200\)\.json\(\{ ok: true, motivo: "En pruebas no sale ningún correo\." \}\);/);
  assert.match(leer("../src/modules/materiales/datos.js"), /return \{ ok: r\.ok && d\.ok !== false, motivo: d\.error \|\| d\.motivo \|\| "" \};/);
});

test("lo que va a la base al presentar: una sola persona que revisa, y el proveedor de la lista o su nombre", () => {
  const opciones = { usuarios: [{ id: 5, name: "Luis Andrade" }], accesos: [{ id: 44, nombre: "Arq. Paz", empresa: "Estudio Paz" }] };
  assert.deepEqual(paraPresentar({ fecha: "2026-12-23", marca: " Graiman ", modelo: "", proveedorId: "12", proveedorNombre: "se ignora", muestra: true, muestraDonde: " en la bodega ", nota: " " }, aQuienDe({ para: "u:5" }, opciones)),
    { fecha: "2026-12-23", revisorId: 5, accesoId: null, revisorNombre: null, revisorEmpresa: null, marca: "Graiman", modelo: null, proveedorId: 12, proveedorNombre: null, muestra: true, muestraDonde: "en la bodega", nota: null });
  const externo = paraPresentar({ fecha: "2026-12-23", proveedorNombre: " Ferretería X ", muestra: false, muestraDonde: "no va" }, aQuienDe({ para: "x:44" }, opciones));
  assert.deepEqual([externo.revisorId, externo.accesoId, externo.revisorNombre, externo.proveedorId, externo.proveedorNombre, externo.muestraDonde], [null, 44, null, null, "Ferretería X", null]);
  const otra = paraPresentar({ fecha: "2026-12-23" }, aQuienDe({ para: "otra", paraNombre: "Ing. Mora", paraEmpresa: "Mora SA" }, opciones));
  assert.deepEqual([otra.revisorId, otra.accesoId, otra.revisorNombre, otra.revisorEmpresa], [null, null, "Ing. Mora", "Mora SA"]);
  // Nunca van dos a la vez: la base tampoco lo admite.
  for (const p of [externo, otra]) assert.ok(!(p.revisorId && p.accesoId));
  assert.match(leer("../supabase/migrations/519_aprobacion_de_materiales.sql"), /add constraint materiales_quien_revisa check \(revisor_id is null or acceso_id is null\);/);
});

test("al presentar de nuevo se parte de lo presentado antes y de quien lo revisaba, con la nota vacía y la fecha de hoy", () => {
  const b = borradorDesde(material({ con_cliente: true }), { marca: "Graiman", modelo: "Beige", proveedor_id: 12, proveedor_nombre: "Graiman SA", muestra: true, muestra_donde: "bodega", nota: "la nota de antes" }, HOY);
  assert.deepEqual(b, { ...BORRADOR_VACIO, leadId: "40", nombre: "Porcelanato 60×60 gris mate", conCliente: true, marca: "Graiman", modelo: "Beige", proveedorId: "12", proveedorNombre: "",
    muestra: true, muestraDonde: "bodega", nota: "", para: "u:5", fecha: "2026-12-28", fechaTocada: false, avisar: false });
  assert.equal(borradorDesde(material({ revisor_id: null, acceso_id: 44, revisor_nombre: "Arq. Paz" }), {}, HOY).para, "x:44");
  const porNombre = borradorDesde(material({ revisor_id: null, acceso_id: null, revisor_nombre: "Ing. Mora", revisor_empresa: "Mora SA" }), { proveedor_nombre: "Ferretería X" }, HOY);
  assert.deepEqual([porNombre.para, porNombre.paraNombre, porNombre.paraEmpresa, porNombre.proveedorId, porNombre.proveedorNombre], ["otra", "Ing. Mora", "Mora SA", "", "Ferretería X"]);
  assert.equal(borradorDesde(material(), {}, HOY).avisar, false, "el aviso por correo se tilda cada vez: no queda puesto");
});

// ── Responder ──

test("la respuesta: «Aprobado» no pide texto, las otras tres sí; y quien anota la de otro dice por dónde llegó", () => {
  assert.deepEqual(loEscritoLimpio(null), LO_ESCRITO_VACIO);
  assert.deepEqual(loEscritoLimpio({ respuesta: "quizás", porDonde: "paloma", texto: 5 }), { ...LO_ESCRITO_VACIO, texto: "5" });
  assert.deepEqual(loEscritoLimpio({ respuesta: "reenviar", texto: "Falta la ficha", porDonde: "whatsapp", deNombre: "Arq. Paz" }), { respuesta: "reenviar", texto: "Falta la ficha", porDonde: "whatsapp", deNombre: "Arq. Paz", deEmpresa: "" });
  // Quien lo revisa (5) escribe la suya; cualquier otro anota la que llegó por otro lado.
  assert.equal(seAnotaDeOtro(material(), 5), false);
  assert.equal(seAnotaDeOtro(material(), 1), true);
  assert.equal(seAnotaDeOtro(material({ revisor_id: null, acceso_id: 44 }), 1), true, "la de un Externo siempre la anota alguien del equipo");
  const falta = (e, usuarioId = 5) => porQueNoSeResponde(e, { material: material(), usuarioId });
  assert.equal(falta({}), "Falta elegir la respuesta.");
  assert.equal(falta({ respuesta: "aprobado" }), "");
  assert.equal(falta({ respuesta: "aprobado_con_observaciones" }), "Falta escribir: las observaciones.");
  assert.equal(falta({ respuesta: "reenviar", texto: "  " }), "Falta escribir: qué hay que corregir o completar.");
  assert.equal(falta({ respuesta: "rechazado" }), "Falta escribir: por qué se rechaza.");
  assert.equal(falta({ respuesta: "rechazado", texto: "No cumple la norma." }), "");
  assert.equal(falta({ respuesta: "aprobado" }, 1), "Falta por dónde llegó la respuesta.");
  assert.equal(falta({ respuesta: "aprobado", porDonde: "obra" }, 1), "");
  // Lo que va a la base. Escrita acá, es «foreman» y no lleva el nombre de otro, aunque haya quedado escrito.
  assert.deepEqual(paraResponder({ respuesta: "aprobado", texto: " ", porDonde: "whatsapp", deNombre: "otro" }, { material: material(), usuarioId: 5 }),
    { respuesta: "aprobado", texto: null, porDonde: "foreman", deNombre: null, deEmpresa: null });
  assert.deepEqual(paraResponder({ respuesta: "reenviar", texto: " Falta la ficha ", porDonde: "whatsapp", deNombre: " Arq. Paz ", deEmpresa: "" }, { material: material(), usuarioId: 1 }),
    { respuesta: "reenviar", texto: "Falta la ficha", porDonde: "whatsapp", deNombre: "Arq. Paz", deEmpresa: null });
  // La base no deja que otro escriba «acá» por quien lo revisa: firma con la persona de la sesión.
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  const responder = sql.slice(sql.indexOf("create or replace function public.material_responder("), sql.indexOf("create or replace function public.material_cambiar_revisor("));
  assert.match(responder, /if m\.estado <> 'en_revision' then raise exception/, "se responde solo lo que está en revisión");
  assert.match(responder, /if por = 'foreman' then[\s\S]{0,160}if public\.material_desde_la_app\(\) and m\.revisor_id is distinct from firma\.id then\s+raise exception 'Acá responde quien lo revisa\. Si la respuesta llegó por otro lado, anotá por dónde llegó\.';/);
  // Una presentación tiene UNA respuesta: la segunda no entra, ni con dos personas respondiendo a la vez.
  assert.match(responder, /where id = m\.presentacion_id and respuesta is null\s+returning \* into p;\s+if not found then raise exception 'Esa presentación ya tiene respuesta\.'; end if;/);
  assert.match(responder, /set estado = case p_respuesta when 'reenviar' then 'para_reenviar' else p_respuesta end, respondido_at = p\.respuesta_at/);
});

// ── Quién puede qué ──

test("quién puede qué: responde quien lo revisa; lo demás, quien lo anotó o lo presentó, o quien edita el proyecto", () => {
  const base = ["ver"];
  const manda = ["anular", "cambiarFecha", "cambiarRevisor", "cantidad", "conCliente", "presentarDeNuevo", "responder", "rubros"];
  // En revisión.
  assert.deepEqual(puede(quePuedeHacer(material(), { usuarioId: 1, nivel: "editar" })), [...base, ...manda, "adjuntarALaPresentacion", "esPropio"].sort());
  assert.deepEqual(puede(quePuedeHacer(material(), { usuarioId: 1, nivel: null })), [...base, ...manda, "adjuntarALaPresentacion", "esPropio"].sort(), "quien lo presentó entra a lo suyo aunque no entre al proyecto");
  assert.deepEqual(puede(quePuedeHacer(material(), { usuarioId: 9, nivel: "editar" })), [...base, ...manda, "adjuntarALaPresentacion"].sort(), "quien edita el proyecto");
  // Quien lo revisa: responde. No cambia la fecha ni a sí mismo, ni lo anula.
  assert.deepEqual(puede(quePuedeHacer(material(), { usuarioId: 5, nivel: "ver" })), ["cantidad", "responder", "soyRevisor", "ver"]);
  assert.deepEqual(puede(quePuedeHacer(material(), { usuarioId: 5, nivel: null })), ["responder", "soyRevisor", "ver"], "entra a SU material aunque no entre al proyecto");
  // Quien solo ve el proyecto: anota la respuesta que llegó por otro lado y la cantidad final. Nada más.
  assert.deepEqual(puede(quePuedeHacer(material(), { usuarioId: 9, nivel: "ver" })), ["cantidad", "responder", "ver"]);
  // Quien no entra al proyecto y no tiene nada que ver con el material: nada. Ni verlo.
  assert.deepEqual(puede(quePuedeHacer(material(), { usuarioId: 9, nivel: null })), []);
  assert.deepEqual(puede(quePuedeHacer(null, { usuarioId: 1, nivel: "editar" })), []);

  // Por presentar: se presenta, se le corrige el nombre y todavía no hay nada que responder.
  const nuevo = material({ estado: "por_presentar", presentacion_id: null, presentacion_numero: 0, presento_id: null });
  assert.deepEqual(puede(quePuedeHacer(nuevo, { usuarioId: 1, nivel: "editar" })), ["anular", "cantidad", "conCliente", "esPropio", "presentar", "renombrar", "rubros", "ver"]);
  assert.deepEqual(puede(quePuedeHacer(nuevo, { usuarioId: 9, nivel: "ver" })), ["cantidad", "presentar", "ver"]);
  // Con respuesta: se presenta de nuevo desde cualquiera —también desde aprobado y desde rechazado—. El nombre ya no cambia.
  for (const estado of ["para_reenviar", "rechazado", "aprobado", "aprobado_con_observaciones"]) {
    assert.deepEqual(puede(quePuedeHacer(material({ estado, respondido_at: "2026-12-17T15:00:00Z" }), { usuarioId: 1, nivel: "editar" })), ["anular", "cantidad", "conCliente", "esPropio", "presentarDeNuevo", "rubros", "ver"], estado);
  }
  // Anulado: se ve, y nada más. Tampoco la cantidad.
  assert.deepEqual(puede(quePuedeHacer(material({ estado: "anulado" }), { usuarioId: 1, nivel: "editar" })), ["esPropio", "ver"]);
});

test("al cliente se le pide solo con la aprobación técnica, si está marcado, y mientras no tenga un pedido esperando", () => {
  const hacer = (m, cliente) => quePuedeHacer(m, { usuarioId: 1, nivel: "editar", cliente });
  const conCliente = aprobado({ con_cliente: true });
  assert.equal(hacer(conCliente, { estado: "falta_pedir" }).pedirAlCliente, true);
  assert.equal(hacer(aprobado({ con_cliente: true, aprobacion_task_id: 900 }), { estado: "observado" }).pedirAlCliente, true, "lo observó: se le puede volver a pedir");
  assert.equal(hacer(aprobado({ con_cliente: true, aprobacion_task_id: 900 }), { estado: "pendiente" }).pedirAlCliente, false, "ya lo tiene");
  assert.equal(hacer(aprobado({ con_cliente: true, aprobacion_task_id: 900 }), { estado: "aprobado" }).pedirAlCliente, false, "ya lo aprobó");
  assert.equal(hacer(aprobado(), null).pedirAlCliente, false, "no está marcado");
  assert.equal(hacer(material({ con_cliente: true }), { estado: "todavia_no" }).pedirAlCliente, false, "todavía en revisión");
  assert.equal(quePuedeHacer(conCliente, { usuarioId: 9, nivel: "ver", cliente: { estado: "falta_pedir" } }).pedirAlCliente, false, "quien solo ve no le pide nada al cliente");
  // Si lo aprueba el cliente o no, se cambia hasta que se le pide; después ya no.
  assert.equal(hacer(conCliente, { estado: "falta_pedir" }).conCliente, true);
  assert.equal(hacer(aprobado({ con_cliente: true, aprobacion_task_id: 900 }), { estado: "pendiente" }).conCliente, false);
  // La base lo cuida igual.
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  assert.match(sql, /raise exception 'Al cliente se le pide después de la aprobación de quien lo revisa\.';/);
  assert.match(sql, /if not m\.con_cliente then raise exception 'Este material no está marcado para que lo apruebe el cliente\.'; end if;/);
});

test("los archivos se suman a la presentación mientras nadie respondió, y a la respuesta solo quien la anotó", () => {
  const hacer = (m, opciones) => quePuedeHacer(m, { nivel: "ver", ...opciones });
  assert.equal(hacer(material(), { usuarioId: 1 }).adjuntarALaPresentacion, true, "quien lo presentó");
  assert.equal(hacer(material(), { usuarioId: 9, nivel: "editar" }).adjuntarALaPresentacion, true, "quien edita el proyecto");
  assert.equal(hacer(material(), { usuarioId: 9 }).adjuntarALaPresentacion, false);
  assert.equal(hacer(aprobado(), { usuarioId: 1 }).adjuntarALaPresentacion, false, "con la respuesta dada, lo presentado no cambia");
  const respondida = { id: 31, respuesta: "aprobado", respuesta_anotada_por: 9 };
  assert.equal(hacer(aprobado(), { usuarioId: 9, presentacion: respondida }).adjuntarALaRespuesta, true);
  assert.equal(hacer(aprobado(), { usuarioId: 1, presentacion: respondida }).adjuntarALaRespuesta, false, "otra persona no");
  assert.equal(hacer(aprobado(), { usuarioId: 9, presentacion: { ...respondida, id: 30 } }).adjuntarALaRespuesta, false, "a la respuesta de una presentación anterior, tampoco");
  assert.equal(hacer(material(), { usuarioId: 9, presentacion: { id: 31, respuesta: null, respuesta_anotada_por: 9 } }).adjuntarALaRespuesta, false);
  // Dónde van: en la carpeta de su material, con la hora adelante para que dos con el mismo nombre no se pisen.
  assert.equal(CARPETA, "Materiales");
  assert.equal(carpetaDe(material()), "materiales/40/7/");
  assert.equal(rutaDelArchivo(material(), "Ficha técnica ñandú (v2).PDF", 1797800000000), "materiales/40/7/1797800000000-Ficha_tecnica_nandu_v2_.PDF");
  assert.equal(rutaDelArchivo(material(), "a.pdf", 1797800000000, 2), "materiales/40/7/1797800000000-2-a.pdf");
  assert.equal(rutaDelArchivo(material(), "", 1), "materiales/40/7/1-archivo");
  assert.ok(rutaDelArchivo(material(), `${"x".repeat(300)}.pdf`, 1).length < 110, "un nombre larguísimo se corta, y conserva la extensión");
  assert.ok(rutaDelArchivo(material(), `${"x".repeat(300)}.pdf`, 1).endsWith(".pdf"));
  // Y cómo se ven entre los archivos del proyecto: de qué material y de qué presentación son.
  assert.equal(descripcionDelArchivo(material(), 1), "RBG-MAT-003 · 1ª presentación");
  assert.equal(descripcionDelArchivo(material(), 2, true), "RBG-MAT-003 · 2ª presentación · respuesta");
});

// ── La constancia y la lista, en PDF ──

// Un material con su historia entera: la 1ª presentación se devolvió, la 2ª se aprobó y el cliente la aprobó.
const conHistoria = () => {
  const m = aprobado({ con_cliente: true, presentacion_id: 32, presentacion_numero: 2, respondido_at: "2026-12-17T16:00:00Z", aprobacion_task_id: 900,
    revisor_id: null, revisor_nombre: "Arq. Paula Ríos", revisor_empresa: "Estudio Ríos", fecha_limite: "2026-12-18",
    cantidad_final: 27.2, cantidad_unidad: "m²", cantidad_origen: "mano", cantidad_nota: "Con el desperdicio de los cortes.", cantidad_nombre: "Hernán Cueva" });
  const rubros = [{ obra_rubro_id: 801, rubro_numero: "8.01", rubro_nombre: "Porcelanato de piso", rubro_unidad: "m2" }, { obra_rubro_id: 803, rubro_numero: "8.03", rubro_nombre: "Porcelanato de pared", rubro_unidad: "m²" }];
  const deLaObra = [{ id: 801, numero: "8.01", descripcion: "Porcelanato de piso 60x60", unidad: "m2", cantidad: 18.4 }, { id: 803, numero: "8.03", descripcion: "Porcelanato de pared", unidad: "m²", cantidad: 7.2 }];
  const presentaciones = [
    { id: 32, material_id: 7, numero: 2, marca: "Graiman", modelo: "Gris mate 60×60", proveedor_nombre: "Graiman SA", muestra: true, muestra_donde: "en la bodega", nota: "Misma línea, otro color.",
      revisor_nombre: "Arq. Paula Ríos", revisor_empresa: "Estudio Ríos", fecha_limite: "2026-12-18", presentado_nombre: "Hernán Cueva", created_at: "2026-12-16T15:00:00Z",
      respuesta: "aprobado", respuesta_texto: null, respuesta_de_nombre: "Arq. Paula Ríos", respuesta_de_empresa: "Estudio Ríos", respuesta_por_donde: "obra", respuesta_anotada_por: 1, respuesta_anotada_nombre: "Hernán Cueva",
      respuesta_at: "2026-12-17T16:00:00Z", reemplazada_at: null, aprobacion_task_id: 900 },
    { id: 31, material_id: 7, numero: 1, marca: "Graiman", modelo: "Beige 60×60", proveedor_nombre: null, muestra: false, nota: null,
      revisor_nombre: "Arq. Paula Ríos", revisor_empresa: "Estudio Ríos", fecha_limite: "2026-12-12", presentado_nombre: "Hernán Cueva", created_at: "2026-12-10T15:00:00Z",
      respuesta: "reenviar", respuesta_texto: "El beige no va con la madera.", respuesta_de_nombre: "Arq. Paula Ríos", respuesta_de_empresa: "Estudio Ríos", respuesta_por_donde: "whatsapp", respuesta_anotada_por: 5, respuesta_anotada_nombre: "Luis Andrade",
      respuesta_at: "2026-12-14T15:00:00Z", reemplazada_at: "2026-12-16T15:00:00Z", aprobacion_task_id: null },
  ];
  const archivos = [{ id: 1, presentacion_id: 31, nombre: "ficha-beige.pdf" }, { id: 2, presentacion_id: 31, de_la_respuesta: true, nombre: "captura-whatsapp.png" }, { id: 3, presentacion_id: 32, nombre: "ficha-gris.pdf" }];
  const aprobaciones = [pedido(1, { respuesta: "aprobado", respuesta_at: "2026-12-19T16:30:00Z", respuesta_nota: "Me gusta el gris.", vence_el: "2026-12-23" })];
  return { material: m, rubros, presentaciones, archivos, referencia: referenciaDe(rubros, deLaObra), cliente: clienteDe(m, aprobaciones), aprobaciones, proyecto: "Residencia Banderas", hoy: HOY };
};

test("la constancia dice cada presentación con su respuesta, lo del cliente, y la cantidad final con la del presupuesto al lado", () => {
  const k = constanciaDeMaterial(conHistoria());
  assert.equal(k.archivo, "RBG-MAT-003 - Porcelanato 60x60 gris mate.pdf", "«60×60» no queda «6060» en el nombre del archivo");
  assert.equal(k.titulo, "Material RBG-MAT-003");
  assert.deepEqual(k.datos, [
    ["Proyecto", "Residencia Banderas"],
    ["Material", "Porcelanato 60×60 gris mate"],
    ["Rubros", "8.01 · Porcelanato de piso 60x60\n8.03 · Porcelanato de pared"],
    ["Estado", "Aprobado"],
    ["Cliente", "Lo aprobó el 19 dic 2026, 11:30: Me gusta el gris."],
    ["Cantidad final", "27,2 m² · a mano · la escribió Hernán Cueva · Con el desperdicio de los cortes."],
    ["Presupuesto", "25,6 m2 (rubros 8.01 y 8.03) · es una referencia: la final es 1,6 m² más"],
    ["Lo anotó", "Hernán Cueva · 15 dic 2026, 10:00"],
  ]);
  // Las presentaciones, en su orden —llegaron al revés—, cada una con su respuesta debajo.
  assert.deepEqual(k.bloques.map(b => [b.titulo, b.tono]), [["1ª presentación", ""], ["Respuesta: Reenviar", "ojo"], ["2ª presentación", ""], ["Respuesta: Aprobado", "bien"]]);
  assert.equal(k.bloques[0].texto, "Marca: Graiman\nModelo: Beige 60×60\nLo revisa: Arq. Paula Ríos · Estudio Ríos, para el 12 dic 2026");
  assert.deepEqual(k.bloques[0].archivos, ["ficha-beige.pdf"]);
  assert.equal(k.bloques[1].firma, "Arq. Paula Ríos · Estudio Ríos, por WhatsApp. La anotó Luis Andrade. 14 dic 2026, 10:00 · 2 días tarde");
  assert.equal(k.bloques[1].texto, "El beige no va con la madera.");
  assert.deepEqual(k.bloques[1].archivos, ["captura-whatsapp.png"]);
  assert.match(k.bloques[2].texto, /Proveedor: Graiman SA\nMuestra: Hay una muestra física: en la bodega\nMisma línea, otro color\./);
  assert.equal(k.bloques[3].firma, "Arq. Paula Ríos · Estudio Ríos, en obra. La anotó Hernán Cueva. 17 dic 2026, 11:00 · a tiempo");
  assert.match(k.pie, /La cantidad final es la que se ejecuta; la del presupuesto es una referencia\./);
});

test("la constancia no inventa nada: sin cantidad, sin rubro o sin cliente, ese renglón no va", () => {
  const nuevo = constanciaDeMaterial({ material: material({ estado: "por_presentar", presentacion_id: null, presentacion_numero: 0, nombre: "Tubería PVC 1/2\" (presión)" }), hoy: HOY });
  assert.deepEqual(nuevo.datos.map(d => d[0]), ["Material", "Estado", "Lo anotó"]);
  assert.deepEqual(nuevo.bloques, []);
  assert.equal(nuevo.archivo, "RBG-MAT-003 - Tubería PVC 1-2 presión.pdf", "«1/2» no queda «12»");
  const estado = (m, extra = {}) => constanciaDeMaterial({ material: m, hoy: HOY, ...extra }).datos.find(d => d[0] === "Estado")[1];
  assert.equal(estado(material({ fecha_limite: "2026-12-18" })), "En revisión · vencido hace 3 días");
  assert.equal(estado(material({ estado: "anulado", anulado_at: "2026-12-19T15:00:00Z", anulado_nombre: "Hernán Cueva", anulado_motivo: "Se cambió por deck." })), "Anulado el 19 dic 2026, 10:00, por Hernán Cueva: Se cambió por deck.");
  // Lo del cliente, en cada momento.
  const cliente = c => (constanciaDeMaterial({ material: aprobado({ con_cliente: true }), cliente: c, hoy: HOY }).datos.find(d => d[0] === "Cliente") || [])[1];
  assert.equal(cliente({ estado: "falta_pedir" }), "Falta pedirle la aprobación");
  assert.equal(cliente({ estado: "pendiente", pedida_at: "2026-12-18T15:00:00Z", vence_el: "2026-12-23" }), "Se le pidió el 18 dic 2026, 10:00, hasta el 23 dic 2026: todavía no contestó");
  assert.equal(cliente({ estado: "observado", cuando: "2026-12-19T16:30:00Z", nota: "Más claro." }), "Lo observó el 19 dic 2026, 11:30: Más claro.");
  assert.equal(cliente({ estado: "todavia_no" }), "También lo aprueba el cliente: se le pide después de la aprobación técnica");
  assert.equal((constanciaDeMaterial({ material: material(), hoy: HOY }).datos.find(d => d[0] === "Cliente") || [])[1], undefined, "si el cliente no lo aprueba, no hay renglón");
  // Una presentación que se reemplazó sin respuesta lo dice; y lo que el cliente contestó por una anterior va con ella.
  const dos = [{ id: 31, numero: 1, created_at: "2026-12-10T10:00:00Z", reemplazada_at: "2026-12-16T15:00:00Z", aprobacion_task_id: 900, respuesta: "aprobado", respuesta_de_nombre: "Luis Andrade", respuesta_por_donde: "foreman", respuesta_at: "2026-12-10T12:00:00Z" },
    { id: 32, numero: 2, created_at: "2026-12-16T15:00:00Z", reemplazada_at: "2026-12-20T15:00:00Z" }, { id: 33, numero: 3, created_at: "2026-12-20T15:00:00Z" }];
  const delCliente = [pedido(1, { pedida_at: "2026-12-11T10:00:00Z", created_at: "2026-12-11T10:00:00Z", respuesta: "observado", respuesta_at: "2026-12-12T09:30:00Z", respuesta_nota: "Las quiero en luz cálida." })];
  const bloques = constanciaDeMaterial({ material: material({ presentacion_id: 33, presentacion_numero: 3 }), presentaciones: dos, aprobaciones: delCliente, hoy: HOY }).bloques;
  assert.deepEqual(bloques.map(b => b.titulo), ["1ª presentación", "Respuesta: Aprobado", "El cliente", "2ª presentación", "Sin respuesta", "3ª presentación"]);
  assert.deepEqual([bloques[2].tono, bloques[2].texto], ["ojo", "El cliente la observó el 12 dic 2026, 04:30: «Las quiero en luz cálida.»"]);
  assert.equal(bloques[4].texto, "Se presentó de nuevo antes de que llegara la respuesta.");
});

test("la lista para la reunión de obra va en el orden de la pantalla, con su resumen, y sin cantidades que nadie dio", () => {
  const { materiales, clientes } = laObra();
  const l = listaDeMateriales({ materiales, clientes, presentaciones: { 7: { marca: "Graiman", modelo: "Gris mate" } }, rubros: { 7: [{ rubro_numero: "8.01" }, { rubro_numero: "8.03" }] }, proyecto: "Residencia Banderas", hoy: HOY });
  assert.equal(l.archivo, "Materiales - Residencia Banderas - 2026-12-21.pdf");
  assert.equal(l.titulo, "Aprobación de materiales");
  assert.equal(l.subtitulo, "Residencia Banderas · al 21 dic 2026");
  assert.deepEqual(l.columnas, ["N°", "Material", "Rubros", "Lo revisa", "Estado", "Cantidad final"]);
  assert.deepEqual(l.filas.map(f => f[0].slice(-3)), ["004", "003", "005", "009", "001", "007", "006", "008"]);
  assert.deepEqual(l.filas[0], ["RBG-MAT-004", "Grifería de lavamanos", "", "Arq. Paz\nVencido hace 3 días", "En revisión", ""]);
  assert.deepEqual(l.filas[1], ["RBG-MAT-003", "Porcelanato 60×60 gris mate\nGraiman · Gris mate", "8.01, 8.03", "Luis Andrade\npara el 23 dic", "En revisión", ""]);
  assert.deepEqual(l.filas[2].slice(4), ["Para reenviar\n2ª presentación", ""]);
  assert.deepEqual(l.filas[3].slice(4), ["Falta pedirle al cliente", ""], "aprobado por quien lo revisa, pero no dice «Aprobado»");
  assert.deepEqual(l.filas[4].slice(4), ["Aprobado", "27,2 m²"]);
  assert.deepEqual(l.filas[6].slice(3), ["", "Por presentar", ""], "sin presentar no tiene quién lo revise");
  assert.deepEqual(l.filas[7].slice(3), ["", "Anulado", ""]);
  // La única cantidad de la lista es la final que alguien escribió: en las demás, la celda va vacía.
  assert.deepEqual(l.filas.map(f => f[5]).filter(Boolean), ["27,2 m²"]);
  assert.equal(l.resumen, "2 en revisión · 1 vencido · 1 para reenviar · 1 espera al cliente · 1 aprobado · 1 por presentar · 1 rechazado");
  assert.match(l.pie, /«Aprobado» quiere decir con todas las aprobaciones que le tocan/);
  // Sin materiales, la lista sale vacía y sin resumen; no se cae.
  const vacia = listaDeMateriales({ materiales: [], proyecto: "Casa / Los Arrayanes", hoy: HOY });
  assert.deepEqual([vacia.filas, vacia.resumen, vacia.archivo], [[], "", "Materiales - Casa - Los Arrayanes - 2026-12-21.pdf"]);
});

test("los dos PDF se arman: la constancia en una hoja, y una larga pasa a la siguiente", async () => {
  const { armarConstanciaDeMaterial, armarListaDeMateriales } = await import("../src/modules/materiales/constanciaPdf.js");
  const corta = await armarConstanciaDeMaterial(conHistoria());
  assert.equal(corta.archivo, "RBG-MAT-003 - Porcelanato 60x60 gris mate.pdf");
  assert.equal(corta.doc.getNumberOfPages(), 1);
  const larga = conHistoria();
  larga.presentaciones = Array.from({ length: 14 }, (_, i) => ({ ...larga.presentaciones[1], id: 100 + i, numero: i + 1, nota: "Se cambia el tono y se manda otra muestra. ".repeat(12), respuesta_texto: "No es el tono pedido. ".repeat(20) }));
  larga.material = { ...larga.material, presentacion_id: 113, presentacion_numero: 14 };
  const de14 = await armarConstanciaDeMaterial(larga);
  assert.ok(de14.doc.getNumberOfPages() > 2, `tiene ${de14.doc.getNumberOfPages()} hojas`);
  const { materiales, clientes } = laObra();
  const lista = await armarListaDeMateriales({ materiales, clientes, proyecto: "Residencia Banderas", hoy: HOY });
  assert.equal(lista.archivo, "Materiales - Residencia Banderas - 2026-12-21.pdf");
  assert.equal(lista.doc.getNumberOfPages(), 1);
  const muchos = Array.from({ length: 120 }, (_, i) => material({ id: 500 + i, numero: i + 1, codigo: `RBG-MAT-${String(i + 1).padStart(3, "0")}`, nombre: `Material ${i + 1}` }));
  assert.ok((await armarListaDeMateriales({ materiales: muchos, proyecto: "Residencia Banderas", hoy: HOY })).doc.getNumberOfPages() > 2);
  // jsPDF pesa: se carga recién cuando alguien baja un PDF.
  const codigo = leer("../src/modules/materiales/constanciaPdf.js");
  assert.doesNotMatch(codigo, /^import .*jspdf/m);
  assert.match(leer("../src/modules/materiales/FichaDeMaterial.jsx"), /const \{ bajarConstanciaDeMaterial \} = await import\("\.\/constanciaPdf"\);/);
  assert.match(leer("../src/modules/materiales/ModuloMateriales.jsx"), /const \{ bajarListaDeMateriales \} = await import\("\.\/constanciaPdf"\);/);
});

// ── El aviso por correo ──

test("el aviso por correo: va a quien lo revisa del equipo, lo manda quien lo presentó y una sola vez por presentación", async () => {
  const { cuerpoDelAviso, fechaLarga } = await import("../api/_aviso-material.js");
  assert.equal(fechaLarga("2026-12-23"), "23 de diciembre de 2026");
  assert.equal(fechaLarga(""), "");
  const html = cuerpoDelAviso({
    material: material({ nombre: "Porcelanato & <b>gris</b>", codigo: "RBG-MAT-003" }),
    presentacion: { numero: 2, marca: "<Graiman>", modelo: "Gris mate", proveedor_nombre: "Graiman & Cía", muestra: true, muestra_donde: "en la <bodega>", nota: "<script>alert(1)</script>\nVer la muestra." },
    rubros: [{ rubro_numero: "8.01", rubro_nombre: "Porcelanato <piso>" }, { rubro_numero: "8.03", rubro_nombre: "Pared" }], archivos: 3, proyecto: "Residencia <Banderas>",
  });
  // Lo que escribió una persona no entra como código en el correo.
  assert.doesNotMatch(html, /<script>|<b>gris|<Graiman>|<bodega>|<piso>|<Banderas>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;\nVer la muestra\./);
  assert.match(html, /<strong>Porcelanato &amp; &lt;b&gt;gris&lt;\/b&gt;<\/strong> <span[^>]*>· 2ª presentación<\/span>/);
  assert.match(html, /Luis Andrade: <strong>Hernán Cueva<\/strong> te presentó un material de <strong>Residencia &lt;Banderas&gt;<\/strong> para que lo revises\./);
  assert.match(html, /Marca: <strong>&lt;Graiman&gt;<\/strong> · Modelo: <strong>Gris mate<\/strong> · Proveedor: Graiman &amp; Cía/);
  assert.match(html, /Rubros: 8\.01 · Porcelanato &lt;piso&gt;; 8\.03 · Pared/);
  assert.match(html, /Hay una muestra física: en la &lt;bodega&gt;\./);
  assert.match(html, /Tiene 3 archivos: se ven en FOREMAN\./);
  assert.match(html, /para el <strong>23 de diciembre de 2026<\/strong>/);
  assert.match(html, /Está en «Materiales», con el número RBG-MAT-003/);
  // Sin marca, sin rubros y sin archivos, esas líneas no van; y la primera presentación no dice su número.
  const pelado = cuerpoDelAviso({ material: material(), presentacion: { numero: 1 } });
  assert.doesNotMatch(pelado, /Marca:|Rubro|Tiene \d|muestra física|presentación<\/span>/);
  assert.match(cuerpoDelAviso({ material: material(), rubros: [{ rubro_numero: "8.01", rubro_nombre: "Piso" }], archivos: 1 }), /Rubro: 8\.01 · Piso[\s\S]*Tiene 1 archivo:/);

  const codigo = leer("../api/_aviso-material.js");
  // El correo sale de la ficha del equipo, pidiendo las columnas por su nombre: `usuarios` trae la huella del PIN.
  assert.match(codigo, /usuarios\?id=eq\.\$\{material\.revisor_id\}&select=nombre,email,activo/);
  assert.doesNotMatch(codigo, /usuarios\?[^`"]*select=\*/);
  assert.doesNotMatch(codigo, /req\.body\?\.(email|para|correo)/, "del pedido se toma solo el número del material");
  assert.match(codigo, /if \(!cuenta\) return res\.status\(401\)/);
  assert.match(codigo, /String\(yo\) !== String\(material\.presento_id\)\) return res\.status\(403\)/);
  assert.match(codigo, /if \(material\.estado !== "en_revision"\)/);
  assert.match(codigo, /if \(!material\.revisor_id\)/, "a un Externo no le sale ningún correo desde acá");
  // Una sola vez por presentación: el aviso queda anotado con su número, y se mira antes de mandar otro.
  assert.match(codigo, /que=eq\.aviso&de=eq\.\$\{numero\}&select=id&limit=1/);
  assert.match(codigo, /que: "aviso", de: String\(numero\), a: material\.revisor_nombre/);
  // En pruebas no sale nada, y entonces tampoco se anota que se avisó.
  assert.ok(codigo.indexOf("if (r?.vistaPrevia) return") < codigo.indexOf('que: "aviso", de: String(numero)'), "primero se mira si es una vista previa");
  // Entra por la puerta de los avisos: no es una función más de Vercel, que admite doce.
  const puerta = leer("../api/aviso.js");
  assert.match(puerta, /import material from "\.\/_aviso-material\.js";/);
  assert.match(puerta, /const AVISOS = \{ documento, [^}]*\bmaterial\b/);
  assert.doesNotMatch(codigo, /from "\.\.\/src\//, "lo de /api no trae nada de /src");
});

// ── Las pantallas y cómo se enganchan ──

test("las pantallas solo leen las tablas de materiales: todo lo que se escribe pasa por las funciones de la base", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  for (const funcion of ["material_nuevo", "material_renombrar", "material_poner_rubros", "material_con_cliente", "material_presentar", "material_responder",
    "material_cambiar_revisor", "material_cambiar_fecha", "material_pedido_al_cliente", "material_cantidad", "material_adjuntar", "material_anular"]) {
    assert.match(datos, new RegExp(`llamar\\("${funcion}"`), funcion);
  }
  // A mano se escribe solo en los archivos del proyecto —que son de FOREMAN, no de este módulo—: la fila del
  // archivo que se sube, deshacerla si no se pudo ligar al material, y qué archivos ve el cliente en su punto
  // (dejar de mostrarle los de la presentación anterior, y mostrarle los de esta).
  const aMano = [...datos.matchAll(/from\("(\w+)"\)\s*\.(insert|update|upsert|delete)\(/g)].map(m => `${m[1]}.${m[2]}`);
  assert.deepEqual(aMano, ["proyecto_archivos.insert", "proyecto_archivos.delete", "proyecto_archivos.update", "proyecto_archivos.update"]);
  assert.equal((datos.match(/\.(insert|update|upsert|delete)\(/g) || []).length, 4, "y ningún otro cambio a mano, se escriba como se escriba");
  assert.doesNotMatch(datos, /from\("material\w*"\)\s*\.(insert|update|upsert|delete)/);
  // Si el archivo no se pudo ligar, no queda suelto: se quita su fila y se quita del depósito.
  assert.match(datos, /if \(r\.error\) \{\s+await supabase\.from\("proyecto_archivos"\)\.delete\(\)\.eq\("id", fila\.id\);\s+await supabase\.storage\.from\(BUCKET\)\.remove\(\[ruta\]\);/);
  // De los Externos, nunca la llave de su enlace; del equipo, nada: llega por la aplicación.
  assert.match(datos, /from\("documento_accesos"\)\.select\("id,nombre,empresa,email,vence_el,cortado_at"\)/);
  assert.doesNotMatch(datos, /token|from\("usuarios"\)/);
  // Ninguna pantalla toca la base por su cuenta, salvo la lista de proyectos, y sin la llave del enlace del cliente.
  for (const archivo of ["MaterialNuevo.jsx", "FichaDeMaterial.jsx", "CantidadFinal.jsx", "Presentacion.jsx", "partes.jsx", "reglas.js", "constanciaPdf.js"]) {
    assert.doesNotMatch(leer(`../src/modules/materiales/${archivo}`), /supabase/, archivo);
  }
  const lista = leer("../src/modules/materiales/ModuloMateriales.jsx");
  assert.deepEqual([...lista.matchAll(/supabase\.from\("(\w+)"\)/g)].map(m => m[1]), ["leads"]);
  assert.match(lista, /supabase\.from\("leads"\)\.select\("id,nombre,resultado,obra_id,es_lead,created_by"\)/, "por columnas: `leads` trae la llave del enlace del cliente");
  // Sin la migración, la pantalla lo dice en vez de romperse.
  assert.match(datos, /export const SIN_MATERIALES = "Falta la migración 519 del CDE en esta base\.";/);
  assert.match(lista, /if \(sinTablas\) \{\s+return <div[^>]*>\{SIN_MATERIALES\}<\/div>;/);
});

test("los archivos de un material son archivos del proyecto, y mientras un material los use no se borran", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  assert.match(datos, /lead_id: material\.lead_id, storage_path: ruta, nombre: archivo\.name, carpeta: CARPETA,\s+descripcion: descripcionDelArchivo\(material, numero, deLaRespuesta\),/);
  assert.match(datos, /const no = porQueNoSube\(archivo\);\s+if \(no\) return \{ error: no \};/, "el vacío y el demasiado grande no se suben");
  // Varios, de a uno: si uno falla, los demás siguen y se dice cuál.
  assert.match(datos, /if \(r\.error\) fallas\.push\(r\.error\); else subidos\.push\(r\.archivo\);/);
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  // La base no deja borrar el renglón de un archivo que un material usa. Se comprueba al terminar todo el cambio y
  // no en el momento: si un día se borra el proyecto entero, sus materiales y sus archivos se van juntos y esta
  // regla no lo traba (comprobada en el momento, lo trababa: los archivos se van antes que los materiales).
  assert.match(sql, /archivo_id\s+bigint not null unique references public\.proyecto_archivos\(id\) on delete no action deferrable initially deferred,/);
  // Y la pantalla de archivos del proyecto pregunta ANTES de tocar nada: si no, se borraría el archivo guardado
  // —que va primero— y el material quedaría con un enlace roto.
  const delProyecto = leer("../src/modules/leads/ArchivosDelProyecto.jsx");
  const borrar = delProyecto.slice(delProyecto.indexOf("async function borrar(a)"));
  const guarda = borrar.indexOf('from("material_archivos").select("id").eq("archivo_id", a.id).limit(1)');
  assert.ok(guarda > 0 && guarda < borrar.indexOf("window.confirm(") && guarda < borrar.indexOf(".remove([a.storage_path])"), "primero se mira si es de un material");
  assert.match(borrar, /if \(\(deUnMaterial \|\| \[\]\)\.length\) \{\s+window\.alert\(`"\$\{a\.nombre\}" es parte de un material presentado para aprobar \(módulo Materiales\): queda guardado con su historia y no se borra desde acá\.`\);\s+return;/);
  const adjuntar = sql.slice(sql.indexOf("create or replace function public.material_adjuntar("), sql.indexOf("create or replace function public.material_anular("));
  assert.match(adjuntar, /lead_id/, "el archivo tiene que ser de ese proyecto");
  // No hay ninguna función que quite un archivo ni que borre un material: lo que se presentó queda.
  assert.doesNotMatch(sql, /delete from public\.(materiales|material_presentaciones|material_archivos|material_movimientos)\b/);
  assert.doesNotMatch(sql, /function public\.material_(borrar|quitar|eliminar)/);
});

test("al cliente se le pide con lo que FOREMAN ya tiene: un punto del checklist por material, con los archivos de lo aprobado", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  assert.match(datos, /import \{ agregarTarea, mostrarAlCliente, pedirAprobacion, escribirleAlCliente, enlaceDelClienteDe \} from "\.\.\/leads\/proyecto";/);
  assert.doesNotMatch(datos, /from\("aprobaciones_cliente"\)\s*\.(insert|update|delete)/, "el registro lo escribe FOREMAN, con su función de siempre");
  assert.doesNotMatch(datos, /from\("tasks"\)\s*\.(insert|update|delete)/);
  const pedir = datos.slice(datos.indexOf("export async function pedirleAlCliente("), datos.indexOf("export async function retirarElPedidoAlCliente("));
  // Un material, un punto: el de la presentación anterior se vuelve a usar, salvo que ya se haya dado por hecho.
  assert.match(pedir, /if \(data && data\.status !== "listo"\) item = \{ id: data\.id, lead_id: data\.lead_id, texto: data\.title \};/);
  // Y si un intento anterior se cortó antes de anotarse en el material, se usa el punto que dejó: reintentar no lo repite.
  assert.match(pedir, /\.eq\("lead_id", material\.lead_id\)\.eq\("title", tituloDelPedido\(material\)\)\.order\("id", \{ ascending: false \}\)\.limit\(5\);\s+const suelto = \(data \|\| \[\]\)\.find\(t => t\.status !== "listo"\);/);
  assert.match(pedir, /titulo: tituloDelPedido\(material\), tipo: "Gestión"/);
  // Van SOLO los archivos de la presentación en vigencia; los de la respuesta de quien revisa no se le muestran.
  assert.match(pedir, /const deEsta = a => mismoId\(a\.presentacion_id, material\.presentacion_id\);/);
  assert.match(pedir, /const ids = archivos\.filter\(a => deEsta\(a\) && !a\.de_la_respuesta\)\.map\(a => a\.archivo_id\)\.filter\(Boolean\);/);
  assert.match(pedir, /pedirAprobacion\(item, true, quien, \{ descripcion, hasta, archivos: ids \}\)/);
  // Primero el pedido de FOREMAN y recién después se anota en el material: nunca al revés.
  const orden = ["await mostrarAlCliente(", "await escribirleAlCliente(", "await pedirAprobacion(", 'await llamar("material_pedido_al_cliente"', "await enlaceDelClienteDe("].map(t => pedir.indexOf(t));
  assert.ok(orden.every(i => i > 0) && orden.every((i, n) => n === 0 || i > orden[n - 1]), `el orden de los pasos: ${orden}`);
  assert.match(pedir, /Este proyecto todavía no tiene prendido el enlace del cliente: sin él no tiene dónde aprobar\./);
  // Antes de presentar de nuevo o de anular, el pedido que el cliente tenía abierto se retira: era por lo de antes.
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  const presentar = ficha.slice(ficha.indexOf("async function presentarAhora()"), ficha.indexOf("// ── Responder ──"));
  assert.ok(presentar.indexOf("await retirarElPedidoAlCliente(m, quien)") > 0 && presentar.indexOf("await retirarElPedidoAlCliente(m, quien)") < presentar.indexOf("await presentar(m, paraPresentar(b, aQuien), quien)"));
  const anular = ficha.slice(ficha.indexOf("async function anularlo()"));
  assert.ok(anular.indexOf("await retirarElPedidoAlCliente(m, quien)") > 0 && anular.indexOf("await retirarElPedidoAlCliente(m, quien)") < anular.indexOf("anular(m, motivo.trim(), quien)"));
  assert.match(datos, /\.eq\("task_id", material\.aprobacion_task_id\)\.is\("respuesta", null\)\.is\("retirada_at", null\)\.limit\(1\);[\s\S]{0,260}if \(!data\?\.length\) return null;/, "lo que el cliente ya contestó no se toca");
  // Y se avisa: aprobar de nuevo lo que ya aprobó hay que pedírselo otra vez.
  assert.match(ficha, /El cliente ya aprobó lo presentado antes\. Esa aprobación queda con esa presentación: por esta se le pide otra vez cuando esté aprobada\./);
});

test("al cliente no le sale un pedido por algo que cambió: antes de pedirle se mira cómo está el material AHORA", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  const pedir = datos.slice(datos.indexOf("export async function pedirleAlCliente("), datos.indexOf("export async function retirarElPedidoAlCliente("));
  // La ficha pudo quedar abierta un rato: si mientras tanto se presentó de nuevo, se anuló, se destildó el cliente
  // u otra persona ya se lo pidió, no se le pide nada. Y es lo PRIMERO que se hace.
  const mirar = pedir.indexOf('from("materiales").select("id,estado,con_cliente,presentacion_id,aprobacion_task_id").eq("id", material.id).maybeSingle()');
  assert.ok(mirar > 0 && mirar < pedir.indexOf('from("tasks")') && mirar < pedir.indexOf("await agregarTarea(") && mirar < pedir.indexOf("await mostrarAlCliente("), "antes de tocar nada del cliente");
  assert.match(pedir, /if \(e0 \|\| !ahora\) return \{ error: "No se pudo comprobar cómo está el material: al cliente no se le pidió nada\. Probá de nuevo\." \};/);
  assert.match(pedir, /if \(ahora\.estado !== material\.estado \|\| !ahora\.con_cliente \|\| !mismoId\(ahora\.presentacion_id, material\.presentacion_id\) \|\| !mismoId\(ahora\.aprobacion_task_id, material\.aprobacion_task_id\)\) \{\s+return \{ error: CAMBIO_MIENTRAS \};/);
  assert.match(datos, /export const CAMBIO_MIENTRAS = "El material cambió mientras lo tenías abierto: al cliente no se le pidió nada\./);
  // La base cuida lo mismo al anotarlo: el pedido es sobre la presentación que se tenía a la vista.
  assert.match(pedir, /llamar\("material_pedido_al_cliente", \{ p_material: material\.id, p_task_id: item\.id, p_hasta: hasta \|\| null, p_presentacion: material\.presentacion_id \?\? null, \.\.\.firma\(quien\) \}\)/);
  // Si no salió, la ficha trae cómo quedó.
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /if \(r\.error\) \{ setAviso\(r\.error\); await cargar\(\); return; \}\s+setPanel\(null\); setAviso\(r\.aviso \|\| ""\);/);
});

test("lo que se le escribe al cliente es lo que lee en su enlace, y lo que aprueba es ESTA presentación", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  const pedir = datos.slice(datos.indexOf("export async function pedirleAlCliente("), datos.indexOf("export async function retirarElPedidoAlCliente("));
  // El texto se guarda en el punto, que es de donde lo lee su enlace. Va siempre: vacío, borra lo que decía por la presentación anterior.
  assert.match(pedir, /const e2 = await escribirleAlCliente\(item, \{ descripcion \}\);\s+if \(e2\) return \{ error: `El punto quedó en el checklist, pero no se pudo guardar lo que se le dice al cliente: \$\{e2\}` \};/);
  assert.match(leer("../api/_listaDelCliente.js"), /descripcion: limpio\(t\.cliente_descripcion\),/, "el enlace del cliente lee ese texto");
  assert.match(leer("../src/modules/leads/proyecto.js"), /if \(campos\.descripcion !== undefined\) cambio\.cliente_descripcion = String\(campos\.descripcion \|\| ""\)\.trim\(\) \|\| null;/);
  // Los archivos de las presentaciones anteriores que estaban en ESE punto dejan de mostrársele: si esta no trae
  // archivos, no aprueba mirando la ficha vieja. Se hace antes de pedirle, y solo en ese punto.
  assert.match(pedir, /const deAntes = archivos\.filter\(a => !deEsta\(a\) && !a\.de_la_respuesta\)\.map\(a => a\.archivo_id\)\.filter\(Boolean\);/);
  assert.match(pedir, /from\("proyecto_archivos"\)\.update\(\{ visible_cliente: false \}\)\.in\("id", deAntes\)\.eq\("task_id", item\.id\);/);
  assert.ok(pedir.indexOf("update({ visible_cliente: false })") < pedir.indexOf("await pedirAprobacion("), "antes de pedirle");
  assert.ok(pedir.indexOf("update({ visible_cliente: false })") < pedir.indexOf("update({ task_id: item.id, visible_cliente: true })"), "primero se sacan los de antes y después entran los de esta");
  // La ficha se lo dice a quien lo pide.
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /el cliente ve en su enlace lo que le escribas acá/);
});

test("si no se pudo leer el registro de aprobaciones, no se sigue como si el cliente no tuviera ningún pedido", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  const retirar = datos.slice(datos.indexOf("export async function retirarElPedidoAlCliente("));
  assert.match(retirar, /const \{ data, error \} = await supabase\.from\("aprobaciones_cliente"\)\.select\("id"\)/);
  assert.match(retirar, /if \(error\) return "no se pudo leer el registro de aprobaciones\. Probá de nuevo en un momento\.";\s+if \(!data\?\.length\) return null;/);
  // Y la ficha no presenta de nuevo ni anula: lo dice, y lo escrito sigue ahí.
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /if \(noSeRetiro\) \{ setAviso\(`No se pudo retirar el pedido que tiene el cliente: \$\{noSeRetiro\}`\); return; \}/);
  assert.match(ficha, /if \(noSeRetiro\) return \{ error: `No se pudo retirar el pedido que tiene el cliente: \$\{noSeRetiro\}` \};/);
});

test("el rubro se elige en el presupuesto, al costado y sin precios; no en una lista desplegable", () => {
  for (const archivo of ["MaterialNuevo.jsx", "FichaDeMaterial.jsx"]) {
    const codigo = leer(`../src/modules/materiales/${archivo}`);
    assert.match(codigo, /const Presupuesto = lazy\(\(\) => import\("\.\.\/controlObra\/PanelPresupuesto"\)\);/, archivo);
    assert.match(codigo, /<Presupuesto rubros=\{\w+\} busca=\{buscaRubro\} onBusca=\{setBuscaRubro\} sinPrecios marcas=\{marcas\} debajo=\{debajo\}/, archivo);
    assert.match(codigo, /className="presupuesto-al-costado" style=\{alCostado\}/, `${archivo}: con la misma clase, en el teléfono queda abajo, fijo`);
  }
  // Los únicos desplegables: el proyecto, quién lo revisa y a qué otro proyecto ir.
  const desplegables = archivo => [...leer(`../src/modules/materiales/${archivo}`).matchAll(/<select aria-label="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(desplegables("MaterialNuevo.jsx"), ["Proyecto del material"]);
  assert.deepEqual(desplegables("Presentacion.jsx"), ["Quién lo revisa"]);
  assert.deepEqual(desplegables("FichaDeMaterial.jsx"), ["Quién lo revisa ahora"]);
  assert.deepEqual(desplegables("ModuloMateriales.jsx"), ["Abrir otro proyecto"]);
  assert.deepEqual(desplegables("CantidadFinal.jsx"), []);
  // En la ficha los rubros tocados se guardan al cerrar el presupuesto, y también si se cierra la ficha con él abierto.
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /const x = await ponerRubros\(m, p\.rubros, quien\);\s+if \(!x\.error && sinGuardar\.current === p\) sinGuardar\.current = null;/, "lo elegido se suelta recién cuando quedó guardado");
  assert.match(ficha, /if \(r\) setRubrosTocados\(null\);/, "si no se pudo guardar, el presupuesto sigue abierto con lo tocado");
  assert.match(ficha, /if \(ocupado\) \{ setAviso\("Se está guardando otra cosa: esperá un momento y volvé a ocultar el presupuesto, que ahí se guardan los rubros\."\); return; \}/, "y si la ficha está ocupada, no se pierden: se dice");
  assert.match(ficha, /useEffect\(\(\) => \(\) => \{\s+const p = sinGuardar\.current;\s+if \(p\) ponerRubros\(p\.material, p\.rubros, p\.quien\)/);
});

test("nada se pierde por cerrar: lo escrito queda en el aparato y se suelta recién cuando quedó guardado", () => {
  const nuevo = leer("../src/modules/materiales/MaterialNuevo.jsx");
  assert.match(nuevo, /if \(hayBorrador\(b\)\) saveToStorage\(clave, b\);/);
  assert.ok(nuevo.indexOf("const r = await nuevoMaterial(") < nuevo.indexOf("localStorage.removeItem(claveDelBorrador(quien.id))"), "primero se anota");
  // Si se anotó y no se pudo presentar, no se pierde: queda «por presentar», lo que se iba a presentar pasa a
  // su ficha —la misma llave de la que la ficha lo trae al tocar «Presentar»—, y se dice.
  assert.match(nuevo, /if \(p\.error\) \{[\s\S]{0,160}saveToStorage\(claveDeLaPresentacion\(material\.id, quien\.id\), b\);/);
  assert.match(nuevo, /Quedó «por presentar»: no se pudo presentar \(\$\{p\.error\}\)\. Lo que escribiste quedó guardado en este aparato: abrí su ficha y tocá «Presentar»\./);
  assert.match(nuevo, /\$\{archivos\.length \? " Los archivos hay que elegirlos de nuevo ahí\." : ""\}/, "los archivos elegidos no se guardan en el aparato: se dice");
  // Anotar no pide nada más que el nombre: se puede guardar sin presentar.
  assert.match(nuevo, /if \(ocupado \|\| \(ahora \? faltaPresentar : faltaAnotar\)\) return;/);
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /const guardado = loadFromStorage\(claveDeLaPresentacion\(m\.id, quien\.id\), null\);/, "de ahí lo trae la ficha");
  assert.match(ficha, /if \(hayAlgoEscrito\(escrito\)\) saveToStorage\(clave, \{ \.\.\.escrito, de: deOtra \? eraDe\.current : deCual\.current \}\);/, "la respuesta a medio escribir, con la presentación de la que es");
  assert.match(ficha, /if \(deCual\.current === undefined\) return; \/\/ todavía no se trajo lo guardado: no se pisa/);
  assert.match(ficha, /useEffect\(\(\) => \{ if \(b\) saveToStorage\(claveDeLaPresentacion\(materialId, quien\.id\), b\); \}, \[b, materialId, quien\.id\]\);/, "y la presentación a medio armar");
  const presentar = ficha.slice(ficha.indexOf("async function presentarAhora()"), ficha.indexOf("// ── Responder ──"));
  assert.ok(presentar.indexOf("if (r.error) { setAviso(r.error); return; }") > 0 && presentar.indexOf("if (r.error) { setAviso(r.error); return; }") < presentar.indexOf("localStorage.removeItem(claveDeLaPresentacion(m.id, quien.id))"), "si no se pudo presentar, lo escrito sigue ahí");
  const responder = ficha.slice(ficha.indexOf("async function responderAhora()"), ficha.indexOf("// ── Archivos que se suman"));
  assert.ok(responder.indexOf("if (r.error) { setAviso(r.error); await cargar(); return; }") > 0 && responder.indexOf("if (r.error) { setAviso(r.error); await cargar(); return; }") < responder.indexOf("setEscrito({ ...LO_ESCRITO_VACIO })"), "si no se pudo guardar la respuesta, lo escrito sigue ahí");
  // Abrir «Presentar» no borra la respuesta que se estaba escribiendo ni los archivos ya elegidos; «Todavía no»
  // solo lo cierra. Lo borra «Descartar», que pregunta antes si hay algo que perder.
  const abrir = ficha.slice(ficha.indexOf("function empezarAPresentar()"), ficha.indexOf("function dejarDePresentar("));
  assert.doesNotMatch(abrir, /setEscrito|setAdjuntos|setPorSubir/);
  const dejar = ficha.slice(ficha.indexOf("function dejarDePresentar("), ficha.indexOf("async function presentarAhora()"));
  assert.match(dejar, /if \(descartar\) \{[\s\S]{0,520}!window\.confirm\("¿Descartar lo que ibas a presentar\? No se puede recuperar\."\)\) return;[\s\S]{0,220}setB\(null\); setPorSubir\(\[\]\);\s+\}\s+setPanel\(null\); setAviso\(""\);/);
  assert.match(dejar, /tocoLaPresentacion\(b, borradorDesde\(m, vigente \|\| \{\}, hoy\)\) \|\| porSubir\.length > 0/);
  // Guardar otra cosa de la ficha —los rubros, el tilde del cliente— no cierra lo que se estaba por presentar.
  assert.match(ficha, /setPanel\(p => \(p === "presentar" \? p : null\)\); setMotivo\(""\);/);
  // Y una falla a mitad de camino no deja la ficha trabada en «Guardando…».
  for (const accion of ["async function hacer(accion)", "async function presentarAhora()", "async function responderAhora()", "async function subir(lista)", "async function pedirle()"]) {
    const cuerpo = ficha.slice(ficha.indexOf(accion), ficha.indexOf("\n  }\n", ficha.indexOf(accion)));
    assert.match(cuerpo, /finally \{ setOcupado\(false\); \}/, accion);
  }
  assert.match(nuevo, /\} finally \{ setOcupado\(false\); \}\s+onLista\?\.\(material, nota\);/);
});

test("la cantidad final se guarda sola: al dejar de escribir, al salir del casillero y al cerrar la ficha", () => {
  const cantidad = leer("../src/modules/materiales/CantidadFinal.jsx");
  assert.match(cantidad, /reloj\.current = setTimeout\(\(\) => guardar\(escrito\), 900\);/, "al dejar de escribir");
  assert.equal((cantidad.match(/onBlur=\{soltar\}/g) || []).length, 3, "al salir de cada uno de los tres casilleros");
  assert.match(cantidad, /useEffect\(\(\) => \(\) => \{ if \(pendiente\.current\) guardar\(pendiente\.current\); \}, \[guardar\]\);/, "al cerrar, lo pendiente se guarda igual");
  assert.match(cantidad, /if \(!m \|\| !cambioLaCantidad\(m, escrito\)\) return;/, "si no cambió, o no se lee, no se guarda");
  assert.doesNotMatch(cantidad, />\s*Guardar\b/, "no hay botón de guardar");
  // Lo que se entendió se muestra al lado; y si no es una cantidad, o falta la unidad, se dice que no se guarda.
  assert.match(cantidad, /const noSeEntiende = noEsCantidad\(f\);/);
  assert.match(cantidad, /eso no es una cantidad: va solo el número, y no se guarda/);
  assert.match(cantidad, /falta la unidad: todavía no se guarda/);
  // Los guardados van en fila: uno no pisa al otro.
  assert.match(cantidad, /cola\.current = cola\.current\.then\(async \(\) => \{/);
  // LA DEL PRESUPUESTO NO SE TOCA DESDE ACÁ: ni la pantalla ni la base escriben en el rubro.
  assert.doesNotMatch(leer("../src/modules/materiales/datos.js"), /from\("obra_rubros"\)\s*\.(insert|update|upsert|delete)/);
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql").replace(/--.*$/gm, "");
  assert.doesNotMatch(sql, /(update|insert into|delete from)\s+public\.(obra_rubros|obras|presupuestos?\w*)\b/);
  // Como se guarda sola —el número, la unidad, la nota—, lo que la misma persona cambia de seguido es UNA línea de la historia.
  assert.match(sql, /if ultimo\.que = 'cantidad' and ultimo\.autor_id is not distinct from firma\.id and ultimo\.created_at > now\(\) - interval '10 minutes' then\s+update public\.material_movimientos set a = ahora::text, detalle = nota where id = ultimo\.id;/);
  assert.equal((sql.match(/update public\.material_movimientos/g) || []).length, 1, "es lo único de la historia que se retoca");
  assert.doesNotMatch(sql, /update public\.material_movimientos set[^;]*\b(de|que|autor_id|autor_nombre|created_at)\s*=/, "y de esa línea no cambia de dónde partió, quién ni cuándo");
  // La base redondea a cuatro decimales y no guarda una cantidad sin unidad, ni negativa.
  assert.match(sql, /cuanto numeric\(14, 4\) := nullif\(round\(p_cantidad, 4\), 0\);/);
  assert.match(sql, /if cuanto is not null and unidad is null then raise exception 'Falta la unidad de la cantidad\.'; end if;/);
});

test("Materiales va en el menú debajo de Punch list, detrás del permiso del CDE, y se carga recién al abrirla", () => {
  const app = leer("../src/App.jsx");
  assert.match(app, /const ModuloMateriales = lazy\(\(\) => import\("\.\/modules\/materiales\/ModuloMateriales"\)\);/);
  assert.doesNotMatch(app, /^import .*modules\/materiales/m, "de entrada no se trae nada del módulo");
  // El número se pide SOLO para quien tiene el CDE, y hasta sus datos se traen recién ahí: en una base sin la
  // 519, cada pedido sería un aviso de error para Hernán.
  assert.match(app, /if \(miId && conElCde\) import\("\.\/modules\/materiales\/datos"\)\.then\(m => m\.misMateriales\(miId\)\)\.then\(lista => setMisMats\(lista\.length\)\)\.catch\(\(\) => \{\}\);\s+else setMisMats\(0\);\s+\}, \[miId, conElCde\]\);/);
  assert.equal((app.match(/misMateriales\(/g) || []).length, 1, "no se pide en ningún otro lado");
  assert.ok(app.indexOf("const refrescarMateriales = useCallback(") < app.indexOf("if (!usuario) return <LoginScreen"), "los hooks van antes de la pantalla de ingreso");
  assert.match(app, /consultas: misCons\.length, materiales: misMats \}\}/);
  assert.match(app, /\{puede\("cde\.ver"\) && vista === "materiales" && \(\s+<ModuloMateriales currentUser=\{usuario\} users=\{conCde\} nivelProyecto=\{nivelProyecto\} puede=\{puede\} onCambio=\{refrescarMateriales\} \/>/);
  // En el menú: una sola entrada, detrás del permiso, debajo de «Punch list».
  const menu = leer("../src/components/Sidebar.jsx");
  assert.match(menu, /puede\("cde\.ver"\) && item\("materiales", "Materiales", PackageCheck, "Material\."\),/);
  assert.equal((menu.match(/item\("materiales"/g) || []).length, 1);
  assert.ok(menu.indexOf('item("punchList"') < menu.indexOf('item("materiales"') && menu.indexOf('item("materiales"') < menu.indexOf('item("consultas"'));
  // Y donde se prenden los permisos, «Gestión técnica (CDE)» dice que también prende esto.
  assert.match(leer("../src/lib/permisos.js"), /id: "cde\.ver", label: "Gestión técnica \(CDE\)", nota: "[^"]*; la aprobación de materiales;/);
  // La lista carga la ficha y el formulario recién al abrirlos.
  const lista = leer("../src/modules/materiales/ModuloMateriales.jsx");
  assert.match(lista, /const MaterialNuevo = lazy\(\(\) => import\("\.\/MaterialNuevo"\)\);/);
  assert.match(lista, /const FichaDeMaterial = lazy\(\(\) => import\("\.\/FichaDeMaterial"\)\);/);
  // Solo vale la última respuesta de la base: una que llega tarde no pisa a la nueva.
  assert.match(lista, /const esta = \+\+vuelta\.current;[\s\S]{0,200}if \(esta !== vuelta\.current\) return;/);
  // Ningún archivo del módulo pasa las 1.500 líneas.
  for (const archivo of ["reglas.js", "datos.js", "ModuloMateriales.jsx", "MaterialNuevo.jsx", "FichaDeMaterial.jsx", "Presentacion.jsx", "CantidadFinal.jsx", "partes.jsx", "constanciaPdf.js"]) {
    assert.ok(leer(`../src/modules/materiales/${archivo}`).split("\n").length < 1500, archivo);
  }
});

test("la base: las cinco tablas nacen protegidas y con su organización, y solo se escriben por sus funciones", () => {
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  const sinComentarios = sql.replace(/--.*$/gm, "");
  const tablas = ["materiales", "material_rubros", "material_presentaciones", "material_archivos", "material_movimientos"];
  assert.deepEqual([...sinComentarios.matchAll(/create table if not exists public\.(\w+)/g)].map(m => m[1]), tablas);
  for (const tabla of tablas) {
    const cuerpo = sinComentarios.slice(sinComentarios.indexOf(`create table if not exists public.${tabla} (`));
    assert.match(cuerpo.slice(0, cuerpo.indexOf(");")), /organizacion_id\s+bigint not null default public\.organizacion_actual\(\) references public\.organizaciones\(id\)/, `${tabla}: con su organización`);
    assert.match(sinComentarios, new RegExp(`alter table public\\.${tabla} enable row level security;`), tabla);
    // El equipo las lee. Nadie las escribe a mano: no hay ninguna regla que deje insertar, cambiar ni borrar.
    assert.match(sinComentarios, new RegExp(`create policy "equipo foreman lee" on public\\.${tabla} for select to authenticated using \\(true\\);`), tabla);
  }
  assert.equal((sinComentarios.match(/create policy/g) || []).length, 5, "una regla por tabla, y es la de leer");
  assert.doesNotMatch(sinComentarios, /create policy[^;]*for (insert|update|delete|all)\b/);
  assert.match(sinComentarios, /revoke all on public\.materiales, public\.material_rubros, public\.material_presentaciones, public\.material_archivos, public\.material_movimientos from public, anon, authenticated;/);
  assert.match(sinComentarios, /grant select on public\.materiales, public\.material_rubros, public\.material_presentaciones, public\.material_archivos, public\.material_movimientos to authenticated;/);
  assert.doesNotMatch(sinComentarios, /grant [^;]*\b(insert|update|delete)\b[^;]* to (authenticated|anon|public)\b/, "a quien entra con su PIN, solo leer");
  assert.doesNotMatch(sinComentarios, /to anon\b/, "sin sesión, nada");
  // Las doce que usa la pantalla: firman con la persona de la sesión y las llama solo quien entró.
  const deLaPantalla = ["nuevo", "renombrar", "poner_rubros", "con_cliente", "presentar", "responder", "cambiar_revisor", "cambiar_fecha", "pedido_al_cliente", "cantidad", "adjuntar", "anular"];
  for (const f of deLaPantalla) {
    const desde = sinComentarios.indexOf(`create or replace function public.material_${f}(`);
    assert.ok(desde > 0, f);
    assert.match(sinComentarios.slice(desde, sinComentarios.indexOf("$$;", desde)), /security definer set search_path = public/, `${f}: con el camino fijo`);
    assert.match(sinComentarios, new RegExp(`revoke all on function public\\.material_${f}\\([^)]*\\) from public, anon;`), f);
    assert.match(sinComentarios, new RegExp(`grant execute on function public\\.material_${f}\\([^)]*\\) to authenticated, service_role;`), f);
    assert.match(sinComentarios.slice(desde, sinComentarios.indexOf("$$;", desde)), /material_firma\(p_autor_id, p_autor_nombre\)/, `${f}: firma`);
  }
  // Las de adentro —la que firma, la que toma el material, la que anota la historia— no las llama nadie desde afuera.
  for (const f of ["firma", "tomar", "quien_revisa", "anota", "rubros_de", "misma_presentacion"]) {
    assert.match(sinComentarios, new RegExp(`revoke all on function public\\.material_${f}\\([^)]*\\) from public, anon, authenticated;`), f);
    assert.match(sinComentarios, new RegExp(`grant execute on function public\\.material_${f}\\([^)]*\\) to service_role;`), f);
  }
  // No toca nada de ADMIN: ni sus tablas ni sus funciones. Y puede correr más de una vez.
  assert.doesNotMatch(sinComentarios, /alter table public\.(?!material)/, "solo cambia sus propias tablas");
  assert.doesNotMatch(sinComentarios, /drop (table|function|index|column)\b/);
  assert.doesNotMatch(sinComentarios, /cronograma_/);
  assert.doesNotMatch(sinComentarios, /create table (?!if not exists)/);
  assert.doesNotMatch(sinComentarios, /create index (?!if not exists)/);
  // El número lo da la base, por proyecto, y no se repite.
  assert.match(sinComentarios, /unique \(lead_id, numero\)/);
  assert.match(sinComentarios, /unique \(material_id, numero\)/);
});

// ── Lo que encontraron las dos revisiones del 22/12/2026, antes de mandarlo a PRUEBAS ──

test("el último pedido de un punto es el último que ENTRÓ al registro: la hora la pone el aparato de quien pidió, y puede estar mal", () => {
  const m = aprobado({ con_cliente: true, aprobacion_task_id: 900 });
  // El primer pedido salió de un aparato con el reloj tres días adelantado, y el cliente lo observó. Después se
  // le pidió de nuevo. Por la hora, el viejo parece el último; por el orden en que entraron, no.
  const adelantado = pedido(1, { pedida_at: "2026-12-21T15:00:00Z", created_at: "2026-12-18T15:00:01Z", respuesta: "observado", respuesta_at: "2026-12-19T10:00:00Z" });
  const elNuevo = pedido(2, { pedida_at: "2026-12-19T12:00:00Z", created_at: "2026-12-19T12:00:01Z" });
  assert.equal(clienteDe(m, [adelantado, elNuevo]).estado, "pendiente", "vale el que se pidió después");
  assert.equal(clienteDe(m, [elNuevo, adelantado]).estado, "pendiente", "lleguen en el orden que lleguen");
  // Lo mismo al decir qué contestó por una presentación anterior.
  const p1 = { id: 11, numero: 1, created_at: "2026-12-10T10:00:00Z", aprobacion_task_id: 900 };
  const p2 = { id: 12, numero: 2, created_at: "2026-12-25T10:00:00Z", aprobacion_task_id: null };
  assert.equal(clienteDeLaPresentacion(p1, p2, [adelantado, elNuevo]).estado, "sin_respuesta", "el último que entró no llegó a contestarse: no se le cuenta el «observado» del anterior");
});

test("sin saber qué contestó el cliente, un material que él también aprueba no sale en verde", () => {
  // Si a la pantalla no le llega lo del cliente, se toma lo prudente: todavía falta.
  assert.equal(situacionDe(aprobado({ con_cliente: true }), null, HOY).dice, "Falta pedirle al cliente");
  assert.equal(situacionDe(aprobado({ con_cliente: true }), undefined, HOY).tono, "ojo");
  assert.equal(situacionDe(aprobado({ con_cliente: true, aprobacion_task_id: 900 }), null, HOY).dice, "Espera al cliente");
  assert.equal(situacionDe(aprobado({ con_cliente: true, estado: "aprobado_con_observaciones" }), null, HOY).tono, "ojo");
  // El que no lleva cliente sigue igual.
  assert.deepEqual([situacionDe(aprobado(), null, HOY).dice, situacionDe(aprobado(), null, HOY).tono], ["Aprobado", "bien"]);
});

test("que lo apruebe el cliente no se saca una vez que se le pidió, aunque después se haya presentado de nuevo", () => {
  const hacer = (m, presentaciones) => quePuedeHacer(m, { usuarioId: 1, nivel: "editar", presentaciones });
  const p1 = { id: 31, numero: 1, pedido_al_cliente_at: "2026-12-18T15:00:00Z", aprobacion_task_id: 900 };
  const p2 = { id: 32, numero: 2, pedido_al_cliente_at: null, aprobacion_task_id: null };
  // Se presentó de nuevo: el material ya no tiene punto —la base lo vacía—, pero al cliente ya se le había pedido,
  // y capaz que ya contestó. Destildando, lo que contestó quedaría de lado y el material saldría «Aprobado».
  const m = material({ con_cliente: true, presentacion_id: 32, presentacion_numero: 2, aprobacion_task_id: null });
  assert.equal(hacer(m, [p1, p2]).conCliente, false);
  assert.equal(hacer(m, [p2]).conCliente, true, "si nunca se le pidió, se puede cambiar");
  assert.equal(hacer(m, undefined).conCliente, true);
  assert.equal(seLePidioAlCliente([p1, p2]), true);
  assert.equal(seLePidioAlCliente([p2]), false);
  assert.equal(seLePidioAlCliente(null), false);
  // La ficha le pasa todas las presentaciones, y la base lo cuida igual.
  assert.match(leer("../src/modules/materiales/FichaDeMaterial.jsx"), /quePuedeHacer\(m, \{ usuarioId: quien\.id, nivel, cliente, presentacion: vigente, presentaciones \}\)/);
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql");
  const tilde = sql.slice(sql.indexOf("create or replace function public.material_con_cliente("));
  assert.match(tilde.slice(0, tilde.indexOf("$$;")), /if m\.aprobacion_task_id is not null\s+or exists \(select 1 from public\.material_presentaciones x where x\.material_id = m\.id and x\.pedido_al_cliente_at is not null\) then\s+raise exception 'Ya se le pidió al cliente que lo apruebe: eso no se cambia\.';/);
});

test("la respuesta a medio escribir es de UNA presentación: si se presentó de nuevo, la respuesta elegida no pasa a lo nuevo", () => {
  const guardado = { respuesta: "rechazado", texto: "No cumple la norma.", porDonde: "whatsapp", deNombre: "Arq. Paz", deEmpresa: "", de: 31 };
  const limpio = { respuesta: "rechazado", texto: "No cumple la norma.", porDonde: "whatsapp", deNombre: "Arq. Paz", deEmpresa: "" };
  assert.deepEqual(loEscritoPara(guardado, 31), { escrito: limpio, deOtra: false }, "la misma presentación: tal cual");
  assert.deepEqual(loEscritoPara({ ...guardado, de: "31" }, 31), { escrito: limpio, deOtra: false }, "el número llega como texto o como número");
  // Se presentó de nuevo (la 32). Nadie rechaza ni aprueba con un toque lo que no vio: la respuesta se suelta.
  // Lo escrito no se pierde: queda el texto, y se avisa.
  assert.deepEqual(loEscritoPara(guardado, 32), { escrito: { ...LO_ESCRITO_VACIO, texto: "No cumple la norma." }, deOtra: true });
  assert.deepEqual(loEscritoPara({ ...guardado, respuesta: "aprobado", texto: "" }, 32), { escrito: LO_ESCRITO_VACIO, deOtra: false }, "sin texto no queda nada que avisar");
  // Lo guardado que no dice de cuál es: la respuesta no se le cree.
  assert.deepEqual(loEscritoPara({ respuesta: "aprobado", texto: "Va." }, 31), { escrito: { ...LO_ESCRITO_VACIO, texto: "Va." }, deOtra: true });
  assert.deepEqual(loEscritoPara(null, 31), { escrito: LO_ESCRITO_VACIO, deOtra: false });
  assert.deepEqual(loEscritoPara(guardado, null), { escrito: { ...LO_ESCRITO_VACIO, texto: "No cumple la norma." }, deOtra: true });
  // Qué vale la pena guardar en el aparato: una respuesta elegida, o texto.
  assert.equal(hayAlgoEscrito({ respuesta: "aprobado", texto: "" }), true);
  assert.equal(hayAlgoEscrito({ respuesta: "", texto: "Va." }), true);
  assert.equal(hayAlgoEscrito({ respuesta: "", texto: "   " }), false);
  assert.equal(hayAlgoEscrito(null), false);
  // La ficha lo trae recién cuando sabe qué presentación está en vigencia, y lo mira de nuevo si cambia con ella abierta.
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /const r = loEscritoPara\(guardado, vigenteId\);/);
  assert.match(ficha, /\}, \[cargado, vigenteId, materialId, quien\.id\]\);/);
  assert.match(ficha, /Esto lo habías empezado a escribir para la presentación anterior, y después se presentó de nuevo\. La respuesta que habías elegido no vale para esta: elegila otra vez\. El texto quedó guardado: revisalo antes de guardar\./);
  // Mientras se arma una presentación nueva no se responde la anterior.
  assert.match(ficha, /const seResponde = m\.estado === "en_revision" && puede\.responder && panel !== "presentar";/);
});

test("responder, sumar un archivo y pedirle al cliente son sobre la presentación que se tenía a la vista: si ya es otra, la base no los toma", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  assert.equal((datos.match(/p_presentacion: material\.presentacion_id \?\? null/g) || []).length, 3, "las tres llamadas dicen sobre cuál es");
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql").replace(/--.*$/gm, "");
  for (const funcion of ["material_responder", "material_pedido_al_cliente", "material_adjuntar"]) {
    const desde = sql.indexOf(`create or replace function public.${funcion}(`);
    const cuerpo = sql.slice(desde, sql.indexOf("$$;", desde));
    assert.match(cuerpo, /p_presentacion\s+bigint\s+default null\s*\)/, `${funcion}: es el último dato, y el servidor puede no mandarlo`);
    assert.match(cuerpo, /perform public\.material_misma_presentacion\(m\.presentacion_id, p_presentacion\);/, funcion);
    // Se comprueba antes de escribir nada.
    assert.ok(cuerpo.indexOf("perform public.material_misma_presentacion(") < cuerpo.search(/\n\s*(update|insert into) public\./), `${funcion}: antes de cambiar nada`);
  }
  const misma = sql.slice(sql.indexOf("create or replace function public.material_misma_presentacion("));
  const cuerpo = misma.slice(0, misma.indexOf("$$;"));
  // Desde la app hay que decir cuál: una pantalla vieja que no lo dice no entra. El servidor puede no decirlo.
  assert.match(cuerpo, /if p_vista is null then\s+if public\.material_desde_la_app\(\) then\s+raise exception 'Falta decir sobre qué presentación es\. Cerrá el material y volvé a abrirlo\.';\s+end if;\s+return;/);
  assert.match(cuerpo, /if p_vista is distinct from p_vigente then\s+raise exception 'El material se presentó de nuevo mientras lo tenías abierto: lo que estabas viendo ya no es lo que vale\. Miralo de nuevo antes de seguir\.';/);
  // Presentar no la pide: presentar de nuevo es, justamente, dejar atrás la anterior.
  const presentar = sql.slice(sql.indexOf("create or replace function public.material_presentar("));
  assert.doesNotMatch(presentar.slice(0, presentar.indexOf("$$;")), /p_presentacion|material_misma_presentacion/);
});

test("firma la persona de la sesión: desde la app, una sesión que no dice quién es no firma con lo que manda la pantalla", () => {
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql").replace(/--.*$/gm, "");
  const firma = sql.slice(sql.indexOf("create or replace function public.material_firma("));
  const cuerpo = firma.slice(0, firma.indexOf("$$;"));
  assert.match(cuerpo, /if public\.material_desde_la_app\(\) then\s+yo := public\.usuario_foreman\(\);\s+select u\.id, u\.nombre into id, nombre from public\.usuarios u where u\.id = yo and u\.activo is not false;\s+if not found then\s+raise exception 'No se pudo saber quién sos por tu sesión: salí y volvé a entrar con tu PIN\.';/);
  // Lo que manda la pantalla vale solo fuera de la app: el servidor, que firma por quien corresponde.
  assert.match(cuerpo, /else\s+id := p_autor_id;\s+nombre := nullif\(btrim\(coalesce\(p_autor_nombre, ''\)\), ''\);\s+end if;/);
  assert.doesNotMatch(cuerpo, /coalesce\(u\.id, p_autor_id\)/, "desde la app nunca se cae en lo que diga la pantalla");
  assert.match(cuerpo, /select u\.id, u\.nombre into/, "del equipo, solo el número y el nombre: nunca el PIN");
});

test("la base no guarda una cantidad ni una respuesta a medias", () => {
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql").replace(/--.*$/gm, "");
  // Con un dato vacío, «in (…)» no da ni sí ni no, y la regla lo dejaba pasar: por eso se pide que no esté vacío.
  assert.match(sql, /cantidad_final is not null and cantidad_final > 0\s+and length\(btrim\(coalesce\(cantidad_unidad, ''\)\)\) between 1 and 20\s+and cantidad_origen is not null and cantidad_origen in \('mano', 'plano', 'revit'\)/);
  assert.match(sql, /respuesta is not null and respuesta in \('aprobado', 'aprobado_con_observaciones', 'reenviar', 'rechazado'\)/);
  assert.match(sql, /and respuesta_por_donde is not null and respuesta_por_donde in \('foreman', 'whatsapp', 'telefono', 'correo', 'obra', 'reunion', 'otro'\)/);
  // El número del material no se corta al pasar de 999.
  assert.match(sql, /'-MAT-' \|\| lpad\(n::text, greatest\(3, length\(n::text\)\), '0'\)/);
  assert.doesNotMatch(sql, /lpad\(n::text, 3, '0'\)/);
});

test("la nota de dónde sale la cantidad no se guarda sola, y se dice", () => {
  assert.equal(notaSinCantidad({ cantidad: "", unidad: "m²", nota: "Medida en obra." }), true);
  assert.equal(notaSinCantidad({ cantidad: "  ", unidad: "", nota: "Del plano A-201" }), true);
  assert.equal(notaSinCantidad({ cantidad: "27,2", unidad: "m²", nota: "Medida en obra." }), false);
  assert.equal(notaSinCantidad({ cantidad: "", unidad: "m²", nota: "   " }), false);
  assert.equal(notaSinCantidad(), false);
  const cantidad = leer("../src/modules/materiales/CantidadFinal.jsx");
  assert.match(cantidad, /const faltaLaCantidad = notaSinCantidad\(f\);/);
  assert.match(cantidad, /: faltaLaCantidad \? "falta la cantidad: la nota sola no se guarda"/);
});

test("los rubros que van a la base son números de verdad y sin repetir", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  assert.match(datos, /const idsDeRubros = lista => \[\.\.\.new Set\(\(lista \|\| \[\]\)\.map\(Number\)\.filter\(n => Number\.isFinite\(n\) && n > 0\)\)\];/);
  assert.equal((datos.match(/p_rubros: idsDeRubros\(rubros\)/g) || []).length, 2, "al anotarlo y al cambiarle los rubros");
  // Y la base saca los vacíos antes de comparar: con uno adentro, «está en la lista» no da ni sí ni no.
  const sql = leer("../supabase/migrations/519_aprobacion_de_materiales.sql").replace(/--.*$/gm, "");
  assert.equal((sql.match(/pedidos bigint\[\] := array\(select distinct x from unnest\(coalesce\(p_rubros, '\{\}'::bigint\[\]\)\) x where x is not null\);/g) || []).length, 2);
});

test("un presupuesto que no se pudo leer no es un proyecto sin presupuesto: se dice, y no se suelta lo elegido", () => {
  const datos = leer("../src/modules/materiales/datos.js");
  assert.match(datos, /const delPresupuesto = r\.error \? \[\] : \(r\.data \|\| \[\]\)\.filter\(rubro => !rubro\.anulado_por_oc\);/);
  // Se elige entre los que el control muestra; la cantidad del presupuesto se lee también de los que esconde por
  // estar en $0, que siguen en el presupuesto: no se dice de ellos «ya no está».
  assert.match(datos, /rubros: delPresupuesto\.filter\(rubro => !rubro\.oculto\),\s+rubrosDeReferencia: delPresupuesto,\s+sinPresupuesto: !!r\.error,/);
  const ficha = leer("../src/modules/materiales/FichaDeMaterial.jsx");
  assert.match(ficha, /const referencia = referenciaDe\(rubros, delProyecto\?\.rubrosDeReferencia \|\| rubrosDeLaObra\);/);
  assert.match(ficha, /conPresupuesto=\{!!delProyecto && obraId != null && !sinLeerElPresupuesto\} sinLeer=\{sinLeerElPresupuesto\}/);
  const escondido = referenciaDe([{ obra_rubro_id: 801, rubro_numero: "8.01", rubro_nombre: "Porcelanato de piso", rubro_unidad: "m2" }], [{ id: 801, numero: "8.01", descripcion: "Porcelanato de piso", unidad: "m2", cantidad: 18.4, oculto: true }]);
  assert.equal(escondido.rubros[0].esta, true, "el escondido del control sigue en el presupuesto");
  const cantidad = leer("../src/modules/materiales/CantidadFinal.jsx");
  assert.match(cantidad, /\{sinLeer && !!referencia\.rubros\.length && <div role="status" className="presupuesto-sin-leer"[^>]*>No se pudo leer el presupuesto: por ahora no se muestra su cantidad\./);
  const nuevo = leer("../src/modules/materiales/MaterialNuevo.jsx");
  assert.match(nuevo, /rubros: d\.sinPresupuesto \? x\.rubros : x\.rubros\.filter\(id => d\.rubros\.some\(r => String\(r\.id\) === String\(id\)\)\),/, "los rubros del borrador no se sueltan sin saber");
  assert.match(nuevo, /datos\.sinPresupuesto \? <span role="status"[^>]*>No se pudo leer el presupuesto de este proyecto\./);
});

test("descartar lo que se iba a presentar pregunta solo si hay algo que perder", () => {
  const base = borradorDesde(material(), { marca: "Graiman", modelo: "Beige 60×60", muestra: false }, HOY);
  assert.equal(tocoLaPresentacion(base, base), false);
  assert.equal(tocoLaPresentacion({ ...base, marca: " Graiman " }, base), false, "un espacio no es un cambio");
  assert.equal(tocoLaPresentacion({ ...base, nota: "Otro color." }, base), true);
  assert.equal(tocoLaPresentacion({ ...base, modelo: "Gris mate 60×60" }, base), true);
  assert.equal(tocoLaPresentacion({ ...base, muestra: true }, base), true);
  assert.equal(tocoLaPresentacion({ ...base, avisar: true }, base), true);
  assert.equal(tocoLaPresentacion({ ...base, para: "otra", paraNombre: "Arq. Paz" }, base), true);
  // La fecha propuesta cambia sola de un día para el otro: cuenta solo si la tocó la persona.
  assert.equal(tocoLaPresentacion({ ...base, fecha: "2027-01-10", fechaTocada: false }, base), false);
  assert.equal(tocoLaPresentacion({ ...base, fecha: "2027-01-10", fechaTocada: true }, base), true);
  assert.equal(tocoLaPresentacion(null, base), false);
  assert.equal(tocoLaPresentacion(base, null), false);
});
