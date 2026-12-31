// EL ENLACE DEL EXTERNO EN LIQUIDACIONES: CÓMO SE DICE CADA COSA (CDE)
//
// Hernán, 26/12/2026: «En Dodne está el módulo de liquidaciones ? Está pueden
// verla residente y también exterinos si compartimos un link.»
//
// Acá no se suma nada y no se toca la base: los números los manda el servidor
// (api/_liquidacionDelExterno.js), que los toma de las cuentas de la base. Esto
// decide solo cómo se escribe cada cosa en la página del Externo.
//
// Los estados se llaman igual que en FOREMAN y los números se escriben igual:
// por eso salen de las reglas de Liquidaciones, y no de una copia.

import { plata, pct, fechaLarga, estadoDe } from "../../liquidaciones/reglas.js";

const n = v => (v == null || v === "" || Number.isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(n(v) * 100) / 100;

/** El día, en Ecuador, de un momento guardado con hora. */
export function diaDe(momento) {
  if (!momento) return "";
  const d = new Date(momento);
  return Number.isNaN(d.getTime()) ? "" : new Date(d.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** «CT-01 · Pintura interior y exterior». */
export const tituloDelContrato = k => [k?.codigo, k?.objeto].map(t => String(t || "").trim()).filter(Boolean).join(" · ");

/** El estado de la planilla, con el mismo nombre y el mismo color que ve el equipo. */
export const estadoDice = p => estadoDe(p);

/** Qué le falta a una planilla que todavía no terminó de aprobarse. */
export function queFaltaDice(p) {
  if (p?.estado === "enviada") return "Falta el visto del residente.";
  if (p?.estado === "aprobada_residente") return "Falta el visto de la oficina.";
  return "";
}

/** El renglón de plata de una planilla: qué dice, cuánto y, si se pagó en parte, la nota que lo explica. */
export function loQueVale(p) {
  if (p?.estado !== "pagada") return { texto: "A pagar", valor: plata(p?.total_a_pagar), nota: "" };
  const cuando = p.pago_fecha ? `Pagada el ${fechaLarga(p.pago_fecha)}` : "Pagada";
  if (p.pagado != null && c2(p.pagado) < c2(p.total_a_pagar)) {
    return { texto: cuando, valor: plata(p.pagado), nota: `Se pagaron ${plata(p.pagado)} de ${plata(p.total_a_pagar)}: lo que falta pasa a la planilla siguiente.` };
  }
  return { texto: cuando, valor: plata(p.pagado != null ? p.pagado : p.total_a_pagar), nota: "" };
}

/** La planilla que está en borrador: se anuncia, sin ningún número. */
export const enPreparacionDice = numero => `Planilla N° ${numero} · en preparación: se va a ver cuando se envíe a revisión.`;

/** Los renglones de «Tu contrato»: { texto, valor, nota }. */
export function cifrasDelContrato(c) {
  if (!c) return [];
  const a = c.anticipo;
  return [
    { texto: "Contratado", valor: plata(c.contratado) },
    { texto: "Liquidado y aprobado", valor: plata(c.liquidado) },
    { texto: "Por liquidar", valor: plata(c.por_liquidar) },
    // El anticipo es lo que se le entregó: sale solo si hay algo entregado o algo amortizado.
    ...(a ? [{ texto: "Anticipo recibido", valor: plata(a.total), nota: `Amortizado ${plata(a.amortizado)} · por amortizar ${plata(a.por_amortizar)}` }] : []),
    ...(c.garantia_retenida != null ? [{ texto: "Fondo de garantía retenido", valor: plata(c.garantia_retenida) }] : []),
  ];
}

/** Los rubros de ESTA planilla, cada grupo con el título de su capítulo: solo los que tienen cantidad. */
export function rubrosDeLaPlanilla(d) {
  const salida = [];
  let titulo = null;
  for (const r of d?.rubros || []) {
    if (r.es_titulo) { titulo = r.descripcion; continue; }
    if (!(n(r.esta) > 0)) continue;
    if (titulo != null) { salida.push({ titulo }); titulo = null; }
    salida.push({
      id: r.id, descripcion: r.descripcion || "", unidad: r.unidad || "", cantidad: n(r.esta), precio: n(r.precio_unitario), valor: n(r.valor_esta),
      contratado: n(r.contratado), acumulado: n(r.acumulado), saldo: n(r.saldo), pasa: !!r.pasa,
    });
  }
  return salida;
}

export const adicionalesDe = d => (d?.otras || []).filter(l => l.tipo === "adicional");
export const descuentosDe = d => (d?.otras || []).filter(l => l.tipo === "descuento");

/**
 * «Lo que se paga»: cada renglón con su signo, y el total que calculó la base.
 * @returns { renglones: [{ texto, valor }], total, pagado }
 */
export function loQueSePaga(d) {
  const p = d?.planilla || {}, k = d?.contrato || {};
  const esta = (d?.cuentas || []).find(c => Number(c.planilla_id) === Number(p.id)) || {};
  // HAY ANTICIPO CUANDO HAY ALGO ENTREGADO O ALGO AMORTIZADO, tenga o no un % el contrato
  // (242 de ADMIN): el que amortiza «todo en la planilla que sigue» no tiene %, y esta planilla
  // resta igual. Es la misma regla de la hoja de liquidación que ve el equipo (liquidaciones/hoja.js).
  const amortizadoAntes = (d?.cuentas || []).filter(c => Number(c.numero) < Number(p.numero)).reduce((suma, c) => suma + n(c.anticipo), 0);
  const hayAnticipo = n(d?.anticipo_total) > 0 || amortizadoAntes > 0 || n(esta.anticipo) > 0;
  const renglones = [
    { texto: "Planilla sin IVA", valor: n(esta.base) },
    { texto: `IVA ${pct(k.iva_pct)}`, valor: n(esta.iva) },
    ...(k.garantia_pct != null ? [{ texto: `Fondo de garantía ${pct(k.garantia_pct)}`, valor: -n(esta.garantia) }] : []),
    ...(hayAnticipo ? [{ texto: "Amortización del anticipo", valor: -n(esta.anticipo) }] : []),
    ...(n(esta.adicionales) > 0 ? [{ texto: "Trabajos adicionales, con IVA", valor: n(esta.adicionales) + n(esta.adicionales_iva) }] : []),
    ...(n(esta.descuentos) > 0 ? [{ texto: "Descuentos del período", valor: -n(esta.descuentos) }] : []),
    ...(n(esta.devolucion) > 0 ? [{ texto: "Devolución del fondo de garantía", valor: n(esta.devolucion) }] : []),
    ...(n(esta.saldo_anterior) > 0 ? [{ texto: "Saldo de planillas anteriores", valor: n(esta.saldo_anterior) }] : []),
  ];
  return { renglones, total: n(esta.total_a_pagar), pagado: p.estado === "pagada" && p.pagado != null ? n(p.pagado) : null };
}

/** «Aprobada por el residente el 2 de diciembre de 2026 y por la oficina el 3 de diciembre de 2026.» */
export function aprobacionesDice(p) {
  const residente = diaDe(p?.residente_at), oficina = diaDe(p?.oficina_at);
  if (residente && oficina) return `Aprobada por el residente el ${fechaLarga(residente)} y por la oficina el ${fechaLarga(oficina)}.`;
  if (residente) return `Aprobada por el residente el ${fechaLarga(residente)}. Falta el visto de la oficina.`;
  if (oficina) return `Aprobada por la oficina el ${fechaLarga(oficina)}.`;
  return p?.estado === "enviada" ? "Enviada a revisión. Falta el visto del residente." : "";
}

// ── El panel del equipo: «Enlace del Externo» ───────────────────────────────

/** Un enlace nuevo nace con 30 días. @param hoy «2026-12-26» */
export function venceEnTreintaDias(hoy) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(hoy || ""));
  if (!m) return "";
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + 30)).toISOString().slice(0, 10);
}

