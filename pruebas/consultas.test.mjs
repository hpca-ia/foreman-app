// Las consultas al diseñador (RFI), módulo 3 del CDE.
//
// Hernán, 12/12/2026: «Consultas al diseñador (RFIs): pregunta, documento o
// rubro, responsable (puede ser externo), plazo, respuesta oficial e impacto
// estimado en costo y plazo», y «Ok» al diseño (docs/cde-diagnostico.md, 16).
//
// Una consulta mal fechada no se reclama a tiempo, y una respuesta que nadie
// sabe quién dio no sirve para decidir. Por eso estas reglas no se dejan a ojo.
//
// DÓNDE SE VEN. Hernán, 13/12/2026: «Consultas y observaciones son distintos??
// Podrían se rio mismo no?» (¿podrían ser lo mismo?). Se le dibujaron tres
// maneras y el 14/12 eligió «La A»: Consultas va adentro de Observaciones,
// como una pestaña más de cada proyecto, sin entrada propia en el menú; desde
// una observación se le consulta al diseñador, y cada una muestra a la otra.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ESTADOS, estadoDice, hoyEn, sumarDias, diasEntre, esFinDeSemana, diasHabilesDespues, fechaPropuesta, DIAS_PARA_RESPONDER, esFecha, fechaCorta, fechaYHora, plazoDe,
  comoLlegoLaRespuesta, quienLaTiene, laTieneDice, laTengoYo, esMia, lasQueMeEsperan, FICHAS, cuentaDeFichas, filtrarConsultas, enOrden, sobreQue,
  MODOS, LO_ESCRITO_VACIO, claveDeLoEscrito, loEscritoLimpio, seAnotaDeOtro, alEmpezarADecir, porQueNoSeDice, paraDecir,
  SI_NO, costoDice, plazoDice, impactoDice, hayImpactoAnotado, montoDeTexto, diasDeTexto, impactoDeConsulta, impactoParaGuardar, cambioElImpacto,
  POR_DONDE, MEDIOS, firmaDelMensaje, hiloDe, archivosDeLaPregunta, movimientoDice,
  BORRADOR_VACIO, claveDelBorrador, borradorLimpio, hayBorrador, borradorAlAbrir, pedidoDesdeObservacion, aQuienDe, porQueNoSePregunta, avisosAlPreguntar, quePuedeHacer,
  cuantasPorProyecto, teEsperanDice, enLaObservacionDice,
  TOPE_DE_ARCHIVO_MB, porQueNoSube, carpetaDe, rutaDelArchivo, esImagen, constanciaDeConsulta,
} from "../src/modules/consultas/reglas.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const HOY = "2026-12-14"; // lunes
const consulta = (extra = {}) => ({ id: 7, lead_id: 40, numero: 3, codigo: "RBG-CON-003", asunto: "Diámetro del acero", pregunta: "¿Va de 12 o de 14?",
  responsable_id: 5, acceso_id: null, responsable_nombre: "Luis Andrade", responsable_empresa: null, fecha_limite: "2026-12-17", estado: "abierta",
  aclaracion_pendiente: false, respuesta_id: null, costo: "no_se_sabe", costo_monto: null, plazo: "no_se_sabe", plazo_dias: null, impacto_nota: null,
  creado_por: 1, creado_nombre: "Hernán Cueva", created_at: "2026-12-12T15:00:00Z", ...extra });

// ── Las fechas ──

test("la fecha se propone a 3 días hábiles: no cuenta sábado ni domingo", () => {
  assert.equal(DIAS_PARA_RESPONDER, 3);
  assert.equal(fechaPropuesta("2026-12-14"), "2026-12-17", "lunes → jueves");
  assert.equal(fechaPropuesta("2026-12-16"), "2026-12-21", "miércoles → lunes: salta el fin de semana");
  assert.equal(fechaPropuesta("2026-12-18"), "2026-12-23", "viernes → miércoles");
  assert.equal(fechaPropuesta("2026-12-19"), "2026-12-23", "sábado → miércoles");
  assert.equal(fechaPropuesta("2026-12-20"), "2026-12-23", "domingo → miércoles");
  assert.equal(fechaPropuesta("2026-12-30"), "2027-01-04", "pasa de año");
  assert.equal(diasHabilesDespues("2026-12-14", 0), "2026-12-14");
  assert.equal(diasHabilesDespues("2026-12-14", 5), "2026-12-21", "una semana hábil");
  assert.ok(!esFinDeSemana(fechaPropuesta("2026-12-17")), "nunca propone un sábado o un domingo");
});

test("los días se cuentan por fecha, sin que la hora del aparato los corra", () => {
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(sumarDias("2027-03-01", -1), "2027-02-28");
  assert.equal(diasEntre("2026-12-14", "2026-12-17"), 3);
  assert.equal(diasEntre("2026-12-17", "2026-12-14"), -3);
  assert.equal(diasEntre("2026-12-14", "2026-12-14"), 0);
  assert.deepEqual(["2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21"].map(esFinDeSemana), [false, true, true, false]);
  // Las 22:30 del 11 en Ecuador ya son el 12 en la hora universal: hoy es el 11.
  assert.equal(hoyEn(new Date("2026-12-12T03:30:00Z")), "2026-12-11");
  assert.equal(hoyEn(new Date("2026-12-12T05:00:00Z")), "2026-12-12");
  assert.deepEqual(["2026-12-17", "2026-02-30", "17/12/2026", "", null, "2026-12-17T10:00"].map(esFecha), [true, false, false, false, false, false]);
});

test("las fechas se dicen cortas, y con el año si no es este", () => {
  assert.equal(fechaCorta("2026-12-17", HOY), "17 dic");
  assert.equal(fechaCorta("2027-01-04", HOY), "4 ene 2027");
  assert.equal(fechaCorta("2026-12-17"), "17 dic 2026", "sin saber qué día es hoy, va el año");
  assert.equal(fechaCorta(""), "");
  assert.equal(fechaYHora("2026-12-11T21:40:00Z"), "11 dic 2026, 16:40", "en la hora de Ecuador");
  assert.equal(fechaYHora("2026-12-12T03:30:00Z"), "11 dic 2026, 22:30");
  assert.equal(fechaYHora("2026-12-12T05:00:00Z"), "12 dic 2026, 00:00");
  assert.equal(fechaYHora(null), "");
  assert.equal(fechaYHora("no es una fecha"), "");
});

test("«vencida» no es un estado: es una abierta con la fecha pasada", () => {
  assert.deepEqual(Object.keys(ESTADOS), ["abierta", "respondida", "cerrada", "anulada"]);
  assert.equal(estadoDice("respondida"), "Respondida");
  assert.deepEqual(plazoDe(consulta({ fecha_limite: "2026-12-12" }), HOY), { vencida: true, dias: -2, dice: "Vencida hace 2 días", tono: "vencida" });
  assert.equal(plazoDe(consulta({ fecha_limite: "2026-12-13" }), HOY).dice, "Vencida hace 1 día");
  assert.deepEqual(plazoDe(consulta({ fecha_limite: HOY }), HOY), { vencida: false, dias: 0, dice: "Vence hoy", tono: "pronto" });
  assert.equal(plazoDe(consulta({ fecha_limite: "2026-12-15" }), HOY).dice, "Vence mañana");
  assert.deepEqual(plazoDe(consulta({ fecha_limite: "2026-12-17" }), HOY), { vencida: false, dias: 3, dice: "17 dic · en 3 días", tono: "" });
  // Con respuesta, cerrada o anulada ya no espera a nadie: no vence.
  for (const estado of ["respondida", "cerrada", "anulada"]) {
    const p = plazoDe(consulta({ estado, fecha_limite: "2026-12-01" }), HOY);
    assert.equal(p.vencida, false, estado);
    assert.equal(p.dice, "1 dic", estado);
  }
  assert.deepEqual(plazoDe(consulta({ fecha_limite: null }), HOY), { vencida: false, dias: null, dice: "", tono: "" });
});

test("la respuesta llegó a tiempo o tarde según el día en que la consulta dejó de esperar", () => {
  assert.equal(comoLlegoLaRespuesta(consulta()), null, "sin respuesta no hay nada que decir");
  assert.deepEqual(comoLlegoLaRespuesta(consulta({ estado: "respondida", fecha_limite: "2026-12-17", respondida_at: "2026-12-16T15:00:00Z" })), { dia: "2026-12-16", tarde: false, dice: "a tiempo" });
  // El mismo día de la fecha, hasta la medianoche de Ecuador, es a tiempo.
  assert.equal(comoLlegoLaRespuesta(consulta({ fecha_limite: "2026-12-17", respondida_at: "2026-12-18T04:59:00Z" })).dice, "a tiempo");
  assert.deepEqual(comoLlegoLaRespuesta(consulta({ fecha_limite: "2026-12-17", respondida_at: "2026-12-18T05:01:00Z" })), { dia: "2026-12-18", tarde: true, dice: "1 día tarde" });
  assert.equal(comoLlegoLaRespuesta(consulta({ fecha_limite: "2026-12-17", respondida_at: "2026-12-21T15:00:00Z" })).dice, "4 días tarde");
  assert.equal(comoLlegoLaRespuesta(consulta({ fecha_limite: null, respondida_at: "2026-12-21T15:00:00Z" })), null);
});

// ── Quién la tiene ──

test("abierta la tiene a quien se le preguntó; si pidió una aclaración, quien preguntó; respondida, quien preguntó", () => {
  assert.deepEqual(quienLaTiene(consulta()), { rol: "responsable", nombre: "Luis Andrade", falta: "falta que responda" });
  assert.deepEqual(quienLaTiene(consulta({ aclaracion_pendiente: true })), { rol: "pregunto", nombre: "Hernán Cueva", falta: "falta que aclare lo que le pidieron" });
  assert.deepEqual(quienLaTiene(consulta({ estado: "respondida", respuesta_id: 9 })), { rol: "pregunto", nombre: "Hernán Cueva", falta: "falta que la lea y la cierre" });
  assert.equal(quienLaTiene(consulta({ estado: "cerrada" })).rol, "nadie");
  assert.equal(quienLaTiene(consulta({ estado: "anulada" })).rol, "nadie");
  assert.equal(quienLaTiene(consulta({ estado: "respondida", creado_nombre: null })).nombre, "Quien preguntó");
});

test("el número del menú cuenta lo que espera algo de quien mira, y nada más", () => {
  const abierta = consulta(), aclarar = consulta({ id: 8, aclaracion_pendiente: true }), respondida = consulta({ id: 9, estado: "respondida", respuesta_id: 3 });
  const cerrada = consulta({ id: 10, estado: "cerrada" }), aUnExterno = consulta({ id: 11, responsable_id: null, acceso_id: 4 });
  // 5 es a quien se le preguntó; 1 es quien preguntó.
  assert.deepEqual([abierta, aclarar, respondida, cerrada, aUnExterno].map(c => laTengoYo(c, 5)), [true, false, false, false, false]);
  assert.deepEqual([abierta, aclarar, respondida, cerrada, aUnExterno].map(c => laTengoYo(c, 1)), [false, true, true, false, false]);
  assert.deepEqual(lasQueMeEsperan([abierta, aclarar, respondida, cerrada], 1).map(c => c.id), [8, 9]);
  assert.equal(laTengoYo(abierta, "5"), true, "el número de la persona puede venir como texto");
  assert.equal(laTengoYo(aUnExterno, null), false, "sin persona no espera a nadie de adentro");
  assert.equal(laTengoYo(aUnExterno, undefined), false);
  // «Solo las mías»: las que pregunté o las que me preguntaron, estén como estén.
  assert.deepEqual([abierta, cerrada, aUnExterno].map(c => esMia(c, 5)), [true, true, false]);
  assert.equal(esMia(aUnExterno, 1), true);
  assert.equal(esMia(abierta, 99), false);
});

test("quién la tiene se le dice a quien mira: «Vos» cuando le toca, y de un externo, su empresa", () => {
  const abierta = consulta(), aclarar = consulta({ aclaracion_pendiente: true }), respondida = consulta({ estado: "respondida", respuesta_id: 3 });
  // 5 es a quien se le preguntó; 1 es quien preguntó; 9 mira de afuera.
  assert.deepEqual(laTieneDice(abierta, 5), { nombre: "Vos", nota: "te la preguntó Hernán Cueva", yo: true });
  assert.deepEqual(laTieneDice(abierta, 9), { nombre: "Luis Andrade", nota: "falta que responda", yo: false });
  assert.deepEqual(laTieneDice(aclarar, 1), { nombre: "Vos", nota: "te pidieron una aclaración", yo: true });
  assert.deepEqual(laTieneDice(aclarar, 5), { nombre: "Hernán Cueva", nota: "falta que aclare lo que le pidieron", yo: false });
  assert.deepEqual(laTieneDice(respondida, 1), { nombre: "Vos", nota: "te falta leerla y cerrarla", yo: true });
  assert.deepEqual(laTieneDice(respondida, 9), { nombre: "Hernán Cueva", nota: "falta que la lea y la cierre", yo: false });
  const aUnExterno = consulta({ responsable_id: null, acceso_id: 4, responsable_nombre: "Ing. Pérez", responsable_empresa: "Estructuras S.A." });
  assert.deepEqual(laTieneDice(aUnExterno, 1), { nombre: "Ing. Pérez", nota: "externo · Estructuras S.A.", yo: false });
  assert.deepEqual(laTieneDice(consulta({ responsable_id: null, responsable_nombre: "Arq. Vera" }), 1), { nombre: "Arq. Vera", nota: "externo", yo: false });
  assert.deepEqual(laTieneDice(consulta({ estado: "cerrada" }), 1), { nombre: "", nota: "", yo: false });
  assert.deepEqual(laTieneDice(null, 1), { nombre: "", nota: "", yo: false });
});

