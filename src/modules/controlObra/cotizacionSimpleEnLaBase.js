import { supabase } from "../../lib/supabase";
import { siguienteNumero, hoy, conSusLineas, paraLaOrdenDeCambio, codigoDe, estiloDelPdf, tieneCosto, porQueNoVa, rutaDelAnexo, rutaDelPdf, TOPE_EN_EL_PEDIDO } from "./cotizacionSimple.js";
import { leerPredeterminados } from "../presupuestos/datosExportacion";
import { listarLogos } from "../../lib/logos";
import { loadFromStorage } from "../../lib/storage";
import { crearOrden, agregarLinea, borrarOrden, codigoDe as codigoDeLaOrden } from "./ordenesDeCambio";

// La cotización simple, en la base (migración 244). Las reglas están en
// cotizacionSimple.js; acá solo se lee y se guarda.

export const SIN_244 = "Falta correr la migración 244 en Supabase para usar las cotizaciones simples.";
const falta = e => /relation|does not exist|schema cache|could not find the table/i.test(e?.message || "");
const decir = e => (falta(e) ? SIN_244 : e?.message || "No se pudo guardar.");

// Los anexos y el costo de cada línea son de la 249. Sin ella la cotización se
// lee y se manda como antes; lo nuevo dice qué falta en vez de romper la lista.
export const SIN_249 = "Falta correr la migración 249 en Supabase para los anexos y el costo de la cotización.";
const sinCosto = e => /costo_unitario/i.test(e?.message || "");

const CAMPOS = "id,obra_id,numero,titulo,para_quien,para_correo,fecha,validez_dias,iva_pct,nota,estado,enviada_at,enviada_a,resuelta_at,resuelta_nombre,resuelta_nota,orden_cambio_id,created_nombre,created_at";
const SIN_EL_COSTO = "id,cotizacion_id,orden,descripcion,unidad,cantidad,precio_unitario";
const DE_LA_LINEA = `${SIN_EL_COSTO},costo_unitario`;
const DEL_ANEXO = "id,cotizacion_id,orden,storage_path,nombre,descripcion,autor_nombre,created_at";

/** Las cotizaciones del proyecto, con sus líneas. `sinTabla` si falta la 244. */
export async function cargarCotizaciones(obraId) {
  const { data, error } = await supabase.from("cotizaciones_simples").select(CAMPOS).eq("obra_id", obraId).order("numero", { ascending: false });
  if (error) return falta(error) ? { cotizaciones: [], sinTabla: true } : { cotizaciones: [], error: error.message };
  const ids = (data || []).map(c => c.id);
  if (!ids.length) return { cotizaciones: [] };
  const leer = campos => supabase.from("cotizacion_simple_lineas").select(campos).in("cotizacion_id", ids).order("orden").order("id");
  let { data: lineas, error: e2 } = await leer(DE_LA_LINEA);
  let sin249 = false;
  if (e2 && sinCosto(e2)) { sin249 = true; ({ data: lineas, error: e2 } = await leer(SIN_EL_COSTO)); }
  if (e2) return { cotizaciones: [], error: e2.message };
  const { data: anexos, error: e3 } = await supabase.from("cotizacion_simple_anexos").select(DEL_ANEXO).in("cotizacion_id", ids).order("orden").order("id");
  if (e3 && !falta(e3)) return { cotizaciones: [], error: e3.message };
  if (e3) sin249 = true;
  const de = new Map();
  for (const a of anexos || []) { const k = Number(a.cotizacion_id); if (!de.has(k)) de.set(k, []); de.get(k).push(a); }
  return { cotizaciones: conSusLineas(data, lineas || []).map(c => ({ ...c, anexos: de.get(Number(c.id)) || [] })), ...(sin249 ? { sin249: true } : {}) };
}

/** Una nueva, en borrador y vacía. Si otro tomó el número en el mismo momento, prueba con el que sigue. */
export async function crearCotizacion(obraId, { ivaPct = 15, quien = null } = {}) {
  for (let intento = 0; intento < 3; intento++) {
    const { data: existentes, error: e0 } = await supabase.from("cotizaciones_simples").select("numero").eq("obra_id", obraId);
    if (e0) return { error: decir(e0) };
    const { data, error } = await supabase.from("cotizaciones_simples").insert({
      obra_id: obraId, numero: siguienteNumero(existentes || []) + intento, fecha: hoy(), iva_pct: Number(ivaPct) >= 0 ? Number(ivaPct) : 15,
      created_by: quien?.id ?? null, created_nombre: quien?.name || null,
    }).select(CAMPOS).single();
    if (!error) return { cotizacion: { ...data, lineas: [], anexos: [] } };
    if (!/duplicate|unique/i.test(error.message || "")) return { error: decir(error) };
  }
  return { error: "No se pudo tomar un número para la cotización. Probá de nuevo." };
}

