// GASTOS EN ÓRDENES DE CAMBIO QUE TODAVÍA NO SE APROBARON.
//
// Hernán, 17/12/2026: «hay órdenes de cambio que no han sido aprobadas y hay
// gastos o ejecuciones que ya se han hecho… quiero poder asignar gastos a
// órdenes de cambio no aprobadas… El rato que se aprueben ya se hacen en verde
// y suman a la utilidad; mientras no, solamente están asignados». Y: «también
// hay rubros que se restarían… con un subtotal distinto de órdenes de cambio no
// aprobadas».
//
// Lo que aprobó (17/12):
//   · En el presupuesto al costado, en ámbar, las órdenes en borrador o
//     enviadas, con sus adiciones. Se elige una, o la orden entera a prorrata.
//     Una reducción no recibe gasto: es trabajo que no se hace.
//   · En el control, un bloque aparte, en ámbar: cada orden con sus partidas
//     (las adiciones suman, las reducciones restan), su subtotal y lo gastado.
//     No suma al total de la obra ni a la utilidad.
//   · Al aprobarse, la base pasa cada gasto al rubro que salió de su partida
//     (migración 236), y desde ahí cuenta como cualquier otro: en verde.
//   · Si la orden se rechaza, se anula o la reemplaza una revisión, el gasto
//     queda en rojo, para reasignarlo.
//
// Sin red y sin base: se prueba sola (pruebas/gastosPorAprobar.test.mjs).

import { repartirProporcional } from "./calculos.js";
import { codigoDe } from "./nombreOrden.js";

