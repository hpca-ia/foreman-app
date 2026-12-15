// Lo de Gestión técnica al unir dos proyectos repetidos (migración 517).
//
// Los documentos, las consultas y las observaciones del proyecto que se va los
// muda la base, todo junto o nada, con `cde_mudar_proyecto`: varias de esas
// tablas el equipo no las escribe, y un documento que quien une no ve por su
// cargo también tiene que viajar.
//
// Se llama dos veces. Primero mirando, antes de que «Unir» toque ninguna otra
// tabla: si no se puede —dos documentos con el mismo código, consultas o
// envíos numerados en los dos— no se une nada, en vez de dejarlo a medias.
// Después, de verdad.
//
// No importa la conexión: la recibe. Así se prueba con una de mentira.

/** La base todavía no tiene la función: la 517 no se corrió ahí. Se sigue como antes. */
const faltaLaFuncion = e => e?.code === "PGRST202" || e?.code === "42883" || /could not find the function|function .* does not exist/i.test(e?.message || "");

const llamar = async (base, de, a, soloMirar) => {
  const { data, error } = await base.rpc("cde_mudar_proyecto", soloMirar ? { p_de: de, p_a: a, p_solo_mirar: true } : { p_de: de, p_a: a });
  if (error) return faltaLaFuncion(error) ? { falta: true } : { error: error.message || "No se pudo mudar lo de Gestión técnica." };
  return {
    movido: Object.fromEntries(Object.entries(data?.movido || {}).filter(([, n]) => Number(n) > 0)),
    avisos: Array.isArray(data?.avisos) ? data.avisos.filter(Boolean) : [],
  };
};

/**
 * ¿Se puede unir, por el lado de Gestión técnica? No mueve nada.
 * @returns { error } si no se puede · { falta: true } si la base no tiene la 517 · { movido, avisos } con lo que mudaría
 */
export const mirarLoDelCde = (base, de, a) => llamar(base, de, a, true);

/**
 * Pasa lo de Gestión técnica del proyecto `de` al proyecto `a`.
 * @returns { error } · { falta: true } · { movido: {tabla: n}, avisos: string[] }
 */
export const mudarLoDelCde = (base, de, a) => llamar(base, de, a, false);
