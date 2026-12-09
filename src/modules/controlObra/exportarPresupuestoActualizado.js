import { cargarPDF, exportarExcel } from "../../lib/exportar";
import { pieDePdf } from "../../lib/piePdf";
import { mostrarPdf } from "../../lib/abrirPdf";
import { logoParaPDF } from "../../lib/logos";
import { logoEmpresa } from "../../lib/marca";
import { pesosDelPapel } from "./presupuestoActualizado.js";
import { hayLiquidacion, gruposDelPapel, renglonesDelPapel, totalesDelPapel, notasDelPapel, nuevosQueSeCobran } from "./papelDelPresupuesto.js";

// EL PRESUPUESTO ACTUALIZADO, PARA MANDARLE AL CLIENTE.
//
// La pantalla es para nosotros. Lo que el cliente pidió es un documento: el
// Excel para que lo cruce con sus números, y el PDF para que lo lea y lo
// guarde. Los dos salen de los mismos renglones que la pantalla.
//
// LLEVA LO MISMO QUE LA PANTALLA (Hernán, 8/12/2026: «al hacer el PDF no sale
// la info completa»): arriba los totales —con lo que se liquida hoy, cuando
// hay algo medido—, y en la tabla los mismos grupos de columnas, siempre
// (Hernán, 9/12/2026: «ese formato se usaría siempre»), con la liquidación y
// los adicionales que ya se cobran. Lo por aprobar y el proyectado —con las
// cantidades reales— van solo si en la pantalla se prendió su botón
// (`proyeccion`). Qué va y qué no se decide en papelDelPresupuesto.js, que
// tiene su prueba.
//
// La columna del AJUSTE A MANO va solo cuando hay una simulación: en el papel
// de todos los días no hay nada que proyectar, y dos columnas vacías son dos
// columnas que alguien pregunta para qué están.

const TINTA = [15, 61, 62];
const NEGRO = [17, 24, 39];
const GRIS = [107, 114, 128];
const ROJO = [185, 28, 28];
const VIOLETA = [109, 40, 217];
const VERDE = [15, 118, 110];

const plata = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hoy = () => new Date().toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" });
const nombreLimpio = s => String(s || "obra").replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, "").trim().slice(0, 50);

// Un movimiento se escribe con su signo; lo que no se movió queda en blanco.
const mov = v => (!v ? "" : `${v > 0 ? "+" : "-"}${plata(Math.abs(v))}`);
const cant = v => (!v ? "" : plata(v));
// La plata con su signo sale de un solo lugar, y ese lugar tiene su prueba: un
// total sin el «$» en el papel del cliente ya pasó una vez sin que nada avisara.
const pesos = pesosDelPapel;
// Un rubro escrito a mano que todavía no tiene precio va con su aviso: en un
// papel, un renglón con el total en blanco parece un error.
const descripcion = r => r.descripcion + (r.proyectada && !r.manual.total ? " (por cotizar: todavía no suma)" : "");

const ORDENES = ["ORDEN", "TÍTULO", "ESTADO", "ADICIONES", "REDUCCIONES", "NETO", "HONORARIOS", "SUBTOTAL SIN IVA", "IVA", "TOTAL"];

/** Las órdenes que entran, dichas en una línea: es lo primero que el cliente va a preguntar. */
function queOrdenes(m) {
  return [
    m.aprobadas.length ? `Aprobadas: ${m.aprobadas.join(", ")}` : "Sin órdenes de cambio aprobadas",
    m.porAprobar.length ? `Por aprobar: ${m.porAprobar.join(", ")}` : "Ninguna orden espera aprobación",
  ].join("  ·  ");
}