test("sobre qué es la consulta sale de lo copiado al preguntar", () => {
  assert.deepEqual(sobreQue(consulta()), { documento: "", rubro: "", observacion: "" });
  assert.deepEqual(sobreQue(consulta({ documento_codigo: "RBG-EST-203", documento_titulo: "Losa nivel 2", documento_revision: "B", rubro_numero: "7.02", rubro_nombre: "Tablero de distribución" })),
    { documento: "RBG-EST-203 · Losa nivel 2 · rev. B", rubro: "7.02 · Tablero de distribución", observacion: "" });
  assert.deepEqual(sobreQue(consulta({ documento_codigo: "RBG-EST-203", rubro_nombre: "Acero" })), { documento: "RBG-EST-203", rubro: "Acero", observacion: "" });
  // El documento se borró: la consulta sigue diciendo sobre cuál era.
  assert.equal(sobreQue(consulta({ documento_id: null, documento_codigo: "RBG-EST-203", documento_titulo: "Losa", documento_revision: "0" })).documento, "RBG-EST-203 · Losa · rev. 0");
  // De qué observación salió; y si la observación se borró, lo sigue diciendo por el título copiado.
  assert.equal(sobreQue(consulta({ observacion_id: 45, observacion_titulo: "  Fisura en la losa del 2° piso " })).observacion, "Fisura en la losa del 2° piso");
  assert.equal(sobreQue(consulta({ observacion_id: null, observacion_titulo: "Fisura en la losa" })).observacion, "Fisura en la losa");
  assert.deepEqual(sobreQue(null), { documento: "", rubro: "", observacion: "" });
});

// ── Consultas adentro de Observaciones ──

test("la lista de proyectos de Observaciones dice cuántas consultas esperan en cada uno", () => {
  // Las que esperan algo de quien mira (5): dos en el proyecto 40 y una en el 41.
  const esperan = lasQueMeEsperan([consulta({ id: 1 }), consulta({ id: 2 }), consulta({ id: 3, lead_id: 41 }), consulta({ id: 4, lead_id: 41, estado: "cerrada" }), consulta({ id: 5, lead_id: 42, responsable_id: 9 })], 5);
  assert.deepEqual(cuantasPorProyecto(esperan), { 40: 2, 41: 1 });
  assert.deepEqual(cuantasPorProyecto([]), {});
  assert.deepEqual(cuantasPorProyecto([{ id: 1 }, null, { id: 2, lead_id: null }]), {}, "una sin proyecto no se cuenta en ninguno");
  assert.equal(teEsperanDice(1), "1 consulta te espera");
  assert.equal(teEsperanDice(3), "3 consultas te esperan");
  assert.equal(teEsperanDice(0), "", "con cero no dice nada: el proyecto queda con su nombre solo");
  assert.equal(teEsperanDice(undefined), "");
});

test("una observación dice, sin abrirla, si se le consultó al diseñador y si ya respondió", () => {
  assert.equal(enLaObservacionDice([]), null);
  assert.equal(enLaObservacionDice(undefined), null);
  assert.deepEqual(enLaObservacionDice([consulta()]), { dice: "Consultada", tono: "espera", pista: "Se le consultó al diseñador y todavía no respondió" });
  assert.equal(enLaObservacionDice([consulta({ estado: "respondida" })]).dice, "Con respuesta");
  assert.equal(enLaObservacionDice([consulta({ estado: "respondida" })]).tono, "respondida");
  // Con una que todavía espera, eso es lo que hay que saber, aunque otra ya tenga respuesta.
  assert.equal(enLaObservacionDice([consulta({ estado: "respondida" }), consulta({ id: 8 })]).dice, "Consultada");
  // Cerradas o anuladas: ya no hay nada esperando. Se ven al abrir la observación.
  assert.equal(enLaObservacionDice([consulta({ estado: "cerrada" }), consulta({ estado: "anulada" })]), null);
});

test("«Consultar al diseñador» arma la consulta con la observación, su proyecto y —si está en un plano— su plano", () => {
  const obs = { id: 45, lead_id: 40, titulo: "  Fisura en la losa del 2° piso ", detalle: "Eje 3, de lado a lado", ubicacion: "Losa N+3,20" };
  assert.deepEqual(pedidoDesdeObservacion(obs), { leadId: "40", fijo: true, observacionId: "45", observacionTitulo: "Fisura en la losa del 2° piso", asunto: "Fisura en la losa del 2° piso" });
  assert.deepEqual(pedidoDesdeObservacion(obs, 77), { leadId: "40", fijo: true, observacionId: "45", observacionTitulo: "Fisura en la losa del 2° piso", asunto: "Fisura en la losa del 2° piso", documentoId: "77" });
  // El detalle de la observación no se copia a la pregunta: la pregunta la escribe quien consulta.
  assert.equal("pregunta" in pedidoDesdeObservacion(obs), false);
  assert.equal(pedidoDesdeObservacion({ id: 1, lead_id: 2, titulo: "T".repeat(400) }).asunto.length, 200, "el asunto tiene su tope");
  assert.equal(pedidoDesdeObservacion({ id: 1, lead_id: 2, titulo: "T".repeat(400) }).observacionTitulo.length, 300);
});

test("al abrir «Nueva consulta», lo escrito se acomoda a lo pedido y nunca se pisa", () => {
  const pedida = pedidoDesdeObservacion({ id: 45, lead_id: 40, titulo: "Fisura en la losa" }, 77);
  // Sin nada escrito: nace con el proyecto, la observación, su plano y el título de asunto.
  const nueva = borradorAlAbrir(null, pedida);
  assert.equal(nueva.recuperado, false);
  assert.deepEqual(nueva.b, { ...BORRADOR_VACIO, leadId: "40", observacionId: "45", observacionTitulo: "Fisura en la losa", documentoId: "77", asunto: "Fisura en la losa" });
  assert.notEqual(nueva.b, BORRADOR_VACIO, "no toca el vacío de todos");
  assert.deepEqual(borradorAlAbrir(null, null).b, BORRADOR_VACIO);

  // Con algo a medio escribir en el mismo proyecto: se recupera, el asunto escrito queda y la observación es la pedida.
  const escrito = { ...BORRADOR_VACIO, leadId: "40", asunto: "Mi asunto", pregunta: "¿Se pica?", rubroId: "9", para: "x:4", observacionId: "12", observacionTitulo: "Otra" };
  const mismo = borradorAlAbrir(escrito, pedida);
  assert.equal(mismo.recuperado, true);
  assert.equal(mismo.b.asunto, "Mi asunto", "lo escrito no se pisa con el título de la observación");
  assert.equal(mismo.b.pregunta, "¿Se pica?");
  assert.deepEqual([mismo.b.observacionId, mismo.b.observacionTitulo, mismo.b.documentoId, mismo.b.rubroId, mismo.b.para], ["45", "Fisura en la losa", "77", "9", "x:4"]);

  // Lo a medio escribir era de OTRO proyecto: pasa a este y se suelta lo que era de aquel.
  const deOtro = borradorAlAbrir({ ...escrito, leadId: "41", documentoId: "3" }, { leadId: "40", fijo: true });
  assert.deepEqual([deOtro.b.leadId, deOtro.b.documentoId, deOtro.b.rubroId, deOtro.b.observacionId, deOtro.b.observacionTitulo, deOtro.b.para], ["40", "", "", "", "", ""]);
  assert.equal(deOtro.b.pregunta, "¿Se pica?", "lo escrito sigue");
  // A alguien del equipo se le puede preguntar en cualquier proyecto: no se suelta.
  assert.equal(borradorAlAbrir({ ...escrito, leadId: "41", para: "u:5" }, { leadId: "40", fijo: true }).b.para, "u:5");
  // Adentro del mismo proyecto, «Nueva consulta» deja todo como estaba.
  assert.deepEqual(borradorAlAbrir(escrito, { leadId: "40", fijo: true }).b, escrito);

  // Desde un documento (Documentos → «Consultar sobre este documento»): como siempre.
  const desdeDocumento = borradorAlAbrir({ ...escrito, leadId: "41" }, { leadId: "40", documentoId: "88" });
  assert.deepEqual([desdeDocumento.b.leadId, desdeDocumento.b.documentoId, desdeDocumento.b.rubroId, desdeDocumento.b.observacionId], ["40", "88", "", ""]);
  // En la lista de todos los proyectos, el que se estaba mirando vale solo si lo escrito no tiene uno.
  assert.equal(borradorAlAbrir(escrito, { leadId: "41" }).b.leadId, "40");
  assert.equal(borradorAlAbrir(null, { leadId: "41" }).b.leadId, "41");
  assert.equal(borradorAlAbrir(null, { leadId: "" }, { unicoProyecto: 7 }).b.leadId, "7", "con un solo proyecto, es ese");
  assert.equal(borradorAlAbrir(null, { leadId: "" }).b.leadId, "");
});

// ── La lista ──

test("las fichas cuentan cada una lo suyo, y cuántas de las que esperan están vencidas", () => {
  const lista = [
    consulta({ id: 1, fecha_limite: "2026-12-10" }), consulta({ id: 2, fecha_limite: "2026-12-20" }), consulta({ id: 3, fecha_limite: HOY }),
    consulta({ id: 4, estado: "respondida", respuesta_id: 1, fecha_limite: "2026-12-01" }),
    consulta({ id: 5, estado: "cerrada", respuesta_id: 1 }), consulta({ id: 6, estado: "cerrada", respuesta_id: 1 }),
    consulta({ id: 7, estado: "anulada" }),
  ];
  assert.deepEqual(cuentaDeFichas(lista, HOY), { todas: 7, esperan: 3, vencidas: 1, por_cerrar: 1, cerradas: 2, anuladas: 1 });
  assert.deepEqual(FICHAS.map(f => f.id), ["todas", "esperan", "por_cerrar", "cerradas"]);
  assert.deepEqual(filtrarConsultas(lista, { ficha: "esperan" }).map(c => c.id), [1, 2, 3]);
  assert.deepEqual(filtrarConsultas(lista, { ficha: "por_cerrar" }).map(c => c.id), [4]);
  assert.deepEqual(filtrarConsultas(lista, { ficha: "cerradas" }).map(c => c.id), [5, 6]);
  assert.equal(filtrarConsultas(lista, { ficha: "todas" }).length, 7, "«Todas» trae también la anulada: no parece que falta un número");
  assert.equal(filtrarConsultas(lista, { ficha: "una que no existe" }).length, 7);
});

test("la lista se filtra por proyecto, por «solo las mías» y por lo que se escribe, sin tildes y en cualquier orden", () => {
  const lista = [
    consulta({ id: 1, lead_id: 40, asunto: "Diámetro del acero en la losa", documento_codigo: "RBG-EST-203" }),
    consulta({ id: 2, lead_id: 41, codigo: "DAG-CON-002", asunto: "Altura del antepecho", responsable_id: null, acceso_id: 3, responsable_nombre: "Ing. Pérez", responsable_empresa: "Estructuras S.A.", creado_por: 5 }),
    consulta({ id: 3, lead_id: 40, asunto: "Color de la fachada", creado_por: 9, responsable_id: 9, rubro_nombre: "Pintura de caucho" }),
  ];
  const nombres = { 40: "Residencia Banderas", 41: "Casa Dagye" };
  assert.deepEqual(filtrarConsultas(lista, { leadId: 41 }).map(c => c.id), [2]);
  assert.deepEqual(filtrarConsultas(lista, { leadId: "40" }).map(c => c.id), [1, 3]);
  assert.deepEqual(filtrarConsultas(lista, { soloMias: true, usuarioId: 5 }).map(c => c.id), [1, 2]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "diametro" }).map(c => c.id), [1]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "losa ACERO" }).map(c => c.id), [1]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "est-203" }).map(c => c.id), [1]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "perez" }).map(c => c.id), [2]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "estructuras" }).map(c => c.id), [2]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "caucho" }).map(c => c.id), [3]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "dagye", nombres }).map(c => c.id), [2], "también por el nombre del proyecto");
  assert.deepEqual(filtrarConsultas(lista, { busca: "con-003" }).map(c => c.id), [1, 3]);
  assert.deepEqual(filtrarConsultas(lista, { busca: "no existe" }), []);
  // Y por la observación de la que salió.
  assert.deepEqual(filtrarConsultas([...lista, consulta({ id: 4, asunto: "¿Se pica?", observacion_titulo: "Fisura en la losa del 2° piso" })], { busca: "fisura piso" }).map(c => c.id), [4]);
});

