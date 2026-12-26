// LOS ESTADOS DE UN PUNTO DEL PUNCH LIST. Reglas, sin pantalla ni base.
//
// Cinco son las palabras y las definiciones de Hernán (22/12/2026): «Diferencia
// bien. Abierta es que existe, pero aún no está coordinada, no tiene fecha ni
// hora. Se está ejecutando quiere decir que ya está planificada con su fecha y
// hora. Cancelada, no se hace. Terminada, se terminó y falta el visto bueno.
// Cerrada ya está con visto bueno del cliente y Admin nuestro.»
//
// El sexto lo pidió el 26/12/2026: «En punch list ponme un botón de estado que
// sea en espera de confirmación».
//
// ESOS CINCO NO SE GUARDAN APARTE: se leen de lo que el punto ya tiene, así
// nunca dicen una cosa mientras sus casilleros dicen otra.
//
// «EN ESPERA DE CONFIRMACIÓN» SE PONE A MANO, con su botón, y por eso sí se
// guarda: nada de lo que el punto tiene dice que está esperando una
// confirmación. Va en lo del punto (`entrega_puntos.espera_confirmacion`,
// migración 526). Vale mientras el punto está SIN TERMINAR, tenga o no su fecha
// y su hora; se saca a mano («Ya se confirmó») y la base la saca sola cuando el
// punto se marca terminado o se cancela.
//
//   Abierta                     sin terminar, y le falta la fecha o la hora de ingreso
//   En espera de confirmación   sin terminar, y alguien la puso en espera con su botón
//   Se está ejecutando          sin terminar, con su fecha y su hora de ingreso
//   Terminada                   se marcó terminada y le falta algún visto bueno
//   Cerrada                     terminada, con nuestro visto bueno y el del cliente
//   Cancelada                   no se hace (con su motivo)
//
// En la base, una observación sigue teniendo los estados de siempre (abierta,
// en_proceso, resuelta, verificada, anulada: observaciones.js); los recorridos
// internos y con el cliente los siguen mostrando con esos nombres.
//
//   · «Terminada» es `resuelta` o `verificada`.
//   · NUESTRO VISTO BUENO es `verificada`: alguien del equipo fue a verla.
//   · EL VISTO BUENO DEL CLIENTE es lo que él contesta en su enlace. Lo que
//     contestó antes de que el punto se terminara de nuevo ya no vale: se le
//     vuelve a preguntar. Si el punto no se le muestra, no hace falta.
//   · «Cancelada» es `anulada`, y su motivo va en `cierre_nota`.
//
// Este archivo está copiado igual en api/_estadosDelPunto.js, porque el
// servidor no puede traer nada de src/: si cambia uno, cambia el otro (lo
// comprueba pruebas/punchListEstados.test.mjs).

/**
 * CADA ESTADO, CON SU COLOR. Seis colores que no se confunden —rojo, morado,
 * naranja, azul, verde y gris—, los mismos en la pantalla, en el enlace del
 * cliente, en el de quien lo arregla y en el PDF.
 *
 * `tinta` es el color del sello, con letras blancas encima; `como`, el color
 * del pin en el plano (planos/marcas.js → COLOR_DEL_ESTADO): el de una
 * observación en ese estado y, para «en espera de confirmación», que no es un
 * estado de las observaciones, el suyo (`en_espera`).
 *
 * La clave de «En espera de confirmación» es `confirmar` y no «espera», para
 * no confundirla con lo terminado que ESPERA EL VISTO BUENO (más abajo).
 */
export const ESTADOS_DEL_PUNTO = {
  abierta: { label: "Abierta", varias: "abiertas", una: "abierta", tinta: "#B91C1C", como: "abierta", pista: "Existe, pero todavía no está coordinada: no tiene fecha ni hora." },
  confirmar: { label: "En espera de confirmación", varias: "en espera de confirmación", una: "en espera de confirmación", tinta: "#7E22CE", como: "en_espera", pista: "Está esperando una confirmación para seguir." },
  ejecutando: { label: "Se está ejecutando", varias: "se están ejecutando", una: "se está ejecutando", tinta: "#B45309", como: "en_proceso", pista: "Ya está planificada, con su fecha y su hora." },
  terminada: { label: "Terminada", varias: "terminadas", una: "terminada", tinta: "#1D4ED8", como: "resuelta", pista: "Se terminó y falta el visto bueno." },
  cerrada: { label: "Cerrada", varias: "cerradas", una: "cerrada", tinta: "#15803D", como: "verificada", pista: "Ya tiene el visto bueno del cliente y el de nuestro Admin." },
  cancelada: { label: "Cancelada", varias: "canceladas", una: "cancelada", tinta: "#6B7280", como: "anulada", pista: "No se hace." },
};

