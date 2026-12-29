// LAS COTIZACIONES DE LAS ÓRDENES DE COMPRA, COMO RENGLONES DEL CONTRATO
//
// Hernán, 29/12/2026: «en liquidaciones los ítems de las cotizaciones deben
// llenarse como parte del contrato». La cotización que se le aprobó al
// contratista en su orden de compra es lo contratado: no hay que volver a
// tipearla en Liquidaciones.
//
// CUÁLES SON SUS ÓRDENES. La misma regla de sus anticipos (migración 242):
//   · las que están detrás de un anticipo del contrato —también uno elegido a
//     mano, que pudo salir a otro nombre—, y
//   · las ya aprobadas del proyecto que están a su nombre, igual escrito.
//
// QUÉ RENGLONES. Los que se le compran: los de la cotización elegida (o la
// única), sin los que quedaron sin aprobar y con la cantidad que se pidió. Es
// lo mismo que dice la orden en «Qué se compra» (compras/porRenglones.js).
//
// Acá no hay base ni pantalla: solo las cuentas, para poder probarlas.

import { cotizacionDeLaOrden, ordenesDeUnAnticipo, plata } from "./reglas.js";
import { fueraDeAntes, renglonesConElIvaAdentro } from "../compras/porRenglones.js";
import { YA_APROBADAS } from "../compras/categorias.js";

const texto = v => String(v ?? "").trim();
const c2 = v => Math.round((Number(v) || 0) * 100) / 100;
const c4 = v => Math.round((Number(v) || 0) * 10000) / 10000;
const mismo = (a, b) => a != null && b != null && Number(a) === Number(b);

