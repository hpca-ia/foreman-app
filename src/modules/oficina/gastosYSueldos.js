// Los gastos generales y los sueldos de la oficina: las reglas, sin pantalla ni
// base. La cuenta de la plata está en repartoDeOficina.js.

import { claseCentral } from "./cuentaCentral.js";
import { costoDe, deAfuera, montoEnCajas, origenParaOtroMonto, problemaDelOrigen, problemaDeLaDedicacion } from "./repartoDeOficina.js";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const limpio = t => String(t || "").trim().replace(/\s+/g, " ");

/** Aprueba el Director y nadie más: es quien dice de dónde se paga. La base comprueba lo mismo. */
export const apruebaOficina = usuario => usuario?.role === "owner";

// ── LOS GASTOS ──────────────────────────────────────────────────────────────

/** Para elegir; también se puede escribir otra. */
export const CATEGORIAS = ["Arriendo", "Luz y agua", "Internet y teléfono", "Contador", "Compras de oficina", "Movilización", "Impuestos y trámites"];

export const ESTADOS_GASTO = {
  borrador: "Sin pedir", devuelto: "Devuelto", pedido: "Por aprobar", aprobado: "Por pagar", pagado: "Pagado", anulado: "Anulado",
};

const masNuevo = (a, b) => String(b.fecha || b.created_at || "").localeCompare(String(a.fecha || a.created_at || "")) || n(b.id) - n(a.id);

/** Los gastos, por lo que falta hacer con cada uno. Adentro, el más nuevo arriba. */
export function gruposDeGastos(gastos = []) {
  const de = (...estados) => (gastos || []).filter(g => estados.includes(g.estado)).sort(masNuevo);
  return { sinPedir: de("borrador", "devuelto"), porAprobar: de("pedido"), porPagar: de("aprobado"), pagados: de("pagado"), anulados: de("anulado") };
}

/** Lo que falta para pedirlo, en palabras, o null. */
export function problemaDelGasto(g) {
  if (!limpio(g?.concepto)) return "Falta qué es.";
  if (!(n(g?.monto) > 0)) return "Falta el monto.";
  return null;
}

/** Lo que falta para aprobarlo, o null. */
export const problemaParaAprobar = (g, origen = g?.origen) => problemaDelGasto(g) || problemaDelOrigen(origen, g?.monto);

/** Cómo se nombra un gasto en la caja de un proyecto y en la central. Un abono de Cuentas por pagar ya dice qué es. */
export const conceptoDelGasto = g => (g?.deuda_id ? limpio(g.concepto) || "Abono de una deuda" : `Gasto de oficina: ${limpio(g?.concepto) || "sin nombre"}`);

/**
 * Lo que NOVA leyó del papel, solo para los casilleros que están en blanco: lo
 * que escribió una persona no se toca. El concepto no se llena si ya hay uno.
 */
export function loQueCompletaElPapel(g = {}, leido = {}) {
  const campos = {};
  const pon = (k, v) => { if (v && !limpio(g[k])) campos[k] = v; };
  pon("concepto", limpio(leido.detalle).slice(0, 120));
  pon("proveedor", limpio(leido.proveedor));
  pon("ruc", limpio(leido.ruc));
  if (leido.clase !== "proforma") pon("numero", limpio(leido.numero));
  pon("fecha", leido.fecha || "");
  if (!(n(g.monto) > 0) && n(leido.monto) > 0) campos.monto = r2(leido.monto);
  return campos;
}