const PROPIOS = ["titulo", "para_quien", "para_correo", "fecha", "validez_dias", "iva_pct", "nota"];
/** Guarda lo que se escribió en una casilla. Solo los campos que se escriben a mano. */
export async function guardarCotizacion(id, campos) {
  const limpio = Object.fromEntries(Object.entries(campos || {}).filter(([k]) => PROPIOS.includes(k)));
  if (!Object.keys(limpio).length) return {};
  const { error } = await supabase.from("cotizaciones_simples").update(limpio).eq("id", id);
  return error ? { error: decir(error) } : {};
}

export async function agregarLineaDeCotizacion(cotizacionId, linea, orden = 0) {
  // El costo va solo si se escribió: vacío es «no se sabe», no cero.
  const conCosto = tieneCosto(linea);
  const { data, error } = await supabase.from("cotizacion_simple_lineas").insert({
    cotizacion_id: cotizacionId, orden, descripcion: String(linea.descripcion || "").trim(), unidad: linea.unidad || null,
    cantidad: linea.cantidad == null || linea.cantidad === "" ? 1 : Number(linea.cantidad) || 0, precio_unitario: Number(linea.precio_unitario) || 0,
    ...(conCosto ? { costo_unitario: Math.max(0, Number(linea.costo_unitario) || 0) } : {}),
  }).select(conCosto ? DE_LA_LINEA : SIN_EL_COSTO).single();
  if (error) return { error: sinCosto(error) ? SIN_249 : decir(error) };
  return { linea: data };
}

const DE_LINEA = ["descripcion", "unidad", "cantidad", "precio_unitario", "orden", "costo_unitario"];
export async function guardarLineaDeCotizacion(id, campos) {
  const limpio = Object.fromEntries(Object.entries(campos || {}).filter(([k]) => DE_LINEA.includes(k)));
  // Vacío borra el costo: «no sé lo que cuesta» no es lo mismo que cero.
  if ("costo_unitario" in limpio) limpio.costo_unitario = tieneCosto(limpio) ? Math.max(0, Number(limpio.costo_unitario) || 0) : null;
  const { error } = await supabase.from("cotizacion_simple_lineas").update(limpio).eq("id", id);
  if (error) return { error: "costo_unitario" in limpio && sinCosto(error) ? SIN_249 : decir(error) };
  return {};
}

export async function borrarLineaDeCotizacion(id) {
  const { error } = await supabase.from("cotizacion_simple_lineas").delete().eq("id", id);
  return error ? { error: decir(error) } : {};
}

/** Solo un borrador que nunca salió (la regla está en quePuede). Sus anexos se van con ella, también del depósito. */
export async function borrarCotizacion(id) {
  const { data: anexos } = await supabase.from("cotizacion_simple_anexos").select("storage_path").eq("cotizacion_id", id);
  const { data, error } = await supabase.from("cotizaciones_simples").delete().eq("id", id).eq("estado", "borrador").is("enviada_at", null).select("id");
  if (error) return { error: decir(error) };
  // Los archivos, recién cuando la cotización de verdad se borró.
  const rutas = (anexos || []).map(a => a.storage_path).filter(Boolean);
  if (data?.length && rutas.length) await supabase.storage.from("task-files").remove(rutas);
  return {};
}

// ─────────── Los anexos: la foto referencial o el plano ───────────

