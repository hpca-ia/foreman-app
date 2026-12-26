// LOS CINCO ESTADOS DE UN PUNTO DEL PUNCH LIST (CDE).
//
// Hernán, 22/12/2026, después de contar que en el punch list «hay otras
// opciones» («Iniciado el trabajo, queda en proceso. Sigue abierto pero tiene
// fecha y hora de solución. No se realiza... por algún motivo»), las definió:
//
//   «Diferencia bien.
//    Abierta es que existe, pero aún no está coordinada, no tiene fecha ni hora.
//    Se está ejecutando quiere decir que ya está planificada con su fecha y hora.
//    Cancelada, no se hace.
//    Terminada, se terminó y falta el visto bueno.
//    Cerrada ya está con visto bueno del cliente y Admin nuestro.»
//
// EL ESTADO NO SE GUARDA: se lee de lo que el punto ya tiene, así nunca dice
// una cosa mientras sus casilleros dicen otra. Si esta cuenta se equivoca, una
// obra figura entregada con pendientes, o un punto que no se va a hacer sigue
// contando como que falta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ESTADOS_DEL_PUNTO, ORDEN_DE_LOS_ESTADOS, estadoDelPunto, estaPlanificada, vistosBuenos, leFaltaAlPunto, estaTerminado,
  motivoDeLaCancelacion, queLeFaltaDice, cuantosPorEstado, tantosDice, estaPorResolver, esperaElVistoBueno,
} from "../src/modules/observaciones/entrega/estadosDelPunto.js";
import * as delServidor from "../api/_estadosDelPunto.js";
import { COLOR_DEL_ESTADO } from "../src/modules/observaciones/planos/marcas.js";
import { conLoDelPunchList, motivosDe } from "../api/_acuerdosDeEntrega.js";
import { vecinosDeLaFicha } from "../src/modules/observaciones/entrega/listaDeEntrega.js";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const sinComentarios = texto => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
const ENTREGA = "../src/modules/observaciones/entrega/";

const punto = (estado = "abierta", mas = {}) => ({ id: 1, estado, ...mas });
// Terminado el 20 a las 15:00 (hora de Londres); el cliente contesta después.
const TERMINO = "2026-12-20T15:00:00Z", DESPUES = "2026-12-21T10:00:00Z", ANTES = "2026-12-19T10:00:00Z";
const conFecha = { fecha_limite: "2026-12-27" }, conHora = { hora_ingreso: "08:00:00" };

// ── Sus palabras ──

test("son seis, con sus nombres: Abierta, En espera de confirmación, Se está ejecutando, Terminada, Cerrada y Cancelada", () => {
  // Los cinco del 22/12/2026 y, desde el 26/12/2026, «En espera de confirmación» (punchListEsperaDeConfirmacion.test.mjs).
  assert.deepEqual(ORDEN_DE_LOS_ESTADOS, ["abierta", "confirmar", "ejecutando", "terminada", "cerrada", "cancelada"]);
  assert.deepEqual(ORDEN_DE_LOS_ESTADOS.map(e => ESTADOS_DEL_PUNTO[e].label), ["Abierta", "En espera de confirmación", "Se está ejecutando", "Terminada", "Cerrada", "Cancelada"]);
  assert.deepEqual(Object.keys(ESTADOS_DEL_PUNTO).sort(), [...ORDEN_DE_LOS_ESTADOS].sort());
  // Lo que quiere decir cada uno es lo que él dijo, y se lee al pasar por encima del sello.
  assert.equal(ESTADOS_DEL_PUNTO.abierta.pista, "Existe, pero todavía no está coordinada: no tiene fecha ni hora.");
  assert.equal(ESTADOS_DEL_PUNTO.ejecutando.pista, "Ya está planificada, con su fecha y su hora.");
  assert.equal(ESTADOS_DEL_PUNTO.terminada.pista, "Se terminó y falta el visto bueno.");
  assert.equal(ESTADOS_DEL_PUNTO.cerrada.pista, "Ya tiene el visto bueno del cliente y el de nuestro Admin.");
  assert.equal(ESTADOS_DEL_PUNTO.cancelada.pista, "No se hace.");
});

// ── Abierta y Se está ejecutando ──

test("ABIERTA: existe y todavía no está coordinada. Sin fecha, o sin hora de ingreso, sigue abierta, y se dice qué le falta", () => {
  assert.equal(estadoDelPunto(punto(), {}), "abierta");
  assert.equal(queLeFaltaDice(punto(), {}), "Falta la fecha y la hora");
  assert.equal(estadoDelPunto(punto("abierta", conFecha), {}), "abierta");
  assert.equal(queLeFaltaDice(punto("abierta", conFecha), {}), "Falta la hora de ingreso");
  assert.equal(estadoDelPunto(punto(), conHora), "abierta");
  assert.equal(queLeFaltaDice(punto(), conHora), "Falta la fecha");
  // La hora de SALIDA no la planifica: lo que cuenta es cuándo entra quien va a hacer el trabajo.
  assert.equal(estadoDelPunto(punto("abierta", conFecha), { hora_salida: "17:00:00" }), "abierta");
  // Que alguien la haya tomado («en proceso», en la base) no la coordina: sin su fecha y su hora sigue abierta.
  assert.equal(estadoDelPunto(punto("en_proceso"), {}), "abierta");
  assert.equal(estadoDelPunto(punto("en_proceso", conFecha), {}), "abierta");
  // Espacios no son una fecha ni una hora.
  assert.equal(estaPlanificada({ fecha_limite: "  " }, { hora_ingreso: "  " }), false);
});

