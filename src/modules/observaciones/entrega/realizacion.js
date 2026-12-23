// LA REALIZACIÓN DE CADA PUNTO DEL PUNCH LIST Y CUÁNDO CULMINÓ (Hernán,
// 22/12/2026: «Hay que poner fecha de realización y hora de realización.
// TAMBIÉN puede suponer cuándo y hora que se culminó». Se le preguntó con tres
// ejemplos y eligió la C: dos momentos, y «culminó» lo pone FOREMAN solo
// cuando el punto se marca terminado, y se puede corregir).
//
// La fecha y el horario de siempre (horario.js) son lo PLANIFICADO. Esto es lo
// que PASÓ, con sus palabras:
//
//   · LA REALIZACIÓN: la fecha y la hora en que se hizo el trabajo. Se escribe
//     a mano.
//   · CULMINÓ: la fecha y la hora en que se terminó. Si nadie la escribió,
//     FOREMAN SUPONE que fue cuando el punto se marcó terminado: ese momento ya
//     está en la observación (`resuelta_at`) y se lee de ahí, en hora de
//     Ecuador. No se copia a ningún lado: si el punto vuelve a «en proceso»,
//     lo supuesto se va solo.
//
// LO ESCRITO A MANO MANDA, casillero por casillero: se puede corregir solo la
// hora y dejar la fecha que puso FOREMAN. La hora supuesta vale mientras la
// fecha sea la del día en que se marcó terminado: con otra fecha a mano, esa
// hora ya no dice nada y el casillero queda vacío.
//
// Acá, solo las reglas y cómo se dice. Lo usan la matriz, la ficha, el PDF, el
// enlace del cliente y la página del responsable externo: en todos dice lo
// mismo. La base es la migración 523.
import { horaCorta } from "./horario.js";

export const SIN_523 = "Falta la migración 523 del CDE en esta base.";

const limpio = t => String(t ?? "").trim();

/** «2026-12-26», o vacío si no es una fecha así. */
export function diaLimpio(dia) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(limpio(dia));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
}

/**
 * Un instante («2026-12-27T06:40:00Z»), en la fecha y la hora de Ecuador:
 * { fecha: "2026-12-27", hora: "01:40" }. Lo que no es un instante da null.
 * Ecuador no cambia la hora en el año: siempre son cinco horas menos.
 */
export function enEcuador(instante) {
  const t = instante instanceof Date ? instante.getTime() : Date.parse(limpio(instante));
  if (!Number.isFinite(t)) return null;
  const alla = new Date(t - 5 * 3600 * 1000).toISOString();
  return { fecha: alla.slice(0, 10), hora: alla.slice(11, 16) };
}

/** La realización de un punto, que es lo escrito a mano: { fecha, hora } (vacíos si no hay). */
export function realizacionDe(punto) {
  return { fecha: diaLimpio(punto?.realizacion_fecha), hora: horaCorta(punto?.realizacion_hora) };
}

/** El momento en que el punto se marcó terminado, si hoy está terminado o ya cerrado (en la base, `resuelta` o `verificada`); si no, null. */
export function seMarcoResuelto(observacion) {
  return ["resuelta", "verificada"].includes(observacion?.estado) ? enEcuador(observacion?.resuelta_at) : null;
}

/**
 * Cuándo culminó un punto: lo escrito a mano y, en lo que falte, lo que supone
 * FOREMAN.
 *
 * @param punto        lo del punto: { culmino_fecha, culmino_hora }
 * @param observacion  la observación: { estado, resuelta_at }. En el enlace
 *                     del cliente y en la página del externo es el mismo objeto.
 * @returns { fecha, hora, aMano: { fecha, hora }, loPusoForeman: { fecha, hora } }
 *          `aMano` dice qué casilleros escribió alguien; `loPusoForeman`, cuáles supuso FOREMAN.
 */