test("las que esperan respuesta van por fecha, la más atrasada primero; las demás, la más nueva primero", () => {
  const lista = [
    consulta({ id: 1, created_at: "2026-12-01T10:00:00Z", fecha_limite: "2026-12-20" }),
    consulta({ id: 2, created_at: "2026-12-05T10:00:00Z", fecha_limite: "2026-12-08" }),
    consulta({ id: 3, created_at: "2026-12-09T10:00:00Z", fecha_limite: "2026-12-15" }),
    consulta({ id: 4, created_at: "2026-12-09T10:00:00Z", fecha_limite: "2026-12-15" }),
  ];
  assert.deepEqual(enOrden(lista, "esperan").map(c => c.id), [2, 4, 3, 1]);
  assert.deepEqual(enOrden(lista, "todas").map(c => c.id), [4, 3, 2, 1]);
  assert.deepEqual(enOrden(lista).map(c => c.id), [4, 3, 2, 1]);
  assert.deepEqual(lista.map(c => c.id), [1, 2, 3, 4], "no desordena la lista que recibe");
});

// ── El impacto ──

test("el impacto se dice con las palabras de quien lo anotó: sube o baja, suma o resta", () => {
  assert.deepEqual(Object.keys(SI_NO), ["no", "si", "no_se_sabe"]);
  assert.equal(costoDice("no"), "No cambia");
  assert.equal(costoDice("no_se_sabe"), "Todavía no se sabe");
  assert.equal(costoDice("si", 1250), "Sube $1.250,00");
  assert.equal(costoDice("si", -300.5), "Baja $300,50");
  assert.equal(costoDice("si", null), "Cambia; falta estimar cuánto");
  assert.equal(costoDice("si", "1250.46"), "Sube $1.250,46", "de la base el monto llega como texto");
  assert.equal(plazoDice("no"), "No cambia");
  assert.equal(plazoDice("si", 3), "Suma 3 días");
  assert.equal(plazoDice("si", -1), "Resta 1 día");
  assert.equal(plazoDice("si", 0), "Cambia; falta estimar cuánto");
  assert.equal(plazoDice(undefined), "Todavía no se sabe");
  assert.equal(impactoDice(consulta()), "Impacto: todavía no se sabe");
  assert.equal(impactoDice(consulta({ costo: "si", costo_monto: 1250, plazo: "no" })), "Costo: sube $1.250,00 · Plazo: no cambia");
  assert.equal(impactoDice(consulta({ costo: "no", plazo: "no_se_sabe" })), "Costo: no cambia · Plazo: todavía no se sabe");
  assert.equal(hayImpactoAnotado(consulta()), false);
  assert.equal(hayImpactoAnotado(consulta({ plazo: "no" })), true);
});

test("el monto se lee como lo escribe una persona, y nunca se inventa", () => {
  assert.equal(montoDeTexto("1250"), 1250);
  assert.equal(montoDeTexto("1250,50"), 1250.5);
  assert.equal(montoDeTexto("1.250,50"), 1250.5);
  assert.equal(montoDeTexto("1,250.50"), 1250.5);
  assert.equal(montoDeTexto("1.250"), 1250, "un punto y tres cifras son miles: un impacto con tres decimales no existe");
  assert.equal(montoDeTexto("1,250"), 1250);
  assert.equal(montoDeTexto("12.5"), 12.5);
  assert.equal(montoDeTexto("12,5"), 12.5);
  assert.equal(montoDeTexto("1.234.567"), 1234567);
  assert.equal(montoDeTexto("$ 1.250,00"), 1250);
  assert.equal(montoDeTexto("-300"), 300, "el signo no se escribe: se elige «sube» o «baja»");
  assert.equal(montoDeTexto("0,999"), 1, "se redondea al centavo");
  assert.equal(montoDeTexto("0.500"), 0.5, "con un cero adelante no son miles");
  assert.equal(montoDeTexto("1250.500"), 1250.5, "con cuatro cifras adelante tampoco");
  assert.equal(montoDeTexto("12.500"), 12500);
  assert.equal(montoDeTexto("125,000"), 125000);
  for (const nada of ["", "  ", "abc", "0", "0,00", null, undefined, ".", ","]) assert.equal(montoDeTexto(nada), null, JSON.stringify(nada));
  assert.equal(diasDeTexto("3"), 3);
  assert.equal(diasDeTexto(" 15 días"), 15);
  assert.equal(diasDeTexto("-4"), 4);
  for (const nada of ["", "0", "abc", null]) assert.equal(diasDeTexto(nada), null, JSON.stringify(nada));
});

test("lo que se guarda del impacto: sin «sí» no hay monto ni días, y el signo sale de «sube» o «baja»", () => {
  assert.deepEqual(impactoParaGuardar({ costo: "si", sube: true, monto: "1.250,50", plazo: "si", suma: false, dias: "3", nota: " Más acero " }),
    { costo: "si", monto: 1250.5, plazo: "si", dias: -3, nota: "Más acero" });
  assert.deepEqual(impactoParaGuardar({ costo: "si", sube: false, monto: "300", plazo: "no", dias: "9" }), { costo: "si", monto: -300, plazo: "no", dias: null, nota: null });
  assert.deepEqual(impactoParaGuardar({ costo: "no", monto: "500", plazo: "no_se_sabe", dias: "2" }), { costo: "no", monto: null, plazo: "no_se_sabe", dias: null, nota: null });
  assert.deepEqual(impactoParaGuardar({ costo: "si", monto: "", plazo: "si", dias: "" }), { costo: "si", monto: null, plazo: "si", dias: null, nota: null }, "«sí» sin número: cambia, y falta estimar cuánto");
  assert.deepEqual(impactoParaGuardar({ costo: "quizás" }), { costo: "no_se_sabe", monto: null, plazo: "no_se_sabe", dias: null, nota: null });
  assert.deepEqual(impactoParaGuardar(), { costo: "no_se_sabe", monto: null, plazo: "no_se_sabe", dias: null, nota: null });
});

test("el formulario del impacto sale de lo guardado y vuelve igual: no cambia nada solo", () => {
  const guardada = consulta({ estado: "respondida", costo: "si", costo_monto: "-1250.46", plazo: "si", plazo_dias: 3, impacto_nota: "Más acero" });
  const f = impactoDeConsulta(guardada);
  assert.deepEqual(f, { costo: "si", sube: false, monto: "1250,46", plazo: "si", suma: true, dias: "3", nota: "Más acero" });
  assert.deepEqual(impactoParaGuardar(f), { costo: "si", monto: -1250.46, plazo: "si", dias: 3, nota: "Más acero" });
  assert.equal(cambioElImpacto(guardada, f), false, "abrir y cerrar no guarda nada");
  assert.equal(cambioElImpacto(guardada, { ...f, sube: true }), true);
  assert.equal(cambioElImpacto(guardada, { ...f, dias: "4" }), true);
  assert.equal(cambioElImpacto(guardada, { ...f, nota: "" }), true);
  assert.equal(cambioElImpacto(guardada, { ...f, plazo: "no" }), true);
  const nueva = consulta();
  assert.deepEqual(impactoDeConsulta(nueva), { costo: "no_se_sabe", sube: true, monto: "", plazo: "no_se_sabe", suma: true, dias: "", nota: "" });
  assert.equal(cambioElImpacto(nueva, impactoDeConsulta(nueva)), false);
  assert.equal(cambioElImpacto(nueva, { ...impactoDeConsulta(nueva), costo: "si" }), true, "«sí» sin monto también se guarda");
  for (const monto of [1250, 1250.5, 0.5, 99.99, 1234567.89, 1.25]) {
    const ida = impactoParaGuardar(impactoDeConsulta(consulta({ costo: "si", costo_monto: monto })));
    assert.equal(ida.monto, monto, `el monto ${monto} vuelve igual`);
  }
});

// ── Lo que se dijo ──

test("cada mensaje dice quién lo dijo, por dónde llegó y quién lo anotó", () => {
  assert.equal(firmaDelMensaje({ de_nombre: "Luis Andrade", por_donde: "foreman", anotado_nombre: "Luis Andrade" }), "Luis Andrade", "escrito acá, solo el nombre");
  assert.equal(firmaDelMensaje({ de_nombre: "Ing. Pérez", de_empresa: "Estructuras S.A.", por_donde: "whatsapp", anotado_nombre: "Hernán Cueva" }),
    "Ing. Pérez · Estructuras S.A., por WhatsApp. Lo anotó Hernán Cueva.");
  assert.equal(firmaDelMensaje({ de_nombre: "Ing. Pérez", por_donde: "obra" }), "Ing. Pérez, en obra.");
  assert.equal(firmaDelMensaje({ de_nombre: "Ing. Pérez", por_donde: "algo nuevo", anotado_nombre: "H" }), "Ing. Pérez, por otro medio. Lo anotó H.");
  assert.equal(firmaDelMensaje({}), "—");
  assert.deepEqual(MEDIOS.map(m => m.id), ["whatsapp", "telefono", "correo", "obra", "reunion", "otro"], "«en FOREMAN» no se elige: es lo que se escribe acá");
  assert.equal(POR_DONDE.telefono.dice, "por teléfono");
});

test("de las respuestas, una sola está en vigencia; las anteriores quedan a la vista", () => {
  const mensajes = [
    { id: 4, tipo: "respuesta", texto: "De 16.", de_nombre: "Ing. Pérez", por_donde: "telefono", anotado_nombre: "Hernán", created_at: "2026-12-13T12:00:00Z" },
    { id: 1, tipo: "pide_aclaracion", texto: "¿En qué eje?", de_nombre: "Luis", por_donde: "foreman", created_at: "2026-12-12T16:00:00Z" },
    { id: 3, tipo: "respuesta", texto: "De 14.", de_nombre: "Luis", por_donde: "foreman", created_at: "2026-12-13T10:00:00Z" },
    { id: 2, tipo: "aclaracion", texto: "En el B.", de_nombre: "Hernán", por_donde: "foreman", created_at: "2026-12-12T17:00:00Z" },
    { id: 5, tipo: "repregunta", texto: "Falta el traslape.", de_nombre: "Hernán", por_donde: "foreman", created_at: "2026-12-14T09:00:00Z" },
  ];
  const archivos = [{ id: 1, mensaje_id: null, nombre: "foto.jpg" }, { id: 2, mensaje_id: 4, nombre: "croquis.pdf" }, { id: 3, mensaje_id: "4", nombre: "detalle.pdf" }];
  const hilo = hiloDe(consulta({ estado: "respondida", respuesta_id: "4" }), mensajes, archivos);
  assert.deepEqual(hilo.map(m => m.id), [1, 2, 3, 4, 5], "en el orden en que pasó");
  assert.deepEqual(hilo.map(m => m.titulo), ["Pedido de aclaración", "Aclaración", "Respuesta anterior", "Respuesta oficial", "Se volvió a preguntar"]);
  assert.deepEqual(hilo.map(m => m.vigente), [false, false, false, true, false]);
  assert.deepEqual(hilo[3].archivos.map(a => a.nombre), ["croquis.pdf", "detalle.pdf"]);
  assert.equal(hilo[3].firma, "Ing. Pérez, por teléfono. Lo anotó Hernán.");
  assert.deepEqual(archivosDeLaPregunta(archivos).map(a => a.nombre), ["foto.jpg"]);
  // Se volvió a preguntar: ninguna respuesta está en vigencia.
  assert.deepEqual(hiloDe(consulta({ respuesta_id: null }), mensajes).filter(m => m.tipo === "respuesta").map(m => m.titulo), ["Respuesta anterior", "Respuesta anterior"]);
  assert.deepEqual(hiloDe(consulta(), []), []);
});

