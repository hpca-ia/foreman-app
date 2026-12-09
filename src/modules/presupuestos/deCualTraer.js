// DE QUÉ PRESUPUESTOS SE PUEDE TRAER UN RUBRO O UN CAPÍTULO.
//
// De los que se trabajan y también de los históricos (Hernán, 8/12/2026:
// «quiero poder traer también de presupuestos archivados, no solo de los
// activos»). Lo que más se copia de una obra anterior está justamente en un
// presupuesto que ya se archivó, y la lista los dejaba afuera.
//
// Traer COPIA: el presupuesto de donde se trae no cambia, así que da igual que
// esté archivado. Los activos van primero; los históricos, aparte y con su marca.

const normal = t => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

/**
 * @param presupuestos todos los que la persona ve, con `archivado_at`
 * @param actualId     el que se está trabajando: de ese no se trae
 * @param busca        texto para buscar por nombre o cliente (sin tildes ni mayúsculas)
 * @param tope         cuántos se listan de cada grupo
 * @returns { activos, historicos }
 */
export function presupuestosParaTraer(presupuestos = [], actualId = null, busca = "", tope = 60) {
  const b = normal(busca);
  const calzan = presupuestos.filter(p => p && p.id !== actualId
    && (!b || normal(`${p.nombre} ${p.cliente_nombre || ""}`).includes(b)));
  return {
    activos: calzan.filter(p => !p.archivado_at).slice(0, tope),
    historicos: calzan.filter(p => p.archivado_at).slice(0, tope),
  };
}
