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
// CON UNA PARTE EN EFECTIVO (Hernán, 9/12/2026: «¿se perdió la opción de
// poner IVA en cada rubro?»). Cada rubro lleva IVA solo sobre lo que paga con
// factura: su total menos lo que va en efectivo (efectivoYFactura.js). Su
// total con IVA es todo lo que cuesta: lo en efectivo, lo facturado y el IVA
// de lo facturado. Así las columnas siguen sumando el gran total del pie.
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
 * CON EL IVA EN CADA RUBRO, TODO TOTAL VA CON IVA Y AL PIE NO SE SUMA NADA
 * (Hernán, 7/12/2026: «si escojo que el IVA se sume en cada rubro, los valores
 * totales y de resumen deben tener IVA... no la suma al final»). Por eso los
 * honorarios del pie también salen con el suyo: es lo que le falta a los
 * rubros para llegar al total del presupuesto, que es el mismo de siempre. Si
 * son varios, cada uno lleva su parte y los centavos van al más grande.
 *
 * @param items        los rubros del presupuesto, con su `total` sin IVA
 * @param presupuesto  de acá sale la tasa (`iva_pct`)
 * @param pago         lo que devuelve parteEnEfectivo(), o null: sin él, nada va en efectivo
 * @returns {
 *   tasa,              el porcentaje
 *   iva, conIva,       lo que suman todos los rubros
 *   efectivo,          lo que va en efectivo de todos ellos (0 sin `pago`)
 *   de(rubro),         { iva, conIva, efectivo } de un rubro (por su id)
 *   suma(rubros),      { total, efectivo, iva, conIva } de varios: un capítulo, sus extras
 *   honorarios,        los del pie: [{ ...el honorario, monto, iva, conIva }]
 *   honorariosConIva,  lo que suman con su IVA
 *   total,             rubros más honorarios, todo con IVA: el total del presupuesto
 * }
 */
export function ivaPorRubro(items = [], presupuesto = {}, pago = null) {
  const efDe = r => (pago?.de ? r2(pago.de(r)) : 0);
  const sub = items.reduce((s, i) => s + n(i.total), 0);
  const efectivo = r2(items.reduce((s, i) => s + efDe(i), 0));
  const t = totalesPresupuesto(sub, { ...presupuesto, honorarios: [], honorarios_pct: 0 }, true, efectivo);
  const enOrden = items.map((it, k) => ({ it, k })).sort(porId);
  // El IVA, sobre lo que cada uno paga con factura. Sin efectivo es su total:
  // la misma cuenta de siempre, al centavo.
  const { totales } = conIvaCuadrado(enOrden.map(x => r2(r2(x.it.total) - efDe(x.it))), t.iva_pct, r2(t.total - t.efectivo));
  const cuenta = new Map();
  // Sin parte en efectivo cada uno sale como siempre, sin el dato del efectivo.
  const conEf = !!pago?.de;
  enOrden.forEach((x, j) => {
    const ef = efDe(x.it);
    cuenta.set(clave(x.it, x.k), { iva: r2(totales[j] - r2(r2(x.it.total) - ef)), conIva: r2(totales[j] + ef), ...(conEf ? { efectivo: ef } : {}) });
  });

  const de = rubro => cuenta.get(clave(rubro, items.indexOf(rubro))) || { iva: 0, conIva: r2(rubro?.total), ...(conEf ? { efectivo: 0 } : {}) };
  const suma = (rubros = []) => rubros.reduce((s, r) => {
    const x = de(r);
    return { total: r2(s.total + n(r.total)), ...(conEf ? { efectivo: r2(s.efectivo + x.efectivo) } : {}), iva: r2(s.iva + x.iva), conIva: r2(s.conIva + x.conIva) };
  }, { total: 0, ...(conEf ? { efectivo: 0 } : {}), iva: 0, conIva: 0 });

  // Los honorarios, con su IVA. El del presupuesto se calcula sobre rubros más
  // honorarios: lo que no es de los rubros es de ellos.
  const todo = totalesPresupuesto(sub, presupuesto, true, efectivo);
  const honorarios = todo.honorarios.map(h => ({ ...h, iva: r2(h.monto * todo.iva_pct / 100) }));
  const falta = r2(r2(todo.iva - t.iva) - honorarios.reduce((s, h) => s + h.iva, 0));
  if (falta && honorarios.length) {
    const mayor = honorarios.reduce((m, h) => (Math.abs(h.monto) > Math.abs(m.monto) ? h : m), honorarios[0]);
    mayor.iva = r2(mayor.iva + falta);
  }
  honorarios.forEach(h => { h.conIva = r2(h.monto + h.iva); });
  const honorariosConIva = r2(honorarios.reduce((s, h) => s + h.conIva, 0));

  return { tasa: t.iva_pct, iva: t.iva, conIva: t.total, ...(conEf ? { efectivo: t.efectivo } : {}), de, suma, honorarios, honorariosConIva, total: todo.total };
}
