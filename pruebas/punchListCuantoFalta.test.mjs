// El punch list: CUÁNTO FALTA, CUÁNTO ESPERA EL VISTO BUENO, Y EL NÚMERO DEL MENÚ (CDE).
//
// Hernán, 25/12/2026: «Veo un (1) en el dashboard de punch list. En el punch
// list dice 40 de 40, eso quiere decir que no se ha resuelto nada lo que no es
// asi». Y cuando se le propuso el cambio: «Si..... y el (1 engaña) deberíamos
// saber cuantas están por resolver... todos, de ahi cada usuario puede saber
// cuantas le faltan».
//
// Eran dos cuentas que decían menos de lo que parecían:
//  · «Faltan 40 de 40» contaba todo lo que no estaba CERRADO —terminado, con
//    nuestro visto bueno y con el del cliente—: una actividad terminada seguía
//    «faltando» hasta que el cliente contestara por su enlace;
//  · el «(1)» del menú y del tablero era solo lo que esa persona tenía A SU
//    CARGO, no lo que le faltaba al punch list.
//
// Ahora FALTA lo que nadie marcó terminado; lo terminado no falta: ESPERA EL
// VISTO BUENO, y se cuenta aparte; y el número del menú son TODAS las que
// están por resolver, con las de cada uno al lado.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { estaPorResolver, esperaElVistoBueno, leFaltaAlPunto, faltanYEsperanDice } from "../src/modules/observaciones/entrega/estadosDelPunto.js";
import {
  avanceDe, fraseDelAvance, detalleDelAvance, enLaListaDeProyectosDice, elPunchListDeAcaDice, punchListPorProyecto,
  avancePorResponsable, aCadaResponsableDice, porResolverEnTotal, numeroDelPunchList, SIN_RESPONSABLE,
} from "../src/modules/observaciones/entrega/listaDeEntrega.js";
import { aQuienesMandar, cuantoLeFalta, cuantoFaltaDeLaLista, estaCompleta } from "../src/modules/observaciones/entrega/responsablesDeEntrega.js";
import { filasDeLaLista, resumenDeLaLista } from "../src/modules/observaciones/entrega/filasDeEntrega.js";
import { avisosDelTablero } from "../src/lib/avisos.js";
import { cuentaDeLaLista } from "../api/_avisoDeEntrega.js";
import { listasQueVe } from "../api/_entregaDelExterno.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const ENTREGA = "../src/modules/observaciones/entrega/";
const pantalla = sinComentarios(leer("../src/modules/observaciones/ModuloObservaciones.jsx"));
const panel = sinComentarios(leer(`${ENTREGA}PanelDeEntrega.jsx`));
const pdf = sinComentarios(leer(`${ENTREGA}pdfDeEntrega.js`));
const app = sinComentarios(leer("../src/App.jsx"));

// ── Las actividades de las pruebas ──
// Como llegan de la base. Terminada es `resuelta`; con nuestro visto bueno, `verificada`; y cerrada, además, con el
// visto bueno que el cliente dio por su enlace DESPUÉS de que se terminó.
const TERMINO = "2026-12-20T15:00:00Z", DESPUES = "2026-12-21T09:00:00Z";
const punto = (id, estado = "abierta", mas = {}) => ({ id, recorrida_id: 7, estado, titulo: `Actividad ${id}`, visible_cliente: true, ...mas });
const terminada = (id, mas = {}) => punto(id, "resuelta", { resuelta_at: TERMINO, ...mas });
const conNuestroVisto = (id, mas = {}) => punto(id, "verificada", { resuelta_at: TERMINO, ...mas });
const cerrada = (id, mas = {}) => punto(id, "verificada", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: true, ...mas });
const serie = (desde, cuantas, hacer) => Array.from({ length: cuantas }, (_, i) => hacer(desde + i));
// La lista que vio Hernán: 40 actividades, 15 ya terminadas.
const LA_DE_HERNAN = [...serie(1, 25, id => punto(id)), ...serie(26, 15, id => terminada(id))];

// ── La regla ────────────────────────────────────────────────────────────────