test("la historia dice cada paso en palabras", () => {
  const dice = m => movimientoDice(m, HOY);
  assert.equal(dice({ que: "creada", a: "Luis Andrade", detalle: "2026-12-17" }), "preguntó a Luis Andrade, para el 17 dic");
  assert.equal(dice({ que: "pide_aclaracion", a: "Luis Andrade", detalle: "foreman", autor_nombre: "Luis Andrade" }), "pidió una aclaración");
  assert.equal(dice({ que: "pide_aclaracion", a: "Ing. Pérez", detalle: "whatsapp", autor_nombre: "Hernán" }), "anotó que Ing. Pérez pidió una aclaración por WhatsApp");
  assert.equal(dice({ que: "aclaracion", a: "Hernán", detalle: "foreman", autor_nombre: "Hernán" }), "aclaró");
  assert.equal(dice({ que: "respuesta", de: "abierta", a: "Luis Andrade", detalle: "foreman", autor_nombre: "Luis Andrade" }), "respondió");
  assert.equal(dice({ que: "respuesta", de: "abierta", a: "Ing. Pérez", detalle: "telefono", autor_nombre: "Hernán" }), "anotó la respuesta de Ing. Pérez por teléfono");
  assert.equal(dice({ que: "respuesta", de: "respondida", a: "Ing. Pérez", detalle: "correo", autor_nombre: "Hernán" }), "anotó la respuesta de Ing. Pérez por correo, que reemplaza a la anterior");
  assert.equal(dice({ que: "respuesta", de: "respondida", a: "Luis", detalle: "foreman", autor_nombre: "Luis" }), "respondió, que reemplaza a la anterior");
  assert.equal(dice({ que: "repregunta", de: "2026-12-17", a: "2026-12-22" }), "volvió a preguntar, para el 22 dic");
  assert.equal(dice({ que: "cerrada" }), "cerró la consulta");
  assert.equal(dice({ que: "reabierta", detalle: "Llegó un plano nuevo" }), "reabrió la consulta: Llegó un plano nuevo");
  assert.equal(dice({ que: "anulada", de: "abierta", detalle: "Se preguntó dos veces" }), "anuló la consulta: Se preguntó dos veces");
  assert.equal(dice({ que: "fecha", de: "2026-12-17", a: "2027-01-04" }), "cambió la fecha: del 17 dic al 4 ene 2027");
  assert.equal(dice({ que: "responsable", de: "Luis Andrade", a: "Ing. Pérez" }), "cambió a quién se le pregunta: de Luis Andrade a Ing. Pérez");
  assert.equal(dice({ que: "impacto", de: '{"costo":"no_se_sabe"}', a: '{"dias": -3, "costo": "si", "monto": 1250.46, "plazo": "si"}', detalle: "Más acero" }),
    "anotó el impacto (costo: sube $1.250,46; plazo: resta 3 días): Más acero");
  assert.equal(dice({ que: "impacto", a: "esto no es un dato" }), "anotó el impacto (sin datos)");
  assert.equal(dice({ que: "aviso", a: "Luis Andrade" }), "avisó por correo a Luis Andrade");
  assert.equal(dice({ que: "algo que venga después" }), "algo que venga después");
});

// ── Preguntar ──

const USUARIOS = [{ id: 1, name: "Hernán Cueva", role: "owner" }, { id: 5, name: "Luis Andrade", role: "residente" }, { id: 6, name: "Ana Paredes", role: "arquitecto" }];
const ACCESOS = [{ id: 4, nombre: "Ing. Pérez", empresa: "Estructuras S.A.", email: "x@pruebas.invalid" }];

test("a quién se le pregunta: alguien del equipo, un externo con enlace, u otra persona por su nombre", () => {
  const o = { usuarios: USUARIOS, accesos: ACCESOS };
  assert.deepEqual(aQuienDe({ para: "u:5" }, o), { responsableId: 5, accesoId: null, nombre: "Luis Andrade", empresa: "", usuario: USUARIOS[1], acceso: null });
  assert.deepEqual(aQuienDe({ para: "x:4" }, o), { responsableId: null, accesoId: 4, nombre: "Ing. Pérez", empresa: "Estructuras S.A.", usuario: null, acceso: ACCESOS[0] });
  assert.deepEqual(aQuienDe({ para: "otra", paraNombre: " Arq. Vera ", paraEmpresa: " Estudio Vera " }, o), { responsableId: null, accesoId: null, nombre: "Arq. Vera", empresa: "Estudio Vera", usuario: null, acceso: null });
  assert.equal(aQuienDe({ para: "u:99" }, o).nombre, "", "alguien que ya no está en la lista no vale");
  assert.equal(aQuienDe({ para: "x:99" }, o).accesoId, null);
  assert.equal(aQuienDe({ para: "" }, o).nombre, "");
  assert.equal(aQuienDe({ para: "otra", paraNombre: "  " }, o).nombre, "");
  assert.equal(aQuienDe().nombre, "");
});

test("una consulta no se envía sin proyecto, asunto, pregunta, a quién y fecha; y dice cuál falta", () => {
  const o = { usuarios: USUARIOS, accesos: ACCESOS };
  const completo = { ...BORRADOR_VACIO, leadId: "40", asunto: "Diámetro", pregunta: "¿12 o 14?", para: "u:5", fecha: "2026-12-17" };
  assert.equal(porQueNoSePregunta(completo, o), "");
  assert.equal(porQueNoSePregunta({ ...completo, leadId: "" }, o), "Falta elegir el proyecto.");
  assert.match(porQueNoSePregunta({ ...completo, asunto: "  " }, o), /^Falta el asunto/);
  assert.equal(porQueNoSePregunta({ ...completo, pregunta: "" }, o), "Falta la pregunta.");
  assert.equal(porQueNoSePregunta({ ...completo, para: "" }, o), "Falta a quién se le pregunta.");
  assert.equal(porQueNoSePregunta({ ...completo, para: "otra", paraNombre: "" }, o), "Falta a quién se le pregunta.");
  assert.equal(porQueNoSePregunta({ ...completo, para: "otra", paraNombre: "Arq. Vera" }, o), "");
  assert.equal(porQueNoSePregunta({ ...completo, fecha: "" }, o), "Falta para cuándo se necesita la respuesta.");
  assert.equal(porQueNoSePregunta({ ...completo, fecha: "17/12/2026" }, o), "Falta para cuándo se necesita la respuesta.");
  // El documento y el rubro no son obligatorios: se puede preguntar sin nombrar ninguno.
  assert.equal(porQueNoSePregunta({ ...completo, documentoId: "", rubroId: "" }, o), "");
});

test("antes de enviar avisa, sin frenar: que la persona elegida no ve ese documento, o que la fecha ya pasó", () => {
  const o = { usuarios: USUARIOS, accesos: ACCESOS, hoy: HOY };
  const reservado = { id: 9, codigo: "RBG-PRE-001", cargos: ["arquitecto"] }, deTodos = { id: 8, codigo: "RBG-ARQ-101", cargos: [] };
  const b = { ...BORRADOR_VACIO, para: "u:5", fecha: "2026-12-17" };
  assert.deepEqual(avisosAlPreguntar(b, { ...o, documento: deTodos }), []);
  const [aviso] = avisosAlPreguntar(b, { ...o, documento: reservado });
  assert.match(aviso, /^Luis Andrade no ve RBG-PRE-001 por su cargo: tampoco va a ver esta consulta\./);
  assert.deepEqual(avisosAlPreguntar({ ...b, para: "u:6" }, { ...o, documento: reservado }), [], "la arquitecta sí lo ve");
  assert.deepEqual(avisosAlPreguntar({ ...b, para: "u:1" }, { ...o, documento: reservado }), [], "el Director ve todo");
  assert.deepEqual(avisosAlPreguntar({ ...b, para: "x:4" }, { ...o, documento: reservado }), [], "a un externo no se le aplica el cargo");
  assert.deepEqual(avisosAlPreguntar({ ...b, fecha: "2026-12-11" }, o), ["Esa fecha ya pasó: la consulta va a nacer vencida."]);
  assert.deepEqual(avisosAlPreguntar({ ...b, fecha: "2026-12-19" }, o), ["Esa fecha cae en fin de semana."]);
  assert.deepEqual(avisosAlPreguntar({ ...b, fecha: HOY }, o), []);
  assert.deepEqual(avisosAlPreguntar({ ...b, fecha: "" }, o), []);
});

test("lo que se escribe en una consulta nueva queda en el aparato, y al leerlo entra solo lo que se espera", () => {
  assert.equal(claveDelBorrador(5), "foreman-consulta-nueva-5");
  assert.equal(hayBorrador(BORRADOR_VACIO), false);
  assert.equal(hayBorrador({ ...BORRADOR_VACIO, para: "u:5", fecha: "2026-12-17" }), false, "sin asunto ni pregunta no hay nada que recuperar");
  assert.equal(hayBorrador({ ...BORRADOR_VACIO, pregunta: "¿12 o 14?" }), true);
  assert.equal(hayBorrador(null), false);
  const sucio = { leadId: 40, asunto: "A".repeat(500), pregunta: "¿?", para: "u:5", fecha: "ayer", fechaTocada: true, avisar: "sí", archivos: ["x"], otraCosa: 1 };
  const limpio = borradorLimpio(sucio);
  assert.deepEqual(Object.keys(limpio).sort(), Object.keys(BORRADOR_VACIO).sort(), "ni un campo de más ni uno de menos");
  assert.equal(limpio.leadId, "40");
  assert.equal(limpio.asunto.length, 200);
  assert.equal(limpio.fecha, "", "una fecha que no es fecha no entra");
  assert.equal(limpio.fechaTocada, false);
  assert.equal(limpio.avisar, true);
  assert.deepEqual(borradorLimpio(null), BORRADOR_VACIO);
  assert.deepEqual(borradorLimpio("basura"), BORRADOR_VACIO);
  assert.deepEqual(borradorLimpio({ ...BORRADOR_VACIO, fecha: "2026-12-17", fechaTocada: true }).fechaTocada, true);
  // De qué observación sale: va con su título o no va.
  assert.deepEqual([limpio.observacionId, limpio.observacionTitulo], ["", ""]);
  const conObservacion = borradorLimpio({ ...sucio, observacionId: 45, observacionTitulo: "Fisura en la losa" });
  assert.deepEqual([conObservacion.observacionId, conObservacion.observacionTitulo], ["45", "Fisura en la losa"]);
  assert.deepEqual([borradorLimpio({ observacionId: 45 }).observacionId, borradorLimpio({ observacionTitulo: "Suelta" }).observacionTitulo], ["", ""]);
  assert.equal(borradorLimpio({ observacionId: 45, observacionTitulo: "   " }).observacionId, "");
});

// ── Decir algo en una consulta ──

test("a quien se le preguntó escribe su respuesta; cualquier otro anota la que llegó por otro lado", () => {
  const c = consulta({ responsable_nombre: "Luis Andrade" });
  assert.deepEqual(Object.keys(MODOS), ["responder", "pedir", "aclarar", "repregunta"]);
  // 5 es a quien se le preguntó.
  assert.deepEqual(["responder", "pedir", "aclarar", "repregunta"].map(m => seAnotaDeOtro(m, c, 5)), [false, false, false, false]);
  assert.deepEqual(["responder", "pedir", "aclarar", "repregunta"].map(m => seAnotaDeOtro(m, c, 1)), [true, true, false, false]);
  const aUnExterno = consulta({ responsable_id: null, acceso_id: 4, responsable_nombre: "Ing. Pérez", responsable_empresa: "Estructuras S.A." });
  assert.equal(seAnotaDeOtro("responder", aUnExterno, 1), true, "lo de un externo siempre lo anota alguien del equipo");
  assert.equal(seAnotaDeOtro("responder", aUnExterno, null), true);
  // Al empezar, lo que se anota de otro ya trae a quién se le preguntó.
  assert.deepEqual(alEmpezarADecir("responder", aUnExterno, 1, HOY), { modo: "responder", texto: "", porDonde: "", deNombre: "Ing. Pérez", deEmpresa: "Estructuras S.A.", fecha: "" });
  assert.deepEqual(alEmpezarADecir("responder", c, 5, HOY), { ...LO_ESCRITO_VACIO, modo: "responder" });
  assert.deepEqual(alEmpezarADecir("repregunta", c, 1, HOY), { ...LO_ESCRITO_VACIO, modo: "repregunta", fecha: "2026-12-17" }, "al volver a preguntar propone otra vez 3 días hábiles");
});

test("lo que se dice no se envía incompleto, y dice qué falta", () => {
  const c = consulta(), o = { consulta: c, usuarioId: 1 }, yo = { consulta: c, usuarioId: 5 };
  assert.equal(porQueNoSeDice({}, o), "Falta elegir qué se va a decir.");
  assert.equal(porQueNoSeDice({ modo: "responder", texto: "  " }, o), "Falta la respuesta.");
  assert.equal(porQueNoSeDice({ modo: "pedir", texto: "" }, o), "Falta qué hay que aclarar.");
  assert.equal(porQueNoSeDice({ modo: "aclarar", texto: "" }, o), "Falta la aclaración.");
  assert.equal(porQueNoSeDice({ modo: "repregunta", texto: "" }, o), "Falta qué quedó sin responder.");
  // Quien anota lo de otro dice por dónde llegó y quién lo dijo.
  assert.equal(porQueNoSeDice({ modo: "responder", texto: "De 14." }, o), "Falta por dónde llegó.");
  assert.equal(porQueNoSeDice({ modo: "responder", texto: "De 14.", porDonde: "foreman", deNombre: "Luis" }, o), "Falta por dónde llegó.", "«en FOREMAN» no es un medio que se elige");
  assert.equal(porQueNoSeDice({ modo: "responder", texto: "De 14.", porDonde: "whatsapp", deNombre: " " }, o), "Falta quién lo dijo.");
  assert.equal(porQueNoSeDice({ modo: "responder", texto: "De 14.", porDonde: "whatsapp", deNombre: "Luis Andrade" }, o), "");
  // A quien se le preguntó le alcanza con escribir.
  assert.equal(porQueNoSeDice({ modo: "responder", texto: "De 14." }, yo), "");
  assert.equal(porQueNoSeDice({ modo: "pedir", texto: "¿En qué eje?" }, yo), "");
  assert.equal(porQueNoSeDice({ modo: "aclarar", texto: "En el B." }, o), "");
  assert.equal(porQueNoSeDice({ modo: "repregunta", texto: "Falta el traslape." }, o), "Falta para cuándo se necesita la respuesta.");
  assert.equal(porQueNoSeDice({ modo: "repregunta", texto: "Falta el traslape.", fecha: "2026-12-22" }, o), "");
});

