// EL SRI, DESDE LA ORDEN DE COMPRA.
//
// Hernán, 15/12/2026: «En órdenes de compra, al subir un documento puede ser
// proforma o cotización: revisa qué es. Primero, si es factura dice FACTURA y
// puedes revisar en el SRI qué es, ya que tiene un número. Tienes la capacidad
// de conectarte al SRI desde Control».
//
// La conexión es la misma del control (api/_sri.js, por /api/nova): el catastro
// del RUC y la autorización del comprobante. Acá está lo que hace falta para
// usarla desde la orden: leer los 49 dígitos, preguntar, y decir en una línea
// qué contestó.
//
// Lo que contesta el SRI manda sobre lo que se leyó del papel: el XML autorizado
// es el documento legal, el papel es una copia impresa.

const soloDigitos = v => String(v ?? "").replace(/\D/g, "");
const plata = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Los dos dígitos del tipo de comprobante, en la posición 9 y 10 de la clave.
const TIPOS = {
  "01": "factura", "03": "liquidación de compra", "04": "nota de crédito",
  "05": "nota de débito", "06": "guía de remisión", "07": "comprobante de retención",
};

/**
 * ¿Los 49 dígitos están bien leídos? El último es un dígito verificador
 * (módulo 11, pesos 2 a 7 de derecha a izquierda): si no cuadra, NOVA leyó mal
 * alguno, y preguntarle al SRI con eso es recibir un «no existe» que no es
 * cierto.
 */
export function claveValida(clave) {
  const c = soloDigitos(clave);
  if (c.length !== 49) return false;
  let suma = 0;
  for (let i = 47, peso = 2; i >= 0; i -= 1) {
    suma += Number(c[i]) * peso;
    peso = peso === 7 ? 2 : peso + 1;
  }
  const resto = 11 - (suma % 11);
  const digito = resto === 11 ? 0 : resto === 10 ? 1 : resto;
  return digito === Number(c[48]);
}

/**
 * Lo que dicen los 49 dígitos por sí solos, sin preguntarle a nadie: la fecha,
 * el tipo de comprobante, el RUC de quien lo emite y su número.
 *
 * @returns { clave, fecha, tipo, ruc, numero } o null si no son 49 dígitos
 */
export function leerLaClave(clave) {
  const c = soloDigitos(clave);
  if (c.length !== 49) return null;
  return {
    clave: c,
    fecha: `${c.slice(4, 8)}-${c.slice(2, 4)}-${c.slice(0, 2)}`,
    tipo: TIPOS[c.slice(8, 10)] || "comprobante",
    ruc: c.slice(10, 23),
    numero: `${c.slice(24, 27)}-${c.slice(27, 30)}-${c.slice(30, 39)}`,
  };
}

/**
 * ¿El SRI dice que este papel es una factura autorizada? Es lo único que la
 * marca sola como factura: NOVA puede creer que un papel dice FACTURA, el SRI
 * lo sabe.
 */
export const elSriConfirmaFactura = r => !!r?.comprobante && r.comprobante.tipo === "factura"
  && String(r.autorizacion?.estado || "").toUpperCase() === "AUTORIZADO";

/**
 * Preguntarle al SRI por un papel: con la clave, el comprobante y el
 * proveedor; con el RUC solo, quién es el proveedor.
 *
 * Nunca falla: si el SRI no contesta, se devuelve eso, para decirlo en la fila
 * y poder volver a preguntar. Las páginas del SRI se caen seguido.
 *
 * @param montos  { iva } como se leyó: vale para los negocios populares
 * @returns { estado, hallazgos, proveedor, comprobante, autorizacion, clave, revisado_at }
 */
export async function preguntarAlSri({ clave, ruc, montos } = {}, { pedir = fetch } = {}) {
  const c = soloDigitos(clave);
  const r = soloDigitos(ruc);
  const ahora = new Date().toISOString();
  // UN NÚMERO MAL LEÍDO NO SE MANDA. El SRI contestaría «no existe» y eso se
  // leería como una factura falsa, cuando lo que falló fue la lectura.
  if (c.length === 49 && !claveValida(c)) {
    return { estado: "sin_clave", clave: null, revisado_at: ahora, hallazgos: [{ nivel: "aviso", regla: "clave",
      dice: "Los 49 dígitos que se leyeron del papel no cuadran: el último no corresponde a los demás, así que alguno se leyó mal.",
      hacer: "Copiá el NÚMERO DE AUTORIZACIÓN del papel, debajo del código de barras, y volvé a revisar." }] };
  }
  if (c.length !== 49 && r.length !== 13) {
    return { estado: "sin_clave", clave: null, revisado_at: ahora, hallazgos: [{ nivel: "aviso", regla: "clave",
      dice: "No se leyó el número de autorización de 49 dígitos ni el RUC, así que no se le preguntó al SRI.",
      hacer: "Una proforma no lo tiene. Si es una factura, está debajo del código de barras, como NÚMERO DE AUTORIZACIÓN." }] };
  }
  try {
    const res = await pedir("/api/nova", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sri: { clave: c.length === 49 ? c : "", ruc: r, montos: montos || {} } }),
    });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d || d.error) {
      return { estado: "sin_respuesta", clave: c.length === 49 ? c : null, revisado_at: ahora, hallazgos: [{ nivel: "aviso", regla: "sri",
        dice: d?.error || "El SRI no contestó la consulta.", hacer: "Probá de nuevo en un rato." }] };
    }
    return { ...d, clave: c.length === 49 ? c : null, hallazgos: d.hallazgos || [], revisado_at: ahora };
  } catch (e) {
    return { estado: "sin_respuesta", clave: c.length === 49 ? c : null, revisado_at: ahora, hallazgos: [{ nivel: "aviso", regla: "sri",
      dice: "No se pudo consultar al SRI: " + (e?.message || "sin conexión"), hacer: "Probá de nuevo en un rato." }] };
  }
}