/** En el orden en que un punto los recorre; lo cancelado, al final. */
export const ORDEN_DE_LOS_ESTADOS = ["abierta", "confirmar", "ejecutando", "terminada", "cerrada", "cancelada"];

/**
 * EL NOMBRE DE UN ESTADO COMO VA EN SU SELLO: en mayúsculas. Un nombre largo
 * —el único es «En espera de confirmación»— va en DOS renglones, partido por
 * el espacio del medio: «EN ESPERA DE» y «CONFIRMACIÓN». Entero en uno no
 * entra en las columnas de la matriz ni al lado del título en un teléfono.
 * Quien dibuja el sello respeta ese salto de renglón (`whiteSpace: "pre"`).
 */
export function enElSello(nombre) {
  const t = String(nombre ?? "").toUpperCase();
  const espacios = [...t].map((letra, i) => (letra === " " ? i : -1)).filter(i => i > 0);
  if (t.length <= 20 || !espacios.length) return t;
  const medio = t.length / 2;
  const corte = espacios.reduce((a, b) => (Math.abs(b - medio) < Math.abs(a - medio) ? b : a));
  return `${t.slice(0, corte)}\n${t.slice(corte + 1)}`;
}

const tiene = v => v != null && String(v).trim() !== "";
const instante = t => { const n = Date.parse(t); return Number.isFinite(n) ? n : null; };

/**
 * ¿Está planificada? Tiene su fecha y su hora de ingreso.
 * @param punto  lo del punto (entrega_puntos); si no se pasa, se busca en la misma observación, que es como llega al cliente
 */
export function estaPlanificada(observacion, punto = observacion) {
  return tiene(observacion?.fecha_limite) && tiene(punto?.hora_ingreso);
}

/**
 * ¿Alguien la puso EN ESPERA DE CONFIRMACIÓN? Es un sí o un no que se guarda (migración 526), y vale solo mientras el
 * punto está sin terminar: eso lo mira `estadoDelPunto`.
 * @param punto  lo del punto (entrega_puntos); si no se pasa, se busca en la misma observación, que es como llega al cliente
 */
export function estaEnEspera(observacion, punto = observacion) {
  return (punto || observacion)?.espera_confirmacion === true;
}

/**
 * Los dos vistos buenos de un punto.
 * @returns {{ nuestro: boolean, cliente: "si" | "no" | "falta" | "no_lo_ve" }}
 */
export function vistosBuenos(observacion) {
  const o = observacion || {};
  const nuestro = o.estado === "verificada";
  if (o.visible_cliente === false) return { nuestro, cliente: "no_lo_ve" };
  if (!o.cliente_visto_at) return { nuestro, cliente: "falta" };
  // Lo que contestó antes de que el punto se terminara de nuevo ya no vale.
  const contesto = instante(o.cliente_visto_at), termino = instante(o.resuelta_at);
  if (contesto != null && termino != null && contesto < termino) return { nuestro, cliente: "falta" };
  return { nuestro, cliente: o.cliente_conforme ? "si" : "no" };
}

/** El estado de un punto: una de las seis claves de ESTADOS_DEL_PUNTO. */
export function estadoDelPunto(observacion, punto = observacion) {
  const o = observacion || {};
  if (o.estado === "anulada") return "cancelada";
  if (o.estado === "resuelta" || o.estado === "verificada") {
    const v = vistosBuenos(o);
    return v.nuestro && (v.cliente === "si" || v.cliente === "no_lo_ve") ? "cerrada" : "terminada";
  }
  // Sin terminar. Lo que alguien puso a mano va antes que lo que se lee de la fecha y la hora.
  if (estaEnEspera(o, punto || o)) return "confirmar";
  return estaPlanificada(o, punto || o) ? "ejecutando" : "abierta";
}

