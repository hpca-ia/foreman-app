// LOS COMENTARIOS DE UN PUNTO DEL PUNCH LIST (Hernán, 23/12/2026: «Comentarios
// solo 1 campo. Se pueden adicionar»).
//
// Un solo casillero para escribir. Cada comentario que se agrega queda en la
// lista, debajo de los anteriores, con el día y quién lo escribió.
//
// Se guardan todos juntos, uno por renglón, en el lugar de siempre: el
// «acuerdo» del punto (migración 520). Es el mismo texto que la matriz muestra
// en «Comentarios» y el que el cliente ve en su enlace. Por eso no hizo falta
// ninguna migración, y lo que ya estaba escrito sigue ahí: cada renglón es un
// comentario.
//
// Acá, solo las reglas. Sin pantalla ni base.

/** Hasta dónde llega un comentario. */
export const LARGO_DE_UN_COMENTARIO = 500;
/** Lo que entra entre todos los de un punto: lo dice la base (migración 520). */
export const LARGO_DE_LOS_COMENTARIOS = 2000;

const prolijo = t => String(t ?? "").replace(/[ \t]+/g, " ").trim();

/** Los comentarios de un punto, del más viejo al más nuevo: uno por renglón escrito. */
export function comentariosDe(acuerdo) {
  return String(acuerdo ?? "").split(/\r?\n/).map(prolijo).filter(Boolean);
}

/** «23/12», de «2026-12-23»; lo que no es una fecha así, vacío. */
const diaYMes = dia => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dia ?? "").trim());
  return m ? `${m[3]}/${m[2]}` : "";
};
const primerNombre = quien => prolijo(quien).split(" ")[0] || "";

/**
 * Todos los comentarios con uno más, al final: «23/12 Hernán: lo que escribió».
 * Uno vacío no cambia nada.
 * @param quien  el nombre de quien lo escribe: va su primer nombre
 * @param hoy    el día en que lo escribe, como «2026-12-23»
 * @returns el texto entero, como se guarda
 */
export function sumarComentario(acuerdo, texto, { quien = "", hoy = "" } = {}) {
  const nuevo = String(texto ?? "").replace(/\s+/g, " ").trim();
  const antes = comentariosDe(acuerdo);
  if (!nuevo) return antes.join("\n");
  const firma = [diaYMes(hoy), primerNombre(quien)].filter(Boolean).join(" ");
  return [...antes, firma ? `${firma}: ${nuevo}` : nuevo].join("\n");
}

/** ¿Entra uno más? Si no, hay que acortar alguno de los anteriores. */
export function entraOtroComentario(acuerdo, texto, datos = {}) {
  return sumarComentario(acuerdo, texto, datos).length <= LARGO_DE_LOS_COMENTARIOS;
}
