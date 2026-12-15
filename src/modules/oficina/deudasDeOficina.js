// LAS CUENTAS POR PAGAR DE LA OFICINA: lo que quedó debiéndose de proyectos que ya
// cerraron, y se va pagando de a poco (Hernán, 14/12/2026; migración 224).
//
// La deuda la asume HCARQ. Cada abono es un gasto de la oficina con `deuda_id`: lo
// aprueba el Director, dice de dónde se paga y se paga como cualquier otro. Por eso
// acá no hay ningún saldo guardado: es el monto menos los abonos pagados.
//
// Sin pantalla ni base, para poder probarlo.

import { cuentasPorProveedor, esNotaDeCredito } from "../controlObra/cuentasProveedor.js";
import { autorizadosDeLaFactura, porFactura } from "../controlObra/pagosAutorizados.js";
import { problemaDelOrigen } from "./repartoDeOficina.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const limpio = t => String(t || "").trim().replace(/\s+/g, " ");
const igual = t => limpio(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
const enPlata = v => `$${r2(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Cada deuda con sus abonos y lo que falta.
 *
 * @param deudas   filas de oficina_deudas
 * @param gastos   los de oficina_gastos; cuentan los que tienen `deuda_id`
 * @param nombreDe (lead_id) => cómo se llama hoy ese proyecto
 * @returns la deuda más { monto, pagado, enCamino, saldo, libre, abonos, proyectoTexto, vencida, estado }
 *   · enCamino  lo pedido o aprobado que todavía no se pagó
 *   · libre     lo que todavía se puede abonar: el saldo menos lo que está en camino
 *   · estado    "debe" | "saldada" | "anulada" | "incompleta" (falta a quién o cuánto)
 */
export function deudasConSaldo({ deudas = [], gastos = [], nombreDe = () => "", hoy = "" } = {}) {
  const suyos = new Map();
  (gastos || []).filter(g => g.deuda_id != null).forEach(g => suyos.set(n(g.deuda_id), [...(suyos.get(n(g.deuda_id)) || []), g]));
  return (deudas || []).map(d => {
    const abonos = suyos.get(n(d.id)) || [];
    const suma = (...estados) => r2(abonos.filter(a => estados.includes(a.estado)).reduce((t, a) => t + n(a.monto), 0));
    const monto = r2(d.monto), pagado = suma("pagado"), enCamino = suma("pedido", "aprobado");
    const saldo = r2(Math.max(0, monto - pagado));
    const estado = d.anulada_at ? "anulada" : !limpio(d.acreedor) || !(monto > 0) ? "incompleta" : saldo <= 0.005 ? "saldada" : "debe";
    return { ...d, monto, pagado, enCamino, saldo, libre: r2(Math.max(0, saldo - enCamino)), abonos, estado,
      proyectoTexto: (d.lead_id && limpio(nombreDe(d.lead_id))) || limpio(d.proyecto),
      vencida: estado === "debe" && !!d.vence && !!hoy && String(d.vence).slice(0, 10) < hoy };
  });
}

/** Lo que se debe en total, lo que está en camino y lo vencido. */
export function totalDeLasDeudas(vistas = []) {
  const vivas = (vistas || []).filter(d => d.estado === "debe");
  const suma = (lista, k) => r2(lista.reduce((t, d) => t + d[k], 0));
  const vencidas = vivas.filter(d => d.vencida);
  return { cuantas: vivas.length, saldo: suma(vivas, "saldo"), enCamino: suma(vivas, "enCamino"), vencido: suma(vencidas, "saldo"), vencidas: vencidas.length };
}

export const VER_POR = [["acreedor", "A quién se le debe"], ["proyecto", "De qué proyecto"]];

/**
 * Las deudas juntas por a quién se le debe, o por el proyecto del que quedaron. Con
 * el RUC se juntan aunque el nombre esté escrito distinto. Primero donde más se debe;
 * adentro, la más vieja arriba.
 *
 * @returns [{ clave, nombre, saldo, deudas }]
 */
export function juntarDeudas(vistas = [], por = "acreedor") {
  const grupos = new Map(), porNombre = new Map();
  // Una cuenta con RUC también recibe las que solo traen el mismo nombre.
  if (por === "acreedor") vistas.filter(d => limpio(d.ruc)).forEach(d => porNombre.set(igual(d.acreedor), limpio(d.ruc)));
  vistas.forEach(d => {
    const nombre = por === "acreedor" ? limpio(d.acreedor) || "Falta a quién se le debe" : d.proyectoTexto || "Sin proyecto";
    const clave = por === "acreedor" ? limpio(d.ruc) || porNombre.get(igual(d.acreedor)) || igual(nombre) : igual(nombre);
    const g = grupos.get(clave) || { clave, nombre, saldo: 0, deudas: [] };
    g.saldo = r2(g.saldo + d.saldo); g.deudas.push(d);
    grupos.set(clave, g);
  });
  const desde = d => String(d.fecha || d.created_at || "9999");
  return [...grupos.values()]
    .map(g => ({ ...g, deudas: g.deudas.sort((a, b) => desde(a).localeCompare(desde(b)) || n(a.id) - n(b.id)) }))
    .sort((a, b) => b.saldo - a.saldo || a.nombre.localeCompare(b.nombre, "es"));
}

// ── LLENAR UNA ──────────────────────────────────────────────────────────────

/**
 * Lo que NOVA leyó del papel, solo para lo que está en blanco: lo escrito a mano no se toca.
 * El monto no se llena: el papel dice cuánto fue, no cuánto falta pagar hoy.
 */
export function loQueCompletaLaDeuda(d = {}, leido = {}) {
  const campos = {};
  const pon = (k, v) => { if (v && !limpio(d[k])) campos[k] = v; };
  pon("acreedor", limpio(leido.proveedor));
  pon("ruc", limpio(leido.ruc));
  pon("concepto", limpio(leido.detalle).slice(0, 120));
  if (leido.clase !== "proforma") pon("numero", limpio(leido.numero));
  pon("fecha", leido.fecha || "");
  return campos;
}

/** El proyecto escrito, si es uno de FOREMAN: así las dos puntas hablan del mismo. */
export const elProyectoDeForeman = (texto, proyectos = []) => (limpio(texto) && proyectos.find(p => igual(p.nombre) === igual(texto))?.id) || null;

// ── ABONAR ──────────────────────────────────────────────────────────────────

/** Cómo se nombra el abono: en la lista, en el correo y en la cuenta de donde sale. */
export function conceptoDelAbono(deuda) {
  const de = limpio(deuda?.proyectoTexto || deuda?.proyecto);
  return `Abono a ${limpio(deuda?.acreedor) || "un proveedor"}${de ? ` · ${de}` : ""}`;
}

/**
 * Lo que falta para pedir un abono, o null.
 * @param suyo  lo que ese mismo abono ya tenía pedido: no se cuenta dos veces
 */
export function problemaDelAbono(deuda, monto, suyo = 0) {
  if (!(n(monto) > 0)) return "Falta cuánto se abona.";
  const libre = r2(n(deuda?.libre) + n(suyo));
  if (r2(monto) <= libre + 0.005) return null;
  return libre > 0.005 ? `Se puede abonar hasta ${enPlata(libre)}: es lo que falta, menos lo que ya está pedido o aprobado.` : "Todo lo que falta ya está pedido o aprobado.";
}

/** Lo que falta para aprobarlo: además, de dónde se paga. */
export const problemaParaAprobarElAbono = (deuda, abono, origen = abono?.origen, suyo = 0) => problemaDelAbono(deuda, abono?.monto, suyo) || problemaDelOrigen(origen, abono?.monto);

/** «De $2.000,00 se pagaron $500,00. Con este abono quedan $1.000,00.», para quien lo aprueba. */
export function comoQuedaLaDeuda(deuda, abono) {
  if (!deuda || !(n(abono?.monto) > 0) || abono.estado === "pagado" || abono.estado === "anulado") return "";
  const queda = r2(deuda.saldo - n(abono.monto));
  return `Se deben ${enPlata(deuda.saldo)}${deuda.pagado > 0.005 ? ` de ${enPlata(deuda.monto)}` : ""}; con este abono ${queda > 0.005 ? `quedan ${enPlata(queda)}` : "queda saldada"}.`;
}

// ── TRAER DE UN PROYECTO ────────────────────────────────────────────────────

/**
 * Los documentos de una obra que todavía se deben, para elegir cuáles pasan.
 * Es la misma cuenta que su pestaña Proveedores.
 *
 * @param autorizados  filas de obra_pagos_autorizados
 * @returns [{ factura_id, tr, acreedor, concepto, numero, fecha, total, pagado, monto, autorizado }], lo que más se debe arriba
 *   · autorizado  lo que ya estaba autorizado o pedido pagar desde la obra: al pasar, queda sin efecto
 */
export function documentosParaTraer({ facturas = [], pagos = [], autorizados = [] } = {}) {
  const filasDe = porFactura(autorizados);
  return cuentasPorProveedor((facturas || []).filter(f => !f.anulada_at), pagos).flatMap(c => c.documentos.map(d => ({ d, nombre: c.nombre })))
    .filter(({ d }) => d.clase !== "proforma" && !esNotaDeCredito(d.clase) && d.total > 0 && d.saldo > 0.005)
    .map(({ d, nombre }) => ({
      factura_id: n(d.id), tr: d.tr ?? null, acreedor: limpio(d.razon_social) || nombre, concepto: limpio(d.detalle), numero: limpio(d.numero_factura), fecha: d.fecha || null,
      total: d.total, pagado: r2(d.pagado), monto: d.saldo,
      autorizado: autorizadosDeLaFactura({ filas: filasDe[d.id] || [], pagos: (pagos || []).filter(p => n(p.factura_id) === n(d.id)) }).comprometido,
    }))
    .sort((a, b) => b.monto - a.monto || a.factura_id - b.factura_id);
}

export const sumaDeLosElegidos = (docs = [], elegidos = new Set()) => r2(docs.filter(d => elegidos.has(d.factura_id)).reduce((t, d) => t + d.monto, 0));
