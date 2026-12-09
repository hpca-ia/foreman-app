// DUPLICAR UN RUBRO DEL MISMO PRESUPUESTO.
//
// Hernán, 2/12/2026: «copiar un rubro ya existente inmediatamente abajo» y
// «duplicar un rubro pero que no se vaya al final: duplicar y asignar dónde
// va». Hasta acá la única forma de repetir un rubro era agregarlo de nuevo,
// que entra al final del capítulo y hay que llevarlo a su lugar.
//
// LA COPIA ES IGUAL AL ORIGINAL: la misma descripción, unidad, cantidad,
// base, utilidad, precio y total, su nota, su etapa y si es un extra. Es el
// mismo presupuesto, así que la utilidad es la de acá y se conserva (un rubro
// traído de OTRO presupuesto es otra cosa, y se copia con otra regla).
//
// LO QUE NO SE COPIA: de qué proveedor salió el costo, de qué fila de la
// comparativa y de qué renglón del Excel. Eso es la historia del original, y
// dos rubros apuntando a la misma fila se pisarían al volver a elegir o al
// actualizar desde el Excel. Tampoco el «listo»: la copia nace por revisar.
//
// Sin base de datos: recibe rubros y devuelve qué se escribe y en qué orden.

const n = v => Number(v) || 0;
const centavos = v => Math.round(n(v) * 100) / 100;

/** La fila que se escribe: la copia de un rubro, en el capítulo y el lugar que se le dan. */
export function copiaDelRubro(r, { presupuestoId, capitulo, orden }) {
  const precio = centavos(r.precio_unitario);
  return {
    presupuesto_id: presupuestoId, capitulo, rubro_id: r.rubro_id ?? null,
    descripcion: r.descripcion || "", unidad: r.unidad || "", cantidad: n(r.cantidad),
    precio_unitario: precio,
    // La base, solo si el original la tiene: sin base, el precio es la base.
    ...(r.precio_base != null ? { precio_base: centavos(r.precio_base) } : {}),
    utilidad_pct: n(r.utilidad_pct),
    // El total del original, tal cual; si no lo trae, cantidad por precio.
    total: r.total != null && Number.isFinite(Number(r.total)) ? centavos(r.total) : centavos(n(r.cantidad) * precio),
    orden,
    ...(r.nota ? { nota: r.nota } : {}),
    ...(r.extra ? { extra: true } : {}),
    ...(String(r.etapa || "").trim() ? { etapa: r.etapa } : {}),
    // La copia de un rubro que se paga en efectivo también lo es, con su monto.
    ...(r.en_efectivo === true ? { en_efectivo: true } : {}),
    ...(r.efectivo_monto != null && r.efectivo_monto !== "" && Number.isFinite(Number(r.efectivo_monto)) ? { efectivo_monto: Number(r.efectivo_monto) } : {}),
  };
}

/**
 * La fila de un capítulo con las copias puestas en su lugar.
 *
 * @param fila   los ids del capítulo, en su orden
 * @param copias los ids de las copias, en el orden en que van
 * @param lugar  { debajoDe: id } justo después de ese rubro · { encimaDe: id }
 *               justo antes —igual que al mover: uno toca la fila donde las
 *               quiere— · sin nada, o si ese rubro no está, al final
 */
export function filaConCopias(fila, copias, lugar = {}) {
  const son = new Set(copias);
  const base = fila.filter(id => !son.has(id));
  const ancla = lugar.debajoDe ?? lugar.encimaDe;
  const k = ancla == null ? -1 : base.indexOf(ancla);
  if (k < 0) return [...base, ...copias];
  const j = lugar.debajoDe != null ? k + 1 : k;
  return [...base.slice(0, j), ...copias, ...base.slice(j)];
}

/** Lo que se le dice al duplicar, según cuántos fueron y a dónde. */
export function avisoDeCopias(originales, lugar = {}) {
  const cuantos = originales.length;
  const corto = t => { const s = String(t || "").trim(); return s.length > 44 ? s.slice(0, 43).trimEnd() + "…" : s; };
  const que = cuantos === 1 ? `Se duplicó «${corto(originales[0].descripcion)}»` : `Se duplicaron ${cuantos} rubros`;
  if (lugar.debajoDe) return `${que}: la copia quedó justo debajo.`;
  // A un subcapítulo se nombra igual que al mover: «SUBCAPÍTULO», en CAPÍTULO.
  const donde = lugar.capitulo && lugar.subcapitulo ? ` en «${lugar.subcapitulo}», en ${lugar.capitulo}`
    : lugar.capitulo ? ` en «${lugar.capitulo}»` : "";
  return `${que}: ${cuantos === 1 ? "la copia quedó" : "las copias quedaron"}${donde}.`;
}

// ── LO RECIÉN AGREGADO, MOVIDO O DUPLICADO ──
//
// Hernán, 2/12/2026: «rubro nuevo que se ingresa o se mueve que quede marcado,
// porque es difícil encontrarlo». La fila queda pintada y con una etiqueta
// hasta el siguiente toque en la pantalla («se queda marcada: desmarcar
// después del siguiente clic»).
export const ETIQUETA_DE_RECIEN = { nuevo: "NUEVO", movido: "MOVIDO", copia: "COPIA" };

/** { id → tipo } con los rubros que acaban de entrar o de cambiar de lugar. Reemplaza a los de antes. */
export const recienDe = (ids, tipo) => Object.fromEntries((ids || []).filter(id => id != null).map(id => [id, ETIQUETA_DE_RECIEN[tipo] ? tipo : "movido"]));
/**
 * ¿Este toque saca la marca? Cualquiera, menos uno en el aviso de abajo: su
 * botón «Ver» lleva hasta el rubro marcado, y tiene que llegar con la marca.
 * @param destino el elemento que se tocó
 */
export const elToqueSacaLaMarca = destino => !destino?.closest?.(".aviso-abajo");