test("FALTA lo que nadie marcó terminado, esté abierta o ejecutándose; lo terminado no falta: ESPERA EL VISTO BUENO hasta estar cerrado", () => {
  const enEjecucion = punto(2, "abierta", { fecha_limite: "2026-12-27", hora_ingreso: "08:00" });
  const dijoQueNo = conNuestroVisto(6, { cliente_visto_at: DESPUES, cliente_conforme: false });
  const soloParaAdentro = conNuestroVisto(7, { visible_cliente: false });   // sin el cliente, se cierra con nuestro visto bueno
  const casos = [punto(1), enEjecucion, punto(3, "en_proceso"), terminada(4), conNuestroVisto(5), dijoQueNo, soloParaAdentro, cerrada(8), punto(9, "anulada")];
  assert.deepEqual(casos.map(estaPorResolver), [true, true, true, false, false, false, false, false, false]);
  assert.deepEqual(casos.map(esperaElVistoBueno), [false, false, false, true, true, true, false, false, false]);
  // «Sin cerrar» son las dos cosas juntas: lo que falta y lo que espera. Es lo que antes se llamaba «lo que falta».
  assert.deepEqual(casos.map(leFaltaAlPunto), casos.map(o => estaPorResolver(o) || esperaElVistoBueno(o)));
  assert.deepEqual([estaPorResolver(null), esperaElVistoBueno(null), estaPorResolver(undefined)], [false, false, false]);
});

test("LO QUE VIO HERNÁN: 40 actividades, 15 terminadas. Decía «Faltan 40 de 40»; dice «Faltan 25 de 40 · 15 esperan visto bueno»", () => {
  const a = avanceDe(LA_DE_HERNAN);
  assert.deepEqual([a.total, a.faltan, a.esperan, a.sinCerrar, a.cerradas], [40, 25, 15, 40, 0]);
  assert.equal(fraseDelAvance(a), "Faltan 25 de 40 · 15 esperan visto bueno");
  assert.equal(detalleDelAvance(a), "25 abiertas · 15 terminadas", "abajo, cuántas hay en cada estado: eso no cambió");
  // Con nuestro visto bueno y sin el del cliente siguen esperando: el del cliente lo da solo él, por su enlace.
  const conElNuestro = [...serie(1, 25, id => punto(id)), ...serie(26, 15, id => conNuestroVisto(id))];
  assert.equal(fraseDelAvance(avanceDe(conElNuestro)), "Faltan 25 de 40 · 15 esperan visto bueno");
  // Con los dos vistos buenos están cerradas: ya no esperan nada.
  const conLosDos = [...serie(1, 25, id => punto(id)), ...serie(26, 15, id => cerrada(id))];
  assert.equal(fraseDelAvance(avanceDe(conLosDos)), "Faltan 25 de 40");
  assert.equal(detalleDelAvance(avanceDe(conLosDos)), "25 abiertas · 15 cerradas");
  // Las que se están ejecutando también faltan: nadie las marcó terminadas.
  const conDos = LA_DE_HERNAN.map(o => (o.id <= 2 ? { ...o, fecha_limite: "2026-12-27" } : o));
  const deLosPuntos = { 1: { hora_ingreso: "08:00" }, 2: { hora_ingreso: "14:30" } };
  assert.deepEqual([avanceDe(conDos, deLosPuntos).ejecutando, avanceDe(conDos, deLosPuntos).faltan, fraseDelAvance(avanceDe(conDos, deLosPuntos))], [2, 25, "Faltan 25 de 40 · 15 esperan visto bueno"]);
  // Lo cancelado no cuenta: ni falta ni espera.
  assert.equal(fraseDelAvance(avanceDe([...LA_DE_HERNAN, punto(41, "anulada")])), "Faltan 25 de 40 · 15 esperan visto bueno");
});

