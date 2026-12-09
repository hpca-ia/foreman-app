import { renglonesDeLaMatriz, columnasQueSeVen } from "./presupuestoActualizado.js";
import { claveDe, subtotalesDeLiquidacion } from "./liquidacion.js";

// LO QUE LLEVA EL PAPEL DEL PRESUPUESTO CON ÓRDENES: el PDF y el Excel.
//
// Hernán, 8/12/2026: «al hacer el PDF no sale la info completa» y «no está
// claro cuál es la liquidación total». El papel salía de la matriz sola —base,
// órdenes, vigente y proyectado— y no llevaba nada de lo que se liquida: ni
// las cantidades ejecutadas, ni los rubros nuevos que dejó la liquidación de
// un proveedor, ni el total a cobrar. Lo que más se mira en la pantalla no
// estaba en el documento.
//
// Acá se arma, sin dibujar nada, lo mismo que muestra la pantalla: los grupos
// de columnas que tienen algo que decir, los renglones con su liquidación y
// los totales de arriba. El PDF y el Excel leen de acá, así dicen lo mismo.
//
// LO QUE NO VA: los rubros nuevos que esperan una decisión. Su precio es el
// del proveedor más un porcentaje que todavía nadie cerró; en un papel que le
// llega al cliente sería un número que nadie le ofreció.

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const SE_COBRA = "se_cobra";

/** Los rubros nuevos de proveedores que ya se decidió cobrar: los únicos que van al papel. */
export const nuevosQueSeCobran = (deProveedor = []) => (deProveedor || []).filter(x => x?.estado === SE_COBRA);

/**
 * ¿Hay una liquidación que contar? Con algún rubro medido, o con un rubro
 * nuevo que ya se cobra. Sin eso, lo que se liquida es el contrato tal cual:
 * dos columnas que repiten las de al lado.
 */
export function hayLiquidacion(liq, deProveedor = []) {
  return !!liq && (n(liq.totales?.medidos) > 0 || nuevosQueSeCobran(deProveedor).length > 0);
}

/** Los grupos de columnas del papel, en orden, con sus encabezados. */
export function gruposDelPapel(matriz, { conLiquidacion = false } = {}) {
  const ve = columnasQueSeVen(matriz);
  return [
    { k: "fijo", titulo: "", columnas: ["N°", "DESCRIPCIÓN", "UND", "P. UNIT"] },
    { k: "base", titulo: "PRESUPUESTO BASE", columnas: ["CANT", "TOTAL"] },
    ve.aprobadas && { k: "aprobado", titulo: "ÓRDENES APROBADAS", columnas: ["± CANT", "± TOTAL", "ORDEN"] },
    ve.aprobadas && { k: "vigente", titulo: "CONTRATO VIGENTE", columnas: ["CANT", "TOTAL"] },
    conLiquidacion && { k: "liquidacion", titulo: "LIQUIDACIÓN", columnas: ["EJECUTADO", "SE LIQUIDA"] },
    ve.porAprobar && { k: "porAprobar", titulo: "ÓRDENES POR APROBAR", columnas: ["± CANT", "± TOTAL", "ORDEN"] },
    ve.ajuste && { k: "manual", titulo: "AJUSTE A MANO", columnas: ["± CANT", "± TOTAL"] },
    ve.proyectado && { k: "proyectado", titulo: "PROYECTADO", columnas: ["CANT", "TOTAL"] },
  ].filter(Boolean);
}

export const BLOQUE_DE_NUEVOS = "RUBROS NUEVOS · trabajos que no estaban en el presupuesto, sin orden de cambio";

/**
 * Los renglones del papel: los de la matriz, cada uno con lo que se liquida, y
 * antes del pie los rubros nuevos que ya se cobran.
 *
 * @returns [{ tipo: "capitulo" | "bloque" | "fila" | "pie", ..., liquidacion }]
 *   en una fila, `liquidacion` es { cantidad, total, delta } o null si no se mide;
 *   en un capítulo o bloque, su subtotal; en el pie, el total de esa línea.
 */
export function renglonesDelPapel({ matriz, liq = null, deProveedor = [] }) {
  const de = renglonesDeLaMatriz(matriz);
  const subs = liq ? subtotalesDeLiquidacion(de, liq) : {};
  const pies = !liq ? [] : n(matriz?.iva) > 0
    ? [liq.totales.liquidacion, liq.totales.iva, liq.totales.conIva] : [liq.totales.liquidacion];
  const nuevos = nuevosQueSeCobran(deProveedor);
  const bloqueDeNuevos = !nuevos.length ? [] : [
    { tipo: "bloque", deNuevos: true, nombre: BLOQUE_DE_NUEVOS, estado: "SE COBRAN", aclaracion: "", sub: {},
      liquidacion: c2(nuevos.reduce((t, x) => t + n(x.total), 0)) },
    ...nuevos.map(x => ({
      tipo: "fila", deNuevos: true, numero: x.numero, descripcion: x.descripcion, unidad: x.unidad, precio: n(x.precio),
      base: { cantidad: 0, total: 0 }, aprobado: { cantidad: 0, total: 0, ordenes: [] }, vigente: { cantidad: 0, total: 0 },
      porAprobar: { cantidad: 0, total: 0, ordenes: [] }, manual: { cantidad: 0, total: 0 }, proyectado: { cantidad: 0, total: 0 },
      liquidacion: { cantidad: n(x.cantidad), total: c2(x.total), delta: c2(x.total) },
    })),
  ];

  const out = [];
  let puestos = false, pie = 0;
  de.forEach((r, i) => {
    // Los nuevos van después de los bloques de las órdenes y antes de lo
    // proyectado a mano y del pie: son reales, no una estimación.
    if (!puestos && (r.tipo === "pie" || (r.tipo === "bloque" && r.manual))) { out.push(...bloqueDeNuevos); puestos = true; }
    if (r.tipo === "capitulo" || r.tipo === "bloque") { out.push({ ...r, liquidacion: liq ? c2(subs[i]) : 0 }); return; }
    if (r.tipo === "pie") { out.push({ ...r, liquidacion: liq ? c2(pies[pie]) : 0 }); pie++; return; }
    const l = liq?.porFila?.[claveDe(r)] || null;
    out.push({ ...r, liquidacion: !l ? null : {
      // La cantidad va solo si se midió: la del que no, es la del contrato y ya está al lado.
      cantidad: l.medida ? n(l.ejecutada) : null,
      total: l.cobra || l.medida ? c2(l.cobra) : null,
      delta: c2(l.deltaCobro),
    } });
  });
  return out;
}