test("lo propio va «en FOREMAN» y lo firma la sesión; lo de otro lleva su nombre y por dónde llegó", () => {
  const c = consulta();
  assert.deepEqual(paraDecir({ modo: "responder", texto: " De 14. ", porDonde: "telefono", deNombre: " Luis Andrade ", deEmpresa: "" }, { consulta: c, usuarioId: 1 }),
    { texto: "De 14.", porDonde: "telefono", deNombre: "Luis Andrade", deEmpresa: "", fecha: "" });
  // Aunque en lo escrito haya quedado un medio o un nombre de antes, lo propio no los lleva.
  assert.deepEqual(paraDecir({ modo: "responder", texto: "De 14.", porDonde: "telefono", deNombre: "Otro" }, { consulta: c, usuarioId: 5 }),
    { texto: "De 14.", porDonde: "foreman", deNombre: "", deEmpresa: "", fecha: "" });
  assert.deepEqual(paraDecir({ modo: "aclarar", texto: "En el B.", porDonde: "obra", deNombre: "Otro" }, { consulta: c, usuarioId: 1 }),
    { texto: "En el B.", porDonde: "foreman", deNombre: "", deEmpresa: "", fecha: "" });
  assert.equal(paraDecir({ modo: "repregunta", texto: "Falta.", fecha: "2026-12-22" }, { consulta: c, usuarioId: 1 }).fecha, "2026-12-22");
  assert.equal(paraDecir({ modo: "responder", texto: "Sí.", fecha: "2026-12-22" }, { consulta: c, usuarioId: 5 }).fecha, "", "la fecha es solo de volver a preguntar");
});

test("lo que se está escribiendo en una consulta queda en el aparato, y al leerlo entra solo lo que se espera", () => {
  assert.equal(claveDeLoEscrito(7, 5), "foreman-consulta-7-5");
  assert.notEqual(claveDeLoEscrito(7, 5), claveDeLoEscrito(8, 5));
  assert.deepEqual(loEscritoLimpio(null), LO_ESCRITO_VACIO);
  assert.deepEqual(loEscritoLimpio("basura"), LO_ESCRITO_VACIO);
  assert.deepEqual(loEscritoLimpio({ modo: "borrar", texto: "x", porDonde: "foreman", fecha: "ayer", otra: 1 }), { ...LO_ESCRITO_VACIO, texto: "x" });
  assert.deepEqual(loEscritoLimpio({ modo: "responder", texto: "De 14.", porDonde: "obra", deNombre: "Luis", deEmpresa: "", fecha: "2026-12-22" }),
    { modo: "responder", texto: "De 14.", porDonde: "obra", deNombre: "Luis", deEmpresa: "", fecha: "2026-12-22" });
  assert.equal(loEscritoLimpio({ texto: "x".repeat(9000) }).texto.length, 6000);
});

// ── Qué puede hacer cada uno ──

test("responder y aclarar, cualquiera que entra al proyecto; lo demás, quien preguntó o quien edita el proyecto", () => {
  const puede = (c, o) => Object.entries(quePuedeHacer(c, o)).filter(([, v]) => v === true).map(([k]) => k).sort();
  const abierta = consulta(), respondida = consulta({ estado: "respondida", respuesta_id: 3 }), cerrada = consulta({ estado: "cerrada", respuesta_id: 3 }), anulada = consulta({ estado: "anulada" });
  // Quien preguntó (1), aunque solo vea el proyecto.
  assert.deepEqual(puede(abierta, { usuarioId: 1, nivel: "ver" }), ["aclarar", "adjuntarALaPregunta", "anular", "cambiarFecha", "cambiarResponsable", "pedirAclaracion", "pregunteYo", "responder", "ver"]);
  assert.deepEqual(puede(respondida, { usuarioId: 1, nivel: "ver" }), ["anular", "cerrar", "impacto", "pregunteYo", "responder", "ver", "volverAPreguntar"]);
  assert.deepEqual(puede(cerrada, { usuarioId: 1, nivel: "ver" }), ["impacto", "pregunteYo", "reabrir", "ver"]);
  assert.deepEqual(puede(anulada, { usuarioId: 1, nivel: "editar" }), ["pregunteYo", "ver"], "una anulada queda como está");
  // A quien se le preguntó (5), que solo ve el proyecto: responde y pide aclaración, nada más.
  // La aclaración se suma a la pregunta: no es de quien tiene que responderla.
  assert.deepEqual(puede(abierta, { usuarioId: 5, nivel: "ver" }), ["pedirAclaracion", "responder", "soyResponsable", "ver"]);
  assert.deepEqual(puede(abierta, { usuarioId: 5, nivel: "editar" }), ["anular", "cambiarFecha", "cambiarResponsable", "pedirAclaracion", "responder", "soyResponsable", "ver"], "tampoco si además edita el proyecto");
  assert.deepEqual(puede(respondida, { usuarioId: 5, nivel: "ver" }), ["responder", "soyResponsable", "ver"]);
  assert.deepEqual(puede(cerrada, { usuarioId: 5, nivel: "ver" }), ["soyResponsable", "ver"]);
  // Otra persona (9) que edita el proyecto: como quien preguntó, salvo sumarle archivos a la pregunta.
  assert.deepEqual(puede(abierta, { usuarioId: 9, nivel: "editar" }), ["aclarar", "anular", "cambiarFecha", "cambiarResponsable", "pedirAclaracion", "responder", "ver"]);
  assert.deepEqual(puede(respondida, { usuarioId: 9, nivel: "editar" }), ["anular", "cerrar", "impacto", "responder", "ver", "volverAPreguntar"]);
  assert.deepEqual(puede(cerrada, { usuarioId: 9, nivel: "editar" }), ["impacto", "reabrir", "ver"]);
  // Otra persona que solo ve el proyecto: anota una respuesta o una aclaración que llegó por otro lado.
  assert.deepEqual(puede(abierta, { usuarioId: 9, nivel: "ver" }), ["aclarar", "pedirAclaracion", "responder", "ver"]);
  assert.deepEqual(puede(cerrada, { usuarioId: 9, nivel: "ver" }), ["ver"]);
  // Quien no entra al proyecto, nada...
  assert.deepEqual(puede(abierta, { usuarioId: 9, nivel: null }), []);
  assert.deepEqual(puede(cerrada, { usuarioId: 9, nivel: null }), []);
  // ...salvo en SU consulta: quien preguntó y a quien se le preguntó entran igual.
  assert.deepEqual(puede(abierta, { usuarioId: 1, nivel: null }), puede(abierta, { usuarioId: 1, nivel: "ver" }));
  assert.deepEqual(puede(respondida, { usuarioId: 1, nivel: null }), puede(respondida, { usuarioId: 1, nivel: "ver" }));
  assert.deepEqual(puede(abierta, { usuarioId: 5, nivel: null }), ["pedirAclaracion", "responder", "soyResponsable", "ver"]);
  assert.deepEqual(puede(cerrada, { usuarioId: 5, nivel: null }), ["soyResponsable", "ver"]);
  assert.deepEqual(puede(null, { usuarioId: 1, nivel: "editar" }), []);
  assert.deepEqual(puede(abierta), []);
});

// ── Los archivos ──

test("cada archivo va a la carpeta de su consulta, con un nombre que no pisa a otro", () => {
  const c = consulta({ id: 7, lead_id: 40 });
  assert.equal(carpetaDe(c), "consultas/40/7/");
  assert.equal(rutaDelArchivo(c, "Foto de la losa (eje B).jpg", 1790000000000), "consultas/40/7/1790000000000-Foto_de_la_losa_eje_B_.jpg");
  assert.equal(rutaDelArchivo(c, "Cimentación ñandú.PDF", 1790000000000, 2), "consultas/40/7/1790000000000-2-Cimentacion_nandu.PDF");
  assert.equal(rutaDelArchivo(c, "", 5), "consultas/40/7/5-archivo");
  assert.ok(rutaDelArchivo(c, `${"x".repeat(300)}.pdf`, 5).endsWith(".pdf"), "un nombre larguísimo conserva su extensión");
  assert.ok(rutaDelArchivo(c, `${"x".repeat(300)}.pdf`, 5).length < 110);
  assert.ok(rutaDelArchivo(c, "../../otra/cosa.pdf", 5).startsWith("consultas/40/7/5-"), "no se sale de su carpeta");
  assert.ok(!rutaDelArchivo(c, "../../otra/cosa.pdf", 5).slice("consultas/40/7/".length).includes("/"));
  assert.equal(TOPE_DE_ARCHIVO_MB, 25);
  assert.equal(porQueNoSube({ name: "a.jpg", size: 1000 }), "");
  assert.equal(porQueNoSube({ name: "a.jpg", size: 25 * 1024 * 1024 }), "");
  assert.equal(porQueNoSube({ name: "plano.pdf", size: 25 * 1024 * 1024 + 1 }), "«plano.pdf» pesa más de 25 MB.");
  assert.equal(porQueNoSube({ name: "vacio.txt", size: 0 }), "Ese archivo está vacío.");
  assert.equal(porQueNoSube(null), "Ese archivo está vacío.");
  assert.deepEqual([{ tipo: "image/jpeg" }, { nombre: "FOTO.HEIC" }, { nombre: "plano.pdf", tipo: "application/pdf" }, {}].map(esImagen), [true, true, false, false]);
});

// ── La constancia ──

test("la constancia dice lo que quedó guardado: la pregunta, lo que se dijo después y el impacto", () => {
  const c = consulta({ estado: "cerrada", respuesta_id: 4, respondida_at: "2026-12-13T17:00:00Z", cerrada_at: "2026-12-14T15:00:00Z", cerrada_nombre: "Hernán Cueva",
    responsable_id: null, responsable_nombre: "Ing. Pérez", responsable_empresa: "Estructuras S.A.", documento_codigo: "RBG-EST-203", documento_titulo: "Losa nivel 2", documento_revision: "B",
    rubro_numero: "12", rubro_nombre: "Acero de refuerzo", costo: "si", costo_monto: 1250, plazo: "no", impacto_nota: "Más acero", impacto_nombre: "Hernán Cueva", impacto_at: "2026-12-14T15:01:00Z" });
  const mensajes = [
    { id: 3, tipo: "respuesta", texto: "De 14.", de_nombre: "Ing. Pérez", por_donde: "whatsapp", anotado_nombre: "Hernán Cueva", created_at: "2026-12-13T16:00:00Z" },
    { id: 4, tipo: "respuesta", texto: "Corrijo: de 16.", de_nombre: "Ing. Pérez", de_empresa: "Estructuras S.A.", por_donde: "telefono", anotado_nombre: "Hernán Cueva", created_at: "2026-12-13T17:00:00Z" },
  ];
  const archivos = [{ id: 1, mensaje_id: null, nombre: "foto.jpg" }, { id: 2, mensaje_id: 4, nombre: "croquis.pdf" }];
  const k = constanciaDeConsulta({ consulta: c, mensajes, archivos, proyecto: "Residencia Banderas", hoy: HOY });
  assert.equal(k.archivo, "RBG-CON-003 - Diámetro del acero.pdf");
  assert.equal(k.titulo, "Consulta RBG-CON-003");
  assert.deepEqual(k.datos, [
    ["Proyecto", "Residencia Banderas"],
    ["Asunto", "Diámetro del acero"],
    ["Preguntó", "Hernán Cueva · 12 dic 2026, 10:00"],
    ["A quién", "Ing. Pérez · Estructuras S.A."],
    ["Para cuándo", "17 dic 2026"],
    ["Sobre", "RBG-EST-203 · Losa nivel 2 · rev. B\nRubro 12 · Acero de refuerzo"],
    ["Estado", "Cerrada el 14 dic 2026, 10:00, por Hernán Cueva"],
  ]);
  assert.deepEqual(k.bloques.map(b => b.titulo), ["La pregunta", "Respuesta anterior", "Respuesta oficial"]);
  assert.deepEqual(k.bloques[0], { titulo: "La pregunta", firma: "Hernán Cueva · 12 dic 2026, 10:00", texto: "¿Va de 12 o de 14?", archivos: ["foto.jpg"] });
  assert.equal(k.bloques[2].firma, "Ing. Pérez · Estructuras S.A., por teléfono. Lo anotó Hernán Cueva. 13 dic 2026, 12:00");
  assert.deepEqual(k.bloques[2].archivos, ["croquis.pdf"]);
  assert.equal(k.bloques[2].vigente, true);
  assert.deepEqual(k.impacto, [["¿Cambia el costo?", "Sube $1.250,00"], ["¿Cambia el plazo?", "No cambia"], ["Nota", "Más acero"], ["Lo anotó", "Hernán Cueva · 14 dic 2026, 10:01"]]);
  assert.match(k.pie, /estimación que anotó el equipo/);
  // Si salió de una observación, la constancia lo dice.
  const deObservacion = constanciaDeConsulta({ consulta: { ...c, observacion_id: 45, observacion_titulo: "Fisura en la losa" }, mensajes, archivos, proyecto: "Residencia Banderas", hoy: HOY });
  assert.deepEqual(deObservacion.datos.find(([etiqueta]) => etiqueta === "Sobre"), ["Sobre", "RBG-EST-203 · Losa nivel 2 · rev. B\nRubro 12 · Acero de refuerzo\nSalió de la observación «Fisura en la losa»"]);
  assert.deepEqual(constanciaDeConsulta({ consulta: consulta({ observacion_titulo: "Fisura en la losa" }), hoy: HOY }).datos.find(([etiqueta]) => etiqueta === "Sobre"), ["Sobre", "Salió de la observación «Fisura en la losa»"]);
});