test("con TODO TERMINADO ya no dice que falta todo: «Todo terminado · 40 esperan visto bueno»; y con todo cerrado, que está cerrado", () => {
  const todasTerminadas = serie(1, 40, id => terminada(id));
  assert.equal(fraseDelAvance(avanceDe(todasTerminadas)), "Todo terminado · 40 esperan visto bueno");
  assert.equal(fraseDelAvance(avanceDe([...serie(1, 37, id => cerrada(id)), ...serie(38, 3, id => terminada(id))])), "Todo terminado · 3 esperan visto bueno");
  assert.equal(fraseDelAvance(avanceDe([terminada(1)])), "Todo terminado · 1 espera visto bueno");
  assert.equal(fraseDelAvance(avanceDe(serie(1, 40, id => cerrada(id)))), "Las 40 observaciones están cerradas.");
  assert.equal(fraseDelAvance(avanceDe([])), "Todavía no hay nada anotado.");
});

test("la cuenta se escribe igual en todos lados: en singular cuando es una, y sin decir nada cuando no hay nada que decir", () => {
  const dice = (total, faltan, esperan) => faltanYEsperanDice({ total, faltan, esperan });
  assert.deepEqual([dice(40, 25, 15), dice(40, 1, 1), dice(40, 3, 0), dice(40, 0, 40), dice(1, 0, 1), dice(1, 1, 0)],
    ["Faltan 25 de 40 · 15 esperan visto bueno", "Falta 1 de 40 · 1 espera visto bueno", "Faltan 3 de 40", "Todo terminado · 40 esperan visto bueno", "Todo terminado · 1 espera visto bueno", "Falta 1 de 1"]);
  // Con todo cerrado, o sin puntos, no dice nada: «Completo», «están cerradas»… lo dice cada lugar a su modo.
  assert.deepEqual([dice(40, 0, 0), dice(0, 0, 0), faltanYEsperanDice(null), faltanYEsperanDice({}), faltanYEsperanDice({ total: 5 })], ["", "", "", "", ""]);
  assert.equal(faltanYEsperanDice({ total: 5, faltan: 2 }), "Faltan 2 de 5", "sin el dato de cuántas esperan, no se inventa");
  // En medio de un renglón, en minúscula.
  assert.deepEqual([faltanYEsperanDice({ total: 5, faltan: 2, esperan: 1 }, { minuscula: true }), faltanYEsperanDice({ total: 5, faltan: 0, esperan: 3 }, { minuscula: true })],
    ["faltan 2 de 5 · 1 espera visto bueno", "todo terminado · 3 esperan visto bueno"]);
});

// ── En la lista de proyectos, y en Observaciones ────────────────────────────

test("en la lista de proyectos de «Punch list» cada proyecto dice lo mismo, y está COMPLETO, en verde, recién con todo cerrado", () => {
  const de = puntos => punchListPorProyecto([{ id: 7, lead_id: 3 }], puntos)[3];
  assert.deepEqual([de(LA_DE_HERNAN).dice, de(LA_DE_HERNAN).completo], ["Faltan 25 de 40 · 15 esperan visto bueno", false]);
  const todasTerminadas = serie(1, 40, id => terminada(id));
  assert.deepEqual([de(todasTerminadas).dice, de(todasTerminadas).completo], ["Todo terminado · 40 esperan visto bueno", false], "terminado no es completo: falta el visto bueno");
  const todasCerradas = serie(1, 40, id => cerrada(id));
  assert.deepEqual([de(todasCerradas).dice, de(todasCerradas).completo], ["Completo · 40 puntos", true]);
  assert.equal(enLaListaDeProyectosDice(avanceDe(LA_DE_HERNAN)), "Faltan 25 de 40 · 15 esperan visto bueno");
  // Arriba de la lista, el verde es lo mismo: nada sin cerrar.
  assert.match(panel, /const lista = avance\.total > 0 && !avance\.sinCerrar;/);
  // La explicación de abajo dice la regla de ahora, al equipo y al Externo: ya no «falta lo que todavía no está cerrado».
  assert.match(panel, /Falta lo que nadie marcó terminado\. Lo terminado espera el visto bueno: un punto se cierra con el nuestro y el del cliente, que lo da en su enlace cuando el punto ya está terminado\./);
  assert.match(sinComentarios(leer(`${ENTREGA}ListaDelExterno.jsx`)), /Falta lo que nadie marcó terminado\. Lo terminado espera el visto bueno: un punto se cierra con el del equipo y el del cliente\./);
  for (const archivo of ["PanelDeEntrega.jsx", "ListaDelExterno.jsx"]) assert.ok(!/Falta lo que todavía no está cerrado/.test(leer(`${ENTREGA}${archivo}`)), archivo);
  // Y en Observaciones, a quien tiene la entrada «Punch list» se le dice con las dos cuentas.
  assert.equal(elPunchListDeAcaDice(LA_DE_HERNAN), "El punch list de este proyecto tiene 40 puntos: faltan 25 y 15 esperan visto bueno.");
  assert.equal(elPunchListDeAcaDice(todasTerminadas), "El punch list de este proyecto tiene 40 puntos: están todos terminados y 40 esperan visto bueno.");
  assert.equal(elPunchListDeAcaDice(todasCerradas), "El punch list de este proyecto está completo: sus 40 puntos están cerrados.");
});

