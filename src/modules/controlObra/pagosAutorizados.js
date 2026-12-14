// LO QUE SE AUTORIZA PAGAR DE UNA FACTURA QUE TIENE SALDO (migración 216).
//
// Hernán, 10/12/2026: «también quiero poder autorizar un anticipo a una cuenta
// por pagar facturada, de lo que se les debe a proveedores». En Proveedores, al
// lado de cada factura con saldo: cuánto y para qué. Si lo hace quien da el
// visto, queda aprobado; si lo pide otra persona, espera el visto. A compras le
// llega la tarea de pagarlo.
//
// No es una orden de compra ni una TR nueva: la factura ya tiene la suya, y una
// orden nueva contaría la misma deuda dos veces (una factura de $1.000 y un
// anticipo de $400 como orden aparte dirían que se deben $1.400).
//
// LO PAGADO NO SE GUARDA EN NINGÚN LADO. Sale de los pagos de la factura: cada
// pago registrado DESPUÉS del visto se descuenta del primer autorizado que
// tenga algo por pagar. Lo pagado antes del visto no cuenta: el visto es para
// plata que todavía no salió, y si no, un pago viejo dejaría «pagado» lo que
// recién se autorizó.
//
// SI LO QUE FALTABA PASÓ A OFICINA (migración 224), lo autorizado que no se pagó
// queda sin efecto: el proyecto ya no lo debe, y allá se aprueba cada abono. No se
// borra ni se cambia: si la deuda vuelve al proyecto, sigue como estaba.
//
// Sin base ni pantalla, para poder probarlo.

import { estadoDe, pasoEnteroAOficina } from "./cuentasProveedor.js";

export const POR_APROBAR = "por_aprobar";
export const APROBADO = "aprobado";
export const NO_APROBADO = "no_aprobado";

