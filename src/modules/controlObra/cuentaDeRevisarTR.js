// REVISAR LA TR: su papel a un lado y, al otro, sus renglones con a dónde va
// cada uno, para reasignar ahí mismo.
//
// (Se llama así y no «revisarTR.js»: en la Mac ese nombre y el de la pantalla,
// RevisarTR.jsx, son el mismo archivo, y armar la aplicación ahí fallaba.)
//
// Hernán, 26/12/2026: «abro el PDF, si algo está mal me toca cerrarlo y
// regresar a asignar. ¿Puedo de alguna manera en una pantalla ver el PDF pero
// también tener la posibilidad de reasignar ahí? Por rubro, por capítulo,
// prorrateado o con porcentajes», y «¿capaz desde Alertas?». Aprobó el diseño
// el mismo día:
//   · desde Alertas → TR, una pantalla entera por TR;
//   · cada renglón con su destino, elegido en el presupuesto al costado;
//   · o toda la TR a un destino, por porcentajes, en partes iguales o a
//     prorrata de lo presupuestado;
//   · se guarda sola: no deja guardar más que la factura (dice por cuánto se
//     pasa); de menos sí, y queda «falta asignar»;
//   · «Siguiente para mirar» lleva a la próxima que no cuadra;
//   · si la TR viene de una orden de compra, cambia el control: la orden
//     aprobada queda como está;
//   · el rol de pagos y las que no tienen documento quedan fuera.
//
// DOS MANERAS DE REPARTIR, y la pantalla dice en cuál está cada factura:
//   · «renglones»: lo asignado sale de los destinos de los renglones, con su
//     IVA en la misma proporción. Se guardan los destinos y la huella (239).
//   · «montos»: lo asignado se escribe por destino, en plata o en %. Los
//     renglones no dicen a dónde fue cada uno.
// Una factura repartida entre varios destinos por montos no pasa sola a
// renglones: armar el reparto con los renglones reemplaza el que tenía, y eso
// se elige con un toque.
//
// Acá no se consulta nada: lo trae revisarTREnLaBase.js.

import { repartoDeLaTR, destinosGuardados, huellaDelReparto, nombreDelDestino, asignacionDeClave, revisionVigente } from "../../lib/repartoDeLaTR.js";
import { repartoDeRenglones, sinTitulos, sobraDelReparto, filasDeAsignacion } from "./repartoDeFactura.js";
import { sinOrdenesEnteras } from "./gastosPorAprobar.js";
import { asignacionEnTexto } from "../../lib/queCambio.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const limpio = v => String(v ?? "").trim();

/** Las filas de una tabla agrupadas por su factura. */
export function porFactura(filas = []) {
  const m = new Map();
  (filas || []).forEach(x => {
    const k = Number(x?.factura_id);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  });
  return m;
}

const enOrden = renglones => [...(renglones || [])].sort((a, b) => (n(a.orden) - n(b.orden)) || (n(a.id) - n(b.id)));

/**
 * Lo que se revisa, en el orden de las TR: una entrada por documento del
 * control. Fuera quedan los anulados y los del rol de pagos, que se asignan
 * donde nacen; las TR sin documento no tienen qué revisar.
 *
 * @param trs   las TR de la lista que se está viendo (resumenDeTR)
 * @returns [{ facturaId, tr, clave, traza, que, avisos, paraMirar }]
 */
export function colaDeRevision({ trs = [], facturas = [], asignaciones = [], renglones = [], ordenes = [], adjuntos = [], comprasItems = [],
  rubros = [], actividades = [], lineasOC = [], ordenesOC = [] } = {}) {
  const fs = new Map((facturas || []).map(f => [Number(f.id), f]));
  const asig = porFactura(asignaciones), its = porFactura(renglones);
  const vistas = new Set();
  const salida = [];
  [...(trs || [])].sort((a, b) => (a.tr ?? 1e12) - (b.tr ?? 1e12)).forEach(t => {
    const ids = (t.facturaIds && t.facturaIds.length ? t.facturaIds : [t.facturaId]).filter(x => x != null).map(Number);
    ids.forEach(id => {
      const f = fs.get(id);
      if (!f || vistas.has(id) || f.anulada_at || f.origen === "rol") return;
      vistas.add(id);
      const r = repartoDeLaTR({ facturas: [f], facturaItems: its.get(id) || [], asignaciones: asig.get(id) || [],
        ordenes, adjuntos, comprasItems, rubros, actividades, lineasOC, ordenesOC });
      const avisos = r?.avisos || [];
      // Con el ✓ de «Revisada» vigente no se vuelve a mirar, aunque no cuadre:
      // él dijo que está bien así (26/12/2026).
      const revisada = revisionVigente({ factura: f, asignaciones: asig.get(id) || [], renglones: its.get(id) || [] });
      salida.push({ facturaId: id, tr: t.tr ?? f.tr ?? null, clave: t.clave, traza: t.traza, que: t.que, avisos, revisada,
        paraMirar: avisos.length > 0 && !revisada });
    });
  });
  return salida;
}

/** La siguiente (paso 1) o la anterior (paso −1) para mirar, desde una posición. Sin ninguna, -1. */
export function siguienteParaMirar(cola = [], desde = -1, paso = 1) {
  for (let i = desde + paso; i >= 0 && i < cola.length; i += paso) if (cola[i].paraMirar) return i;
  return -1;
}

/**
 * La clave con que se EDITA una asignación, la misma que en la ventana de la
 * factura: una adición de una orden ya aprobada es su rubro.
 */