// ── Por responsable ─────────────────────────────────────────────────────────

test("POR RESPONSABLE: a quien terminó lo suyo no le falta; lo que terminó espera el visto bueno", () => {
  const lista = [
    punto(1, "abierta", { responsable_externo: "Carpintería Ruiz" }), terminada(2, { responsable_externo: "Carpintería Ruiz" }), cerrada(3, { responsable_externo: "Carpintería Ruiz" }),
    terminada(4, { responsable_externo: "Pintor Gómez" }), conNuestroVisto(5, { responsable_externo: "Pintor Gómez" }),
    cerrada(6, { responsable_externo: "Vidriero" }), punto(7), punto(8, "anulada", { responsable_externo: "Vidriero" }),
  ];
  const porQuien = avancePorResponsable(lista, {});
  assert.deepEqual(porQuien.map(g => [g.nombre, g.total, g.faltan, g.esperan, g.sinCerrar]), [
    ["Carpintería Ruiz", 3, 1, 1, 2],
    ["Pintor Gómez", 2, 0, 2, 2],     // terminó todo: va después de quien todavía tiene algo por resolver
    ["Vidriero", 1, 0, 0, 0],
    [SIN_RESPONSABLE, 1, 1, 0, 1],
  ]);
  assert.deepEqual(porQuien.map(aCadaResponsableDice), ["falta 1 de 3 · 1 espera visto bueno", "todo terminado · 2 esperan visto bueno", "la suya está cerrada", "falta 1 de 1"]);
  // La suma de lo de cada uno es la de la lista (acá ningún punto es de dos personas).
  const a = avanceDe(lista);
  assert.deepEqual([porQuien.reduce((t, g) => t + g.faltan, 0), porQuien.reduce((t, g) => t + g.esperan, 0)], [a.faltan, a.esperan]);
  // En la pantalla: el renglón de cada uno, y en verde recién con todo lo suyo cerrado.
  assert.match(panel, /<span className="cuanto-le-falta-a-cada-uno" style=\{\{ color: g\.sinCerrar \? colors\.inkSoft : colors\.success \}\}>\s+\{aCadaResponsableDice\(g\)\}\s+<\/span>/);
  // En el PDF, la tabla lleva las dos cuentas, cada una en su columna.
  assert.match(pdf, /head: \[\["Quién la arregla", "Tiene", "Le faltan", "Esperan visto bueno"\]\],\s+body: porQuien\.map\(g => \[papel\(g\.nombre\), String\(g\.total\), String\(g\.faltan\), String\(g\.esperan\)\]\),/);
  // Y al mandarle la lista a cada responsable, lo mismo.
  const q = aQuienesMandar({ observaciones: lista, responsables: {}, usuarios: [], accesos: [], avisos: [] });
  assert.deepEqual(q.sueltos.map(f => [f.nombre, cuantoLeFalta(f)]),
    [["Carpintería Ruiz", "falta 1 de 3 · 1 espera visto bueno"], ["Pintor Gómez", "todo terminado · 2 esperan visto bueno"], ["Vidriero", "el suyo está cerrado"]]);
});

// ── La misma cuenta en la pantalla, en el correo y en el enlace del Externo ─

