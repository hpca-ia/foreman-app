// EL HORARIO DE CADA ACTIVIDAD DEL PUNCH LIST (Hernán, 22/12/2026: «cada
// actividad debe tener hora de ingreso y de salida»): a qué hora entra y a qué
// hora sale quien va a hacer el trabajo. Se guarda con la migración 521, al
// lado de la fecha que la observación ya tenía.
//
// Acá, solo cómo se dice. Lo usan la matriz, la ficha, el PDF, el enlace del
// cliente y la página del responsable externo.

/** «22:00:00» → «22:00». Lo que no es una hora queda vacío. */
export function horaCorta(hora) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hora ?? "").trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : "";
}

/**
 * LAS HORAS MARCADAS. Hernán, 22/12/2026: «Escoger la hora es difícil pues el
 * contador de horas y minutos arranca en minutos random, debe tener horas
 * marcadas como 14:00 a 15:30. No tan exacto como está». La hora no se elige
 * del reloj del aparato: se elige de esta lista, de media en media hora.
 *
 * La lista arranca a las 06:00, cuando empieza el día de una obra, y da la
 * vuelta hasta las 05:30: lo que más se usa queda arriba, y un trabajo de noche
 * (22:00 a 05:30) se elige sin tener que volver al principio.
 */
export const MINUTOS_ENTRE_HORAS = 30;
const DESDE_LAS = 6 * 60, UN_DIA = 24 * 60;
export const HORAS_MARCADAS = Array.from({ length: UN_DIA / MINUTOS_ENTRE_HORAS }, (_, i) => {
  const m = (DESDE_LAS + i * MINUTOS_ENTRE_HORAS) % UN_DIA;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
});

/**
 * Las horas que ofrece un casillero: las marcadas y, si la que ya tiene no es
 * una de ellas —las 19:43 que puso FOREMAN al marcarse resuelto, un 22:10
 * escrito antes de este cambio—, también esa, en su lugar. Nada guardado se
 * pierde ni se redondea por abrir la lista.
 */
export function horasParaElegir(valor = "") {
  const suya = horaCorta(valor);
  if (!suya || HORAS_MARCADAS.includes(suya)) return HORAS_MARCADAS;
  const lugar = h => { const [hh, mm] = h.split(":").map(Number); return (hh * 60 + mm - DESDE_LAS + UN_DIA) % UN_DIA; };
  return [...HORAS_MARCADAS, suya].sort((a, b) => lugar(a) - lugar(b));
}

/** «22:00 a 05:30», «ingreso 22:00», «salida 05:30» o nada. */
export function horarioDice(punto) {
  const entra = horaCorta(punto?.hora_ingreso), sale = horaCorta(punto?.hora_salida);
  if (entra && sale) return `${entra} a ${sale}`;
  return entra ? `ingreso ${entra}` : sale ? `salida ${sale}` : "";
}

/**
 * La fecha y el horario juntos, como se le dice a quien lo lee de afuera:
 * «para el 27 dic · 22:00 a 05:30», «para el 27 dic», «horario: ingreso 22:00» o nada.
 * @param fecha  la fecha ya escrita («27 dic»), o vacío
 */
export function paraCuandoDice(fecha, punto) {
  const horario = horarioDice(punto);
  if (fecha) return `para el ${fecha}${horario ? ` · ${horario}` : ""}`;
  return horario ? `horario: ${horario}` : "";
}