const TILDES = { Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U", Ü: "U", À: "A", È: "E", Ì: "I", Ò: "O", Ù: "U" };
/** El nombre como lo compara la base (liq_nombre_limpio, migración 242): mayúsculas, sin tildes ni signos. */
export const nombreLimpio = t => texto(t).toUpperCase().replace(/[ÁÉÍÓÚÜÀÈÌÒÙ]/g, l => TILDES[l]).replace(/[^A-Z0-9Ñ]+/g, " ").trim();

/**
 * LOS RENGLONES DE UN PAPEL, COMO RENGLONES DEL CONTRATO. Sirve igual para lo
 * que NOVA acaba de leer y para los renglones ya guardados de una cotización.
 *
 * El unitario es el del papel; si el papel no lo trae, su total ÷ la cantidad.
 * Un renglón sin cantidad y con su valor («Pintura de fachada … $800») es un
 * global: va 1 por ese valor, para que el contrato sume lo que dice el papel.
 *
 * @param rubrosObra  los rubros del presupuesto: el rubro que no esté ahí no se
 *   guarda. Con `null` no se comprueba (los de una orden de compra ya son rubros de verdad).
 */
export function rubrosDeLaLectura(items = [], rubrosObra = []) {
  const hay = rubrosObra == null ? null : new Set(rubrosObra.map(r => Number(r.id)));
  return (items || []).map((x, i) => {
    const monto = Number(x.monto) || 0;
    const delPapel = x.unitario != null && Number.isFinite(Number(x.unitario));
    const global = !(Number(x.cantidad) > 0) && monto > 0;
    const cant = global ? 1 : Number(x.cantidad) || 0;
    const unitario = global ? monto : delPapel ? Number(x.unitario) : cant ? c4(monto / cant) : 0;
    const rubro = Number(x.rubro_id ?? x.obra_rubro_id) || null;
    return {
      clave: i, descripcion: texto(x.descripcion), unidad: texto(x.unidad) || null,
      cantidad: cant, precio_unitario: unitario, calculado: !global && !delPapel && !!cant, global, monto,
      obra_rubro_id: rubro && (!hay || hay.has(rubro)) ? rubro : null,
    };
  }).filter(f => f.descripcion);
}

/**
 * Las órdenes de compra de este contrato, la más vieja primero.
 * @returns [{ orden, porAnticipo }]
 */
export function ordenesDelContrato({ contrato = {}, anticipos = [], pagos = [], ordenes = [] } = {}) {
  // De cada pago solo hace falta saber de qué papel del control es.
  const facturas = [...new Set([...pagos.map(p => p.factura_id), ...anticipos.map(a => a.factura_id)].map(Number).filter(Boolean))].map(id => ({ id }));
  const deAnticipos = new Set();
  for (const a of anticipos || []) {
    if (a.descartado_at) continue;
    for (const id of ordenesDeUnAnticipo(a, { pagos, facturas, ordenes })) deAnticipos.add(Number(id));
  }
  const suyo = nombreLimpio(contrato.proveedor_nombre);
  return [...(ordenes || [])].sort((a, b) => Number(a.id) - Number(b.id)).map(orden => {
    if (orden.estado === "anulada") return null;
    const porAnticipo = deAnticipos.has(Number(orden.id));
    const aSuNombre = YA_APROBADAS.includes(orden.estado) && !!suyo && mismo(orden.obra_id, contrato.obra_id)
      && nombreLimpio(orden.proveedor) === suyo;
    return porAnticipo || aSuNombre ? { orden, porAnticipo } : null;
  }).filter(Boolean);
}

/** Los papeles con los que se compró en esas órdenes: de esos hay que leer los renglones. */
export function papelesDeEsasOrdenes(susOrdenes = [], adjuntos = [], nucleo) {
  return susOrdenes.map(({ orden }) => cotizacionDeLaOrden(orden, adjuntos, nucleo).papel?.id).filter(Boolean).map(Number);
}

/**
 * LA LISTA QUE VE EL CONTRATO: cada orden suya con su cotización, qué
 * renglones trae y si ya están en el contrato.
 *
 * @param items   compras_items de esos papeles
 * @param rubros  los renglones del contrato, con `cotizacion_adjunto_id`
 * @returns [{ ordenId, descripcion, porAnticipo, varias?, papel?, otroNombre, leida, renglones, noVan, total, sinPrecio, totalDelPapel, ivaAdentro, descuento, yaEstan }]
 */
export function cotizacionesDelContrato({ contrato = {}, anticipos = [], pagos = [], ordenes = [], adjuntos = [], items = [], rubros = [], nucleo } = {}) {
  const out = [];
  for (const { orden, porAnticipo } of ordenesDelContrato({ contrato, anticipos, pagos, ordenes })) {
    const c = cotizacionDeLaOrden(orden, adjuntos, nucleo);
    const base = { ordenId: Number(orden.id), descripcion: texto(orden.descripcion), porAnticipo };
    if (c.varias) { out.push({ ...base, varias: c.varias, renglones: [] }); continue; }
    if (!c.papel) continue;
    const suyos = (items || []).filter(x => mismo(x.adjunto_id, c.papel.id)).sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0) || Number(a.id) - Number(b.id));
    const fuera = fueraDeAntes(suyos);
    const renglones = rubrosDeLaLectura(suyos.filter(x => !fuera.has(x.id)), null);
    const pie = c.papel.lectura || null;
    out.push({
      ...base,
      papel: { id: Number(c.papel.id), ruta: texto(c.papel.storage_path), nombre: texto(c.papel.nombre) || `Cotización · ODC${orden.id}` },
      otroNombre: c.otroNombre || "",
      leida: suyos.length > 0,
      renglones, noVan: fuera.size,
      total: c2(renglones.reduce((s, f) => s + c2(f.cantidad * f.precio_unitario), 0)),
      // Una cotización que lista lo que hace y pone un solo valor al pie: sus renglones vienen sin precio.
      sinPrecio: renglones.filter(f => !(f.precio_unitario > 0)).length,
      totalDelPapel: Number(pie?.total) > 0 ? c2(pie.total) : Number(c.papel.monto) > 0 ? c2(c.papel.monto) : null,
      ivaAdentro: renglonesConElIvaAdentro(suyos, pie),
      descuento: Math.abs(Number(pie?.descuento) || 0),
      yaEstan: (rubros || []).filter(r => mismo(r.cotizacion_adjunto_id, c.papel.id)).length,
    });
  }
  return out;
}

/** ¿Se puede traer con un toque? Leída, con algo aprobado y todavía sin traer. */
export const sePuedeTraer = c => !!c?.papel && !!c.leida && c.renglones.length > 0 && !c.yaEstan;

/**
 * Las que entran SOLAS al poner el proveedor. La que dice otro nombre no: es
 * la única de su orden, pero puede ser de otro que cotizó.
 */
export const lasQueEntranSolas = (cotizaciones = []) => (cotizaciones || []).filter(c => sePuedeTraer(c) && !c.otroNombre);

/**
 * Las filas que se guardan en el contrato, con de qué cotización vinieron.
 * @param rubrosObra  si se dan, el rubro que ya no está a la vista en el presupuesto (oculto, anulado) no se arrastra
 */
