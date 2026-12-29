// LOS ANTICIPOS DE UNA ORDEN, DE A UNO (migración 212).
//
// Hernán, 8/12/2026: «Se debe poder manejar anticipos… vamos a dar otro
// anticipo… se debería manejar como segundo anticipo y debe volver a
// aprobación, para que [compras] lo pueda ver y realizar el pago; si no, la
// info subida queda rezagada en aprobados».
//
// El anticipo que se aprueba con el visto está en la orden (anticipo.js): es
// el N° 1. Los de después son filas de `compras_anticipos`, cada una con su
// visto. Acá se juntan los dos en una sola lista y se dice, de cada uno, si
// espera el visto, si ya se puede pagar y cuánto se pagó.
//
// LO PAGADO NO SE GUARDA EN NINGÚN ANTICIPO. La orden tiene una sola cuenta de
// pagos —los del control de obra— y se reparte en orden: primero el N° 1,
// después el N° 2. Así un pago corregido en el control no deja dos verdades.
//
// Sin base ni pantalla, para poder probarlo.

import { anticipoDe } from "./anticipo.js";

export const POR_APROBAR = "por_aprobar";
export const APROBADO = "aprobado";
export const NO_APROBADO = "no_aprobado";
/** El N° 1 de una orden que todavía no tiene el visto: lo propuso quien pide. */
export const PROPUESTO = "propuesto";

export const ANTICIPO = "anticipo";
/** La factura llegó por más de lo aprobado: esa diferencia también espera un visto. */
export const DIFERENCIA = "diferencia";
/**
 * A una orden ya pagada, y todavía sin factura, se le suma plata (Hernán,
 * 29/12/2026: «quiero modificar el valor para hacer un alcance y posterior a
 * eso subir la factura»). Lleva su visto. Con el visto, el alcance queda
 * ADENTRO del monto de la orden: pasa a valer lo inicial más el alcance, y la
 * factura que llegue se compara contra esa suma.
 */
export const ALCANCE = "alcance";

