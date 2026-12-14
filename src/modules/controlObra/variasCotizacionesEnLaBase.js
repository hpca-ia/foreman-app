// LA COMPARACIÓN DE VARIAS COTIZACIONES, EN LA BASE (migración 218).
//
// Lo que se guarda y lo que se crea al mandar lo elegido a Órdenes de compra.
// Las cuentas viven en cotizacionesLadoALado.js; acá solo se lee y se escribe.
//
// AL MANDAR LO ELEGIDO, CADA PROVEEDOR ES UNA ORDEN DE COMPRA, por el mismo
// camino que una orden armada a mano en Compras: se crea, se le adjunta su
// cotización con sus renglones, y se aprueba por renglones (lo elegido sí, lo
// demás afuera). Si la manda quien da el visto y es el Director, nace
// aprobada y le llega a compras (Hernán, 11/12/2026: «si yo creo una orden de
// compra, de una vez está aprobada»). Si no, espera el visto con lo elegido ya
// marcado. Es la misma regla de Compras: nadie aprueba lo que pidió, salvo el
// Director.
//
// SI LA COTIZACIÓN VINO DE UNA ORDEN QUE TODAVÍA SE ESTÁ DECIDIENDO, se usa
// esa orden: se queda con ese proveedor y con lo elegido de él. Así lo mismo
// no queda pedido dos veces. Si esa orden ya se aprobó con esa cotización, no
// se manda de nuevo: se maneja desde ella.

import { pedidorDeDiferencias, quienLeyo } from "../../lib/modelos.js";
import { supabase } from "../../lib/supabase";
import { enlacesFirmados } from "../../lib/enlacesFirmados";
import { codigoODC } from "../../lib/trazabilidad.js";
import { crearSolicitud, subirAdjunto, moverA, ESTADOS } from "../compras/compras.js";
import { tituloDelPaso } from "../compras/devueltas.js";
import { pareceNombreDeArchivo } from "../compras/proveedorDeLaOrden.js";
import { guardarDecisiones, borrarDecisiones, avisarAprobacionPorRenglones, SE_PUEDE_LEER } from "../compras/renglones.js";
import { renglonesParaGuardar, pieParaGuardar } from "../compras/porRenglones.js";
import { conservarDestinos } from "../compras/destinoDelRenglon.js";
import { equipoParaPagos } from "./pagosAutorizadosEnLaBase.js";
import { descripcionDeLaOrden, notaDeLaOrden, totalDelPapel, pieDelPapel, renglonesQueSePiden, cantidadesDelPapel,
  papelesDe, sacarPapel, ordenViva } from "./cotizacionesLadoALado.js";

const BUCKET = "task-files";
const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
export const SIN_218 = "Para comparar varias cotizaciones falta correr la migración 218 en Supabase.";
const texto = v => String(v ?? "").trim();

/** El título del análisis: los proveedores, uno contra otro. */
export const tituloDe = papeles => (papeles || []).map(p => texto(p.proveedor) || `Cotización ${p.id}`).join(" vs ") || "Cotizaciones por comparar";

/**
 * NOVA LEE LA COTIZACIÓN con el mismo lector de la matriz de Presupuestos, y
 * ubica cada renglón en la fila de lo mismo que cotizaron las otras.
 * @param donde  dondeUbicar(matriz)
 * @returns { proveedor, renglones, totales, incompleta? } o { error }
 */
export async function leerParaComparar(file, donde, onPaso) {
  const { leerCotizacionDeArchivo } = await import("../presupuestos/cotizacionesDelPresupuesto.js");
  // DIFERENCIAS LEE CON FABLE (Hernán, 13/12/2026), y si Fable no puede, con
  // el de siempre: ver lib/modelos.js. Quién leyó vuelve en `quienLeyo`.
  const pedirPaso = pedidorDeDiferencias();
  const leida = await leerCotizacionDeArchivo(file, donde, onPaso, { pedirPaso });
  return { ...leida, quienLeyo: quienLeyo(pedirPaso.estado) };
}

