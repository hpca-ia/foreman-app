// EL PRESUPUESTO DE AQUELLO CONTRA LO QUE SE PIDE, PARA APROBAR MIRÁNDOLO.
//
// Quien aprueba una compra decide con la plata de un rubro o de una
// agrupación: cuánto tenía, cuánto se lleva gastado, cuánto ya está hablado en
// otros pedidos y cuánto queda si aprueba este. Hasta acá el pedido mostraba
// la cotización y el nombre del rubro, y el presupuesto había que ir a mirarlo
// a Control de Obra con el pedido de memoria.
//
// ES LA CUENTA DEL CONTROL, NO OTRA. Se arma con las mismas funciones que la
// tabla de Control de Obra —`calcularControl`, `agrupar`,
// `comprometidoPorGrupo`—, así que un rubro no puede decir un número acá y
// otro allá. Sin base ni pantalla: recibe las filas y devuelve la cuenta.
//
// LOS OTROS PEDIDOS, POR LOS RUBROS DE SUS RENGLONES (Hernán, 12/12/2026). Una
// orden cuyos renglones van a varios rubros le resta a cada uno su parte
// (`ordenesPorRenglones`), igual que en el control. Sin `renglones`, como antes:
// cada orden entera en su destino.

import { calcularControl, comprometidoPorGrupo, agrupar, montoDeSolicitud, loQueFaltaDeLaComprada } from "../controlObra/calculos.js";
import { ordenesPorRenglones } from "./repartoDeLaCompra.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const mismo = (a, b) => a != null && b != null && Number(a) === Number(b);
// Ya se compró y su documento todavía no entró al control: plata que salió y
// no está en el invertido. Para quien aprueba pesa igual que lo comprometido.
const COMPRADAS = ["comprada", "recibida"];
export const plata = v => `${r2(v) < 0 ? "−" : ""}$${Math.abs(r2(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Las cuentas del control para un pedido: lo de los demás ya restado, este no.
 * Devuelve dos funciones, una por rubro y otra por agrupación, que reciben
 * cuánto de este pedido cae ahí.
 */
function cuentasDelControl({ solicitud = {}, rubros = [], actividades = [], facturas = [], asignaciones = [], pagos = [],
  solicitudes = [], adjuntos = [], renglones = [] }) {
  const porRubro = calcularControl({ rubros, facturas, asignaciones, pagos, planillaNumero: null });
  const enteros = (solicitudes || []).filter(s => !mismo(s.id, solicitud.id));
  const otros = ordenesPorRenglones(enteros, adjuntos, renglones, rubros);
  const comprometido = comprometidoPorGrupo(otros, rubros, adjuntos, facturas);
  // Lo comprado que todavía no está entero en el control: la orden sin
  // documento, o lo que le falta a la que se pagó con el anticipo (26/12/2026).
  const docDe = new Map((facturas || []).map(f => [Number(f.id), f]));
  const falta = s => loQueFaltaDeLaComprada(s, adjuntos, docDe);
  const grupos = agrupar(rubros, porRubro, "actividad", actividades, comprometido);
  const actividadDe = s => {
    if (s.obra_rubro_id) return rubros.find(r => mismo(r.id, s.obra_rubro_id))?.actividad_id ?? null;
    return s.obra_actividad_id ?? null;
  };
  const cuenta = ({ tipo, id, nombre, base, invertido, deOtros, comprados, estePedido }) => {
    const firmes = deOtros.filter(d => d.firme);
    const blandos = deOtros.filter(d => !d.firme);
    const yaComprado = comprados.reduce((t, s) => t + falta(s), 0);
    const hablado = r2(firmes.reduce((t, d) => t + d.monto, 0) + yaComprado);
    const saldo = r2(base - invertido);
    const disponible = r2(saldo - hablado);
    const ordenes = new Set([...firmes.map(d => d.id), ...comprados.map(s => s.id)]);
    const esperan = new Set(blandos.map(d => d.id));
    return {
      tipo, id, nombre,
      presupuesto: r2(base), invertido: r2(invertido), saldo,
      comprometido: hablado, cuantos: ordenes.size,
      porAprobar: r2(blandos.reduce((t, d) => t + d.monto, 0)), cuantosPorAprobar: esperan.size,
      disponible, estePedido: r2(estePedido), quedaria: r2(disponible - n(estePedido)),
      // Sin presupuesto no hay «queda»: todo lo que se gaste ahí es por fuera.
      sinPresupuesto: !(base > 0),
    };
  };
  const delRubro = (rubro, estePedido = 0) => cuenta({
    tipo: "rubro", id: rubro.id,
    nombre: `${rubro.numero != null ? `${rubro.numero}. ` : ""}${rubro.descripcion || "Rubro"}`,
    base: rubro.anulado_por_oc ? 0 : n(rubro.total_base),
    invertido: n(porRubro[rubro.id]?.acumulado),
    deOtros: comprometido.detalle.filter(d => mismo(d.rubroId, rubro.id)),
    comprados: enteros.filter(s => COMPRADAS.includes(s.estado) && (!s.factura_id || falta(s) > 0) && mismo(s.obra_rubro_id, rubro.id)),
    estePedido,
  });
  const deLaAgrupacion = (actividad, estePedido = 0) => {
    const grupo = grupos.find(g => g.clave === `a${actividad.id}`) || null;
    return cuenta({
      tipo: "agrupacion", id: actividad.id,
      nombre: actividad.nombre || "Agrupación",
      base: n(grupo?.base), invertido: n(grupo?.acumulado),
      deOtros: comprometido.detalle.filter(d => d.claveAct === `a${actividad.id}`),
      comprados: enteros.filter(s => COMPRADAS.includes(s.estado) && (!s.factura_id || falta(s) > 0) && mismo(actividadDe(s), actividad.id)),
      estePedido,
    });
  };
  return { delRubro, deLaAgrupacion };
}

/**
 * @param destino      { obra_rubro_id, obra_actividad_id }: lo que dice el
 *                     pedido AHORA, también si quien aprueba lo está corrigiendo
 * @param solicitud    el pedido que se está mirando
 * @param solicitudes  los pedidos de esa obra
 * @param adjuntos     los papeles de esos pedidos (de ahí sale su monto). Los
 *                     de este pedido tienen que ser los de la pantalla: una
 *                     cotización recién subida ya cuenta (Hernán, 12/12/2026).
 * @param renglones    los renglones de las cotizaciones, con su destino (217)
 * @returns null si el pedido no apunta a nada del presupuesto; si no,
 *   { principal, agrupacion, estePedido, deDonde }
 *   `principal` es el rubro si apunta a uno, o la agrupación; `agrupacion` es
 *   la del rubro, cuando el principal es un rubro. Cada una:
 *   { tipo, nombre, presupuesto, invertido, saldo, comprometido, porAprobar,
 *     disponible, estePedido, quedaria, cuantos, sinPresupuesto }
 */
export function presupuestoDelDestino({ destino = {}, solicitud = {}, rubros = [], actividades = [], ...resto }) {
  const rubro = destino.obra_rubro_id ? rubros.find(r => mismo(r.id, destino.obra_rubro_id)) || null : null;
  const actividadId = rubro ? rubro.actividad_id ?? null : destino.obra_actividad_id || null;
  const actividad = actividadId != null ? actividades.find(a => mismo(a.id, actividadId)) || null : null;
  if (!rubro && !actividad) return null;

  // Este pedido, con lo que dice ahora: el estimado que se está escribiendo le
  // gana al guardado.
  const este = montoDeSolicitud(solicitud, resto.adjuntos || []);
  const estePedido = r2(este.monto);
  const { delRubro, deLaAgrupacion } = cuentasDelControl({ solicitud, rubros, actividades, ...resto });
  const elRubro = rubro && delRubro(rubro, estePedido);
  // La agrupación entera también dice cuánto le quedaría (Hernán, 12/12/2026:
  // «solo sale el disponible, mas no lo que se restaría»).
  const laAgrupacion = actividad && deLaAgrupacion(actividad, estePedido);
  return {
    principal: elRubro || laAgrupacion,
    agrupacion: elRubro ? laAgrupacion || null : null,
    estePedido, deDonde: este.de,
  };
}

/**
 * LO QUE ESTE PEDIDO LE SACA A CADA RUBRO, cuando sus renglones van a varios.
 *
 * @param partes   las de `partesDeLaOrden`: { obra_rubro_id, monto } por rubro y
 *                 { resto: true, monto }, que va al destino del pedido
 * @param destino  { obra_rubro_id, obra_actividad_id } del pedido, para el resto
 * @returns [{ tipo, id, nombre, presupuesto, disponible, estePedido, quedaria,
 *   sinPresupuesto, delResto }] en el orden del presupuesto; el resto sin
 *   destino sale como { tipo: "sin-destino", estePedido }
 */
export function presupuestoPorPartes({ partes = [], destino = {}, solicitud = {}, rubros = [], actividades = [], ...resto }) {
  const porRubro = new Map(), porAgrupacion = new Map();
  let sinDestino = 0, enPartida = 0, delResto = null;
  for (const p of partes || []) {
    const rubroId = p.resto ? destino.obra_rubro_id : p.obra_rubro_id;
    if (rubroId) {
      porRubro.set(Number(rubroId), n(porRubro.get(Number(rubroId))) + n(p.monto));
      if (p.resto) delResto = `rubro:${Number(rubroId)}`;
    } else if (p.resto && destino.obra_actividad_id) {
      porAgrupacion.set(Number(destino.obra_actividad_id), n(porAgrupacion.get(Number(destino.obra_actividad_id))) + n(p.monto));
      delResto = `act:${Number(destino.obra_actividad_id)}`;
    } else if (p.resto && destino.orden_cambio_linea_id) {
      // La orden va a una adición de una orden de cambio por aprobar (238):
      // lo que no tiene rubro va ahí, y no descuenta hasta que se apruebe.
      enPartida += n(p.monto);
    } else sinDestino += n(p.monto);
  }
  const { delRubro, deLaAgrupacion } = cuentasDelControl({ solicitud, rubros, actividades, ...resto });
  const filas = [];
  (rubros || []).forEach(r => {
    if (!porRubro.has(Number(r.id))) return;
    filas.push({ ...delRubro(r, porRubro.get(Number(r.id))), delResto: delResto === `rubro:${Number(r.id)}` });
  });
  (actividades || []).forEach(a => {
    if (!porAgrupacion.has(Number(a.id))) return;
    filas.push({ ...deLaAgrupacion(a, porAgrupacion.get(Number(a.id))), delResto: true });
  });
  if (enPartida >= 0.005) filas.push({ tipo: "partida", estePedido: r2(enPartida) });
  if (sinDestino >= 0.005) filas.push({ tipo: "sin-destino", estePedido: r2(sinDestino) });
  return filas;
}

/**
 * EL PRESUPUESTO ENTERO AL COSTADO DEL PEDIDO: cuánto le queda a cada rubro,
 * EN PLATA (Hernán, 12/12/2026: «hablemos en dinero»).
 *
 * Antes decía porcentajes («gastado 40 %»), porque el panel muestra el
 * contrato sin IVA y el control mide con IVA. Ahora dice la plata del control,
 * con IVA, y lo dice: «Con IVA: quedan $…». Es la misma cuenta que la caja del
 * destino, rubro por rubro.
 *
 * @param partes  { [rubroId]: monto } lo que este pedido le saca a cada rubro
 * @returns { [rubroId]: { texto, alerta } }
 */
export function loDeCadaRubro({ partes = {}, solicitud = {}, rubros = [], ...resto }) {
  const { delRubro } = cuentasDelControl({ solicitud, rubros, ...resto });
  const out = {};
  (rubros || []).forEach(r => {
    const este = n(partes[r.id] ?? partes[String(r.id)]);
    const c = delRubro(r, este);
    if (c.sinPresupuesto) {
      const hay = [c.invertido > 0 ? `gastado ${plata(c.invertido)}` : "", c.comprometido > 0 ? `en otras órdenes ${plata(c.comprometido)}` : "",
        este > 0 ? `esta orden ${plata(este)}` : ""].filter(Boolean);
      if (hay.length) out[r.id] = { texto: `Sin presupuesto: ${hay.join(" · ")}`, alerta: true };
      return;
    }
    const partesDelTexto = [`Con IVA: quedan ${plata(c.disponible)}`];
    if (c.invertido > 0) partesDelTexto.push(`gastado ${plata(c.invertido)}`);
    if (c.comprometido > 0) partesDelTexto.push(`en otras órdenes ${plata(c.comprometido)}`);
    if (este > 0) partesDelTexto.push(`esta orden −${plata(este)} → quedarían ${plata(c.quedaria)}`);
    out[r.id] = { texto: partesDelTexto.join(" · "), alerta: c.disponible < 0 || (este > 0 && c.quedaria < 0) };
  });
  return out;
}

/** Lo mismo para las agrupaciones enteras, que también se eligen en el panel. */
export function loDeCadaAgrupacion({ partes = {}, solicitud = {}, actividades = [], ...resto }) {
  const { deLaAgrupacion } = cuentasDelControl({ solicitud, actividades, ...resto });
  const out = {};
  (actividades || []).forEach(a => {
    const este = n(partes[a.id] ?? partes[String(a.id)]);
    const c = deLaAgrupacion(a, este);
    if (c.sinPresupuesto) {
      out[a.id] = { texto: `Sin presupuesto${c.invertido > 0 ? ` · gastado ${plata(c.invertido)}` : ""}`, alerta: false };
      return;
    }
    out[a.id] = {
      texto: `Con IVA: quedan ${plata(c.disponible)}${este > 0 ? ` · esta orden −${plata(este)} → quedarían ${plata(c.quedaria)}` : ""}`,
      alerta: c.disponible < 0 || (este > 0 && c.quedaria < 0),
    };
  });
  return out;
}
