// LO DEL PUNCH LIST QUE SE VE POR UN ENLACE: el acuerdo de cada punto, su fecha
// y su número (Hernán, 22/12/2026: «fechas y acuerdos las organizo
// manualmente»; y el cliente ve todos los puntos).
//
// Lo usan el enlace del cliente (portal.js) y la página del responsable
// externo (_entregaDelExterno.js). El acuerdo vive en `entrega_puntos`
// (migración 520): la 520 se corre ANTES de publicar esto. Igual, si esa tabla
// no contesta, la página sale sin acuerdos: nunca se queda en blanco por esto.
//
// QUÉ VE EL CLIENTE DE MÁS, y solo en los puntos de una lista de entrega:
//   · el ACUERDO, que es lo que se quedó con él;
//   · PARA CUÁNDO (`fecha_limite`): en las observaciones de una visita esa
//     fecha es interna y no sale;
//   · el HORARIO: a qué hora ingresa y a qué hora sale quien va a hacer el
//     trabajo (Hernán, 22/12/2026: «cada actividad debe tener hora de ingreso
//     y de salida»). Vive en `entrega_puntos` desde la migración 521; se pide
//     aparte del acuerdo, así que si la 521 no está, la página sale igual, con
//     sus acuerdos y sin horarios;
//   · LA REALIZACIÓN Y CUÁNDO CULMINÓ (Hernán, 22/12/2026: «Hay que poner fecha
//     de realización y hora de realización. TAMBIÉN puede suponer cuándo y hora
//     que se culminó»): lo que alguien escribió a mano en `entrega_puntos`
//     (migración 523). Se pide aparte, así que sin la 523 la página sale igual.
//     Acá van los cuatro casilleros como están: qué se muestra —lo escrito o,
//     si no hay, el momento en que el punto se marcó resuelto— lo decide la
//     página (realizacion.js), igual que la pantalla de FOREMAN;
//   · si está EN ESPERA DE CONFIRMACIÓN (Hernán, 26/12/2026: «ponme un botón
//     de estado que sea en espera de confirmación»): es un sí o un no de
//     `entrega_puntos` (migración 526). Se pide aparte, así que sin la 526 la
//     página sale igual y ningún punto figura en espera;
//   · el NÚMERO del punto, el mismo de la pantalla y del PDF —se cuenta sobre
//     la lista entera, también lo que él no ve—, para que «el 7» sea el mismo
//     punto para todos.
import { rest } from "./_supabase.js";

