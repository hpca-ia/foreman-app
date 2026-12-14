import { prestamosConSuCuenta } from "../controlObra/cuentasDePrestamos.js";

// Los préstamos internos, vistos desde la oficina: sin pantalla ni base.
//
// Hernán, 12/12/2026: «Panel de préstamos: matriz de saldos netos (quién le
// debe a quién), antigüedad de cada saldo y alerta de préstamos con más de 90
// días sin abono». En la caja de un proyecto cada préstamo se lee desde ese
// proyecto (cuentasDePrestamos.js); acá se ven todos a la vez, de una punta a
// la otra. Es la misma fila y la misma cuenta.

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const CENTAVO = 0.005;
const fmt2 = v => n(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Con más días que estos sin un abono, se avisa. */
export const DIAS_DE_ALERTA = 90;

export const CENTRAL = "Cuenta central (HCARQ)";

export const ESTADOS = {
  vigente: "Vigente",
  parcial: "Abonado parcialmente",
  cancelado: "Cancelado",
};

const limpio = t => String(t || "").trim().replace(/\s+/g, " ");

/** Quién está de un lado del préstamo: { clave, nombre, tipo }. `lado`: "presta" o "recibe". */
export function parteDe(p, lado, nombreDe = () => "") {
  if (p[`${lado}_central`]) return { clave: "central", nombre: CENTRAL, tipo: "central" };
  const lead = p[`${lado}_lead_id`];
  if (lead != null) return { clave: `proyecto:${Number(lead)}`, nombre: nombreDe(Number(lead)) || `Proyecto ${lead}`, tipo: "proyecto" };
  // La misma persona escrita con otra mayúscula o un espacio de más es la misma.
  const nombre = limpio(p.persona);
  return { clave: `persona:${nombre.toLowerCase()}`, nombre, tipo: "persona" };
}

/** Los días entre dos fechas AAAA-MM-DD, sin horas ni husos. */
export function diasEntre(desde, hasta) {
  const t = f => { const [a, m, d] = String(f || "").slice(0, 10).split("-").map(Number); return Date.UTC(a, m - 1, d); };
  const dias = Math.round((t(hasta) - t(desde)) / 86400000);
  return Number.isFinite(dias) ? Math.max(0, dias) : 0;
}

/**
 * Todos los préstamos, de una punta a la otra.
 *
 * Cada uno trae: de (quien prestó), a (quien recibió), devuelto, total, falta,
 * estado, dias (desde el último abono o, sin abonos, desde el préstamo) y
 * alerta (más de 90 días sin abono y con algo por devolver). Primero los que
 * deben, y de esos el que lleva más días; los cancelados, al final.
 */
export function prestamosDeTodos({ prestamos = [], devoluciones = [], nombreDe = () => "", hoy } = {}) {
  return prestamosConSuCuenta({ prestamos, devoluciones }).map(p => {
    const ultimo = p.devoluciones.length ? p.devoluciones[p.devoluciones.length - 1].fecha : null;
    const dias = p.saldado ? 0 : diasEntre(ultimo || p.fecha, hoy);
    return { ...p, de: parteDe(p, "presta", nombreDe), a: parteDe(p, "recibe", nombreDe),
      estado: p.saldado ? "cancelado" : p.devuelto > 0 ? "parcial" : "vigente",
      dias, alerta: !p.saldado && dias > DIAS_DE_ALERTA };
  }).sort((x, y) => (x.saldado - y.saldado) || (x.saldado ? 0 : y.dias - x.dias)
    || String(y.fecha || "").localeCompare(String(x.fecha || "")) || n(y.id) - n(x.id));
}

/**
 * Quién le debe a quién, en neto.
 *
 * Si A le prestó 1.000 a B y B le prestó 300 a A, B le debe 700 a A. Los días
 * son los del préstamo que lleva más tiempo sin abono, de los que van en el
 * sentido del saldo: los del otro lado ya están descontados.
 *
 * @param vistos  lo que da prestamosDeTodos
 * @returns { saldos: [{ deudor, acreedor, monto, dias, alerta, cuantos }], deudores, acreedores }
 */
export function saldosNetos(vistos = []) {
  const pares = new Map();
  (vistos || []).filter(p => !p.saldado).forEach(p => {
    const [x, y] = [p.de, p.a].sort((a, b) => a.clave.localeCompare(b.clave));
    const k = `${x.clave}|${y.clave}`;
    if (!pares.has(k)) pares.set(k, { x, y, aX: 0, aY: 0, diasX: 0, diasY: 0, cuantos: 0 });
    const par = pares.get(k);
    par.cuantos += 1;
    // aX: lo que le deben a x. aY: lo que le deben a y.
    if (p.de.clave === x.clave) { par.aX += p.falta; par.diasX = Math.max(par.diasX, p.dias); }
    else { par.aY += p.falta; par.diasY = Math.max(par.diasY, p.dias); }
  });
  const saldos = [...pares.values()].map(({ x, y, aX, aY, diasX, diasY, cuantos }) => {
    const neto = r2(aX - aY);
    const dias = neto > 0 ? diasX : diasY;
    return { deudor: neto > 0 ? y : x, acreedor: neto > 0 ? x : y, monto: Math.abs(neto), dias, cuantos,
      alerta: dias > DIAS_DE_ALERTA };
  }).filter(s => s.monto > CENTAVO).sort((a, b) => b.monto - a.monto);
  const lista = lado => {
    const vistas = new Map();
    saldos.forEach(s => vistas.set(s[lado].clave, s[lado]));
    // La cuenta central primero, después los proyectos y al final las personas.
    const orden = { central: 0, proyecto: 1, persona: 2 };
    return [...vistas.values()].sort((a, b) => orden[a.tipo] - orden[b.tipo] || a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
  };
  return { saldos, deudores: lista("deudor"), acreedores: lista("acreedor") };
}

// ── EL FORMULARIO ───────────────────────────────────────────────────────────
//
// Acá no hay un «este proyecto»: se elige quién presta y quién recibe. Cada
// lado vale «central», «proyecto:12» o «persona».

export const PRESTAMO_DE_OFICINA_VACIO = {
  presta: "", recibe: "", persona: "", fecha: "", monto: "", interes: "", forma_pago: "transferencia",
  cuenta_salida_id: "", cuenta_entrada_id: "", documento: "", concepto: "", archivo_url: null, archivo_nombre: null,
};

const ladoAlFormulario = (p, lado) => {
  const { tipo, clave } = parteDe(p, lado);
  return tipo === "persona" ? "persona" : clave;
};

/** Un préstamo guardado, de vuelta al formulario. */
export function prestamoAlFormulario(p) {
  const texto = v => (n(v) ? String(n(v)) : "");
  return {
    id: p.id, presta: ladoAlFormulario(p, "presta"), recibe: ladoAlFormulario(p, "recibe"), persona: p.persona || "",
    fecha: p.fecha || "", monto: texto(p.monto), interes: texto(p.interes), forma_pago: p.forma_pago || "transferencia",
    cuenta_salida_id: texto(p.cuenta_salida_id), cuenta_entrada_id: texto(p.cuenta_entrada_id),
    documento: p.documento || "", concepto: p.concepto || "",
    archivo_url: p.archivo_url || null, archivo_nombre: p.archivo_nombre || null,
  };
}

/** Lo que está mal, en palabras, o null si se puede guardar. `devuelto`: lo ya abonado, al corregirlo. */
export function problemaDelPrestamoDeOficina(form, devuelto = 0) {
  if (!form?.presta) return "Falta quién presta.";
  if (!form.recibe) return "Falta quién recibe.";
  if (form.presta === "persona" && form.recibe === "persona") return "Entre dos personas no va acá: uno de los dos lados tiene que ser la cuenta central o un proyecto.";
  if (form.presta === form.recibe) return "Quien presta y quien recibe son el mismo.";
  if ((form.presta === "persona" || form.recibe === "persona") && !limpio(form.persona)) return "Falta el nombre de la persona.";
  const monto = n(form.monto), interes = n(form.interes);
  if (!(monto > 0)) return "Falta el monto.";
  if (interes < 0) return "El interés no puede ser negativo.";
  if (devuelto > 0 && monto + interes + CENTAVO < devuelto) return `Ya se devolvieron $${fmt2(devuelto)}: el préstamo no puede quedar en menos.`;
  return null;
}

/** La fila para la base. */
export function filaDelPrestamoDeOficina(form) {
  const lead = v => (String(v).startsWith("proyecto:") ? Number(String(v).slice(9)) : null);
  const conPersona = form.presta === "persona" || form.recibe === "persona";
  // La cuenta es de HCARQ: del lado de una persona no hay ninguna que elegir.
  const cuenta = (lado, id) => (lado !== "persona" && n(id) ? n(id) : null);
  return {
    fecha: form.fecha, monto: r2(form.monto), interes: r2(form.interes),
    presta_lead_id: lead(form.presta), recibe_lead_id: lead(form.recibe),
    presta_central: form.presta === "central", recibe_central: form.recibe === "central",
    persona: conPersona ? limpio(form.persona) : null,
    cuenta_salida_id: cuenta(form.presta, form.cuenta_salida_id), cuenta_entrada_id: cuenta(form.recibe, form.cuenta_entrada_id),
    concepto: limpio(form.concepto) || null, forma_pago: form.forma_pago || null, documento: limpio(form.documento) || null,
    archivo_url: form.archivo_url || null, archivo_nombre: form.archivo_nombre || null,
  };
}