/** Subir el papel tal como llegó, junto a los demás papeles de Diferencias de la obra. */
async function subirPapel(obraId, archivo) {
  if (!archivo) return { ruta: null, nombre: null };
  const limpio = String(archivo.name || "cotizacion").replace(/[^\w.-]+/g, "_").slice(-60);
  const ruta = `obra-${obraId}/analisis/${Date.now()}-${limpio}`;
  const { error } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { upsert: false });
  if (error) return { error: `No se pudo subir el archivo: ${error.message}` };
  return { ruta, nombre: archivo.name || limpio };
}

/**
 * La primera cotización: crea la comparación y la deja guardada.
 * @param papel  { id, proveedor, renglones, totales, adjunto_id?, solicitud_id?, incompleta? }
 * @returns { analisis } o { error }
 */
export async function crearComparacion({ obraId, papel, archivo, quien }) {
  const s = await subirPapel(obraId, archivo);
  if (s.error) return { error: s.error };
  const conPapel = { ...papel, archivo_path: s.ruta, archivo_nombre: s.nombre, leido_at: new Date().toISOString() };
  const { data, error } = await supabase.from("obra_analisis").insert({
    obra_id: obraId, modo: "proformas", titulo: tituloDe([conPapel]), proveedor: texto(papel.proveedor) || null,
    items: [], papeles: [conPapel], elegidos: {},
    creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  }).select().single();
  if (error) {
    if (s.ruta) await supabase.storage.from(BUCKET).remove([s.ruta]);
    return { error: falta(error) ? SIN_218 : error.message };
  }
  return { analisis: data };
}

/** Una cotización más: se sube su papel y entra al lado de las otras. @returns { analisis } o { error } */
export async function agregarPapel({ analisis, papel, archivo }) {
  const s = await subirPapel(analisis.obra_id, archivo);
  if (s.error) return { error: s.error };
  const papeles = [...(analisis.papeles || []), { ...papel, archivo_path: s.ruta, archivo_nombre: s.nombre, leido_at: new Date().toISOString() }];
  const r = await guardarComparacion(analisis.id, { papeles });
  if (r.error && s.ruta) await supabase.storage.from(BUCKET).remove([s.ruta]);
  return r;
}

/** Guardar lo que cambió (lo elegido, un nombre, la orden que salió). El título sigue a los papeles. */
export async function guardarComparacion(id, campos = {}) {
  const fila = { ...campos, updated_at: new Date().toISOString() };
  if (campos.papeles) fila.titulo = tituloDe(campos.papeles);
  const { data, error } = await supabase.from("obra_analisis").update(fila).eq("id", id).select().single();
  if (error) return { error: falta(error) ? SIN_218 : error.message };
  return { analisis: data };
}

/**
 * BORRAR UNA COTIZACIÓN DE LA COMPARACIÓN, con su archivo y lo elegido de ella.
 *
 * Se parte de la comparación como está en la base, no como la tiene la
 * pantalla: si en otra ventana entró una cotización, no se va con esta. La que
 * ya tiene su orden de compra no se borra: la orden dice que sale de acá.
 *
 * El archivo se saca al final, cuando ya no hay nada que lo nombre. Es la copia
 * de esta comparación: la que está en una orden de compra es otra, y queda.
 *
 * @returns { analisis } o { error }
 */