/** Sube un anexo y lo anota. Si no se pudo anotar, el archivo no queda suelto en el depósito. */
export async function subirAnexoDeCotizacion(c, archivo, quien = null, orden = 0) {
  const noVa = porQueNoVa(archivo);
  if (noVa) return { error: noVa };
  const ruta = rutaDelAnexo(c, archivo);
  const deposito = supabase.storage.from("task-files");
  const { error } = await deposito.upload(ruta, archivo, { contentType: archivo.type || undefined, upsert: false });
  if (error) return { error: `No se pudo subir «${archivo.name}»: ${error.message || "sin conexión"}` };
  const { data, error: e2 } = await supabase.from("cotizacion_simple_anexos").insert({
    cotizacion_id: c.id, orden, storage_path: ruta, nombre: String(archivo.name || "").slice(0, 120) || null,
    autor_id: quien?.id ?? null, autor_nombre: quien?.name || null,
  }).select(DEL_ANEXO).single();
  if (e2) { await deposito.remove([ruta]); return { error: falta(e2) ? SIN_249 : e2.message || "No se pudo guardar el anexo." }; }
  return { anexo: data };
}

/** Qué es ese anexo: sale como título de su hoja en el PDF. */
export async function guardarAnexoDeCotizacion(id, descripcion) {
  const { error } = await supabase.from("cotizacion_simple_anexos").update({ descripcion: String(descripcion || "").trim().slice(0, 160) || null }).eq("id", id);
  return error ? { error: falta(error) ? SIN_249 : error.message } : {};
}

export async function quitarAnexoDeCotizacion(a) {
  const { error } = await supabase.from("cotizacion_simple_anexos").delete().eq("id", a.id);
  if (error) return { error: falta(error) ? SIN_249 : error.message };
  if (a.storage_path) await supabase.storage.from("task-files").remove([a.storage_path]);
  return {};
}

/** Enlaces de una hora para verlos en pantalla y para pegarlos en el PDF: el depósito es privado. */
export async function enlacesDeAnexos(anexos = []) {
  const con = anexos.filter(a => a.storage_path);
  if (!con.length) return {};
  const { data } = await supabase.storage.from("task-files").createSignedUrls(con.map(a => a.storage_path), 3600);
  const mapa = {};
  (data || []).forEach((x, i) => { if (x?.signedUrl) mapa[con[i].id] = x.signedUrl; });
  return mapa;
}

/** Queda anotado que salió, y por dónde. Una que ya tiene respuesta no vuelve a «enviada». */
export async function anotarEnvio(id, aQuien) {
  const { error } = await supabase.from("cotizaciones_simples")
    .update({ estado: "enviada", enviada_at: new Date().toISOString(), enviada_a: String(aQuien || "").slice(0, 200) || null })
    .eq("id", id).in("estado", ["borrador", "enviada"]);
  return error ? { error: decir(error) } : {};
}

/** La respuesta del cliente, anotada a mano: quién la anotó, cuándo y qué dijo. */
export async function anotarRespuesta(id, aprobo, { quien = null, nota = "" } = {}) {
  const { error } = await supabase.from("cotizaciones_simples").update({
    estado: aprobo ? "aprobada" : "no_aprobada", resuelta_at: new Date().toISOString(),
    resuelta_nombre: quien?.name || null, resuelta_nota: String(nota || "").trim() || null,
  }).eq("id", id).in("estado", ["borrador", "enviada"]);
  return error ? { error: decir(error) } : {};
}

/** Cómo lo dijo el cliente (por WhatsApp, en una reunión…): se escribe después, si hace falta. */
export async function guardarNotaDeLaRespuesta(id, nota) {
  const { error } = await supabase.from("cotizaciones_simples").update({ resuelta_nota: String(nota || "").trim() || null })
    .eq("id", id).in("estado", ["aprobada", "no_aprobada"]);
  return error ? { error: decir(error) } : {};
}

/** Se anotó mal: vuelve a esperar la respuesta. No se puede si ya salió la orden de cambio. */
export async function deshacerRespuesta(c) {
  const { error } = await supabase.from("cotizaciones_simples")
    .update({ estado: c?.enviada_at ? "enviada" : "borrador", resuelta_at: null, resuelta_nombre: null, resuelta_nota: null })
    .eq("id", c.id).is("orden_cambio_id", null);
  return error ? { error: decir(error) } : {};
}

/**
 * La cotización aprobada pasa a orden de cambio: la orden nace en borrador con
 * las mismas líneas, y la cotización anota cuál es. Si una línea no entra, la
 * orden a medias se quita: no queda una orden con la mitad de lo cotizado.
 *
 * @returns { orden, codigo } o { error }
 */