/** El cuadro de las órdenes, cada una con su valor entero: filas de números. */
function filasDeOrdenes(m, texto = v => v) {
  const fila = o => [o.codigo, o.titulo, o.estado, texto(o.adiciones), texto(-Math.abs(o.reducciones) || 0), texto(o.neto),
    texto(o.honorarios), texto(o.subtotal), texto(o.iva), texto(o.total)];
  const total = (etiqueta, x) => ["", etiqueta, "", "", "", texto(x.neto), texto(x.honorarios), texto(x.subtotal), texto(x.iva), texto(x.total)];
  return [
    ...m.ordenes.map(fila),
    ...(m.ordenesAprobadas.cuantas ? [total("TOTAL DE LAS APROBADAS", m.ordenesAprobadas)] : []),
    ...(m.ordenesPorAprobar.cuantas ? [total("TOTAL DE LAS QUE ESPERAN APROBACIÓN", m.ordenesPorAprobar)] : []),
  ];
}

const titulo = conLiquidacion => (conLiquidacion ? "PRESUPUESTO ACTUALIZADO Y LIQUIDACIÓN" : "PRESUPUESTO ACTUALIZADO");

// ── EL EXCEL ──────────────────────────────────────────────────────────────
// Los números van como números, para que se puedan sumar.

/** Las celdas de un grupo, para un renglón de la matriz. */
function celdasDeExcel(g, r) {
  if (r.tipo === "capitulo" || r.tipo === "bloque") {
    const nombre = r.nombre + (r.aclaracion ? `  —  ${r.aclaracion}` : "");
    return {
      fijo: [r.tipo === "bloque" ? r.estado : "", nombre, ""],
      base: ["", "", r.sub.base || ""], aprobado: ["", r.sub.aprobado || "", ""], vigente: ["", r.sub.vigente || ""],
      liquidacion: ["", r.liquidacion || ""],
      porAprobar: ["", r.sub.porAprobar || "", ""], manual: ["", r.sub.manual || ""], proyectado: ["", r.sub.proyectado || ""],
    }[g.k];
  }
  if (r.tipo === "pie") {
    const v = r.valores;
    return {
      fijo: ["", r.etiqueta, ""],
      base: ["", "", v.base], aprobado: ["", v.aprobado, ""], vigente: ["", v.vigente], liquidacion: ["", r.liquidacion],
      porAprobar: ["", v.porAprobar, ""], manual: ["", v.manual], proyectado: ["", v.proyectado],
    }[g.k];
  }
  const l = r.liquidacion;
  return {
    fijo: [r.numero, descripcion(r), r.unidad],
    base: [r.base.cantidad || "", r.precio || "", r.base.total || ""],
    aprobado: [r.aprobado.cantidad || "", r.aprobado.total || "", r.aprobado.ordenes.join(", ")],
    vigente: [r.vigente.cantidad || "", r.vigente.total || ""],
    liquidacion: [l?.cantidad ?? "", l?.total ?? ""],
    porAprobar: [r.porAprobar.cantidad || "", r.porAprobar.total || "", r.porAprobar.ordenes.join(", ")],
    manual: [r.manual.cantidad || "", r.manual.total || ""],
    // El rubro que se midió en cero dice 0, no queda en blanco: es un dato.
    proyectado: [r.proyectado.cantidad || (l?.cantidad != null ? 0 : ""), r.proyectado.total || (l?.cantidad != null ? 0 : "")],
  }[g.k];
}

