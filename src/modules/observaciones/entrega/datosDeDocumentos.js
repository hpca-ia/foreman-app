// EL PUNCH LIST DESDE UN DOCUMENTO: lo que se lee y se escribe en la base, y
// lo que se le pide a NOVA.
//
// Leer, directo de las tablas. Escribir, SIEMPRE por las funciones de la
// migración 520: ninguna tabla admite un cambio a mano, y cada función firma
// con la persona de la sesión.
//
// LOS DOCUMENTOS SON ARCHIVOS DEL PROYECTO: cada uno es una fila de
// `proyecto_archivos`, carpeta «Punch list». Por eso se abren con el visor de
// siempre.
//
// NOVA LEE POR LA PUERTA DE SIEMPRE (lib/modelos.js → /api/nova): cada página
// viaja como imagen, con su número adelante y de a pocas por pedido. Así un
// PDF pesado igual entra, cada pedido termina antes del corte del servidor y
// cada observación dice de qué página salió. Lo que contesta lo revisa
// reglasDeDocumentos.js antes de guardarse.
import { supabase } from "../../../lib/supabase";
import { subirArchivo, enlaceArchivo } from "../../../lib/archivos";
import { pedirANova, textoDeNova, LECTURA, JUICIO } from "../../../lib/modelos";
import { claseDeArchivo } from "../../documentos/reglas";
import { abrirDocumento, partesDe } from "./paginasDelDocumento";
import { DOCUMENTO_CON_SU_ARCHIVO } from "./datosDePuntos";
import {
  SIN_520, CARPETA, porQueNoEntra, porQueNoSeLee, rutaDelDocumento, entraEnLaTanda, PEDIDO_DE_LECTURA, contenidoDeLaTanda,
  interpretarLectura, ultimoLugar, hayQueComparar, PEDIDO_DE_COMPARACION, renglonesParaComparar, interpretarComparacion,
} from "./reglasDeDocumentos.js";
import { SIN_521 } from "./reglasDeFotos.js";
import { SIN_523 } from "./realizacion.js";

const BUCKET = "task-files";
const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
const dice = e => (falta(e) ? SIN_520 : e?.message || "No se pudo guardar. Probá de nuevo.");
export const firma = quien => ({ p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null });
// La API de NOVA contesta 529 («Overloaded») cuando tiene demasiados pedidos a la vez: no es una falla de FOREMAN ni del documento.
const conMuchaDemanda = (estado, dentro) => estado === 529 || /overloaded/i.test(dentro || "");
const MUCHA_DEMANDA = "NOVA tiene mucha demanda en este momento. Probá de nuevo en un minuto";

/** Lo mismo, para lo que llegó con la migración 521: si falta, se dice cuál. */
const con521 = r => (r.error === SIN_520 ? { error: SIN_521 } : r);
/** Y para lo de la 523. */
const con523 = r => (r.error === SIN_520 ? { error: SIN_523 } : r);

export async function llamar(funcion, datos) {
  const { data, error } = await supabase.rpc(funcion, datos);
  return error ? { error: dice(error) } : { dato: data };
}

// ── Leer de la base ──

/**
 * Los documentos de una lista y lo que NOVA leyó y todavía no pasó a la lista.
 * @returns { documentos, leidos, sinTablas } o { error }
 */
export async function cargarDeLaLista(recorridaId) {
  if (!recorridaId) return { documentos: [], leidos: [], sinTablas: false };
  const [docs, leidos] = await Promise.all([
    supabase.from("entrega_documentos").select(DOCUMENTO_CON_SU_ARCHIVO).eq("recorrida_id", recorridaId).order("id"),
    supabase.from("entrega_leidos").select("*").eq("recorrida_id", recorridaId).is("pasado_at", null).order("orden").order("id"),
  ]);
  const error = docs.error || leidos.error;
  if (error) return falta(error) ? { documentos: [], leidos: [], sinTablas: true } : { error: error.message };
  return { documentos: docs.data || [], leidos: leidos.data || [], sinTablas: false };
}