export async function pasarAOrdenDeCambio(c, quien = null) {
  if (c?.estado !== "aprobada") return { error: "Primero anotá que el cliente la aprobó." };
  if (c.orden_cambio_id) return { error: "Esta cotización ya pasó a una orden de cambio." };
  const plan = paraLaOrdenDeCambio(c, c.lineas || []);
  if (!plan.lineas.length) return { error: "La cotización no tiene líneas." };
  const r = await crearOrden(c.obra_id, { ...plan.datos, fecha: hoy() }, quien);
  if (r.error || !r.orden) return { error: r.error || "No se pudo crear la orden de cambio." };
  const puestas = [];
  for (const l of plan.lineas) {
    const x = await agregarLinea(r.orden.id, l, puestas);
    if (x.error) { await borrarOrden(r.orden.id); return { error: `No se pudo pasar «${l.descripcion.slice(0, 40)}»: ${x.error}` }; }
    puestas.push(x.linea);
  }
  // Solo si nadie la pasó mientras tanto.
  const { data, error } = await supabase.from("cotizaciones_simples").update({ orden_cambio_id: r.orden.id })
    .eq("id", c.id).is("orden_cambio_id", null).select("id");
  if (error || !data?.length) { await borrarOrden(r.orden.id); return { error: error ? decir(error) : `La ${codigoDe(c)} ya había pasado a una orden de cambio.` }; }
  return { orden: r.orden, codigo: codigoDeLaOrden(r.orden) };
}

/**
 * El PDF guardado, con un enlace que cualquiera abre sin cuenta: para pegarlo
 * en WhatsApp desde una computadora, que no deja adjuntar archivos de una página.
 */
export async function enlaceDelPdf(c, doc, { dias = 30, ahora = Date.now() } = {}) {
  const ruta = rutaDelPdf(c, ahora);
  const deposito = supabase.storage.from("task-files");
  const { error } = await deposito.upload(ruta, doc.output("blob"), { contentType: "application/pdf", upsert: false });
  if (error) return { error: error.message || "no se pudo guardar el PDF" };
  const { data, error: sinFirma } = await deposito.createSignedUrl(ruta, dias * 86400);
  if (sinFirma || !data?.signedUrl) return { error: sinFirma?.message || "no se pudo armar el enlace" };
  return { url: data.signedUrl, vence: new Date(ahora + dias * 86400000) };
}

/**
 * FOREMAN se la manda por correo al cliente, con el PDF adjunto. La respuesta
 * le llega a quien la mandó.
 *
 * Con un plano de anexo el PDF pesa y no entra en el pedido al servidor:
 * entonces se sube al depósito y el servidor lo toma de ahí. Si ni así entra
 * como adjunto, el correo lleva el botón para descargarlo.
 *
 * @returns { correo, comoFue: "adjunto" | "enlace" } o { error }
 */
export async function mandarPorCorreo(c, doc, nombre) {
  let pdf = "";
  try { pdf = String(doc.output("datauristring")).split(",").pop() || ""; } catch { /* sin PDF no se manda */ }
  if (!pdf) return { error: "No se pudo armar el PDF." };
  let cuerpo = { cotizacionId: c.id, pdf, nombre };
  if (pdf.length > TOPE_EN_EL_PEDIDO) {
    const ruta = rutaDelPdf(c);
    const { error } = await supabase.storage.from("task-files").upload(ruta, doc.output("blob"), { contentType: "application/pdf", upsert: false });
    if (error) return { error: `No se pudo subir el PDF para mandarlo: ${error.message || "sin conexión"}` };
    cuerpo = { cotizacionId: c.id, ruta, nombre };
  }
  try {
    const r = await fetch("/api/aviso?de=cotizacion", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.ok) return { error: d.error || "No se pudo mandar el correo.", vistaPrevia: !!d.vistaPrevia };
    return { correo: d.correo, comoFue: d.comoFue || "adjunto" };
  } catch (e) {
    return { error: `No se pudo mandar el correo: ${e?.message || "sin conexión"}` };
  }
}

/**
 * Cómo salen los presupuestos de la oficina, para que el PDF de la cotización
 * salga igual. Si algo no se puede leer, sale lo de fábrica: el logo de la
 * empresa, sin texto al lado y con el lugar para las dos firmas.
 */
export async function estiloDeLaOficina() {
  const [pred, logos] = await Promise.all([
    leerPredeterminados().catch(() => null),
    listarLogos().catch(() => []),
  ]);
  return estiloDelPdf(pred, logos, loadFromStorage("foreman_empresa", {}) || {});
}
