import { cargarPDF } from "../../lib/exportar";
import { pieDePdf } from "../../lib/piePdf";
import { mostrarPdf } from "../../lib/abrirPdf";
import { logoParaPDF } from "../../lib/logos";
import { logoEmpresa } from "../../lib/marca";
import { respaldoDeLoQueNoSePaga } from "./cuentaDiferencias.js";
import { baseSinIva } from "./contratoDeLaObra.js";
import { rubrosDe, grupoDe } from "./variosRubros.js";
import { esBaja } from "./bajasDelContrato.js";

// EL ANÁLISIS DE DIFERENCIAS, EN PAPEL.
//
// Cincuenta y un renglones no se deciden en una pantalla. Se imprimen, se
// miran en el escritorio con el presupuesto al lado, se marcan con lápiz y se
// discuten en una reunión — o se le mandan al residente para que diga cuáles
// ya estaban incluidas. Eso es trabajo de dos días y de dos personas, y hasta
// que no termina no hay orden de cambio que armar.
//
// Por eso el papel lleva TODO lo que hace falta para decidir sin la pantalla
// delante: qué trae la propuesta, contra qué rubro del contrato se comparó, con
// qué cantidad y a qué precio se contrató, y una columna en blanco para
// escribir la decisión a mano.

const TINTA = [15, 61, 62];
const NEGRO = [17, 24, 39];
const GRIS = [107, 114, 128];

