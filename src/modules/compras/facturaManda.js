// LA FACTURA MANDA (Hernán, 25/12/2026: «La orden de compra debe cambiar al
// monto de la factura o debe Nova alertar el error entre cotización y factura.
// A la final factura manda»).
//
// El caso: un maestro cotizó, se le pagó la mitad como anticipo, y la factura
// del mismo trabajo llegó por otra plata y a nombre de otra persona. Se pidió
// una orden nueva para el segundo pago, con esa factura, y el control iba a
// contar el trabajo dos veces. Lo correcto es una sola orden: la factura va en
// la que tiene la cotización, la reemplaza, y el pago siguiente se pide ahí.
//
// Tres reglas, sin base ni pantalla para poder probarlas:
//
//  1. LA ORDEN TOMA EL TOTAL DE LA FACTURA —eso ya lo hacía facturaAlControl—,
//     PERO EL ANTICIPO YA APROBADO NO CAMBIA CON ELLA. Un anticipo en
//     porcentaje se calcula sobre el monto de la orden de cada momento: se
//     aprobó «50 % · $460 de $920», se pagaron $460, y con la factura de
//     $977,50 el 50 % daba $488,75 y la orden decía que al anticipo le faltaban
//     $28,75. Queda en la plata que se aprobó.
//  2. LA DIFERENCIA CON LO APROBADO SE DICE, SIN FRENAR: cuánto más o cuánto
//     menos. Es una resta: la hace FOREMAN, no NOVA. En una orden que se paga
//     entera, además, la plata de más sigue esperando su visto (anticipos.js).
//  3. UNA FACTURA EN UNA ORDEN QUE TODAVÍA NO SE COMPRÓ PUEDE SER DE OTRA que
//     ya tiene la cotización pagada y sin factura, en la misma agrupación:
//     se pregunta «¿Es la factura de la orden N°…?».
//  4. LA FACTURA SUBIDA QUE NO ENTRÓ AL CONTROL SE AVISA ARRIBA, en grande
//     (Hernán, 25/12/2026: «En la 77, me sigue saliendo el valor de la
//     cotización no de la factura»). Estaba subida como papel y solo lo decía
//     un enlace chiquito al lado: la orden seguía en lo de la cotización.

import { anticipoEscrito, PCT, plata } from "./anticipo.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;

/** Con el visto dado: lo aprobado ya es plata que alguien autorizó. */
const CON_VISTO = ["aprobada", "comprada", "recibida"];
/** La orden todavía no se compró: la factura se puede llevar a otra. */
export const ANTES_DE_COMPRAR = ["borrador", "requiere_info", "pendiente_aprobacion", "aprobada"];

/**
 * El anticipo aprobado en porcentaje, pasado a la plata que se aprobó, cuando
 * la orden cambia de monto por la factura.
 *
 * @param solicitud  la orden, como está antes de la factura
 * @param antes      el monto sobre el que se aprobó (el de la cotización)
 * @param total      el de la factura
 * @returns { campos: { anticipo_pct: null, anticipo_monto }, nota } o null si no cambia nada
 */
export function anticipoQueQuedaFijo({ solicitud, antes, total } = {}) {
  const e = anticipoEscrito(solicitud || {});
  if (e.tipo !== PCT || !CON_VISTO.includes(solicitud?.estado)) return null;
  const a = c2(antes), t = c2(total);
  if (!(a > 0) || !(t > 0) || Math.abs(t - a) < 0.005) return null;
  const monto = c2(a * e.valor / 100);
  // La base no deja un anticipo igual o mayor que la compra: eso sería pagar todo.
  if (!(monto > 0) || monto >= t - 0.005) return null;
  return {
    campos: { anticipo_pct: null, anticipo_monto: monto },
    nota: `El anticipo aprobado, ${Number(e.valor).toLocaleString("es-EC", { maximumFractionDigits: 2 })} % de ${plata(a)}, queda en ${plata(monto)}.`,
  };
}

/**
 * La diferencia entre lo aprobado y la factura, en palabras.
 *
 * @returns { dif, texto } (dif > 0: la factura es más) o null si son iguales o falta un número
 */