const CON_VISTO = ["aprobada", "comprada", "recibida"];
const n = v => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(n(v) * 100) / 100;
const plata = v => `$${c2(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Todos los anticipos de una orden, en orden, con lo pagado repartido.
 *
 * @param orden   la orden: su estado y el anticipo que se aprobó con el visto
 * @param filas   las de `compras_anticipos` de esa orden
 * @param base    el monto de la compra, o null si no hay un número cierto
 * @param pagado  lo pagado de la orden
 * @returns {
 *   lista      [{ id, numero, tipo, monto, estado, nota, quien, cuando, pagado, falta }]
 *   hay        la orden se paga por anticipos (tiene alguno que no se rechazó)
 *   aprobado   la suma de los anticipos con visto
 *   esperan    los que esperan el visto (anticipos y diferencias)
 *   porPagar   el primer anticipo con visto al que le falta plata: { numero, monto } o null
 *   faltaPagar lo que falta pagar de los anticipos con visto
 *   retenido   la plata de las diferencias sin visto: todavía no se puede pagar
 *   despues    lo que queda de la compra después de los anticipos con visto, o null
 *   siguiente  el número que le toca al próximo anticipo
 *   alcances   { sumado, porPagar, espera }: lo que los alcances con visto le sumaron a la orden,
 *              lo que de ellos falta pagar, y si hay uno que espera el visto
 * }
 */
export function anticiposDeLaOrden({ orden = {}, filas = [], base = null, pagado = 0 } = {}) {
  const b = n(base) > 0 ? c2(base) : null;
  const lista = [];
  const elPrimero = anticipoDe(orden || {}, b);
  if (elPrimero) {
    const conVisto = CON_VISTO.includes(orden?.estado);
    lista.push({
      id: null, numero: 1, tipo: ANTICIPO, monto: elPrimero.monto, pct: elPrimero.pct ?? null,
      estado: conVisto ? APROBADO : PROPUESTO, nota: "",
      quien: conVisto ? orden.aprobador_nombre || null : null, cuando: conVisto ? orden.aprobado_at || null : null,
    });
  }
  const suyas = (filas || []).filter(Boolean);
  suyas.filter(f => (f.tipo || ANTICIPO) === ANTICIPO)
    .sort((x, y) => n(x.numero) - n(y.numero) || String(x.created_at || "").localeCompare(String(y.created_at || "")))
    .forEach(f => lista.push({
      id: f.id, numero: n(f.numero), tipo: ANTICIPO, monto: c2(f.monto), pct: null, estado: f.estado || POR_APROBAR,
      nota: f.nota || "", pidio: f.pedido_nombre || null,
      quien: f.resuelto_nombre || null, cuando: f.resuelto_at || f.created_at || null, tarea_id: f.tarea_id ?? null,
      motivo: f.resuelto_nota || "",
    }));

  // Lo pagado, repartido en orden entre los que ya tienen el visto.
  let queda = c2(pagado);
  for (const a of lista) {
    if (a.estado !== APROBADO || a.monto == null) { a.pagado = 0; a.falta = a.estado === APROBADO ? null : 0; continue; }
    a.pagado = c2(Math.min(a.monto, Math.max(0, queda)));
    a.falta = c2(a.monto - a.pagado);
    queda = c2(queda - a.pagado);
  }

  const diferencias = suyas.filter(f => f.tipo === DIFERENCIA).map(f => ({
    id: f.id, numero: null, tipo: DIFERENCIA, monto: c2(f.monto), pct: null, estado: f.estado || POR_APROBAR,
    nota: f.nota || "", pidio: f.pedido_nombre || null,
    quien: f.resuelto_nombre || null, cuando: f.resuelto_at || f.created_at || null, tarea_id: f.tarea_id ?? null,
    motivo: f.resuelto_nota || "",
    pagado: 0, falta: 0,
  }));

  // LOS ALCANCES. No son anticipos de la compra: son plata que se le suma a la
  // orden. Con el visto ya están adentro de `base`, así que lo inicial es la
  // base menos ellos, y lo pagado cubre primero lo inicial. Eso solo se puede
  // decir en la orden que se paga entera: en una con anticipos lo pagado ya se
  // repartió entre ellos.
  const alcances = suyas.filter(f => f.tipo === ALCANCE)
    .sort((x, y) => String(x.created_at || "").localeCompare(String(y.created_at || "")) || n(x.id) - n(y.id))
    .map(f => ({
      id: f.id, numero: null, tipo: ALCANCE, monto: c2(f.monto), pct: null, estado: f.estado || POR_APROBAR,
      nota: f.nota || "", pidio: f.pedido_nombre || null,
      quien: f.resuelto_nombre || null, cuando: f.resuelto_at || f.created_at || null, tarea_id: f.tarea_id ?? null,
      motivo: f.resuelto_nota || "",
      pagado: 0, falta: f.estado === APROBADO ? null : 0,
    }));
  const alcancesConVisto = alcances.filter(a => a.estado === APROBADO);
  const sumado = c2(alcancesConVisto.reduce((t, a) => t + a.monto, 0));
  if (b != null && !lista.length) {
    let sobra = c2(Math.max(0, c2(pagado) - Math.max(0, c2(b - sumado))));
    for (const a of alcancesConVisto) {
      a.pagado = c2(Math.min(a.monto, sobra));
      a.falta = c2(a.monto - a.pagado);
      sobra = c2(sobra - a.pagado);
    }
  }

  const conVisto = lista.filter(a => a.estado === APROBADO);
  const aprobado = c2(conVisto.reduce((t, a) => t + n(a.monto), 0));
  const elQueFalta = conVisto.find(a => a.falta > 0.005) || null;
  const faltaPagar = c2(conVisto.reduce((t, a) => t + n(a.falta), 0));
  const todos = [...lista, ...alcances, ...diferencias];
  return {
    lista: todos,
    hay: lista.some(a => a.estado !== NO_APROBADO),
    aprobado,
    esperan: todos.filter(a => a.estado === POR_APROBAR),
    porPagar: elQueFalta ? { numero: elQueFalta.numero, monto: faltaPagar } : null,
    faltaPagar,
    retenido: c2(diferencias.filter(a => a.estado !== APROBADO).reduce((t, a) => t + a.monto, 0)),
    // Lo que queda de la compra DE ANTES: los alcances con visto subieron la base y no son saldo de nadie.
    despues: b != null ? c2(Math.max(0, b - sumado - aprobado)) : null,
    siguiente: lista.reduce((m, a) => Math.max(m, a.numero), 0) + 1,
    alcances: {
      sumado,
      porPagar: c2(alcancesConVisto.reduce((t, a) => t + n(a.falta), 0)),
      espera: alcances.some(a => a.estado === POR_APROBAR),
    },
  };
}

/**
 * ¿Es un abono a la factura? (Hernán, 11/12/2026: con la factura ya cargada,
 * lo que se pide después «no es un anticipo, es un abono o la liquidación».)
 *
 * Con la factura de la orden en el control —no un documento a cuenta—, los
 * pagos que se piden después del primero son abonos a esa factura. El N° 1
 * es el anticipo que se aprobó con la orden y conserva su nombre. Nada de
 * esto se guarda: lo dice el documento del control.
 *
 * @param conFactura  la orden ya tiene su factura en el control
 */
export const esAbono = (a, conFactura = false) => !!conFactura && a?.tipo !== DIFERENCIA && a?.tipo !== ALCANCE && Number(a?.numero) > 1;

/** Cómo se llama: «Anticipo N° 2», «Abono N° 2», «Alcance» o «Diferencia de la factura». */
export const nombreDe = (a, { conFactura = false } = {}) => (a?.tipo === DIFERENCIA ? "Diferencia de la factura"
  : a?.tipo === ALCANCE ? "Alcance"
    : `${esAbono(a, conFactura) ? "Abono" : "Anticipo"} N° ${a?.numero ?? ""}`.trim());

/** En una línea, para la fila de la lista y el título de la tarea: «anticipo N° 2 · $600,00». */
export const enCorto = (a, { conFactura = false } = {}) => (a?.tipo === DIFERENCIA
  ? `la factura llegó por ${plata(a.monto)} más`
  : a?.tipo === ALCANCE ? `alcance · ${plata(a.monto)}`
  : `${esAbono(a, conFactura) ? "abono" : "anticipo"} N° ${a?.numero}${a?.monto != null ? ` · ${plata(a.monto)}` : ""}`);

/** En el título de la tarea: «Aprobar anticipo N° 2 · $600,00», «Aprobar alcance · $300,00», «Aprobar la diferencia de la factura · $122,50». */
export const paraElTitulo = (a, opciones = {}) => (a?.tipo === DIFERENCIA ? `la diferencia de la factura · ${plata(a.monto)}` : enCorto(a, opciones));

/**
 * El anticipo nuevo que alguien escribió: ¿se puede pedir?
 *
 * No puede pasarse de lo que la compra vale: lo anticipado de más no es un
 * anticipo, es un pago de otra cosa. Sin un monto cierto de la compra no hay
 * contra qué medirlo, y se deja.
 *
 * @param escrito   lo que se escribió
 * @param base      el monto de la compra, o null
 * @param aprobado  lo ya aprobado en anticipos
 * @param esperan   lo que ya espera el visto
 * @param conFactura  la factura ya está en el control: lo que se pide es un abono
 * @returns { monto } o { error }
 */
export function anticipoNuevo({ escrito, base = null, aprobado = 0, esperan = 0, conFactura = false } = {}) {
  const monto = c2(escrito);
  if (!(monto > 0)) return { error: conFactura ? "Escribí de cuánto es el abono." : "Escribí de cuánto es el anticipo." };
  const b = n(base) > 0 ? c2(base) : null;
  if (b != null) {
    const libre = c2(b - c2(aprobado) - c2(esperan));
    if (libre <= 0.005) return { error: conFactura ? `La compra es por ${plata(b)} y ya está toda pedida: no queda nada por pagar.`
      : `La compra es por ${plata(b)} y ya está toda en anticipos: no queda nada por anticipar.` };
    if (monto > libre + 0.005) return { error: conFactura ? `De esta compra quedan ${plata(libre)} por pagar: no se puede pedir un abono mayor.`
      : `De esta compra quedan ${plata(libre)} por anticipar: no se puede pedir un anticipo mayor.` };
  }
  return { monto };
}

/**
 * Lo que queda escrito en el historial de la orden.
 *
 * @param a        el anticipo, el alcance o la diferencia
 * @param despues  lo que queda de la compra después de este, o null
 * @param orden    en un alcance, { antes, despues }: cuánto valía la orden y cuánto pasa a valer
 */
export function notaAlPedir(a, { aprobado = false, despues = null, conFactura = false, orden = null } = {}) {
  if (a?.tipo === ALCANCE) {
    const paso = orden?.antes != null && orden?.despues != null ? `: la orden ${aprobado ? "pasa" : "pasaría"} de ${plata(orden.antes)} a ${plata(orden.despues)}` : "";
    return `${aprobado ? "Se aprueba un alcance" : "Se pide el visto para un alcance"} de ${plata(a.monto)}${paso}.${a.nota ? ` ${a.nota}` : ""}`;
  }
  const que = `${nombreDe(a, { conFactura })}: ${plata(a.monto)}`;
  const saldo = a.tipo === ANTICIPO && despues != null && despues > 0.005 ? ` El saldo, ${plata(despues)}, se paga después.` : "";
  const nota = a.nota ? ` ${a.nota}` : "";
  return aprobado
    ? `Se aprueba otro pago. ${que}.${saldo}${nota}`
    : `Se pide el visto para otro pago. ${que}.${nota}`;
}

export function notaAlResolver(a, { aprobado, motivo = "", conFactura = false, orden = null } = {}) {
  if (a?.tipo === ALCANCE && aprobado) return notaAlPedir(a, { aprobado: true, orden });
  const que = `${nombreDe(a, { conFactura })}: ${plata(a.monto)}`;
  return aprobado ? `Se aprueba. ${que}.` : `No se aprueba. ${que}.${motivo ? ` ${motivo}` : ""}`;
}

/**
 * Las tareas de «pagar» que ya se cumplieron: los anticipos con visto que
 * quedaron pagados enteros y todavía tienen su tarea abierta. La de una
 * diferencia se cumple cuando la compra quedó pagada entera: esa plata es lo
 * último que se paga.
 *
 * @param anticipos  lo de anticiposDeLaOrden
 * @param compra     { total, pagado }  lo que vale la compra hoy y lo pagado
 * @returns [{ id, tarea_id }]
 */
export const tareasCumplidas = (anticipos = {}, { total = null, pagado = 0 } = {}) => {
  const todaPagada = n(total) > 0 && c2(pagado) >= c2(total) - 0.005;
  return (anticipos.lista || [])
    .filter(a => a.id != null && a.tarea_id != null && a.estado === APROBADO
      && (a.tipo === DIFERENCIA || (a.tipo === ALCANCE && a.falta == null) ? todaPagada : a.falta != null && a.falta <= 0.005))
    .map(a => ({ id: a.id, tarea_id: a.tarea_id }));
};

/**
 * Lo que la lista de órdenes tiene que decir de los anticipos de una orden.
 *
 * @returns { esperaVisto, porPagar, alcancePorPagar }
 *   · esperaVisto  qué espera el visto, en corto, o "" («anticipo N° 2 · $600,00»)
 *   · porPagar     { numero, monto } del anticipo con visto que falta pagar, o null
 *   · alcancePorPagar  lo que falta pagar de los alcances con visto, o 0
 */
export function paraLaLista(anticipos = null, { conFactura = false } = {}) {
  if (!anticipos) return { esperaVisto: "", porPagar: null, alcancePorPagar: 0 };
  return {
    esperaVisto: (anticipos.esperan || []).map(a => enCorto(a, { conFactura })).join(" y "),
    porPagar: anticipos.porPagar || null,
    alcancePorPagar: anticipos.alcances?.porPagar || 0,
  };
}

// ── EL ALCANCE ───────────────────────────────────────────────────────────

/**
 * ¿A esta orden se le puede pedir un alcance?
 *
 * Es para la orden que ya se compró y que en el control tiene un documento «a
 * cuenta» —un pago sin papel, un anticipo, una proforma—: la factura todavía
 * no llegó. Con la factura en el control lo que se pide es un pago de esa
 * factura («Autorizar otro pago»). En una orden que se paga por anticipos, la
 * plata de más va por «Otro anticipo». Y de a uno: con un alcance esperando el
 * visto no se pide otro.
 *
 * @param documento  lo que la orden tiene en el control: { aCuenta, aOficina } o null
 * @param anticipos  lo de anticiposDeLaOrden
 */
export function puedeUnAlcance({ estado, base = null, documento = null, anticipos = null } = {}) {
  if (!["comprada", "recibida"].includes(estado) || !anticipos) return false;
  if (!(n(base) > 0) || !documento || !documento.aCuenta) return false;
  if (n(documento.aOficina) > 0.005) return false;
  if (anticipos.hay) return false;
  return !anticipos.alcances?.espera;
}

/** El alcance que alguien escribió: { monto, despues } —cuánto pasa a valer la orden— o { error }. */
export function alcanceNuevo({ escrito, base = null } = {}) {
  const monto = c2(escrito);
  if (!(monto > 0)) return { error: "Escribí de cuánto es el alcance." };
  const b = n(base) > 0 ? c2(base) : null;
  if (b == null) return { error: "Esta orden no tiene un monto cierto al que sumarle el alcance." };
  return { monto, antes: b, despues: c2(b + monto) };
}

/**
 * Hasta cuánto se puede pagar HOY de una orden, o null si no hay tope.
 *
 * Con anticipos, lo que tiene visto y no se pagó. Sin anticipos se paga la
 * compra entera, menos la diferencia de la factura que todavía espera un
 * visto. Recibida la compra, el saldo ya se puede pagar: no hay tope.
 */
export function topeParaPagar({ estado, base = null, pagado = 0, anticipos = null } = {}) {
  const b = n(base) > 0 ? c2(base) : null;
  if (!anticipos) return null;
  if (anticipos.hay && estado !== "recibida") return c2(anticipos.faltaPagar);
  if (anticipos.retenido > 0.005 && b != null) return c2(Math.max(0, b - anticipos.retenido - c2(pagado)));
  return null;
}

// ── EL DOCUMENTO DEL CONTROL ─────────────────────────────────────────────

/** Los documentos que no cierran la compra: después de ellos tiene que llegar la factura. */
const A_CUENTA = ["anticipo", "proforma"];

/**
 * ¿El documento que la orden tiene en el control es «a cuenta», y la factura
 * que llega lo reemplaza?
 *
 * Un anticipo o una proforma, siempre. Y también lo que entró como «factura»
 * sin número: no es una factura, es la proforma o el anticipo que se pagó antes
 * de tenerla (así entró el primero, y por eso Proveedores decía «al día»).
 *
 * El RUC solo no la hace factura (Hernán, 16/12/2026): «Para el proveedor» le
 * pone su RUC a lo que se paga, y la proforma pagada de la orden 89 quedaba
 * como si fuera la factura; la de verdad, al llegar, no la podía reemplazar.
 * Factura es la que tiene su número o su autorización del SRI.
 */
//
// Y lo que una persona confirmó que no tiene factura: su papel es una
// transferencia o una proforma (Hernán, 15/12/2026; migración 227).
export const esACuenta = doc => !!doc && !doc.facturada_con_id
  && (A_CUENTA.includes(doc.clase) || facturaSinDatos(doc) || !!doc.sin_factura_at);

// Solo la que dice ser FACTURA: un recibo o una nota de venta sin número es un
// recibo de verdad —el de un maestro— y cierra la compra.
export const facturaSinDatos = doc => !!doc && (doc.clase || "factura") === "factura"
  && !String(doc.numero_factura || "").trim() && !String(doc.clave_acceso || "").trim();

/**
 * Con qué clase entra al control lo que compras carga al pagar.
 *
 * Se aprobó un anticipo y se paga ese anticipo, sin el número de ninguna
 * factura: lo que entra es un ANTICIPO, no la factura de la compra. Cargado
 * como factura, el control la ve pagada entera y el resto de la compra no
 * figura en ningún lado.
 *
 * Con número de documento es una factura de verdad —el proveedor facturó el
 * anticipo—, y se respeta. Lo mismo si alguien ya eligió otra clase.
 *
 * @param clase     la que está puesta en el formulario
 * @param total     por cuánto es el documento que se carga
 * @param numero    el número del documento, si lo tiene
 * @param anticipo  el monto de los anticipos con visto, o null
 * @param base      el monto de la compra, o null
 */
export function claseAlCargar({ clase = "factura", total = 0, numero = "", anticipo = null, base = null } = {}) {
  if (clase !== "factura" || String(numero || "").trim()) return clase;
  const t = c2(total), a = n(anticipo) > 0 ? c2(anticipo) : null, b = n(base) > 0 ? c2(base) : null;
  if (a == null || !(t > 0) || t > a + 0.005) return clase;
  if (b != null && t >= b - 0.005) return clase;
  return "anticipo";
}

/**
 * Las asignaciones a rubros del documento, cuando su total cambia.
 *
 * El anticipo de $400 que pasa a ser la factura de $1.322,50: lo que ya
 * estaba asignado queda, y la diferencia va al destino de la orden. Si el
 * total baja, todo se achica en la misma proporción.
 *
 * @param asignaciones  las del documento: [{ id, obra_rubro_id, obra_actividad_id, monto }]
 * @param total         el total nuevo
 * @param destino       { obra_rubro_id } o { obra_actividad_id } de la orden, o null
 * @returns { agregar: [{ ...destino, monto }], cambiar: [{ id, monto }], sinDestino }
 */
export function asignacionesAlCambiarElTotal(asignaciones = [], total = 0, destino = null) {
  const filas = (asignaciones || []).filter(x => x && n(x.monto) > 0);
  const hoy = c2(filas.reduce((t, x) => t + n(x.monto), 0));
  const nuevo = c2(total);
  const dif = c2(nuevo - hoy);
  if (Math.abs(dif) <= 0.005) return { agregar: [], cambiar: [], sinDestino: false };
  if (dif > 0) {
    if (!destino) return { agregar: [], cambiar: [], sinDestino: true };
    // Si ya hay una fila contra ese mismo destino, crece esa: no se parte en dos.
    // Y la misma partida de una orden de cambio por aprobar, sin rubro todavía (236).
    const misma = filas.find(x => (destino.obra_rubro_id != null && Number(x.obra_rubro_id) === Number(destino.obra_rubro_id))
      || (destino.obra_actividad_id != null && Number(x.obra_actividad_id) === Number(destino.obra_actividad_id))
      || (destino.obra_rubro_id == null && destino.obra_actividad_id == null && destino.orden_cambio_linea_id != null
        && x.obra_rubro_id == null && x.obra_actividad_id == null && Number(x.orden_cambio_linea_id) === Number(destino.orden_cambio_linea_id)));
    return misma
      ? { agregar: [], cambiar: [{ id: misma.id, monto: c2(n(misma.monto) + dif) }], sinDestino: false }
      : { agregar: [{ ...destino, monto: dif }], cambiar: [], sinDestino: false };
  }
  // Baja: en proporción, y el centavo que sobre o falte va a la fila más grande.
  const cambiar = filas.map(x => ({ id: x.id, monto: c2(n(x.monto) * nuevo / hoy) }));
  const resto = c2(nuevo - cambiar.reduce((t, x) => t + x.monto, 0));
  if (cambiar.length && Math.abs(resto) > 0.001) {
    const mayor = cambiar.reduce((m, x) => (x.monto > m.monto ? x : m), cambiar[0]);
    mayor.monto = c2(mayor.monto + resto);
  }
  return { agregar: [], cambiar, sinDestino: false };
}

/**
 * La factura llegó por más de lo aprobado: ¿hay que pedir un visto por la
 * diferencia?
 *
 * Solo en una orden que se paga entera: lo aprobado era ese monto, y la
 * factura dice otro. En una orden con anticipos el saldo «se paga después» y
 * lo que se paga ahora ya tiene su visto.
 *
 * @returns la diferencia, o 0
 */
export function diferenciaPorAprobar({ antes = null, total = 0, hayAnticipos = false } = {}) {
  const a = n(antes) > 0 ? c2(antes) : null;
  if (hayAnticipos || a == null) return 0;
  const dif = c2(c2(total) - a);
  return dif > 0.005 ? dif : 0;
}
