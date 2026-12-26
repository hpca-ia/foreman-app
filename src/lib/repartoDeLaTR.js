// CÓMO SE REPARTE UNA TR: lo que dice su papel, renglón por renglón, y a dónde
// se asignó en el presupuesto.
//
// Hernán, 25/12/2026: «todas las TR son los movimientos del proyecto, desde
// caja chica a ODC… sería interesante verlas todas en listado, y que al abrir
// su PDF, o el de todas, ver también esa TR, cómo está atomizada según su
// documento y a dónde se asignó en el presupuesto; así se puede manualmente
// ver errores». Aprobó el diseño el mismo día: el bloque en el PDF de cada TR
// y un PDF de todas, sin los papeles detrás.
//
// LO QUE NO SE INVENTA. Los renglones que NOVA lee de una factura no guardan a
// qué rubro fue cada uno: lo guardado es cuánto de la factura va a cada rubro
// (obra_asignaciones, con IVA). Entonces:
//   · si la factura fue a un solo destino, cada renglón muestra ese destino;
//   · si vino de una orden de compra con sus renglones asignados, cada renglón
//     muestra el suyo;
//   · si se repartió entre varios, el renglón dice «repartida» y el reparto va
//     aparte: no se adivina qué renglón fue a dónde.
//
// LA CUENTA PARA ENCONTRAR ERRORES A MANO. Los renglones son sin IVA y se
// comparan con la base del papel; lo asignado lleva IVA y se compara con su
// total (así estaban el 25/12: 528 de 530 facturas asignadas por su total).
//
// Acá no se consulta nada: lo trae lib/expedienteDeTR.js.

