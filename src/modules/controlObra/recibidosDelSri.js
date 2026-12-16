// LAS FACTURAS QUE EL SRI DICE QUE LE EMITIERON A LA EMPRESA, EMPATADAS CON EL
// CONTROL.
//
// Hernán, 16/12/2026: «¿puede verificar si ahí ya estaban las facturas
// electrónicas y empatar?» — «Sí, subir el archivo del SRI».
//
// El archivo es el de «Comprobantes electrónicos recibidos» de SRI en línea.
// Su formato no se adivina columna por columna: cada comprobante trae su clave
// de acceso de 49 dígitos, y la clave ya dice la fecha, el tipo, el RUC de quien
// la emite y el número. Si el archivo trae además el total y el nombre, se
// toman de sus columnas. Acá, solo cuentas: lo que se guarda está en
// recibidosEnLaBase.js.

import { claveValida } from "../compras/sriDelPapel.js";

const TIPOS = { "01": "factura", "03": "liquidacion", "04": "nota_credito", "05": "nota_debito", "06": "guia", "07": "retencion" };
export const NOMBRE_DEL_TIPO = { factura: "Factura", liquidacion: "Liquidación de compra", nota_credito: "Nota de crédito",
  nota_debito: "Nota de débito", guia: "Guía de remisión", retencion: "Retención" };

const n = v => Number(v) || 0;
const digitos = v => String(v ?? "").replace(/\D/g, "");

/** Lo que dice la clave de acceso, sin preguntarle a nadie. null si no es una clave válida. */
export function deLaClave(clave) {
  const c = digitos(clave);
  if (c.length !== 49 || !claveValida(c)) return null;
  return {
    clave: c,
    fecha: `${c.slice(4, 8)}-${c.slice(2, 4)}-${c.slice(0, 2)}`,
    tipo: TIPOS[c.slice(8, 10)] || "otro",
    ruc: c.slice(10, 23),
    numero: `${c.slice(24, 27)}-${c.slice(27, 30)}-${c.slice(30, 39)}`,
  };
}

/** «1.150,00», «1150.00», «$ 1,150.00» → 1150. null si no es un número. */
export function plataDe(v) {
  let t = String(v ?? "").replace(/[^\d.,-]/g, "");
  if (!/\d/.test(t)) return null;
  const coma = t.lastIndexOf(","), punto = t.lastIndexOf(".");
  if (coma > punto) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  const x = Number(t);
  return Number.isFinite(x) ? Math.round(x * 100) / 100 : null;
}

/** «10/12/2026» → «2026-12-10». */
const fechaDe = v => {
  const m = String(v ?? "").match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const iso = String(v ?? "").match(/(\d{4})-(\d{2})-(\d{2})/);
  return iso ? iso[0] : "";
};

const COLUMNAS = {
  clave: /clave.?(de.?)?acceso/i,
  razonSocial: /raz[oó]n.?social/i,
  total: /importe.?total|valor.?total|^\s*total\s*$/i,
  ruc: /ruc.?emisor|^\s*ruc\s*$/i,
  fecha: /fecha.?(de.?)?emisi[oó]n/i,
};

/**
 * Lee el archivo del SRI (el texto: el .txt tal cual, o una hoja de Excel
 * pasada a texto con tabuladores).
 *
 * @returns { filas: [{ clave, tipo, numero, ruc, razonSocial, fecha, total }], sinTotal, malas }
 */
