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
