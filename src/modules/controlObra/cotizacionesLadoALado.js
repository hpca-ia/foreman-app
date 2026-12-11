// DOS O TRES COTIZACIONES LADO A LADO: ELEGIR DE CADA UNA Y MANDARLO A COMPRAS.
//
// Hernán, 11/12/2026: «Módulo de diferencias. No solo comparar proformas con
// el presupuesto, aquí quiero comparar dos proformas, tal como lo hicimos en
// presupuestos… de esa manera puedo escoger a quién comprar y de ahí poder
// comparar con presupuesto». Y enseguida: «Puedo comparar las dos… o tres,
// escoger ítems de cada una y enviar eso a orden de compra a que se
// gestione». «Se generarían más de una orden de compra si se escogen ítems de
// distintos proveedores»: sí, una por proveedor. «Si yo creo una orden de
// compra, de una vez está aprobada»: sí, si la manda él.
//
// CÓMO ES:
//
//   · LA MATRIZ ES LA DE PRESUPUESTOS (presupuestos/matrizDeCotizaciones.js),
//     sin capítulos: una fila por trabajo y una columna por proveedor. NOVA
//     ubica cada renglón de la segunda y la tercera en la fila de lo mismo que
//     cotizó la primera, o le abre una fila propia. La que dio solo un total
//     va por su total, en su fila: no se reparte entre las filas de nadie.
//
//   · SE ELIGE FILA POR FILA, o todo lo de un proveedor. Una fila es de un
//     solo proveedor: elegir otro en la misma fila lo reemplaza.
//
//   · LO ELEGIDO DE CADA PROVEEDOR ES UNA ORDEN DE COMPRA, con su cotización
//     adjunta y sus renglones: los elegidos aprobados, los demás afuera. El
//     monto es la misma cuenta que hace Compras al aprobar por renglones
//     (compras/porRenglones.js): el IVA parejo del papel se suma; un IVA que
//     no es parejo, o un descuento sobre el total, no se reparte por renglón.
//
// Sin base ni pantalla: se puede probar (pruebas/cotizacionesLadoALado.test.mjs).

import { matrizDeCotizaciones, elegir, totalDelRenglon, filasParaUbicar } from "../presupuestos/matrizDeCotizaciones.js";
import { cuentaDeLoAprobado, plata } from "../compras/porRenglones.js";

/** Hasta cuántas cotizaciones se comparan a la vez. */
export const MAXIMO = 3;

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const texto = v => String(v ?? "").trim();
const num = v => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

/** Los papeles del análisis, en el orden en que se subieron. */
export const papelesDe = analisis => (Array.isArray(analisis?.papeles) ? analisis.papeles : []);

/** El número del papel que entra: nunca se repite, aunque se saque uno. */
export const siguienteId = papeles => (papeles || []).reduce((m, p) => Math.max(m, n(p.id)), 0) + 1;

/**
 * La matriz de las cotizaciones del análisis: una sola tanda de filas, sin
 * capítulos. @returns lo de matrizDeCotizaciones: { empresas, grupos, celdaDe }
 */
export function matrizDe(papeles = []) {
  return matrizDeCotizaciones({
    cotizaciones: (papeles || []).map(p => ({
      id: p.id, proveedor: texto(p.proveedor) || `Cotización ${p.id}`,
      renglones: Array.isArray(p.renglones) ? p.renglones : [], totales: p.totales || null,
    })),
  });
}

/** Las filas de la matriz, todas juntas (hay un solo grupo, el de «sin capítulo»). */
export const filasDe = matriz => (matriz?.grupos || []).flatMap(g => g.filas);

/** Lo que se le dice a NOVA para que ubique los renglones de la cotización que entra. */
export const dondeUbicar = matriz => ({ capitulos: [], filas: filasParaUbicar(matriz) });

/**
 * Elegir —o soltar— una fila para un proveedor, o todo lo que cotizó.
 * @param que  { fila } o { todo: true }
 */
export function elegirEn(matriz, elegidos = {}, papelId, que = {}) {
  return que.todo ? elegir(matriz, elegidos, papelId, { capitulo: (matriz?.grupos || [])[0]?.capitulo ?? "" })
    : elegir(matriz, elegidos, papelId, { fila: que.fila });
}

/** Lo elegido que sigue existiendo: una fila que ya no está, o un papel que se sacó, no cuentan. */
export function elegidosVigentes(matriz, elegidos = {}) {
  const out = {};
  for (const [fila, id] of Object.entries(elegidos || {})) if (matriz?.celdaDe(fila, id)) out[fila] = Number(id);
  return out;
}