const plata = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`)
  .toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" }) : "");

// Cuándo se decidió, en la hora de acá: una decisión tomada a las ocho de la
// noche en Quito ya es el día siguiente en la hora en que se guarda.
const diaCorto = f => (f ? new Date(f)
  .toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" }) : "");

const GRUPOS = [
  ["nuevo", "NO ESTÁ EN EL CONTRATO", "Trabajo que el presupuesto no cubre. Hay que ponerle precio."],
  ["mas_cantidad", "MÁS CANTIDAD QUE LA CONTRATADA", "El rubro existe y su precio ya está acordado: se cobra la diferencia."],
  ["menos_cantidad", "MENOS CANTIDAD QUE LA CONTRATADA", "Trabajo contratado que no se hizo: se le devuelve al cliente."],
  // Lo eligió una persona en el presupuesto: la cotización no lo trae (bajasDelContrato.js).
  ["no_se_instala", "NO SE VA A INSTALAR", "Está en el contrato y no se hace: se le descuenta al cliente, al precio del contrato."],
  ["subio_precio", "EL MISMO RUBRO, MÁS CARO QUE EL COSTO CARGADO",
    "Cambió el costo, no la cantidad. El precio del cliente no se mueve: esto va contra nuestro margen."],
  ["bajo_precio", "EL MISMO RUBRO, MÁS BARATO: ES EFICIENCIA",
    "Lo cotizan por debajo de lo presupuestado. Al cliente no se le cobra ni se le devuelve nada: queda a favor de la obra."],
];

const DICE = { cobrar: "SE COBRA", reemplaza: "ENTRA ENTERO, SALE EL DEL CONTRATO", incluido: "YA ESTABA", nuestro: "ES NUESTRO",
  no_se_paga: "NO SE PAGA", eficiencia: "A FAVOR", pendiente: "" };

/**
 * @param analisis  la fila de obra_analisis
 * @param lineas    sus diferencias
 * @param rubros    los del contrato, para decir contra qué se comparó
 */
export async function pdfDiferencias({ analisis, lineas = [], rubros = [], obra, proyecto }, modo = "abrir") {
  const { jsPDF, autoTable } = await cargarPDF();
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const ANCHO = doc.internal.pageSize.getWidth();
  const M = 36;
  let y = 40;

  try {
    const url = logoEmpresa();
    if (url) {
      const logo = await logoParaPDF(url);
      if (logo) doc.addImage(logo.dataUrl, "PNG", M, y - 12, 70, (70 * logo.height) / logo.width);
    }
  } catch { /* sin logo se sigue */ }

  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...TINTA);
  doc.text("DIFERENCIAS CONTRA EL CONTRATO", ANCHO - M, y, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...NEGRO);
  doc.text(proyecto || obra?.nombre || "", ANCHO - M, y + 14, { align: "right" });
  doc.setFontSize(8.5).setTextColor(...GRIS);
  doc.text([analisis?.archivo_nombre, analisis?.proveedor, dia(analisis?.created_at)].filter(Boolean).join("  ·  "),
    ANCHO - M, y + 27, { align: "right" });
  y += 44;

  const porRubro = new Map(rubros.map(r => [Number(r.id), r]));
  const n = v => Number(v) || 0;

  for (const [clave, titulo, pista] of GRUPOS) {
    const suyas = lineas.filter(l => (esBaja(l) ? "no_se_instala" : l.hallazgo) === clave);
    if (!suyas.length) continue;

    const suma = suyas.reduce((t, l) => t + n(l.monto), 0);
    // EL TÍTULO NO QUEDA SOLO AL PIE. Con el cuadro de arriba terminando al
    // borde, el título del grupo siguiente y su explicación se escribían
    // encima del pie de la hoja, y el cuadro arrancaba en la otra. Si no entra
    // el título con el encabezado y una fila, va todo a la hoja siguiente.
    if (y > doc.internal.pageSize.getHeight() - 110) { doc.addPage(); y = 44; }
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...TINTA);
    doc.text(`${titulo}  ·  ${suyas.length}  ·  $${plata(suma)} ${clave === "no_se_instala" ? "al precio del contrato" : "de costo"}`, M, y);
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...GRIS);
    doc.text(pista, M, y + 10);
    y += 18;

    autoTable(doc, {
      startY: y,
      // CANTIDAD, UNITARIO Y TOTAL DE LOS DOS LADOS. Con el total solo no se
      // puede discutir nada: $660 puede ser un precio malo con la cantidad bien
      // o un precio bien con la cantidad inflada, y son dos reclamos distintos.
      head: [["QUÉ TRAE LA PROPUESTA", "CANT", "UNID", "C. UNIT", "TOTAL",
        "CONTRA QUÉ RUBRO DEL CONTRATO", "CONTRATADO", "P. UNIT", "COSTO CARG.", "LO QUE SE ANOTÓ", "DECISIÓN"]],
      body: suyas.map(l => {
        const r = porRubro.get(Number(l.obra_rubro_id));
        // CONTRA VARIOS RUBROS, LA HOJA LOS NOMBRA A TODOS. El renglón se midió
        // entero contra lo que suman; con el primero solo, el papel que se
        // discute en la reunión decía que se había comparado contra un rubro,
        // con una cantidad y un precio que no son contra los que se midió.
        const grupo = rubrosDe(l).length > 1 ? grupoDe(rubrosDe(l), rubros) : null;
        const deVarios = !!grupo && grupo.rubros.length > 1;
        const nombre = x => `${x.numero || ""} ${x.descripcion || ""}`.trim()
          + (x.origen === "orden_cambio" ? "  (vino de una orden de cambio)" : "");
        // SIN IVA, como en la pantalla: el total del rubro lo lleva adentro, y
        // al lado va el costo de la propuesta, que no lo tiene.
        const pu = r && n(r.cantidad) ? baseSinIva(r) / n(r.cantidad) : null;
        const cu = n(l.cantidad) && !esBaja(l) ? n(l.monto) / n(l.cantidad) : null;
        return [
          l.descripcion,
          plata(l.cantidad), l.unidad || "",
          cu == null ? "" : `$${plata(cu)}`,
          `$${plata(l.monto)}`,
          deVarios ? `${grupo.rubros.map(nombre).join("\n")}\n(el total del papel contra lo que suman los ${grupo.rubros.length})`
            : r ? nombre(r) : "— no hay rubro que lo cubra —",
          deVarios ? `suman $${plata(grupo.presupuestado)}` : r ? `${plata(r.cantidad)} ${r.unidad || ""}`.trim() : "",
          deVarios || pu == null ? "" : `$${plata(pu)}`,
          !deVarios && r && n(r.costo_unitario) > 0 ? `$${plata(r.costo_unitario)}` : "",
          // Lo anotado viaja al papel: es lo que se lee en la reunión, y sin
          // esto la hoja impresa pierde justo la parte que alguien pensó. Va
          // ENTERO: la nota es la razón de la decisión, y cortada en la letra
          // ciento veinte es media razón.
          String(l.nota || "").trim(),
          // La decisión tomada, o el espacio para escribirla a mano.
          l.decision === "cobrar" && l.hallazgo === "menos_cantidad" ? "SE DESCUENTA" : DICE[l.decision] || "",
        ];
      }),
      theme: "grid",
      headStyles: { fillColor: [249, 250, 251], textColor: GRIS, fontSize: 7, fontStyle: "bold", lineColor: [229, 231, 235] },
      styles: { fontSize: 7.5, cellPadding: 4, lineColor: [229, 231, 235], textColor: NEGRO, minCellHeight: 16 },
      columnStyles: {
        0: { cellWidth: "auto" }, 1: { cellWidth: 32, halign: "right" }, 2: { cellWidth: 28, halign: "center" },
        3: { cellWidth: 46, halign: "right" }, 4: { cellWidth: 52, halign: "right", fontStyle: "bold" },
        5: { cellWidth: 152 }, 6: { cellWidth: 62, halign: "right" }, 7: { cellWidth: 46, halign: "right" },
        8: { cellWidth: 50, halign: "right" }, 9: { cellWidth: 110, fontSize: 7 },
        10: { cellWidth: 56, halign: "center", fontStyle: "bold" },
      },
      margin: { left: M, right: M },
    });
    y = doc.lastAutoTable.finalY + 16;
  }

  // El total de lo que está en discusión, al pie: es el número de la reunión.
  const enJuego = lineas.filter(l => l.hallazgo !== "menos_cantidad").reduce((t, l) => t + n(l.monto), 0);
  const devolver = lineas.filter(l => l.hallazgo === "menos_cantidad" && !esBaja(l)).reduce((t, l) => t + n(l.monto), 0);
  const noSeInstala = lineas.filter(esBaja).reduce((t, l) => t + n(l.monto), 0);
  if (y > doc.internal.pageSize.getHeight() - 70) { doc.addPage(); y = 44; }
  doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...NEGRO);
  const resp = respaldoDeLoQueNoSePaga(lineas);
  doc.text(`En discusión: $${plata(enJuego)} de costo a cobrar`
    + (devolver ? `  ·  $${plata(devolver)} a devolver` : "")
    + (noSeInstala ? `  ·  $${plata(noSeInstala)} que no se instala, al precio del contrato` : "")
    + (resp.total ? `  ·  de eso, $${plata(resp.total)} no se paga: el detalle va en la hoja siguiente` : ""), M, y);
  doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...GRIS);
  doc.text("Los precios son de costo, sin IVA. Lo que se le cobre al cliente sale de una orden de cambio,"
    + " con su margen y su IVA al pie.", M, y + 11);

  // ── LO QUE NO SE PAGA, EN SU PROPIA HOJA ─────────────────────────────────
  //
  // Es la hoja que se pone delante del proveedor cuando vuelve a reclamar un
  // renglón: lo que dice SU papel, qué parte no se paga, cuánto es, por qué, y
  // quién lo decidió y cuándo. Va aparte del análisis —que es un papel de
  // trabajo nuestro, con costos cargados y precios al cliente— para poder
  // sacarla sola y entregarla sin mostrar lo demás.
  if (resp.renglones.length) {
    doc.addPage();
    y = 44;
    doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...TINTA);
    doc.text("LO QUE NO SE PAGA", M, y);
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...NEGRO);
    doc.text(proyecto || obra?.nombre || "", ANCHO - M, y, { align: "right" });
    doc.setFontSize(8.5).setTextColor(...GRIS);
    doc.text([analisis?.proveedor, analisis?.archivo_nombre, dia(analisis?.created_at)].filter(Boolean).join("  ·  "),
      M, y + 14);
    doc.setFontSize(7.5);
    doc.text(`${resp.renglones.length === 1 ? "Este renglón de la propuesta no se paga" : `Estos ${resp.renglones.length} renglones de la propuesta no se pagan`}.`
      + " Al lado de cada uno: qué parte, cuánto es, por qué, y quién lo decidió y cuándo.", M, y + 26);
    y += 38;

    autoTable(doc, {
      startY: y,
      head: [["LO QUE COBRA LA PROPUESTA", "CANT", "UNID", "P. UNIT", "TOTAL",
        "QUÉ NO SE PAGA", "MONTO", "POR QUÉ", "LO DECIDIÓ"]],
      body: resp.renglones.map(r => [
        r.descripcion,
        plata(r.cantidad), r.unidad,
        r.unitario == null ? "" : `$${plata(r.unitario)}`,
        `$${plata(r.total)}`,
        r.que,
        `$${plata(r.monto)}`,
        // Sin nota queda el espacio en blanco, para escribirla a mano: una
        // razón inventada por el programa sería peor que ninguna.
        r.porque,
        [r.quien, diaCorto(r.cuando)].filter(Boolean).join("\n"),
      ]),
      foot: [[
        { content: "TOTAL QUE NO SE PAGA", colSpan: 6, styles: { halign: "right" } },
        { content: `$${plata(resp.total)}`, styles: { halign: "right" } },
        { content: "a costo, sin IVA", colSpan: 2, styles: { fontStyle: "normal", textColor: GRIS } },
      ]],
      showFoot: "lastPage",
      theme: "grid",
      headStyles: { fillColor: [249, 250, 251], textColor: GRIS, fontSize: 7, fontStyle: "bold", lineColor: [229, 231, 235] },
      footStyles: { fillColor: [249, 250, 251], textColor: NEGRO, fontSize: 8, fontStyle: "bold",
        lineColor: [229, 231, 235], lineWidth: 0.5 },
      styles: { fontSize: 7.5, cellPadding: 4, lineColor: [229, 231, 235], textColor: NEGRO, minCellHeight: 22 },
      columnStyles: {
        0: { cellWidth: "auto" }, 1: { cellWidth: 38, halign: "right" }, 2: { cellWidth: 30, halign: "center" },
        3: { cellWidth: 50, halign: "right" }, 4: { cellWidth: 58, halign: "right" },
        5: { cellWidth: 92 }, 6: { cellWidth: 60, halign: "right", fontStyle: "bold" },
        7: { cellWidth: 200 }, 8: { cellWidth: 78, fontSize: 7 },
      },
      margin: { left: M, right: M },
    });
  }

  pieDePdf(doc, {
    elemento: `Diferencias · ${analisis?.archivo_nombre || ""}`.trim(),
    proyecto: proyecto || obra?.nombre, margen: M / 2.83, abajo: 9,
  });

  const nombre = `Diferencias - ${String(analisis?.archivo_nombre || "propuesta")
    .replace(/\.[a-z]+$/i, "").replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, "").trim().slice(0, 50)}.pdf`;
  return mostrarPdf(doc, nombre, modo);
}
