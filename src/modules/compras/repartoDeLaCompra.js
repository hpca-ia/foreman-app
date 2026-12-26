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
import { montoDeSolicitud } from "../controlObra/calculos.js";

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

// Una línea del reparto que es la adición de una orden de cambio por aprobar
// («linea») no es un rubro, aunque tenga el mismo número que uno.
const esDeRubro = x => x?.tipo !== "linea";

/** Marcar o desmarcar un rubro. Marcar no reparte: arranca en cero y lo pone quien sabe. */
export function marcar(reparto = [], rubroId) {
  const id = Number(rubroId);
  return (reparto || []).some(x => esDeRubro(x) && Number(x.id) === id)
    ? reparto.filter(x => !(esDeRubro(x) && Number(x.id) === id))
    : [...(reparto || []), { tipo: "rubro", id, monto: 0 }];
}

/** Marcar todos los de una lista, sin repetir los ya marcados. */
export function marcarTodos(reparto = [], ids = []) {
  const ya = new Set((reparto || []).filter(esDeRubro).map(x => Number(x.id)));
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
  //
  // O A LA ADICIÓN DE UNA ORDEN DE CAMBIO POR APROBAR («ocl:», tipo «linea»).
  // Hernán, 25/12/2026: en la factura de una orden de compra, el renglón del
  // porcelanato de los mesones va a la adición de la orden de cambio que
  // cambió esa especificación, y el resto a sus rubros. Queda ahí, en ámbar,
  // y pasa a su rubro cuando la orden de cambio se aprueba (236 y 238).
  const conDestino = (items || []).map(x => ({ destino: destinoDe(x), monto: x.monto }));
  if (!conDestino.some(x => x.destino)) return [];
  return sinTitulos(repartoDeRenglones(conDestino, total), rubros).filter(x => x.tipo === "rubro" || x.tipo === "linea");
}

/**
 * Lo que viaja al control, como lo espera `facturarCompra`.
 *
 * Sin reparto, nada: el documento va entero al destino de la orden, como
 * siempre. Con reparto, una línea por rubro, y lo que falta al destino de la
 * orden. Si la orden no tiene destino, lo que falta queda por asignar.
 *
 * @param destino  { obra_rubro_id } o { obra_actividad_id } de la orden, o null
 * @returns { repartos: [{ obra_rubro_id | obra_actividad_id | orden_cambio_linea_id, monto }], sinAsignar }
 */
export function repartosParaElControl(reparto = [], total, destino = null) {
  const lineas = (reparto || []).filter(x => n(x.monto) > 0)
    .map(x => (x.tipo === "linea"
      ? { orden_cambio_linea_id: Number(x.id), monto: c2(x.monto) }
      : { obra_rubro_id: Number(x.id), monto: c2(x.monto) }));
  if (!lineas.length) return { repartos: [], sinAsignar: 0 };
  const { falta } = estadoDelReparto(lineas.map(x => ({ monto: x.monto })), total);
  // O la adición de una orden de cambio por aprobar, si la orden va ahí (238).
  const alDestino = destino?.obra_rubro_id ? { obra_rubro_id: Number(destino.obra_rubro_id) }
    : destino?.obra_actividad_id ? { obra_actividad_id: Number(destino.obra_actividad_id) }
      : destino?.orden_cambio_linea_id ? { orden_cambio_linea_id: Number(destino.orden_cambio_linea_id) } : null;
  if (falta >= 0.005 && alDestino) return { repartos: [...lineas, { ...alDestino, monto: falta }], sinAsignar: 0 };
  return { repartos: lineas, sinAsignar: falta >= 0.005 ? falta : 0 };
}

// ── UNA ORDEN VIVA, CONTADA EN LOS RUBROS DE SUS RENGLONES ──────────────────
//
// Hernán, 12/12/2026: «no está descontando el valor de la proforma… del
// rubro». Una orden cuyos renglones van a cinco rubros se contaba entera en el
// rubro de la orden: los cinco no la veían, y el de la orden la veía de más.
// Ahora cada renglón le resta a su rubro su parte del monto de la orden, con
// su IVA, con la misma cuenta con la que después entra la factura
// (`desdeLosRenglones`). Lo que no tiene rubro sigue yendo al de la orden.

const VIVAS = ["pendiente_aprobacion", "aprobada"];

/**
 * El papel del que sale el monto de la orden, con el mismo orden que
 * `montoDeSolicitud`: la proforma elegida, la única, o la más barata.
 * Un monto acordado sin proforma elegida es de la única, si hay una sola.
 */