/**
 * Lo que se guarda con el papel de la orden (migración 226): los hallazgos y
 * lo que el SRI tiene del comprobante, que es lo que se muestra en la fila.
 */
export function sriParaElPapel(r) {
  if (!r) return null;
  const cp = r.comprobante;
  return {
    clave_acceso: r.clave || null,
    sri_estado: r.estado || null,
    sri_hallazgos: {
      hallazgos: r.hallazgos || [],
      comprobante: cp ? { tipo: cp.tipo, numero: cp.numero || null, ruc: cp.ruc || null, razonSocial: cp.razonSocial || null,
        fechaEmision: cp.fechaEmision || null, importeTotal: Number(cp.importeTotal) || 0 } : null,
      autorizacion: r.autorizacion ? { estado: r.autorizacion.estado || null, fechaAutorizacion: r.autorizacion.fechaAutorizacion || null } : null,
      proveedor: r.proveedor ? { numeroRuc: r.proveedor.numeroRuc || null, razonSocial: r.proveedor.razonSocial || null } : null,
    },
    sri_revisado_at: r.revisado_at || new Date().toISOString(),
  };
}

/** Lo guardado en el papel, de vuelta a la forma en que lo contesta el SRI. */
export function sriDelPapel(papel) {
  if (!papel?.sri_estado) return null;
  const h = papel.sri_hallazgos || {};
  return {
    estado: papel.sri_estado, clave: papel.clave_acceso || null, revisado_at: papel.sri_revisado_at || null,
    hallazgos: Array.isArray(h) ? h : h.hallazgos || [],
    comprobante: h.comprobante || null, autorizacion: h.autorizacion || null, proveedor: h.proveedor || null,
  };
}

/**
 * Lo que se guarda con la factura del control (migración 113): ahí
 * `sri_hallazgos` es solo la lista, como la guarda el control.
 */
export function sriParaElControl(r) {
  if (!r?.estado) return {};
  return {
    clave_acceso: r.clave || null,
    sri_estado: r.estado,
    sri_hallazgos: r.hallazgos?.length ? r.hallazgos : null,
    sri_revisado_at: r.revisado_at || new Date().toISOString(),
  };
}

/**
 * Lo que dijo el SRI, en una línea, para la fila del papel.
 *
 * @returns { tono: "ok" | "aviso" | "grave" | "nada", texto, detalle: [..] }
 */
export function queDijoElSri(r) {
  if (!r?.estado) return { tono: "nada", texto: "", detalle: [] };
  const graves = (r.hallazgos || []).filter(h => h.nivel === "grave");
  const avisos = (r.hallazgos || []).filter(h => h.nivel !== "grave");
  const cp = r.comprobante;
  const deQuien = cp?.razonSocial || r.proveedor?.razonSocial || "";
  const tipo = cp?.tipo ? cp.tipo.charAt(0).toUpperCase() + cp.tipo.slice(1) : "Comprobante";
  if (r.estado === "sin_respuesta") return { tono: "aviso", texto: "El SRI no contestó: se puede volver a preguntar.", detalle: avisos.map(h => h.dice) };
  if (r.estado === "sin_clave") return { tono: "nada", texto: avisos[0]?.dice || "", detalle: [] };
  if (graves.length) {
    return { tono: "grave", texto: `${cp ? `${tipo} ${cp.numero || ""}`.trim() : "El SRI"}: ${graves[0].dice}`,
      detalle: [...graves.slice(1), ...avisos].map(h => h.dice) };
  }
  if (cp) {
    const autorizada = String(r.autorizacion?.estado || "").toUpperCase() === "AUTORIZADO";
    const texto = `${tipo} ${cp.numero || ""} · ${autorizada ? "autorizada por el SRI" : `el SRI dice ${String(r.autorizacion?.estado || "sin autorizar").toLowerCase()}`}`
      + `${deQuien ? ` · ${deQuien}` : ""}${cp.importeTotal ? ` · $${plata(cp.importeTotal)}` : ""}`;
    return { tono: avisos.length || !autorizada ? "aviso" : "ok", texto: texto.replace(/\s+·/g, " ·").trim(), detalle: avisos.map(h => h.dice) };
  }
  // Solo el RUC: se sabe quién es, no se revisó el comprobante.
  return { tono: "aviso", texto: `${deQuien ? `${deQuien} · ` : ""}el SRI no revisó el comprobante: falta el número de autorización.`,
    detalle: avisos.filter(h => h.regla !== "clave").map(h => h.dice) };
}

/**
 * Lo que el SRI tiene del comprobante, con los nombres de la orden: el
 * proveedor (el nombre legal del catastro), el RUC, el número, la fecha y el
 * total. Es lo que manda sobre lo leído del papel. Null si el SRI no confirmó
 * que es una factura autorizada.
 */
export function datosDelSri(r) {
  if (!elSriConfirmaFactura(r)) return null;
  const cp = r.comprobante;
  const m = String(cp.fechaEmision || "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return {
    proveedor: r.proveedor?.razonSocial || cp.razonSocial || "",
    ruc: cp.ruc || r.proveedor?.numeroRuc || "",
    numero: cp.numero || "",
    fecha: m ? `${m[3]}-${m[2]}-${m[1]}` : "",
    total: Number(cp.importeTotal) > 0 ? Math.round(Number(cp.importeTotal) * 100) / 100 : null,
  };
}
