import { supabase } from "./supabase";

// EL BLOC DE NOTAS, EN LA BASE. Las notas son privadas: la base devuelve solo
// las de quien pregunta (migración 210). Las columnas se piden por su nombre.

/** Una hoja: su texto y cuándo se guardó. @returns { texto, cuando } o { error } */
export async function leerNota(usuarioId, hoja) {
  const { data, error } = await supabase.from("notas_personales").select("texto,updated_at")
    .eq("usuario_id", usuarioId).eq("lead_id", hoja).maybeSingle();
  if (error) return { error: error.message || "no se pudo leer" };
  return { texto: data?.texto || "", cuando: data?.updated_at || null };
}

/** Guarda una hoja entera. @returns { cuando } o { error } */
export async function guardarNota(usuarioId, hoja, texto) {
  const cuando = new Date().toISOString();
  try {
    const { error } = await supabase.from("notas_personales")
      .upsert({ usuario_id: usuarioId, lead_id: hoja, texto, updated_at: cuando }, { onConflict: "usuario_id,lead_id" });
    return error ? { error: error.message || "no se pudo guardar" } : { cuando };
  } catch (e) {
    return { error: e?.message || "no se pudo guardar" };
  }
}

/** En qué hojas de proyecto hay algo escrito. Si falla, ninguna: es solo el orden de la lista. */
export async function hojasConNotas(usuarioId) {
  const { data, error } = await supabase.from("notas_personales").select("lead_id")
    .eq("usuario_id", usuarioId).neq("texto", "");
  return error ? [] : (data || []).map(f => Number(f.lead_id)).filter(id => id > 0);
}