export function filasDelContrato(cotizacion, ultimoOrden = 0, rubrosObra = null) {
  const hay = rubrosObra?.length ? new Set(rubrosObra.map(r => Number(r.id))) : null;
  return (cotizacion?.renglones || []).map((f, i) => ({
    orden: ultimoOrden + 1 + i, descripcion: f.descripcion, unidad: f.unidad, cantidad: f.cantidad, precio_unitario: f.precio_unitario,
    obra_rubro_id: f.obra_rubro_id && (!hay || hay.has(Number(f.obra_rubro_id))) ? f.obra_rubro_id : null,
    cotizacion_adjunto_id: cotizacion.papel.id,
  }));
}

const lista = ns => (ns.length <= 1 ? ns.join("") : `${ns.slice(0, -1).join(", ")} y ${ns[ns.length - 1]}`);

/** Lo que se dice después de traer los renglones de una o más cotizaciones. "" si no se trajo nada. */
export function dichoDeLoTraido(traidas = []) {
  const t = (traidas || []).filter(c => c?.renglones?.length);
  if (!t.length) return "";
  const n = t.reduce((s, c) => s + c.renglones.length, 0);
  const partes = [t.length === 1
    ? `Traje ${n === 1 ? "el renglón" : `los ${n} renglones`} de la cotización de la orden de compra ${t[0].ordenId}.`
    : `Traje ${n} renglones de las cotizaciones de las órdenes de compra ${lista(t.map(c => c.ordenId))}.`,
  `${n === 1 ? "Está" : "Están"} en «Renglones del contrato»: ${n === 1 ? "revisalo" : "revisalos"}, se ${n === 1 ? "corrige" : "corrigen"} ahí.`];
  const conIva = t.filter(c => c.ivaAdentro).map(c => c.ordenId);
  if (conIva.length) partes.push(`Los precios de la ${conIva.length === 1 ? "orden" : "órdenes"} ${lista(conIva)} ya traen el IVA y el contrato va sin IVA: corregilos.`);
  for (const c of t.filter(x => x.descuento > 0)) {
    partes.push(`La cotización de la orden ${c.ordenId} trae un descuento de ${plata(c.descuento)} que no entra en los renglones: si va en el contrato, se baja a mano en los precios.`);
  }
  for (const c of t.filter(x => x.noVan > 0)) {
    partes.push(`De la orden ${c.ordenId} no ${c.noVan === 1 ? "vino un renglón que no se aprobó" : `vinieron ${c.noVan} renglones que no se aprobaron`}.`);
  }
  for (const c of t.filter(x => x.sinPrecio > 0)) {
    partes.push(`De la orden ${c.ordenId} ${c.sinPrecio === 1 ? "un renglón vino" : `${c.sinPrecio} renglones vinieron`} sin precio: su cotización no lo dice por renglón`
      + `${c.sinPrecio === c.renglones.length && c.totalDelPapel ? `, solo un total de ${plata(c.totalDelPapel)}` : ""}. Escribilo en la tabla.`);
  }
  if (t.some(c => c.renglones.some(f => f.global))) partes.push("Donde el papel no dice la cantidad, va 1 por el valor del renglón.");
  return partes.join(" ");
}

/** En qué está cada cotización, dicho en una línea al lado de su orden. */
export function estadoDeLaCotizacion(c) {
  if (!c) return "";
  if (c.varias) return `Tiene ${c.varias} cotizaciones y no dice con cuál se compró: se elige en la orden.`;
  if (c.yaEstan) return c.yaEstan === 1 ? "Un renglón de esta cotización ya está en el contrato." : `${c.yaEstan} renglones de esta cotización ya están en el contrato.`;
  if (!c.leida) return "Sus renglones todavía no se leyeron.";
  if (!c.renglones.length) return "Ninguno de sus renglones quedó aprobado en la orden.";
  const n = c.renglones.length;
  const cuantos = n === 1 ? "1 renglón" : `${n} renglones`;
  return [c.sinPrecio === n
    ? `${cuantos} sin precio: su papel solo dice el total${c.totalDelPapel ? `, ${plata(c.totalDelPapel)}` : ""}`
    : `${cuantos} · ${plata(c.total)}${c.sinPrecio ? ` · ${c.sinPrecio} sin precio` : ""}`,
    c.noVan ? `${c.noVan === 1 ? "1 sin aprobar no viene" : `${c.noVan} sin aprobar no vienen`}` : "",
    c.ivaAdentro ? "sus precios ya traen el IVA" : "",
    c.otroNombre ? `dice otro nombre: «${c.otroNombre}»` : ""].filter(Boolean).join(" · ");
}
