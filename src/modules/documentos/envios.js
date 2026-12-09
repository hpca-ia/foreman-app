// EL ENVÍO FORMAL (transmittal): reglas, sin pantalla ni base.
//
// Hernán, 9/12/2026: dejar constancia de que tal día se le mandaron tales
// planos, en tal revisión, a tal persona, y para qué. El número y lo que llevó
// los fija la base (migración 508); acá está cómo se dice y cómo se arma la
// constancia.

/** Para qué se manda. El orden es el de la lista de la pantalla. */
export const PROPOSITOS = {
  informacion:  { dice: "Para información",  nota: "No hace falta que conteste" },
  revision:     { dice: "Para revisión",     nota: "Se esperan sus comentarios" },
  aprobacion:   { dice: "Para aprobación",   nota: "Se espera su aprobación" },
  construccion: { dice: "Para construcción", nota: "Es lo que se construye" },
};

export const propositoDice = p => PROPOSITOS[p]?.dice || String(p || "—");

const dia = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Guayaquil" }) : "");
const hora = f => (f ? new Date(f).toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit", timeZone: "America/Guayaquil" }) : "");

/** Por qué no se puede registrar el envío, o "" si está completo. */
export function porQueNoSeManda({ revisiones = [], proposito = "", paraNombre = "" } = {}) {
  if (!revisiones.length) return "Falta elegir qué se manda.";
  if (!PROPOSITOS[proposito]) return "Falta decir para qué se manda.";
  if (!String(paraNombre || "").trim()) return "Falta a quién se le manda.";
  return "";
}

/**
 * Lo que se puede mandar de un proyecto: la revisión vigente de cada documento
 * que tiene una. Lo anulado y lo que no tiene archivo no se manda.
 * @returns [{ documento, revision }]
 */
export function loQueSePuedeMandar(documentos = []) {
  return documentos.filter(d => d?.vigente && !d.vigente.anulada_at).map(d => ({ documento: d, revision: d.vigente }));
}

/**
 * Qué pasó con un envío que fue a un externo con enlace: si abrió el enlace
 * después de que se le mandó, y qué documentos del envío descargó.
 *
 * Solo cuenta lo que pasó DESPUÉS del envío: que hubiera abierto su enlace la
 * semana anterior no dice que vio esto. Sin enlace no hay cómo saberlo, y no
 * se inventa.
 *
 * @param aperturas  [{ que: "abrio" | "descargo", documento_id, created_at }] de ese acceso
 * @returns { hay, abrio, descargados: { [documento_id]: fecha }, dice }
 */
export function seguimientoDe(envio, items = [], aperturas = []) {
  if (!envio?.acceso_id) return { hay: false, abrio: null, descargados: {}, dice: "Sin enlace: no se sabe si lo vio" };
  const despues = aperturas.filter(a => String(a.created_at) >= String(envio.created_at)).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const abrio = despues.find(a => a.que === "abrio")?.created_at || null;
  const suyos = new Set(items.map(i => i.documento_id));
  const descargados = {};
  despues.filter(a => a.que === "descargo" && suyos.has(a.documento_id)).forEach(a => { if (!descargados[a.documento_id]) descargados[a.documento_id] = a.created_at; });
  const n = Object.keys(descargados).length;
  const dice = !abrio && !n ? "Todavía no lo abrió"
    : n ? `Descargó ${n === items.length ? (n === 1 ? "el documento" : `los ${n}`) : `${n} de ${items.length}`}`
    : "Lo abrió, sin descargar";
  return { hay: true, abrio: abrio || (n ? Object.values(descargados).sort()[0] : null), descargados, dice };
}

/**
 * La constancia, armada: lo que va escrito en el PDF. Sale solo de lo que
 * quedó guardado en el envío —nada se vuelve a leer del documento—, así que la
 * constancia de hoy y la de dentro de un año dicen lo mismo.
 *
 * @returns { archivo, titulo, datos: [[etiqueta, valor]], filas: [[n, código, título, revisión, emisión]], nota, pie }
 */
export function constanciaDe({ envio, items = [], proyecto = "", organizacion = "" }) {
  const para = [envio.para_nombre, envio.para_empresa].filter(Boolean).join(" · ");
  const emision = e => (e === "construccion" ? "Para construcción" : e === "revision" ? "En revisión" : "");
  return {
    archivo: `${envio.codigo} - ${String(envio.para_nombre || "").replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "envio"}.pdf`,
    titulo: `Envío de documentos ${envio.codigo}`,
    datos: [
      ["Proyecto", proyecto],
      ["Fecha", `${dia(envio.created_at)}, ${hora(envio.created_at)}`],
      ["De", [envio.enviado_nombre, organizacion].filter(Boolean).join(" · ")],
      ["Para", para + (envio.para_email ? ` · ${envio.para_email}` : "")],
      ["Se envía", propositoDice(envio.proposito)],
    ].filter(([, v]) => String(v || "").trim()),
    filas: [...items].sort((a, b) => String(a.codigo).localeCompare(String(b.codigo))).map((i, n) => [String(n + 1), i.codigo, i.titulo, i.revision, emision(i.emision)]),
    nota: String(envio.nota || "").trim(),
    pie: `${items.length} ${items.length === 1 ? "documento" : "documentos"}. Esta constancia dice qué se envió y en qué revisión, tal como quedó registrado en FOREMAN.`,
  };
}
