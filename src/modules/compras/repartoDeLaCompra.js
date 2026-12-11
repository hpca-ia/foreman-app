// REPARTIR LA FACTURA DE UNA ORDEN ENTRE RUBROS, DESDE LA ORDEN.
//
// Hernán, 4/12/2026: «en la orden de compra, ¿puedo asignar prorrateando el
// monto entre los rubros, o asignando valores de la factura a cada rubro? ¿o
// eso solo se hace en control?». Se hacía solo en el control, sobre la
// factura ya cargada. Ahora, al registrar la factura desde la orden, se
// reparte igual que allá: en partes iguales, a prorrata de lo que pesa cada
// rubro, por porcentaje o escribiendo el monto. Las cuentas son las mismas
// del control (repartoDeFactura.js): no pueden dar otro número.
//
// Lo que no se reparte va al destino de la orden —su agrupación o su rubro—,
// que es lo que la pantalla siempre dijo. Hasta ahora, con algún renglón
// repartido, el resto quedaba sin asignar en el control.

import { destinoDe } from "./destinoDelRenglon.js";
import { asignadoDe, sobraDelReparto, prorratearEntreRubros, repartoDeRenglones, sinTitulos } from "../controlObra/repartoDeFactura.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;

/** Cuánto se repartió, cuánto falta y cuánto sobra, al centavo. */
export function estadoDelReparto(reparto = [], total) {
  const repartido = asignadoDe(reparto);
  const sobra = sobraDelReparto(reparto, total);
  const falta = sobra > 0 ? 0 : Math.max(0, c2(n(total) - repartido));
  return { repartido, falta, sobra, cuadrado: sobra === 0 && falta < 0.005 };
}

/** En partes iguales: el último se queda con el resto, para que la suma dé exacta. */
export function enPartesIguales(reparto = [], total) {
  const cuantos = (reparto || []).length;
  if (!cuantos || !(n(total) > 0)) return reparto;
  const parte = Math.floor((n(total) / cuantos) * 100) / 100;
  return reparto.map((x, j) => ({ ...x, monto: j === cuantos - 1 ? c2(n(total) - parte * (cuantos - 1)) : parte }));
}

/** A prorrata de lo que presupuesta cada rubro: la cuenta del control. */
export const aProrrata = (reparto = [], rubros = [], total) => prorratearEntreRubros(reparto, rubros, total);

/** El porcentaje de una línea, sobre el total del documento. */
export const porcentajeDe = (linea, total) => (n(total) > 0 ? Math.round((n(linea?.monto) / n(total)) * 10000) / 100 : "");

/** Escribir el porcentaje de una línea calcula su monto. */
export const montoDelPorcentaje = (pct, total) => Math.round(n(total) * n(pct)) / 100;

/** Marcar o desmarcar un rubro. Marcar no reparte: arranca en cero y lo pone quien sabe. */
export function marcar(reparto = [], rubroId) {
  const id = Number(rubroId);
  return (reparto || []).some(x => Number(x.id) === id)
    ? reparto.filter(x => Number(x.id) !== id)
    : [...(reparto || []), { tipo: "rubro", id, monto: 0 }];
}

/** Marcar todos los de una lista, sin repetir los ya marcados. */
export function marcarTodos(reparto = [], ids = []) {
  const ya = new Set((reparto || []).map(x => Number(x.id)));
  return [...(reparto || []), ...ids.map(Number).filter(id => !ya.has(id)).map(id => ({ tipo: "rubro", id, monto: 0 }))];
}

/**
 * Los renglones que leyó NOVA, listos para la ventana: cada uno con el rubro
 * que propone NOVA (o ninguno), para que quien carga lo vea y lo cambie.
 */
export const renglonesLeidos = leido => (leido?.items || [])
  .map((x, k) => ({ ...x, k, obra_rubro_id: x.rubro_id != null ? Number(x.rubro_id) : null,
    destino: x.rubro_id != null ? `rubro:${Number(x.rubro_id)}` : null }));

/**
 * Los renglones de la cotización, con a dónde va cada uno (migración 217),
 * listos para la ventana (Hernán, 11/12/2026: «el camino de la asignación
 * puede iniciar desde la proforma»). Los que quien dio el visto dejó fuera no
 * se compran: no entran al reparto.
 */
export const renglonesDeLaCotizacion = (items = [], adjuntoId) => (items || [])
  .filter(x => Number(x.adjunto_id) === Number(adjuntoId) && x.aprobado !== false)
  .map((x, k) => {
    const destino = destinoDe(x);
    return { k: `c${x.id ?? k}`, id: x.id, descripcion: x.descripcion, cantidad: x.cantidad, unidad: x.unidad,
      monto: Number(x.monto) || 0, destino, obra_rubro_id: destino?.startsWith("rubro:") ? Number(destino.slice(6)) : null,
      deLaCotizacion: true };
  });

/** ¿La cotización ya dice a dónde va algún renglón? */
export const cotizacionRepartida = renglones => (renglones || []).some(x => destinoDe(x));

/**
 * Los renglones que leyó NOVA, cada uno con su rubro, como reparto: llevados
 * al total del documento —el papel los trae sin IVA— y exactos al centavo.
 * Es la misma cuenta del control («Asignar N de M»).
 *
 * @param items  [{ obra_rubro_id, monto }]  los renglones de la ventana
 */
export function desdeLosRenglones(items = [], total, rubros = []) {
  // A un rubro, a un capítulo entero o a una agrupación: los dos últimos se
  // reparten entre sus rubros por lo que pesa cada uno (sinTitulos).
  const conDestino = (items || []).map(x => ({ destino: destinoDe(x), monto: x.monto }));
  if (!conDestino.some(x => x.destino)) return [];
  return sinTitulos(repartoDeRenglones(conDestino, total), rubros).filter(x => x.tipo === "rubro");
}

/**
 * Lo que viaja al control, como lo espera `facturarCompra`.
 *
 * Sin reparto, nada: el documento va entero al destino de la orden, como
 * siempre. Con reparto, una línea por rubro, y lo que falta al destino de la
 * orden. Si la orden no tiene destino, lo que falta queda por asignar.
 *
 * @param destino  { obra_rubro_id } o { obra_actividad_id } de la orden, o null
 * @returns { repartos: [{ obra_rubro_id | obra_actividad_id, monto }], sinAsignar }
 */
export function repartosParaElControl(reparto = [], total, destino = null) {
  const lineas = (reparto || []).filter(x => n(x.monto) > 0)
    .map(x => ({ obra_rubro_id: Number(x.id), monto: c2(x.monto) }));
  if (!lineas.length) return { repartos: [], sinAsignar: 0 };
  const { falta } = estadoDelReparto(lineas.map(x => ({ monto: x.monto })), total);
  const alDestino = destino?.obra_rubro_id ? { obra_rubro_id: Number(destino.obra_rubro_id) }
    : destino?.obra_actividad_id ? { obra_actividad_id: Number(destino.obra_actividad_id) } : null;
  if (falta >= 0.005 && alDestino) return { repartos: [...lineas, { ...alDestino, monto: falta }], sinAsignar: 0 };
  return { repartos: lineas, sinAsignar: falta >= 0.005 ? falta : 0 };
}