// ── Los documentos ──

/**
 * Sube un documento, lo anota en los archivos del proyecto (carpeta «Punch
 * list») y lo suma a la lista. Si no se puede sumar, se deshace: suelto en el
 * depósito no lo vería nadie.
 * @returns { documento } o { error }
 */
export async function subirDocumento({ recorrido, archivo, quien = null, orden = 0 }) {
  const no = porQueNoEntra(archivo);
  if (no) return { error: no };
  const abierto = await abrirDocumento(archivo, archivo.name);
  if (abierto.error) return { error: `«${archivo.name}»: ${abierto.error}` };
  const paginas = abierto.paginas;
  abierto.cerrar();
  const noSeLee = porQueNoSeLee(archivo.name, paginas);
  if (noSeLee) return { error: noSeLee };

  const ruta = rutaDelDocumento(recorrido, archivo.name, Date.now(), orden);
  const subida = await subirArchivo(ruta, archivo);
  if (subida.error) return { error: `«${archivo.name}» no subió${subida.error.message ? `: ${subida.error.message}` : "."}` };
  const { data: fila, error } = await supabase.from("proyecto_archivos").insert({
    lead_id: recorrido.lead_id, storage_path: ruta, nombre: archivo.name, carpeta: CARPETA,
    descripcion: "Punch list · documento con observaciones, para leer con NOVA",
    tipo: claseDeArchivo(archivo.name), tamano: archivo.size,
    subido_por: quien?.id ?? null, subido_nombre: quien?.name || null,
  }).select("id,nombre,storage_path,tipo,tamano").single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: `«${archivo.name}» no se pudo guardar: ${error.message}` };
  }
  const r = await llamar("entrega_documento_sumar", { p_recorrida: recorrido.id, p_archivo_id: fila.id, p_paginas: paginas, ...firma(quien) });
  if (r.error) {
    await supabase.from("proyecto_archivos").delete().eq("id", fila.id);
    await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: `«${archivo.name}» no quedó en la lista: ${r.error}` };
  }
  return { documento: { ...r.dato, archivo: fila } };
}

/**
 * Saca de la lista un documento que NOVA todavía no leyó, y lo borra de los
 * archivos del proyecto: se había subido el que no era.
 * @returns { ok } o { error }
 */
export async function quitarDocumento(documento, quien = null) {
  const r = await llamar("entrega_documento_quitar", { p_documento: documento.id, ...firma(quien) });
  if (r.error) return r;
  const ruta = documento.archivo?.storage_path;
  await supabase.from("proyecto_archivos").delete().eq("id", r.dato ?? documento.archivo_id);
  if (ruta) await supabase.storage.from(BUCKET).remove([ruta]);
  return { ok: true };
}

// ── Leer con NOVA ──

/**
 * Un pedido de lectura, clasificado: contestó (y si se cortó), no entró o no
 * llegó a tiempo —se prueba con menos páginas—, o hay que parar y decirlo.
 */
export async function pedirTanda(cuerpo, pedir) {
  let res, data, modelo;
  try { ({ res, data, modelo } = await pedir(cuerpo)); }
  catch (e) {
    return { para: `No se pudo hablar con NOVA: ${e?.message || e}. Revisá la señal y quedate en FOREMAN mientras lee. Lo que ya leyó quedó guardado.` };
  }
  const estado = res?.status;
  if (estado === 504 || estado === 408 || estado === 524 || estado === 502) return { conMenos: true };
  const dentro = data?.error?.message || (typeof data?.error === "string" ? data.error : "");
  if (estado === 401) return { para: dentro || "Tu sesión venció. Volvé a entrar a FOREMAN." };
  if (estado === 429) return { para: "NOVA está en el límite de pedidos de la cuenta. Esperá un minuto y probá de nuevo: lo ya leído quedó guardado." };
  if (estado === 413 || estado === 400) return { conMenos: true, porque: dentro };
  if (conMuchaDemanda(estado, dentro)) return { para: `${MUCHA_DEMANDA}: lo ya leído quedó guardado.` };
  if (!res?.ok || !data || data.error || data.type === "error") {
    return { para: dentro ? `NOVA no pudo leer: ${dentro}` : `El servidor falló leyendo el documento (${estado || "sin respuesta"}). Probá de nuevo en un minuto.` };
  }
  return { texto: textoDeNova(data) || "", cortado: data.stop_reason === "max_tokens", modelo: modelo || data.model || null };
}