const n = v => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(n(v) * 100) / 100;
export const plata = v => `$${c2(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cuando = v => { const t = Date.parse(v || ""); return Number.isFinite(t) ? t : null; };

/**
 * Los pagos autorizados de una factura, cada uno con lo pagado y lo que falta.
 *
 * @param filas  las de `obra_pagos_autorizados` de esa factura
 * @param pagos  los de `obra_pagos` de esa factura: { monto, created_at }
 * @param enOficina  lo que faltaba de esa factura pasó a Oficina
 * @returns {
 *   lista        [{ id, monto, nota, estado, pidio, quien, cuando, motivo, tarea_id, pagado, falta, enOficina }]
 *   esperan      los que esperan el visto
 *   porPagar     lo que falta pagar de los autorizados
 *   comprometido lo autorizado sin pagar más lo que espera el visto: lo que ya no se puede volver a pedir
 * }
 */
export function autorizadosDeLaFactura({ filas = [], pagos = [], enOficina = false } = {}) {
  const lista = (filas || []).filter(Boolean)
    .map(f => ({
      id: f.id, monto: c2(f.monto), nota: f.nota || "", estado: f.estado || POR_APROBAR,
      pidio: f.pedido_nombre || null, quien: f.resuelto_nombre || null,
      cuando: f.resuelto_at || f.created_at || null, motivo: f.resuelto_nota || "",
      tarea_id: f.tarea_id ?? null, creado: f.created_at || null, desde: f.estado === APROBADO ? cuando(f.resuelto_at || f.created_at) : null,
      pagado: 0, falta: 0, pagadoEl: null,
    }))
    .sort((a, b) => String(a.creado || "").localeCompare(String(b.creado || "")) || n(a.id) - n(b.id));

  // Lo pagado, de a un pago y en orden: va al primer autorizado que ya tenía
  // el visto cuando se pagó y todavía tiene algo por pagar.
  const conVisto = lista.filter(a => a.estado === APROBADO)
    .sort((a, b) => (a.desde ?? 0) - (b.desde ?? 0) || n(a.id) - n(b.id));
  conVisto.forEach(a => { a.falta = a.monto; });
  const enOrden = (pagos || []).filter(p => p && n(p.monto) > 0)
    .map(p => ({ monto: c2(p.monto), t: cuando(p.created_at), fecha: p.fecha || p.created_at || null }))
    .filter(p => p.t != null)
    .sort((a, b) => a.t - b.t);
  for (const p of enOrden) {
    let queda = p.monto;
    for (const a of conVisto) {
      if (queda <= 0.005) break;
      if (a.desde == null || a.desde > p.t || a.falta <= 0.005) continue;
      const va = c2(Math.min(a.falta, queda));
      a.pagado = c2(a.pagado + va);
      a.falta = c2(a.falta - va);
      // El día del pago que le tocó: el que dice el comprobante, si se escribió.
      if (va > 0.005) a.pagadoEl = p.fecha;
      queda = c2(queda - va);
    }
  }

  if (enOficina) {
    lista.filter(a => a.estado === POR_APROBAR || (a.estado === APROBADO && a.falta > 0.005)).forEach(a => { a.enOficina = true; a.falta = 0; });
  }
  const esperan = lista.filter(a => a.estado === POR_APROBAR && !a.enOficina);
  const porPagar = c2(conVisto.reduce((t, a) => t + a.falta, 0));
  return {
    lista: lista.map(({ creado, desde, ...a }) => a),
    esperan,
    porPagar,
    comprometido: c2(porPagar + esperan.reduce((t, a) => t + a.monto, 0)),
  };
}

/**
 * El pago que alguien escribió: ¿se puede autorizar?
 *
 * No puede pasarse de lo que la factura todavía debe, descontando lo que ya
 * está autorizado sin pagar y lo que espera el visto: si no, se autoriza dos
 * veces la misma plata.
 *
 * @param escrito       lo que se escribió
 * @param saldo         lo que falta pagar de la factura
 * @param comprometido  lo de autorizadosDeLaFactura
 * @returns { monto } o { error }
 */
export function autorizacionNueva({ escrito, saldo = 0, comprometido = 0 } = {}) {
  const monto = c2(escrito);
  if (!(monto > 0)) return { error: "Escribí cuánto se autoriza pagar." };
  const libre = c2(c2(saldo) - c2(comprometido));
  if (libre <= 0.005) {
    return { error: c2(comprometido) > 0.005
      ? `Lo que falta de esta factura (${plata(saldo)}) ya está todo autorizado o esperando el visto.`
      : "Esta factura ya está pagada: no hay nada por autorizar." };
  }
  if (monto > libre + 0.005) {
    return { error: c2(comprometido) > 0.005
      ? `De esta factura quedan ${plata(libre)} sin autorizar: falta ${plata(saldo)} y ya hay ${plata(comprometido)} autorizados o esperando el visto.`
      : `A esta factura le faltan ${plata(saldo)}: no se puede autorizar más que eso.` };
  }
  return { monto };
}

/** En qué anda, para el renglón. */
export function enQueAnda(a) {
  if (a.enOficina) return { texto: a.pagado > 0.005 ? `se pagaron ${plata(a.pagado)}; el resto pasó a Oficina` : "sin efecto: la deuda pasó a Oficina", tono: "muted" };
  if (a.estado === POR_APROBAR) return { texto: "espera el visto", tono: "warning" };
  if (a.estado === NO_APROBADO) return { texto: "no se aprobó", tono: "muted" };
  if (a.falta <= 0.005) return { texto: "pagado", tono: "success" };
  return { texto: a.pagado > 0.005 ? `faltan pagar ${plata(a.falta)}` : "autorizado · falta pagarlo", tono: "warning" };
}

/** Cómo se nombra la factura en una tarea: «factura 001-002-345», o lo que tenga. */
export function nombreDeLaFactura(f = {}) {
  const numero = String(f.numero_factura || "").trim();
  if (numero) return `factura ${numero}`;
  const detalle = String(f.detalle || "").trim();
  return detalle ? `«${detalle.slice(0, 50)}»` : "documento sin número";
}

/**
 * El título de la tarea: «Pagar $400,00 a Ferretería X · factura 001-002-345 · TR52 · ODC62».
 *
 * @param paso  "Pagar" | "Aprobar el pago de" | "No se aprobó el pago de"
 * @param odc   la orden de compra de esa factura, si la tiene: { id }
 */
export function tituloDeLaTarea(paso, a, factura = {}, odc = null) {
  const quien = String(factura.razon_social || "").trim();
  const tr = Number(factura.tr) > 0 ? ` · TR${Number(factura.tr)}` : "";
  const orden = Number(odc?.id) > 0 ? ` · ODC${Number(odc.id)}` : "";
  return `${paso} ${plata(a.monto)}${quien ? ` a ${quien}` : ""} · ${nombreDeLaFactura(factura)}${tr}${orden}`;
}

/**
 * Lo que la lista de órdenes de compra dice del pago autorizado de la factura
 * de una orden (Hernán, 10/12/2026: «el anticipo pasado a compras, ¿dónde se
 * lo ve?… ¿no va a ODC?»). Lo mismo que un anticipo de la orden: lo que espera
 * el visto la pone en «Por aprobar», y lo autorizado sin pagar le toca a compras.
 *
 * @param res  lo de autorizadosDeLaFactura, o null
 * @returns { esperaVisto, porPagar }
 */
export function paraLaListaDeOrdenes(res = null) {
  if (!res) return { esperaVisto: "", porPagar: 0 };
  return {
    esperaVisto: (res.esperan || []).map(a => `pago de la factura · ${plata(a.monto)}`).join(" y "),
    porPagar: res.porPagar > 0.005 ? res.porPagar : 0,
  };
}

/** Lo que queda en la historia de la TR. */
export function notaAlPedir(a, { aprobado = false } = {}) {
  const que = `${plata(a.monto)} de esta factura`;
  const nota = a.nota ? ` ${String(a.nota).trim()}` : "";
  return aprobado ? `Se autoriza pagar ${que}.${nota}` : `Se pide el visto para pagar ${que}.${nota}`;
}

export function notaAlResolver(a, { aprobado, motivo = "" } = {}) {
  const que = `${plata(a.monto)} de esta factura`;
  return aprobado ? `Se aprueba pagar ${que}.` : `No se aprueba pagar ${que}.${motivo ? ` ${motivo}` : ""}`;
}

/** Las tareas que ya no esperan a nadie: las de autorizados pagados enteros, y las de una deuda que pasó a Oficina. */
export const tareasCumplidas = (res = {}) => (res.lista || [])
  .filter(a => a.id != null && a.tarea_id != null && (a.enOficina || (a.estado === APROBADO && a.falta <= 0.005)))
  .map(a => ({ id: a.id, tarea_id: a.tarea_id }));

/** Las filas de una obra, por factura: { [facturaId]: [filas] }. */
export function porFactura(filas = []) {
  const res = {};
  (filas || []).filter(Boolean).forEach(f => { (res[f.factura_id] = res[f.factura_id] || []).push(f); });
  return res;
}

// LOS DE FACTURAS SIN ORDEN DE COMPRA (Hernán, 10/12/2026: eligió «fila en
// Órdenes de compra»). Una factura cargada directo al control no tiene orden
// donde mostrar su pago; va en la lista de órdenes como una fila propia, en
// «Por aprobar» mientras espera el visto y en «Aprobadas» después. No se crea
// ninguna orden.
//
// YA PAGADO, SE QUEDA (Hernán, 11/12/2026: «el rato de ejecutarla ya
// desapareció… si queremos volver a hacer otro anticipo, ¿por dónde se va?»).
// Como una orden pagada, sigue en «Aprobadas» con lo pagado y lo que le queda
// a la factura, y al abrirla está «Autorizar otro pago».

const sinTildes = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * @param factura  { id, obra_id, tr, razon_social, numero_factura, detalle, total, anulada_at }
 * @param obra     { id, nombre, lead_id } o null
 * @returns null si no hay nada autorizado ni pedido; si no
 *   { clave, facturaId, leadId, proveedor, factura, obra, res, esperaVisto, porPagar, pagado, pagadoEl, saldo, monto, tareas }
 */
export function pagoSinOrden({ factura, obra = null, filas = [], pagos = [] } = {}) {
  if (!factura || factura.anulada_at) return null;
  const yaPagado = (pagos || []).reduce((t, p) => t + n(p?.monto), 0);
  const enOficina = pasoEnteroAOficina(factura, yaPagado);
  const res = autorizadosDeLaFactura({ filas, pagos, enOficina });
  const espera = c2(res.esperan.reduce((t, a) => t + a.monto, 0));
  const conVisto = res.lista.filter(a => a.estado === APROBADO);
  // Lo pagado de lo autorizado, y el día del último de esos pagos.
  const pagado = c2(conVisto.reduce((t, a) => t + a.pagado, 0));
  const pagadoEl = conVisto.map(a => a.pagadoEl).filter(Boolean).sort().at(-1) || null;
  if (!res.esperan.length && !(res.porPagar > 0.005) && !(pagado > 0.005)) return null;
  const saldo = c2(Math.max(0, estadoDe(factura, yaPagado).saldo));
  return {
    clave: `pago-${factura.id}`, facturaId: Number(factura.id),
    leadId: Number(obra?.lead_id) > 0 ? Number(obra.lead_id) : null,
    proveedor: String(factura.razon_social || "").trim() || "Proveedor sin nombre",
    factura, obra, res,
    esperaVisto: paraLaListaDeOrdenes(res).esperaVisto,
    porPagar: res.porPagar > 0.005 ? res.porPagar : 0,
    pagado, pagadoEl, saldo, enOficina,
    // Lo que se muestra: lo que falta pagar, lo que espera el visto o lo que ya se pagó.
    monto: res.porPagar > 0.005 ? res.porPagar : espera > 0.005 ? espera : pagado,
    tareas: filas.map(f => f.tarea_id).filter(x => x != null).map(Number),
  };
}

/** En qué ficha de la lista va: lo que espera el visto en «Por aprobar»; lo autorizado, pagado o no, en «Aprobadas». */
export function enLaFicha(p, ficha) {
  if (!p) return false;
  if (ficha === "todas") return true;
  if (ficha === "por_aprobar") return !!p.esperaVisto;
  if (ficha === "aprobadas") return !p.esperaVisto && (p.porPagar > 0.005 || p.pagado > 0.005);
  return false;
}

/** ¿Le falta algo a alguien? Pagado entero, ya no: queda a la vista, sin pedir nada. */
export const faltaHacerAlgo = p => !!p && (!!p.esperaVisto || p.porPagar > 0.005);

const elDia = v => {
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : "";
};

/**
 * Lo que la fila dice de un pago autorizado (sin el visto, que la pantalla dice aparte).
 *   «Por pagar los $400,00 autorizados» · «sin orden de compra · le toca a compras»
 *   «Pagado $3.000,00 el 11/12» · «a la factura le quedan $1.500,00»
 */
export function comoVaElPago(p) {
  if (!p) return { titulo: "", detalle: "" };
  if (p.porPagar > 0.005) {
    return { titulo: `Por pagar los ${plata(p.porPagar)} autorizados`, detalle: "sin orden de compra · le toca a compras" };
  }
  const dia = elDia(p.pagadoEl);
  return {
    titulo: `Pagado ${plata(p.pagado)}${dia ? ` el ${dia}` : ""}`,
    detalle: p.saldo > 0.005 ? `a la factura le quedan ${plata(p.saldo)}` : p.enOficina ? "el resto de la factura pasó a Oficina" : "la factura está pagada entera",
  };
}

/**
 * ¿Lo que se busca es este pago? Con códigos, solo la TR de su factura; el
 * resto del texto, contra el proveedor, el número de la factura y la obra.
 *
 * @param codigos  lo de codigosEnLaBusqueda, o null
 */
export function esElPagoBuscado(p, texto = "", codigos = null) {
  if (!p) return false;
  let resto = texto;
  if (codigos) {
    const { resto: r, ...cods } = codigos;
    if (Object.keys(cods).some(k => k !== "tr") || Number(cods.tr) !== Number(p.factura?.tr)) return false;
    resto = r;
  }
  const q = sinTildes(resto).trim();
  if (!q) return true;
  const donde = sinTildes([p.proveedor, p.factura?.numero_factura, p.factura?.detalle, p.obra?.nombre].filter(Boolean).join(" "));
  return q.split(/\s+/).every(w => donde.includes(w));
}

/**
 * ¿Esta tarea es el aviso de un pago autorizado que todavía espera a alguien
 * —darle el visto o pagarlo—? Es un aviso de compras: no sale en Tareas, y el
 * número del menú de Compras lo cuenta.
 */
export const esAvisoDePago = t => !!t && t.status !== "listo"
  && (t.type === "Compra" || /^Gestión de compras/.test(t.notes || ""))
  && /pago de una factura/.test(t.notes || "")
  && /^(Pagar|Aprobar el pago de) /.test(t.title || "");