export function papelDelMonto(s = {}, adjuntos = []) {
  const mios = (adjuntos || []).filter(a => Number(a.solicitud_id) === Number(s.id) && n(a.monto) > 0);
  const elegida = s.proforma_id != null ? mios.find(a => Number(a.id) === Number(s.proforma_id)) : null;
  if (elegida) return elegida;
  if (s.monto != null && n(s.monto) !== 0) return mios.length === 1 ? mios[0] : null;
  if (mios.length === 1) return mios[0];
  if (mios.length > 1) return mios.reduce((m, a) => (n(a.monto) < n(m.monto) ? a : m));
  return null;
}

/**
 * Las partes de una orden: { obra_rubro_id, monto } por rubro, y lo que no
 * tiene rubro, { resto: true, monto }, que va al destino de la orden.
 *
 * @param monto     cuánto es la orden (con IVA, como el control)
 * @param renglones los del papel del monto, con su destino; los que quien dio
 *                  el visto dejó fuera no cuentan
 * @returns [] si ningún renglón dice a qué rubro va
 */
export function partesDeLaOrden(monto, renglones = [], rubros = []) {
  const vivos = (renglones || []).filter(x => x.aprobado !== false);
  const reparto = vivos.length && n(monto) > 0 ? desdeLosRenglones(vivos, monto, rubros) : [];
  if (!reparto.length) return [];
  // Lo que va a una orden de cambio por aprobar no es de ningún rubro todavía.
  const partes = reparto.filter(p => p.tipo === "rubro" && n(p.monto) > 0).map(p => ({ obra_rubro_id: Number(p.id), monto: c2(p.monto) }));
  const falta = c2(n(monto) - partes.reduce((t, p) => t + p.monto, 0));
  return falta >= 0.005 ? [...partes, { resto: true, monto: falta }] : partes;
}

/**
 * Las órdenes vivas partidas por los rubros de sus renglones, para
 * `comprometidoPorGrupo`: cada parte es la misma orden apuntando a otro rubro
 * y con su `_parte` ({ k, monto, de }), que es la plata que le toca.
 * Las que no tienen renglones con rubro, las compradas y las devueltas pasan
 * tal cual.
 */
export function ordenesPorRenglones(solicitudes = [], adjuntos = [], renglones = [], rubros = []) {
  if (!(renglones || []).length) return solicitudes || [];
  const rubroDe = new Map((rubros || []).map(r => [Number(r.id), r]));
  const salida = [];
  for (const s of solicitudes || []) {
    if (!VIVAS.includes(s.estado) || s.factura_id) { salida.push(s); continue; }
    const { monto, de } = montoDeSolicitud(s, adjuntos);
    const papel = monto > 0 ? papelDelMonto(s, adjuntos) : null;
    const suyos = papel ? renglones.filter(x => Number(x.adjunto_id) === Number(papel.id)) : [];
    const partes = partesDeLaOrden(monto, suyos, rubros);
    if (!partes.length) { salida.push(s); continue; }
    partes.forEach((p, k) => {
      const r = p.resto ? null : rubroDe.get(p.obra_rubro_id);
      salida.push(p.resto
        ? { ...s, _parte: { k, monto: p.monto, de } }
        : { ...s, obra_rubro_id: p.obra_rubro_id, obra_actividad_id: r?.actividad_id ?? null,
          capitulo: r?.capitulo ?? s.capitulo ?? null, _parte: { k, monto: p.monto, de } });
    });
  }
  return salida;
}

/**
 * ¿La orden dice contra qué va en sus renglones? Para no leer «sin asignar» en
 * una que tiene cada renglón en su rubro (Hernán, 14/12/2026).
 *
 * Cuentan los renglones de la cotización con la que se compra que entran en la
 * compra; si tiene varias cotizaciones y no se eligió ninguna, no se sabe.
 *
 * @returns { [ordenId]: "todos" | "parte" }
 */
export function loQueDicenSusRenglones(solicitudes = [], renglones = []) {
  const salida = {};
  for (const s of solicitudes || []) {
    const vivos = (renglones || []).filter(x => Number(x.solicitud_id) === Number(s.id) && x.aprobado !== false
      && (s.proforma_id == null || Number(x.adjunto_id) === Number(s.proforma_id)));
    if (!vivos.length || new Set(vivos.map(x => x.adjunto_id)).size > 1) continue;
    const con = vivos.filter(x => x.obra_rubro_id != null || x.obra_actividad_id != null || x.capitulo).length;
    if (con) salida[s.id] = con === vivos.length ? "todos" : "parte";
  }
  return salida;
}
