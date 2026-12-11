// EL DIBUJO QUE NO SE LLEGÓ A GUARDAR QUEDA EN EL APARATO. Reglas y cuentas,
// sin pantalla ni base.
//
// Hernán, 10/12/2026: «no se queda grabado el mark up: se lo hace, se cierra,
// al abrir ya no está». El mark-up se guarda con «Guardar» y al cerrar el
// plano. Pero la página se puede ir sin avisar: se recarga, el iPad la saca de
// la memoria al pasar a otra app, o se corta la señal justo al guardar. Por
// eso, mientras se dibuja un cambio nuevo, lo dibujado se anota también en el
// aparato; al volver a abrir ese plano está de nuevo ahí, para guardarlo.
//
// Es un borrador por persona y por documento: el de la hoja donde se estaba
// dibujando, sobre esa versión del plano. Dura unos días. No reemplaza a la
// base: guardado de verdad es lo que está en la base, y eso lo ve el equipo.
import { DIBUJOS, LARGO_DEL_TEXTO, letraDe } from "./marcas.js";

const CLAVE = "foreman-dibujo-sin-guardar";
/** Cuánto se guarda un dibujo que nadie volvió a buscar: una semana. */
export const DURA_EL_BORRADOR = 7 * 24 * 60 * 60 * 1000;

const claveDe = ({ quienId, documentoId } = {}) => (quienId == null || documentoId == null ? null : `${CLAVE}:${quienId}:${documentoId}`);
const esPunto = p => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1);

/** Una forma del borrador, solo con lo que se dibuja: sin los identificadores de la pantalla ni de la base. Si no sirve, null. */
function formaLimpia(f) {
  if (!f || !DIBUJOS.includes(f.tipo) || !Array.isArray(f.trazo) || !f.trazo.length || f.trazo.length > 2000 || !f.trazo.every(esPunto)) return null;
  const largo = LARGO_DEL_TEXTO[f.tipo];
  const texto = largo ? String(f.texto || "").slice(0, largo) : null;
  if (largo && !texto.trim()) return null;
  return { tipo: f.tipo, trazo: f.trazo.map(p => [p[0], p[1]]), color: /^#[0-9A-Fa-f]{6}$/.test(f.color || "") ? f.color : null,
    // Lo escrito vuelve con su texto y con el tamaño de letra que tenía.
    ...(largo ? { texto, letra: letraDe(f) } : {}) };
}

/**
 * Anota en el aparato lo dibujado hasta ahora. Sin formas, borra lo anotado.
 * @param almacen  la memoria del aparato (localStorage), o null si no se puede usar
 * @param donde    { quienId, documentoId, revisionId, hoja }
 * @returns si quedó anotado
 */
export function guardarBorrador(almacen, donde, formas = [], ahora = Date.now()) {
  const clave = claveDe(donde);
  if (!almacen || !clave) return false;
  const limpias = (Array.isArray(formas) ? formas : []).map(formaLimpia).filter(Boolean);
  try {
    if (!limpias.length) { almacen.removeItem(clave); return false; }
    almacen.setItem(clave, JSON.stringify({ revisionId: donde.revisionId ?? null, hoja: Number(donde.hoja) || 1, formas: limpias, at: ahora }));
    return true;
  } catch {
    // Sin lugar o sin permiso en el aparato: se sigue dibujando igual.
    return false;
  }
}

/**
 * Lo que quedó sin guardar en ese documento. Lo vencido y lo que no se entiende se tira.
 * @param donde  { quienId, documentoId }
 * @returns { revisionId, hoja, formas, at } o null
 */
export function leerBorrador(almacen, donde, ahora = Date.now()) {
  const clave = claveDe(donde);
  if (!almacen || !clave) return null;
  try {
    const crudo = almacen.getItem(clave);
    if (!crudo) return null;
    let b = null;
    try { b = JSON.parse(crudo); } catch { b = null; }
    const formas = (Array.isArray(b?.formas) ? b.formas : []).map(formaLimpia).filter(Boolean);
    const vigente = Number.isFinite(Number(b?.at)) && ahora - Number(b.at) < DURA_EL_BORRADOR;
    if (!formas.length || !vigente) { almacen.removeItem(clave); return null; }
    return { revisionId: b.revisionId ?? null, hoja: Number(b.hoja) || 1, formas, at: Number(b.at) };
  } catch {
    return null;
  }
}

/** Ya se guardó en la base, o se descartó: en el aparato no queda nada. */
export function borrarBorrador(almacen, donde) {
  const clave = claveDe(donde);
  if (!almacen || !clave) return;
  try { almacen.removeItem(clave); } catch { /* sin memoria del aparato */ }
}

/** La memoria del aparato, si se puede usar. */
export function memoriaDelAparato() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}
