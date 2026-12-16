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

/** Cerrar la lista: ya no recibe observaciones. @returns null o el error */
export const cerrarLaLista = recorrido => guardarRecorrida(recorrido.id, { cerrada_at: new Date().toISOString() });

/** Volver a abrirla, para anotar lo que faltó. @returns null o el error */
export const abrirLaLista = recorrido => guardarRecorrida(recorrido.id, { cerrada_at: null });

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
    marcasDeLaLista(filas.filter(f => !f.anulada).map(f => f.id)),
    cargarDocumentos(leadId),
    enlacesDeFotosObs(filas.flatMap(f => [f.antes, f.despues]).filter(Boolean)),
  ]);
  const hojas = hojasDeLaLista(pinesDeLaLista(marcas), d.documentos || [], { verAnteriores, seDibuja: revision => !!archivoParaDibujar(revision) });
  return { enlaces: enlaces || {}, hojas };
}