/**
 * A quién lista el panel de un contrato (31/12/2026, migración 531).
 *
 * Hernán: «hay porveedores que oslo deberina poder ingresar a liquidaciones y no al resto del cde […] El ingreso
 * a liquidaciones deberia ser unico». Un contrato se le muestra a un enlace SOLO DE LIQUIDACIONES. Los del CDE
 * (documentos, punch list) no salen acá, con una excepción: el que ya veía este contrato desde antes de separarlos
 * sale marcado (`delCde`), para que el equipo lo separe; nada se le corta solo.
 *
 * Un enlace desactivado que no ve este contrato tampoco sale: no hay nada que hacer con él acá.
 * En una base sin la 531 no hay clases: salen todos, como antes.
 *
 * Arriba, los que ya ven este contrato; después los demás, en el orden en que llegaron.
 * @param accesos  los enlaces del proyecto, cada uno con `ve` (si ve este contrato) y, con la 531, `solo_liquidaciones`
 */
export function enlacesDelPanel(accesos = [], con531 = true) {
  const lista = (Array.isArray(accesos) ? accesos : [])
    .filter(a => a && (!con531 || a.ve || (a.solo_liquidaciones === true && !a.cortado_at)))
    .map(a => ({ ...a, delCde: !!con531 && a.solo_liquidaciones !== true }));
  return [...lista.filter(a => a.ve), ...lista.filter(a => !a.ve)];
}

/**
 * Hasta cuándo queda un enlace al extenderlo: 30 días desde hoy. "" si no hay nada que extender: ya vale hasta ese
 * día o más, o no tiene vencimiento. Extender nunca acorta.
 */
export function extenderHasta(acceso, hoy) {
  const nueva = venceEnTreintaDias(hoy);
  const actual = String(acceso?.vence_el || "").slice(0, 10);
  return nueva && actual && actual < nueva ? nueva : "";
}

/** En qué está el enlace de ese Externo: { vale, dice }. Vale todo el día en que vence. */
export function enlaceDice(acceso, hoy) {
  if (acceso?.cortado_at) return { vale: false, dice: "Su enlace está desactivado: no abre" };
  const vence = String(acceso?.vence_el || "").slice(0, 10);
  if (vence && hoy && vence < hoy) return { vale: false, dice: `Su enlace venció el ${fechaLarga(vence)}` };
  return { vale: true, dice: vence ? `Ya tiene enlace en este proyecto · vale hasta el ${fechaLarga(vence)}` : "Ya tiene enlace en este proyecto · sin vencimiento" };
}

/** «Abrió el enlace por última vez el 4 de diciembre de 2026» o que todavía no lo abrió. */
export const ultimaAperturaDice = acceso => (diaDe(acceso?.ultima_apertura_at)
  ? `Abrió el enlace por última vez el ${fechaLarga(diaDe(acceso.ultima_apertura_at))}`
  : "Todavía no abrió el enlace");