test("la constancia de una abierta no trae impacto, y dice si está vencida o anulada", () => {
  const abierta = constanciaDeConsulta({ consulta: consulta({ fecha_limite: "2026-12-10" }), proyecto: "RES BG", hoy: HOY });
  assert.deepEqual(abierta.impacto, [], "sin respuesta no hay impacto que decir");
  assert.equal(abierta.estado, "Abierta · vencida hace 4 días");
  assert.equal(constanciaDeConsulta({ consulta: consulta(), hoy: HOY }).estado, "Abierta, sin respuesta");
  assert.deepEqual(constanciaDeConsulta({ consulta: consulta(), hoy: HOY }).datos.map(d => d[0]), ["Asunto", "Preguntó", "A quién", "Para cuándo", "Estado"], "sin proyecto ni documento, esas líneas no van");
  const anulada = constanciaDeConsulta({ consulta: consulta({ estado: "anulada", anulada_at: "2026-12-13T15:00:00Z", anulada_nombre: "Hernán Cueva", anulada_motivo: "Se preguntó dos veces" }), hoy: HOY });
  assert.equal(anulada.estado, "Anulada el 13 dic 2026, 10:00, por Hernán Cueva: Se preguntó dos veces");
  const sinNombre = constanciaDeConsulta({ consulta: consulta({ asunto: "¿¿??" }), hoy: HOY });
  assert.equal(sinNombre.archivo, "RBG-CON-003 - consulta.pdf", "un asunto que no deja nombre no rompe el archivo");
  // Respondida con el impacto sin anotar: lo dice, y no inventa quién lo anotó.
  const respondida = constanciaDeConsulta({ consulta: consulta({ estado: "respondida", respuesta_id: 3 }), mensajes: [{ id: 3, tipo: "respuesta", texto: "Sí.", de_nombre: "Luis", por_donde: "foreman", created_at: "2026-12-13T16:00:00Z" }], hoy: HOY });
  assert.deepEqual(respondida.impacto, [["¿Cambia el costo?", "Todavía no se sabe"], ["¿Cambia el plazo?", "Todavía no se sabe"]]);
  assert.equal(respondida.estado, "Respondida, sin cerrar");
  assert.equal(respondida.bloques[1].firma, "Luis · 13 dic 2026, 11:00");
});

// ── La base (migración 516) ──

test("la 516: las cuatro tablas con su organización, lectura por cargo y nada para los de afuera", () => {
  const sql = leer("../supabase/migrations/516_consultas_al_disenador.sql").replace(/--.*$/gm, "");
  const tablas = ["consultas", "consulta_mensajes", "consulta_archivos", "consulta_movimientos"];
  for (const tabla of tablas) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${tabla} \\([^;]*organizacion_id\\s+bigint not null default public\\.organizacion_actual\\(\\) references public\\.organizaciones\\(id\\)`), tabla);
    assert.match(sql, new RegExp(`alter table public\\.${tabla} enable row level security;`), tabla);
    assert.match(sql, new RegExp(`create policy "por cargo lee" on public\\.${tabla} for select to authenticated`), tabla);
    assert.doesNotMatch(sql, new RegExp(`on public\\.${tabla} for (insert|update|delete|all)`), `${tabla}: desde la app no se escribe; todo pasa por las funciones`);
  }
  // La consulta sobre un documento la ve quien ve ese documento; lo demás sigue a su consulta.
  assert.match(sql, /on public\.consultas for select to authenticated\s+using \(documento_id is null or exists \(select 1 from public\.documentos d where d\.id = documento_id\)\);/);
  assert.equal((sql.match(/using \(exists \(select 1 from public\.consultas c where c\.id = consulta_id\)\);/g) || []).length, 3);
  // Supabase le da todo a todos al crear una tabla: se saca, y queda solo leer.
  assert.match(sql, /revoke all on public\.consultas, public\.consulta_mensajes, public\.consulta_archivos, public\.consulta_movimientos from public, anon, authenticated;/);
  assert.match(sql, /grant select on public\.consultas, public\.consulta_mensajes, public\.consulta_archivos, public\.consulta_movimientos to authenticated;/);
  assert.doesNotMatch(sql, /grant [^;]*\b(insert|update|delete)\b[^;]* to authenticated/i);
  assert.doesNotMatch(sql, /\bto (anon|public)\b(?!\.)/i, "ninguna regla ni permiso para los de afuera");
  assert.doesNotMatch(sql, /create (or replace )?trigger|execute function/i, "sin disparadores: un respaldo escribe las filas tal como estaban");
});

test("la 516: el número lo da la base con candado, y la pregunta y la respuesta no se corrigen", () => {
  const sql = leer("../supabase/migrations/516_consultas_al_disenador.sql").replace(/--.*$/gm, "");
  assert.match(sql, /perform pg_advisory_xact_lock\(hashtext\('consultas'\), p_lead_id::integer\);\s+select coalesce\(max\(x\.numero\), 0\) \+ 1 into n from public\.consultas x where x\.lead_id = p_lead_id;/);
  assert.match(sql, /unique \(lead_id, numero\)/);
  assert.match(sql, /\|\| '-CON-' \|\| lpad\(n::text, 3, '0'\)/);
  // Ninguna función cambia el asunto, la pregunta ni el texto de un mensaje.
  assert.doesNotMatch(sql, /update public\.consultas\s+set[^;]*\b(asunto|pregunta|numero|codigo|lead_id)\s*=/);
  assert.doesNotMatch(sql, /update public\.consulta_mensajes|delete from public\.consulta/);
  // Los estados que no pueden darse quedan en la tabla.
  // Al reemplazar una respuesta, cuándo se respondió no cambia; al volver a preguntar, se vacía.
  assert.match(sql, /set estado = 'respondida', respuesta_id = m\.id, respondida_at = coalesce\(respondida_at, now\(\)\)/);
  assert.match(sql, /set estado = 'abierta', respuesta_id = null, respondida_at = null/);
  assert.match(sql, /when 'abierta'\s+then respuesta_id is null and cerrada_at is null and anulada_at is null/);
  assert.match(sql, /when 'respondida' then respuesta_id is not null/);
  assert.match(sql, /when 'anulada'\s+then anulada_at is not null and length\(btrim\(coalesce\(anulada_motivo, ''\)\)\) > 0/);
  assert.match(sql, /costo_monto is null or \(costo = 'si' and costo_monto <> 0\)/);
  assert.match(sql, /plazo_dias is null or \(plazo = 'si' and plazo_dias <> 0\)/);
  // No ata nada de ADMIN: del rubro guarda el número y el nombre copiados.
  assert.doesNotMatch(sql, /references public\.(obra_rubros|usuarios|obras)\b/);
  // A la observación de la que salió sí queda unida, como ya lo están los planos (511): si la
  // observación se borra, la consulta queda suelta y sigue diciendo de dónde vino.
  assert.match(sql, /alter table public\.consultas add column if not exists observacion_id bigint references public\.obra_observaciones\(id\) on delete set null;/);
  assert.match(sql, /alter table public\.consultas add column if not exists observacion_titulo text;/);
  assert.match(sql, /create index if not exists consultas_de_la_observacion on public\.consultas \(observacion_id\) where observacion_id is not null;/);
  assert.match(sql, /observacion_titulo is null or length\(observacion_titulo\) <= 300/);
  // La observación tiene que ser del mismo proyecto que la consulta, y eso lo mira la base.
  assert.match(sql, /from public\.obra_observaciones o\s+where o\.id = p_observacion_id and o\.lead_id = p_lead_id;\s+if not found then raise exception 'Esa observación no es de este proyecto\.'; end if;/);
  // La función vieja, de un dato menos, se va antes de crear la nueva: si no, quedarían dos con el mismo nombre.
  const vieja = "drop function if exists public.consulta_nueva(bigint, text, text, date, bigint, bigint, bigint, bigint, text, text, bigint, text);";
  assert.ok(sql.includes(vieja) && sql.indexOf(vieja) < sql.indexOf("create or replace function public.consulta_nueva("), "primero se va la vieja");
  assert.match(sql, /p_autor_nombre\s+text\s+default null,\s+p_observacion_id\s+bigint default null\s+\) returns public\.consultas/, "el dato nuevo va al final: lo de antes no se mueve");
  assert.match(sql, /revoke all on function public\.consulta_nueva\(bigint, text, text, date, bigint, bigint, bigint, bigint, text, text, bigint, text, bigint\) from public, anon;/);
  assert.match(sql, /grant execute on function public\.consulta_nueva\(bigint, text, text, date, bigint, bigint, bigint, bigint, text, text, bigint, text, bigint\) to authenticated, service_role;/);
  assert.doesNotMatch(sql, /alter table public\.(leads|usuarios|obra_rubros|obras|documentos|documento_[a-z_]+)\b/, "no toca ninguna tabla que ya exista");
  assert.doesNotMatch(sql, /cronograma/);
});

test("la 516: todo lo que escribe corre con permiso propio, busca solo en public y comprueba que quien llama vea la consulta", () => {
  const sql = leer("../supabase/migrations/516_consultas_al_disenador.sql").replace(/--.*$/gm, "");
  const funciones = [...sql.matchAll(/create or replace function public\.(consulta_[a-z_]+)\(([\s\S]*?)\n\$\$;/g)].map(m => ({ nombre: m[1], cuerpo: m[0] }));
  const dePantalla = ["consulta_nueva", "consulta_aclarar", "consulta_responder", "consulta_volver_a_preguntar", "consulta_cerrar", "consulta_reabrir", "consulta_anular",
    "consulta_cambiar_fecha", "consulta_cambiar_responsable", "consulta_impacto", "consulta_adjuntar"];
  const deAdentro = ["consulta_firma", "consulta_tomar", "consulta_a_quien", "consulta_anota", "consulta_mensaje_nuevo"];
  assert.deepEqual(funciones.map(f => f.nombre).sort(), [...dePantalla, ...deAdentro, "consulta_desde_la_app", "consulta_la_ve", "consulta_no_admite"].sort());
  for (const f of funciones.filter(x => /security definer/.test(x.cuerpo))) {
    assert.match(f.cuerpo, /security definer set search_path = public/, `${f.nombre} fija dónde busca`);
  }
  for (const nombre of dePantalla) {
    const f = funciones.find(x => x.nombre === nombre);
    assert.match(f.cuerpo, /security definer set search_path = public/, nombre);
    assert.match(f.cuerpo, /public\.consulta_firma\(p_autor_id, p_autor_nombre\)/, `${nombre} firma con la persona de la sesión`);
    // Tomar la consulta comprueba que quien llama la vea; al preguntar, que vea el documento.
    assert.match(f.cuerpo, nombre === "consulta_nueva" ? /public\.consulta_la_ve\(p_documento_id\)/ : /c := public\.consulta_tomar\(p_consulta\);/, nombre);
    assert.match(sql, new RegExp(`revoke all on function public\\.${nombre}\\([^)]*\\) from public, anon;`), nombre);
    assert.match(sql, new RegExp(`grant execute on function public\\.${nombre}\\([^)]*\\) to authenticated, service_role;`), nombre);
  }
  for (const nombre of deAdentro) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${nombre}\\([^;]*\\) from public, anon, authenticated;`), `${nombre} no se llama desde la app`);
    assert.doesNotMatch(sql, new RegExp(`grant execute on function public\\.${nombre}\\([^;]*\\) to authenticated`), nombre);
  }
  assert.match(sql, /if not found or not public\.consulta_la_ve\(c\.documento_id\) then\s+raise exception 'No se encontró la consulta\.';/, "a quien no la ve se le dice lo mismo que si no existiera");
  // Quien firma, desde la app, es la persona de la sesión.
  assert.match(sql, /left join public\.usuarios u on public\.consulta_desde_la_app\(\) and u\.id = public\.usuario_foreman\(\);/);
});

