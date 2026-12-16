// LA FECHA DUDOSA DE UN DOCUMENTO.
//
// Hernán, 15/12/2026: «¿el llenado de fechas debería ser por mes, no por
// número? Pon eso en Alertas para arreglo». En Ecuador el papel pone primero
// el día: 01/12/2026 es el 1 de diciembre. Leído al revés queda el 12 de
// enero, y al cerrar la planilla de noviembre ese gasto de diciembre se
// quedaba adentro. Pasó con gastos de caja chica cargados en noviembre y
// diciembre de 2026.
//
// La señal: la fecha está lejos de cuando se cargó el papel y, con el día y
// el mes al revés (o con el año de la carga), cae justo. Una fecha que es de
// después de cuando se cargó tampoco puede ser: un papel no viene del futuro.
// Una fecha vieja sin otra lectura cercana no se marca: puede ser un papel
// viejo que se cargó tarde.

export const DIAS = 20;

/** Lo que se le dice a NOVA cada vez que lee la fecha de un papel. */
export const FECHA_DEL_PAPEL = 'En Ecuador el papel pone primero el día: 01/12/2026 es el 1 de diciembre de 2026, "2026-12-01", nunca "2026-01-12".';
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const dia = v => String(v || "").slice(0, 10);
const partes = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia(iso));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
};
const armar = (y, m, d) => {
  const f = new Date(Date.UTC(y, m - 1, d));
  if (f.getUTCFullYear() !== y || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return f.toISOString().slice(0, 10);
};
const entre = (a, b) => Math.round((Date.parse(`${dia(a)}T00:00:00Z`) - Date.parse(`${dia(b)}T00:00:00Z`)) / 86400000);

/** «1 de diciembre de 2026», de un AAAA-MM-DD. Vacío si no es una fecha. */
export function enLetras(iso, { conDia = false } = {}) {
  const p = partes(iso);
  if (!p || !armar(p.y, p.m, p.d)) return "";
  const texto = `${p.d} de ${MESES[p.m - 1]} de ${p.y}`;
  if (!conDia) return texto;
  const semana = DIAS_SEMANA[new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay()];
  return `${semana[0].toUpperCase()}${semana.slice(1)} ${texto}`;
}

/** El día en Ecuador (UTC−5, sin horario de verano) de una marca de tiempo. */
export function diaDeEcuador(marca) {
  const t = Date.parse(marca || "");
  if (!Number.isFinite(t)) return "";
  return new Date(t - 5 * 3600000).toISOString().slice(0, 10);
}

/**
 * ¿Esta fecha está bien, mirada desde el día en que se cargó el papel?
 *
 * @param fecha       la del documento, AAAA-MM-DD
 * @param referencia  el día en que se cargó (o hoy, mientras se carga)
 * @returns null si no hay nada que decir, o
 *   { dice, seria, porQue: "al_reves" | "anio" | "despues", texto }
 *   `seria` es la fecha que probablemente dice el papel (null en «despues»).
 */
export function fechaDudosa(fecha, referencia, dias = DIAS) {
  const f = partes(fecha), r = partes(referencia);
  if (!f || !r || !armar(f.y, f.m, f.d) || !armar(r.y, r.m, r.d)) return null;
  const lejos = entre(fecha, referencia);
  if (Math.abs(lejos) <= dias) return null;

  const candidatas = [];
  // Día y mes al revés: solo si el día podría ser un mes.
  if (f.d <= 12 && f.d !== f.m) {
    for (const y of new Set([f.y, r.y])) candidatas.push({ porQue: "al_reves", seria: armar(y, f.d, f.m) });
  }
  // El año equivocado, con el mismo día y mes.
  for (const y of [r.y, r.y - 1]) if (y !== f.y) candidatas.push({ porQue: "anio", seria: armar(y, f.m, f.d) });
  const cerca = candidatas.filter(c => c.seria && Math.abs(entre(c.seria, referencia)) <= dias)
    .sort((a, b) => Math.abs(entre(a.seria, referencia)) - Math.abs(entre(b.seria, referencia)));
  const dice = dia(fecha), cargada = enLetras(referencia);
  if (cerca.length) {
    const { porQue, seria } = cerca[0];
    const texto = porQue === "al_reves"
      ? `Dice ${enLetras(dice)} y se cargó el ${cargada}. ¿Es el ${enLetras(seria)}? En Ecuador el papel pone primero el día.`
      : `Dice ${enLetras(dice)} y se cargó el ${cargada}. ¿Es el ${enLetras(seria)}?`;
    return { dice, seria, porQue, texto };
  }
  if (lejos > 0) {
    return { dice, seria: null, porQue: "despues",
      texto: `Dice ${enLetras(dice)} y se cargó el ${cargada}: un papel no puede ser de después. Se abre y se corrige.` };
  }
  return null;
}

/** La de un documento del control: contra el día en que se cargó, salvo que alguien ya dijo que está bien. */
export function fechaDudosaDelDocumento(f) {
  if (!f || f.fecha_revisada_at) return null;
  return fechaDudosa(f.fecha, diaDeEcuador(f.created_at));
}

/** Lo que se escribe al corregirla, o al decir que está bien. */
export function alCorregirLaFecha(seria, quien, ahora = new Date().toISOString()) {
  return { fecha: seria, fecha_revisada_at: ahora, fecha_revisada_por: quien?.name || quien?.nombre || null };
}
export function alDecirQueEstaBien(quien, ahora = new Date().toISOString()) {
  return { fecha_revisada_at: ahora, fecha_revisada_por: quien?.name || quien?.nombre || null };
}
