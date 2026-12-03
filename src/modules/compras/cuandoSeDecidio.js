// CUÁNDO SE DECIDIÓ CADA ORDEN, dicho en la lista.
//
// Hernán, 3/12/2026: «sería interesante ver en las aprobadas o negadas, etc.,
// en qué fecha se aprobó, devolvió o negó».
//
// La fila decía en qué estaba la orden y no desde cuándo: para saber qué día
// se aprobó o se devolvió había que abrirla y leer el historial. Ahora cada
// fila lo dice debajo de su estado, con quién lo hizo:
//
//   con el visto   · «aprobada el 1 dic · Ana»      — la fecha y el nombre del visto, que están en la orden
//   devuelta       · «devuelta el 26 nov · Ana»     — el último paso del historial que la devolvió
//   anulada        · «anulada el 3 dic · Ana»       — el último paso del historial que la anuló
//   por aprobar    · «espera el visto desde el 2 dic» — la última vez que llegó a esperar el visto
//
// Si la fecha no está escrita en ningún lado, no se dice nada: no se inventa.
//
// Sin base ni pantalla, para poder probarlo (pruebas/cuandoSeDecidio.test.mjs).

const texto = v => String(v ?? "").trim();
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Los estados cuya fecha sale del historial, y no de la orden. */
export const DEL_HISTORIAL = ["pendiente_aprobacion", "requiere_info", "anulada"];

/**
 * «1 dic», y con el año cuando no es el de hoy: «1 dic 2025». En la hora del
 * aparato de quien mira, como el resto de las fechas de la pantalla.
 *
 * @returns "" si no hay fecha o no se entiende
 */
export function fechaCorta(cuando, hoy = new Date()) {
  if (!cuando) return "";
  const d = new Date(cuando);
  if (isNaN(d.getTime())) return "";
  const anio = d.getFullYear() === hoy.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MESES[d.getMonth()]}${anio}`;
}

/**
 * La última vez que la orden LLEGÓ a un estado viniendo de otro. Un
 * comentario —mismo estado de los dos lados— no es un paso.
 *
 * @returns { cuando, quien } o null
 */
export function ultimoPasoA(historial = [], estado) {
  const pasos = (Array.isArray(historial) ? historial : [])
    .filter(h => h && h.estado_nuevo === estado && h.estado_anterior !== estado && h.created_at)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const h = pasos[pasos.length - 1];
  return h ? { cuando: h.created_at, quien: texto(h.usuario_nombre) } : null;
}

/**
 * La decisión que la fila tiene que contar, según en qué está la orden.
 *
 * @param solicitud  la orden
 * @param historial  sus filas de `compras_historial` (hacen falta para las de DEL_HISTORIAL)
 * @returns { verbo, cuando, quien } o null si no hay una fecha escrita
 */
export function decisionDeLaOrden(solicitud, historial = []) {
  const s = solicitud;
  switch (s?.estado) {
    case "aprobada": case "comprada": case "recibida":
      return s.aprobado_at ? { verbo: "aprobada", cuando: s.aprobado_at, quien: texto(s.aprobador_nombre) } : null;
    case "requiere_info": {
      const p = ultimoPasoA(historial, "requiere_info");
      return p ? { verbo: "devuelta", ...p } : null;
    }
    case "anulada": {
      const p = ultimoPasoA(historial, "anulada");
      return p ? { verbo: "anulada", ...p } : null;
    }
    case "pendiente_aprobacion": {
      // Desde cuándo espera: la última vez que llegó, no la primera. Una
      // devuelta y reenviada espera desde que volvió.
      const p = ultimoPasoA(historial, "pendiente_aprobacion");
      if (p) return { verbo: "espera", cuando: p.cuando, quien: "" };
      return s.enviado_at ? { verbo: "espera", cuando: s.enviado_at, quien: "" } : null;
    }
    default:
      return null;
  }
}

/**
 * Las decisiones de toda la lista, de una sola vez.
 *
 * @param pasos  filas de `compras_historial` de esas órdenes, mezcladas
 * @returns { [idDeLaOrden]: { verbo, cuando, quien } }
 */
export function decisionesDeLasOrdenes(solicitudes = [], pasos = []) {
  const porOrden = new Map();
  for (const h of pasos || []) {
    if (!h) continue;
    const k = Number(h.solicitud_id);
    if (!porOrden.has(k)) porOrden.set(k, []);
    porOrden.get(k).push(h);
  }
  const res = {};
  for (const s of solicitudes || []) {
    const d = s ? decisionDeLaOrden(s, porOrden.get(Number(s.id)) || []) : null;
    if (d) res[s.id] = d;
  }
  return res;
}

/**
 * Lo que dice la fila: «aprobada el 1 dic · Ana». Del nombre va solo la
 * primera palabra: la columna es angosta y en la oficina alcanza.
 *
 * @returns "" si no hay decisión o su fecha no se entiende
 */
export function decisionEnPalabras(decision, hoy = new Date()) {
  const dia = fechaCorta(decision?.cuando, hoy);
  if (!dia) return "";
  if (decision.verbo === "espera") return `espera el visto desde el ${dia}`;
  const quien = texto(decision.quien).split(/\s+/)[0];
  return `${decision.verbo} el ${dia}${quien ? ` · ${quien}` : ""}`;
}
