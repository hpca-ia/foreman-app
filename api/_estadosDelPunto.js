// LOS CINCO ESTADOS DE UN PUNTO DEL PUNCH LIST. Reglas, sin pantalla ni base.
//
// Son las palabras y las definiciones de Hernán (22/12/2026): «Diferencia bien.
// Abierta es que existe, pero aún no está coordinada, no tiene fecha ni hora.
// Se está ejecutando quiere decir que ya está planificada con su fecha y hora.
// Cancelada, no se hace. Terminada, se terminó y falta el visto bueno. Cerrada
// ya está con visto bueno del cliente y Admin nuestro.»
//
// EL ESTADO NO SE GUARDA APARTE: se lee de lo que el punto ya tiene, así nunca
// dice una cosa mientras sus casilleros dicen otra.
//
//   Abierta             sin terminar, y le falta la fecha o la hora de ingreso
//   Se está ejecutando  sin terminar, con su fecha y su hora de ingreso
//   Terminada           se marcó terminada y le falta algún visto bueno
//   Cerrada             terminada, con nuestro visto bueno y el del cliente
//   Cancelada           no se hace (con su motivo)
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
 * CADA ESTADO, CON SU COLOR. Cinco colores que no se confunden —rojo, naranja,
 * azul, verde y gris—, los mismos en la pantalla, en el enlace del cliente, en
 * el de quien lo arregla y en el PDF.
 *
 * `tinta` es el color del sello, con letras blancas encima; `como`, el estado
 * de una observación que se pinta igual en el plano (el pin lleva ese color:
 * planos/marcas.js → COLOR_DEL_ESTADO).
 */
export const ESTADOS_DEL_PUNTO = {
  abierta: { label: "Abierta", varias: "abiertas", una: "abierta", tinta: "#B91C1C", como: "abierta", pista: "Existe, pero todavía no está coordinada: no tiene fecha ni hora." },
  ejecutando: { label: "Se está ejecutando", varias: "se están ejecutando", una: "se está ejecutando", tinta: "#B45309", como: "en_proceso", pista: "Ya está planificada, con su fecha y su hora." },
  terminada: { label: "Terminada", varias: "terminadas", una: "terminada", tinta: "#1D4ED8", como: "resuelta", pista: "Se terminó y falta el visto bueno." },
  cerrada: { label: "Cerrada", varias: "cerradas", una: "cerrada", tinta: "#15803D", como: "verificada", pista: "Ya tiene el visto bueno del cliente y el de nuestro Admin." },
  cancelada: { label: "Cancelada", varias: "canceladas", una: "cancelada", tinta: "#6B7280", como: "anulada", pista: "No se hace." },
};

/** En el orden en que un punto los recorre; lo cancelado, al final. */
export const ORDEN_DE_LOS_ESTADOS = ["abierta", "ejecutando", "terminada", "cerrada", "cancelada"];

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

/** El estado de un punto: una de las cinco claves de ESTADOS_DEL_PUNTO. */
export function estadoDelPunto(observacion, punto = observacion) {
  const o = observacion || {};
  if (o.estado === "anulada") return "cancelada";
  if (o.estado === "resuelta" || o.estado === "verificada") {
    const v = vistosBuenos(o);
    return v.nuestro && (v.cliente === "si" || v.cliente === "no_lo_ve") ? "cerrada" : "terminada";
  }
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
//   · FALTA lo que está POR RESOLVER: nadie lo marcó terminado (abierta, o se está ejecutando);
//   · lo terminado no falta: ESPERA EL VISTO BUENO, hasta tener el nuestro y el del cliente;
//   · la lista está completa recién cuando todo está cerrado.

/** ¿Está por resolver? Abierta o ejecutándose: nadie la marcó terminada. No depende de su horario. */
export const estaPorResolver = observacion => !!observacion && observacion.estado !== "anulada" && !estaTerminado(observacion);

/** ¿Espera el visto bueno? Terminada, y le falta el nuestro, el del cliente o los dos. */
export const esperaElVistoBueno = observacion => !!observacion && estadoDelPunto(observacion) === "terminada";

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

/** Cuántos puntos hay en cada estado: { abierta, ejecutando, terminada, cerrada, cancelada }. */
export function cuantosPorEstado(observaciones = [], puntos = {}) {
  const cuenta = Object.fromEntries(ORDEN_DE_LOS_ESTADOS.map(e => [e, 0]));
  for (const o of Array.isArray(observaciones) ? observaciones : []) {
    if (o) cuenta[estadoDelPunto(o, (puntos || {})[o.id] || o)] += 1;
  }
  return cuenta;
}

/** «3 abiertas», «1 se está ejecutando», «2 cerradas». */
export function tantosDice(estado, n) {
  const e = ESTADOS_DEL_PUNTO[estado];
  return e && n > 0 ? `${n} ${n === 1 ? e.una : e.varias}` : "";
}