export async function excelDelPresupuesto({ matriz, obra, simulacion = null, liq = null, deProveedor = [], proyectado = null, proyeccion = false }) {
  const conLiquidacion = hayLiquidacion(liq, deProveedor);
  const grupos = gruposDelPapel(matriz, { conLiquidacion, proyeccion });
  const renglones = renglonesDelPapel({ matriz, liq: conLiquidacion ? liq : null, deProveedor: conLiquidacion ? deProveedor : [], proyectado, proyeccion });
  const totales = totalesDelPapel({ matriz, liq, conLiquidacion, proyectado, proyeccion });
  const notas = notasDelPapel({ matriz, liq, conLiquidacion, hayNuevos: nuevosQueSeCobran(deProveedor).length > 0, proyeccion });
  const conIva = matriz.iva > 0;
  const filas = [
    [titulo(conLiquidacion) + (simulacion ? ` · SIMULACIÓN: ${simulacion}` : "")],
    [obra?.nombre || ""],
    [`Al ${hoy()}  ·  ${queOrdenes(matriz)}`],
    [],
    ["", "TOTALES", "", ...(conIva ? ["SIN IVA", "", "CON IVA"] : ["TOTAL"])],
    ...totales.map(x => ["", x.etiqueta + (x.nota ? `  (${x.nota})` : ""), "", x.sinIva, ...(conIva ? ["", x.conIva] : [])]),
    [],
    ...notas.map(t => [t]),
    [],
    grupos.flatMap(g => [g.titulo, ...Array(g.columnas.length - 1).fill("")]),
    grupos.flatMap(g => g.columnas),
    ...renglones.map(r => grupos.flatMap(g => celdasDeExcel(g, r))),
  ];
  const ancho = { fijo: [8, 60, 7], base: [10, 11, 13], aprobado: [10, 13, 12], vigente: [10, 13], liquidacion: [12, 13],
    porAprobar: [10, 13, 12], manual: [10, 13], proyectado: [10, 13] };
  const hojas = [{ nombre: "Presupuesto actualizado", filas, anchos: grupos.flatMap(g => ancho[g.k]) }];
  if (matriz.ordenes.length) {
    hojas.push({
      nombre: "Órdenes de cambio",
      filas: [["ÓRDENES DE CAMBIO, CADA UNA CON SU VALOR"], [obra?.nombre || ""], [], ORDENES, ...filasDeOrdenes(matriz)],
      anchos: [10, 60, 14, 13, 13, 13, 13, 16, 12, 13],
    });
  }
  await exportarExcel(`Presupuesto actualizado - ${nombreLimpio(obra?.nombre)}${simulacion ? ` - ${nombreLimpio(simulacion)}` : ""}`, hojas);
}

// ── EL PDF ────────────────────────────────────────────────────────────────

const gris = [249, 250, 251];
const borde = [229, 231, 235];
const cabeza = { fillColor: gris, textColor: GRIS, fontSize: 6.2, fontStyle: "bold", lineColor: borde, halign: "center" };
const colorDelGrupo = { manual: VIOLETA, liquidacion: VERDE };