// ── La constancia en PDF y el aviso por correo ──

test("la constancia sale en PDF, y pasa de hoja si la conversación es larga", async () => {
  const { armarConstanciaDeConsulta } = await import("../src/modules/consultas/constanciaPdf.js");
  const c = consulta({ estado: "respondida", respuesta_id: 2, respondida_at: "2026-12-13T17:00:00Z", documento_codigo: "RBG-EST-203", documento_titulo: "Losa nivel 2", documento_revision: "B", costo: "si", costo_monto: 1250 });
  const mensajes = [
    { id: 1, tipo: "pide_aclaracion", texto: "¿En qué eje?", de_nombre: "Luis Andrade", por_donde: "foreman", created_at: "2026-12-12T16:00:00Z" },
    { id: 2, tipo: "respuesta", texto: "De 14 mm, con traslape de 60 cm.", de_nombre: "Luis Andrade", por_donde: "foreman", created_at: "2026-12-13T17:00:00Z" },
  ];
  const { doc, archivo } = await armarConstanciaDeConsulta({ consulta: c, mensajes, archivos: [{ id: 1, mensaje_id: null, nombre: "foto.jpg" }], proyecto: "Residencia Banderas", hoy: HOY });
  assert.equal(Buffer.from(doc.output("arraybuffer")).subarray(0, 5).toString(), "%PDF-");
  assert.equal(archivo, "RBG-CON-003 - Diámetro del acero.pdf");
  assert.equal(doc.getNumberOfPages(), 1);
  // Cuarenta idas y vueltas con texto largo no se salen de la hoja: siguen en la otra.
  const muchos = Array.from({ length: 40 }, (_, i) => ({ id: 10 + i, tipo: i % 2 ? "aclaracion" : "pide_aclaracion", texto: "Una aclaración larga sobre la losa del nivel dos. ".repeat(12), de_nombre: "Luis", por_donde: "foreman", created_at: `2026-12-12T16:${String(i).padStart(2, "0")}:00Z` }));
  const larga = await armarConstanciaDeConsulta({ consulta: consulta(), mensajes: muchos, proyecto: "Residencia Banderas", hoy: HOY });
  assert.ok(larga.doc.getNumberOfPages() > 2, `tiene ${larga.doc.getNumberOfPages()} hojas`);
});

