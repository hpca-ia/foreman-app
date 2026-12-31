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
//
// UN ENLACE APARTE, SOLO DE LIQUIDACIONES (31/12/2026, migración 531). Hernán:
// «hay porveedores que oslo deberina poder ingresar a liquidaciones y no al
// resto del cde […] El ingreso a liquidaciones deberia ser unico». El enlace
// que se crea acá nace solo de Liquidaciones: abre las planillas y nada del
// CDE, y no aparece en Documentos → Externos. Por eso la fecha se le cambia y
// se desactiva desde este panel. A un enlace del CDE ya no se le muestra un
// contrato (lo frena la base). En una base sin la 531 todo sale como antes.

import { supabase } from "../../../lib/supabase";
import { crearAcceso, enlaceDelExterno, activarAcceso, cambiarVencimiento } from "../datos";
import { sinLaColumna } from "../enlacesDelCde";
import { enlacesDelPanel } from "./reglasDelEnlace";

export const SIN_527 = "Falta la migración 527 del CDE en esta base.";
export const SIN_530 = "Falta la migración 530 del CDE en esta base.";
const DEL_ENLACE = "id,nombre,empresa,email,token,vence_el,cortado_at,ultima_apertura_at,created_at";
const noEsta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");

/**
 * El proyecto del contrato y los enlaces a los que se les puede mostrar, cada uno con si ya lo ve.
 * @returns { proyecto, accesos, con530, con531 } o { error }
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
  // Con la 531, cada enlace dice si es solo de Liquidaciones. Sin la 531 esa columna no está: se leen como antes.
  const losEnlaces = async () => {
    const con = await supabase.from("documento_accesos").select(`${DEL_ENLACE},solo_liquidaciones`).eq("lead_id", proyecto.id).order("created_at", { ascending: false });
    if (!sinLaColumna(con.error)) return { ...con, con531: true };
    return { ...(await supabase.from("documento_accesos").select(DEL_ENLACE).eq("lead_id", proyecto.id).order("created_at", { ascending: false })), con531: false };
  };
  const [accesos, atados] = await Promise.all([losEnlaces(), quienesVen()]);
  if (atados.error) return { error: noEsta(atados.error) ? SIN_527 : atados.error.message };
  if (accesos.error) return { error: accesos.error.message };
  const ven = new Map((atados.data || []).map(a => [a.acceso_id, a]));
  const lista = (accesos.data || []).map(a => ({
    ...a, ve: ven.has(a.id), mostradoPor: ven.get(a.id)?.creado_nombre || "",
    llena: ven.get(a.id)?.llena === true, llenaPor: ven.get(a.id)?.llena_nombre || "",
  }));
  // Cuáles salen y en qué orden lo dice la regla: los solo de Liquidaciones, y arriba los que ya ven este contrato.
  return { proyecto, accesos: enlacesDelPanel(lista, accesos.con531), con530: atados.con530, con531: accesos.con531 };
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
 * Un Externo que todavía no tenía enlace de Liquidaciones en el proyecto: se le crea y se le muestra el contrato.
 * Con la 531 (`soloLiquidaciones`) el enlace nace solo de Liquidaciones; sin ella, como antes.
 * @returns { acceso } y, si el enlace se creó pero no se le pudo mostrar el contrato, también { error }
 */
export async function otroExterno({ proyecto, contratoId, nombre, email = "", venceEl = null, quien = null, soloLiquidaciones = true }) {
  const r = await crearAcceso({ lead: proyecto, nombre, email, venceEl, quien, soloLiquidaciones });
  if (!r.acceso) return { error: r.error || "No se pudo crear el enlace." };
  const e = await mostrarContrato(contratoId, r.acceso.id, true);
  return e ? { acceso: r.acceso, error: `El enlace se creó, pero no se le pudo mostrar el contrato: ${e}` } : { acceso: r.acceso };
}

// La fecha y desactivar: lo mismo que hace Documentos → Externos con los enlaces del CDE.
export { enlaceDelExterno, activarAcceso, cambiarVencimiento };
