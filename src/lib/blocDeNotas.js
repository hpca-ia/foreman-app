// EL BLOC DE NOTAS: las reglas, sin pantalla ni base.
//
// Hernán, 3/12/2026: «También quiero un block de notas»; «hay veces que se
// toma notas por proyecto, otras generales». Una hoja general y una por
// proyecto, privadas de cada persona, que se guardan solas.

/** La hoja general. Las demás llevan el número de su proyecto. */
export const GENERAL = 0;
/** El tope de una hoja, el mismo que pone la base. */
export const MAXIMO = 100000;

const esDe = (proyectos, id) => (proyectos || []).some(p => Number(p.id) === Number(id));
const porNombre = (a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", { sensitivity: "base" });

/**
 * EN QUÉ HOJA SE ABRE. Si la persona está parada en un proyecto, en la de ese
 * proyecto: es lo que vino a anotar. Si no, en la última que usó; y si esa ya
 * no está entre sus proyectos, en la general.
 */
export function hojaAlAbrir({ aLaVista = null, ultima = null, proyectos = [] } = {}) {
  if (aLaVista != null && esDe(proyectos, aLaVista)) return Number(aLaVista);
  if (ultima != null && ultima !== "" && Number(ultima) !== GENERAL && esDe(proyectos, ultima)) return Number(ultima);
  return GENERAL;
}

/**
 * Las hojas para elegir: la general, después los proyectos donde ya hay algo
 * escrito, después el resto. El proyecto donde la persona está parada va
 * marcado, y aparece arriba aunque todavía no tenga notas.
 */
export function hojasDelBloc({ proyectos = [], conNotas = [], aLaVista = null } = {}) {
  const tiene = new Set((conNotas || []).map(Number));
  const todas = (proyectos || []).map(p => ({ id: Number(p.id), nombre: p.nombre || p.name || `Proyecto ${p.id}`,
    aca: aLaVista != null && Number(p.id) === Number(aLaVista) })).sort(porNombre);
  const arriba = todas.filter(h => h.aca || tiene.has(h.id)).sort((a, b) => (b.aca - a.aca) || porNombre(a, b));
  return { conNotas: arriba, sinNotas: todas.filter(h => !h.aca && !tiene.has(h.id)) };
}

/** Dónde se guarda en este equipo lo que todavía no llegó a la base. */
export const claveDelBorrador = (usuarioId, hoja) => `foreman_bloc_${usuarioId}_${Number(hoja) || 0}`;
export const claveDeLaUltimaHoja = usuarioId => `foreman_bloc_hoja_${usuarioId}`;

export const SEPARADOR_DEL_BORRADOR = "— Lo que había quedado sin guardar en este equipo —";

/**
 * AL ABRIR UNA HOJA CON ALGO SIN GUARDAR EN ESTE EQUIPO (se cortó la señal, se
 * cerró la ventana antes de tiempo). Nunca se pierde lo escrito:
 * - si en la base no cambió nada desde entonces, vuelve lo que se estaba escribiendo;
 * - si mientras tanto se escribió desde otro equipo, quedan las dos cosas, lo
 *   de la base arriba y lo de este equipo abajo, para que la persona decida.
 *
 * @returns { texto, sinGuardar }
 */
export function alRecuperarBorrador({ borrador = null, enLaBase = {} } = {}) {
  const guardado = String(enLaBase?.texto || "");
  const pendiente = borrador && typeof borrador.texto === "string" ? borrador.texto : null;
  if (pendiente == null || pendiente === guardado) return { texto: guardado, sinGuardar: false };
  if ((borrador.base || null) === (enLaBase?.cuando || null)) return { texto: pendiente, sinGuardar: true };
  // Cambió desde otro equipo. Si una de las dos ya contiene a la otra, no hay nada que juntar.
  if (!pendiente.trim() || guardado.includes(pendiente)) return { texto: guardado, sinGuardar: false };
  if (!guardado.trim() || pendiente.includes(guardado)) return { texto: pendiente, sinGuardar: true };
  return { texto: `${guardado}\n\n${SEPARADOR_DEL_BORRADOR}\n${pendiente}`.slice(0, MAXIMO), sinGuardar: true };
}

/** La hora de la última vez que se guardó, corta. */
export function horaCorta(cuando, ahora = new Date()) {
  const d = cuando ? new Date(cuando) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const dos = n => String(n).padStart(2, "0");
  const hora = `${d.getHours()}:${dos(d.getMinutes())}`;
  const mismoDia = d.getFullYear() === ahora.getFullYear() && d.getMonth() === ahora.getMonth() && d.getDate() === ahora.getDate();
  if (mismoDia) return `hoy ${hora}`;
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  return `${d.getDate()} ${MESES[d.getMonth()]}${d.getFullYear() === ahora.getFullYear() ? "" : ` ${d.getFullYear()}`} ${hora}`;
}

/**
 * EL ESTADO, AL LADO DE LO QUE SE ESCRIBE. Se guarda solo: lo que la persona
 * necesita saber es si ya quedó, y si no quedó, que no lo perdió.
 *
 * @returns { texto, mal }
 */
export function estadoEnPalabras({ estado, cuando = null, ahora = new Date() } = {}) {
  if (estado === "abriendo") return { texto: "Abriendo…", mal: false };
  if (estado === "escribiendo" || estado === "guardando") return { texto: "Guardando…", mal: false };
  if (estado === "sin-guardar") return { texto: "Sin guardar todavía: quedó en este equipo y se vuelve a intentar sola.", mal: true };
  const hora = horaCorta(cuando, ahora);
  return { texto: hora ? `Guardado · ${hora}` : "Se guarda sola mientras escribís.", mal: false };
}