test("SE ESTÁ EJECUTANDO: ya está planificada, con su fecha y su hora de ingreso. No hace falta nada más para que pase sola", () => {
  assert.equal(estaPlanificada(conFecha, conHora), true);
  assert.equal(estadoDelPunto(punto("abierta", conFecha), conHora), "ejecutando");
  assert.equal(estadoDelPunto(punto("en_proceso", conFecha), conHora), "ejecutando");
  assert.equal(queLeFaltaDice(punto("abierta", conFecha), conHora), "", "no le falta nada para estar donde está");
  // Sacarle la fecha o la hora la devuelve a «Abierta»: el estado no se guarda aparte.
  assert.equal(estadoDelPunto(punto("abierta", { fecha_limite: null }), conHora), "abierta");
  assert.equal(estadoDelPunto(punto("abierta", conFecha), { hora_ingreso: "" }), "abierta");
  // En el enlace del cliente y en el del Externo la hora viene en la misma observación.
  assert.equal(estadoDelPunto({ estado: "abierta", ...conFecha, hora_ingreso: "08:00" }), "ejecutando");
  assert.equal(estadoDelPunto({ estado: "abierta", ...conFecha, hora_ingreso: "" }), "abierta");
});

// ── Terminada y Cerrada ──

test("TERMINADA: se terminó y falta el visto bueno. Se dice cuál: el nuestro, el del cliente o los dos", () => {
  const terminada = punto("resuelta", { resuelta_at: TERMINO });
  assert.equal(estadoDelPunto(terminada), "terminada");
  assert.equal(queLeFaltaDice(terminada), "Faltan los dos vistos buenos");
  // Con el nuestro, falta el del cliente.
  const conElNuestro = punto("verificada", { resuelta_at: TERMINO });
  assert.equal(estadoDelPunto(conElNuestro), "terminada");
  assert.equal(queLeFaltaDice(conElNuestro), "Falta el visto bueno del cliente");
  // Con el del cliente, falta el nuestro.
  const conElDelCliente = punto("resuelta", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: true });
  assert.equal(estadoDelPunto(conElDelCliente), "terminada");
  assert.equal(queLeFaltaDice(conElDelCliente), "Falta nuestro visto bueno");
  // Una vez terminada, su fecha y su hora ya no la cambian de estado.
  assert.equal(estadoDelPunto(punto("resuelta", conFecha), conHora), "terminada");
  assert.deepEqual([estaTerminado(terminada), estaTerminado(conElNuestro), estaTerminado(punto()), estaTerminado(punto("anulada")), estaTerminado(null)], [true, true, false, false, false]);
});

test("CERRADA: ya tiene el visto bueno del cliente y el nuestro. Con uno solo no se cierra", () => {
  const cerrada = punto("verificada", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: true });
  assert.equal(estadoDelPunto(cerrada), "cerrada");
  assert.deepEqual(vistosBuenos(cerrada), { nuestro: true, cliente: "si" });
  assert.equal(queLeFaltaDice(cerrada), "");
  // Da igual en qué orden llegaron los dos vistos buenos.
  assert.equal(estadoDelPunto({ ...cerrada, cliente_visto_at: "2026-12-20T15:00:01Z" }), "cerrada");
  // Solo el nuestro, o solo el del cliente: sigue terminada.
  assert.equal(estadoDelPunto({ ...cerrada, cliente_visto_at: null, cliente_conforme: null }), "terminada");
  assert.equal(estadoDelPunto({ ...cerrada, estado: "resuelta" }), "terminada");
});

test("si el cliente dice «todavía no», el punto no se cierra aunque tenga nuestro visto bueno, y se dice", () => {
  const dijoQueNo = punto("verificada", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: false, cliente_nota: "Se sigue viendo" });
  assert.equal(estadoDelPunto(dijoQueNo), "terminada");
  assert.deepEqual(vistosBuenos(dijoQueNo), { nuestro: true, cliente: "no" });
  assert.equal(queLeFaltaDice(dijoQueNo), "El cliente dice que todavía no");
  assert.equal(queLeFaltaDice({ ...dijoQueNo, estado: "resuelta" }), "El cliente dice que todavía no; falta también nuestro visto bueno");
});

test("lo que el cliente contestó ANTES de que el punto se terminara de nuevo ya no vale: se le vuelve a preguntar", () => {
  // Dio el visto bueno, el equipo vio que no había quedado bien, se rehízo y se terminó otra vez.
  const deAntes = punto("verificada", { resuelta_at: TERMINO, cliente_visto_at: ANTES, cliente_conforme: true });
  assert.deepEqual(vistosBuenos(deAntes), { nuestro: true, cliente: "falta" });
  assert.equal(estadoDelPunto(deAntes), "terminada", "un visto bueno de la vez anterior no cierra el punto");
  assert.equal(queLeFaltaDice(deAntes), "Falta el visto bueno del cliente");
  // Lo mismo con un «todavía no» viejo: no se le sigue echando en cara.
  assert.equal(vistosBuenos(punto("resuelta", { resuelta_at: TERMINO, cliente_visto_at: ANTES, cliente_conforme: false })).cliente, "falta");
  // Sin saber cuándo se terminó (datos viejos), lo que contestó vale.
  assert.equal(vistosBuenos(punto("verificada", { cliente_visto_at: ANTES, cliente_conforme: true })).cliente, "si");
});