export function leerArchivoDelSri(texto = "") {
  const lineas = String(texto).replace(/^﻿/, "").split(/\r?\n/);
  // La fila de títulos: la que nombra la clave de acceso.
  const iTitulos = lineas.findIndex(l => COLUMNAS.clave.test(l));
  let sep = "\t", col = null, ancho = 0;
  if (iTitulos >= 0) {
    const t = lineas[iTitulos];
    sep = ["\t", ";", "|", ","].map(s => [s, t.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const titulos = t.split(sep);
    ancho = titulos.length;
    col = Object.fromEntries(Object.entries(COLUMNAS).map(([k, re]) => [k, titulos.findIndex(x => re.test(x))]));
  }
  const filas = new Map();
  let malas = 0;
  const desde = iTitulos >= 0 ? iTitulos + 1 : 0;
  for (let i = desde; i < lineas.length; i += 1) {
    let linea = lineas[i];
    if (!linea.trim()) continue;
    let partes = col ? linea.split(sep) : [];
    // Un comprobante partido en dos renglones: se junta con el que sigue.
    if (col && partes.length < ancho && i + 1 < lineas.length && !/\d{49}/.test(lineas[i + 1])) {
      linea = `${linea}${sep}${lineas[i + 1]}`;
      partes = linea.split(sep);
      i += 1;
    }
    const enColumna = col && col.clave >= 0 ? digitos(partes[col.clave]) : "";
    const claves = enColumna.length === 49 ? [enColumna] : (linea.match(/(?<!\d)\d{49}(?!\d)/g) || []);
    if (!claves.length) continue;
    for (const c of claves) {
      const d = deLaClave(c);
      if (!d) { malas += 1; continue; }
      const de = k => (col && col[k] >= 0 ? partes[col[k]] : "");
      // Sin columnas, el total es el último monto con decimales del renglón.
      const sueltos = col ? [] : (linea.replace(c, " ").match(/\d[\d.,]*[.,]\d{2}(?!\d)/g) || []);
      const total = col && col.total >= 0 ? plataDe(de("total")) : sueltos.length ? plataDe(sueltos[sueltos.length - 1]) : null;
      filas.set(d.clave, {
        clave: d.clave, tipo: d.tipo, numero: d.numero,
        ruc: digitos(de("ruc")).length === 13 ? digitos(de("ruc")) : d.ruc,
        razonSocial: String(de("razonSocial") || "").trim(),
        fecha: fechaDe(de("fecha")) || d.fecha,
        total,
      });
    }
  }
  const lista = [...filas.values()];
  return { filas: lista, sinTotal: lista.filter(f => f.total == null).length, malas };
}

/** El número del comprobante, para comparar: «1-1-123» y «001-001-000000123» son el mismo. */
export function numeroComparable(v) {
  const s = String(v ?? "");
  const m = s.match(/(\d{1,3})\D+(\d{1,3})\D+(\d{1,9})/);
  if (m) return `${n(m[1])}-${n(m[2])}-${n(m[3])}`;
  const d = digitos(s);
  return d.length === 15 ? `${n(d.slice(0, 3))}-${n(d.slice(3, 6))}-${n(d.slice(6))}` : "";
}

const TOLERANCIA = 0.02;
const DIAS = 60;
const diasEntre = (a, b) => Math.abs((new Date(a) - new Date(b)) / 86400000);

/**
 * EMPATAR UN DOCUMENTO DEL CONTROL CON EL SRI.
 *
 * · `en_sri`: la misma clave, o el mismo RUC y número, con el mismo total.
 * · `otro_total`: es esa factura, pero el SRI dice otro total.
 * · `posible`: el documento no tiene número (una proforma pagada, una
 *   transferencia) y en el SRI hay UNA sola factura de ese RUC por el mismo
 *   total, cerca de la fecha. Lo confirma una persona.
 *
 * @returns { estado, recibido } o null
 */
export function empatar(doc, porClave, porRuc) {
  if (!doc || doc.anulada_at) return null;
  const clave = digitos(doc.clave_acceso);
  const ruc = digitos(doc.ruc);
  const num = numeroComparable(doc.numero_factura);
  const esa = (clave.length === 49 && porClave.get(clave))
    || (ruc && num ? (porRuc.get(ruc) || []).find(r => numeroComparable(r.numero) === num) : null);
  if (esa) {
    const mismo = esa.total == null || Math.abs(n(esa.total) - n(doc.total)) <= TOLERANCIA;
    return { estado: mismo ? "en_sri" : "otro_total", recibido: esa };
  }
  if (!ruc || num || clave.length === 49) return null;
  const candidatas = (porRuc.get(ruc) || []).filter(r => r.tipo === "factura" && r.total != null
    && Math.abs(n(r.total) - n(doc.total)) <= TOLERANCIA && (!doc.fecha || !r.fecha || diasEntre(doc.fecha, r.fecha) <= DIAS));
  return candidatas.length === 1 ? { estado: "posible", recibido: candidatas[0] } : null;
}

/** Los recibidos, listos para buscar. */
export function indices(recibidos = []) {
  const porClave = new Map(), porRuc = new Map();
  for (const r of recibidos) {
    porClave.set(r.clave, r);
    if (!porRuc.has(r.ruc)) porRuc.set(r.ruc, []);
    porRuc.get(r.ruc).push(r);
  }
  return { porClave, porRuc };
}

/** Cada documento del control con lo que dice el SRI: { facturaId: { estado, recibido } }. */
export function empatarTodos(docs = [], recibidos = []) {
  const { porClave, porRuc } = indices(recibidos);
  const out = {};
  for (const d of docs) {
    const e = empatar(d, porClave, porRuc);
    if (e) out[d.id] = e;
  }
  return out;
}

/**
 * Lo que está en el SRI y en ningún control de obra: lo que falta cargar, o
 * gastos de la oficina. Solo facturas, liquidaciones y notas: las retenciones
 * y las guías no son gasto.
 */
export function sinCargar(recibidos = [], todosLosDocs = []) {
  const claves = new Set(), rucNum = new Set();
  for (const d of todosLosDocs) {
    if (d.anulada_at) continue;
    const c = digitos(d.clave_acceso);
    if (c.length === 49) claves.add(c);
    const num = numeroComparable(d.numero_factura);
    if (digitos(d.ruc) && num) rucNum.add(`${digitos(d.ruc)}|${num}`);
  }
  return recibidos
    .filter(r => !["retencion", "guia"].includes(r.tipo))
    .filter(r => !claves.has(r.clave) && !rucNum.has(`${r.ruc}|${numeroComparable(r.numero)}`))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
}

/** Lo que se le escribe al documento al decir «es esta»: lo que el SRI sabe y el documento no. */
export function alUsarLaDelSri(doc = {}, r = {}, quien = null, ahora = new Date().toISOString()) {
  const lleno = v => !!String(v ?? "").trim();
  return {
    numero_factura: r.numero, clave_acceso: r.clave,
    ...(lleno(doc.ruc) ? {} : { ruc: r.ruc }),
    ...(lleno(doc.razon_social) || !lleno(r.razonSocial) ? {} : { razon_social: r.razonSocial }),
    // Ya tiene su factura: deja de estar «sin factura», y NOVA no la propone así.
    sin_factura_at: null, sin_factura_por: null,
    papel_es: "factura_electronica", papel_revisado_at: doc.papel_revisado_at || ahora,
    papel_lectura: { ...(doc.papel_lectura || {}), en_el_sri: { numero: r.numero, clave: r.clave, total: r.total ?? null, por: quien?.name || null, at: ahora } },
  };
}
