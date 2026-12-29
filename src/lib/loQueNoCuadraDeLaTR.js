// LO QUE FALTA O NO CUADRA EN UNA TR, con la misma lista que Alertas.
//
// Hernán, 26/12/2026: «debería verse el expediente, qué errores trae» y, de la
// ODC 6, «dice que no tiene factura, pero el expediente dice "cargada en el
// control"; este tipo de incongruencias no puede pasar, y esa es la idea de
// Alertas y revisar todo».
//
// No es otra revisión: es `resumenDeTR` —la de Alertas— corrida con lo que
// `historiaDeTR` trae de una sola TR. Lo único que una TR sola no sabe es si
// otro documento del proyecto es el mismo papel: para eso `historiaDeTR` trae
// los del proyecto con el mismo número o el mismo archivo (`parecidas`).

import { resumenDeTR, ERRORES_TR } from "../modules/controlObra/estadoDeLasTR.js";
import { facturasRepetidas, facturasSobreasignadas, documentosSinAsignar } from "../modules/controlObra/contadoDosVeces.js";

/**
 * @param h  lo que devuelve `historiaDeTR`
 * @returns [{ clave, corto, hacer, dice, grave }] — de lo más grave a lo menos;
 *   vacía si no le falta nada.
 */
export function loQueNoCuadraDeLaTR(h = {}) {
  const todas = h.facturas || [];
  const facturas = todas.filter(f => !f.anulada_at);
  const anuladas = todas.filter(f => f.anulada_at);
  const ordenes = h.ordenes || [], gastos = h.gastos || [];
  if (!facturas.length && !ordenes.length && !gastos.length) return [];

  const deLaTR = new Set(facturas.map(f => Number(f.id)));
  const otras = (h.parecidas || []).filter(f => !deLaTR.has(Number(f.id)) && !f.anulada_at);
  const repetidas = facturasRepetidas([...facturas, ...otras])
    .filter(g => g.facturas.some(f => deLaTR.has(Number(f.id))));
  const asignaciones = h.asignaciones || [];
  const alertas = {
    repetidas,
    sobreasignadas: facturasSobreasignadas({ facturas, asignaciones }),
    sinAsignar: documentosSinAsignar({ facturas, asignaciones }),
  };
  // Los pendientes abiertos, como los trae Alertas: { orden: [pendientes] }.
  const pendientes = {};
  (h.pendientes || []).filter(p => !p.resuelto_at)
    .forEach(p => { (pendientes[p.solicitud_id] ||= []).push(p); });

  const { trs } = resumenDeTR({ leadId: h.proyecto?.id ?? ordenes[0]?.lead_id ?? null, facturas, solicitudes: ordenes,
    gastos, cajas: h.cajas || [], alertas, pendientes, anuladas, renglones: h.renglones || [] });
  const vistas = new Set(), salida = [];
  trs.forEach(t => (t.errores || []).forEach(e => {
    const k = `${e.clave}|${e.dice || ""}`;
    if (vistas.has(k) || !ERRORES_TR[e.clave]) return;
    vistas.add(k);
    const x = ERRORES_TR[e.clave];
    salida.push({ clave: e.clave, corto: x.corto, hacer: x.hacer, dice: e.dice || "", grave: !!x.grave });
  }));
  return salida;
}

/** Para el PDF: cada cosa en una fila, con qué hacer. */
export function filasDeLoQueNoCuadra(lista = []) {
  return (lista || []).map(e => [`${e.grave ? "GRAVE · " : ""}${e.corto}${e.dice ? ` · ${e.dice}` : ""}`, e.hacer]);
}
