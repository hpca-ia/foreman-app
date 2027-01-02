// LA CARÁTULA DEL CONSOLIDADO: CUÁLES ESTÁN APROBADAS Y CUÁLES NO.
//
// El consolidado decía dos totales de «órdenes aprobadas» y no coincidían: la
// carátula sumaba las partidas solas, sin honorarios ni IVA, y la hoja de cada
// orden traía un cuadro con lo que esas mismas órdenes pusieron en el control,
// que lleva las dos cosas. Eran las mismas órdenes contadas de dos maneras, y
// en un papel que se firma eso es una pregunta segura.
//
// Y la lista no decía cuál estaba aprobada: una enviada que todavía se discute
// salía igual que una firmada, y había que ir a su hoja para saberlo.
//
// Ahora la carátula las separa —aprobadas, por aprobar y las que no cuentan—
// y el monto de cada una es EL TOTAL DE SU HOJA: partidas, honorarios e IVA.
// Es el mismo número que el cliente firmó y el que entra al control, así que
// la carátula, las hojas y el control dicen lo mismo.
//
// Aparte y sin base de datos, para poder probar la cuenta sin armar un PDF.

import { mandaEnElControl } from "./revisionesDeOrden.js";
import { honorariosDe, pctQueCorresponde } from "./honorariosDeOrden.js";

const c2 = v => Math.round((Number(v) || 0) * 100) / 100;

/** Los grupos de la carátula, en el orden en que se leen. */
export const GRUPOS = [
  { clave: "aprobadas", titulo: "APROBADAS", pie: "TOTAL DE ÓRDENES APROBADAS" },
  { clave: "por_aprobar", titulo: "POR APROBAR", pie: "TOTAL DE ÓRDENES POR APROBAR" },
  // Sin total: sumar lo que no vale es invitar a que alguien lo cobre.
  { clave: "no_cuentan", titulo: "NO CUENTAN: ANULADAS, RECHAZADAS O REEMPLAZADAS", pie: null },
];

/**
 * En qué grupo va una orden.
 *
 * Aprobada es la que manda en el control: firmada, sin anular y sin una
 * modificación que la haya reemplazado. La misma regla que usa la pantalla,
 * para que el papel no cuente una orden que la pantalla no cuenta.
 */
export function grupoDe(orden) {
  if (mandaEnElControl(orden)) return "aprobadas";
  if (orden?.anulada || orden?.reemplazada_at || orden?.estado === "rechazada") return "no_cuentan";
  return "por_aprobar";
}

/** Cómo se dice el estado de una orden, con las palabras de la pantalla. */
export function estadoQueSeDice(orden) {
  if (orden?.anulada) return "Anulada";
  if (orden?.reemplazada_at) return "Reemplazada";
  if (orden?.estado === "aprobada") return "Aprobada";
  if (orden?.estado === "rechazada") return "Rechazada";
  if (orden?.estado === "enviada") return "Enviada";
  return "Borrador";
}

/** El total de una orden como lo dice su hoja: neto, honorarios e IVA. */
export function totalDelPapel({ orden, lineas = [], obra = null, iva = 0 } = {}) {
  return honorariosDe({ lineas, pct: pctQueCorresponde(orden, obra), iva }).total;
}

/**
 * La carátula entera: cada grupo con sus órdenes y su total.
 *
 * @param ordenes         todas las órdenes de la obra
 * @param lineasPorOrden  las partidas de cada una, por id de la orden
 * @param obra            para el porcentaje de honorarios del contrato
 * @param iva             el IVA de la obra (15 = 15%), 0 si no lleva
 * @returns { grupos, aprobadas, porAprobar, conHonorarios }
 */
export function caratulaDe({ ordenes = [], lineasPorOrden = {}, obra = null, iva = 0 } = {}) {
  // El orden del papel es el de emisión, no el de la pantalla.
  const enOrden = [...(ordenes || [])].sort((a, b) => (a.numero || 0) - (b.numero || 0));
  let conHonorarios = false;
  const grupos = GRUPOS.map(g => {
    const filas = enOrden.filter(o => grupoDe(o) === g.clave).map(o => {
      const cuenta = honorariosDe({ lineas: lineasPorOrden[o.id] || [], pct: pctQueCorresponde(o, obra), iva });
      if (cuenta.hay) conHonorarios = true;
      return { orden: o, estado: estadoQueSeDice(o), total: cuenta.total };
    });
    return { ...g, filas, total: g.pie ? c2(filas.reduce((t, f) => t + f.total, 0)) : null };
  }).filter(g => g.filas.length);
  const de = clave => grupos.find(g => g.clave === clave)?.total || 0;
  return { grupos, aprobadas: de("aprobadas"), porAprobar: de("por_aprobar"), conHonorarios };
}

/** La línea que explica qué trae cada monto, para que nadie lo compare con el neto. */
export function queTraeElMonto({ conHonorarios = false, iva = 0 } = {}) {
  const con = [conHonorarios && "honorarios", Number(iva) > 0 && "IVA"].filter(Boolean);
  return `El monto de cada orden es el total de su hoja${con.length ? `, con ${con.join(" e ")}` : ""}.`;
}