test("el aviso por correo: va a quien se le preguntó del equipo, lo manda quien preguntó y una sola vez", async () => {
  const { cuerpoDelAviso, fechaLarga } = await import("../api/_aviso-consulta.js");
  assert.equal(fechaLarga("2026-12-17"), "17 de diciembre de 2026");
  assert.equal(fechaLarga("2027-01-04T00:00:00"), "4 de enero de 2027");
  assert.equal(fechaLarga(""), "");
  const html = cuerpoDelAviso({ consulta: consulta({ asunto: "Acero & <b>losa</b>", pregunta: "<script>alert(1)</script>\n¿Va de 12 o de 14?", documento_codigo: "RBG-EST-203", documento_titulo: "Losa <2>", documento_revision: "B",
    rubro_numero: "7.02", rubro_nombre: "Acero" }), proyecto: "Residencia <Banderas>" });
  // Lo que escribió una persona no entra como código en el correo.
  assert.doesNotMatch(html, /<script>|<b>losa|Losa <2>|<Banderas>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;\n¿Va de 12 o de 14\?/);
  assert.match(html, /Acero &amp; &lt;b&gt;losa&lt;\/b&gt;/);
  assert.match(html, /<strong>Hernán Cueva<\/strong> te hizo una consulta de <strong>Residencia &lt;Banderas&gt;<\/strong>/);
  assert.match(html, /Sobre: <strong>RBG-EST-203<\/strong> · Losa &lt;2&gt; · rev\. B · Rubro 7\.02 · Acero/);
  assert.match(html, /para el <strong>17 de diciembre de 2026<\/strong>/);
  assert.match(html, /con el número RBG-CON-003/);
  assert.doesNotMatch(cuerpoDelAviso({ consulta: consulta() }), /Sobre:/, "sin documento ni rubro, esa línea no va");
  // Dónde está: adentro de Observaciones, en la pestaña «Consultas» de su proyecto. Y si a quien responde ese
  // proyecto no le aparece en la lista (todavía es un lead, o no entra a su obra), en la de todos los proyectos.
  assert.match(html, /Está en «Observaciones», con el número RBG-CON-003: en la pestaña «Consultas» de Residencia &lt;Banderas&gt; o, si ese proyecto no te aparece en la lista, en «Consultas de todos los proyectos»\. Se responde ahí\./);
  assert.match(cuerpoDelAviso({ consulta: consulta() }), /en la pestaña «Consultas» de su proyecto o, si ese proyecto no te aparece en la lista, en «Consultas de todos los proyectos»/);
  // Si salió de una observación, lo dice; el título lo escribió una persona.
  assert.match(cuerpoDelAviso({ consulta: consulta({ observacion_titulo: "Fisura <en> la losa" }) }), /Sobre: la observación «Fisura &lt;en&gt; la losa»/);

  const codigo = leer("../api/_aviso-consulta.js");
  // El correo sale de la ficha del equipo, pidiendo las columnas por su nombre: `usuarios` trae la huella del PIN.
  assert.match(codigo, /usuarios\?id=eq\.\$\{consulta\.responsable_id\}&select=nombre,email,activo/);
  assert.doesNotMatch(codigo, /usuarios\?[^`"]*select=\*/);
  assert.doesNotMatch(codigo, /req\.body\?\.(email|para|correo)/, "del pedido se toma solo el número de la consulta");
  assert.match(codigo, /if \(!cuenta\) return res\.status\(401\)/);
  assert.match(codigo, /String\(yo\) !== String\(consulta\.creado_por\)\) return res\.status\(403\)/);
  assert.match(codigo, /if \(consulta\.estado !== "abierta"\)/);
  assert.match(codigo, /if \(!consulta\.responsable_id\)/);
  assert.match(codigo, /que=eq\.aviso&select=id&limit=1/);
  // En pruebas no sale nada, y entonces tampoco se anota que se avisó.
  assert.ok(codigo.indexOf("if (r?.vistaPrevia) return") < codigo.indexOf('que: "aviso"'), "primero se mira si es una vista previa");
  // Entra por la puerta de los avisos: no es una función más de Vercel.
  const puerta = leer("../api/aviso.js");
  assert.match(puerta, /import consulta from "\.\/_aviso-consulta\.js";/);
  // Está en la lista, en el lugar que sea: ADMIN también le va sumando los suyos (pago, oficina).
  assert.match(puerta, /const AVISOS = \{ documento, [^}]*\bconsulta\b/);
});

// ── Las pantallas y cómo se enganchan ──

test("las pantallas solo leen las tablas: todo lo que se escribe pasa por las funciones de la base", () => {
  const datos = leer("../src/modules/consultas/datos.js");
  assert.doesNotMatch(datos, /\.(insert|update|upsert|delete)\(/, "ningún cambio a mano sobre las tablas");
  for (const funcion of ["consulta_nueva", "consulta_aclarar", "consulta_responder", "consulta_volver_a_preguntar", "consulta_cerrar", "consulta_reabrir", "consulta_anular",
    "consulta_cambiar_fecha", "consulta_cambiar_responsable", "consulta_impacto", "consulta_adjuntar"]) {
    assert.match(datos, new RegExp(`llamar\\("${funcion}"`), funcion);
  }
  // Los rubros se piden sin precios: acá se elige de qué se trata, no cuánto vale.
  const rubros = /from\("obra_rubros"\)\.select\("([^"]+)"\)/.exec(datos);
  assert.ok(rubros, "los rubros se piden por columnas");
  assert.equal(rubros[1], "id,numero,descripcion,capitulo,capitulo_orden,orden,unidad,oculto,anulado_por_oc");
  // De los externos, nunca la llave de su enlace.
  assert.doesNotMatch(datos, /documento_accesos"\)\.select\("\*"\)|token/);
  assert.match(datos, /from\("documento_accesos"\)\.select\("id,nombre,empresa,email,vence_el,cortado_at"\)/);
  // Ninguna pantalla toca la base por su cuenta, salvo la lista de proyectos.
  for (const archivo of ["ConsultaNueva.jsx", "FichaDeConsulta.jsx", "ConsultasDelDocumento.jsx"]) {
    assert.doesNotMatch(leer(`../src/modules/consultas/${archivo}`), /supabase/, archivo);
  }
  assert.deepEqual([...leer("../src/modules/consultas/ModuloConsultas.jsx").matchAll(/supabase\.from\("(\w+)"\)/g)].map(m => m[1]), ["leads"]);
});

test("el rubro se elige en el presupuesto, al costado y sin precios; no en una lista desplegable", () => {
  const nueva = leer("../src/modules/consultas/ConsultaNueva.jsx");
  assert.match(nueva, /const Presupuesto = lazy\(\(\) => import\("\.\.\/controlObra\/PanelPresupuesto"\)\);/);
  assert.match(nueva, /<Presupuesto rubros=\{rubros\} busca=\{buscaRubro\} onBusca=\{setBuscaRubro\} sinPrecios/);
  assert.match(nueva, /className="presupuesto-al-costado"/, "con la misma clase: en el teléfono queda abajo, fijo");
  // Los únicos desplegables son el proyecto y a quién se le pregunta.
  assert.deepEqual([...nueva.matchAll(/<select aria-label="([^"]+)"/g)].map(m => m[1]), ["Proyecto de la consulta", "A quién se le pregunta"]);
  // Lo escrito queda en el aparato, y se suelta recién cuando la consulta quedó registrada.
  assert.match(nueva, /if \(hayBorrador\(b\)\) saveToStorage\(clave, b\);/);
  assert.ok(nueva.indexOf("const r = await nuevaConsulta(") < nueva.indexOf("localStorage.removeItem(claveDelBorrador(quien.id))"), "primero se registra");
});

test("el impacto se guarda solo, y la respuesta y lo escrito no se pierden por cerrar", () => {
  const ficha = leer("../src/modules/consultas/FichaDeConsulta.jsx");
  assert.match(ficha, /reloj\.current = setTimeout\(\(\) => guardarImpacto\(f\), 900\);/, "al escribir, cuando se deja de escribir");
  assert.match(ficha, /const tocarImpacto = cambio => \{ const f = \{ \.\.\.impacto, \.\.\.cambio \}; setImpacto\(f\); guardarImpacto\(f\); \};/, "al tocar un botón, ya");
  assert.match(ficha, /useEffect\(\(\) => \(\) => \{ if \(pendiente\.current\) guardarImpacto\(pendiente\.current\); \}, \[guardarImpacto\]\);/, "al salir, lo pendiente se guarda igual");
  assert.match(ficha, /if \(!c \|\| !cambioElImpacto\(c, f\)\) return;/, "si no cambió nada, no se guarda de nuevo");
  assert.doesNotMatch(ficha, /Guardar el impacto|Guardar impacto/, "no hay botón de guardar");
  assert.match(ficha, /if \(escrito\.modo && escrito\.texto\.trim\(\)\) saveToStorage\(clave, escrito\);/);
  // Cerrar la consulta no pide nada antes: el impacto puede quedar en «todavía no se sabe».
  assert.match(ficha, /onClick=\{\(\) => hacer\(\(\) => cerrar\(c, quien\)\)\}/);
  // Como se guarda solo —primero «sí», después el monto, después la nota—, lo que la
  // misma persona cambia de seguido es UNA línea de la historia, no una por paso.
  const sql = leer("../supabase/migrations/516_consultas_al_disenador.sql").replace(/--.*$/gm, "");
  assert.match(sql, /select \* into ultimo from public\.consulta_movimientos where consulta_id = c\.id order by id desc limit 1;\s+if ultimo\.que = 'impacto' and ultimo\.autor_id is not distinct from firma\.id and ultimo\.created_at > now\(\) - interval '10 minutes' then\s+update public\.consulta_movimientos set a = ahora::text, detalle = nota where id = ultimo\.id;\s+else\s+perform public\.consulta_anota\(c\.id, 'impacto', antes::text, ahora::text, nota, firma\.id, firma\.nombre\);/);
  assert.equal((sql.match(/update public\.consulta_movimientos/g) || []).length, 1, "es lo único de la historia que se retoca: el resto no se corrige");
  assert.doesNotMatch(sql, /update public\.consulta_movimientos set[^;]*\b(de|que|autor_id|autor_nombre|created_at)\s*=/, "y de esa línea no cambia de dónde partió, quién ni cuándo");
});

test("la fecha se cambia con su botón, y la consulta se le pasa a cualquiera menos a quien preguntó y a quien ya la tiene", () => {
  const ficha = leer("../src/modules/consultas/FichaDeConsulta.jsx");
  // La fecha es lo único que no se guarda solo: al escribirla con el teclado pasa por fechas a medio poner.
  assert.match(ficha, /value=\{fechaNueva\} disabled=\{ocupado\} onChange=\{e => setFechaNueva\(e\.target\.value\)\}/);
  assert.doesNotMatch(ficha, /onChange=\{e => [^}]*cambiarFecha\(/, "escribir la fecha no la guarda");
  assert.match(ficha, /disabled=\{ocupado \|\| !esFecha\(fechaNueva\) \|\| fechaNueva === fechaDeAntes\} onClick=\{\(\) => hacer\(\(\) => cambiarFecha\(c, fechaNueva, quien\)\)\}>Cambiar la fecha</);
  assert.match(ficha, /Dejarla como está/);
  assert.match(ficha, /const equipo = usuarios\.filter\(u => String\(u\.id\) !== String\(c\.creado_por\) && String\(u\.id\) !== String\(c\.responsable_id\)\);/);
  assert.match(ficha, /const vigentes = externos\.filter\(a => estadoDelAcceso\(a, hoy\)\.vale && String\(a\.id\) !== String\(c\.acceso_id\)\);/);
});

test("Consultas va adentro de Observaciones, detrás del permiso del CDE, y se carga recién al abrirla", () => {
  const app = leer("../src/App.jsx");
  // El número se pide solo para quien tiene el CDE: a los demás no les sale nada de esto, y en
  // una base sin la 516 cada pedido sería un aviso de error para Hernán.
  assert.match(app, /const conElCde = crearPuede\(usuario, permisos, permisosUsuario\)\("cde\.ver"\);/);
  assert.match(app, /if \(miId && conElCde\) misConsultas\(miId\)\.then\(setMisCons\)\.catch\(\(\) => \{\}\);\s+else setMisCons\(antes => \(antes\.length \? \[\] : antes\)\);\s+\}, \[miId, conElCde\]\);/);
  assert.equal((app.match(/misConsultas\(/g) || []).length, 1, "no se pide en ningún otro lado: tampoco al cargar la app para todos");
  assert.ok(app.indexOf("const conElCde =") < app.indexOf("if (!usuario) return <LoginScreen"), "los hooks van antes de la pantalla de ingreso");
  assert.match(app, /const conCde = users\.filter\(u => crearPuede\(u, permisos, permisosUsuario\)\("cde\.ver"\)\);/, "del equipo se le pregunta a quien puede entrar a responder");

  // «La A» (14/12/2026): quien ve Observaciones tiene las consultas ahí adentro. Pedir «consultas»
  // —desde un documento, o porque ahí había quedado— lleva a Observaciones.
  assert.match(app, /const consultasEnObservaciones = puede\("cde\.ver"\) && puede\("observaciones\.ver"\);/);
  assert.match(app, /const vista = vistaQueToca === "consultas" && consultasEnObservaciones \? "observaciones" : vistaQueToca;/);
  // Las que esperan se suman al número de Observaciones, que es por donde se entra. (Desde el 16/12/2026 ese
  // número cuenta las observaciones que NO son de un punch list: esas van en su entrada del menú.)
  assert.match(app, /observaciones: mias\.observaciones\.length \+ \(consultasEnObservaciones \? misCons\.length : 0\)/);
  // Observaciones recibe lo de las consultas solo si la persona tiene el CDE.
  assert.match(app, /<ModuloObservaciones currentUser=\{usuario\} users=\{users\} puede=\{puede\} nivelProyecto=\{nivelObra\}\s+consultas=\{puede\("cde\.ver"\) \? \{\s+esperan: misCons, gente: conCde, nivel: nivelProyecto,\s+pedido: consultaPedida, onPedidoTomado: \(\) => setConsultaPedida\(null\), onCambio: refrescarConsultas,/);
  // La pantalla suelta queda para quien tiene el CDE y no ve Observaciones: si no, no tendría por dónde entrar.
  assert.match(app, /const ModuloConsultas = lazy\(\(\) => import\("\.\/modules\/consultas\/ModuloConsultas"\)\);/);
  assert.match(app, /\{puede\("cde\.ver"\) && !consultasEnObservaciones && vista === "consultas" && \(\s+<ModuloConsultas /);

  // En el menú, «Consultas» no sale junto con «Observaciones».
  const menu = leer("../src/components/Sidebar.jsx");
  assert.match(menu, /puede\("cde\.ver"\) && !puede\("observaciones\.ver"\) && item\("consultas", "Consultas", MessageCircleQuestion, "Consultas"\),\s+\]\],/);
  assert.equal((menu.match(/item\("consultas"/g) || []).length, 1);

  // En Observaciones: la pestaña, detrás del CDE, cargada recién al abrirla, con el proyecto puesto.
  const obs = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(obs, /const Consultas = lazy\(\(\) => import\("\.\.\/consultas\/ModuloConsultas"\)\);/);
  assert.match(obs, /const ConsultasDeLaObservacion = lazy\(\(\) => import\("\.\.\/consultas\/ConsultasDeLaObservacion"\)\);/);
  assert.doesNotMatch(obs, /^import .*consultas\/(ModuloConsultas|datos|ConsultasDeLaObservacion)/m, "del módulo de consultas, de entrada, solo las reglas: lo demás se carga al usarlo");
  assert.match(obs, /const conConsultas = conPlanos && !!consultas;/);
  assert.match(obs, /\.\.\.\(conConsultas \? \[\["consultas", "Consultas", esperanPor\[lead\.id\] \|\| 0\]\] : \[\]\)\]/, "la pestaña va al final, con las que esperan en este proyecto");
  assert.match(obs, /\{solapa === "consultas" && conConsultas && \(\s+<Suspense fallback=\{cargandoConsultas\}>\s+<Consultas key=\{lead\.id\} proyecto=\{lead\} /);
  // Quien no tiene el CDE no le pide nada a las tablas de consultas.
  assert.match(obs, /if \(!leadId \|\| !conConsultas\) \{ setConsultasDe\(\{\}\); return; \}/);
  assert.equal((obs.match(/consultasDeObservaciones\(/g) || []).length, 1);
  // En la lista de proyectos: cuántas esperan en cada uno, y la lista de todos.
  // (En «Punch list», que es esta misma pantalla, ese lugar dice cuánto le falta al punch list del proyecto.)
  assert.match(obs, /\{!enPunchList && esperanPor\[l\.id\] > 0 && \(\s+<span className="consultas-que-esperan"[^>]*>\s+\{teEsperanDice\(esperanPor\[l\.id\]\)\}/);
  assert.match(obs, /const esperanPor = conConsultas \? cuantasPorProyecto\(consultas\.esperan \|\| \[\]\) : \{\};/);
  assert.match(obs, /Consultas de todos los proyectos/);
  // En cada observación: «Consultar al diseñador», con la observación y su plano.
  assert.match(obs, /setPedidoDeConsulta\(\{ nueva: pedidoDesdeObservacion\(o, documentoId\) \}\);\s+setSolapa\("consultas"\);/);
  assert.match(obs, /onAbrir=\{abrirConsulta\} onConsultar=\{puedeAnotar \? \(\) => consultarAlDisenador\(o\) : undefined\}/);
  // Al entrar a OTRO proyecto no queda la recorrida elegida en el anterior ni lo que se estaba por anotar: eran de
  // aquella obra. Al volver al mismo —salir sin querer— lo escrito sigue ahí, como antes de este cambio.
  assert.match(obs, /const entrarA = useCallback\(proyecto => \{\s+setObservaciones\(\[\]\); setEnSuPlano\(\[\]\); setAbierta\(null\);/);
  // (Desde el 16/12/2026 tampoco quedan sus recorridas: en «Punch list» se elegiría sola una lista de la otra obra.)
  assert.match(obs, /if \(proyecto && String\(proyecto\.id\) !== String\(ultimoProyecto\.current\)\) \{ setRecorridaSel\(null\); setNueva\(null\); setNuevaRec\(null\); setRecorridas\(\[\]\); \}\s+if \(proyecto\) ultimoProyecto\.current = proyecto\.id;\s+setLead\(proyecto\);/);
  assert.equal(obs.split("setLead(").length, 2, "al proyecto se entra y se sale por un solo lugar");
  assert.equal((obs.match(/setLead\(/g) || []).length, 1, "se entra y se sale de un proyecto por un solo lugar");

  // La lista, adentro de un proyecto: no pide la lista de proyectos, y trae solo las de ese.
  const lista = leer("../src/modules/consultas/ModuloConsultas.jsx");
  assert.match(lista, /const fijo = proyecto \? String\(proyecto\.id\) : "";\s+useEffect\(\(\) => \{\s+if \(fijo\) return;\s+supabase\.from\("leads"\)/);
  assert.match(lista, /cargarConsultas\(ids \? ids\.split\(","\)\.map\(Number\) : \[\], fijo \? null : usuarioId\)/);
  assert.match(lista, /\{!fijo && <div style=\{\{ fontSize: 20, fontWeight: 700, color: colors\.ink \}\}>Consultas<\/div>\}/);
  assert.match(lista, /setNueva\(fijo \? \{ \.\.\.pedido\.nueva, leadId: fijo, fijo: true \} : pedido\.nueva\)/);
  // La nueva: adentro de un proyecto no se elige otro, y la observación viaja hasta la base.
  const nueva = leer("../src/modules/consultas/ConsultaNueva.jsx");
  assert.match(nueva, /const fijo = !!pedida\?\.fijo && !!lead;/);
  assert.match(nueva, /\{!fijo && \(\s+<label[^>]*><span style=\{etiqueta\}>Proyecto<\/span>/);
  assert.match(nueva, /observacionId: b\.observacionId, aQuien, quien \}\);/);
  assert.match(nueva, /onChange=\{e => poner\(\{ leadId: e\.target\.value, documentoId: "", rubroId: "", observacionId: "", observacionTitulo: "", para:/, "con otro proyecto, la observación se suelta");
  const datos = leer("../src/modules/consultas/datos.js");
  assert.match(datos, /\.\.\.\(numero\(observacionId\) \? \{ p_observacion_id: numero\(observacionId\) \} : \{\}\),/, "la que no sale de una observación se pide igual que siempre");
  // La ficha: la observación con sus fotos, para quien ve Observaciones; a los demás, solo de cuál salió.
  const ficha = leer("../src/modules/consultas/FichaDeConsulta.jsx");
  assert.match(ficha, /const DeLaObservacion = lazy\(\(\) => import\("\.\/DeLaObservacion"\)\);/);
  assert.match(ficha, /\{de\.observacion && \(c\.observacion_id && onVerObservacion \? \(/);
  assert.match(leer("../src/modules/consultas/DeLaObservacion.jsx"), /observacionDeLaConsulta\(observacionId\)/);
  assert.match(datos, /from\("observacion_fotos"\)\.select\("id,storage_path,descripcion,momento,created_at"\)\.eq\("observacion_id", observacionId\)\.eq\("momento", "problema"\)/, "las fotos de cómo estaba");

  // En la ficha de un documento: sus consultas, y «Consultar sobre este documento».
  const fichaDoc = leer("../src/modules/documentos/FichaDocumento.jsx");
  assert.match(fichaDoc, /const ConsultasDelDocumento = lazy\(\(\) => import\("\.\.\/consultas\/ConsultasDelDocumento"\)\);/);
  assert.match(fichaDoc, /\{onConsulta && <Suspense fallback=\{null\}><ConsultasDelDocumento documento=\{documento\} onConsulta=\{onConsulta\} \/><\/Suspense>\}/);
  const delDocumento = leer("../src/modules/consultas/ConsultasDelDocumento.jsx");
  assert.match(delDocumento, /onConsulta\(\{ nueva: \{ leadId: documento\.lead_id, documentoId \} \}\)/);
  assert.match(delDocumento, /onClick=\{\(\) => onConsulta\(\{ abrir: c\.id, leadId: c\.lead_id \}\)\}/, "con su proyecto: así se abre en la pestaña de ese proyecto");
  // Ningún archivo del módulo pasa las 1.500 líneas, ni Observaciones con lo nuevo.
  for (const archivo of ["reglas.js", "datos.js", "ModuloConsultas.jsx", "ConsultaNueva.jsx", "FichaDeConsulta.jsx", "ConsultasDelDocumento.jsx", "ConsultasDeLaObservacion.jsx", "DeLaObservacion.jsx", "constanciaPdf.js"]) {
    assert.ok(leer(`../src/modules/consultas/${archivo}`).split("\n").length < 1500, archivo);
  }
  assert.ok(obs.split("\n").length < 1500, "ModuloObservaciones.jsx");
});