import { esDeVenta, papelDe } from "../modules/compras/quePapelEs.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const limpio = v => String(v ?? "").trim();
export const plata = v => `${n(v) < 0 ? "−" : ""}$${Math.abs(n(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cantidad = v => (v == null || v === "" ? "" : Number(v).toLocaleString("es-EC", { maximumFractionDigits: 4 }));

/** La clave de un destino, para saber si una factura fue a uno solo. */
const claveDe = a => [a.obra_rubro_id ?? "", a.obra_actividad_id ?? "", limpio(a.capitulo), a.orden_cambio_linea_id ?? ""].join("|");
// Papeles que no traen renglones por lo que son: un pago del rol, un anticipo,
// una nota de crédito, un pasaje. Que no tengan renglones no es para mirar
// (25/12: 19 de los 63 sin renglones del Aeropuerto eran de estos).
const SIN_RENGLONES = ["anticipo", "nota_credito", "pasaje"];
const traeRenglones = f => f.origen !== "rol" && !SIN_RENGLONES.includes(f.clase);
const tieneDestino = a => a && (a.obra_rubro_id != null || a.obra_actividad_id != null || !!limpio(a.capitulo) || a.orden_cambio_linea_id != null);

/**
 * El nombre de un destino como se lee en el presupuesto: «3.2 Estructura
 * metálica», «Agrupación: Cubierta», «Capítulo: Acabados» u «OC-12 por
 * aprobar · Piedra nueva».
 */
export function nombreDelDestino(a, { rubros = [], actividades = [], lineasOC = [], ordenesOC = [] } = {}) {
  if (!tieneDestino(a)) return "SIN ASIGNAR";
  if (a.obra_rubro_id != null) {
    const r = rubros.find(x => Number(x.id) === Number(a.obra_rubro_id));
    return r ? `${limpio(r.numero)} ${limpio(r.descripcion)}`.trim() : `Rubro ${a.obra_rubro_id}`;
  }
  if (a.obra_actividad_id != null) {
    const ac = actividades.find(x => Number(x.id) === Number(a.obra_actividad_id));
    return `Agrupación: ${limpio(ac?.nombre) || a.obra_actividad_id}`;
  }
  if (a.orden_cambio_linea_id != null) {
    const l = lineasOC.find(x => Number(x.id) === Number(a.orden_cambio_linea_id));
    const o = l ? ordenesOC.find(x => Number(x.id) === Number(l.orden_id)) : null;
    const codigo = o ? (limpio(o.codigo) || `OC-${String(o.numero ?? 0).padStart(2, "0")}`) : "Orden de cambio";
    return `${codigo} por aprobar${l?.descripcion ? ` · ${limpio(l.descripcion)}` : ""}`;
  }
  return `Capítulo: ${limpio(a.capitulo)}`;
}

/**
 * @param h  { facturas, facturaItems, ordenes, adjuntos, comprasItems, asignaciones,
 *             rubros, actividades, lineasOC, ordenesOC }
 *   facturaItems: obra_factura_items (los renglones que NOVA leyó de la factura del control)
 *   comprasItems: compras_items de las órdenes, con su destino
 * @returns null si la TR no tiene documento en el control, o
 *   { renglones: [{ cantidad, unidad, descripcion, total, destino }],
 *     reparto: [{ destino, monto }], cuenta: { renglones, base, total, asignado, falta },
 *     avisos: [texto], de: "factura" | "orden" | null }
 */
export function repartoDeLaTR(h = {}) {
  const facturas = (h.facturas || []).filter(f => !f.anulada_at);
  if (!facturas.length) return null;
  const nombres = { rubros: h.rubros || [], actividades: h.actividades || [], lineasOC: h.lineasOC || [], ordenesOC: h.ordenesOC || [] };
  const nombre = a => nombreDelDestino(a, nombres);
  const idsFactura = new Set(facturas.map(f => Number(f.id)));
  const asignaciones = (h.asignaciones || []).filter(a => idsFactura.has(Number(a.factura_id)));

  // Lo que se asignó, por destino, en el orden en que se asignó.
  const reparto = [];
  asignaciones.forEach(a => {
    const k = claveDe(a);
    const ya = reparto.find(x => x.clave === k);
    if (ya) ya.monto = c2(ya.monto + n(a.monto)); else reparto.push({ clave: k, destino: nombre(a), monto: c2(a.monto) });
  });

  // Los papeles de venta de las órdenes de esta TR (su factura subida a la orden).
  const deVenta = new Set((h.adjuntos || []).filter(a => a.tipo !== "pago" && esDeVenta(papelDe(a))).map(a => Number(a.id)));
  const renglones = [];
  let de = null;
  facturas.forEach(f => {
    const suyas = asignaciones.filter(a => Number(a.factura_id) === Number(f.id));
    const destinos = [...new Set(suyas.filter(tieneDestino).map(claveDe))];
    const unico = destinos.length === 1 && !(suyas.some(a => !tieneDestino(a)))
      ? nombre(suyas.find(tieneDestino)) : null;
    const comun = unico || (destinos.length > 1 ? "Repartida: ver «Asignada a»" : "SIN ASIGNAR");
    // La orden de la que salió esta factura, si sus renglones se asignaron uno por uno.
    const orden = (h.ordenes || []).find(o => Number(o.factura_id) === Number(f.id));
    const deLaOrden = orden ? (h.comprasItems || []).filter(i => Number(i.solicitud_id) === Number(orden.id) && deVenta.has(Number(i.adjunto_id))) : [];
    if (deLaOrden.some(tieneDestino)) {
      de = de || "orden";
      [...deLaOrden].sort((a, b) => n(a.orden) - n(b.orden)).forEach(i => renglones.push({
        cantidad: cantidad(i.cantidad), unidad: limpio(i.unidad), descripcion: limpio(i.descripcion) || limpio(i.item),
        total: c2(i.monto), destino: tieneDestino(i) ? nombre(i) : comun,
      }));
      return;
    }
    const leidos = (h.facturaItems || []).filter(i => Number(i.factura_id) === Number(f.id)).sort((a, b) => n(a.orden) - n(b.orden));
    if (leidos.length) de = de || "factura";
    leidos.forEach(i => renglones.push({
      cantidad: cantidad(i.cantidad), unidad: limpio(i.unidad), descripcion: limpio(i.descripcion),
      total: c2(i.total), destino: comun,
    }));
  });

  const base = c2(facturas.reduce((t, f) => t + n(f.subtotal_0) + n(f.subtotal_5) + n(f.subtotal_15), 0));
  const total = c2(facturas.reduce((t, f) => t + n(f.total), 0));
  const asignado = c2(asignaciones.reduce((t, a) => t + n(a.monto), 0));
  const sumaRenglones = c2(renglones.reduce((t, r) => t + r.total, 0));
  const falta = c2(total - asignado);
  const avisos = [];
  if (!renglones.length) {
    if (facturas.some(traeRenglones)) avisos.push("El papel no tiene renglones leídos: no se puede ver qué se compró, solo a dónde se asignó.");
  } else if (base > 0 && Math.abs(sumaRenglones - base) > 0.05) {
    avisos.push(`Los renglones suman ${plata(sumaRenglones)} y la base del papel sin IVA es ${plata(base)}: falta un renglón o está mal leído.`);
  }
  if (falta > 0.009) avisos.push(`Falta asignar ${plata(falta)}.`);
  if (falta < -0.009) avisos.push(`Se asignó ${plata(-falta)} de más.`);
  return {
    renglones, reparto: reparto.map(({ destino, monto }) => ({ destino, monto })),
    cuenta: { renglones: sumaRenglones, base, total, asignado, falta }, avisos, de,
  };
}

/** La línea de la cuenta, debajo del cuadro. */
export function cuentaEnTexto(r) {
  if (!r) return "";
  const c = r.cuenta;
  return [
    r.renglones.length ? `Renglones ${plata(c.renglones)} sin IVA · base del papel ${plata(c.base)}.` : "",
    `Total con IVA ${plata(c.total)} · asignado ${plata(c.asignado)}.`,
    ...r.avisos,
  ].filter(Boolean).join(" ");
}

/** Las filas del cuadro de renglones: cantidad, descripción, total sin IVA y a dónde fue. */
export const filasDeRenglones = r => (r?.renglones || []).map(x => [
  [x.cantidad, x.unidad].filter(Boolean).join(" ") || "—", x.descripcion || "—", plata(x.total), x.destino,
]);

/** El cuadro «Asignada a»: cada destino con su monto, y lo que falta. */
export function filasDelReparto(r) {
  if (!r) return [];
  const filas = r.reparto.map(x => [x.destino, plata(x.monto)]);
  if (r.cuenta.falta > 0.009) filas.push(["SIN ASIGNAR", plata(r.cuenta.falta)]);
  return filas.length ? filas : [["SIN ASIGNAR", plata(r.cuenta.total)]];
}
