// LAS CATEGORÍAS DEL PUNCH LIST: lo que lee y guarda en la base (migración 524).
// Las reglas están en categorias.js.
//
// SE LEE la lista guardada de la oficina (`entrega_categorias`). Es una sola
// para toda la app: se pide una vez y la comparten la ficha y los demás puntos;
// cuando alguien escribe una nueva, todos la ven enseguida.
//
// SE GUARDA por las funciones de la base, que firman con la persona de la
// sesión: `entrega_categoria` le pone la categoría a un punto —y, si es nueva,
// la suma a la lista— y `entrega_categoria_quitar` saca una de la lista.
//
// SIN LA 524 —el FOREMAN de verdad, hasta que se corra ahí— la lista no se
// puede leer: `sinTabla`, y la pantalla no muestra nada de categorías.
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";
import { SIN_524, mismaCategoria, porQueNoEsCategoria, comoQuedaLaCategoria } from "./categorias";

const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
const firma = quien => ({ p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null });

/** Cuánto vale lo leído antes de pedirlo de nuevo. */
const VALE_MS = 60 * 1000;
const NADA = { categorias: [], sinTabla: false, lista: false };
let leido = null;            // { cuando, promesa }
let ultimo = NADA;           // lo último que se supo, para dibujar sin esperar
const oyentes = new Set();

async function leer() {
  const { data, error } = await supabase.from("entrega_categorias").select("nombre").order("nombre").limit(500);
  if (error) return { categorias: [], sinTabla: falta(error), lista: true };
  return { categorias: (data || []).map(x => x.nombre).filter(Boolean), sinTabla: false, lista: true };
}

const avisar = datos => { ultimo = datos; oyentes.forEach(f => f(datos)); };

/**
 * La lista guardada.
 * @returns { categorias: [nombre], sinTabla, lista }  `lista`: ya se leyó
 */
export function cargarCategorias({ deNuevo = false } = {}) {
  if (!deNuevo && leido && Date.now() - leido.cuando < VALE_MS) return leido.promesa;
  const promesa = leer().catch(() => ({ categorias: [], sinTabla: false, lista: true })).then(datos => {
    // Si mientras tanto se pidió otra vez, vale la más nueva.
    if (leido?.promesa === promesa) avisar(datos);
    return datos;
  });
  leido = { cuando: Date.now(), promesa };
  return promesa;
}

/** Lo que cambió acá mismo se ve enseguida, sin volver a pedir la lista. */
function poner(categorias) {
  const datos = { categorias, sinTabla: false, lista: true };
  leido = { cuando: Date.now(), promesa: Promise.resolve(datos) };
  avisar(datos);
}

/** La lista guardada, al día en todas las fichas que la muestran. */
export function useCategorias() {
  const [datos, setDatos] = useState(ultimo);
  useEffect(() => {
    let vivo = true;
    oyentes.add(setDatos);
    cargarCategorias().then(() => { if (vivo) setDatos(ultimo); });
    return () => { vivo = false; oyentes.delete(setDatos); };
  }, []);
  return datos;
}

/**
 * Le pone la categoría a un punto; vacía, se la saca. Una nueva queda guardada
 * en la lista.
 * @returns { punto } (lo del punto, como quedó; null si no había nada que sacar) o { error }
 */
export async function ponerCategoria(observacionId, categoria, quien = null) {
  const no = porQueNoEsCategoria(categoria);
  if (no) return { error: no };
  // Una nueva va con la primera letra en mayúscula; la que ya está guardada, como está guardada (eso lo asegura también la base).
  const { data, error } = await supabase.rpc("entrega_categoria", { p_observacion: observacionId, p_categoria: comoQuedaLaCategoria(categoria, ultimo.categorias), ...firma(quien) });
  if (error) return { error: falta(error) ? SIN_524 : error.message || "No se pudo guardar. Probá de nuevo." };
  const quedo = data?.categoria || "";
  if (quedo && ultimo.lista && !ultimo.sinTabla && !ultimo.categorias.some(c => mismaCategoria(c, quedo))) poner([...ultimo.categorias, quedo]);
  return { punto: data?.observacion_id != null ? data : null };
}

/**
 * Saca una categoría de la lista guardada. Los puntos que la tienen la conservan.
 * @returns { ok } o { error }
 */
export async function quitarDeLasGuardadas(categoria, quien = null) {
  const { error } = await supabase.rpc("entrega_categoria_quitar", { p_categoria: String(categoria ?? ""), ...firma(quien) });
  if (error) return { error: falta(error) ? SIN_524 : error.message || "No se pudo sacar. Probá de nuevo." };
  if (ultimo.lista) poner(ultimo.categorias.filter(c => !mismaCategoria(c, categoria)));
  return { ok: true };
}