test("un punto que no se le muestra al cliente no necesita su visto bueno: se cierra con el nuestro", () => {
  const soloParaAdentro = punto("verificada", { resuelta_at: TERMINO, visible_cliente: false });
  assert.deepEqual(vistosBuenos(soloParaAdentro), { nuestro: true, cliente: "no_lo_ve" });
  assert.equal(estadoDelPunto(soloParaAdentro), "cerrada");
  assert.equal(estadoDelPunto({ ...soloParaAdentro, estado: "resuelta" }), "terminada");
  assert.equal(queLeFaltaDice({ ...soloParaAdentro, estado: "resuelta" }), "Falta nuestro visto bueno");
  // Si no se sabe si se le muestra (en su enlace ese dato no viaja: ahí todo es suyo), se le pide.
  assert.equal(vistosBuenos(punto("verificada", { resuelta_at: TERMINO })).cliente, "falta");
});

test("a cada uno se le dice lo que falta con sus palabras: al equipo «nuestro», al cliente «tu», a quien lo arregla «del equipo» y «del cliente»", () => {
  const terminada = punto("resuelta", { resuelta_at: TERMINO });
  const conElNuestro = punto("verificada", { resuelta_at: TERMINO });
  const dijoQueNo = punto("resuelta", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: false });
  const conElSuyo = punto("resuelta", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: true });
  assert.deepEqual(["equipo", "cliente", "externo"].map(q => queLeFaltaDice(conElNuestro, conElNuestro, q)), ["Falta el visto bueno del cliente", "Falta tu visto bueno", "Falta el visto bueno del cliente"]);
  assert.deepEqual(["equipo", "cliente", "externo"].map(q => queLeFaltaDice(conElSuyo, conElSuyo, q)), ["Falta nuestro visto bueno", "Falta el visto bueno del equipo", "Falta el visto bueno del equipo"]);
  assert.deepEqual(["equipo", "cliente", "externo"].map(q => queLeFaltaDice(terminada, terminada, q)), ["Faltan los dos vistos buenos", "Faltan los dos vistos buenos", "Faltan los dos vistos buenos"]);
  assert.deepEqual(["equipo", "cliente", "externo"].map(q => queLeFaltaDice(dijoQueNo, dijoQueNo, q)), [
    "El cliente dice que todavía no; falta también nuestro visto bueno", "Dijiste que todavía no; falta también el visto bueno del equipo", "El cliente dice que todavía no; falta también el visto bueno del equipo",
  ]);
});

// ── Cancelada ──

test("CANCELADA: no se hace. Lleva su motivo, deja de contar en lo que falta y no vuelve a otro estado por tener fecha, hora o vistos buenos", () => {
  const cancelada = punto("anulada", { cierre_nota: "  El cliente la deja como está  ", ...conFecha, cliente_visto_at: DESPUES, cliente_conforme: true });
  assert.equal(estadoDelPunto(cancelada, conHora), "cancelada");
  assert.equal(motivoDeLaCancelacion(cancelada), "El cliente la deja como está");
  assert.equal(queLeFaltaDice(cancelada, conHora), "");
  assert.equal(leFaltaAlPunto(cancelada), false);
  assert.equal(motivoDeLaCancelacion(punto("anulada")), "", "sin motivo también se puede cancelar");
  // En un punto que NO está cancelado esa nota es otra cosa (lo que escribió quien lo terminó): no es un motivo.
  assert.equal(motivoDeLaCancelacion(punto("resuelta", { cierre_nota: "Quedó con dos manos de pintura" })), "");
});

test("cancelar y volver a abrir no necesitan una migración: van en la observación, y quién lo hizo queda en lo conversado", () => {
  const datos = sinComentarios(leer(`${ENTREGA}datosDeEstados.js`));
  assert.match(datos, /import \{ guardarObservacion, anotar \} from "\.\.\/observaciones";/);
  // Cancelar y volver a abrir no tocan la base por su cuenta: usan lo que Observaciones ya tiene. Lo único de ese archivo
  // que llama a la base es poner en espera de confirmación (526), que está después y es otra cosa.
  assert.ok(!/supabase\./.test(datos.slice(0, datos.indexOf("export const SIN_526"))), "no tocan la base por su cuenta: usan lo que Observaciones ya tiene");
  assert.equal((datos.match(/supabase\./g) || []).length, 1);
  assert.match(datos, /guardarObservacion\(observacion\.id, \{ estado: "anulada", cierre_nota: porQue \|\| null \}\)/);
  assert.match(datos, /await anotar\(observacion\.id, `Canceló el punto: no se hace\.\$\{porQue \? ` Motivo: \$\{porQue\}` : ""\}`, quien\);/);
  // Volver a abrirlo lo deja sin terminar y sin motivo; su fecha y su hora deciden si está abierto o ejecutándose.
  assert.match(datos, /guardarObservacion\(observacion\.id, \{ estado: "abierta", cierre_nota: null, resuelta_at: null, verificada_at: null, verificada_nombre: null \}\)/);
  assert.match(datos, /await anotar\(observacion\.id, "Volvió a abrir el punto: sí se hace\.", quien\);/);
  // Si no se pudo guardar, no se anota que se canceló.
  assert.ok(datos.indexOf("if (error) return error;") < datos.indexOf("await anotar("));
  // Ninguna migración nombra estos estados: no hay columna nueva. El estado `anulada` y `cierre_nota` están desde la 062.
  assert.match(leer("../supabase/migrations/062_observaciones_de_obra.sql"), /cierre_nota\s+text/);
});

// ── Cuánto falta ──