/**
 * NOVA lee UN documento, página por página, y lo leído queda en el borrador.
 *
 * Las páginas van de a pocas. Si un pedido no entra, se corta o no se
 * entiende, se parte en dos y se prueba de nuevo, hasta de a una página; la
 * página que ni sola se pudo leer se avisa, y no frena a las demás.
 *
 * @param archivo  el archivo, si todavía está en la mano; si no, se baja el guardado
 * @param onPaso   (texto) => void, para contar por dónde va
 * @param seguir   () => boolean: si da false, se para sin guardar nada de este documento
 * @returns { guardados, sinLeer } · { vacio: true, sinLeer } si no encontró ninguna observación · { parado: true } · { error }
 */
export async function leerDocumento(documento, { archivo = null, quien = null, onPaso, seguir = () => true, pedir = pedirANova } = {}) {
  const fuente = archivo || await enlaceArchivo(documento.archivo?.storage_path, 3600);
  if (!fuente) return { error: `No se pudo abrir «${documento.nombre}».` };
  const abierto = await abrirDocumento(fuente, documento.nombre);
  if (abierto.error) return { error: `«${documento.nombre}»: ${abierto.error}` };
  const total = Math.min(abierto.paginas, Number(documento.paginas) || abierto.paginas);
  const puntos = [], sinLeer = [];
  let modelo = null, porque = "";

  const leer = async tanda => {
    // Si se pidió parar, no sale ni un pedido más.
    if (!seguir()) return { parado: true };
    const numeros = tanda.map(p => p.pagina);
    onPaso?.(numeros.length === 1 ? `leyendo la página ${numeros[0]} de ${total}` : `leyendo las páginas ${numeros[0]} a ${numeros[numeros.length - 1]} de ${total}`);
    let rescatado = null;
    for (let intento = 0; intento < 2; intento++) {
      const r = await pedirTanda({
        model: LECTURA, max_tokens: 6000, porPartes: true, system: PEDIDO_DE_LECTURA,
        messages: [{ role: "user", content: contenidoDeLaTanda(tanda, { documento: documento.nombre, lugarAnterior: ultimoLugar(puntos) }) }],
      }, pedir);
      if (r.para) return { error: r.para };
      if (r.conMenos) { porque = r.porque || porque; break; }
      modelo = r.modelo || modelo;
      const leido = interpretarLectura(r.texto, numeros);
      if (!leido.ilegible && !leido.cortado && !r.cortado) { puntos.push(...leido.puntos); return {}; }
      if (leido.puntos.length) rescatado = leido.puntos;
      // Cortada: con menos páginas entra. Entera y sin sentido: se le pide una vez más.
      if (r.cortado || leido.cortado) break;
    }
    if (tanda.length > 1) {
      const medio = Math.ceil(tanda.length / 2);
      const primera = await leer(tanda.slice(0, medio));
      if (primera.error || primera.parado) return primera;
      return leer(tanda.slice(medio));
    }
    // Una sola página y ni así: lo que se alcanzó a leer entra, y la página se avisa para mirarla a mano.
    if (rescatado) puntos.push(...rescatado);
    sinLeer.push(numeros[0]);
    return {};
  };

  try {
    let tanda = [];
    for (let n = 1; n <= total; n++) {
      if (!seguir()) return { parado: true };
      onPaso?.(`preparando la página ${n} de ${total}`);
      let hoja = null;
      try { hoja = await abierto.pagina(n); } catch { /* se avisa abajo */ }
      const { tipo, datos } = partesDe(hoja?.src);
      if (!datos) { sinLeer.push(n); continue; }
      if (!entraEnLaTanda(tanda, datos.length)) {
        const r = await leer(tanda);
        if (r.error || r.parado) return r;
        tanda = [];
      }
      tanda.push({ pagina: n, tipo, datos, letras: datos.length });
    }
    if (tanda.length) {
      const r = await leer(tanda);
      if (r.error || r.parado) return r;
    }
  } finally {
    abierto.cerrar();
  }
  if (!seguir()) return { parado: true };

  if (!puntos.length) {
    // Ninguna página se pudo leer: es un error, no un documento sin observaciones.
    if (sinLeer.length >= total) return { error: `NOVA no pudo leer ninguna página de «${documento.nombre}»${porque ? `: ${porque}` : "."}` };
    return { vacio: true, sinLeer };
  }
  const r = await llamar("entrega_leido_guardar", {
    p_documento: documento.id, p_puntos: puntos, p_modelo: modelo, p_sin_leer: [...new Set(sinLeer)].sort((a, b) => a - b), ...firma(quien),
  });
  if (r.error) return { error: `Lo leído de «${documento.nombre}» no se pudo guardar: ${r.error}` };
  return { guardados: r.dato, sinLeer };
}

