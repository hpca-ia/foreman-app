// EL MISMO RUBRO, MÁS CARO: ENTRA ENTERO Y SALE EL DEL CONTRATO.
//
// Hernán, 14/12/2026: «si un ítem está en contrato por 1.000 y cuesta 1.400
// hay dos caminos: o que pague el contrato, o le enviamos a la orden por su
// valor total, luego eliminando contra el que se comparó».
//
//   · QUE PAGUE EL CONTRATO ya existía: «Lo pagamos nosotros». Se hace con la
//     plata del rubro vendido y la diferencia queda en contra.
//   · EL REEMPLAZO es este archivo. A la orden de cambio van DOS partidas: lo
//     que cotiza el papel, entero y con su precio, y el rubro del contrato
//     contra el que se comparó, quitado entero al precio que firmó el cliente.
//     Lo que se mueve es la resta, y el cliente ve las dos: qué sale y qué entra.
//
// Cobrar solo la diferencia no servía: «Puerta — subió de precio, $400» no es
// un trabajo que alguien pueda aprobar.
//
// Nada de esto toca la base: se guarda la decisión («reemplaza») y las dos
// partidas se arman al hacer la orden.

import { baseSinIva } from "./contratoDeLaObra.js";
import { precioDelContrato } from "./clasesDePartida.js";
import { codigoDeOrden } from "./presupuestoParaGastar.js";
import { rubrosDe } from "./variosRubros.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const c4 = v => Math.round(n(v) * 10000) / 10000;

/**
 * Cuánto le quitaron ya las órdenes de cambio a cada rubro.
 *
 * TAMBIÉN LAS QUE TODAVÍA NO SE APROBARON: un borrador que ya saca la puerta,
 * más otro que la vuelve a sacar, son $1.000 devueltos dos veces el día que se
 * firman los dos. No cuentan la anulada, la reemplazada ni la rechazada.
 *
 * @param lineas  { [ordenId]: [líneas «quita»] }
 * @returns { [rubroId]: { cantidad, codigos } }
 */
export function yaQuitado({ ordenes = [], lineas = {} } = {}) {
  const por = {};
  for (const o of ordenes || []) {
    if (o.anulada || o.reemplazada_at || o.estado === "rechazada") continue;
    for (const l of (lineas || {})[o.id] || []) {
      if (l.tipo !== "quita" || l.obra_rubro_id == null) continue;
      const k = Number(l.obra_rubro_id);
      por[k] = por[k] || { cantidad: 0, codigos: [] };
      por[k].cantidad = c4(por[k].cantidad + n(l.cantidad));
      if (!por[k].codigos.includes(codigoDeOrden(o))) por[k].codigos.push(codigoDeOrden(o));
    }
  }
  return por;
}

/**
 * Qué entra y qué sale si este renglón reemplaza a su rubro.
 *
 * Solo con lo que dice el papel a la vista: la línea guarda la DIFERENCIA, y
 * desde ahí el valor entero no se reconstruye sin inventarlo.
 *
 * @param rubros   los del contrato vigente
 * @param pct      lo que se le suma al costo cuando no se escribió un precio
 * @param quitado  lo que devuelve yaQuitado: de un rubro sale lo que le queda
 * @param fuera    ids de los rubros que ya saca otro renglón de esta orden
 * @returns null si no se puede, o { entra: { descripcion, unidad, cantidad,
 *   costo, precioUnitario, precio, precioAMano }, sale: [{ rubro, cantidad,
 *   precioUnitario, precio, porque }], totalQueSale, diferencia } — sin IVA.
 *   `porque` dice por qué sale menos que el rubro entero, o es null.
 */
export function reemplazoDe(linea, rubros = [], { pct = 0, quitado = {}, fuera = new Set() } = {}) {
  const texto = String(linea?.texto_papel || "").trim();
  if (!linea || !texto || !(n(linea.monto_papel) > 0)) return null;
  const ids = rubrosDe(linea);
  if (!ids.length) return null;
  const suyos = ids.map(id => (rubros || []).find(r => Number(r.id) === Number(id)));
  // Si falta uno —ya no está en el contrato— o no tiene precio, no se sabe
  // cuánto sale, y una orden que quita de menos le cobra dos veces al cliente.
  if (suyos.some(r => !r || !(baseSinIva(r) > 0) || !(n(r.cantidad) > 0) || precioDelContrato(r) == null)) return null;

  const cantidad = n(linea.cantidad_papel) || 1;
  const costo = c2(linea.monto_papel);
  const precioAMano = n(linea.precio_unitario) > 0;
  const precioUnitario = precioAMano ? n(linea.precio_unitario) : c2(c4(costo / cantidad) * (1 + n(pct) / 100));
  const sale = suyos.map(rubro => {
    const id = Number(rubro.id), antes = quitado[id];
    const pu = precioDelContrato(rubro);
    const queda = fuera.has(id) ? 0 : Math.max(0, c4(n(rubro.cantidad) - n(antes?.cantidad)));
    return {
      rubro, cantidad: queda, precioUnitario: pu, precio: c2(pu * queda),
      porque: fuera.has(id) ? "ya lo saca otro renglón de esta misma orden"
        : antes ? `${antes.codigos.join(" y ")} ya ${antes.codigos.length > 1 ? "quitaron" : "quitó"} ${antes.cantidad} ${rubro.unidad || ""}`.trim()
          : null,
    };
  });
  const precio = c2(precioUnitario * cantidad);
  const totalQueSale = c2(sale.reduce((t, s) => t + s.precio, 0));
  return {
    entra: { descripcion: texto.slice(0, 400), unidad: String(linea.unidad_papel || "").trim() || linea.unidad || "u",
      cantidad, costo, precioUnitario, precio, precioAMano },
    sale, totalQueSale, diferencia: c2(precio - totalQueSale),
  };
}

