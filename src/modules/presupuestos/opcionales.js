// EXTRAS OPCIONALES: CAPÍTULOS QUE VAN DEBAJO DEL TOTAL Y NO SUMAN.
//
// Hernán, 2/12/2026: «capítulos extras con sus rubros y que funcionen igual a
// los otros». 7/12/2026: capítulos de extras después del total, «que no sumen
// al presupuesto por si el cliente desea agregar esos extras». Y el 8/12/2026
// lo definió:
//   · Quedan las dos cosas. Los «extras del capítulo» de siempre (el rubro
//     marcado `extra`, migración 122) siguen dentro de su capítulo y siguen
//     sumando. Lo nuevo son capítulos enteros debajo del total, que no suman.
//   · Al exportar o compartir se elige si salen: sin marcarlo, el cliente no
//     los ve.
//   · Su valor se muestra con los mismos honorarios e IVA del presupuesto: lo
//     que pagaría el cliente si los agrega.
//
// Un capítulo es opcional si lo dice la lista de capítulos del presupuesto
// (`presupuestos.capitulos[].opcional`), y ESE ES EL ÚNICO LUGAR donde se dice:
// los rubros no llevan marca propia, así no hay dos datos que puedan dejar de
// coincidir, ni migración que correr. Todo lo que lee los rubros de un
// presupuesto desde afuera —la obra al activarse, el cronograma, los avisos,
// el control— ya tiene el presupuesto a mano: usa `losQueSuman(rubros,
// presupuesto.capitulos)` y lo opcional queda afuera.
//
// Un presupuesto sin capítulos opcionales no cambia en nada: todas estas
// funciones devuelven lo mismo que reciben.
import { lineasHonorarios, totalesPresupuesto } from "./honorarios.js";
import { estructura } from "./estructura.js";
import { ivaPorRubro } from "./ivaPorRubro.js";
import { parteEnEfectivo, segunElEfectivo } from "./efectivoYFactura.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;

export const esOpcional = c => !!c?.opcional;
/** Los nombres de los capítulos opcionales. */
export const nombresOpcionales = (capitulos = []) => new Set((capitulos || []).filter(esOpcional).map(c => c.nombre));
export const hayOpcionales = (capitulos = []) => (capitulos || []).some(esOpcional);

/** Los rubros que SUMAN al presupuesto: todos menos los de un capítulo opcional. */
export function losQueSuman(items = [], capitulos = []) {
  const o = nombresOpcionales(capitulos);
  return o.size ? (items || []).filter(i => !o.has(i.capitulo || "")) : items;
}
/** Y los de los capítulos opcionales. */
export function losOpcionales(items = [], capitulos = []) {
  const o = nombresOpcionales(capitulos);
  return o.size ? (items || []).filter(i => o.has(i.capitulo || "")) : [];
}

/** ¿Están los opcionales al final, todos juntos? Así se dibujan: debajo del total. */
export function estaPartida(capitulos = []) {
  let hubo = false;
  for (const c of capitulos || []) {
    if (esOpcional(c)) hubo = true;
    else if (hubo) return false;
  }
  return true;
}

/**
 * LOS OPCIONALES VAN AL FINAL. Cada grupo conserva su orden; se renumera.
 * Si ya estaban al final devuelve la misma lista, sin tocarla.
 */
export function partirOpcionales(capitulos = []) {
  if (estaPartida(capitulos)) return capitulos;
  return [...capitulos.filter(c => !esOpcional(c)), ...capitulos.filter(esOpcional)].map((c, i) => ({ ...c, orden: i + 1 }));
}

/**
 * Pasar un capítulo a opcional, o incluirlo en el presupuesto. El que pasa a
 * opcional va al final de los opcionales; el que se incluye, al final de los
 * que suman. Los demás no se mueven.
 *
 * @returns la lista nueva, renumerada; o la misma si no hay nada que cambiar
 */
export function conOpcional(capitulos = [], nombre, si) {
  const cap = (capitulos || []).find(c => c.nombre === nombre);
  if (!cap || esOpcional(cap) === !!si) return capitulos;
  const resto = capitulos.filter(c => c !== cap);
  const { opcional, ...sinMarca } = cap;
  const suyo = si ? { ...sinMarca, opcional: true } : sinMarca;
  const suman = resto.filter(c => !esOpcional(c)), opcionales = resto.filter(esOpcional);
  return (si ? [...suman, ...opcionales, suyo] : [...suman, suyo, ...opcionales]).map((c, i) => ({ ...c, orden: i + 1 }));
}

/**
 * El presupuesto con el que se valoran los opcionales: sus mismos honorarios
 * en porcentaje y su mismo IVA. El honorario de monto fijo queda afuera.
 */
export const paraValorarOpcionales = (presupuesto = {}) =>
  ({ ...presupuesto, honorarios: lineasHonorarios(presupuesto).filter(h => h.tipo !== "monto") });