export async function borrarPapel({ analisis, papelId }) {
  const { data: hoy, error } = await supabase.from("obra_analisis").select("id,papeles,elegidos").eq("id", analisis.id).maybeSingle();
  if (error) return { error: falta(error) ? SIN_218 : error.message };
  if (!hoy) return { error: "Esta comparación ya no está: se borró desde otra ventana." };
  const papel = papelesDe(hoy).find(p => String(p.id) === String(papelId));
  if (papel && ordenViva(papel, await estadosDeOrdenes([papel]))) {
    return { error: `Lo de ${texto(papel.proveedor)} ya está en la orden ${codigoODC(papel.orden.solicitud_id)}: para borrar su cotización de acá, anulá antes esa orden.` };
  }
  const r = await guardarComparacion(hoy.id, sacarPapel(hoy.papeles, hoy.elegidos, papelId));
  if (r.error) return r;
  if (papel?.archivo_path) await supabase.storage.from(BUCKET).remove([papel.archivo_path]).catch(() => {});
  return r;
}

/** Los enlaces para ver el papel de cada cotización. @returns { [papelId]: url } */
export async function enlacesDePapeles(papeles = []) {
  const conPapel = (papeles || []).filter(p => p?.archivo_path).map(p => ({ id: p.id, storage_path: p.archivo_path }));
  if (!conPapel.length) return {};
  return enlacesFirmados(conPapel, BUCKET);
}

/**
 * Cómo están hoy las órdenes que salieron de la comparación.
 * @returns { [solicitudId]: estado } — «no-esta» si la orden ya no existe.
 */
export async function estadosDeOrdenes(papeles = []) {
  const ids = [...new Set((papeles || []).map(p => p.orden?.solicitud_id).filter(x => x != null).map(Number))];
  if (!ids.length) return {};
  const { data, error } = await supabase.from("compras_solicitudes").select("id,estado").in("id", ids);
  if (error) return {};
  const out = Object.fromEntries(ids.map(id => [id, "no-esta"]));
  for (const s of data || []) out[s.id] = s.estado;
  return out;
}

/** El nombre del estado de una orden, como lo dice Compras. */
export const nombreDelEstado = estado => ESTADOS[estado]?.label || estado || "";
export { codigoODC };

/** El papel guardado en la comparación, como archivo, para adjuntarlo a su orden. */
async function archivoDelPapel(papel) {
  if (!papel?.archivo_path) throw new Error(`la cotización de ${texto(papel?.proveedor) || "este proveedor"} no tiene su archivo guardado.`);
  const { data, error } = await supabase.storage.from(BUCKET).download(papel.archivo_path);
  if (error || !data) throw new Error(`no se pudo traer el archivo de la cotización de ${texto(papel.proveedor)} (${error?.message || "no está"}).`);
  const nombre = papel.archivo_nombre || "cotizacion";
  return new File([data], nombre, { type: data.type || "" });
}

/** Los renglones del papel como los guarda Compras, cada uno con su número de orden (= su índice + 1). Los elegidos, con la cantidad que se pide. */
const comoRenglonesDeCompras = (papel, ks) => renglonesParaGuardar(renglonesQueSePiden(papel, ks).map(r => ({
  descripcion: r.descripcion, cantidad: r.cantidad, unidad: r.unidad, unitario: r.precio_unitario, monto: r.total,
})));

/**
 * LOS RENGLONES DE LA COTIZACIÓN EN COMPRAS, los mismos que se compararon.
 *
 * Si la cotización ya estaba leída en Compras y lo leído es lo mismo —los
 * mismos montos, en el mismo orden—, se usan esos renglones tal cual, con el
 * rubro que ya se le haya elegido a cada uno. Si no, se reemplazan por lo
 * leído acá, igual que «Leer de nuevo» en la orden: el renglón que dice lo
 * mismo que antes conserva su rubro (migración 217).
 *
 * Con una cantidad corregida los montos ya no son los del papel: se guarda lo
 * que se pide, y en la `lectura` queda lo que el papel decía de ese renglón.
 *
 * @returns { items: [{ id, orden }] } o { error }
 */