/**
 * Los reemplazos que esperan su orden, cada uno con su cuenta. UN RUBRO SALE
 * UNA SOLA VEZ: si dos renglones del papel reemplazan al mismo, lo saca el
 * primero. La pantalla y la orden leen esta misma cuenta.
 *
 * @returns Map de id de línea → lo que devuelve reemplazoDe, o null
 */
export function reemplazosPendientes(lineas = [], rubros = [], { pct = 0, quitado = {} } = {}) {
  const fuera = new Set(), por = new Map();
  for (const l of lineas) {
    if (l.decision !== "reemplaza" || l.orden_cambio_id) continue;
    const r = reemplazoDe(l, rubros, { pct, quitado, fuera });
    por.set(l.id, r);
    r?.sale.forEach(s => fuera.add(Number(s.rubro.id)));
  }
  return por;
}

/**
 * Las líneas que van a la orden, con cada reemplazo abierto en sus partidas:
 * la que entra, como trabajo nuevo, y la del rubro que sale. Lo demás pasa
 * igual. Quien arma la orden no tiene que saber que hubo un reemplazo.
 *
 * Un «menos cantidad» de un rubro que sale entero ya está adentro de esa quita.
 *
 * @param van  las que se decidió mandar y todavía no salieron
 * @returns { lineas, sinArmar } — `sinArmar` son los reemplazos que no se
 *   pueden abrir; con uno solo, la orden no se arma
 */
export function abrirReemplazos(van = [], { rubros = [], quitado = {} } = {}) {
  const cuentas = reemplazosPendientes(van, rubros, { quitado });
  const entran = [], salen = [], sinArmar = [];
  for (const l of van) {
    if (!cuentas.has(l.id)) continue;
    const r = cuentas.get(l.id);
    if (!r) { sinArmar.push(l); continue; }
    const varios = r.sale.length > 1;
    const cuales = r.sale.map(s => String(s.rubro.numero ?? s.rubro.codigo ?? "")).filter(Boolean).join(", ");
    entran.push({
      ...l, decision: "cobrar", hallazgo: "nuevo", obra_rubro_id: null, rubros: null,
      descripcion: r.entra.descripcion, unidad: r.entra.unidad, cantidad: r.entra.cantidad, monto: r.entra.costo,
      quePaso: `reemplaza ${varios ? "a los rubros contractuales" : "al rubro contractual"}${cuales ? ` ${cuales}` : ""}, `
        + `que ${varios ? "salen" : "sale"} del contrato: entra por su valor total`,
    });
    for (const s of r.sale) {
      if (!(s.cantidad > 0)) continue;
      salen.push({
        id: `sale-${s.rubro.id}`, decision: "cobrar", hallazgo: "menos_cantidad", obra_rubro_id: s.rubro.id, rubros: null,
        descripcion: String(s.rubro.descripcion || "").trim().slice(0, 400), unidad: s.rubro.unidad || "u", cantidad: s.cantidad,
        // Una reducción no lleva costo: es trabajo que no se hace.
        monto: null, nota: null, orden_cambio_id: null, texto_papel: null, cantidad_papel: null, monto_papel: null,
        quePaso: "sale del contrato: lo reemplaza otra partida de esta misma orden",
      });
    }
  }
  const reemplazados = new Set(entran.length ? van.filter(l => cuentas.get(l.id)).flatMap(l => rubrosDe(l).map(Number)) : []);
  const demas = van.filter(l => !cuentas.has(l.id)
    && !(l.hallazgo === "menos_cantidad" && reemplazados.has(Number(l.obra_rubro_id))));
  return { lineas: [...demas, ...entran, ...salen], sinArmar };
}