/**
 * LA PARTE EN EFECTIVO DE LOS EXTRAS OPCIONALES (Hernán, 9/12/2026: «también
 * tienen la condición de pago con IVA y en efectivo, son parte del análisis de
 * pagos»). La misma cuenta que la del presupuesto (efectivoYFactura.js) —el
 * porcentaje de cada capítulo, y los rubros con el suyo—, pero sobre los
 * capítulos opcionales y sus rubros. Siguen sin sumar: lo que va en efectivo
 * de un extra no entra en el total del presupuesto, sino en lo que costaría
 * si el cliente lo agrega.
 *
 * @returns lo mismo que parteEnEfectivo()
 */
export function pagoDeOpcionales(items = [], capitulos = []) {
  const suyos = (capitulos || []).filter(esOpcional).map(({ opcional, ...c }) => c);
  return parteEnEfectivo(losOpcionales(items, capitulos), suyos);
}

/**
 * CUÁNTO SERÍAN LOS OPCIONALES SI EL CLIENTE LOS AGREGA: su subtotal y, con
 * los mismos honorarios e IVA del presupuesto, el total. Un honorario de monto
 * fijo no se repite: ya está cobrado en el presupuesto, y agregar un extra no
 * lo vuelve a cobrar. Con una parte en efectivo, esa parte no lleva IVA: lo
 * con factura y lo en efectivo, por separado (`facturado`, `total_factura`,
 * `efectivo`), como en el presupuesto.
 *
 * @returns { rubros, subtotal, honorarios_monto, iva_pct, iva, total, efectivo, facturado, total_factura, pago,
 *            capitulos: [{ nombre, rubros, subtotal }] }
 */
export function valorDeOpcionales(items = [], capitulos = [], presupuesto = {}, conIva = true) {
  const suyos = losOpcionales(items, capitulos);
  const subtotal = r2(suyos.reduce((s, i) => s + n(i.total), 0));
  // Con la parte en efectivo apagada en el presupuesto, todo con factura.
  const c = segunElEfectivo(presupuesto, items, capitulos);
  const pago = pagoDeOpcionales(c.items, c.capitulos);
  const t = totalesPresupuesto(subtotal, paraValorarOpcionales(presupuesto), conIva, pago.efectivo);
  return {
    rubros: suyos.length, subtotal: t.subtotal, honorarios: t.honorarios, honorarios_monto: t.honorarios_monto, iva_pct: t.iva_pct, iva: t.iva, total: t.total,
    efectivo: t.efectivo, facturado: t.facturado, total_factura: t.total_factura, pago,
    capitulos: (capitulos || []).filter(esOpcional).map(c => {
      const delCap = suyos.filter(i => (i.capitulo || "") === c.nombre);
      return { nombre: c.nombre, rubros: delCap.length, subtotal: r2(delCap.reduce((s, i) => s + n(i.total), 0)) };
    }),
  };
}

/**
 * LO QUE EL DOCUMENTO ESCRIBE DE LOS OPCIONALES, debajo del total: sus
 * capítulos, numerados a continuación de los del presupuesto, y lo que
 * valdrían. Lo usan el PDF, el Excel y la vista de «así va a salir».
 *
 * @param opcionales  { capitulos, items }: los capítulos opcionales y sus rubros; null si no salen
 * @param desde       cuántos capítulos tiene el presupuesto antes de estos
 * CON UNA PARTE EN EFECTIVO (Hernán, 9/12/2026), los extras la llevan como el
 * presupuesto: cada rubro con su marca o su columna, y su valor partido en lo
 * con factura y lo en efectivo. Al que cotiza no se le cuenta cómo paga el
 * cliente: en ese formato salen sin esa marca.
 *
 * @returns null si no hay nada que escribir; si no
 *          { capitulos, items, caps, tot, iva, pago }: `caps` como los de estructura(),
 *          `tot` como totalesPresupuesto(), `iva` como ivaPorRubro() (o null) y
 *          `pago` como parteEnEfectivo()
 */
export function opcionalesDelDocumento(opcionales, presupuesto = {}, { conIva = true, ivaEnRubros = false, conPrecio = true, desde = 0 } = {}) {
  // Con la parte en efectivo apagada en el presupuesto, sin ella (efectivoYFactura.js).
  const segun = segunElEfectivo(presupuesto, opcionales?.items || [], opcionales?.capitulos || []);
  const items = segun.items.map(i => {
    if (conPrecio) return i;
    const { en_efectivo, efectivo_pct, ...sinMarca } = i;
    return sinMarca;
  });
  if (!items.length) return null;
  const capitulos = segun.capitulos.map(c => ({ ...c, opcional: true }));
  const caps = estructura({ capitulos, items, desde });
  if (!caps.length) return null;
  const p = paraValorarOpcionales(presupuesto);
  const pago = conPrecio ? pagoDeOpcionales(items, capitulos) : parteEnEfectivo([], []);
  return {
    capitulos, items, caps, pago,
    tot: totalesPresupuesto(items.reduce((s, i) => s + n(i.total), 0), p, conIva, pago.efectivo),
    // Con una parte en efectivo, el IVA de cada rubro es el de lo que le queda con factura.
    iva: ivaEnRubros && conIva && conPrecio ? ivaPorRubro(items, p, pago.hay ? pago : null) : null,
  };
}