/**
 * Los totales de arriba, en el orden en que se suman. Los mismos de las
 * tarjetas de la pantalla.
 *
 * @returns [{ k, etiqueta, nota, sinIva, conIva, fuerte }]
 */
export function totalesDelPapel({ matriz, liq = null, conLiquidacion = false }) {
  const ve = columnasQueSeVen(matriz);
  const t = matriz?.totales || {};
  const con = matriz?.totalesConIva || {};
  const linea = (k, etiqueta, nota) => ({ k, etiqueta, nota, sinIva: c2(t[k]), conIva: c2(con[k]) });
  const proyectado = [ve.aprobadas ? "vigente" : "base", ve.porAprobar ? "por aprobar" : "", ve.ajuste ? "ajuste a mano" : ""].filter(Boolean).join(" + ");
  return [
    linea("base", "PRESUPUESTO BASE", "el contrato firmado"),
    ve.aprobadas && linea("aprobado", `ÓRDENES APROBADAS · ${matriz.ordenesAprobadas?.cuantas || 0}`, ""),
    ve.aprobadas && linea("vigente", "CONTRATO VIGENTE", "base + órdenes aprobadas"),
    conLiquidacion && liq && { k: "liquidacion", etiqueta: "A LIQUIDAR HOY", nota: "con las cantidades ejecutadas", fuerte: true,
      sinIva: c2(liq.totales.liquidacion), conIva: c2(liq.totales.conIva) },
    ve.porAprobar && linea("porAprobar", `POR APROBAR · ${matriz.porAprobar?.length || 0}`, "no suma hasta que se apruebe"),
    matriz?.ajuste?.hay && linea("manual", "AJUSTE A MANO", "una proyección: no se cobra"),
    ve.proyectado && linea("proyectado", "PROYECTADO", proyectado),
  ].filter(Boolean);
}

/** Lo que hay que explicarle a quien lee el papel, según lo que el papel lleva. */
export function notasDelPapel({ matriz, liq = null, conLiquidacion = false, hayNuevos = false }) {
  const ve = columnasQueSeVen(matriz);
  const conAjuste = ve.ajuste;
  const contrato = ve.aprobadas ? "el contrato vigente" : "la base";
  return [
    "BASE es el presupuesto contratado."
      + (ve.aprobadas ? " APROBADAS es lo que cada orden de cambio aprobada aumentó o redujo en ese rubro. CONTRATO VIGENTE es la base más las aprobadas: el contrato de hoy." : ""),
    conLiquidacion && (liq?.modalidad === "llave_en_mano"
      ? "LIQUIDACIÓN: el contrato es llave en mano, así que se cobra lo contratado aunque la cantidad ejecutada sea otra."
      : "LIQUIDACIÓN es lo que se cobra con las cantidades ejecutadas, al precio del contrato. El rubro sin cantidad ejecutada todavía no se midió y se liquida por lo contratado."),
    conLiquidacion && hayNuevos && "RUBROS NUEVOS son trabajos que se hicieron y no estaban en el presupuesto ni en ninguna orden de cambio: suman a la liquidación.",
    ve.porAprobar && ("POR APROBAR son las órdenes de cambio que esperan aprobación: no forman parte del contrato vigente ni de la liquidación."),
    ve.proyectado && (conAjuste
      ? `AJUSTE A MANO es una proyección, al precio del contrato. PROYECTADO es ${contrato}${ve.porAprobar ? " más lo que está por aprobar" : ""} más el ajuste: no mira lo ejecutado.`
      : `PROYECTADO es ${contrato} más lo que está por aprobar: no mira lo ejecutado.`),
    (ve.aprobadas || ve.porAprobar || conAjuste)
      && ("Los honorarios de cada orden" + (conAjuste ? " y del ajuste" : "") + " van en el rubro de honorarios. Los trabajos que no estaban en el presupuesto van al final, por su orden de cambio."),
    matriz?.proyectados?.filas?.length
      ? "RUBROS PROYECTADOS, al final, son trabajos estimados que todavía no se cotizaron ni tienen orden de cambio: no forman parte del contrato y suman solo al proyectado."
      : false,
    "Los valores de cada renglón son sin IVA; el impuesto se suma al pie"
      + (ve.aprobadas || ve.porAprobar ? ": el de la base como en el presupuesto, y el de las órdenes como en el documento de cada una." : "."),
  ].filter(Boolean);
}