/**
 * EL PIE DEL PAPEL, como lo guarda Compras en `lectura` (porRenglones.pieParaGuardar).
 * Un descuento dicho en porcentaje se pasa a plata con la suma del mismo papel.
 */
export function pieDelPapel(papel) {
  const t = papel?.totales || {};
  const suma = r2((papel?.renglones || []).reduce((s, r) => s + totalDelRenglon(r), 0));
  const pct = n(t.descuento_pct);
  const descuento = t.sin_descuento ? 0 : n(t.descuento_monto) > 0 ? r2(t.descuento_monto) : pct > 0 && pct < 100 ? r2(suma * pct / 100) : 0;
  return {
    renglones: (papel?.renglones || []).length,
    subtotal: num(t.subtotal), iva: num(t.iva), total: num(t.total),
    descuento: descuento || null,
  };
}

/**
 * LO QUE DICE EL PAPEL QUE VALE TODO: su total; si no lo dice, su subtotal
 * más su IVA; y si tampoco, la suma de sus renglones. Nada que el papel no diga.
 */
export function totalDelPapel(papel) {
  const t = papel?.totales || {};
  if (n(t.total) > 0) return r2(t.total);
  if (n(t.subtotal) > 0 && num(t.iva) != null) return r2(n(t.subtotal) + n(t.iva));
  return r2((papel?.renglones || []).reduce((s, r) => s + totalDelRenglon(r), 0));
}

/**
 * LO ELEGIDO DE CADA PROVEEDOR: qué renglones de su papel, y por cuánto va
 * su orden de compra.
 *
 * @returns [{ papel, ks: [índice del renglón en su papel], filas, n, todos, cuenta, sinPrecio }]
 *   `cuenta` es la de Compras al aprobar por renglones: { parcial, subtotal, iva, pct, total, comoVa }.
 *   Solo los papeles con algo elegido.
 */
export function loElegido({ matriz, elegidos = {}, papeles = [] } = {}) {
  const vigentes = elegidosVigentes(matriz, elegidos);
  return (papeles || []).map(papel => {
    const filas = Object.keys(vigentes).filter(f => String(vigentes[f]) === String(papel.id));
    const ks = [...new Set(filas.map(f => matriz.celdaDe(f, papel.id)?.renglon).filter(k => k != null))].sort((a, b) => a - b);
    const renglones = papel.renglones || [];
    const items = renglones.map((r, k) => ({ id: k, monto: totalDelRenglon(r), descripcion: texto(r.descripcion) }));
    const fuera = new Set(items.filter(x => !ks.includes(x.id)).map(x => x.id));
    const cuenta = cuentaDeLoAprobado({ items, fuera, pie: pieDelPapel(papel), montoDelPapel: totalDelPapel(papel) });
    return { papel, ks, filas, n: renglones.length, todos: ks.length === renglones.length, cuenta, sinPrecio: !(cuenta.total > 0) };
  }).filter(x => x.ks.length);
}

/** Cómo se dice el monto de la orden de un proveedor, con su IVA o por qué no lo lleva. */
export function dichoDelMonto(cuenta) {
  if (!cuenta) return "";
  if (!cuenta.parcial) return `${plata(cuenta.total)}, el total de su cotización`;
  if (cuenta.comoVa === "con-iva") return `${plata(cuenta.total)} (${plata(cuenta.subtotal)} + IVA ${cuenta.pct} %)`;
  if (cuenta.comoVa === "sin-repartir-iva") return `${plata(cuenta.total)} sin IVA: el IVA de su papel no es parejo y no se reparte por renglón`;
  if (cuenta.comoVa === "sin-repartir-descuento") return `${plata(cuenta.total)} a precio de lista y sin IVA: su descuento de ${plata(cuenta.descuento)} es sobre el total y no se reparte por renglón`;
  if (cuenta.comoVa === "sin-iva") return `${plata(cuenta.total)}, su papel no cobra IVA`;
  return `${plata(cuenta.total)}, la suma de esos renglones`;
}