export function claveParaEditar(a) {
  if (!a) return null;
  if (a.obra_actividad_id != null) return `act:${Number(a.obra_actividad_id)}`;
  if (a.obra_rubro_id == null && limpio(a.capitulo)) return `cap:${limpio(a.capitulo)}`;
  if (a.obra_rubro_id == null && a.orden_cambio_linea_id != null) return `ocl:${Number(a.orden_cambio_linea_id)}`;
  if (a.obra_rubro_id != null) return `rubro:${Number(a.obra_rubro_id)}`;
  return null;
}

/**
 * EL DESTINO DE UN RENGLÓN, LISTO PARA GUARDAR. Una adición cuya orden ya no
 * espera —se aprobó— va al rubro que salió de ella; la orden entera que ya no
 * espera no tiene a dónde ir, y el renglón queda sin destino.
 */
export function destinoVigente(clave, { porAprobar = [], rubros = [] } = {}) {
  const k = limpio(clave);
  if (!k) return null;
  const espera = (porAprobar || []);
  if (k.startsWith("ocl:")) {
    const id = Number(k.slice(4));
    if (espera.some(o => (o.adiciones || []).some(a => Number(a.id) === id))) return k;
    const r = (rubros || []).find(x => Number(x.orden_cambio_linea_id) === id);
    return r ? `rubro:${Number(r.id)}` : null;
  }
  if (k.startsWith("oc:")) return espera.some(o => Number(o.id) === Number(k.slice(3))) ? k : null;
  return k;
}

/**
 * CÓMO ESTÁ REPARTIDA UNA FACTURA HOY, para la pantalla.
 *
 * @returns { modo: "renglones" | "montos", renglones: [...con destino], derivados }
 *   derivados: el destino de cada renglón no está guardado; es el único
 *   destino de la factura, que vale para todos.
 */
export function comoEstaRepartida({ factura, renglones = [], asignaciones = [] } = {}) {
  const its = enOrden(renglones);
  if (!its.length) return { modo: "montos", renglones: [], derivados: false };
  const guardados = destinosGuardados(factura, its, asignaciones);
  if (guardados) return { modo: "renglones", renglones: its.map((r, i) => ({ ...r, destino: guardados[i] })), derivados: false };
  const vivas = (asignaciones || []).filter(a => c2(a.monto) !== 0);
  const claves = [...new Set(vivas.map(claveParaEditar))];
  if (claves.length === 0) return { modo: "renglones", renglones: its.map(r => ({ ...r, destino: null })), derivados: false };
  if (claves.length === 1 && claves[0]) return { modo: "renglones", renglones: its.map(r => ({ ...r, destino: claves[0] })), derivados: true };
  return { modo: "montos", renglones: its.map(r => ({ ...r, destino: null })), derivados: false };
}

/** Lo asignado hoy, como la lista que se edita por montos (la misma de la ventana de la factura). */
export function repartosDeAsignaciones(asignaciones = [], rubros = []) {
  return sinTitulos((asignaciones || []).map(a => a.obra_actividad_id != null
    ? { tipo: "actividad", id: Number(a.obra_actividad_id), monto: c2(a.monto) }
    : a.obra_rubro_id == null && limpio(a.capitulo)
      ? { tipo: "capitulo", id: limpio(a.capitulo), monto: c2(a.monto) }
      : a.obra_rubro_id == null && a.orden_cambio_linea_id != null
        ? { tipo: "linea", id: Number(a.orden_cambio_linea_id), monto: c2(a.monto) }
        : { tipo: "rubro", id: Number(a.obra_rubro_id), monto: c2(a.monto) }), rubros);
}

/**
 * LO QUE SE ASIGNA CON LOS RENGLONES: cada uno a su destino, y el IVA en la
 * misma proporción. Un capítulo o una agrupación entera va a sus rubros por lo
 * que presupuesta cada uno; una orden entera, a sus adiciones. Lo de los
 * renglones sin destino queda por asignar.
 */
export function repartoPorRenglones({ renglones = [], total, rubros = [], porAprobar = [] } = {}) {
  const items = (renglones || []).map(r => ({ destino: r.destino || null, monto: n(r.total) }));
  return sinOrdenesEnteras(sinTitulos(repartoDeRenglones(items, total), rubros), porAprobar);
}

/**
 * Lo que se guarda: las filas de obra_asignaciones y, si se repartió por
 * renglones, el destino de cada uno y la huella. Si se pasa del total, no se
 * guarda: `sobra` dice por cuánto.
 *
 * @returns { sobra, filas, renglones: [{ id, destino }] | null, huella }
 */
export function loQueSeGuarda({ factura, finales = [], modo, renglones = [] } = {}) {
  const sobra = sobraDelReparto(finales, factura?.total);
  const filas = filasDeAsignacion(finales, factura?.id);
  if (modo === "renglones") {
    return { sobra, filas, renglones: (renglones || []).map(r => ({ id: r.id, destino: r.destino || null })), huella: huellaDelReparto(filas) || null };
  }
  // Por montos, los renglones dejan de decir a dónde fue cada uno.
  const tenian = (renglones || []).some(r => limpio(r.destino));
  return { sobra, filas, renglones: tenian ? renglones.map(r => ({ id: r.id, destino: null })) : null, huella: null };
}

/** La asignación en una línea, para la huella del cambio (tr_cambios). */
export function asignacionEnPalabras(filas = [], nombres = {}) {
  return asignacionEnTexto(filas, f => nombreDelDestino(f, nombres));
}

/** El nombre de la clave de un renglón, para un destino que el buscador ya no ofrece. */
export function nombreDeLaClave(clave, asignaciones = [], nombres = {}) {
  const a = asignacionDeClave(clave, asignaciones);
  return a ? nombreDelDestino(a, nombres) : "";
}