/**
 * NOVA dice qué observaciones están en más de un documento, y quedan una sola
 * vez. Si no hace falta comparar, o si NOVA no encuentra ninguna, lo leído
 * queda igual. Si falla, el borrador no cambia y se puede comparar de nuevo.
 * @returns { juntados } o { error }
 */
export async function compararLoLeido(recorridaId, { filas = [], etiquetas = {}, quien = null, pedir = pedirANova } = {}) {
  if (hayQueComparar(filas)) {
    let res, data;
    try {
      ({ res, data } = await pedir({
        model: JUICIO, max_tokens: 4000, system: PEDIDO_DE_COMPARACION,
        messages: [{ role: "user", content: renglonesParaComparar(filas, etiquetas) }],
      }));
    } catch (e) {
      return { error: `No se pudo hablar con NOVA para comparar los documentos: ${e?.message || e}.` };
    }
    if (!res?.ok || !data || data.error || data.type === "error") {
      const estado = res?.status;
      const dentro = data?.error?.message || (typeof data?.error === "string" ? data.error : "");
      if (estado === 401) return { error: dentro || "Tu sesión venció. Volvé a entrar a FOREMAN." };
      if (estado === 429) return { error: "NOVA está en el límite de pedidos de la cuenta. Esperá un minuto y compará de nuevo." };
      if (conMuchaDemanda(estado, dentro)) return { error: `${MUCHA_DEMANDA}.` };
      return { error: `NOVA no pudo comparar los documentos${dentro ? `: ${dentro}` : estado ? ` (error ${estado})` : ""}.` };
    }
    const { juntar, ilegible } = interpretarComparacion(textoDeNova(data), filas);
    if (ilegible) return { error: "NOVA contestó algo que no se pudo leer al comparar los documentos." };
    let juntados = 0;
    for (const grupo of juntar) {
      for (const seVa of grupo.seVan) {
        const r = await llamar("entrega_leido_juntar", { p_queda: grupo.queda, p_se_va: seVa, ...firma(quien) });
        if (r.error === SIN_520) return r;
        // Si la base no los junta —son del mismo documento—, quedan como dos.
        if (!r.error) juntados += 1;
      }
    }
    const fin = await llamar("entrega_leidos_comparados", { p_recorrida: recorridaId, ...firma(quien) });
    return fin.error ? fin : { juntados };
  }
  if (filas.some(f => !f.comparado)) {
    const fin = await llamar("entrega_leidos_comparados", { p_recorrida: recorridaId, ...firma(quien) });
    if (fin.error) return fin;
  }
  return { juntados: 0 };
}

// ── El borrador ──

