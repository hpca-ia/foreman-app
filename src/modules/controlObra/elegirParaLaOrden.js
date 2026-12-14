// LO QUE SE ELIGE DEL PRESUPUESTO PARA UNA ORDEN DE CAMBIO.
//
// Hernán, 14/12/2026: «en el módulo de la orden de cambio, cuando se escoja
// rubros del presupuesto que salga a la derecha con el buscador como en otros
// módulos». Se elige en dos pantallas —la ventana de la orden y el formulario
// de la fila desplegada— y las dos tienen que copiar lo mismo.

import { precioDelContrato, claseDePartida } from "./clasesDePartida.js";
import { contratoVigente, movidoPorOrdenes } from "./rubrosVigentes.js";

const n = v => Number(v) || 0;
const c4 = v => Math.round(n(v) * 10000) / 10000;

/** Los que se pueden elegir: ni lo oculto, ni lo que una orden ya sacó, ni el renglón en negativo con que lo sacó. */
export const rubrosParaLaOrden = (rubros = []) =>
  (rubros || []).filter(r => !r.anulado_por_oc && !r.oculto && !(n(r.total_base) < 0));

/**
 * El precio que se copia: el que firmó el cliente, SIN IVA, que es el mismo que
 * muestra el panel al lado del rubro. Una orden se cotiza sin IVA y lo suma al
 * pie: copiar uno con IVA adentro sería cobrarlo dos veces.
 */
export const precioParaLaOrden = r => precioDelContrato(r) ?? r?.precio_unitario ?? "";

const numeroDe = r => String(r?.numero ?? r?.codigo ?? "");

/**
 * La partida con lo que trae el rubro elegido.
 *
 * REDUCIR es sacar algo que está: queda atada al rubro y arranca con su
 * cantidad entera. ADICIONAR copia la descripción, la unidad y el precio
 * pactado, y no toca el rubro original; la cantidad la pone quien arma la
 * orden, porque casi nunca es todo el rubro de nuevo.
 */
export function conElRubro(partida, rubro) {
  const comun = {
    ...partida, descripcion: rubro.descripcion || "", unidad: rubro.unidad || "", capitulo: rubro.capitulo || "",
    precio_unitario: precioParaLaOrden(rubro), rubro_codigo: numeroDe(rubro),
  };
  return partida.tipo === "quita"
    ? { ...comun, obra_rubro_id: rubro.id, cantidad: rubro.cantidad ?? 1 }
    // Si venía atada a otro rubro, se suelta: no puede decir uno y apuntar a otro.
    : { ...comun, cantidad: partida.cantidad || 1,
      obra_rubro_id: String(partida.obra_rubro_id || "") === String(rubro.id) ? partida.obra_rubro_id : "" };
}

/**
 * Lo que otras órdenes ya le movieron a cada rubro, para decirlo debajo de él
 * en el panel: reducir dos veces lo mismo se evita viéndolo al elegir.
 *
 * @param quitas { ordenes, lineas }, como los devuelve cargarOrdenes
 * @returns { [rubroId]: { texto } }
 */
export function loQueYaSeMovio(rubros = [], quitas = {}, fmt = String) {
  const por = {};
  for (const r of contratoVigente(rubros, quitas)) {
    if (!r._movido?.length) continue;
    const cada = r._movido.map(m =>
      `${m.codigo} le ${m.cantidad < 0 ? "quita" : "suma"} ${fmt(Math.abs(m.cantidad))}${m.aprobada ? "" : " (sin aprobar)"}`);
    por[r.id] = { texto: `${cada.join(" · ")} · queda en ${fmt(n(r.cantidad))} ${r.unidad || ""}`.trim() };
  }
  return por;
}

// ── SOLO CAMBIAR LA CANTIDAD ───────────────────────────────────────────────
//
// Hernán, 14/12/2026: «un rubro existente quiero solo cambiar la cantidad…
// solo me permite agregar de nuevo y borrar, pero sería una vuelta
// innecesaria». Había que saber si era una adición o una reducción y sacar la
// resta a mano. Ahora se escribe EN CUÁNTO QUEDA, y la partida sale sola.

/** Con cuánto quedaría el rubro sin ESTA orden: lo firmado y lo que le mueven las otras vivas. */
export function cantidadSinEstaOrden(rubro, { ordenes = [], lineas = {} } = {}, ordenId = null) {
  const otras = (ordenes || []).filter(o => ordenId == null || Number(o.id) !== Number(ordenId));
  return Math.max(0, c4(n(rubro?.cantidad) + n(movidoPorOrdenes({ ordenes: otras, lineas })[Number(rubro?.id)]?.neto)));
}

/** De `hoy` a `nueva`: si la orden suma o quita, y cuánto. null si todavía no se escribió un número. */
export function cambioDeCantidad(hoy, nueva) {
  if (nueva === "" || nueva == null || !Number.isFinite(Number(nueva)) || Number(nueva) < 0) return null;
  const diferencia = c4(Number(nueva) - n(hoy));
  return { tipo: diferencia < 0 ? "quita" : "aumenta", cantidad: Math.abs(diferencia), diferencia };
}

/** Las partidas de la orden que ya le cambian la cantidad a ese rubro: se corrigen, no se agrega otra. */
export const lasQueYaLoMueven = (partidas = [], rubro) => (partidas || []).filter(l => claseDePartida(l) !== "nuevo"
  && (l.obra_rubro_id ? String(l.obra_rubro_id) === String(rubro?.id)
    : !!numeroDe(rubro) && String(l.rubro_codigo || "").trim() === numeroDe(rubro)));

/** En cuánto queda el rubro con esa partida: lo que se muestra al volver a tocarlo. */
export const enCuantoQueda = (hoy, partida) =>
  String(Math.max(0, c4(n(hoy) + (partida?.tipo === "quita" ? -n(partida.cantidad) : n(partida?.cantidad)))));

/**
 * La partida con la que el rubro queda en la cantidad escrita. Va atada al
 * rubro también cuando suma: es más de lo mismo, al precio que ya se firmó.
 */
export function conLaCantidad(partida, rubro, hoy, nueva) {
  const c = cambioDeCantidad(hoy, nueva);
  return { ...conElRubro({ ...partida, tipo: "aumenta" }, rubro), obra_rubro_id: rubro.id, hoy, nueva,
    tipo: c?.tipo || "aumenta", cantidad: c ? c.cantidad : "" };
}
