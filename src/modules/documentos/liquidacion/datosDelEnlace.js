// «ENLACE DEL EXTERNO», EN LA PLANILLA DE LIQUIDACIÓN: LO QUE SE LEE Y SE GUARDA (CDE)
//
// Qué enlace ve qué contrato se guarda en `liq_contrato_accesos` (migración
// 527). No se escribe a mano: lo hace la función de la base, que comprueba que
// sea el Director o quien da el visto de la oficina, que el enlace y el
// contrato sean del mismo proyecto, y firma con la persona de la sesión.
//
// Los enlaces son los mismos de «Externos», en Documentos (`documento_accesos`):
// acá no se inventa otro enlace. De esa tabla se piden las columnas por nombre.
//
// «PUEDE LLENAR LAS PLANILLAS» (29/12/2026, migración 530) es un permiso aparte,
// por contrato y por enlace, que nace apagado. Tampoco se escribe a mano: lo
// cambia `liq_enlace_llena`, que deja solo al Director o a quien da el visto de
// la oficina. En una base sin la 530 el panel sale como antes, sin esa parte.

import { supabase } from "../../../lib/supabase";
import { crearAcceso, enlaceDelExterno } from "../datos";

export const SIN_527 = "Falta la migración 527 del CDE en esta base.";
export const SIN_530 = "Falta la migración 530 del CDE en esta base.";
const noEsta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");

/**
 * El proyecto del contrato y sus enlaces de Externos, cada uno con si ve este contrato.
 * @returns { proyecto, accesos } o { error }
 */
export async function cargarEnlaces(contrato) {
  const { data: proyectos, error: sinProyecto } = await supabase.from("leads").select("id,nombre").eq("obra_id", contrato.obra_id).order("id").limit(1);
  if (sinProyecto) return { error: sinProyecto.message };
  const proyecto = proyectos?.[0] || null;
  if (!proyecto) return { error: "Este contrato no tiene un proyecto: no se le puede mostrar a un Externo." };
  // Con la 530, cada fila dice además si ese enlace puede llenar. Sin la 530 esas columnas no están: se lee como antes.
  const quienesVen = async () => {
    const con = await supabase.from("liq_contrato_accesos").select("acceso_id,creado_nombre,created_at,llena,llena_nombre").eq("contrato_id", contrato.id);
    if (!con.error) return { ...con, con530: true };
    return { ...(await supabase.from("liq_contrato_accesos").select("acceso_id,creado_nombre,created_at").eq("contrato_id", contrato.id)), con530: false };
  };
  const [accesos, atados] = await Promise.all([
    supabase.from("documento_accesos").select("id,nombre,empresa,email,token,vence_el,cortado_at,ultima_apertura_at,created_at").eq("lead_id", proyecto.id).order("created_at", { ascending: false }),
    quienesVen(),
  ]);
  if (atados.error) return { error: noEsta(atados.error) ? SIN_527 : atados.error.message };
  if (accesos.error) return { error: accesos.error.message };
  const ven = new Map((atados.data || []).map(a => [a.acceso_id, a]));
  // Arriba, los que ya ven este contrato; después los demás, del enlace más nuevo al más viejo.
  const lista = (accesos.data || []).map(a => ({
    ...a, ve: ven.has(a.id), mostradoPor: ven.get(a.id)?.creado_nombre || "",
    llena: ven.get(a.id)?.llena === true, llenaPor: ven.get(a.id)?.llena_nombre || "",
  }));
  return { proyecto, accesos: [...lista.filter(a => a.ve), ...lista.filter(a => !a.ve)], con530: atados.con530 };
}

/** Mostrarle el contrato a ese enlace, o dejar de mostrárselo. @returns el error, o null */
export async function mostrarContrato(contratoId, accesoId, ve) {
  const { error } = await supabase.rpc("liq_enlace_del_externo", { p_contrato: contratoId, p_acceso: accesoId, p_ve: !!ve });
  if (!error) return null;
  return noEsta(error) ? SIN_527 : error.message || "No se pudo guardar. Probá de nuevo.";
}

/** Dejar que ese enlace llene las planillas del contrato, o que vuelva a solo verlas. @returns el error, o null */
export async function dejarLlenar(contratoId, accesoId, llena) {
  const { error } = await supabase.rpc("liq_enlace_llena", { p_contrato: contratoId, p_acceso: accesoId, p_llena: !!llena });
  if (!error) return null;
  return noEsta(error) ? SIN_530 : error.message || "No se pudo guardar. Probá de nuevo.";
}

/**
 * Un Externo que todavía no tenía enlace en el proyecto: se le crea y se le muestra el contrato.
 * @returns { acceso } y, si el enlace se creó pero no se le pudo mostrar el contrato, también { error }
 */
export async function otroExterno({ proyecto, contratoId, nombre, email = "", venceEl = null, quien = null }) {
  const r = await crearAcceso({ lead: proyecto, nombre, email, venceEl, quien });
  if (!r.acceso) return { error: r.error || "No se pudo crear el enlace." };
  const e = await mostrarContrato(contratoId, r.acceso.id, true);
  return e ? { acceso: r.acceso, error: `El enlace se creó, pero no se le pudo mostrar el contrato: ${e}` } : { acceso: r.acceso };
}

export { enlaceDelExterno };
