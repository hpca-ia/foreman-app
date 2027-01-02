// A QUIÉN SE LE MANDA LA LISTA DE ENTREGA: lo que lee y guarda en la base.
// Las reglas están en responsablesDeEntrega.js.
//
// Los externos son los del proyecto (`documento_accesos`, migración 503): acá no
// hay otra lista de gente. Lo ya mandado se lee de `entrega_avisos` (517), que
// escribe el servidor al mandar cada correo (api/_avisoDeEntrega.js).
import { supabase } from "../../../lib/supabase";
import { crearAcceso, cambiarCorreo, cambiarVencimiento } from "../../documentos/datos";
import { fechaEn } from "../../documentos/reglas";
import { losEnlacesDelCde } from "../../documentos/enlacesDelCde";

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");

/** Cuántos días vale un enlace que se da, o se extiende, desde la lista. */
export const DIAS_DEL_ENLACE = 30;
export const hastaCuando = () => fechaEn(DIAS_DEL_ENLACE);

/**
 * Los externos del proyecto y lo que ya se mandó de esta lista.
 * @returns { accesos, avisos, error, sinAvisos }  `sinAvisos`: falta la 517; se manda igual, pero no se ve a quién ya se le mandó
 */
export async function cargarParaMandar({ leadId, recorridaId }) {
  const [accesos, avisos] = await Promise.all([
    // Los enlaces del CDE. El de un proveedor que es solo de Liquidaciones (migración 531) no abre el punch list:
    // si tiene puntos a cargo, acá sale sin enlace y se le da uno del CDE.
    losEnlacesDelCde(soloDelCde => soloDelCde(supabase.from("documento_accesos").select("id,nombre,empresa,email,token,vence_el,cortado_at,ultima_apertura_at").eq("lead_id", leadId)).order("nombre")),
    supabase.from("entrega_avisos").select("usuario_id,acceso_id,created_at").eq("recorrida_id", recorridaId).order("created_at", { ascending: false }).limit(500),
  ]);
  return {
    accesos: accesos.data || [], avisos: avisos.data || [],
    error: accesos.error ? (falta(accesos.error) ? "Falta correr la migración 503 del CDE." : accesos.error.message) : "",
    sinAvisos: !!avisos.error,
  };
}

/**
 * Darle un enlace a un contratista que estaba escrito a mano: queda como un
 * externo del proyecto, con ese mismo nombre —por eso sus puntos ya son suyos—
 * y sin ningún documento elegido.
 * @returns { acceso } o { error }
 */
export const darleUnEnlace = ({ lead, nombre, email = "", venceEl = null, quien = null }) =>
  crearAcceso({ lead, nombre, email, venceEl: venceEl || hastaCuando(), quien });

/** El correo de un externo, para poder mandársela. @returns null o el error */
export const ponerSuCorreo = (accesoId, email) => cambiarCorreo(accesoId, email);

/** Extender un enlace vencido, desde hoy. @returns null o el error */
export const extenderSuEnlace = accesoId => cambiarVencimiento(accesoId, hastaCuando());

/**
 * «Es este externo»: lo que estaba escrito a mano en esos puntos pasa a decir
 * el nombre del externo, y con eso quedan a su cargo.
 * @returns null o el error
 */
export async function esEsteExterno(ids = [], acceso) {
  if (!ids.length || !acceso?.nombre) return null;
  const { error } = await supabase.from("obra_observaciones")
    .update({ responsable_externo: acceso.nombre, updated_at: new Date().toISOString() }).in("id", ids);
  return error ? error.message : null;
}

/**
 * Mandarla por correo. A quién, lo vuelve a comprobar el servidor.
 * (La sesión la agrega sola la app en todo lo que va a /api.)
 * @returns { resultados: [{ tipo, id, nombre, ok, motivo }], enPruebas } o { error }
 */
export async function mandarLaLista({ recorridaId, usuarios = [], accesos = [] }) {
  try {
    const r = await fetch("/api/documentos?hace=entrega", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recorridaId, usuarios, accesos }) });
    const d = await r.json().catch(() => ({}));
    return r.ok ? d : { error: d.error || "No se pudo mandar. Probá de nuevo en un momento." };
  } catch {
    return { error: "No hay conexión. Probá de nuevo." };
  }
}
