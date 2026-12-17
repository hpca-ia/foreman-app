// LO QUE SE DEBE DE UNA ORDEN DE COMPRA Y TODAVÍA NO TIENE SU DOCUMENTO EN EL
// CONTROL.
//
// (Hernán, 3/12/2026: «si una ODC dice por pagar saldo eso suma a lo que está
// pendiente de pagar a proveedores, ¿verdad?… Creo que si está por pagar sí
// debe sumar en el control, así no tenga un doc, sabiendo que falta el doc».)
//
// Proveedores cuenta lo que falta pagar de cada DOCUMENTO del control. Una
// orden comprada con su factura cargada ya está ahí, con el mismo saldo. Pero
// quedaban dos huecos:
//
//   · la orden que tiene solo el ANTICIPO cargado: del anticipo falta poco o
//     nada, y el resto de la compra no figuraba en ningún lado hasta que
//     llegara la factura final;
//   · la orden comprada que todavía NO TIENE ningún documento en el control.
//
// Acá sale esa plata, orden por orden, diciendo qué papel le falta. Se suma a
// «por pagar» sin tocar lo facturado: no es una factura, es una deuda a la que
// le falta el papel.
//
// Lo pagado es lo mismo que dice la orden en la lista y por dentro: los pagos
// del control cuando hay documento, y si no, lo que dice el pedido.
//
// Sin base ni pantalla, para poder probarlo.

import { montoDelVisto } from "../compras/montoDelVisto.js";
import { pagoDe, pagadoDeLasOrdenes } from "../compras/enQueEsta.js";
import { esACuenta } from "../compras/anticipos.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;

/** Los documentos que no cierran la compra: después de ellos todavía tiene que llegar la factura. */
const A_CUENTA = ["anticipo", "proforma"];

export const FALTA_DE_LA_ORDEN = {
  sin_documento: "falta cargar su documento al control",
  anticipo: "tiene solo el anticipo: falta la factura",
  proforma: "tiene solo la proforma: falta la factura",
  a_cuenta: "lo cargado es un pago a cuenta, sin número de factura: falta la factura",
};

/**
 * @param solicitudes  las órdenes de compra de la obra (o de todas las obras)
 * @param adjuntos     sus papeles: { id, solicitud_id, tipo, monto }
 * @param facturas     los documentos del control: { id, clase, total, ruc, razon_social, obra_id, facturada_con_id, anulada_at }
 * @param pagos        los pagos del control: { factura_id, monto }
 * @returns [{ id, numero, descripcion, estado, leadId, obraId, proveedor, ruc, compra, pagado, monto, motivo, falta }]
 *   · compra  el monto de la orden
 *   · pagado  lo que ya se pagó de ella
 *   · monto   lo que se debe y Proveedores todavía no cuenta por ningún documento
 */