/** Las celdas de un grupo en el PDF, para un renglón. El grupo «fijo» de un título ocupa sus cuatro columnas. */
function celdasDePdf(g, r) {
  if (r.tipo === "capitulo" || r.tipo === "bloque") {
    const e = { fillColor: r.deNuevos ? [240, 253, 250] : [243, 244, 246], fontStyle: "bold", textColor: [55, 65, 81] };
    const num = (v, color) => ({ content: v ? plata(v) : "", styles: { ...e, halign: "right", ...(color ? { textColor: color } : {}) } });
    const hueco = { content: "", styles: e };
    return {
      fijo: [{ content: r.tipo === "bloque" ? `${r.nombre}  ·  ${r.estado}${r.aclaracion ? `\n${r.aclaracion}` : ""}` : r.nombre,
        colSpan: 3, styles: { ...e, fontSize: r.tipo === "bloque" ? 6.3 : 6.5 } }],
      base: [hueco, hueco, num(r.sub.base)], aprobado: [hueco, num(r.sub.aprobado), hueco], vigente: [hueco, num(r.sub.vigente)],
      liquidacion: [hueco, num(r.liquidacion, VERDE)],
      porAprobar: [hueco, num(r.sub.porAprobar), hueco], manual: [hueco, num(r.sub.manual)], proyectado: [hueco, num(r.sub.proyectado)],
    }[g.k];
  }
  if (r.tipo === "pie") {
    const e = { fontStyle: r.fuerte ? "bold" : "normal", fontSize: r.fuerte ? 7.5 : 6.8, textColor: r.fuerte ? NEGRO : GRIS, fillColor: gris };
    const num = (v, color) => ({ content: pesos(v), styles: { ...e, halign: "right", ...(color && r.fuerte ? { textColor: color } : {}) } });
    const hueco = { content: "", styles: e };
    const v = r.valores;
    return {
      fijo: [{ content: r.etiqueta, colSpan: 3, styles: { ...e, halign: "right" } }],
      base: [hueco, hueco, num(v.base)], aprobado: [hueco, num(v.aprobado), hueco], vigente: [hueco, num(v.vigente)],
      liquidacion: [hueco, num(r.liquidacion, VERDE)],
      porAprobar: [hueco, num(v.porAprobar), hueco], manual: [hueco, num(v.manual)], proyectado: [hueco, num(v.proyectado)],
    }[g.k];
  }
  const rojo = v => (v < 0 ? { textColor: ROJO } : {});
  const violeta = v => (v < 0 ? { textColor: ROJO } : { textColor: VIOLETA });
  const l = r.liquidacion;
  // Lo que se liquida distinto de lo contratado se ve: en rojo si es menos, en verde si es más.
  const deLiquidar = !l ? {} : l.delta < 0 ? { textColor: ROJO, fontStyle: "bold" } : l.delta > 0 ? { textColor: VERDE, fontStyle: "bold" } : {};
  return {
    fijo: [r.numero, descripcion(r), r.unidad],
    base: [cant(r.base.cantidad), r.precio ? plata(r.precio) : "", r.base.total ? plata(r.base.total) : ""],
    aprobado: [{ content: mov(r.aprobado.cantidad), styles: rojo(r.aprobado.cantidad) },
      { content: mov(r.aprobado.total), styles: rojo(r.aprobado.total) }, r.aprobado.ordenes.join(", ")],
    vigente: [cant(r.vigente.cantidad), r.vigente.total ? plata(r.vigente.total) : ""],
    liquidacion: [l?.cantidad == null ? "" : plata(l.cantidad), { content: l?.total == null ? "" : plata(l.total), styles: deLiquidar }],
    porAprobar: [{ content: mov(r.porAprobar.cantidad), styles: rojo(r.porAprobar.cantidad) },
      { content: mov(r.porAprobar.total), styles: rojo(r.porAprobar.total) }, r.porAprobar.ordenes.join(", ")],
    manual: [{ content: mov(r.manual.cantidad), styles: violeta(r.manual.cantidad) },
      { content: mov(r.manual.total), styles: violeta(r.manual.total) }],
    proyectado: [r.proyectado.cantidad || l?.cantidad == null ? cant(r.proyectado.cantidad) : plata(0),
      r.proyectado.total || l?.cantidad == null ? (r.proyectado.total ? plata(r.proyectado.total) : "") : plata(0)],
  }[g.k];
}

