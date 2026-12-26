// CANCELAR UN PUNTO DEL PUNCH LIST —«no se hace», con su motivo— Y VOLVER A
// ABRIRLO. Lo que se guarda; las reglas están en estadosDelPunto.js.
//
// Hernán, 22/12/2026: «No se realiza... por algún motivo» y, al definir los
// estados, «Cancelada, no se hace». La base ya tenía el estado `anulada`, pero
// ninguna pantalla dejaba ponerlo: un punto que no se iba a hacer solo se podía
// borrar, y con él se iba que alguna vez se pidió.
//
// No hace falta una migración: el estado y el motivo van en la observación
// (`estado` y `cierre_nota`, que están desde la 062), y quién lo canceló y
// cuándo queda en lo que se conversó del punto, igual que cuando el equipo
// dice «No quedó bien». Los demás pasos —terminada, el visto bueno, no quedó
// bien— los sigue guardando observaciones.js.
import { supabase } from "../../../lib/supabase";
import { guardarObservacion, anotar } from "../observaciones";

const limpio = t => String(t || "").replace(/\s+/g, " ").trim();

/**
 * Cancelar: no se hace. Deja de contar en lo que falta y queda en la lista,
 * marcado, con su motivo. El motivo lo ven el cliente y quien lo arregla.
 * @returns el error, o nada
 */
export async function cancelarElPunto(observacion, quien, motivo = "") {
  const porQue = limpio(motivo);
  const error = await guardarObservacion(observacion.id, { estado: "anulada", cierre_nota: porQue || null });
  if (error) return error;
  await anotar(observacion.id, `Canceló el punto: no se hace.${porQue ? ` Motivo: ${porQue}` : ""}`, quien);
  return null;
}

/**
 * Volver a abrir un punto cancelado: sí se hace. Vuelve a estar sin terminar
 * —abierto o ejecutándose, según tenga o no su fecha y su hora— y sin motivo.
 * @returns el error, o nada
 */
export async function volverAAbrirElPunto(observacion, quien) {
  const error = await guardarObservacion(observacion.id, { estado: "abierta", cierre_nota: null, resuelta_at: null, verificada_at: null, verificada_nombre: null });
  if (error) return error;
  await anotar(observacion.id, "Volvió a abrir el punto: sí se hace.", quien);
  return null;
}

// «EN ESPERA DE CONFIRMACIÓN» (Hernán, 26/12/2026: «En punch list ponme un botón de estado que sea en espera de
// confirmación»). A diferencia de los otros estados, este se pone a mano, y por eso sí se guarda: va en lo del punto
// (`entrega_puntos.espera_confirmacion`, migración 526) y lo escribe la función de la base, que firma con la persona
// de la sesión. Al marcar el punto terminado o cancelarlo, la base lo saca sola: acá no hay que hacer nada.

export const SIN_526 = "Falta la migración 526 del CDE en esta base.";
const noEsta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");

/**
 * Poner un punto en espera de confirmación, o sacarlo («Ya se confirmó»).
 * @param espera  true la pone; false la saca
 * @returns { punto } —lo del punto como quedó; nada, si no había qué sacar— o { error }
 */
export async function ponerEnEspera(observacionId, espera, quien = null) {
  const { data, error } = await supabase.rpc("entrega_espera_confirmacion", {
    p_observacion: observacionId, p_espera: !!espera, p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null,
  });
  if (error) return { error: noEsta(error) ? SIN_526 : error.message || "No se pudo guardar. Probá de nuevo." };
  return { punto: data?.observacion_id != null ? data : null };
}