async function renglonesEnCompras({ papel, ks, adjuntoId, solicitudId }) {
  const nuevos = comoRenglonesDeCompras(papel, ks);
  const { data: antes, error: e0 } = await supabase.from("compras_items")
    .select("id,orden,descripcion,monto,obra_rubro_id,obra_actividad_id,capitulo").eq("adjunto_id", adjuntoId).order("orden");
  if (e0) return { error: e0.message };
  const mismos = (antes || []).length === nuevos.length
    && (antes || []).every((a, i) => Math.abs((Number(a.monto) || 0) - (Number(nuevos[i].monto) || 0)) < 0.005);
  if (!mismos) {
    if ((antes || []).length) {
      const { error: e1 } = await supabase.from("compras_items").delete().eq("adjunto_id", adjuntoId);
      if (e1) return { error: e1.message };
    }
    const filas = conservarDestinos(nuevos, antes || []).map(f => ({ ...f, solicitud_id: solicitudId, adjunto_id: adjuntoId }));
    if (filas.length) {
      const { error: e2 } = await supabase.from("compras_items").insert(filas);
      if (e2) return { error: e2.message };
    }
  }
  // El pie del papel, para que Compras haga la cuenta del IVA igual que acá.
  const cantidades = cantidadesDelPapel(papel, ks);
  const pie = { ...pieParaGuardar({ items: nuevos, totales: papel.totales || {}, descuento: pieDelPapel(papel).descuento }, new Date().toISOString()), ...cantidades };
  const { error: e4 } = await supabase.from("compras_adjuntos").update({ lectura: pie }).eq("id", adjuntoId);
  // Con cantidades corregidas el pie no puede faltar: sin él, la orden volvería a valer lo del papel.
  if (e4 && cantidades.cantidades) return { error: e4.message };
  const { data: items, error: e3 } = await supabase.from("compras_items").select("id,orden").eq("adjunto_id", adjuntoId).order("orden");
  if (e3) return { error: e3.message };
  return { items: items || [] };
}

/**
 * ¿Hay una orden que ya se está decidiendo con esta cotización? La que vino
 * de Compras, si sigue sin aprobarse y nadie la tomó en esta misma tanda.
 * @returns { solicitud } | { yaSeManeja: solicitud } | {}
 */
async function ordenDeDondeVino(papel, tomadas) {
  if (papel.solicitud_id == null) return {};
  const { data: s } = await supabase.from("compras_solicitudes").select("*").eq("id", papel.solicitud_id).maybeSingle();
  if (!s || s.estado === "anulada") return {};
  if (SE_PUEDE_LEER.includes(s.estado)) return tomadas.has(Number(s.id)) ? {} : { solicitud: s };
  // Ya decidida con ESTE papel: se maneja desde esa orden. Con otro papel, lo de este proveedor va aparte.
  return Number(s.proforma_id) === Number(papel.adjunto_id) ? { yaSeManeja: s } : {};
}

/**
 * MANDAR LO ELEGIDO DE UN PROVEEDOR A ÓRDENES DE COMPRA.
 *
 * @param elegido        uno de loElegido(): { papel, ks, n, cuenta }
 * @param otros          los nombres de los otros proveedores comparados (para el historial)
 * @param nacenAprobadas la manda el Director con permiso de dar el visto
 * @param tomadas        Set con las órdenes ya usadas en esta tanda
 * @returns { solicitud, nueva, estado } | { yaSeManeja: solicitud } | { error }
 */