const n = v => (v == null || v === "" || isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(n(v) * 100) / 100;

/** La orden todavía se puede aprobar: está en borrador o enviada, y no se anuló ni la reemplazó una revisión. */
export const esperaAprobacion = o => !!o && (o.estado === "borrador" || o.estado === "enviada") && !o.anulada && !o.reemplazada_at;

/** El IVA del control, el de sus rubros: es el que llevan los rubros de una orden al aprobarse. */
export const ivaDelControl = (rubros = []) => n((rubros || []).find(r => r?.iva_pct != null && r.iva_pct !== "")?.iva_pct);

/**
 * Lo que la partida va a valer en el control cuando la orden se apruebe: con
 * IVA, y en negativo si es una reducción. Es la cuenta de rubrosDeLaOrden.js.
 */
export function montoDeLaPartida(l, iva = 0) {
  const signo = l?.tipo === "quita" ? -1 : 1;
  return signo * c2(n(l?.cantidad) * n(l?.precio_unitario) * (1 + n(iva) / 100));
}

/** Las partidas, como vengan: una lista, o un mapa { orden_id: [partidas] }. */
const comoLista = lineas => (Array.isArray(lineas) ? lineas : Object.values(lineas || {}).flat());

/**
 * Las órdenes que esperan aprobación y sus adiciones, en el orden de las
 * órdenes y de sus partidas: lo que se ofrece al costado para asignar.
 *
 * @returns [{ id, codigo, titulo, estado, adiciones: [{ id, texto, monto }], valor }]
 */
export function ordenesParaGastar(ordenes = [], lineas = [], iva = 0) {
  const todas = comoLista(lineas);
  return (ordenes || []).filter(esperaAprobacion)
    .slice().sort((a, b) => n(a.numero) - n(b.numero) || String(a.codigo || "").localeCompare(String(b.codigo || "")))
    .map(o => {
      const adiciones = todas.filter(l => Number(l.orden_id) === Number(o.id) && l.tipo !== "quita")
        .sort((a, b) => n(a.orden) - n(b.orden) || n(a.id) - n(b.id))
        .map(l => ({
          id: Number(l.id),
          texto: [l.item, l.descripcion].filter(Boolean).join(" "),
          monto: montoDeLaPartida(l, iva),
        }));
      return {
        id: Number(o.id), codigo: codigoDe(o), titulo: o.titulo || "", estado: o.estado,
        adiciones, valor: c2(adiciones.reduce((t, a) => t + a.monto, 0)),
      };
    })
    .filter(o => o.adiciones.length);
}

/**
 * «Toda la orden»: el monto, repartido entre sus adiciones por lo que vale
 * cada una. Exacto al centavo. Si ninguna tiene precio todavía, en partes
 * iguales.
 *
 * @returns [{ tipo: "linea", id, monto }]
 */
export function repartirEnLaOrden(monto, orden) {
  const adiciones = orden?.adiciones || [];
  if (!adiciones.length) return [];
  const partes = repartirProporcional(monto, adiciones.map(a => ({ total_base: Math.max(0, n(a.monto)) })));
  return adiciones.map((a, i) => ({ tipo: "linea", id: a.id, monto: partes[i] }));
}

/** Por qué un gasto en una partida ya no espera nada, dicho en una frase. */
function porQueReasignar(o, ordenes = []) {
  if (!o) return "La orden de cambio de este gasto ya no está.";
  const cod = codigoDe(o);
  if (o.anulada) return `La ${cod} se anuló.`;
  if (o.reemplazada_at) {
    const nueva = (ordenes || []).find(x => Number(x.revision_de) === Number(o.id));
    return nueva ? `La ${cod} la reemplazó la ${codigoDe(nueva)}.` : `La ${cod} se reemplazó por una revisión.`;
  }
  if (o.estado === "rechazada") return `La ${cod} se rechazó.`;
  if (o.estado === "aprobada") return `La ${cod} se aprobó, pero esta partida no tiene su rubro en el control.`;
  return `La ${cod} no espera aprobación.`;
}

/**
 * EL BLOQUE DEL CONTROL: las órdenes que esperan, con todas sus partidas.
 *
 * Cada partida dice lo que va a valer (+ adición, − reducción) y lo gastado en
 * ella hasta ahora, dividido como el resto del control: lo de planillas
 * anteriores y lo de este período. La orden suma sus partidas; el bloque suma
 * sus órdenes. Nada de esto entra al total de la obra.
 *
 * Y aparte, los gastos que quedaron en la partida de una orden que ya no se
 * va a aprobar: esos hay que reasignarlos.
 *
 * @param porLinea      { [linea_id]: { anterior, periodo } } (calcularControl)
 * @param asignaciones  para encontrar los gastos que hay que reasignar
 * @param facturas      para decir de qué documento es cada uno
 */
export function bloqueDeOrdenesPorAprobar({ ordenes = [], lineas = [], iva = 0, porLinea = {}, asignaciones = [], facturas = [] } = {}) {
  const todas = comoLista(lineas);
  const gasto = id => porLinea?.[id] || { anterior: 0, periodo: 0 };
  const lista = (ordenes || []).filter(esperaAprobacion)
    .slice().sort((a, b) => n(a.numero) - n(b.numero) || String(a.codigo || "").localeCompare(String(b.codigo || "")))
    .map(o => {
      const partidas = todas.filter(l => Number(l.orden_id) === Number(o.id))
        // Las adiciones primero y las reducciones al final, como en el documento.
        .sort((a, b) => (a.tipo === "quita") - (b.tipo === "quita") || n(a.orden) - n(b.orden) || n(a.id) - n(b.id))
        .map(l => {
          const g = gasto(l.id);
          return {
            id: Number(l.id), item: l.item || "", descripcion: l.descripcion || "", unidad: l.unidad || "",
            cantidad: n(l.cantidad), reduce: l.tipo === "quita", monto: montoDeLaPartida(l, iva),
            anterior: c2(g.anterior), periodo: c2(g.periodo), gastado: c2(n(g.anterior) + n(g.periodo)),
            // Lo que le queda a una adición si se aprueba. Una reducción no tiene saldo: no se gasta.
            saldo: l.tipo === "quita" ? null : c2(montoDeLaPartida(l, iva) - n(g.anterior) - n(g.periodo)),
          };
        });
      const suma = f => c2(partidas.reduce((t, p) => t + f(p), 0));
      return {
        id: Number(o.id), codigo: codigoDe(o), titulo: o.titulo || "", estado: o.estado, partidas,
        adiciones: suma(p => (p.reduce ? 0 : p.monto)), reducciones: suma(p => (p.reduce ? p.monto : 0)),
        subtotal: suma(p => p.monto), anterior: suma(p => p.anterior), periodo: suma(p => p.periodo), gastado: suma(p => p.gastado),
        saldo: suma(p => n(p.saldo)),
      };
    })
    .filter(o => o.partidas.length);

  const ordenDe = new Map((ordenes || []).map(o => [Number(o.id), o]));
  const lineaDe = new Map(todas.map(l => [Number(l.id), l]));
  const facturaDe = new Map((facturas || []).map(f => [Number(f.id), f]));
  const paraReasignar = (asignaciones || [])
    .filter(a => a?.orden_cambio_linea_id != null && a.obra_rubro_id == null && a.obra_actividad_id == null)
    .map(a => {
      const l = lineaDe.get(Number(a.orden_cambio_linea_id));
      const o = l ? ordenDe.get(Number(l.orden_id)) : null;
      if (o && esperaAprobacion(o)) return null;
      const f = facturaDe.get(Number(a.factura_id));
      if (!f) return null;
      return { factura: f, monto: c2(a.monto), partida: l?.descripcion || "", porque: porQueReasignar(o, ordenes) };
    })
    .filter(Boolean);

  const total = f => c2(lista.reduce((t, o) => t + f(o), 0));
  return {
    ordenes: lista,
    subtotal: total(o => o.subtotal), anterior: total(o => o.anterior), periodo: total(o => o.periodo), gastado: total(o => o.gastado),
    saldo: total(o => o.saldo),
    paraReasignar,
  };
}

/**
 * ¿Se puede borrar esta partida, o esta orden? No, si tiene gastos asignados:
 * se perderían. Dice cuántos y por cuánto, para reasignarlos antes.
 *
 * @param idsDePartidas  las partidas que se van a borrar
 * @param asignaciones   [{ orden_cambio_linea_id, monto }] de la base
 * @returns "" si se puede, o la frase que lo frena
 */
export function frenoPorGastos(idsDePartidas = [], asignaciones = [], que = "esta partida") {
  const ids = new Set((idsDePartidas || []).map(Number));
  const suyas = (asignaciones || []).filter(a => ids.has(Number(a.orden_cambio_linea_id)));
  if (!suyas.length) return "";
  const monto = c2(suyas.reduce((t, a) => t + n(a.monto), 0));
  const cuantos = suyas.length === 1 ? "un gasto asignado" : `${suyas.length} gastos asignados`;
  return `No se puede borrar ${que}: tiene ${cuantos} por $${monto.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. `
    + "Reasignalos antes a otro rubro, desde el control de obra (editando cada factura).";
}

/**
 * EN LA FACTURA: «toda la orden» pasa a sus adiciones, repartida por lo que
 * vale cada una, y la misma partida elegida dos veces suma en una sola línea.
 * Lo demás queda como estaba.
 *
 * @param repartos    [{ tipo: "rubro" | "actividad" | "capitulo" | "orden" | "linea", id, monto }]
 * @param porAprobar  las de ordenesParaGastar
 */
export function sinOrdenesEnteras(repartos = [], porAprobar = []) {
  const salida = [];
  const donde = new Map();
  const aLinea = (id, monto) => {
    const k = Number(id);
    if (donde.has(k)) { const x = salida[donde.get(k)]; x.monto = c2(n(x.monto) + n(monto)); return; }
    donde.set(k, salida.length);
    salida.push({ tipo: "linea", id: k, monto: c2(monto) });
  };
  (repartos || []).forEach(r => {
    if (!r) return;
    if (r.tipo === "linea") { aLinea(r.id, r.monto); return; }
    const o = r.tipo === "orden" ? (porAprobar || []).find(x => Number(x.id) === Number(r.id)) : null;
    if (o) { repartirEnLaOrden(r.monto, o).forEach(p => aLinea(p.id, p.monto)); return; }
    salida.push({ ...r });
  });
  return salida;
}

/** Las opciones del botón de cada renglón leído, para que diga a qué partida va: «OC-04 por aprobar · ADIC-01 …». */
export function opcionesPorAprobar(porAprobar = []) {
  return (porAprobar || []).flatMap(o => [
    { value: `oc:${o.id}`, texto: `Toda la ${o.codigo}, a prorrata (por aprobar)`, grupo: `${o.codigo} por aprobar`, detalle: "", todo: true },
    ...o.adiciones.map(a => ({ value: `ocl:${a.id}`, texto: a.texto, grupo: `${o.codigo} por aprobar`, detalle: "", todo: false })),
  ]);
}

/**
 * Cómo se dice en la factura la partida a la que va un gasto: su orden, su
 * texto y si todavía espera la aprobación. Si ya no espera, por qué.
 */
export function laPartida(lineaId, ordenes = [], lineas = []) {
  const l = comoLista(lineas).find(x => Number(x.id) === Number(lineaId));
  const o = l ? (ordenes || []).find(x => Number(x.id) === Number(l.orden_id)) : null;
  const espera = esperaAprobacion(o);
  return {
    codigo: o ? codigoDe(o) : "",
    texto: l ? [l.item, l.descripcion].filter(Boolean).join(" ") : "una partida que ya no está",
    espera,
    porque: espera ? "" : porQueReasignar(o, ordenes),
  };
}

/** Los gastos de una partida por aprobar, como los muestra el control debajo de un rubro. */
export function gastosDeLaPartida(lineaId, { facturas = [], asignaciones = [] } = {}) {
  const factura = new Map((facturas || []).map(f => [Number(f.id), f]));
  return (asignaciones || [])
    .filter(a => Number(a.orden_cambio_linea_id) === Number(lineaId) && a.obra_rubro_id == null && a.obra_actividad_id == null)
    .map(a => {
      const f = factura.get(Number(a.factura_id));
      if (!f) return null;
      return {
        factura: f, fecha: f.fecha, proveedor: f.razon_social || "—", numero: f.numero_factura || "", detalle: f.detalle || "",
        planilla: f._planillaNumero ?? null, anticipo: f.clase === "anticipo" && !f.facturada_con_id, monto: n(a.monto), exacto: true,
      };
    })
    .filter(Boolean)
    .sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
}

/**
 * LAS FACTURAS YA CARGADAS A CADA ADICIÓN, para verlas en la orden de cambio.
 *
 * Hernán, 25/12/2026: «las facturas o cotizaciones que arman la orden de
 * cambio, por verlas en pantalla». Hasta acá lo cargado a una orden por
 * aprobar se veía solo en el control; en la orden de cambio no estaba.
 *
 * @param lineaIds        las partidas de las órdenes que se muestran
 * @param asignaciones    las de la base, con su partida
 * @param facturas        las de esas asignaciones; las anuladas no cuentan
 * @param ordenesDeCompra [{ id, factura_id }]: de qué orden de compra vino cada una
 * @returns { [lineaId]: [{ id, fecha, proveedor, numero, de, monto, archivo, nombre }] }
 */
export function facturasDeLasPartidas({ lineaIds = [], asignaciones = [], facturas = [], ordenesDeCompra = [] } = {}) {
  const vivas = (facturas || []).filter(f => f && !f.anulada_at);
  const deCompra = new Map((ordenesDeCompra || []).filter(s => s?.factura_id != null).map(s => [Number(s.factura_id), s]));
  const salida = {};
  for (const id of lineaIds || []) {
    const lista = gastosDeLaPartida(id, { facturas: vivas, asignaciones }).map(g => {
      const f = g.factura;
      const s = deCompra.get(Number(f.id));
      return {
        id: Number(f.id), fecha: String(f.fecha || "").slice(0, 10), proveedor: g.proveedor,
        numero: g.numero || (g.anticipo ? "anticipo" : "sin número"),
        de: [s ? `ODC N° ${s.id}` : f.caja_gasto_id != null ? "caja chica" : "", f.tr != null ? `TR${f.tr}` : ""].filter(Boolean).join(" · "),
        monto: g.monto, archivo: f.archivo_url || null, nombre: f.archivo_nombre || "",
      };
    });
    if (lista.length) salida[Number(id)] = lista;
  }
  return salida;
}