test("la pantalla, el correo y el enlace del Externo cuentan con la misma regla: los mismos puntos dan los mismos números", () => {
  const a = avanceDe(LA_DE_HERNAN);
  const deLaPantalla = { total: a.total, faltan: a.faltan, esperan: a.esperan };
  assert.deepEqual(cuentaDeLaLista(LA_DE_HERNAN), deLaPantalla, "el pie del correo");
  // Un Externo con un punto a su cargo ve la lista entera (acá todos los puntos se le muestran al cliente).
  const ruiz = { id: 31, lead_id: 3, nombre: "Carpintería Ruiz", empresa: "", email: "", token: "a".repeat(48), vence_el: null, cortado_at: null };
  const conLoSuyo = LA_DE_HERNAN.map(o => (o.id === 1 || o.id === 26 ? { ...o, responsable_externo: "Carpintería Ruiz" } : o));
  const [suLista] = listasQueVe({ acceso: ruiz, recorridos: [{ id: 7, fecha: "2026-12-22", tipo: "entrega", cerrada_at: null }], observaciones: conLoSuyo, fotos: [], responsables: [], firmadas: {}, hoy: "2026-12-25" });
  assert.deepEqual({ total: suLista.total, faltan: suLista.faltan, esperan: suLista.esperan }, deLaPantalla, "su página");
  assert.equal(cuantoFaltaDeLaLista(suLista), "Faltan 25 de 40 · 15 esperan visto bueno");
  assert.deepEqual(cuentaDeLaLista(conLoSuyo, ruiz), deLaPantalla, "y el correo que se le manda a él");
  // De lo suyo se le sigue diciendo aparte: uno por arreglar, y el otro ya lo marcó.
  assert.deepEqual([suLista.mios, suLista.meFaltan, suLista.porHacer], [2, 2, 1]);
  // Su lista está completa, en verde, recién cuando no falta ninguno ni espera ninguno.
  assert.deepEqual([estaCompleta(suLista), estaCompleta({ total: 40, faltan: 0, esperan: 40 }), estaCompleta({ total: 40, faltan: 0, esperan: 0 })], [false, false, true]);
  const servidor = sinComentarios(leer("../api/_entregaDelExterno.js"));
  assert.match(servidor, /total: vivos\.length, faltan: vivos\.filter\(estaPorResolver\)\.length, esperan: vivos\.filter\(esperaElVistoBueno\)\.length,/);
});

// ── Lo que trae también lo terminado ya no se llama «lo que falta» ─────────

