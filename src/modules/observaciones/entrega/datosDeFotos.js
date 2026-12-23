// LAS FOTOS DEL DOCUMENTO, A CADA PUNTO (Hernán, 22/12/2026: «no se importaron
// las fotografías…»).
//
// Es una pasada APARTE de la lectura: lo que NOVA ya leyó no se toca. Sirve
// igual para lo que está en el borrador y para los puntos que ya pasaron a la
// lista, así que también trae las fotos de un documento leído antes de que
// esto existiera.
//
// Por cada página: el lector de PDF dice dónde está cada imagen; la página
// viaja a NOVA con cada una numerada y NOVA dice de qué observación es; lo que
// contesta lo revisa reglasDeFotos.js; cada foto aceptada se recorta, se sube
// y queda anotada por la función de la migración 521. Si algo falla en un
// grupo de páginas, de ese grupo no queda nada a medias y se puede probar de
// nuevo: el documento recuerda en qué páginas ya se buscó.
import { supabase } from "../../../lib/supabase";
import { enlaceArchivo } from "../../../lib/archivos";
import { pedirANova, LECTURA } from "../../../lib/modelos";
import { abrirDocumento, partesDe } from "./paginasDelDocumento";
import { cargarPuntos, DOCUMENTO_CON_SU_ARCHIVO } from "./datosDePuntos";
import { llamar, firma, pedirTanda } from "./datosDeDocumentos";
import { SIN_520, ANCHO_DE_LECTURA, entraEnLaTanda } from "./reglasDeDocumentos.js";
import {
  SIN_521, PEDIDO_DE_FOTOS, PAGINAS_POR_PEDIDO_DE_FOTOS, paginasSinBuscar, puntosParaEsasPaginas, numerarFotos, pedidoDeFotos, interpretarFotos, rutaDeLaFoto,
} from "./reglasDeFotos.js";

const BUCKET = "task-files";
const lista = x => (Array.isArray(x) ? x : []);
const con521 = r => (r.error === SIN_520 ? { error: SIN_521 } : r);

/**
 * Los puntos que salieron de un documento: los del borrador y los que ya
 * están en la lista, cada uno con la página de ESE documento de donde salió.
 *
 * El texto de cada uno es el que NOVA leyó en ese documento, no el que quedó
 * después de corregirlo o de juntarlo con el de otro: la foto se busca al lado
 * de lo que el papel dice.
 * @returns { puntos: [{ leido_id | observacion_id, titulo, ubicacion, pagina }] } o { error }
 */
export async function puntosDelDocumento(documento) {
  const [leidos, observaciones] = await Promise.all([
    supabase.from("entrega_leidos").select("id,titulo,ubicacion,fuentes,pasado_at,observacion_id").eq("recorrida_id", documento.recorrida_id).order("orden").order("id"),
    supabase.from("obra_observaciones").select("id,titulo,ubicacion").eq("recorrida_id", documento.recorrida_id).order("id"),
  ]);
  const error = leidos.error || observaciones.error;
  if (error) return { error: error.message };
  const suya = fuentes => lista(fuentes).find(f => String(f?.documento_id) === String(documento.id));
  const dice = t => String(t ?? "").trim();
  const puntos = [], comoSeLeyo = {};
  for (const l of leidos.data || []) {
    const f = suya(l.fuentes);
    if (!f) continue;
    if (l.pasado_at) { if (l.observacion_id != null) comoSeLeyo[l.observacion_id] = f; continue; }
    puntos.push({ leido_id: l.id, titulo: dice(f.titulo) || l.titulo, ubicacion: dice(f.ubicacion) || l.ubicacion, pagina: f.pagina ?? null });
  }
  const enLaLista = observaciones.data || [];
  const deCada = (await cargarPuntos(enLaLista.map(o => o.id))).puntos;
  for (const o of enLaLista) {
    const f = suya(deCada[o.id]?.fuentes);
    if (f) puntos.push({ observacion_id: o.id, titulo: dice(comoSeLeyo[o.id]?.titulo) || o.titulo, ubicacion: dice(comoSeLeyo[o.id]?.ubicacion) || o.ubicacion, pagina: f.pagina ?? null });
  }
  return { puntos };
}