test("SIN CERRAR es todo lo que no está cerrado ni cancelado; de eso, FALTA lo que nadie marcó terminado y lo terminado ESPERA EL VISTO BUENO. No depende de que el punto tenga su horario", () => {
  const cerrada = punto("verificada", { resuelta_at: TERMINO, cliente_visto_at: DESPUES, cliente_conforme: true });
  const casos = [punto(), punto("en_proceso"), punto("resuelta"), punto("verificada"), cerrada, punto("anulada"), null];
  assert.deepEqual(casos.map(leFaltaAlPunto), [true, true, true, true, false, false, false]);
  // Hernán, 25/12/2026: «dice 40 de 40, eso quiere decir que no se ha resuelto nada, lo que no es así». Lo terminado no falta.
  assert.deepEqual(casos.map(estaPorResolver), [true, true, false, false, false, false, false]);
  assert.deepEqual(casos.map(esperaElVistoBueno), [false, false, true, true, false, false, false]);
  // Cada punto que no está cancelado está en una sola de las tres cuentas: falta, espera el visto bueno o está cerrado.
  for (const o of casos.filter(x => x && x.estado !== "anulada")) assert.equal(Number(estaPorResolver(o)) + Number(esperaElVistoBueno(o)) + Number(!leFaltaAlPunto(o)), 1);
  assert.deepEqual([estaPorResolver({ ...punto(), ...conFecha }), esperaElVistoBueno({ ...punto("resuelta"), ...conFecha })], [true, true], "con horario o sin él");
  const lista = [
    { id: 1, estado: "abierta" }, { id: 2, estado: "abierta", ...conFecha }, { id: 3, estado: "en_proceso", ...conFecha }, { id: 4, estado: "resuelta" },
    { id: 5, estado: "verificada" }, { ...cerrada, id: 6 }, { id: 7, estado: "anulada" }, null,
  ];
  const puntos = { 2: conHora, 3: conHora };
  assert.deepEqual(cuantosPorEstado(lista, puntos), { abierta: 1, confirmar: 0, ejecutando: 2, terminada: 2, cerrada: 1, cancelada: 1 });
  assert.deepEqual(cuantosPorEstado([], {}), { abierta: 0, confirmar: 0, ejecutando: 0, terminada: 0, cerrada: 0, cancelada: 0 });
  assert.deepEqual(cuantosPorEstado(null, null), { abierta: 0, confirmar: 0, ejecutando: 0, terminada: 0, cerrada: 0, cancelada: 0 });
  assert.deepEqual([tantosDice("abierta", 3), tantosDice("abierta", 1), tantosDice("ejecutando", 2), tantosDice("ejecutando", 1), tantosDice("cerrada", 0), tantosDice("otra", 2)],
    ["3 abiertas", "1 abierta", "2 se están ejecutando", "1 se está ejecutando", "", ""]);
});

// ── Lo mismo en todos lados ──

test("el servidor usa una copia IGUAL de estas reglas: la página del Externo, el correo y la pantalla no pueden decir cosas distintas", () => {
  assert.equal(leer("../api/_estadosDelPunto.js"), leer(`${ENTREGA}estadosDelPunto.js`), "si cambia uno, cambia el otro");
  assert.deepEqual(Object.keys(delServidor).sort(), ["ESTADOS_DEL_PUNTO", "ORDEN_DE_LOS_ESTADOS", "atrasadasDice", "cuantosPorEstado", "enElSello", "esUrgente", "esperaElVistoBueno", "estaAtrasada", "estaEnEspera", "estaPlanificada", "estaPorResolver", "estaTerminado", "estadoDelPunto", "faltanYEsperanDice", "hastaCuando", "hoyEnEcuador", "leFaltaAlPunto", "motivoDeLaCancelacion", "queLeFaltaDice", "tantosDice", "vistosBuenos"]);
  // El enlace del Externo y el correo cuentan lo que falta y lo que espera con las mismas reglas que la pantalla (25/12/2026);
  // y el enlace dice qué es urgente y qué está atrasado con la misma regla (26/12/2026).
  assert.match(leer("../api/_entregaDelExterno.js"), /import \{ estadoDelPunto, vistosBuenos, leFaltaAlPunto, estaPorResolver, esperaElVistoBueno, esUrgente, estaAtrasada, queLeFaltaDice, motivoDeLaCancelacion \} from "\.\/_estadosDelPunto\.js";/);
  assert.match(leer("../api/_avisoDeEntrega.js"), /import \{ ESTADOS_DEL_PUNTO, estadoDelPunto, leFaltaAlPunto, estaPorResolver, esperaElVistoBueno \} from "\.\/_estadosDelPunto\.js";/);
  // No trae nada: se puede copiar tal cual, y cargarlo no le pesa al enlace del cliente.
  assert.ok(!/^\s*import\s/m.test(leer(`${ENTREGA}estadosDelPunto.js`)));
  // No hace falta una función nueva en el servidor (Vercel deja doce).
  assert.match("_estadosDelPunto.js", /^_/, "el archivo empieza con guion bajo: no cuenta como función");
});

