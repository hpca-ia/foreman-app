// VARIAS COTIZACIONES CONTRA EL CONTRATO, CADA UNA IDENTIFICADA.
//
// Hernán, 16/12/2026: «quiero poder subir más y que estén identificadas en la
// comparación, para comparar contra el presupuesto varias cotizaciones de
// distintos ítems y mismo capítulo».
//
// La primera cotización de un análisis vive en sus columnas de siempre; las que
// se agregan después, en `papeles` (migración 234), con su número. Cada
// diferencia dice de cuál salió (`papel`: vacío o 1 es la primera). Acá, solo
// cuentas: lo que se guarda está en analisisDeDiferencias.js.

const n = v => Number(v) || 0;

/** Las cotizaciones de un análisis contra el contrato, la primera incluida, en orden. */
export function cotizacionesDelAnalisis(a = {}) {
  if (!a || a.modo === "proformas" || a.modo === "cotizaciones") return [];
  const primera = {
    n: 1, proveedor: a.proveedor || "", archivo_path: a.archivo_path || null,
    archivo_nombre: a.archivo_nombre || a.titulo || "", fecha: a.fecha_cotizacion || null,
    descuento: n(a.descuento), items: Array.isArray(a.items) ? a.items : [],
  };
  const otras = (Array.isArray(a.papeles) ? a.papeles : [])
    .filter(p => p && n(p.n) > 1)
    .map(p => ({ ...p, n: n(p.n), descuento: n(p.descuento), items: Array.isArray(p.items) ? p.items : [] }))
    .sort((x, y) => x.n - y.n);
  return [primera, ...otras];
}

/** ¿Tiene más de una? Recién ahí vale la pena marcar cada renglón. */
export const tieneVarias = a => cotizacionesDelAnalisis(a).length > 1;

/** De qué cotización es una diferencia. Lo guardado antes de la 234 es de la primera. */
export const papelDeLaLinea = l => n(l?.papel) || 1;

/** El número de la cotización que se agrega ahora. */
export const laProxima = a => Math.max(1, ...cotizacionesDelAnalisis(a).map(c => c.n)) + 1;

/** «C2 · Ferretería» — cómo se la nombra en la comparación. */
export function marcaDe(c) {
  if (!c) return "";
  const quien = String(c.proveedor || "").trim() || String(c.archivo_nombre || "").replace(/\.[a-z0-9]+$/i, "") || "sin nombre";
  return `C${c.n} · ${quien}`;
}

/** Lo que suma lo leído de una cotización, sin IVA, como está en el papel. */
export const sumaDe = c => Math.round((c?.items || []).reduce((t, it) => t + n(it.monto), 0) * 100) / 100;

/** Los proveedores, sin repetir: «A», «A y B», «A, B y C». */
export function proveedoresDe(a) {
  const nombres = [...new Set(cotizacionesDelAnalisis(a).map(c => String(c.proveedor || "").trim()).filter(Boolean))];
  if (nombres.length <= 1) return nombres[0] || a?.proveedor || "";
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/**
 * El análisis como lo ve la orden de cambio y el PDF: con todos sus
 * proveedores y todos sus papeles nombrados. Con una sola cotización, el mismo.
 */
export function comoUnoSolo(a) {
  const cs = cotizacionesDelAnalisis(a);
  if (cs.length <= 1) return a;
  return {
    ...a,
    proveedor: proveedoresDe(a),
    archivo_nombre: cs.map(c => `${marcaDe(c)}${c.archivo_nombre ? ` (${c.archivo_nombre})` : ""}`).join(" · "),
    descuento: cs.reduce((t, c) => t + c.descuento, 0),
  };
}