/**
 * Trae a cada punto las fotos de UN documento ya leído, de las páginas en las
 * que todavía no se buscó.
 *
 * @param archivo  el archivo, si todavía está en la mano; si no, se baja el guardado
 * @param onPaso   (texto) => void, para contar por dónde va
 * @param seguir   () => boolean: si da false, se para; lo ya guardado queda
 * @returns { fotos, aproximadas, pendientes: [páginas en las que no se pudo buscar] } · { parado: true, fotos, aproximadas } · { error }
 */
export async function traerFotosDelDocumento(documento, { archivo = null, quien = null, onPaso, seguir = () => true, pedir = pedirANova } = {}) {
  // El documento, como está ahora en la base: recién leído, la pantalla todavía tiene el de antes.
  const fresco = await supabase.from("entrega_documentos").select(DOCUMENTO_CON_SU_ARCHIVO).eq("id", documento.id).maybeSingle();
  if (fresco.error) return { error: fresco.error.message };
  const doc = fresco.data;
  if (!doc?.leido_at) return { fotos: 0, aproximadas: 0, pendientes: [] };
  if (!("fotos_paginas" in doc)) return { error: SIN_521 };
  const faltan = paginasSinBuscar(doc);
  if (!faltan.length) return { fotos: 0, aproximadas: 0, pendientes: [] };

  const de = await puntosDelDocumento(doc);
  if (de.error) return de;
  const guardar = (paginas, fotos, modelo = null) => llamar("entrega_fotos_guardar", {
    p_documento: doc.id, p_paginas: paginas, p_fotos: fotos, p_modelo: modelo, ...firma(quien),
  }).then(con521);
  // Ningún punto salió de este documento: no hay a quién ponerle una foto.
  if (!de.puntos.length) {
    const r = await guardar(faltan, []);
    return r.error ? r : { fotos: 0, aproximadas: 0, pendientes: [] };
  }

  const fuente = archivo || await enlaceArchivo(doc.archivo?.storage_path, 3600);
  if (!fuente) return { error: `No se pudo abrir «${doc.nombre}».` };
  const abierto = await abrirDocumento(fuente, doc.nombre);
  if (abierto.error) return { error: `«${doc.nombre}»: ${abierto.error}` };
  const total = Number(doc.paginas) || abierto.paginas;
  let fotos = 0, aproximadas = 0;
  const pendientes = [];

  // Un grupo de páginas: preguntarle a NOVA, recortar, subir y anotar. Todo o nada.
  const unGrupo = async grupo => {
    if (!seguir()) return { parado: true };
    const numeros = grupo.map(p => p.pagina);
    onPaso?.(numeros.length === 1 ? `mirando de qué punto es cada foto de la página ${numeros[0]} de ${total}` : `mirando de qué punto es cada foto de las páginas ${numeros[0]} a ${numeros[numeros.length - 1]} de ${total}`);
    const paginas = [];
    for (const p of numerarFotos(grupo)) {
      let hoja = null;
      try { hoja = await abierto.pagina(p.pagina, ANCHO_DE_LECTURA, p.marcas); } catch { /* se avisa abajo */ }
      const { tipo, datos } = partesDe(hoja?.src);
      if (!datos) { pendientes.push(p.pagina); continue; }
      // Tres páginas pesadas no entran en un pedido: se parte.
      if (!entraEnLaTanda(paginas, datos.length, { porTanda: PAGINAS_POR_PEDIDO_DE_FOTOS })) {
        const mitad = Math.ceil(grupo.length / 2);
        if (grupo.length === 1) { pendientes.push(p.pagina); return {}; }
        const primera = await unGrupo(grupo.slice(0, mitad));
        return primera.error || primera.parado ? primera : unGrupo(grupo.slice(mitad));
      }
      paginas.push({ ...p, tipo, datos, letras: datos.length });
    }
    if (!paginas.length) return {};
    const pedido = pedidoDeFotos(paginas, puntosParaEsasPaginas(de.puntos, paginas.map(p => p.pagina)), { documento: doc.nombre });
    const r = await pedirTanda({
      model: LECTURA, max_tokens: 1500, porPartes: true, system: PEDIDO_DE_FOTOS,
      messages: [{ role: "user", content: pedido.contenido }],
    }, pedir);
    if (r.para) return { error: r.para };
    const leido = r.conMenos || r.cortado ? { ilegible: true, fotos: [] } : interpretarFotos(r.texto, pedido);
    if (leido.ilegible) {
      // No entró, se cortó o no se entendió: de a una página. Y la que ni sola, queda para probar de nuevo.
      if (paginas.length === 1) { pendientes.push(paginas[0].pagina); return {}; }
      for (const p of paginas) {
        const x = await unGrupo([grupo.find(g => g.pagina === p.pagina)]);
        if (x.error || x.parado) return x;
      }
      return {};
    }
    const subidas = [];
    const deshacer = async () => { if (subidas.length) await supabase.storage.from(BUCKET).remove(subidas.map(s => s.ruta)).catch(() => {}); };
    let orden = 0;
    for (const f of leido.fotos) {
      orden += 1;
      onPaso?.(`recortando las fotos de la página ${f.pagina} de ${total}`);
      try {
        const recorte = await abierto.recorte(f.pagina, f.caja);
        const ruta = rutaDeLaFoto(doc, f.pagina, orden);
        const { error } = await supabase.storage.from(BUCKET).upload(ruta, recorte, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
        subidas.push({ ...(f.punto.leido_id != null ? { leido_id: f.punto.leido_id } : { observacion_id: f.punto.observacion_id }), ruta, pagina: f.pagina, aproximada: !!f.aproximada });
      } catch {
        // Una foto que no se pudo subir: de este grupo no queda nada, y sus páginas se prueban de nuevo.
        await deshacer();
        pendientes.push(...paginas.map(p => p.pagina));
        return {};
      }
    }
    const g = await guardar(paginas.map(p => p.pagina), subidas, r.modelo);
    if (g.error) { await deshacer(); return g; }
    const puestas = new Set(lista(g.dato));
    const sobran = subidas.filter(s => !puestas.has(s.ruta));
    if (sobran.length) await supabase.storage.from(BUCKET).remove(sobran.map(s => s.ruta)).catch(() => {});
    const quedaron = subidas.filter(s => puestas.has(s.ruta));
    fotos += quedaron.length;
    aproximadas += quedaron.filter(s => s.aproximada).length;
    return {};
  };

  try {
    // 1. En qué páginas hay algo que mirar. Las que no tienen imágenes quedan buscadas sin preguntarle a NOVA.
    const conFotos = [], sinNada = [];
    for (const n of faltan) {
      if (!seguir()) return { parado: true, fotos, aproximadas };
      onPaso?.(`buscando las fotos: página ${n} de ${total}`);
      let suyas = null;
      try { suyas = await abierto.fotos(n); } catch { pendientes.push(n); continue; }
      const hayAQuien = puntosParaEsasPaginas(de.puntos, [n]).length > 0;
      if ((!suyas.fotos.length && !suyas.escaneo) || !hayAQuien) sinNada.push(n); else conFotos.push({ pagina: n, ...suyas });
    }
    if (sinNada.length) {
      const r = await guardar(sinNada, []);
      if (r.error) return r;
    }
    // 2. De qué punto es cada una, de a pocas páginas.
    for (let i = 0; i < conFotos.length; i += PAGINAS_POR_PEDIDO_DE_FOTOS) {
      const r = await unGrupo(conFotos.slice(i, i + PAGINAS_POR_PEDIDO_DE_FOTOS));
      if (r.error) return { ...r, fotos, aproximadas };
      if (r.parado) return { parado: true, fotos, aproximadas };
    }
  } finally {
    abierto.cerrar();
  }
  return { fotos, aproximadas, pendientes: [...new Set(pendientes)].sort((a, b) => a - b) };
}