// ── LOS MESES ───────────────────────────────────────────────────────────────

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-12-14" → "2026-12-01", el mes como lo guarda la base. */
export const mesDe = fecha => `${String(fecha || "").slice(0, 7)}-01`;
export const textoDelMes = mes => `${MESES[n(String(mes).slice(5, 7)) - 1] || ""} ${String(mes).slice(0, 4)}`.trim();
export function otroMes(mes, cuantos) {
  const total = n(String(mes).slice(0, 4)) * 12 + n(String(mes).slice(5, 7)) - 1 + cuantos;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

// ── LOS SUELDOS ─────────────────────────────────────────────────────────────

/** Una persona, como entra al rol de un mes: lo de su ficha, copiado. */
export const lineaDelEmpleado = (e, rolId) => ({
  rol_id: rolId, empleado_id: e.id, nombre: limpio(e.nombre), cargo: limpio(e.cargo) || null, monto: r2(e.sueldo), dedicacion: e.dedicacion || [], origen: [],
});

/**
 * Los sueldos que esperan una segunda aprobación (Hernán, 15/12/2026: «poner
 * pendiente hasta una segunda aprobación»). No entran en la aprobación del rol
 * ni se pagan.
 */
export const pendientes = (lineas = []) => (lineas || []).filter(l => l.pendiente && !l.pago_id);

/** Lo que suman los pendientes de un rol. */
export const totalPendiente = (lineas = []) => r2(pendientes(lineas).reduce((t, l) => t + n(l.monto), 0));

/** Los que faltan pagar de un rol, sin los pendientes. */
export const sinPagar = (lineas = []) => (lineas || []).filter(l => !l.pago_id && !l.pendiente && n(l.monto) > 0);

/**
 * El estado del rol de un mes: "sin armar", lo que diga la base, "pagado" si
 * está aprobado y ya no queda ninguno por pagar, o "con pendientes" si lo único
 * que queda son pendientes.
 */
export function estadoDelRol(rol, lineas = []) {
  if (!rol) return "sin armar";
  if (rol.estado !== "aprobado" || sinPagar(lineas).length) return rol.estado;
  if (pendientes(lineas).length) return "con pendientes";
  return (lineas || []).some(l => l.pago_id) ? "pagado" : rol.estado;
}

/** Lo que falta para pedir la aprobación del rol, o null. */
export function problemaDelRol(lineas = []) {
  if (!sinPagar(lineas).length && !(lineas || []).some(l => l.pago_id)) {
    return pendientes(lineas).length ? "Están todos pendientes: no queda ningún sueldo para aprobar." : "Falta el monto de los sueldos.";
  }
  for (const l of lineas || []) {
    const mal = !l.pago_id && !l.pendiente && problemaDeLaDedicacion(l.dedicacion);
    if (mal) return `${l.nombre}: ${mal}`;
  }
  return null;
}

/** Lo que falta para aprobarlo: además, de dónde sale cada uno. */
export function problemaParaAprobarElRol(lineas = []) {
  const antes = problemaDelRol(lineas);
  if (antes) return antes;
  for (const l of sinPagar(lineas)) {
    const mal = problemaDelOrigen(l.origen, l.monto);
    if (mal) return `${l.nombre}: ${mal}`;
  }
  return null;
}

/** Lo que falta para la segunda aprobación de un sueldo pendiente, o null. */
export function problemaParaAprobarLaLinea(l) {
  if (!(n(l?.monto) > 0)) return "Falta el monto.";
  return problemaDeLaDedicacion(l.dedicacion) || problemaDelOrigen(l.origen, l.monto);
}

/**
 * Los meses que tienen sueldos pendientes, menos el que se está mirando: para
 * avisarlo desde cualquier mes. El más viejo primero.
 *
 * @returns [{ mes, cuantos }]
 */
export function mesesConPendientes({ mes, roles = [], lineas = [] }) {
  const delRol = new Map((roles || []).map(r => [n(r.id), String(r.mes).slice(0, 10)]));
  const cuenta = new Map();
  pendientes(lineas).forEach(l => {
    const m = delRol.get(n(l.rol_id));
    if (m && m !== mes) cuenta.set(m, (cuenta.get(m) || 0) + 1);
  });
  return [...cuenta].map(([m, cuantos]) => ({ mes: m, cuantos })).sort((a, b) => a.mes.localeCompare(b.mes));
}

/**
 * De dónde se le pagó a cada uno la última vez, para ofrecerlo: nunca se pone solo.
 *
 * @returns Map(empleado_id → origen) con los de meses anteriores a `mes`
 */
export function origenesAnteriores({ mes, roles = [], lineas = [] }) {
  const mesDelRol = new Map((roles || []).filter(r => r.estado === "aprobado" && r.mes < mes).map(r => [n(r.id), r.mes]));
  const ultimo = new Map();
  (lineas || []).forEach(l => {
    const m = mesDelRol.get(n(l.rol_id));
    if (!m || !l.origen?.length || l.pendiente) return;
    const ya = ultimo.get(n(l.empleado_id));
    if (!ya || ya.mes < m) ultimo.set(n(l.empleado_id), { mes: m, origen: l.origen });
  });
  return new Map([...ultimo].map(([id, x]) => [id, x.origen]));
}

/** El origen de la vez pasada, llevado al monto de este mes. */
export const comoLaVezPasada = (linea, anteriores) => origenParaOtroMonto(anteriores.get(n(linea.empleado_id)) || [], linea.monto);

/** La gente activa que no está en el rol de ese mes: entró después de armarlo. */
export function faltanEnElRol(empleados = [], lineas = []) {
  const estan = new Set((lineas || []).map(l => n(l.empleado_id)));
  return (empleados || []).filter(e => e.activo !== false && !estan.has(n(e.id)));
}

/** Lo que le toca a cada uno de todo el rol, sin los pendientes: { proyectos: [{ lead_id, monto }], oficina, total }. */
export function costoDelRol(lineas = []) {
  const por = new Map();
  let oficina = 0, total = 0, afuera = 0;
  (lineas || []).filter(l => !l.pendiente).forEach(l => {
    // Lo que paga «Otro» queda fuera de FOREMAN: no es de ningún proyecto.
    const c = costoDe(montoEnCajas(l.monto, l.origen), l.dedicacion);
    c.proyectos.forEach(p => por.set(p.lead_id, r2((por.get(p.lead_id) || 0) + p.monto)));
    oficina = r2(oficina + c.oficina); total = r2(total + n(l.monto)); afuera = r2(afuera + deAfuera(l.origen));
  });
  return { proyectos: [...por].map(([lead_id, monto]) => ({ lead_id, monto })).sort((a, b) => b.monto - a.monto), oficina, afuera, total };
}

export const conceptoDelRol = mes => `Sueldos de oficina · ${textoDelMes(mes)}`;

// ── LO QUE SE VA A ANOTAR, DICHO ────────────────────────────────────────────

/**
 * Lo que deja un pago, para mostrarlo antes de hacerlo. Sale de los mismos
 * asientos que se guardan, así que no pueden decir cosas distintas.
 *
 * @param asientos  lo que da asientosDelPago
 * @returns { sale: [{ quien, monto }], costo: [{ quien, monto }], debe: [{ deudor, acreedor, monto }], afuera: [{ quien, monto }] }
 */
export function loQueSeAnota(asientos, { nombreDe = () => "", nombreDeCuenta = () => "" } = {}) {
  const proyecto = id => nombreDe(n(id)) || "un proyecto";
  const central = "Oficina";
  const juntar = filas => {
    const m = new Map();
    filas.forEach(({ clave, ...f }) => { const ya = m.get(clave); if (ya) ya.monto = r2(ya.monto + f.monto); else m.set(clave, f); });
    return [...m.values()].filter(f => f.monto > 0.005);
  };
  // Lo que salió de cada cuenta de HCARQ: su parte del costo más lo que prestó.
  // Lo que un proyecto pagó por la oficina no salió de ninguna.
  const deProyectos = asientos.prestamos.filter(p => !p.recibe_lead_id).reduce((t, p) => t + p.monto, 0);
  const deCuentas = juntar([
    ...asientos.movimientos.map(m => ({ clave: n(m.cuenta_id), cuenta: n(m.cuenta_id), monto: -m.monto })),
    ...asientos.prestamos.filter(p => !p.presta_lead_id).map(p => ({ clave: n(p.cuenta_salida_id), cuenta: n(p.cuenta_salida_id), monto: p.monto })),
  ]).map(x => (x.cuenta ? x : { ...x, monto: r2(x.monto - deProyectos) })).filter(x => x.monto > 0.005)
    .map(x => ({ quien: x.cuenta ? nombreDeCuenta(x.cuenta) || "una cuenta de HCARQ" : "Cuenta central (HCARQ)", monto: x.monto }));
  const parte = id => (id ? proyecto(id) : "la cuenta central");
  const afuera = (asientos.afuera || []).filter(a => a.monto > 0.005).map(a => ({ quien: a.texto, monto: a.monto }));
  return {
    afuera,
    sale: [...deCuentas, ...asientos.porProyecto.filter(p => p.pago > 0).map(p => ({ quien: proyecto(p.lead_id), monto: p.pago })), ...afuera],
    costo: [...asientos.porProyecto.filter(p => p.costo > 0).map(p => ({ quien: proyecto(p.lead_id), monto: p.costo })),
      ...(asientos.central.costo > 0 ? [{ quien: central, monto: asientos.central.costo }] : [])],
    debe: juntar(asientos.prestamos.map(p => ({ clave: `${n(p.recibe_lead_id)}|${n(p.presta_lead_id)}`, deudor: parte(p.recibe_lead_id), acreedor: parte(p.presta_lead_id), monto: p.monto }))),
  };
}

// ── EN LA CAJA DE UN PROYECTO ───────────────────────────────────────────────

/**
 * «Personal: costo asignado vs. pagado desde el proyecto», por mes.
 *
 * Sale de lo que ya está en su caja: el gasto que le corresponde, más lo que
 * prestó y menos lo que le prestaron por esos mismos sueldos.
 *
 * @returns [{ mes, costo, pagado, dif }]  el mes más nuevo arriba; dif > 0 puso de más
 */
export function personalDelProyecto({ leadId, fondos = [], prestamos = [] }) {
  const id = n(leadId), meses = new Map();
  const de = mes => { const k = mesDe(mes); if (!meses.has(k)) meses.set(k, { costo: 0, dif: 0 }); return meses.get(k); };
  (fondos || []).filter(f => f.oficina_mes && n(f.lead_id) === id).forEach(f => { de(f.oficina_mes).costo -= n(f.monto); });
  (prestamos || []).filter(p => p.oficina_mes).forEach(p => {
    if (n(p.presta_lead_id) === id) de(p.oficina_mes).dif += n(p.monto);
    else if (n(p.recibe_lead_id) === id) de(p.oficina_mes).dif -= n(p.monto);
  });
  return [...meses].map(([mes, x]) => ({ mes, costo: r2(x.costo), dif: r2(x.dif), pagado: r2(x.costo + x.dif) }))
    .sort((a, b) => b.mes.localeCompare(a.mes));
}

// ── EL COMPROBANTE DE CADA SUELDO, POR CORREO ───────────────────────────────

export const esCorreo = c => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(String(c || "").trim());

/**
 * Qué pasó con el correo del comprobante de un sueldo, en palabras (migración 231).
 * @param correo  el de su ficha
 * @returns null sin comprobante; si no, { texto, bien?, falta?, mandar? }  `mandar` es el botón para (re)mandarlo
 */
export function estadoDelCorreo(l, correo) {
  if (!l?.comprobante_url) return null;
  if (l.correo_estado === "enviado") return { texto: `Se le mandó por correo a ${l.correo_a}.`, bien: true };
  // Si quedó colgado a la mitad, el servidor lo deja volver a tomar a los 5 minutos.
  if (l.correo_estado === "enviando") return { texto: "Se le está mandando por correo…", mandar: "Volver a mandar" };
  if (!esCorreo(correo)) return { texto: "Sin correo en su ficha: no se le mandó.", falta: true };
  if (l.correo_estado === "fallo") {
    return /vista previa|base de pruebas/i.test(l.correo_motivo || "")
      ? { texto: "En PRUEBAS no sale ningún correo.", mandar: "Volver a mandar" }
      : { texto: `No salió el correo${l.correo_motivo ? `: ${l.correo_motivo}` : ""}.`, falta: true, mandar: "Volver a mandar" };
  }
  return { texto: "Todavía no se le mandó.", mandar: "Mandar por correo" };
}

/** Cómo se llama un movimiento de la central, también los que se anotan solos. */
export const nombreDelMovimiento = clase => ({ sueldos_oficina: "Sueldos", gasto_oficina: "Gasto de oficina" }[clase] || claseCentral(clase).label);