test("el filtro y el PDF que traen también lo terminado se llaman «Sin cerrar»: muestran lo mismo que antes, con un nombre que no promete otra cosa", () => {
  // Lo que traen no cambió: todo lo que no está cerrado ni cancelado, también lo terminado (ahí se da el visto bueno).
  const lista = [punto(1), terminada(2), cerrada(3), punto(4, "anulada")];
  assert.deepEqual(filasDeLaLista(lista, { soloLoQueFalta: true }).map(f => f.id), [1, 2]);
  assert.match(pantalla, /\{ id: "faltan", dice: "Sin cerrar", n: deEsos\.filter\(leFaltaAlPunto\)\.length, pista: "Todo lo que no está cerrado ni cancelado: lo que falta terminar y lo terminado que espera el visto bueno\./);
  assert.match(pantalla, /queEstado === "faltan" \? "No queda nada sin cerrar: todos los puntos están cerrados o cancelados\."/);
  assert.match(panel, /onChange=\{e => setSoloLoQueFalta\(e\.target\.checked\)\} \/> Solo sin cerrar/);
  assert.match(pdf, /soloLoQueFalta \? "Lista de entrega: sin cerrar" : "Lista de entrega"/);
  assert.match(pdf, /\(soloLoQueFalta \? "SUS PUNTOS SIN CERRAR" : "SUS PUNTOS"\) : soloLoQueFalta \? "SIN CERRAR" : "LOS PUNTOS"/);
  assert.match(pdf, /soloLoQueFalta && avance\.total \? "Está todo cerrado\." : "Todavía no hay nada anotado\."/);
  const mensaje = resumenDeLaLista({ proyecto: "Casa Pérez", fecha: "2026-12-22", avance: avanceDe(lista), filas: filasDeLaLista(lista, { soloLoQueFalta: true }), soloLoQueFalta: true });
  assert.deepEqual(mensaje.split("\n").slice(0, 3), ["Lista de entrega · Casa Pérez", "Recorrido del 22/12/2026 · solo sin cerrar", "Falta 1 de 3 · 1 espera visto bueno"]);
  // Ningún nombre viejo quedó a la vista: «lo que falta» ahora es otra cuenta.
  for (const [donde, fuente] of [["la pantalla", pantalla], ["el panel", panel], ["el PDF", pdf], ["el mensaje", sinComentarios(leer(`${ENTREGA}filasDeEntrega.js`))]]) {
    assert.ok(!/"Lo que falta"|Solo lo que falta|solo lo que falta|LO QUE (LE )?FALTA|No falta nada/.test(fuente), `en ${donde}`);
  }
});

// ── El número del menú y el aviso del tablero ───────────────────────────────

test("EL NÚMERO DE «PUNCH LIST» EN EL MENÚ son todas las que están por resolver en los proyectos que esa persona ve: la suma de los «Faltan» de su lista de proyectos", () => {
  const listas = [{ id: 7, lead_id: 3 }, { id: 8, lead_id: 3 }, { id: 9, lead_id: 5 }, { id: 10, lead_id: 6 }];
  const puntos = [
    ...LA_DE_HERNAN,                                                                       // proyecto 3, lista 7: faltan 25
    punto(101, "abierta", { recorrida_id: 8 }), terminada(102, { recorrida_id: 8 }),         // proyecto 3, su otra lista: falta 1
    punto(201, "en_proceso", { recorrida_id: 9 }), punto(202, "abierta", { recorrida_id: 9 }), punto(203, "anulada", { recorrida_id: 9 }),   // proyecto 5: faltan 2
    cerrada(301, { recorrida_id: 10 }),                                                    // proyecto 6: completo
  ];
  const deCada = punchListPorProyecto(listas, puntos);
  assert.deepEqual([deCada[3].dice, deCada[5].dice, deCada[6].dice], ["Faltan 26 de 42 · 16 esperan visto bueno", "Faltan 2 de 2", "Completo · 1 punto"]);
  assert.equal(porResolverEnTotal(deCada, [{ id: 3 }, { id: 5 }, { id: 6 }, { id: 99 }]), 28, "todas, también las que no tiene a su cargo");
  assert.equal(porResolverEnTotal(deCada, [{ id: 5 }]), 2, "quien entra a un solo proyecto cuenta las de ese: no las de un proyecto que no ve");
  assert.equal(porResolverEnTotal(deCada, []), 0);
  assert.equal(porResolverEnTotal({}, [{ id: 3 }]), 0, "sin ningún punch list, cero");
  // Si no se pudo leer, no se sabe: no es cero.
  assert.deepEqual([porResolverEnTotal(null, [{ id: 3 }]), porResolverEnTotal(undefined, [{ id: 3 }])], [null, null]);

  // Hernán veía «1»: la que tenía a su cargo. Ahora ve las 28; y si no se pudo saber, las suyas, como antes.
  assert.deepEqual([numeroDelPunchList(28, 1), numeroDelPunchList(null, 1), numeroDelPunchList(undefined, 3), numeroDelPunchList(0, 0), numeroDelPunchList(null, 0)], [28, 1, 3, 0, 0]);
  assert.equal(numeroDelPunchList(0, 2), 2, "nunca menos que las suyas: una a su cargo en un proyecto que no ve sigue contando");
  assert.match(app, /punchList: numeroDelPunchList\(punchListPorResolver, mias\.puntos\.length\),/);
});

test("EL AVISO DEL TABLERO dice todas las que están por resolver y, al lado, cuántas tiene a su cargo quien mira", () => {
  const urgente = { id: 1, prioridad: "urgente" }, comun = { id: 2, prioridad: "media" };
  const aviso = datos => avisosDelTablero(datos).find(a => a.clave === "punch-list");
  const campos = a => a && [a.cuenta, a.texto, a.detalle, a.tono, a.vista];
  assert.deepEqual(campos(aviso({ punchList: [comun], punchListPorResolver: 25 })), [25, "actividades de punch list por resolver", "1 a tu cargo", "atencion", "punchList"]);
  assert.deepEqual(campos(aviso({ punchList: [urgente, comun], punchListPorResolver: 25 })), [25, "actividades de punch list por resolver", "2 a tu cargo, 1 urgente", "peligro", "punchList"]);
  assert.deepEqual(campos(aviso({ punchList: [urgente, { ...urgente, id: 3 }], punchListPorResolver: 25 })), [25, "actividades de punch list por resolver", "2 a tu cargo, 2 urgentes", "peligro", "punchList"]);
  // Quien no tiene ninguna a su cargo igual sabe cuántas hay: va sin el color de «te toca».
  assert.deepEqual(campos(aviso({ punchList: [], punchListPorResolver: 25 })), [25, "actividades de punch list por resolver", "Ninguna a tu cargo", "normal", "punchList"]);
  assert.deepEqual(campos(aviso({ punchList: [], punchListPorResolver: 1 })), [1, "actividad de punch list por resolver", "Ninguna a tu cargo", "normal", "punchList"]);
  // Sin nada por resolver no hay aviso.
  assert.equal(aviso({ punchList: [], punchListPorResolver: 0 }), undefined);
  assert.equal(aviso({ punchList: [], punchListPorResolver: null }), undefined);
  assert.equal(aviso({}), undefined);
  // Si no se pudo saber cuántas hay entre todos, se dicen las suyas, y se dice que son las suyas.
  assert.deepEqual(campos(aviso({ punchList: [comun], punchListPorResolver: null })), [1, "actividad de punch list a tu cargo, por resolver", "", "atencion", "punchList"]);
  assert.deepEqual(campos(aviso({ punchList: [urgente, comun] })), [2, "actividades de punch list a tu cargo, por resolver", "1 urgente", "peligro", "punchList"]);
  // Nunca menos que las suyas.
  assert.deepEqual(campos(aviso({ punchList: [urgente, comun], punchListPorResolver: 1 })), [2, "actividades de punch list por resolver", "2 a tu cargo, 1 urgente", "peligro", "punchList"]);
  assert.match(app, /punchList: mias\.puntos,\s+punchListPorResolver,/);
});

test("se cuenta SOLO para quien tiene «Punch list»: al entrar, al ir al tablero y cuando algo cambia adentro. Si no se pudo leer, no se inventa un número", () => {
  assert.match(app, /const \[punchListDeCada, setPunchListDeCada\] = useState\(null\);/);
  assert.match(app, /if \(!miId \|\| !conElPunchList\) \{ setPunchListDeCada\(null\); return; \}/, "a quien no tiene la entrada no se le pide nada a la base");
  // Las mismas listas y la misma regla que la lista de proyectos de «Punch list»: no hay una segunda cuenta que pueda decir otra cosa.
  assert.match(app, /import\("\.\/modules\/observaciones\/entrega\/datosDelPunchList"\)\s+\.then\(m => m\.punchListsDeTodos\(\)\)\s+\.then\(r => setPunchListDeCada\(r\.sinLeer \|\| r\.sinPuntos \? null : punchListPorProyecto\(r\.listas, r\.puntos\)\)\)/);
  assert.match(leer(`${ENTREGA}datosDelPunchList.js`), /if \(l\.error\) return \{ listas: \[\], puntos: \[\], sinLeer: true \};\s+if \(!l\.filas\.length\) return \{ listas: \[\], puntos: \[\] \};/);
  assert.match(app, /useEffect\(\(\) => \{ contarPunchList\(\); \}, \[contarPunchList, enElTablero\]\);/);
  // Cuando algo cambia adentro de «Punch list» se vuelve a contar, y se vuelven a leer las suyas: si no, el «a tu cargo» quedaría viejo.
  assert.match(app, /if \(conLasMias === true\) misObservaciones\(miId\)\.then\(setMisObs\)\.catch\(\(\) => \{\}\);/);
  assert.match(app, /const alCambiarElPunchList = useCallback\(\(\) => contarPunchList\(true\), \[contarPunchList\]\);/);
  assert.match(app, /onAbierto=\{\(\) => setPunchListPedido\(null\)\} onCambio=\{alCambiarElPunchList\} \/>/);
  assert.match(pantalla, /if \(enPunchList\) onCambio\?\.\(\);\s+\}, \[lead\?\.id, conPlanos, conPunchList, enPunchList, onCambio\]\);/);
  // Los proyectos que cuentan son los de su lista de proyectos de «Punch list»: con obra, no perdidos, y a los que entra.
  assert.match(app, /porResolverEnTotal\(punchListDeCada, proyectosPipeline\.filter\(l => esProyecto\(l\) && !!nivelObra\(l\.id\)\)\)/);
  assert.match(app, /setProyectosPipeline\(filas\.filter\(l => l\.resultado !== "perdido"\)\);/);
  assert.match(pantalla, /setTodos\(\(data \|\| \[\]\)\.filter\(l => l\.resultado !== "perdido" && esProyecto\(l\)\)\);/);
  assert.match(pantalla, /useEffect\(\(\) => \{ setProyectos\(todos\.filter\(l => !!nivelProyecto\(l\.id\)\)\); \}, \[todos, nivelProyecto\]\);/);
  assert.match(app, /<ModuloObservaciones key="punchList" punchList currentUser=\{usuario\} users=\{users\} puede=\{puede\} nivelProyecto=\{nivelObra\}/);
  // Quien entra por otra pantalla todavía no tiene los proyectos: se le traen, o la cuenta daría cero.
  assert.match(app, /if \(miId && conElPunchList && !enElTablero && sinProyectos\) cargarLeads\(\);/);
  // Todo va antes de la pantalla de ingreso: son hooks.
  for (const hook of ["const contarPunchList =", "const alCambiarElPunchList =", "const [punchListDeCada,"]) {
    assert.ok(app.indexOf(hook) > 0 && app.indexOf(hook) < app.indexOf("if (!usuario) return <LoginScreen"), hook);
  }
});

