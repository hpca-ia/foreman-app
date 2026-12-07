// EL IVA EN CADA RUBRO.
//
// Hernán, 7/12/2026: «Quiero poder agregar IVA a todos los rubros del
// presupuesto uno a uno... una columna al lado, tener la opción de agregar en
// los rubros o al final.» La tasa es la misma para todos (la del presupuesto)
// y van las dos columnas: el IVA del rubro y su total con IVA. También en el
// PDF y en el Excel.
//
// Es solo dónde se MUESTRA el IVA: el presupuesto vale lo mismo con el IVA al
// final que rubro por rubro. Por eso la cuenta no es «total × tasa» redondeado
// renglón por renglón —la suma de los redondeos no es el redondeo de la suma,
// y el pie diría unos centavos distintos de lo que suman las columnas—: es la
// misma con la que la obra recibe sus rubros al activarse
// (`conIvaCuadrado`). Cada rubro lleva su IVA redondeado y los centavos que
// falten o sobren van al rubro más grande. Así las columnas suman lo del pie,
// y el total con IVA de cada rubro es el que después tiene en el control.
//
// Sin base de datos: números que entran, números que salen.

import { conIvaCuadrado } from "../controlObra/cuadrarConElPapel.js";
import { totalesPresupuesto } from "./honorarios.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;

/** ¿Este presupuesto muestra el IVA en cada rubro? Si no, va al final, como siempre. */
export const ivaEnRubros = p => p?.exportacion?.ivaEnRubros === true;

// El mismo orden en la pantalla y en el documento: si dos rubros empatan en
// ser el más grande, el centavo no puede caer en uno acá y en otro allá.
const porId = (a, b) => String(a.it.id ?? "").localeCompare(String(b.it.id ?? ""), undefined, { numeric: true }) || (a.k - b.k);
const clave = (it, k) => (it?.id != null ? `id:${it.id}` : `pos:${k}`);

/**
 * El IVA y el total con IVA de cada rubro.
 *
 * Los honorarios del pie no entran: no son rubros, y su IVA se sigue viendo
 * al final con ellos.
 *
 * @param items        los rubros del presupuesto, con su `total` sin IVA
 * @param presupuesto  de acá sale la tasa (`iva_pct`)
 * @returns {
 *   tasa,              el porcentaje
 *   iva, conIva,       lo que suman todos los rubros
 *   de(rubro),         { iva, conIva } de un rubro (por su id)
 *   suma(rubros),      { total, iva, conIva } de varios: un capítulo, sus extras
 * }
 */
export function ivaPorRubro(items = [], presupuesto = {}) {
  const sub = items.reduce((s, i) => s + n(i.total), 0);
  const t = totalesPresupuesto(sub, { ...presupuesto, honorarios: [], honorarios_pct: 0 }, true);
  const enOrden = items.map((it, k) => ({ it, k })).sort(porId);
  const { totales } = conIvaCuadrado(enOrden.map(x => r2(x.it.total)), t.iva_pct, t.total);
  const cuenta = new Map();
  enOrden.forEach((x, j) => cuenta.set(clave(x.it, x.k), { iva: r2(totales[j] - r2(x.it.total)), conIva: totales[j] }));

  const de = rubro => cuenta.get(clave(rubro, items.indexOf(rubro))) || { iva: 0, conIva: r2(rubro?.total) };
  const suma = (rubros = []) => rubros.reduce((s, r) => {
    const x = de(r);
    return { total: r2(s.total + n(r.total)), iva: r2(s.iva + x.iva), conIva: r2(s.conIva + x.conIva) };
  }, { total: 0, iva: 0, conIva: 0 });

  return { tasa: t.iva_pct, iva: t.iva, conIva: t.total, de, suma };
}
