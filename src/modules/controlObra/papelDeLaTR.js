// QUÉ ES EL PAPEL DE CADA TR.
//
// Hernán, 15/12/2026: «NOVA en control revise y vea qué TR tienen factura y
// cuáles no. Así se cierra el ciclo también con proveedores».
//
// En el control, 384 documentos decían «factura» y solo 23 traían los 49
// dígitos de la autorización: del resto nadie sabía si el papel guardado era
// la factura o el comprobante de la transferencia. Acá NOVA mira el papel y
// dice qué es, y el código decide qué se hace con eso:
//
//   · Con los 49 dígitos, se le pregunta al SRI. Si el SRI tiene ESE
//     comprobante (mismo total que el documento), lo que dice queda en el
//     documento: la clave, la revisión y lo que le faltaba (número, RUC,
//     nombre). Un total distinto no se toca: se avisa que el papel no coincide.
//   · Si NOVA dice que es una transferencia o una proforma, se PROPONE que la
//     TR no tiene factura. Lo confirma una persona con un toque (Hernán, mismo
//     día: «la confirmás con un toque»). Confirmado, el documento cuenta como
//     «a cuenta» (migración 227): pasa a Pendientes de factura y, en
//     Proveedores, a «sin factura».
//
// Nada de esto cambia un monto ni borra nada. Lo que NOVA leyó queda guardado
// con el documento (papel_es, papel_lectura) aunque nadie lo confirme.

import { elSriConfirmaFactura, sriParaElControl, queDijoElSri } from "../compras/sriDelPapel.js";
import { claveLeida } from "../compras/datosDelDocumento.js";
import { FECHA_DEL_PAPEL } from "./fechaDudosa.js";

/** Lo que puede ser un papel. `factura` es la que una persona dijo que sí es. */
export const QUE_ES = {
  factura_electronica: "Factura electrónica",
  factura_fisica: "Factura física",
  factura: "Factura",
  nota_venta: "Nota de venta",
  recibo: "Recibo",
  transferencia: "Comprobante de transferencia",
  proforma: "Proforma o cotización",
  otro: "Otro papel",
};
/** Lo que NOVA puede contestar. */
const LO_QUE_LEE = ["factura_electronica", "factura_fisica", "nota_venta", "recibo", "transferencia", "proforma", "otro"];
/** Con estos, la TR no tiene factura: se propone, y lo confirma una persona. */
export const NO_ES_FACTURA = ["transferencia", "proforma"];

/** Las clases que se revisan: las que dicen cerrar la compra. */
const SE_REVISAN = ["factura", "nota_venta", "recibo"];
/** Ya revisadas en el SRI con su clave: no hace falta volver a leerlas. */
const YA_EN_EL_SRI = ["ok", "aviso", "grave"];
const TOLERANCIA = 0.02;