/** Qué pide la orden de un proveedor: lo primero que se le compra, y cuántas cosas más. */
export function descripcionDeLaOrden(papel, ks = []) {
  const dichos = ks.map(k => texto(papel?.renglones?.[k]?.descripcion)).filter(Boolean);
  const corto = s => (s.length > 90 ? `${s.slice(0, 89).trimEnd()}…` : s);
  if (!dichos.length) return `Lo elegido de la cotización de ${texto(papel?.proveedor) || "un proveedor"}`;
  if (dichos.length === 1) return corto(dichos[0]);
  if (dichos.length === 2) return corto(`${dichos[0]} y ${dichos[1]}`);
  return `${corto(dichos[0])} y ${dichos.length - 1} cosas más`;
}

/**
 * Lo que queda escrito en el historial de la orden: de dónde salió y qué de
 * su cotización entra.
 */
export function notaDeLaOrden({ elegido, titulo = "", otros = [] }) {
  const { papel, ks, n: total, cuenta } = elegido;
  const quien = texto(papel.proveedor) || "este proveedor";
  const deDonde = `Sale de Diferencias${titulo ? `, «${titulo}»` : ""}`
    + (otros.length ? `: se comparó con ${otros.join(" y ")}.` : ".");
  const que = ks.length === total
    ? ` Se elige toda la cotización de ${quien}, por ${dichoDelMonto(cuenta)}.`
    : ` Se eligen ${ks.length} de ${total} renglones de la cotización de ${quien}, por ${dichoDelMonto(cuenta)}.`
      + " Los demás quedan afuera: se compran a otro proveedor o no se compran.";
  return deDonde + que;
}

/** Las órdenes que todavía no salieron: la de un papel que ya tiene una viva no sale dos veces. */
export function porMandar(elegidos = [], estados = {}) {
  return (elegidos || []).filter(e => !ordenViva(e.papel, estados) && !e.sinPrecio);
}

/** ¿La orden que salió de este papel sigue en pie? Una anulada ya no cuenta. */
export function ordenViva(papel, estados = {}) {
  const id = papel?.orden?.solicitud_id;
  if (id == null) return false;
  const estado = estados[id];
  return estado !== "anulada" && estado !== "no-esta";
}

/**
 * Cómo va la comparación, para la lista de análisis.
 * @returns { cotizaciones, proveedores, filas, elegidas, mandadas }
 */
export function comoVaLaComparacion(analisis) {
  const papeles = papelesDe(analisis);
  const matriz = matrizDe(papeles);
  const filas = filasDe(matriz).length;
  const elegidas = Object.keys(elegidosVigentes(matriz, analisis?.elegidos || {})).length;
  return {
    cotizaciones: papeles.length,
    proveedores: papeles.map(p => texto(p.proveedor)).filter(Boolean),
    filas, elegidas,
    mandadas: papeles.filter(p => p.orden?.solicitud_id != null).length,
  };
}

/**
 * LO ELEGIDO, COMO UNA PLANILLA, para compararlo con el presupuesto de la
 * obra por el mismo camino que una propuesta («Contra el contrato de la
 * obra»): la lee el lector de planillas, sin modelo, y cada renglón se
 * empareja con su rubro.
 *
 * Los precios son los de la matriz: con el descuento general de cada papel ya
 * restado, que es lo que de verdad se paga. Sin IVA, como los costos del
 * presupuesto. Al pie, la suma, para que la lectura cuadre contra algo.
 *
 * @returns filas para XLSX.utils.aoa_to_sheet
 */
export function planillaDeLoElegido({ matriz, elegidos = [] } = {}) {
  const filas = [["Proveedor", "Descripción", "Unidad", "Cantidad", "P. unitario", "Total"]];
  let suma = 0;
  for (const e of elegidos || []) {
    const deMatriz = (matriz?.empresas || []).find(x => String(x.id) === String(e.papel.id));
    for (const k of e.ks) {
      const r = deMatriz?.renglones?.find(x => x.k === k) || e.papel.renglones[k];
      const total = totalDelRenglon(r);
      const cantidad = n(r.cantidad) || 1;
      suma += total;
      filas.push([texto(e.papel.proveedor), texto(r.descripcion), texto(r.unidad), cantidad, Math.round(total / cantidad * 1e4) / 1e4, total]);
    }
  }
  filas.push(["", "Subtotal", "", "", "", r2(suma)]);
  return filas;
}

/** El nombre del archivo de lo elegido: es el título con que queda el análisis contra el contrato. */
export function nombreDeLaPlanilla(elegidos = []) {
  const quienes = [...new Set((elegidos || []).map(e => texto(e.papel.proveedor)).filter(Boolean))];
  const limpio = s => s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${limpio(`Lo elegido de ${quienes.join(" + ") || "las cotizaciones"}`).slice(0, 120)}.xlsx`;
}