export function ordenesPorPagarSinDocumento({ solicitudes = [], adjuntos = [], facturas = [], pagos = [] } = {}) {
  const vivos = (facturas || []).filter(f => f && !f.anulada_at);
  const doc = new Map(vivos.map(f => [Number(f.id), f]));
  const pagadoDe = new Map();
  (pagos || []).forEach(p => pagadoDe.set(Number(p.factura_id), (pagadoDe.get(Number(p.factura_id)) || 0) + n(p.monto)));
  const deLaOrden = pagadoDeLasOrdenes(solicitudes, vivos, pagos);

  const lista = [];
  for (const s of solicitudes || []) {
    // Una aprobada que nadie compró no le debe nada a nadie. Y lo de oficina no es de ninguna obra.
    if (!s || !["comprada", "recibida"].includes(s.estado) || s.lead_id == null) continue;
    const base = montoDelVisto(s, (adjuntos || []).filter(a => Number(a.solicitud_id) === Number(s.id)))?.monto ?? null;
    // Sin un monto cierto no se puede decir cuánto se debe: no se inventa.
    if (base == null) continue;
    const f = s.factura_id != null ? doc.get(Number(s.factura_id)) : null;
    // Con su documento final cargado, la deuda ya la cuenta ese documento. Y el
    // anticipo o la proforma que ya tiene su factura: la cuenta la factura.
    //
    // «A cuenta» es también lo que entró como factura sin número y sin RUC: el
    // anticipo cargado con la clase equivocada. Con eso solo, Proveedores decía
    // «al día» de una compra a la que le faltaba pagar más de la mitad
    // (Hernán, 8/12/2026: «no está al día… información errónea»).
    if (f && !esACuenta(f)) continue;

    const { pagado, segun } = deLaOrden[s.id];
    if (pagoDe({ base, pagado, marcada: !!s.pagado_at, segun }) === "entero") continue;
    const saldo = Math.max(0, c2(base) - pagado);
    // Lo que Proveedores ya cuenta por ese documento mismo: lo que falte pagar de él. La proforma no cuenta como deuda.
    // Si una parte pasó a Oficina también va acá: ya la lleva Oficina, y la orden no puede volver a deberla.
    const yaContado = f && f.clase !== "proforma" ? Math.max(0, n(f.total) - (pagadoDe.get(Number(f.id)) || 0)) : 0;
    const monto = c2(saldo - yaContado);
    if (monto <= 0.005) continue;

    const motivo = !f ? "sin_documento" : A_CUENTA.includes(f.clase) ? f.clase : "a_cuenta";
    lista.push({
      id: s.id, numero: `N° ${s.id}`, descripcion: s.descripcion || "", estado: s.estado, leadId: s.lead_id,
      obraId: f?.obra_id ?? s.obra_id ?? null,
      proveedor: (f?.razon_social || s.proveedor || "").trim(), ruc: (f?.ruc || "").trim(),
      compra: c2(base), pagado: c2(pagado), monto, motivo, falta: FALTA_DE_LA_ORDEN[motivo],
    });
  }
  return lista.sort((a, b) => b.monto - a.monto || Number(a.id) - Number(b.id));
}

/** Una cuenta sin documentos, con la forma de las de cuentasPorProveedor: para el proveedor que solo tiene órdenes. */
export const cuentaDeObraVacia = (clave, o) => ({ clave, ruc: o?.ruc || "", nombre: o?.proveedor || "Sin proveedor",
  facturado: 0, pagado: 0, saldo: 0, proformas: 0, porFacturar: 0, credito: 0, creditoUsado: 0, aOficina: 0, documentos: [] });

/** La cuenta a la que va una orden: la del RUC de su documento, o la del nombre del proveedor. */
export const claveDeLaOrden = o => (o?.ruc || "").trim() || (o?.proveedor || "").trim().toUpperCase() || "SIN PROVEEDOR";

/**
 * Sumar esas órdenes a las cuentas de los proveedores.
 *
 * La cuenta se busca por RUC, y si la orden no lo trae, por el nombre: una
 * orden sin documento solo tiene el nombre que escribió compras, y abrirle una
 * cuenta aparte al mismo proveedor lo mostraría dos veces.
 *
 * @param cuentas  las de cuentasPorProveedor o proveedoresDeTodo
 * @param ordenes  las de ordenesPorPagarSinDocumento
 * @param nueva    (clave, orden) => una cuenta vacía con la forma de esa lista; si no se da, la de una obra
 * @returns las mismas cuentas, cada una con `sinDocumento` (plata) y `ordenes` (la lista), y el saldo ya sumado
 */
export function conOrdenesPorPagar(cuentas = [], ordenes = [], nueva = cuentaDeObraVacia) {
  const lista = (cuentas || []).map(c => ({ ...c, sinDocumento: 0, ordenes: [] }));
  const nombre = c => String(c.nombre || "").trim().toUpperCase();
  for (const o of ordenes || []) {
    const clave = claveDeLaOrden(o);
    let c = lista.find(x => x.clave === clave)
      || (!o.ruc && o.proveedor ? lista.find(x => nombre(x) === o.proveedor.trim().toUpperCase()) : null);
    if (!c) { c = { ...nueva(clave, o), sinDocumento: 0, ordenes: [] }; lista.push(c); }
    c.ordenes.push(o);
    c.sinDocumento = c2(c.sinDocumento + o.monto);
    c.saldo = c2(n(c.saldo) + o.monto);
  }
  return lista;
}