/**
 * ¿A este punto todavía le falta CERRARSE? Todo lo que no está cerrado ni cancelado: lo que está por resolver y lo
 * terminado que espera un visto bueno. No depende de su horario. Es lo que se mira en «Sin cerrar».
 */
export const leFaltaAlPunto = observacion => !!observacion && !["cerrada", "cancelada"].includes(estadoDelPunto(observacion));

/** ¿Está terminado? Terminada o cerrada: el trabajo ya se hizo. */
export const estaTerminado = observacion => ["resuelta", "verificada"].includes(observacion?.estado);

// LO QUE FALTA Y LO QUE ESPERA (Hernán, 25/12/2026: «En el punch list dice 40 de 40, eso quiere decir que no se ha
// resuelto nada, lo que no es así»). Hasta ese día «faltan» era todo lo que no estaba cerrado: con las 40 terminadas
// seguía diciendo «Faltan 40 de 40» hasta que el cliente diera su visto bueno por su enlace. Ahora:
//   · FALTA lo que está POR RESOLVER: nadie lo marcó terminado (abierta, en espera de confirmación, o se está ejecutando);
//   · lo terminado no falta: ESPERA EL VISTO BUENO, hasta tener el nuestro y el del cliente;
//   · la lista está completa recién cuando todo está cerrado.

/** ¿Está por resolver? Abierta, en espera de confirmación o ejecutándose: nadie la marcó terminada. No depende de su horario. */
export const estaPorResolver = observacion => !!observacion && observacion.estado !== "anulada" && !estaTerminado(observacion);

/** ¿Espera el visto bueno? Terminada, y le falta el nuestro, el del cliente o los dos. */
export const esperaElVistoBueno = observacion => !!observacion && estadoDelPunto(observacion) === "terminada";

// URGENTE Y ATRASADA (Hernán, 26/12/2026: «Una actividad si ya está terminada ya no es urgente. Así mismo si ya está
// terminada ya no está atrasada, solo está atrasada si es que sigue en ejecutando o a la espera de confirmación»).
// Las dos se LEEN de lo que el punto tiene: no se guarda nada aparte, y a lo guardado no se le toca nada.

/**
 * ¿Se marca URGENTE? Solo mientras está por resolver. Terminada, cerrada o cancelada ya no lo es. La marca queda
 * guardada: si el punto vuelve a abrirse («No quedó bien»), vuelve a ser urgente.
 */
export const esUrgente = observacion => estaPorResolver(observacion) && observacion.prioridad === "urgente";

/** «2026-12-26», o vacío si no es una fecha así. */
const elDia = fecha => (/^\d{4}-\d{2}-\d{2}/.test(String(fecha ?? "").trim()) ? String(fecha).trim().slice(0, 10) : "");

/**
 * Hasta qué día tenía el punto: su terminación, si alguien la escribió —un trabajo puede entrar un día y terminar
 * otro—; si no, su ingreso. Con las dos, la que cae más tarde. Sin ninguna, vacío.
 * @param punto  lo del punto (entrega_puntos); si no se pasa, se busca en la misma observación
 */
export function hastaCuando(observacion, punto = observacion) {
  return [elDia(observacion?.fecha_limite), elDia((punto || observacion)?.culmino_fecha)].filter(Boolean).sort().pop() || "";
}

/** El día de hoy en Ecuador («2026-12-26»): siempre cinco horas menos que la hora universal, sin cambio de hora en el año. */
export const hoyEnEcuador = (ahora = new Date()) => new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * ¿Está ATRASADA? Solo si se está ejecutando o está en espera de confirmación, y ya pasó el día hasta el que tenía.
 * Terminada, cerrada o cancelada, nunca. Una «Abierta» tampoco: todavía no está coordinada.
 * @param hoy  «2026-12-26», el día de hoy en la obra; si no se pasa, el de Ecuador. Con uno vacío, nada está atrasado.
 */
export function estaAtrasada(observacion, punto = observacion, hoy = hoyEnEcuador()) {
  if (!observacion || !["ejecutando", "confirmar"].includes(estadoDelPunto(observacion, punto || observacion))) return false;
  const hasta = hastaCuando(observacion, punto || observacion);
  return !!hasta && !!elDia(hoy) && hasta < elDia(hoy);
}

