// EL PUNCH LIST EN EL MENÚ: lo que lee de la base. Las reglas están en listaDeEntrega.js.
//
// No tiene tablas propias: una lista de entrega es un recorrido de tipo
// «entrega» (`obra_recorridas`, migración 072) y sus puntos son observaciones
// de obra (`obra_observaciones`). Acá solo se LEE, y solo para quien tiene la
// entrada «Punch list» (`cde.ver`): este archivo se carga recién cuando esa
// persona entra, o cuando tiene alguna observación a su cargo en un recorrido.
import { supabase } from "../../../lib/supabase";
import { enTandas } from "../../documentos/reglas";
import { ENTREGA } from "./listaDeEntrega";

const MIL = 1000;

/** Todas las filas: la base no entrega más de mil por vez. Si algo falla, lo que haya llegado. */
async function todas(consulta) {
  const filas = [];
  for (let desde = 0; ; desde += MIL) {
    const { data, error } = await consulta().range(desde, desde + MIL - 1);
    if (error) return { filas, error };
    filas.push(...(data || []));
    if ((data || []).length < MIL) return { filas };
  }
}

/**
 * Las listas de entrega de todos los proyectos y el estado de cada punto: para
 * decir, en la lista de proyectos de «Punch list», cuáles tienen una y cuánto
 * les falta. Si no se puede leer, ninguna: la lista de proyectos sale igual.
 * De cada punto se trae lo que hace falta para saber si está por resolver,
 * si espera el visto bueno o si está CERRADO —terminado, con nuestro visto
 * bueno y con el del cliente (estadosDelPunto.js)—.
 * Lo usa también el número de «Punch list» en el menú (App.jsx): todas las
 * que están por resolver. `sinLeer`: no se pudieron leer las listas, y ese
 * número no se sabe; `sinPuntos`: se leyeron las listas y no sus puntos.
 * @returns { listas: [{ id, lead_id }], puntos: [{ recorrida_id, estado, resuelta_at, visible_cliente, cliente_visto_at, cliente_conforme }], sinLeer?, sinPuntos? }
 */
export async function punchListsDeTodos() {
  const l = await todas(() => supabase.from("obra_recorridas").select("id,lead_id").eq("tipo", ENTREGA).order("id"));
  if (l.error) return { listas: [], puntos: [], sinLeer: true };
  if (!l.filas.length) return { listas: [], puntos: [] };
  const puntos = [];
  for (const tanda of enTandas(l.filas.map(x => x.id), 100)) {
    const p = await todas(() => supabase.from("obra_observaciones").select("id,recorrida_id,estado,resuelta_at,visible_cliente,cliente_visto_at,cliente_conforme").in("recorrida_id", tanda).order("id"));
    // Con los puntos a medias, «faltan 3 de 12» sería mentira: mejor sin número.
    if (p.error) return { listas: l.filas, puntos: [], sinPuntos: true };
    puntos.push(...p.filas);
  }
  return { listas: l.filas, puntos };
}

/**
 * De estos recorridos, cuáles son listas de entrega. Es para repartir, en el
 * menú, las observaciones que una persona tiene encima (listaDeEntrega.js →
 * repartirLasMias). Si no se puede leer, ninguno: quedan todas en Observaciones.
 * @returns [id]
 */
export async function cualesSonListas(ids = []) {
  const unicos = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(n => Number.isFinite(n) && n > 0))];
  if (!unicos.length) return [];
  const listas = [];
  for (const tanda of enTandas(unicos, 100)) {
    const { data, error } = await supabase.from("obra_recorridas").select("id").eq("tipo", ENTREGA).in("id", tanda);
    if (error) return [];
    listas.push(...(data || []).map(r => r.id));
  }
  return listas;
}
