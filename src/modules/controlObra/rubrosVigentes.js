// LO QUE ESTÁ APROBADO HOY DE CADA RUBRO, CONTANDO SUS ÓRDENES DE CAMBIO.
//
// Hernán, 14/12/2026: «no se ve el valor unitario y cantidad de lo aprobado vs
// el presupuesto, eso confunde».
//
// Una orden de cambio no le cambia la cantidad al rubro del contrato: deja el
// rubro como se firmó y agrega renglones aparte. Diferencias comparaba contra
// la cantidad firmada, y entonces lo que una orden ya había movido se volvía a
// mover: al tumbado de 100 m² al que la orden anterior le sacó 30 se le volvían
// a descontar 30 al leer una cotización de 70. Al revés, cobraba dos veces lo
// que ya se había pedido de más.
//
// Acá la cantidad es la firmada más lo que suman y menos lo que quitan sus
// órdenes. El precio unitario es siempre el que firmó el cliente.
//
// CUENTAN TAMBIÉN LAS QUE ESPERAN SU APROBACIÓN: pedir de nuevo lo que ya está
// en un borrador es pedirlo dos veces el día que se firman las dos. Por eso al
// lado va siempre cuál orden y cuánto.

import { claseDePartida, precioDelContrato } from "./clasesDePartida.js";
import { codigoDeOrden } from "./presupuestoParaGastar.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const c4 = v => Math.round(n(v) * 10000) / 10000;

/** ¿Esta orden cuenta? No la anulada, la reemplazada por otra ni la rechazada. */
const ordenViva = o => !!o && !o.anulada && !o.reemplazada_at && o.estado !== "rechazada";

/** ¿Esta línea le cambia la cantidad a un rubro? Un trabajo nuevo que lo nombra, no. */
const mueveUnRubro = l => l?.obra_rubro_id != null && claseDePartida(l) !== "nuevo";

/**
 * @param lineas   { [ordenId]: [líneas de la orden] }
 * @param antesDe  solo las órdenes anteriores a esta: un renglón que ya salió
 *                 en una orden se lee contra lo que había antes de ella
 * @returns { [rubroId]: { neto, detalle: [{ codigo, aprobada, cantidad }] } },
 *   con la cantidad en negativo cuando la orden quita
 */
export function movidoPorOrdenes({ ordenes = [], lineas = {} } = {}, { antesDe = null } = {}) {
  const por = {};
  for (const o of ordenes || []) {
    if (!ordenViva(o) || (antesDe != null && Number(o.id) >= Number(antesDe))) continue;
    for (const l of (lineas || {})[o.id] || []) {
      const cantidad = mueveUnRubro(l) ? c4(l.tipo === "quita" ? -n(l.cantidad) : n(l.cantidad)) : 0;
      if (!cantidad) continue;
      const k = Number(l.obra_rubro_id), codigo = codigoDeOrden(o);
      por[k] = por[k] || { neto: 0, detalle: [] };
      por[k].neto = c4(por[k].neto + cantidad);
      const ya = por[k].detalle.find(x => x.codigo === codigo);
      if (ya) ya.cantidad = c4(ya.cantidad + cantidad);
      else por[k].detalle.push({ codigo, aprobada: o.estado === "aprobada", cantidad });
    }
  }
  return por;
}

const conCantidad = (r, cantidad) => ({ ...r, cantidad, total_base: (n(r.total_base) / n(r.cantidad)) * cantidad });

/**
 * El contrato como está hoy: cada rubro con su cantidad y su total vigentes.
 *
 * El que ninguna orden tocó vuelve igual; el otro trae `_contrato` (como se
 * firmó) y `_movido` (cuál orden y cuánto). Los renglones con que una orden
 * aprobada entra al control —el negativo de lo que quita, y el de lo que suma a
 * un rubro— no van: ya están contados en el rubro.
 *
 * @param quitas  { ordenes, lineas }, lo que devuelve cargarOrdenes
 */
export function contratoVigente(rubros = [], quitas = null, opciones = {}) {
  const movido = movidoPorOrdenes(quitas || {}, opciones);
  const yaContado = r => r?.origen === "orden_cambio" && (n(r.total_base) < 0
    || ((quitas?.lineas || {})[r.orden_cambio_id] || []).some(l => l.tipo !== "quita" && mueveUnRubro(l)
      && String(l.descripcion || "").trim() && String(r.descripcion || "").startsWith(String(l.descripcion).trim())));
  return (rubros || []).filter(r => !yaContado(r)).map(r => {
    const m = movido[Number(r.id)];
    if (!m || !(n(r.cantidad) > 0)) return r;
    return { ...conCantidad(r, Math.max(0, c4(n(r.cantidad) + m.neto))), _contrato: r, _movido: m.detalle };
  });
}

/** ¿Las órdenes lo sacaron entero? Entonces no hay contra qué comparar. */
export const yaSalio = r => !!r?._movido && !(n(r.cantidad) > 0);

/**
 * LOS RUBROS PARA MEDIR BENEFICIOS: como se firmaron, no como están hoy.
 *
 * Beneficios cuenta solo lo que el cliente ya aprobó, y descuenta por su lado
 * lo que quitan las órdenes aprobadas (beneficiosConOrdenes.js). Un borrador no
 * puede bajarle el beneficio a nada. Los que movió una orden llevan al lado:
 *
 *   `_queda`    lo firmado menos lo que ya le quitaron las órdenes aprobadas
 *   `_aumento`  lo que le suman las órdenes: deja su margen con la orden, y
 *               contarlo también en el rubro sería contarlo dos veces
 */
export function paraMedirBeneficios(rubros = [], quitas = null) {
  const movido = movidoPorOrdenes(quitas || {});
  const suma = (detalle, cuenta) => c4(detalle.filter(cuenta).reduce((t, d) => t + Math.abs(d.cantidad), 0));
  return (rubros || []).map(r => {
    const m = movido[Number(r.id)];
    if (!m || !(n(r.cantidad) > 0)) return r;
    return {
      ...r,
      _queda: Math.max(0, c4(n(r.cantidad) - suma(m.detalle, d => d.aprobada && d.cantidad < 0))),
      _aumento: suma(m.detalle, d => d.cantidad > 0),
    };
  });
}

/** El precio unitario que firmó el cliente, sin IVA, aunque hoy no quede nada de ese rubro. */
export const precioFirmado = rubro => precioDelContrato(rubro?._contrato || rubro);

/** Lo aprobado hoy: cantidad × precio firmado = total, sin IVA. null si no tiene precio. */
export function loAprobado(rubro) {
  const unitario = rubro ? precioFirmado(rubro) : null;
  if (unitario == null) return null;
  const cantidad = n(rubro.cantidad);
  return { cantidad, unidad: rubro.unidad || "", unitario, total: c2(unitario * cantidad) };
}

/** «100 en el contrato · OC-03 le quitó 30», o "" si ninguna orden lo tocó. */
export function porQueEsaCantidad(rubro, fmt = v => String(c2(v))) {
  if (!rubro?._movido?.length) return "";
  return [`${fmt(rubro._contrato.cantidad)} en el contrato`, ...rubro._movido.map(x =>
    `${x.codigo} le ${x.cantidad < 0 ? "quitó" : "sumó"} ${fmt(Math.abs(x.cantidad))}${x.aprobada ? "" : " (sin aprobar todavía)"}`)].join(" · ");
}