export function diferenciaConLoAprobado({ antes, total } = {}) {
  const a = c2(antes), t = c2(total);
  if (!(a > 0) || !(t > 0)) return null;
  const dif = c2(t - a);
  if (Math.abs(dif) < 0.005) return null;
  return {
    dif,
    texto: `La factura es ${plata(Math.abs(dif))} ${dif > 0 ? "más" : "menos"} que lo aprobado (${plata(a)}). Manda la factura: la orden pasa a ${plata(t)}.`,
  };
}

/**
 * LO QUE LE CAMBIA A LA ORDEN CUANDO LE LLEGA SU FACTURA, por cualquier camino:
 * subida en la orden, enganchada desde el control, desde Alertas («Es esta»),
 * desde caja chica o desde Pendientes (revisión del 26/12/2026: solo la orden
 * lo hacía, y por los demás caminos la orden seguía en lo de la cotización).
 *
 * @param solicitud  la orden, como está antes de la factura
 * @param antes      lo aprobado; sin esto, el monto de la orden
 * @param total      el de la factura
 * @param proveedor  el de la factura, si se sabe
 * @returns { campos, nota, anticipo, diferencia }: campos para la orden (monto,
 *   proveedor, el anticipo fijo), la nota para el historial ("" si no cambia
 *   nada), el anticipo fijo y la diferencia (o null)
 */
export function loQueCambiaConLaFactura({ solicitud = {}, antes = null, total = 0, proveedor = null } = {}) {
  const t = c2(total);
  if (!(t > 0)) return { campos: {}, nota: "", anticipo: null, diferencia: null };
  const aprobado = n(antes) > 0 ? c2(antes) : n(solicitud?.monto) > 0 ? c2(solicitud.monto) : null;
  const fijo = anticipoQueQuedaFijo({ solicitud, antes: aprobado, total: t });
  const diferencia = diferenciaConLoAprobado({ antes: aprobado, total: t });
  const prov = String(proveedor || "").trim();
  return {
    campos: { monto: t, ...(prov ? { proveedor: prov } : {}), ...(fijo ? fijo.campos : {}) },
    nota: [diferencia?.texto, fijo?.nota].filter(Boolean).join(" "),
    anticipo: fijo?.campos || null,
    diferencia,
  };
}

/**
 * Las órdenes de las que puede ser la factura que se subió en esta.
 *
 * @param orden       esta orden: { id, estado }
 * @param actividad   la agrupación de esta orden (la suya o la de su rubro), o null
 * @param tieneFactura en esta orden hay un papel marcado como factura
 * @param candidatas  [{ id, descripcion, proveedor, total, pagado, actividad }]: las del
 *                    proyecto con un pago a cuenta en el control (cotización o anticipo)
 * @returns las que tienen plata pagada y, si se sabe la agrupación, la misma; la más nueva primero
 */
export function deQueOrdenPuedeSer({ orden = {}, actividad = null, tieneFactura = false, candidatas = [] } = {}) {
  if (!tieneFactura || !ANTES_DE_COMPRAR.includes(orden?.estado)) return [];
  return (candidatas || [])
    .filter(c => c && String(c.id) !== String(orden?.id) && n(c.pagado) > 0.005)
    .filter(c => actividad == null || String(c.actividad ?? "") === String(actividad))
    .sort((x, y) => n(y.id) - n(x.id))
    .slice(0, 3);
}

/**
 * El aviso de arriba de la orden cuando la factura está subida pero no entró
 * al control: hasta que entre, la orden sigue en lo de antes.
 *
 * @param factura  el papel marcado como factura que falta cargar ({ monto })
 * @param monto    lo que dice la orden hoy
 * @returns { titulo, detalle } o null
 */
export function avisoDeFacturaSinCargar({ factura, monto } = {}) {
  if (!factura) return null;
  const f = c2(factura.monto), m = c2(monto);
  return {
    titulo: `La factura${f > 0 ? ` de ${plata(f)}` : ""} está subida, pero no entró al control`,
    detalle: `Hasta que entre, la orden sigue en ${m > 0 ? plata(m) : "lo de antes"} y lo que se debe se calcula sobre eso. `
      + "Al cargarla, NOVA la lee y, antes de que entre, ves qué cambia.",
  };
}