test("cada estado tiene su color, y son seis que no se confunden: los mismos en la pantalla, en los enlaces y, en el plano y el PDF, el del pin", () => {
  const tintas = ORDEN_DE_LOS_ESTADOS.map(e => ESTADOS_DEL_PUNTO[e].tinta);
  assert.equal(new Set(tintas).size, 6);
  for (const tinta of tintas) assert.match(tinta, /^#[0-9A-F]{6}$/);
  // Rojo, morado, naranja, azul, verde y gris: en cada uno manda otro color.
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const [abierta, confirmar, ejecutando, terminada, cerrada, cancelada] = tintas.map(rgb);
  assert.ok(abierta[0] > abierta[1] * 3 && abierta[0] > abierta[2] * 3, "abierta, rojo");
  // El morado es azul con mucho rojo: por eso no se confunde con el azul de «Terminada» ni con el rojo de «Abierta».
  assert.ok(confirmar[2] > confirmar[0] && confirmar[0] > confirmar[1] * 3, "en espera de confirmación, morado");
  assert.ok(confirmar[0] > terminada[0] * 3 && confirmar[2] > abierta[2] * 3, "el morado no es el azul ni el rojo");
  assert.ok(ejecutando[0] > ejecutando[1] && ejecutando[1] > ejecutando[2] * 3, "se está ejecutando, naranja");
  assert.ok(terminada[2] > terminada[0] * 3 && terminada[2] > terminada[1], "terminada, azul");
  assert.ok(cerrada[1] > cerrada[0] * 3 && cerrada[1] > cerrada[2], "cerrada, verde");
  assert.ok(Math.max(...cancelada) - Math.min(...cancelada) < 30, "cancelada, gris");
  // El pin del plano y el número del PDF se pintan con el color del estado de observación que le corresponde.
  // «En espera de confirmación» no es un estado de una observación: lleva su color propio (`en_espera`).
  assert.deepEqual(ORDEN_DE_LOS_ESTADOS.map(e => ESTADOS_DEL_PUNTO[e].como), ["abierta", "en_espera", "en_proceso", "resuelta", "verificada", "anulada"]);
  for (const e of ["abierta", "confirmar", "ejecutando", "terminada", "cerrada"]) assert.ok(COLOR_DEL_ESTADO[ESTADOS_DEL_PUNTO[e].como], e);
  assert.equal(COLOR_DEL_ESTADO.en_espera, ESTADOS_DEL_PUNTO.confirmar.tinta);
  assert.match(leer(`${ENTREGA}pdfDeEntrega.js`), /ESTADOS_DEL_PUNTO\[estadoDelPunto\(o, \(puntos \|\| \{\}\)\[o\.id\] \|\| \{\}\)\]\.como/);
  assert.match(leer(`${ENTREGA}filasDeEntrega.js`), /color: COLOR_DEL_ESTADO\[ESTADOS_DEL_PUNTO\[cual\]\.como\] \|\| GRIS,/);
});

// ── En la pantalla ──

test("el sello de un punto muestra uno de los cinco, leído de lo que el punto tiene; no los nombres de Observaciones", () => {
  const casilleros = leer(`${ENTREGA}Casilleros.jsx`);
  assert.match(casilleros, /export function Estado\(\{ observacion, punto = null \}\) \{\s+const cual = estadoDelPunto\(observacion, punto \|\| \{\}\);\s+const e = ESTADOS_DEL_PUNTO\[cual\];/);
  assert.match(casilleros, /<span className="estado-del-punto" data-estado=\{cual\} title=\{e\.pista\}/);
  assert.match(casilleros, /background: e\.tinta,/);
  assert.ok(!/ESTADOS_OBS/.test(sinComentarios(casilleros)));
  // En la matriz va dos veces: en la primera columna, la que queda quieta, y en la última con lo que le falta.
  const matriz = leer(`${ENTREGA}TablaParaCompletar.jsx`);
  assert.equal((matriz.match(/<Estado observacion=\{o\} punto=\{puntos\[o\.id\]\} \/>/g) || []).length, 2);
  assert.match(matriz, /const estado = estadoDelPunto\(o, puntos\[o\.id\] \|\| \{\}\);/);
  assert.match(matriz, /const leFalta = estado === "cancelada" \? motivoDeLaCancelacion\(o\) : queLeFaltaDice\(o, puntos\[o\.id\] \|\| \{\}\);/);
  assert.match(matriz, /<div key=\{o\.id\} className="fila" data-punto=\{o\.id\} data-estado=\{estado\}>/);
  assert.match(matriz, /\{leFalta && <span className="que-le-falta"/);
  // Lo cancelado queda en la matriz, apagado.
  assert.match(leer("../src/theme/tokens.css"), /\.tabla-para-completar \.fila\[data-estado="cancelada"\] > \.celda:not\(\.fija\) \{ opacity: 0\.55; \}/);
  // Y en la ficha, arriba y en «cómo quedó».
  const ficha = leer(`${ENTREGA}FichaDelPunto.jsx`);
  assert.equal((ficha.match(/<Estado observacion=\{o\} punto=\{punto\} \/>/g) || []).length, 2);
});

test("EN LA FICHA se termina, se dan los vistos buenos y se cancela. El estado no se elige: «La están arreglando» ya no está", () => {
  const ficha = leer(`${ENTREGA}FichaDelPunto.jsx`);
  const codigo = sinComentarios(ficha);
  assert.match(codigo, /const estado = estadoDelPunto\(o, punto \|\| \{\}\), vistos = vistosBuenos\(o\);/);
  assert.ok(!/La están arreglando/.test(codigo) && !/onEnProceso/.test(codigo), "pasa sola a «Se está ejecutando» con su fecha y su hora");
  assert.match(codigo, /Con su fecha y su hora de ingreso pasa sola a «Se está ejecutando»\./);
  // Sin terminar: «Terminada» (quien edita o a quien le toca) y cancelarla (quien edita). En la página de un punto nuevo, recién cuando el punto existe.
  assert.match(codigo, /\{existe && !estaTerminado\(o\) && estado !== "cancelada" && cancelando === null && \(editable \|\| esMia\) && \(/);
  assert.match(codigo, /<Check size=\{12\} \/> Terminada\s+<\/Button>/);
  assert.match(codigo, /\{editable && <Button variant="secondary" size="sm" disabled=\{ocupado\} onClick=\{\(\) => setCancelando\(""\)\}><Ban size=\{12\} \/> No se hace: cancelarla<\/Button>\}/);
  // Los dos vistos buenos, cada uno con quién y cuándo. El nuestro lo da quien edita el proyecto; el del cliente, él desde su enlace.
  assert.match(codigo, /<div style=\{\{ \.\.\.rotulo, marginBottom: 2 \}\}>NUESTRO VISTO BUENO<\/div>/);
  assert.match(codigo, /<div style=\{\{ \.\.\.rotulo, marginBottom: 2 \}\}>VISTO BUENO DEL CLIENTE<\/div>/);
  assert.match(codigo, /\{editable && !vistos\.nuestro && \(\s+<div style=\{\{ marginTop: 6 \}\}>\s+<Button variant="primary" size="sm" disabled=\{ocupado\} onClick=\{onVerificar\}><Eye size=\{12\} \/> La fui a ver: doy el visto bueno<\/Button>/);
  assert.match(codigo, /\{vistos\.cliente === "si" && <div[^>]*>Lo dio el \{elDia\(o\.cliente_visto_at\)\}, desde su enlace\.<\/div>\}/);
  assert.match(codigo, /Falta\. Lo da él desde su enlace\./);
  assert.match(codigo, /\{vistos\.cliente === "no_lo_ve" && <div[^>]*>No hace falta: este punto no se le muestra al cliente\.<\/div>\}/);
  // «No quedó bien» sigue estando mientras el punto no esté cerrado: también si ya tenía nuestro visto bueno y el cliente dijo que no.
  assert.match(codigo, /\{editable && estado === "terminada" && \(\s+<div>\s+<Button variant="secondary" size="sm" disabled=\{ocupado\} onClick=\{\(\) => \{ const m = window\.prompt\("¿Qué sigue mal\?", ""\); if \(m !== null\) devolver\(m\); \}\}>/);
});

test("CANCELARLA se pregunta en la ficha misma, con su motivo; una cancelada dice por qué y se puede volver a abrir", () => {
  const codigo = sinComentarios(leer(`${ENTREGA}FichaDelPunto.jsx`));
  assert.match(codigo, /const \[cancelando, setCancelando\] = useState\(null\);/);
  assert.match(codigo, /<div style=\{\{ \.\.\.rotulo, marginBottom: 4 \}\}>¿POR QUÉ NO SE HACE\?<\/div>/);
  assert.match(codigo, /placeholder="El motivo\. Lo ven el cliente y quien lo arregla\."/, "quien lo escribe sabe quién lo va a leer");
  assert.match(codigo, /const cancelar = async \(\) => \{ if \(await onHacer\?\.\(\(\) => cancelarElPunto\(o, quien, cancelando\)\)\) setCancelando\(null\); \};/);
  assert.match(codigo, /<Button variant="secondary" size="sm" disabled=\{ocupado\} onClick=\{\(\) => setCancelando\(null\)\}>No cancelar<\/Button>/);
  assert.match(codigo, /Deja de contar en lo que falta y queda en la lista, marcada como cancelada\. Se puede volver a abrir\./);
  // El motivo no es obligatorio: se puede cancelar sin escribir nada, y completarlo después.
  assert.ok(!/disabled=\{ocupado \|\| !cancelando/.test(codigo));
  assert.match(codigo, /onGuardar=\{t => guardar\.enLaObservacion\(o, \{ cierre_nota: String\(t\)\.replace\(\/\\s\+\/g, " "\)\.trim\(\) \|\| null \}, "el motivo"\)\}/);
  assert.match(codigo, /onClick=\{\(\) => onHacer\?\.\(\(\) => volverAAbrirElPunto\(o, quien\)\)\}><RotateCcw size=\{12\} \/> Volver a abrirla: sí se hace<\/Button>/);
  // Al pasar a otro punto —o a la página de otro punto nuevo—, la pregunta a medias no queda abierta en el siguiente.
  assert.match(codigo, /useEffect\(\(\) => \{\s+setCorrigiendo\(false\); setCorrigiendoComentarios\(false\); setVerHistorial\(false\); setCancelando\(null\);[\s\S]{0,120}\}, \[pagina\]\);/);
  // La pantalla le pasa a la ficha cómo guardar un paso, y después vuelve a leer lo conversado: ahí queda quién canceló.
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /onHacer=\{async fn => \{ const pudo = await hacer\(fn\); if \(pudo\) setNotas\(await notasDe\(fichaDe\.id\)\); return pudo; \}\}/);
  assert.ok(!/onEnProceso=/.test(modulo.slice(modulo.indexOf("<FichaDelPunto "))), "a la ficha ya no se le pasa «en proceso»");
});

test("arriba de la lista se elige qué estados mirar; de entrada, lo que está sin cerrar. En Observaciones sigue la casilla de siempre", () => {
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const \[queEstado, setQueEstado\] = useState\("faltan"\);/);
  // (Desde el 23/12/2026, además, se puede mirar lo de una sola persona —punchListPorResponsable.test.mjs— y una sola categoría —punchListCategorias.test.mjs—.)
  assert.match(modulo, /\? \(queEstado === "todos" \|\| \(queEstado === "faltan" \? leFaltaAlPunto\(o\) : estadoDe\(o\) === queEstado\)\) && \(!deQuien \|\| esDe\(o, responsables, deQuien\)\)\s+&& esDeLaCategoria\(deLosPuntos\.puntos\[o\.id\], deCategoria\) && tieneEseNombre\(o, busca\.texto\)\s+: verCerradas \|\| ABIERTAS_OBS\.includes\(o\.estado\)\);/);
  assert.match(modulo, /const estadoDe = o => estadoDelPunto\(o, deLosPuntos\.puntos\[o\.id\] \|\| \{\}\);/);
  // Las opciones: «Sin cerrar» (hasta el 25/12/2026 se llamaba «Lo que falta», y trae también lo terminado), cada uno de los cinco con cuántos tiene, y todos.
  assert.match(modulo, /\{ id: "faltan", dice: "Sin cerrar", n: deEsos\.filter\(leFaltaAlPunto\)\.length,/);
  assert.match(modulo, /\.\.\.ORDEN_DE_LOS_ESTADOS\.map\(e => \(\{ id: e, dice: ESTADOS_DEL_PUNTO\[e\]\.label, n: cuantos\[e\], pista: ESTADOS_DEL_PUNTO\[e\]\.pista, color: ESTADOS_DEL_PUNTO\[e\]\.tinta \}\)\),/);
  assert.match(modulo, /\{ id: "todos", dice: "Todos", n: deEsos\.length,/);
  assert.match(modulo, /aria-pressed=\{queEstado === x\.id\} onClick=\{\(\) => setQueEstado\(x\.id\)\}/);
  // Llegar a un punto desde un aviso lo muestra aunque esté cerrado o cancelado. (Desde el 23/12/2026 lo cancelado
  // también se ve mirando «Lo que falta» —desde el 26/12/2026, en el lugar de su número—: punchListCanceladasEnElListado.test.mjs.)
  assert.match(modulo, /if \(enPunchList\) setQueEstado\(antes => \(antes === "faltan" && seVeEnLoQueFalta\(o\) \? antes : "todos"\)\);/);
  // Las tarjetas de un punto llevan el sello de los cinco; las de Observaciones, los nombres de siempre.
  assert.match(modulo, /const e = enPunchList \? ESTADOS_DEL_PUNTO\[estadoDe\(o\)\] : ESTADOS_OBS\[o\.estado\] \|\| ESTADOS_OBS\.abierta;/);
  // Las reglas de los estados son chicas y no traen nada: se pueden cargar de entrada con la pantalla.
  assert.match(modulo, /import \{ ESTADOS_DEL_PUNTO, ORDEN_DE_LOS_ESTADOS, estadoDelPunto, leFaltaAlPunto, cuantosPorEstado, enElSello, estaPorResolver, esUrgente, estaAtrasada, hastaCuando, atrasadasDice \} from "\.\/entrega\/estadosDelPunto";/);
  assert.ok(!/from "\.\/entrega\/datosDeEstados"/.test(modulo), "lo que guarda se carga recién con la ficha");
});

test("el panel de la lista dice cuántos puntos hay en cada estado, y la barra los pinta con su color", () => {
  const panel = leer(`${ENTREGA}PanelDeEntrega.jsx`);
  assert.match(panel, /const avance = avanceDe\(observaciones, puntos\);/);
  assert.match(panel, /background: ESTADOS_DEL_PUNTO\[e\]\.tinta/);
  assert.match(panel, /tantosDice\(e, /);
  // Cómo se cierra un punto, dicho abajo. Desde el 25/12/2026 dice también que lo terminado no «falta»: espera el visto bueno.
  assert.match(panel, /Lo terminado espera el visto bueno: un punto se cierra con el nuestro y el del cliente, que lo da en su enlace cuando el punto ya está terminado\./);
});

test("las flechas de la ficha siguen andando cuando el punto abierto sale de lo que se mira: van a sus vecinos por número", () => {
  const numeros = { 11: 1, 12: 2, 13: 3, 14: 4, 15: 5 };
  const visibles = [{ id: 14 }, { id: 11 }, { id: 13 }, { id: 15 }];   // el 12 no se ve; el orden lo da el número
  // Mientras está entre los que se ven: su anterior, su siguiente y «2 de 4».
  assert.deepEqual(vecinosDeLaFicha(visibles, numeros, 13), { anterior: { id: 11 }, siguiente: { id: 14 }, lugar: { i: 2, total: 4 } });
  assert.deepEqual(vecinosDeLaFicha(visibles, numeros, 11), { anterior: null, siguiente: { id: 13 }, lugar: { i: 1, total: 4 } });
  assert.deepEqual(vecinosDeLaFicha(visibles, numeros, 15), { anterior: { id: 14 }, siguiente: null, lugar: { i: 4, total: 4 } });
  // Se canceló el 13 mirando «lo que falta»: ya no está en la lista, y las flechas van al 11 y al 14.
  const sinEl13 = visibles.filter(o => o.id !== 13);
  assert.deepEqual(vecinosDeLaFicha(sinEl13, numeros, 13), { anterior: { id: 11 }, siguiente: { id: 14 }, lugar: null });
  // El primero y el último, igual.
  assert.deepEqual(vecinosDeLaFicha(visibles.filter(o => o.id !== 11), numeros, 11), { anterior: null, siguiente: { id: 13 }, lugar: null });
  assert.deepEqual(vecinosDeLaFicha(visibles.filter(o => o.id !== 15), numeros, 15), { anterior: { id: 14 }, siguiente: null, lugar: null });
  // Sin ficha abierta, o sin nada que ver, no hay a dónde ir.
  assert.deepEqual(vecinosDeLaFicha(visibles, numeros, null), { anterior: null, siguiente: null, lugar: null });
  assert.deepEqual(vecinosDeLaFicha([], numeros, 13), { anterior: null, siguiente: null, lugar: null });
  assert.deepEqual(vecinosDeLaFicha(null, null, 13), { anterior: null, siguiente: null, lugar: null });
  const modulo = leer("../src/modules/observaciones/ModuloObservaciones.jsx");
  assert.match(modulo, /const \{ anterior: anteriorDeLaFicha, siguiente: siguienteDeLaFicha, lugar: lugarDeLaFicha \} = vecinosDeLaFicha\(fichaDe \? loQueSeVe : \[\], numeroEnLaLista, fichaDe\?\.id\);/);
});

// ── El cliente ──

test("EL CLIENTE ve el estado de cada punto con las mismas palabras, y cuando está terminado se le pide su visto bueno", () => {
  const portal = leer("../src/portal/PortalCliente.jsx");
  assert.match(portal, /<Observacion key=\{o\.id\} o=\{o\} esPunto=\{!!entrega\} enviando=\{enviando === o\.id\}/, "solo en los puntos de un punch list");
  assert.match(portal, /const estado = esPunto \? estadoDelPunto\(o, o\) : null;/);
  assert.match(portal, /const suVisto = esPunto \? vistosBuenos\(o\)\.cliente : null;/);
  assert.match(portal, /<span className="estado-del-punto" data-estado=\{estado\} title=\{delPunto\.pista\}/);
  // Se le pide recién cuando el punto está terminado.
  assert.match(portal, /\{resuelta && esPunto && \(\s+<div className="su-visto-bueno" data-dado=\{suVisto\}/);
  assert.match(portal, /Nos dicen que quedó terminado\. ¿Le das tu visto bueno\?/);
  assert.match(portal, /\{suVisto === "no" \? "Ahora sí: doy mi visto bueno" : "Sí, doy mi visto bueno"\}/, "un «todavía no» lo puede cambiar por el visto bueno");
  assert.match(portal, /\{suVisto === "si" && <div[^>]*>Diste tu visto bueno<\/div>\}/);
  // En una visita que no es un punch list, la pregunta de siempre.
  assert.match(portal, /\{resuelta && !esPunto && \(/);
  assert.match(portal, /Nos dicen que quedó arreglado\. ¿Lo ves bien\?/);
  // El servidor acepta que conteste de nuevo: no hay una traba de «ya contestó».
  const servidor = leer("../api/portal.js");
  assert.match(servidor, /body: JSON\.stringify\(\{ cliente_visto_at: cuando, cliente_conforme: !!conforme, cliente_nota: limpia \}\),/);
});

test("un punto cancelado le llega al cliente con su motivo; la nota de un punto que no está cancelado no le llega", () => {
  const recorridas = [{ id: 3, tipo: "entrega" }, { id: 2, tipo: "cliente" }];
  const visibles = [
    { id: 104, recorrida_id: 3, titulo: "Cambiar grifería", estado: "anulada", fecha_limite: null },
    { id: 105, recorrida_id: 3, titulo: "Pintura", estado: "resuelta", fecha_limite: null },
    { id: 10, recorrida_id: 2, titulo: "De una visita", estado: "anulada" },
  ];
  // De la base llegan todos los puntos de la lista, con su nota de cierre: también la de quien terminó el 105 y la de uno que el cliente no ve.
  const deLaBase = [
    { id: 104, recorrida_id: 3, estado: "anulada", cierre_nota: " El cliente la deja como está " }, { id: 105, recorrida_id: 3, estado: "resuelta", cierre_nota: "Dos manos de pintura" },
    { id: 106, recorrida_id: 3, estado: "anulada", cierre_nota: "Solo para adentro" }, { id: 107, recorrida_id: 3, estado: "anulada", cierre_nota: "  " },
  ];
  assert.deepEqual(motivosDe(deLaBase), { 104: "El cliente la deja como está", 106: "Solo para adentro" });
  const r = conLoDelPunchList(visibles, recorridas, {}, {}, {}, {}, motivosDe(deLaBase));
  assert.equal(r.find(o => o.id === 104).cierre_nota, "El cliente la deja como está");
  assert.equal("cierre_nota" in r.find(o => o.id === 105), false, "lo que escribió quien lo terminó no es para el cliente");
  assert.equal("cierre_nota" in r.find(o => o.id === 10), false, "en una visita que no es un punch list no cambia nada");
  assert.ok(!JSON.stringify(r).includes("Solo para adentro"), "el motivo de un punto que él no ve no le llega");
  assert.deepEqual(motivosDe(null), {});
  // Y su página lo muestra.
  const portal = leer("../src/portal/PortalCliente.jsx");
  assert.match(portal, /No se hace\.\{motivoDeLaCancelacion\(o\) \? ` Motivo: \$\{motivoDeLaCancelacion\(o\)\}` : ""\}/);
  // En el servidor del enlace no entra código nuevo (tiene más de 1.500 renglones): el motivo lo agrega _acuerdosDeEntrega.js.
  assert.ok(!/cierre_nota/.test(leer("../api/portal.js")));
});

// ── Quien lo arregla ──

test("AL EXTERNO le llega el estado de cada punto ya resuelto por el servidor, y en lo suyo, qué le falta y por qué se canceló", () => {
  const servidor = leer("../api/_entregaDelExterno.js");
  // El estado sale de lo del punto: su horario y, desde la 526, si alguien lo puso en espera de confirmación. (Desde el
  // 26/12/2026 lleva también la terminación escrita, para saber si está atrasado: punchListUrgenteAtrasadaYOrden.test.mjs.)
  assert.match(servidor, /const delPunto = \{ \.\.\.\(horarios\[o\.id\] \|\| \{\}\), espera_confirmacion: enEspera\[o\.id\] === true, culmino_fecha: realizadoDe\(realizados, o\.id\)\.culmino_fecha \};/);
  assert.match(servidor, /estadoDelPunto: estadoDelPunto\(o, delPunto\)/);
  assert.match(servidor, /queLeFalta: queLeFaltaDice\(o, delPunto, "externo"\), motivo: motivoDeLaCancelacion\(o\)/);
  const pagina = leer(`${ENTREGA}ListaDelExterno.jsx`);
  assert.match(pagina, /const sello = estado => \(\s+<span className="estado-del-punto" title=\{estado\.pista\}/);
  assert.match(pagina, /Marcar como terminado/);
  assert.ok(!/Marcar como resuelto/.test(pagina));
});