const n = v => Number(v) || 0;
const plata = v => n(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const lleno = v => !!String(v ?? "").trim();

/**
 * Los documentos de la obra cuyo papel todavía no se revisó: vivos, de una
 * clase que cierra la compra, con papel, y sin una revisión del SRI hecha.
 */
export function papelesPorRevisar(facturas = []) {
  return (facturas || []).filter(f => f && !f.anulada_at && !f.facturada_con_id
    // EL ROL DE PAGOS NO LLEVA FACTURA (Hernán, 16/12/2026: «la mano de obra no
    // lleva factura, el rol de pagos es el comprobante; esto firman los
    // trabajadores»): NOVA no lo revisa.
    && !esDelRol(f)
    && SE_REVISAN.includes(f.clase || "factura")
    && lleno(f.archivo_url)
    && !f.papel_revisado_at && !f.sin_factura_at
    && !YA_EN_EL_SRI.includes(f.sri_estado));
}

/** ¿Es un pago del rol de mano de obra? Su comprobante es el rol firmado, no una factura. */
export const esDelRol = f => f?.origen === "rol";
export const DEL_ROL = "Rol de pagos: es el comprobante de la mano de obra, firmado por los trabajadores. No lleva factura.";

/** Lo que se le pide a NOVA: qué es el papel, y lo que trae. */
export const PEDIDO_QUE_ES = `Eres NOVA. Miras el papel que respalda un gasto de una constructora de Ecuador y dices QUÉ ES. Devuelves SOLO JSON, sin markdown:
{"es":"","clave_acceso":"","numero":"","ruc":"","razon_social":"","fecha":"","total":null,"por_que":""}

"es" es uno de estos:
- "factura_electronica": dice FACTURA y trae el número de autorización o la clave de acceso del SRI, de 49 dígitos. Es el RIDE de una factura electrónica.
- "factura_fisica": dice FACTURA, impresa en talonario, con su número y una autorización corta del SRI (10 dígitos), sin los 49 dígitos.
- "nota_venta": dice NOTA DE VENTA.
- "recibo": un recibo simple, muchas veces escrito a mano.
- "transferencia": un comprobante de transferencia, de depósito o de pago bancario. No es una factura aunque diga el nombre del proveedor y el monto.
- "proforma": una proforma, cotización, presupuesto u orden de compra. Todavía no es una factura.
- "otro": cualquier otra cosa, o un papel que no se puede leer.
Si el papel tiene varias hojas, mirá todas: a veces la factura viene detrás del comprobante de pago. Si alguna hoja es una factura, "es" es esa factura y los datos son los de ella.

"clave_acceso" son los 49 dígitos seguidos del número de autorización o de la clave de acceso, sin espacios. Si no están, o no se leen los 49, "".
"numero" es el número del comprobante, como 001-001-000000123. "ruc" el RUC de quien lo emite. "razon_social" el nombre de quien lo emite. "fecha" en AAAA-MM-DD. ${FECHA_DEL_PAPEL} "total" el valor total del comprobante.
"por_que" es una frase corta que dice qué se ve en el papel. Nunca escribas números de cuenta, cédulas ni teléfonos.`;

/** Lo que contestó NOVA, limpio. */
export function loQueEs(p = {}) {
  const fecha = String(p?.fecha || "").trim();
  // Un número, o un texto como «1150.50». «$1.150,00» no se adivina: se pide un número.
  const crudo = typeof p?.total === "number" ? String(p.total) : String(p?.total ?? "").replace(/[$\s]/g, "");
  const total = /^\d+(\.\d+)?$/.test(crudo) ? Number(crudo) : null;
  return {
    es: LO_QUE_LEE.includes(p?.es) ? p.es : "otro",
    clave: claveLeida(p?.clave_acceso),
    numero: String(p?.numero || "").trim(),
    ruc: String(p?.ruc || "").replace(/\D/g, ""),
    razonSocial: String(p?.razon_social || "").trim(),
    fecha: /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : "",
    total: Number.isFinite(total) && total > 0 ? Math.round(total * 100) / 100 : null,
    porQue: String(p?.por_que || "").trim().slice(0, 200),
  };
}

/**
 * QUÉ SE HACE CON LO QUE SE LEYÓ. Lo decide el código, no NOVA.
 *
 * @param doc    el documento del control
 * @param leido  loQueEs(...)
 * @param sri    lo que contestó preguntarAlSri con la clave leída, o null
 * @returns {
 *   papel        lo que se guarda siempre: papel_es, papel_lectura, papel_revisado_at
 *   alDocumento  lo que el SRI confirma y se escribe en el documento, o null
 *   grave        el SRI no la acepta: sale el aviso de siempre
 *   distinto     por qué el papel no coincide con el documento, o ""
 * }
 */
export function queHacerConElPapel(doc = {}, leido = {}, sri = null, ahora = new Date().toISOString()) {
  const cp = sri?.comprobante || null;
  const confirmada = elSriConfirmaFactura(sri);
  const revisado = YA_EN_EL_SRI.includes(sri?.estado);
  // El total del papel: el del SRI si lo tiene, si no el que leyó NOVA.
  const totalDelPapel = cp && n(cp.importeTotal) > 0 ? n(cp.importeTotal) : leido.total;
  const mismoTotal = totalDelPapel != null && Math.abs(totalDelPapel - n(doc.total)) <= TOLERANCIA;
  const es = confirmada ? "factura_electronica" : leido.es;

  let distinto = "";
  const queDice = cp?.numero || leido.numero;
  if (totalDelPapel != null && !mismoTotal && !NO_ES_FACTURA.includes(es) && es !== "otro") {
    distinto = `El papel es ${articulo(es)}${queDice ? ` ${queDice}` : ""} por $${plata(totalDelPapel)}, y el documento dice $${plata(doc.total)}.`;
  } else if (["recibo", "nota_venta"].includes(es) && (doc.clase || "factura") === "factura") {
    distinto = `El papel es ${articulo(es)}, y el documento dice factura.`;
  }

  // Lo del SRI se escribe en el documento solo si es ESE comprobante.
  let alDocumento = null;
  if (revisado && mismoTotal) {
    alDocumento = { ...sriParaElControl(sri) };
    if (cp?.numero && !lleno(doc.numero_factura)) alDocumento.numero_factura = cp.numero;
    if (cp?.ruc && !lleno(doc.ruc)) alDocumento.ruc = cp.ruc;
    const nombre = sri?.proveedor?.razonSocial || cp?.razonSocial;
    if (nombre && !lleno(doc.razon_social)) alDocumento.razon_social = nombre;
  }

  const q = sri ? queDijoElSri(sri) : null;
  return {
    papel: {
      papel_es: es,
      papel_revisado_at: ahora,
      papel_lectura: {
        nova: leido.es, numero: leido.numero || null, ruc: leido.ruc || null, razon_social: leido.razonSocial || null,
        fecha: leido.fecha || null, total: leido.total, por_que: leido.porQue || null, clave: leido.clave || null,
        sri: sri ? { estado: sri.estado, tono: q.tono, texto: q.texto, numero: cp?.numero || null,
          total: cp && n(cp.importeTotal) > 0 ? n(cp.importeTotal) : null, tipo: cp?.tipo || null } : null,
        distinto: distinto || null,
      },
    },
    alDocumento,
    grave: !!alDocumento && sri?.estado === "grave",
    distinto,
  };
}

const articulo = es => ({
  factura_electronica: "la factura", factura_fisica: "la factura", factura: "la factura", nota_venta: "una nota de venta",
  recibo: "un recibo", transferencia: "una transferencia", proforma: "una proforma", otro: "otro papel",
}[es] || "otro papel");

/**
 * LO QUE SE VE DEL PAPEL EN EL RESUMEN DE TR, o null si nunca se revisó.
 *
 * @returns { clave, tono: ok | aviso | grave | nada, texto }
 *   · clave  pagada_sin_factura (confirmado), no_es_factura (NOVA lo propone),
 *            papel_distinto, o "" si no hay nada que resolver
 */
export function estadoDelPapel(f) {
  if (!f) return null;
  const l = f.papel_lectura || {};
  // Lo que NOVA haya dicho de un rol de pagos no cuenta: no lleva factura.
  if (esDelRol(f)) return f.papel_revisado_at ? { clave: "", tono: "ok", texto: DEL_ROL } : null;
  if (f.sin_factura_at) {
    return { clave: "pagada_sin_factura", tono: "aviso",
      texto: `${QUE_ES[f.papel_es] || "El papel"}: no tiene factura${f.sin_factura_por ? ` · lo confirmó ${f.sin_factura_por}` : ""}` };
  }
  if (!f.papel_revisado_at) return null;
  const es = f.papel_es;
  // DESCARTADO (Hernán, 16/12/2026: «un botón descartar en revisiones que
  // detectamos que NOVA cometió un error, para que ya dé por aceptada»).
  if (l.descartado_at) {
    return { clave: "", tono: "ok", texto: `NOVA se equivocó: lo descartó ${l.descartado_por || "alguien"}, queda como estaba` };
  }
  // Empatada con su factura del archivo del SRI (16/12/2026).
  if (l.en_el_sri) {
    return { clave: "", tono: "ok", texto: `Factura electrónica en el SRI · N° ${l.en_el_sri.numero}${l.en_el_sri.por ? ` · la empató ${l.en_el_sri.por}` : ""}` };
  }
  if (es === "factura") return { clave: "", tono: "ok", texto: `Factura${l.confirmo ? ` · lo dijo ${l.confirmo}` : ""}` };
  if (NO_ES_FACTURA.includes(es)) {
    return { clave: "no_es_factura", tono: "aviso",
      texto: `NOVA: ${articulo(es).replace(/^una? /, "es una ")}, no una factura${l.por_que ? ` (${l.por_que})` : ""}` };
  }
  if (l.distinto) return { clave: "papel_distinto", tono: "aviso", texto: l.distinto };
  if (l.sri?.texto && l.sri.tono !== "nada") return { clave: "", tono: l.sri.tono, texto: `SRI · ${l.sri.texto}` };
  if (es === "factura_electronica") return { clave: "", tono: "nada", texto: "Factura electrónica · no se leyeron los 49 dígitos de su autorización" };
  if (es === "factura_fisica") return { clave: "", tono: "nada", texto: "Factura física · el SRI no revisa las impresas" };
  if (es === "otro") return { clave: "", tono: "nada", texto: `NOVA no supo qué es${l.por_que ? `: ${l.por_que}` : ""}` };
  return { clave: "", tono: "ok", texto: QUE_ES[es] || "Revisado" };
}

/** Lo que se escribe al confirmar o deshacer, para las pruebas y la base. */
export const alConfirmarSinFactura = (quien, ahora = new Date().toISOString()) => ({ sin_factura_at: ahora, sin_factura_por: quien?.name || null });
export const alDeshacerSinFactura = () => ({ sin_factura_at: null, sin_factura_por: null });
export const alDecirQueEsFactura = (f, quien, ahora = new Date().toISOString()) => ({
  papel_es: "factura", sin_factura_at: null, sin_factura_por: null,
  papel_lectura: { ...(f?.papel_lectura || {}), confirmo: quien?.name || null, confirmo_at: ahora },
});
/** «Descartar»: NOVA se equivocó; lo que leyó queda guardado, pero ya no se le pide nada a la TR. */
export const alDescartar = (f, quien, ahora = new Date().toISOString()) => ({
  sin_factura_at: null, sin_factura_por: null,
  papel_lectura: { ...(f?.papel_lectura || {}), descartado_por: quien?.name || null, descartado_at: ahora },
});
/** Lo que NOVA marcó y se puede descartar: lo que pide algo a la TR. */
export const SE_DESCARTA = ["no_es_factura", "papel_distinto"];
/** Un papel nuevo, o el número cambiado a mano: lo revisado ya no vale. */
export const alOlvidarElPapel = () => ({ papel_es: null, papel_lectura: null, papel_revisado_at: null, sin_factura_at: null, sin_factura_por: null });