export async function pdfDelPresupuesto({ matriz, obra, simulacion = null, liq = null, deProveedor = [], proyectado = null, proyeccion = false }, modo = "bajar") {
  const { jsPDF, autoTable } = await cargarPDF();
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const ANCHO = doc.internal.pageSize.getWidth();
  const M = 28;
  const conLiquidacion = hayLiquidacion(liq, deProveedor);
  const grupos = gruposDelPapel(matriz, { conLiquidacion, proyeccion });
  const renglones = renglonesDelPapel({ matriz, liq: conLiquidacion ? liq : null, deProveedor: conLiquidacion ? deProveedor : [], proyectado, proyeccion });
  const totales = totalesDelPapel({ matriz, liq, conLiquidacion, proyectado, proyeccion });
  let y = 38;

  try {
    const url = logoEmpresa();
    if (url) {
      const logo = await logoParaPDF(url);
      if (logo) doc.addImage(logo.dataUrl, "PNG", M, y - 12, 64, (64 * logo.height) / logo.width);
    }
  } catch { /* sin logo se sigue */ }

  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...TINTA);
  doc.text(titulo(conLiquidacion), ANCHO - M, y, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...NEGRO);
  doc.text(obra?.nombre || "", ANCHO - M, y + 14, { align: "right" });
  doc.setFontSize(8).setTextColor(...GRIS);
  doc.text(`Al ${hoy()}  ·  ${queOrdenes(matriz)}`, ANCHO - M, y + 26, { align: "right" });
  y += 40;
  if (simulacion) {
    doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(...VIOLETA);
    doc.text(`SIMULACIÓN: ${simulacion}  ·  la columna AJUSTE A MANO es una proyección, no forma parte del contrato ni de ninguna orden`,
      ANCHO - M, y - 4, { align: "right" });
    y += 8;
  }

  // ── LOS TOTALES, ARRIBA ─────────────────────────────────────────────────
  // Lo primero que se busca en el papel: cuánto era, cuánto es y cuánto se
  // liquida. Uno al lado del otro, en el orden en que se suman.
  const conIva = matriz.iva > 0;
  autoTable(doc, {
    startY: y,
    head: [totales.map(x => ({ content: x.etiqueta, styles: { ...cabeza, halign: "left", textColor: x.fuerte ? VERDE : GRIS } }))],
    body: [
      totales.map(x => ({ content: pesos(x.sinIva) + (conIva ? " sin IVA" : ""),
        styles: { fontSize: x.fuerte ? 11 : 9.5, fontStyle: "bold", textColor: x.fuerte ? VERDE : x.k === "manual" ? VIOLETA : NEGRO } })),
      totales.map(x => ({ content: [conIva ? `${pesos(x.conIva)} con IVA` : "", x.nota].filter(Boolean).join("\n"),
        styles: { fontSize: 6.8, textColor: GRIS } })),
    ],
    theme: "grid",
    styles: { cellPadding: { top: 2.5, bottom: 2.5, left: 6, right: 6 }, lineColor: borde, textColor: NEGRO, overflow: "linebreak" },
    margin: { left: M, right: M },
    tableWidth: Math.min(ANCHO - 2 * M, totales.length * 150),
  });
  y = doc.lastAutoTable.finalY + 14;

  // ── CADA ORDEN, ENTERA ──────────────────────────────────────────────────
  // En la matriz una orden queda repartida entre los rubros, el honorario y su
  // bloque. Acá va lo que vale cada una, como en el documento que se firma.
  if (matriz.ordenes.length) {
    doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(...TINTA);
    doc.text("LAS ÓRDENES DE CAMBIO, CADA UNA CON SU VALOR", M, y);
    y += 5;
    const cuerpo = filasDeOrdenes(matriz, v => (v ? pesos(v) : "")).map(f => {
      const esTotal = !f[0];
      return f.map((c, i) => ({ content: c, styles: {
        halign: i >= 3 ? "right" : "left",
        ...(esTotal ? { fontStyle: "bold", fillColor: gris } : {}),
        ...(i === 1 && esTotal ? { halign: "right" } : {}),
      } }));
    });
    autoTable(doc, {
      startY: y, head: [ORDENES], body: cuerpo, theme: "grid",
      headStyles: { ...cabeza, halign: "left" },
      styles: { fontSize: 7, cellPadding: 2.6, lineColor: borde, textColor: NEGRO },
      columnStyles: { 0: { cellWidth: 44, fontStyle: "bold" }, 1: { cellWidth: "auto" }, 2: { cellWidth: 62, fontSize: 6.2 },
        3: { cellWidth: 60 }, 4: { cellWidth: 60 }, 5: { cellWidth: 60 }, 6: { cellWidth: 60 }, 7: { cellWidth: 70 }, 8: { cellWidth: 56 }, 9: { cellWidth: 64 } },
      margin: { left: M, right: M },
    });
    y = doc.lastAutoTable.finalY + 14;
  }

  // ── LA MATRIZ ───────────────────────────────────────────────────────────
  const body = renglones.map(r => grupos.flatMap(g => celdasDePdf(g, r)));

  // Los anchos: mientras más grupos lleva el papel, más se aprieta todo para
  // que la descripción siga teniendo dónde escribirse.
  const cuantas = grupos.reduce((t, g) => t + g.columnas.length, 0);
  const A = cuantas > 18 ? { n: 30, und: 20, pu: 34, c: 30, t: 44, mt: 42, o: 30 }
    : cuantas > 14 ? { n: 34, und: 20, pu: 36, c: 32, t: 46, mt: 44, o: 32 }
    : cuantas > 10 ? { n: 38, und: 22, pu: 40, c: 36, t: 50, mt: 48, o: 36 }
    : { n: 40, und: 28, pu: 54, c: 50, t: 66, mt: 62, o: 44 };
  const der = w => ({ cellWidth: w, halign: "right" });
  const conOrden = [der(A.c), der(A.mt), { cellWidth: A.o, halign: "center", fontSize: 5.8 }];
  const ancho = {
    fijo: [{ cellWidth: A.n }, { cellWidth: "auto" }, { cellWidth: A.und, halign: "center" }],
    base: [der(A.c), der(A.pu), der(A.t)], aprobado: conOrden, vigente: [der(A.c), { ...der(A.t), fontStyle: "bold" }],
    // «EJECUTADO» no entra en el ancho de una cantidad: partido en dos renglones se lee mal.
    liquidacion: [der(Math.max(A.c + 6, 46)), { ...der(A.t), fontStyle: "bold" }],
    porAprobar: conOrden, manual: [der(A.c), der(A.mt)], proyectado: [der(A.c), { ...der(A.t), fontStyle: "bold" }],
  };
  const anchos = grupos.flatMap(g => ancho[g.k]);

  autoTable(doc, {
    startY: y,
    head: [
      grupos.map(g => ({ content: g.titulo, colSpan: g.columnas.length,
        styles: { ...cabeza, textColor: colorDelGrupo[g.k] || (g.titulo ? TINTA : GRIS) } })),
      grupos.flatMap(g => g.columnas),
    ],
    body, theme: "grid",
    headStyles: cabeza,
    styles: { fontSize: cuantas > 10 ? 6.5 : 7.5, cellPadding: 2.4, lineColor: borde, textColor: NEGRO, overflow: "linebreak" },
    columnStyles: Object.fromEntries(anchos.map((a, i) => [i, a])),
    margin: { left: M, right: M, bottom: 34 },
    rowPageBreak: "avoid",
  });
  y = doc.lastAutoTable.finalY + 12;

  const notas = notasDelPapel({ matriz, liq, conLiquidacion, hayNuevos: nuevosQueSeCobran(deProveedor).length > 0, proyeccion });
  if (y > doc.internal.pageSize.getHeight() - 34 - notas.length * 10) { doc.addPage(); y = 40; }
  doc.setFont("helvetica", "normal").setFontSize(7.2).setTextColor(...GRIS);
  notas.forEach((t, i) => doc.text(t, M, y + i * 10));

  pieDePdf(doc, { elemento: `Presupuesto actualizado${simulacion ? ` · simulación ${simulacion}` : ""}`,
    proyecto: obra?.nombre, margen: M / 2.83, abajo: 8 });
  const nombre = `Presupuesto actualizado - ${nombreLimpio(obra?.nombre)}${simulacion ? ` - ${nombreLimpio(simulacion)}` : ""}.pdf`;
  // PARA MANDÁRSELO AL CLIENTE (9/12/2026): el mismo papel, como archivo, sin bajarlo ni abrirlo.
  if (modo === "archivo") return new File([doc.output("blob")], nombre, { type: "application/pdf" });
  return mostrarPdf(doc, nombre, modo);
}