/** Corregir un punto del borrador. `cambios`: { titulo, ubicacion, detalle, incluido, revisado }; lo que no viene queda igual. */
export async function cambiarLeido(id, cambios = {}, quien = null) {
  const r = await llamar("entrega_leido_cambiar", {
    p_leido: id, p_titulo: cambios.titulo ?? null, p_ubicacion: cambios.ubicacion ?? null, p_detalle: cambios.detalle ?? null,
    p_incluido: cambios.incluido ?? null, p_revisado: cambios.revisado ?? null, ...firma(quien),
  });
  return r.error ? r : { leido: r.dato };
}

/** Un punto que estaba en varios documentos vuelve a ser uno por documento. */
export async function separarLeido(id, quien = null) {
  const r = await llamar("entrega_leido_separar", { p_leido: id, ...firma(quien) });
  return r.error ? r : { leidos: r.dato || [] };
}

/** Pasa a la lista lo marcado. @returns { pasados } o { error } */
export async function pasarALaLista(recorridaId, quien = null) {
  const r = await llamar("entrega_leidos_pasar", { p_recorrida: recorridaId, ...firma(quien) });
  return r.error ? r : { pasados: r.dato };
}

/**
 * Descarta lo que quedó en el borrador sin pasar, y borra los archivos de sus fotos.
 * @param filas  las del borrador, para saber qué fotos se van con ellas
 * @returns { descartados } o { error }
 */
export async function descartarBorrador(recorridaId, quien = null, filas = []) {
  const rutas = filas.filter(f => !f.pasado_at).flatMap(f => (Array.isArray(f.fotos) ? f.fotos : []).map(x => x?.ruta).filter(Boolean));
  const r = await llamar("entrega_leidos_descartar", { p_recorrida: recorridaId, ...firma(quien) });
  if (r.error) return r;
  if (rutas.length) await supabase.storage.from(BUCKET).remove(rutas).catch(() => {});
  return { descartados: r.dato };
}

/** Saca una foto de un punto del borrador —no era de ese punto— y borra su archivo. @returns { leido } o { error } */
export async function quitarFotoDelBorrador(leidoId, ruta, quien = null) {
  const r = con521(await llamar("entrega_leido_foto_quitar", { p_leido: leidoId, p_ruta: ruta, ...firma(quien) }));
  if (r.error) return r;
  await supabase.storage.from(BUCKET).remove([ruta]).catch(() => {});
  return { leido: r.dato };
}

// ── El acuerdo y el horario ──

/** Lo que se quedó con el cliente sobre un punto. Vacío lo borra. @returns { punto } o { error } */
export async function acordar(observacionId, texto, quien = null) {
  const r = await llamar("entrega_acordar", { p_observacion: observacionId, p_acuerdo: texto ?? "", ...firma(quien) });
  return r.error ? r : { punto: r.dato };
}

/**
 * La hora de ingreso y la de salida de quien va a hacer el trabajo de un punto
 * (migración 521). Cada una por separado: la que no viene queda como estaba, y
 * vacía se borra. @returns { punto } o { error }
 */
export async function ponerHorario(observacionId, { ingreso, salida } = {}, quien = null) {
  const r = con521(await llamar("entrega_horario", {
    p_observacion: observacionId, p_ingreso: ingreso === undefined ? null : String(ingreso ?? ""), p_salida: salida === undefined ? null : String(salida ?? ""), ...firma(quien),
  }));
  return r.error ? r : { punto: r.dato };
}

/**
 * La realización de un punto o cuándo culminó (migración 523): la fecha y la
 * hora de ese momento, cada una por separado. La que no viene queda como
 * estaba, y vacía se borra.
 * @param cual  "realizacion" o "culmino"
 * @returns { punto } o { error }
 */
export async function ponerRealizado(observacionId, cual, { fecha, hora } = {}, quien = null) {
  const r = con523(await llamar("entrega_realizado", {
    p_observacion: observacionId, p_cual: cual, p_fecha: fecha === undefined ? null : String(fecha ?? ""), p_hora: hora === undefined ? null : String(hora ?? ""), ...firma(quien),
  }));
  return r.error ? r : { punto: r.dato };
}
