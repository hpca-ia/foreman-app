// LAS OBSERVACIONES SOBRE EL PLANO: reglas, sin pantalla ni base.
//
// Hernán, 9/12/2026, al aprobar el diseño del módulo 2 («Sí, con tus
// propuestas»): una observación de obra se marca tocando el plano. Cada pin es
// una observación del módulo de ADMIN (Observaciones de obra) en un punto de
// una revisión; dónde está lo guarda la migración 511.

/** Lo que sigue pendiente: lo verificado y lo anulado ya no molestan. Igual que ABIERTAS_OBS de ADMIN. */
export const PENDIENTES = ["abierta", "en_proceso", "resuelta"];

/** El color de cada estado en el plano. Lo anulado no se ve. */
export const COLOR_DEL_PIN = { abierta: "#C0392B", en_proceso: "#D97706", resuelta: "#2563EB", verificada: "#15803D" };

const redondear = n => Math.round(n * 100000) / 100000;

/**
 * El punto tocado, de 0 a 1 sobre la hoja: así no depende del zoom ni de la
 * pantalla. null si se tocó afuera de la hoja.
 * @param rect  lo que da getBoundingClientRect() de la hoja dibujada
 */
export function puntoEn(rect, clientX, clientY) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
  return { x: redondear(x), y: redondear(y) };
}

/** ¿Fue un toque, y no un arrastre? Se movió menos de 8 píxeles y duró menos de lo que dura un toque. */
export const esToque = (inicio, fin, ms = 600) =>
  !!inicio && !!fin && Math.hypot(fin.x - inicio.x, fin.y - inicio.y) < 8 && (fin.t - inicio.t) < ms;

/** El zoom, entre 1 (la hoja entera a lo ancho) y 6. */
export const zoomEntre = z => Math.max(1, Math.min(6, Math.round((Number(z) || 1) * 100) / 100));

/**
 * Dónde dejar el desplazamiento para que, al cambiar el zoom, el punto que
 * está bajo los dedos —o en el medio de la pantalla— se quede quieto.
 * @param cx, cy  ese punto, medido desde la esquina del marco
 */
export function desplazamientoAl({ viejo, nuevo, scrollLeft = 0, scrollTop = 0, cx = 0, cy = 0 }) {
  const f = (Number(nuevo) || 1) / (Number(viejo) || 1);
  return { left: Math.max(0, (scrollLeft + cx) * f - cx), top: Math.max(0, (scrollTop + cy) * f - cy) };
}

/**
 * Los pines que se ven en una revisión —y en una hoja, si se dice cuál—: sin
 * los de observaciones anuladas; con `soloPendientes`, solo lo que falta.
 */
export function pinesQueSeVen(pines = [], { revisionId, hoja = null, soloPendientes = false } = {}) {
  return (Array.isArray(pines) ? pines : []).filter(p => p?.revision_id === revisionId
    && (hoja == null || Number(p.hoja) === Number(hoja))
    && p.observacion && p.observacion.estado !== "anulada"
    && (!soloPendientes || PENDIENTES.includes(p.observacion.estado)));
}

/**
 * El número de cada pin en su revisión, en el orden en que se marcaron. Cuenta
 * también los anulados, para que un número no cambie cuando se anula otro: el
 * 7 de la lista de entrega es el 7 del plano.
 * @returns { [pinId]: número }
 */
export function numeros(pines = [], revisionId) {
  const suyos = (Array.isArray(pines) ? pines : []).filter(p => p?.revision_id === revisionId)
    .sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")) || Number(a.id) - Number(b.id));
  return Object.fromEntries(suyos.map((p, i) => [p.id, i + 1]));
}

/** Dónde está, en palabras, para la observación: «En el plano RBG-ARQ-101 rev B · hoja 2». */
export function ubicacionDe(codigo, revision, hoja = 1, hojas = 1) {
  return `En el plano ${String(codigo || "").trim()} rev ${String(revision || "").trim()}${Number(hojas) > 1 ? ` · hoja ${hoja}` : ""}`;
}

/** La revisión que la vigente reemplazó: la anterior más nueva que no se anuló. */
export function revisionAnterior(revisiones = [], vigente) {
  if (!vigente) return null;
  const cuando = r => String(r?.created_at || "");
  return (Array.isArray(revisiones) ? revisiones : [])
    .filter(r => r && r.id !== vigente.id && !r.anulada_at && (cuando(r) < cuando(vigente) || (cuando(r) === cuando(vigente) && r.id < vigente.id)))
    .sort((a, b) => cuando(b).localeCompare(cuando(a)) || b.id - a.id)[0] || null;
}

/**
 * Los pines de la revisión anterior que siguen pendientes y todavía no están
 * en la nueva: lo que FOREMAN ofrece pasar al subir una revisión (Hernán,
 * 9/12/2026: que pregunte, y se pasen con un toque). Lo cerrado se queda en la
 * anterior, como historia.
 */
export function porPasar(pines = [], anterior, nueva) {
  if (!anterior || !nueva) return [];
  const yaEstan = new Set((Array.isArray(pines) ? pines : []).filter(p => p?.revision_id === nueva.id).map(p => p.observacion_id));
  return pinesQueSeVen(pines, { revisionId: anterior.id, soloPendientes: true }).filter(p => !yaEstan.has(p.observacion_id));
}

/**
 * Cuántas observaciones pendientes tiene cada documento en su revisión
 * vigente. Para la lista de Documentos.
 * @param filas  [{ documento_id, revision_id, observacion: { estado } }]
 * @returns { [documento_id]: n } — solo los que tienen alguna
 */
export function pendientesPorDocumento(filas = [], documentos = []) {
  const vigente = Object.fromEntries((Array.isArray(documentos) ? documentos : []).map(d => [d.id, d.vigente?.id]));
  const cuenta = {};
  for (const f of Array.isArray(filas) ? filas : []) {
    if (!f || vigente[f.documento_id] == null || f.revision_id !== vigente[f.documento_id]) continue;
    if (!PENDIENTES.includes(f.observacion?.estado)) continue;
    cuenta[f.documento_id] = (cuenta[f.documento_id] || 0) + 1;
  }
  return cuenta;
}

/**
 * Qué puede hacer esta persona con la observación de un pin. Las mismas
 * reglas que Observaciones de obra (ADMIN): anotar, cualquiera que entre al
 * proyecto; trabajarla —en proceso, foto de cómo quedó, resuelta—, quien
 * edita el proyecto o su responsable; verificarla o devolverla, solo quien
 * edita, porque es lo que apaga la alarma.
 */
export function accionesDe(obs, { editable = false, esMia = false, entra = false } = {}) {
  const e = obs?.estado;
  const trabaja = !!(editable || esMia);
  return {
    enProceso: trabaja && e === "abierta",
    fotoDeComoQuedo: trabaja && ["abierta", "en_proceso", "resuelta"].includes(e),
    resuelta: trabaja && ["abierta", "en_proceso"].includes(e),
    verificar: !!editable && e === "resuelta",
    reabrir: !!editable && e === "resuelta",
    anotar: !!entra,
  };
}