export async function mandarAOrden({ obra, titulo, elegido, otros = [], quien, nacenAprobadas, tomadas = new Set(), equipo = null }) {
  const { papel, ks, cuenta } = elegido;
  // EL NOMBRE DEL ARCHIVO NO ES UN PROVEEDOR: si NOVA no leyó de quién es y nadie
  // lo escribió, la orden nace sin él y lo pide (compras/proveedorDeLaOrden.js).
  const proveedor = papel.sinProveedor || pareceNombreDeArchivo(papel.proveedor, [papel.archivo_nombre]) ? null : texto(papel.proveedor) || null;
  const nota = notaDeLaOrden({ elegido, titulo, otros });
  try {
    const gente = equipo || await equipoParaPagos();
    const deDonde = await ordenDeDondeVino(papel, tomadas);
    if (deDonde.yaSeManeja) return { yaSeManeja: deDonde.yaSeManeja };

    // LA ORDEN: la que ya se estaba decidiendo con este papel, o una nueva.
    let sol = deDonde.solicitud || null;
    let adjuntoId = sol ? papel.adjunto_id : null;
    const nueva = !sol;
    if (!sol) {
      const c = await crearSolicitud({
        lead_id: obra.lead_id ?? null, obra_id: obra.id,
        descripcion: descripcionDeLaOrden(papel, ks),
        justificacion: `Elegido en Diferencias${titulo ? `, «${titulo}»` : ""}.`,
        monto_estimado: cuenta.total, proveedor_a_mano: proveedor || "",
      }, quien);
      if (c.error) return { error: c.error };
      sol = c.solicitud;
      const archivo = await archivoDelPapel(papel);
      const a = await subirAdjunto(sol, archivo, { tipo: "cotizacion", proveedor: proveedor || "", monto: totalDelPapel(papel), quien });
      if (a.error) return { error: `La orden N° ${sol.id} quedó como borrador sin su cotización: ${a.error}`, solicitud: sol };
      adjuntoId = a.adjunto.id;
    }
    tomadas.add(Number(sol.id));

    // SUS RENGLONES, y lo elegido marcado.
    const r = await renglonesEnCompras({ papel, ks, adjuntoId, solicitudId: sol.id });
    if (r.error) return { error: `La orden N° ${sol.id}: ${r.error}`, solicitud: sol };
    const items = r.items;
    const elegidosDeCompras = new Set(ks.map(k => k + 1));
    const fuera = new Set(items.filter(x => !elegidosDeCompras.has(Number(x.orden))).map(x => x.id));
    const parcial = fuera.size > 0;
    if (parcial) {
      const noSeMarco = await guardarDecisiones(items, fuera, quien);
      if (noSeMarco) return { error: `La orden N° ${sol.id}: ${noSeMarco}`, solicitud: sol };
    } else if (!nueva) {
      // Entera: una decisión por renglones de antes ya no vale.
      await borrarDecisiones(sol.id);
    }

    const extra = { proforma_id: adjuntoId, proveedor: proveedor || sol.proveedor || null };
    const m = nacenAprobadas
      ? await moverA(sol, "aprobada", {
        quien, comentario: nota, paraQuien: gente.paraPagar,
        titulo: tituloDelPaso("Comprar", sol), extra: { ...extra, monto: cuenta.total },
      })
      : await moverA(sol, "pendiente_aprobacion", {
        quien, comentario: nota, paraQuien: gente.paraAprobar,
        titulo: tituloDelPaso("Aprobar compra", sol),
        siguientes: { ok: gente.paraPagar, no: sol.solicitante_id },
        // Si lo que se pide no es el papel entero tal cual, el pedido ya dice su
        // monto: quien da el visto desde el correo ve —y aprueba— ese número.
        extra: { ...extra, ...(cuenta.parcial ? { monto: cuenta.total } : {}) },
      });
    if (m.error) {
      if (parcial) await borrarDecisiones(sol.id);
      return { error: `La orden N° ${sol.id}: ${m.error}`, solicitud: sol };
    }
    // A quien la pidió le llega que se aprobó una parte, como al aprobar por renglones en Compras.
    if (nacenAprobadas && parcial && !nueva && String(sol.solicitante_id) !== String(quien?.id)) {
      avisarAprobacionPorRenglones(sol.id, nota, quien);
    }
    return { solicitud: sol, nueva, estado: nacenAprobadas ? "aprobada" : "pendiente_aprobacion", adjuntoId };
  } catch (ex) {
    return { error: ex?.message || "No se pudo crear la orden de compra." };
  }
}
