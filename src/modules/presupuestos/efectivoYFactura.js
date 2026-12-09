// EFECTIVO Y FACTURA: LAS DOS FORMAS DE PAGO DE UN PRESUPUESTO.
//
// Hernán, 9/12/2026: «va a tener dos tipos de rubros, los que no tienen IVA y
// se pagan en efectivo y los que sí tienen IVA y se pagan mediante factura.
// Pero no se escoge rubro a rubro sino entre capítulos un porcentaje del
// capítulo, por ejemplo en estructura se podrá pagar en efectivo el 30 % del
// valor… Entonces vamos a tener dos totales, uno de los valores más IVA y
// otro de los valores sin IVA… y un gran total.» Y lo precisó ese mismo día:
// «el 30 % es un aproximado, el presupuesto es referencial… La realidad se
// verá en control de obra, cuánto pagado en efectivo y cuánto contra factura
// al final de la obra».
//
// Cómo queda:
//   · Cada capítulo puede decir qué parte de su valor se paga en efectivo, en
//     porcentaje. Esa parte no lleva IVA. El resto va con factura y lleva el
//     IVA del presupuesto.
//   · Los honorarios se facturan enteros: se calculan sobre todo el costo
//     directo, como siempre, y llevan IVA.
//   · Al pie salen el total con factura (con su IVA), el total en efectivo y
//     el gran total, que es la suma de los dos.
//
// El porcentaje vive en la lista de capítulos del presupuesto
// (`presupuestos.capitulos[].efectivo_pct`) y ESE ES EL ÚNICO LUGAR donde se
// dice, igual que la marca de los opcionales: no hay dos datos que puedan
// dejar de coincidir ni migración que correr.
//
// LA PARTE EN EFECTIVO SE DICE POR CAPÍTULO, NUNCA RUBRO POR RUBRO. El
// porcentaje es del capítulo y es aproximado: repartirlo entre sus rubros
// sería escribir, al lado de cada precio, un número que nadie dio. Por eso
// con una parte en efectivo el IVA no puede ir «en cada rubro»: va al pie.
//
// Un presupuesto sin parte en efectivo no cambia en nada: todo vale lo mismo
// que antes y estas funciones no agregan ningún renglón.
//
// Sin base de datos: números que entran, números que salen.

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;

/** El porcentaje en efectivo de un capítulo: entre 0 y 100, con dos decimales como mucho. */
export function pctEfectivo(capitulo) {
  const p = Number(capitulo?.efectivo_pct);
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.min(100, r2(p));
}

/** ¿Algún capítulo de la lista tiene una parte en efectivo? */
export const hayEfectivo = (capitulos = []) => (capitulos || []).some(c => pctEfectivo(c) > 0);

/**
 * Lo que se escribió en la casilla, como porcentaje: acepta la coma y el
 * signo %, y lo deja entre 0 y 100. Vacío o algo que no es un número, 0.
 */
export function leerPorcentaje(texto) {
  const p = Number(String(texto ?? "").replace("%", "").replace(",", ".").trim());
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.min(100, r2(p));
}

/**
 * Ponerle a un capítulo su porcentaje en efectivo, o quitárselo (0).
 *
 * @returns la lista nueva; o la misma si no hay nada que cambiar
 */
export function conPorcentaje(capitulos = [], nombre, pct) {
  const cap = (capitulos || []).find(c => c.nombre === nombre);
  const nuevo = leerPorcentaje(pct);
  if (!cap || pctEfectivo(cap) === nuevo) return capitulos;
  return capitulos.map(c => {
    if (c !== cap) return c;
    const { efectivo_pct, ...sinEso } = c;
    return nuevo > 0 ? { ...sinEso, efectivo_pct: nuevo } : sinEso;
  });
}

/**
 * CUÁNTO VA EN EFECTIVO Y CUÁNTO CON FACTURA, capítulo por capítulo.
 *
 * Cada capítulo redondea lo suyo a centavos y el total en efectivo es la suma
 * de esos redondeos: así el cuadro de capítulos suma lo que dice el pie.
 *
 * @param items      los rubros QUE SUMAN (sin los de capítulos opcionales), con su `total` sin IVA
 * @param capitulos  la lista de capítulos del presupuesto
 * @returns { hay, subtotal, efectivo, factura,
 *            capitulos: [{ nombre, subtotal, pct, efectivo, factura }] } — solo los que tienen parte en efectivo
 */
export function parteEnEfectivo(items = [], capitulos = []) {
  const subtotal = r2((items || []).reduce((s, i) => s + n(i.total), 0));
  const filas = [];
  for (const c of capitulos || []) {
    // Un capítulo opcional no suma en el presupuesto: tampoco lleva parte en efectivo.
    const pct = c?.opcional ? 0 : pctEfectivo(c);
    if (!(pct > 0)) continue;
    const delCap = r2((items || []).filter(i => (i.capitulo || "") === c.nombre).reduce((s, i) => s + n(i.total), 0));
    if (!delCap) continue;
    const efectivo = r2(delCap * pct / 100);
    filas.push({ nombre: c.nombre, subtotal: delCap, pct, efectivo, factura: r2(delCap - efectivo) });
  }
  const efectivo = r2(filas.reduce((s, f) => s + f.efectivo, 0));
  return { hay: efectivo !== 0, subtotal, efectivo, factura: r2(subtotal - efectivo), capitulos: filas };
}

const tasa = v => n(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });

/**
 * LOS RENGLONES DEL PIE cuando hay una parte en efectivo. Los escriben igual
 * la pantalla, el PDF, el Excel y lo que ve el cliente: los nombres salen de
 * acá para que no digan una cosa en un lado y otra en otro.
 *
 * @param tot  lo que devuelve totalesPresupuesto() con su parte en efectivo
 * @returns [] si no hay parte en efectivo; si no, en orden:
 *          factura (con sus honorarios), iva (si lleva), totalFactura, efectivo y total
 */
export function renglonesDePago(tot) {
  if (!tot || !(n(tot.efectivo) > 0)) return [];
  const conIva = n(tot.iva_pct) > 0;
  return [
    { k: "factura", etiqueta: "Con factura", monto: tot.facturado },
    conIva && { k: "iva", etiqueta: `IVA (${tasa(tot.iva_pct)} %) de lo facturado`, monto: tot.iva },
    conIva && { k: "totalFactura", etiqueta: "Total con factura", monto: tot.total_factura },
    { k: "efectivo", etiqueta: "Total en efectivo, sin IVA", monto: tot.efectivo },
    { k: "total", etiqueta: "GRAN TOTAL", monto: tot.total },
  ].filter(Boolean);
}

/** Cómo se lee el porcentaje de un capítulo: «30 %», «12,5 %». */
export const porcentajeDice = pct => `${tasa(pct)} %`;

/** Lo que se le aclara a quien lee el documento. Son sus palabras del 9/12/2026. */
export const NOTA_REFERENCIAL = "La parte en efectivo es referencial. Lo pagado en efectivo y lo pagado contra factura se liquidan en el control de obra.";