export const ENTREGA = "entrega";
const TANDA = 1000;
const limpio = t => String(t ?? "").trim();
const numeros = ids => [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
const filasDe = async r => (r?.ok ? (await r.json().catch(() => [])) || [] : []);

/**
 * Los acuerdos de esos puntos.
 * @returns { [observacion_id]: texto }; lo que no tiene acuerdo no figura
 */
export async function acuerdosDe(ids = [], leer = rest) {
  const todos = numeros(ids);
  const salida = {};
  for (let i = 0; i < todos.length; i += 150) {
    try {
      const filas = await filasDe(await leer(`entrega_puntos?observacion_id=in.(${todos.slice(i, i + 150).join(",")})&acuerdo=not.is.null&select=observacion_id,acuerdo`));
      for (const f of Array.isArray(filas) ? filas : []) if (f && limpio(f.acuerdo)) salida[f.observacion_id] = limpio(f.acuerdo);
    } catch { /* sin acuerdos: la página sale igual */ }
  }
  return salida;
}

const hora = h => { const m = /^(\d{1,2}):(\d{2})/.exec(limpio(h)); return m ? `${m[1].padStart(2, "0")}:${m[2]}` : ""; };

/**
 * La hora de ingreso y la de salida de esos puntos, como «08:30».
 * @returns { [observacion_id]: { hora_ingreso, hora_salida } }; lo que no tiene horario no figura
 */
export async function horariosDe(ids = [], leer = rest) {
  const todos = numeros(ids);
  const salida = {};
  for (let i = 0; i < todos.length; i += 150) {
    try {
      const filas = await filasDe(await leer(`entrega_puntos?observacion_id=in.(${todos.slice(i, i + 150).join(",")})&select=observacion_id,hora_ingreso,hora_salida`));
      for (const f of Array.isArray(filas) ? filas : []) {
        const suyo = f ? { hora_ingreso: hora(f.hora_ingreso), hora_salida: hora(f.hora_salida) } : null;
        if (suyo && (suyo.hora_ingreso || suyo.hora_salida)) salida[f.observacion_id] = suyo;
      }
    } catch { /* sin horarios: la página sale igual */ }
  }
  return salida;
}

/**
 * Cuáles de esos puntos puso alguien en espera de confirmación (migración 526).
 * @returns { [observacion_id]: true }; lo que no espera no figura
 */
export async function enEsperaDe(ids = [], leer = rest) {
  const todos = numeros(ids);
  const salida = {};
  for (let i = 0; i < todos.length; i += 150) {
    try {
      const filas = await filasDe(await leer(`entrega_puntos?observacion_id=in.(${todos.slice(i, i + 150).join(",")})&espera_confirmacion=is.true&select=observacion_id`));
      for (const f of Array.isArray(filas) ? filas : []) if (f && f.observacion_id != null) salida[f.observacion_id] = true;
    } catch { /* sin la espera: la página sale igual */ }
  }
  return salida;
}

const dia = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(limpio(d)); return m ? `${m[1]}-${m[2]}-${m[3]}` : ""; };

/**
 * La realización y cuándo culminó de esos puntos, lo escrito a mano: las fechas como «2026-12-26» y las horas como «22:10».
 * @returns { [observacion_id]: { realizacion_fecha, realizacion_hora, culmino_fecha, culmino_hora } }; lo que no tiene nada no figura
 */
export async function realizadosDe(ids = [], leer = rest) {
  const todos = numeros(ids);
  const salida = {};
  for (let i = 0; i < todos.length; i += 150) {
    try {
      const filas = await filasDe(await leer(`entrega_puntos?observacion_id=in.(${todos.slice(i, i + 150).join(",")})&select=observacion_id,realizacion_fecha,realizacion_hora,culmino_fecha,culmino_hora`));
      for (const f of Array.isArray(filas) ? filas : []) {
        const suyo = f ? { realizacion_fecha: dia(f.realizacion_fecha), realizacion_hora: hora(f.realizacion_hora), culmino_fecha: dia(f.culmino_fecha), culmino_hora: hora(f.culmino_hora) } : null;
        if (suyo && Object.values(suyo).some(Boolean)) salida[f.observacion_id] = suyo;
      }
    } catch { /* sin la realización: la página sale igual */ }
  }
  return salida;
}

/** Los cuatro casilleros de un punto, siempre los cuatro (vacíos si no hay). */
export const realizadoDe = (realizados, id) => ({
  realizacion_fecha: realizados?.[id]?.realizacion_fecha || "", realizacion_hora: realizados?.[id]?.realizacion_hora || "",
  culmino_fecha: realizados?.[id]?.culmino_fecha || "", culmino_hora: realizados?.[id]?.culmino_hora || "",
});

/**
 * El número de cada punto en su lista: en el orden en que se anotó, contando
 * la lista ENTERA. Es la misma cuenta que `numerosDeLaLista` (listaDeEntrega.js).
 * @param puntos  [{ id, recorrida_id }] de todas las observaciones de esas listas
 * @returns { [observacion_id]: número }
 */
export function numerosPorLista(puntos = []) {
  const enOrden = (Array.isArray(puntos) ? puntos : []).filter(p => p && p.id != null).sort((a, b) => Number(a.id) - Number(b.id));
  const van = {}, salida = {};
  for (const p of enOrden) {
    van[p.recorrida_id] = (van[p.recorrida_id] || 0) + 1;
    salida[p.id] = van[p.recorrida_id];
  }
  return salida;
}

