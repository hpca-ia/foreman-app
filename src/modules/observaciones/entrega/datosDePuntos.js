// LO QUE UN PUNTO DEL PUNCH LIST TIENE ADEMÁS DE LA OBSERVACIÓN: el acuerdo con
// el cliente, de qué documento y página salió (migración 520) y la hora de
// ingreso y de salida de quien va a hacer el trabajo (521). Acá solo se lee;
// lo que se escribe está en datosDeDocumentos.js.
//
// Está aparte porque esto se pide al abrir una lista, y lo otro —subir
// documentos y leerlos con NOVA— se trae recién cuando alguien lo usa.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";

const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
const enTandas = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n));

export const DOCUMENTO_CON_SU_ARCHIVO = "*, archivo:proyecto_archivos!entrega_documentos_archivo_id_fkey(id,nombre,storage_path,tipo,tamano)";

/**
 * El acuerdo, el horario y la procedencia de cada punto, por id de observación.
 * Se piden todas las columnas: así anda igual con la 521 corrida o sin ella.
 * @returns { puntos: { [observacion_id]: { acuerdo, acuerdo_nombre, acuerdo_at, fuentes, hora_ingreso, hora_salida } }, sinTablas }
 */
export async function cargarPuntos(observacionIds = []) {
  const ids = [...new Set(observacionIds.filter(x => x != null).map(Number))];
  const puntos = {};
  for (const tanda of enTandas(ids, 150)) {
    const { data, error } = await supabase.from("entrega_puntos").select("*").in("observacion_id", tanda);
    if (error) return { puntos: {}, sinTablas: falta(error) };
    (data || []).forEach(p => { puntos[p.observacion_id] = p; });
  }
  return { puntos, sinTablas: false };
}

/**
 * Los documentos de una lista, para decir de dónde salió cada punto y abrir su página.
 * @returns { documentos, sinTablas }
 */
export async function cargarDocumentos(recorridaId) {
  if (!recorridaId) return { documentos: [], sinTablas: false };
  const { data, error } = await supabase.from("entrega_documentos").select(DOCUMENTO_CON_SU_ARCHIVO).eq("recorrida_id", recorridaId).order("id");
  return error ? { documentos: [], sinTablas: falta(error) } : { documentos: data || [], sinTablas: false };
}

const NADA = { puntos: {}, documentos: [], sinTablas: false };

/**
 * Los acuerdos, la procedencia y los documentos de la lista que se mira. Sin
 * lista —fuera de «Punch list»— no pide nada. Si las tablas no están, queda
 * vacío y la lista se ve igual que antes.
 *
 * @param recorridaId     la lista de entrega que se mira, o null
 * @param observacionIds  los puntos de esa lista
 * @param estados         los estados de esas observaciones, en un texto. Cuando cambia alguno, lo del punto se vuelve
 *                        a leer: al terminar o cancelar un punto, la base le saca «en espera de confirmación»
 *                        (migración 526), y lo que quedó en pantalla no puede seguir diciendo que espera
 * @returns { puntos, documentos, sinTablas, recargar(), ponerPunto(punto) }
 */
export function usePuntosDeLaLista(recorridaId, observacionIds = [], estados = "") {
  const [datos, setDatos] = useState(NADA);
  const clave = recorridaId ? `${recorridaId}:${[...observacionIds].sort((a, b) => a - b).join(",")}:${estados}` : "";

  const traer = useCallback(async () => {
    if (!clave) return NADA;
    const [lista, ids] = clave.split(":");
    const [p, d] = await Promise.all([cargarPuntos(ids ? ids.split(",") : []), cargarDocumentos(Number(lista))]);
    return { puntos: p.puntos, documentos: d.documentos, sinTablas: p.sinTablas || d.sinTablas };
  }, [clave]);

  useEffect(() => {
    let vivo = true;
    traer().then(d => { if (vivo) setDatos(d); }, () => { if (vivo) setDatos(NADA); });
    return () => { vivo = false; };
  }, [traer]);

  const recargar = useCallback(async () => { try { setDatos(await traer()); } catch { /* queda lo que había */ } }, [traer]);
  // Lo que se acaba de guardar se ve enseguida, sin esperar a la base.
  const ponerPunto = useCallback(punto => {
    if (punto?.observacion_id != null) setDatos(d => ({ ...d, puntos: { ...d.puntos, [punto.observacion_id]: punto } }));
  }, []);

  return { ...datos, recargar, ponerPunto };
}