test("Nada de esto agrega una función al servidor ni una migración, y la pantalla grande sigue por debajo de las 1.500 líneas", () => {
  const funciones = readdirSync(new URL("../api/", import.meta.url)).filter(f => f.endsWith(".js") && !f.startsWith("_"));
  assert.ok(funciones.length <= 12, `Vercel deja 12 funciones y hay ${funciones.length}`);
  // Es una cuenta distinta de lo que ya está guardado: no hubo nada que migrar. Cuando se publicó, la última del CDE era
  // la 525; las que vinieron después son de otra cosa, y ninguna guarda la cuenta.
  const delCde = readdirSync(new URL("../supabase/migrations/", import.meta.url)).filter(f => /^5\d\d_/.test(f)).sort();
  assert.ok(delCde.includes("525_punch_list_duplicar.sql"));
  // Se mira lo que cada migración HACE, no lo que dicen sus comentarios ni sus mensajes: la 528, de Materiales, le
  // contesta a quien marca un plano «Faltan esquinas: una zona necesita al menos tres».
  const loQueHace = sql => sql.replace(/--.*$/gm, "").replace(/'(?:[^']|'')*'/g, "''");
  for (const f of delCde.filter(x => x.slice(0, 3) > "525")) assert.doesNotMatch(loQueHace(leer(`../supabase/migrations/${f}`)), /faltan|por_resolver|esperan_/i, f);
  assert.ok(leer("../src/modules/observaciones/ModuloObservaciones.jsx").split("\n").length < 1500);
  // Las reglas siguen sin traer nada de afuera: las cargan de entrada Observaciones y el enlace del cliente.
  assert.ok(!/^\s*import\s/m.test(leer(`${ENTREGA}estadosDelPunto.js`)));
  for (const archivo of ["listaDeEntrega.js", "responsablesDeEntrega.js"]) {
    assert.deepEqual([...leer(`${ENTREGA}${archivo}`).matchAll(/^import [^;]* from "([^"]+)";/gm)].map(m => m[1]), ["./estadosDelPunto.js"], archivo);
  }
});