/**
 * Las observaciones que ve el cliente, con lo del punch list en las que son de
 * una lista de entrega. Las demás quedan como siempre, sin la fecha interna.
 * Sin base: se puede probar sola.
 *
 * @param observaciones  las visibles para el cliente, con `fecha_limite`
 * @param recorridas     [{ id, tipo }]
 * @param acuerdos       { [observacion_id]: texto }
 * @param numerosDeCada  { [observacion_id]: número }
 * @param horarios       { [observacion_id]: { hora_ingreso, hora_salida } }
 * @param realizados     { [observacion_id]: { realizacion_fecha, realizacion_hora, culmino_fecha, culmino_hora } }
 * @param motivos        { [observacion_id]: texto }: por qué no se hace un punto CANCELADO. Solo de esos: en uno terminado, esa nota es de quien lo arregló y no es para el cliente
 * @param enEspera       { [observacion_id]: true }: los que alguien puso en espera de confirmación
 */
export function conLoDelPunchList(observaciones = [], recorridas = [], acuerdos = {}, numerosDeCada = {}, horarios = {}, realizados = {}, motivos = {}, enEspera = {}) {
  const deEntrega = new Set((Array.isArray(recorridas) ? recorridas : []).filter(r => r && r.tipo === ENTREGA).map(r => String(r.id)));
  return (Array.isArray(observaciones) ? observaciones : []).map(o => {
    const { fecha_limite: limite, ...resto } = o || {};
    if (!deEntrega.has(String(resto.recorrida_id))) return resto;
    return {
      ...resto, fecha_limite: limite || null, acuerdo: acuerdos[resto.id] || "", numero: numerosDeCada[resto.id] ?? null,
      hora_ingreso: horarios[resto.id]?.hora_ingreso || "", hora_salida: horarios[resto.id]?.hora_salida || "",
      espera_confirmacion: enEspera[resto.id] === true,
      ...realizadoDe(realizados, resto.id),
      ...(resto.estado === "anulada" ? { cierre_nota: motivos[resto.id] || "" } : {}),
    };
  });
}

/** Por qué no se hace cada punto cancelado: { [observacion_id]: texto }. De los demás, nada. */
export function motivosDe(puntos = []) {
  return Object.fromEntries((Array.isArray(puntos) ? puntos : []).filter(p => p && p.estado === "anulada" && String(p.cierre_nota || "").trim())
    .map(p => [p.id, String(p.cierre_nota).trim()]));
}

/** Lo mismo, leyendo de la base lo que hace falta. Si no hay ninguna lista de entrega, no lee nada. */
export async function conSusAcuerdos(observaciones = [], recorridas = [], leer = rest) {
  const listas = numeros((Array.isArray(recorridas) ? recorridas : []).filter(r => r && r.tipo === ENTREGA).map(r => r.id));
  const suyas = (Array.isArray(observaciones) ? observaciones : []).filter(o => o && listas.includes(Number(o.recorrida_id)));
  if (!suyas.length) return conLoDelPunchList(observaciones, recorridas);
  let puntos = [];
  try {
    for (let desde = 0; desde < 20 * TANDA; desde += TANDA) {
      const tanda = await filasDe(await leer(`obra_observaciones?recorrida_id=in.(${listas.join(",")})&select=id,recorrida_id,estado,cierre_nota&order=id&limit=${TANDA}&offset=${desde}`));
      puntos.push(...tanda);
      if (tanda.length < TANDA) break;
    }
  } catch { puntos = []; }
  const ids = suyas.map(o => o.id);
  const [acuerdos, horarios, realizados, enEspera] = await Promise.all([acuerdosDe(ids, leer), horariosDe(ids, leer), realizadosDe(ids, leer), enEsperaDe(ids, leer)]);
  return conLoDelPunchList(observaciones, recorridas, acuerdos, numerosPorLista(puntos), horarios, realizados, motivosDe(puntos), enEspera);
}
