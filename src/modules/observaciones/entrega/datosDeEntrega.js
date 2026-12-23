// LA LISTA DE ENTREGA: lo que lee y guarda en la base. Las reglas están en listaDeEntrega.js.
//
// No tiene tablas propias. Cerrar la lista es anotar cuándo en su recorrido
// (`obra_recorridas.cerrada_at`, que está desde la migración 072); y para el
// PDF se lee dónde está marcada cada observación en los planos (512 a 515) y
// los documentos del proyecto que esta persona ve.
import { supabase } from "../../../lib/supabase";
import { guardarRecorrida, enlacesDeFotosObs } from "../observaciones";
import { cargarDocumentos } from "../../documentos/datos";
import { enTandas } from "../../documentos/reglas";
import { todasLasFilas } from "../planos/datosDePlanos";
import { archivoParaDibujar } from "../planos/dibujoDePlano";
import { pinesDeLaLista, hojasDeLaLista } from "./listaDeEntrega";
import { SIN_525 } from "./nombreDeLaLista";

/** Cerrar la lista: ya no recibe observaciones. @returns null o el error */
export const cerrarLaLista = recorrido => guardarRecorrida(recorrido.id, { cerrada_at: new Date().toISOString() });

/** Volver a abrirla, para anotar lo que faltó. @returns null o el error */
export const abrirLaLista = recorrido => guardarRecorrida(recorrido.id, { cerrada_at: null });

// ── Borrar la lista entera (migración 522) ──

export const SIN_522 = "Falta la migración 522 del CDE en esta base.";
const DEPOSITO = "task-files";
const noEsta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");

/**
 * Lo que la lista tiene EN LA BASE en este momento. Se lee al preguntar si se
 * borra, para decir el número que vale: la pantalla puede haber quedado vieja.
 * Los documentos y el borrador llegaron con la 520: sin ella, no hay ninguno.
 * @returns { puntos, documentos, sinPasar } o { error }
 */
export async function loQueTieneLaLista(recorrido) {
  const contar = tabla => supabase.from(tabla).select("id", { count: "exact", head: true }).eq("recorrida_id", recorrido.id);
  const [puntos, documentos, sinPasar] = await Promise.all([
    contar("obra_observaciones"), contar("entrega_documentos"), contar("entrega_leidos").is("pasado_at", null).eq("incluido", true),
  ]);
  if (puntos.error || puntos.count == null) return { error: puntos.error?.message || "No se pudo leer la lista. Probá de nuevo." };
  return { puntos: puntos.count, documentos: documentos.error ? 0 : documentos.count || 0, sinPasar: sinPasar.error ? 0 : sinPasar.count || 0 };
}

/**
 * BORRAR LA LISTA ENTERA: sus puntos con todo lo suyo, sus documentos y lo que
 * NOVA leyó de ellos. NO SE PUEDE DESHACER. La base lo hace de una vez o nada,
 * firma con la persona de la sesión y deja anotado qué tenía la lista
 * (`entrega_borradas`); acá, después, se sacan del depósito los archivos que
 * quedaron sueltos. Si eso último falla, nadie los ve: no se avisa.
 * @param puntos  cuántos puntos se le dijeron a quien la borra: si la lista cambió mientras tanto, no se borra
 * @returns { puntos, documentos } o { error }
 */
export async function borrarLaLista(recorrido, { puntos, quien = null } = {}) {
  const { data, error } = await supabase.rpc("entrega_lista_borrar", {
    p_recorrida: recorrido.id, p_puntos: puntos, p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null,
  });
  if (error) return { error: noEsta(error) ? SIN_522 : error.message || "No se pudo borrar. Probá de nuevo." };
  for (const tanda of enTandas(Array.isArray(data?.rutas) ? data.rutas : [], 100)) {
    try { await supabase.storage.from(DEPOSITO).remove(tanda); } catch { /* quedan sueltos en el depósito */ }
  }
  return { puntos: data?.puntos || 0, documentos: data?.documentos || 0 };
}

// ── Duplicar la lista, y el nombre de cada una (migración 525) ──

/**
 * DUPLICAR LA LISTA: otra igual, con sus puntos, fotos, responsables y notas, y
 * un nombre para cada una. La base lo hace de una vez o nada, y firma con la
 * persona de la sesión. Las fotos no se copian en el depósito: las dos listas
 * apuntan al mismo archivo. No lleva los documentos que leyó NOVA, ni los pines
 * de los planos, ni a quién se le mandó.
 * @returns { recorrida, puntos, fotos, nombre, copia } o { error }
 */
export async function duplicarLaLista(recorrido, { nombre = "", copia = "", quien = null } = {}) {
  const { data, error } = await supabase.rpc("entrega_lista_duplicar", {
    p_recorrida: recorrido.id, p_nombre: nombre, p_nombre_copia: copia, p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null,
  });
  if (error) return { error: noEsta(error) ? SIN_525 : error.message || "No se pudo duplicar. Probá de nuevo." };
  if (data?.recorrida == null) return { error: "No se pudo duplicar. Probá de nuevo." };
  return { recorrida: data.recorrida, puntos: data.puntos || 0, fotos: data.fotos || 0, nombre: data.nombre || "", copia: data.nombre_copia || "" };
}

/** Ponerle, cambiarle o sacarle el nombre a una lista. Va en la nota del recorrido. @returns null o el error */
export const nombrarLaLista = (recorrido, nombre) => guardarRecorrida(recorrido.id, { nota: String(nombre ?? "").replace(/\s+/g, " ").trim() || null });

/**
 * Las marcas de esas observaciones en los planos, con si su revisión de
 * Observaciones está cerrada. Si no se pueden leer, ninguna: el PDF sale igual,
 * con la tabla y sin las hojas de plano.
 */
async function marcasDeLaLista(ids = []) {
  const marcas = [];
  for (const tanda of enTandas(ids, 100)) {
    const r = await todasLasFilas(() => supabase.from("observacion_marcas")
      .select("id,observacion_id,documento_id,revision_id,hoja,x,y,tipo,borrada_at,ronda:documento_rondas(cerrada_at)")
      .in("observacion_id", tanda).not("documento_id", "is", null).is("borrada_at", null).order("id"));
    if (r.error) return [];
    marcas.push(...r.filas);
  }
  return marcas;
}

/**
 * Lo que hace falta para armar el PDF de esas filas (filasDeEntrega.js →
 * filasDeLaLista): los enlaces de sus fotos, recién firmados, y las hojas de
 * plano donde están sus pines. El pin de una anulada no se dibuja, como en el
 * plano: queda en la tabla, con su número.
 * @returns { enlaces: { [foto_id]: url }, hojas: [{ documento, revision, hoja, pines }] }
 */
export async function loQueLlevaElPdf({ leadId, filas = [], verAnteriores = true }) {
  const [marcas, d, enlaces] = await Promise.all([
    marcasDeLaLista(filas.filter(f => !f.cancelada).map(f => f.id)),
    cargarDocumentos(leadId),
    enlacesDeFotosObs(filas.flatMap(f => [f.antes, f.despues]).filter(Boolean)),
  ]);
  const hojas = hojasDeLaLista(pinesDeLaLista(marcas), d.documentos || [], { verAnteriores, seDibuja: revision => !!archivoParaDibujar(revision) });
  return { enlaces: enlaces || {}, hojas };
}
