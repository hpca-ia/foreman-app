// LOS EXTERNOS PARA ELEGIR en «¿Quién lo arregla?»: lo que lee y guarda en la base.
// Las reglas están en externosParaElegir.js.
//
// Hernán, 23/12/2026: «Cuando se incluyan proveedores externos se vayan
// grabando y estén en un dropdown.»
//
// SE LEE, de un proyecto: lo ya escrito en sus puntos (`obra_observaciones`),
// sus Externos con enlace (`documento_accesos`, migración 503; sin la llave del
// enlace, que acá no hace falta) y la lista de proveedores de FOREMAN
// (`proveedores`, de ADMIN). Si alguna de las tres no se puede leer, esa parte
// queda vacía y el casillero sigue sirviendo para escribir.
//
// SE GUARDA, cuando lo escrito es nuevo (elegir uno de la lista no guarda
// nada, y una búsqueda a medias tampoco): una fila en `proveedores`, por la misma
// puerta que usan Caja chica y las órdenes de compra (lib/proveedores.js →
// buscarOCrear). Esa puerta no repite al que ya está ni al que se le parece:
// «Kiwy» no se guarda si ya está «Ferretería Kiwy». No hace falta ninguna
// migración: la tabla y sus permisos son los de siempre.
import { supabase } from "../../../lib/supabase";
import { buscarOCrear } from "../../../lib/proveedores";
import { seGuardaEnLaLista } from "./externosParaElegir";
import { nombreLlano } from "./responsablesDeEntrega";
import { losEnlacesDelCde } from "../../documentos/enlacesDelCde";

/** Cuánto vale lo leído antes de pedirlo de nuevo: abrir la lista en veinte puntos seguidos no la pide veinte veces. */
const VALE_MS = 60 * 1000;
const NADA = { escritos: [], accesos: [], proveedores: [] };
// Por proyecto: { cuando, promesa }.
const leido = new Map();

const prolijo = t => String(t || "").replace(/\s+/g, " ").trim();
const filas = r => (r && !r.error && Array.isArray(r.data) ? r.data : []);

async function leer(leadId) {
  const [o, a, p] = await Promise.all([
    leadId == null ? null : supabase.from("obra_observaciones").select("responsable_externo").eq("lead_id", leadId).not("responsable_externo", "is", null).limit(3000),
    // Los Externos del CDE. El enlace de un proveedor que es solo de Liquidaciones (migración 531) no cuenta: su nombre sale igual por «proveedores».
    leadId == null ? null : losEnlacesDelCde(soloDelCde => soloDelCde(supabase.from("documento_accesos").select("id,nombre,empresa,cortado_at").eq("lead_id", leadId)).order("nombre")),
    supabase.from("proveedores").select("id,nombre,ruc").order("nombre").limit(3000),
  ]);
  return {
    escritos: filas(o).map(x => prolijo(x.responsable_externo)).filter(Boolean),
    accesos: filas(a),
    proveedores: filas(p),
  };
}

/**
 * Lo que hace falta para armar la lista de un proyecto.
 * @returns { escritos, accesos, proveedores }  (externosParaElegir.js → opcionesDeExterno)
 */
export function cargarParaElegir(leadId) {
  const clave = String(leadId ?? "");
  const ya = leido.get(clave);
  if (ya && Date.now() - ya.cuando < VALE_MS) return ya.promesa;
  const promesa = leer(leadId).catch(() => NADA);
  leido.set(clave, { cuando: Date.now(), promesa });
  return promesa;
}

/**
 * Lo que se acaba de poner en un punto: sube en la lista del proyecto y, si es
 * nuevo, queda guardado en la lista de proveedores.
 * @param aLaLista  no, cuando se eligió de la lista o lo escrito puede ser una búsqueda a medias: ahí no hay nada nuevo que guardar
 * @returns { nuevo, nombre, datos }  `nuevo`: se guardó recién ahora; `datos`: lo leído, ya con lo nuevo
 */
export async function guardarEnLaLista(leadId, nombre, { aLaLista = true } = {}) {
  const limpio = prolijo(nombre);
  const clave = String(leadId ?? "");
  let datos = await cargarParaElegir(leadId);
  if (!limpio) return { nuevo: false, nombre: "", datos };
  const poner = cambio => {
    datos = { ...datos, ...cambio };
    leido.set(clave, { cuando: leido.get(clave)?.cuando || Date.now(), promesa: Promise.resolve(datos) });
  };
  // Ya está escrito en un punto de este proyecto: va con los de arriba.
  if (!datos.escritos.some(t => nombreLlano(t) === nombreLlano(limpio))) poner({ escritos: [...datos.escritos, limpio] });
  if (!aLaLista || !seGuardaEnLaLista(limpio, datos.proveedores)) return { nuevo: false, nombre: limpio, datos };
  try {
    const antes = new Set(datos.proveedores.map(p => p.id));
    const fila = await buscarOCrear({ nombre: limpio }, datos.proveedores);
    // Sin número: no se pudo guardar. Con uno que ya estaba: se parece a otro, y no se repite.
    if (fila?.id == null || antes.has(fila.id)) return { nuevo: false, nombre: limpio, datos };
    poner({ proveedores: [...datos.proveedores, { id: fila.id, nombre: fila.nombre, ruc: fila.ruc || null }] });
    return { nuevo: true, nombre: fila.nombre || limpio, datos };
  } catch {
    return { nuevo: false, nombre: limpio, datos };
  }
}