/** El aviso de arriba de la lista: «1 está atrasada: …» / «3 están atrasadas: …». Sin ninguna, nada. */
export const atrasadasDice = n => (n > 0 ? `${n} ${n === 1 ? "está atrasada" : "están atrasadas"}: ya pasó su fecha y ${n === 1 ? "sigue" : "siguen"} sin terminarse.` : "");

/**
 * La cuenta, en una línea: «Faltan 25 de 40 · 15 esperan visto bueno»; sin nada esperando, «Faltan 3 de 40»; con todo
 * terminado, «Todo terminado · 40 esperan visto bueno». Con todo cerrado, o sin puntos, no dice nada: eso lo dice
 * cada lugar a su modo.
 * @param cuenta  { total, faltan, esperan }: sin lo cancelado
 */
export function faltanYEsperanDice(cuenta, { minuscula = false } = {}) {
  const numero = n => Math.max(0, Math.round(Number(n)) || 0);
  const total = numero(cuenta?.total), faltan = numero(cuenta?.faltan), esperan = numero(cuenta?.esperan);
  if (!total || (!faltan && !esperan)) return "";
  const dice = [
    faltan ? `${faltan === 1 ? "Falta 1" : `Faltan ${faltan}`} de ${total}` : "Todo terminado",
    esperan ? `${esperan} ${esperan === 1 ? "espera" : "esperan"} visto bueno` : "",
  ].filter(Boolean).join(" · ");
  return minuscula ? dice.charAt(0).toLowerCase() + dice.slice(1) : dice;
}

/** Por qué no se hace un punto cancelado, o nada. */
export const motivoDeLaCancelacion = observacion => (observacion?.estado === "anulada" ? String(observacion.cierre_nota || "").trim() : "");

/**
 * Lo que le falta a un punto para pasar al estado que sigue, en una línea; o
 * nada si está cerrado o cancelado.
 * @param quienLee  "equipo" (nosotros), "cliente" (él, en su enlace) o "externo" (quien lo arregla)
 */
export function queLeFaltaDice(observacion, punto = observacion, quienLee = "equipo") {
  const estado = estadoDelPunto(observacion, punto);
  if (estado === "abierta") {
    const fecha = tiene(observacion?.fecha_limite), hora = tiene((punto || observacion)?.hora_ingreso);
    return fecha ? "Falta la hora de ingreso" : hora ? "Falta la fecha" : "Falta la fecha y la hora";
  }
  if (estado === "confirmar") return "Falta la confirmación";
  if (estado !== "terminada") return "";
  const v = vistosBuenos(observacion);
  const nuestro = quienLee === "equipo" ? "nuestro visto bueno" : "el visto bueno del equipo";
  const suyo = quienLee === "cliente" ? "tu visto bueno" : "el visto bueno del cliente";
  if (v.cliente === "no") {
    const dijo = quienLee === "cliente" ? "Dijiste que todavía no" : "El cliente dice que todavía no";
    return v.nuestro ? dijo : `${dijo}; falta también ${nuestro}`;
  }
  if (!v.nuestro && v.cliente === "falta") return "Faltan los dos vistos buenos";
  return `Falta ${v.nuestro ? suyo : nuestro}`;
}

/** Cuántos puntos hay en cada estado: { abierta, confirmar, ejecutando, terminada, cerrada, cancelada }. */
export function cuantosPorEstado(observaciones = [], puntos = {}) {
  const cuenta = Object.fromEntries(ORDEN_DE_LOS_ESTADOS.map(e => [e, 0]));
  for (const o of Array.isArray(observaciones) ? observaciones : []) {
    if (o) cuenta[estadoDelPunto(o, (puntos || {})[o.id] || o)] += 1;
  }
  return cuenta;
}

/** «3 abiertas», «2 en espera de confirmación», «1 se está ejecutando», «2 cerradas». */
export function tantosDice(estado, n) {
  const e = ESTADOS_DEL_PUNTO[estado];
  return e && n > 0 ? `${n} ${n === 1 ? e.una : e.varias}` : "";
}