export function culminoDe(punto, observacion = punto) {
  const suya = { fecha: diaLimpio(punto?.culmino_fecha), hora: horaCorta(punto?.culmino_hora) };
  const supuesto = seMarcoResuelto(observacion);
  const fecha = suya.fecha || supuesto?.fecha || "";
  // La hora supuesta es la de ESE día: con otra fecha escrita a mano, no se supone.
  const valeLaHora = !!supuesto && fecha === supuesto.fecha;
  const hora = suya.hora || (valeLaHora ? supuesto.hora : "");
  return {
    fecha, hora,
    aMano: { fecha: !!suya.fecha, hora: !!suya.hora },
    loPusoForeman: { fecha: !suya.fecha && !!fecha, hora: !suya.hora && !!hora },
  };
}

/** Lo que se dice al lado de «culminó» cuando algo lo puso FOREMAN; si todo es a mano o no hay nada, vacío. */
export function loQuePusoForemanDice(culmino) {
  const f = !!culmino?.loPusoForeman?.fecha, h = !!culmino?.loPusoForeman?.hora;
  if (f && h) return "lo puso FOREMAN";
  return f ? "la fecha la puso FOREMAN" : h ? "la hora la puso FOREMAN" : "";
}

/**
 * En la ficha, de dónde salió lo que dice «culminó»: lo supuso FOREMAN, lo
 * escribió alguien, o todavía no hay nada.
 * @param quienLoMarco     quién marcó el punto terminado
 * @param quienLoEscribio  quién escribió «culminó» a mano, y `cuando` (ya escrito)
 * @param corrige          quien lo lee puede corregirlo (edita el proyecto)
 */
export function deDondeSalioCulminoDice(culmino, { quienLoMarco = "", quienLoEscribio = "", cuando = "", corrige = true } = {}) {
  const f = !!culmino?.loPusoForeman?.fecha, h = !!culmino?.loPusoForeman?.hora;
  if (f || h) {
    const que = f && h ? "La fecha y la hora las puso FOREMAN" : f ? "La fecha la puso FOREMAN" : "La hora la puso FOREMAN";
    return `${que}: es cuando ${limpio(quienLoMarco) || "alguien"} lo marcó terminado.${corrige ? " Si no fue entonces, corregilo acá." : ""}`;
  }
  if (culmino?.aMano?.fecha || culmino?.aMano?.hora) return limpio(quienLoEscribio) ? `Lo escribió ${limpio(quienLoEscribio)}${cuando ? ` el ${cuando}` : ""}.` : "";
  return `Cuando el punto se marque terminado, FOREMAN pone acá esa fecha y esa hora${corrige ? ", y se puede corregir" : ""}.`;
}

/**
 * Culminó antes de la realización: casi seguro hay una fecha o una hora mal
 * puesta. Solo se avisa; se guarda igual.
 */
export function culminoAntesDeLaRealizacion(punto, observacion = punto) {
  const r = realizacionDe(punto), c = culminoDe(punto, observacion);
  if (!r.fecha || !c.fecha) return false;
  if (c.fecha !== r.fecha) return c.fecha < r.fecha;
  return !!r.hora && !!c.hora && c.hora < r.hora;
}

/** ¿Le falta la realización? (ni la fecha ni la hora) */
export function sinRealizacion(punto) {
  const r = realizacionDe(punto);
  return !r.fecha && !r.hora;
}

const igual = dia => dia;

/**
 * Un momento, escrito: «26 dic · 22:10», «26 dic», «22:10» o nada.
 * @param fechaComo  cómo escribe una fecha («2026-12-26») quien lo muestra
 */
export function momentoDice(momento, fechaComo = igual) {
  return [momento?.fecha ? fechaComo(momento.fecha) : "", momento?.hora || ""].filter(Boolean).join(" · ");
}

/**
 * Lo que pasó con el punto, como se le dice a quien lo lee de afuera:
 * «Realización: 26 dic · 22:10 · Culminó: 27 dic · 01:40», una sola de las dos, o nada.
 */
export function loQuePasoDice(punto, observacion = punto, fechaComo = igual) {
  const r = momentoDice(realizacionDe(punto), fechaComo), c = momentoDice(culminoDe(punto, observacion), fechaComo);
  return [r ? `Realización: ${r}` : "", c ? `Culminó: ${c}` : ""].filter(Boolean).join(" · ");
}
