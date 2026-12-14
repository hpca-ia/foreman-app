// Exportación de reportes: Excel para los datos, PDF para el documento
// que se presenta o se envía (con las facturas adjuntas).

// Excel y PDF se piden cuando alguien exporta, no al abrir FOREMAN. Traerlos
// siempre significaba que quien entra en el teléfono a ver sus tareas del día
// bajaba igual el motor de Excel y el de PDF: la mayor parte del peso, para
// algo que usa una persona una vez por semana.
import { pieDePdf } from "./piePdf";
import { esPdf, paginasDelPdf, incrustarPdfs, comoDocumento } from "./adjuntosDelPdf";
import { medible, partirTexto, tandasDeRenglones } from "./textoDelPdf.js";

let XLSX, jsPDF, autoTable;
const cargarExcel = async () => { XLSX = XLSX || await import("xlsx"); return XLSX; };
export const cargarPDF = async () => {
  if (!jsPDF) {
    const [pdf, tabla] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
    jsPDF = pdf.jsPDF;
    autoTable = tabla.default;
  }
  return { jsPDF, autoTable };
};

const MARCA = [15, 61, 62];       // --brand
const TINTA = [17, 24, 39];       // --ink
const GRIS = [107, 114, 128];

export const money = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hoyTexto = () => new Date().toLocaleDateString("es-EC", { day: "2-digit", month: "long", year: "numeric" });
// EL LOGO DE LA CASA, en los reportes también. La planilla del control, el
// reporte de caja chica y el rol salen de la oficina igual que un acta, y eran
// los únicos papeles de FOREMAN sin membrete. Se pide recién al armar el PDF
// —este archivo se carga sin la base ni el depósito— y si no carga, el reporte
// sale igual.
async function logoDeLaCasa() {
  try {
    const [{ logoParaPDF }, { logoEmpresa }] = await Promise.all([import("./logos"), import("./marca")]);
    return await logoParaPDF(logoEmpresa());
  } catch { return null; }
}

const limpiarNombre = s => (s || "reporte").replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, "").trim().slice(0, 60);

/**
 * Excel con una o varias hojas.
 * @param hojas [{ nombre, filas: [[]], anchos?: [] }]
 */
export async function exportarExcel(nombreArchivo, hojas) {
  await cargarExcel();
  const wb = XLSX.utils.book_new();
  for (const hoja of hojas) {
    const ws = XLSX.utils.aoa_to_sheet(hoja.filas);
    if (hoja.anchos) ws["!cols"] = hoja.anchos.map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, hoja.nombre.slice(0, 31));
  }
  XLSX.writeFile(wb, `${limpiarNombre(nombreArchivo)}.xlsx`);
}

/**
 * PDF con encabezado, bloques de tabla y, opcionalmente, las facturas
 * escaneadas al final (una por página).
 *
 * @param titulo      título del documento
 * @param subtitulo   línea bajo el título (obra, período…)
 * @param resumen     [{label, valor}] tarjetas de totales
 * @param bloques     [{titulo, columnas, filas, anchos?, filasDestacadas?, destacarSinNegrita?, nota?}]
 * @param adjuntos    [{titulo, url}] los sustentos: fotos o PDF (adjuntosDelPdf.js)
 * @param indiceAdjuntos  agrega un índice de los anexos antes de las imágenes
 */
export async function construirPDF({ titulo, subtitulo, resumen = [], bloques = [], adjuntos = [], indiceAdjuntos = false, onProgreso, onFalta, tono, pie }) {
  const FUERTE = tono?.fuerte || MARCA, SUAVE = tono?.suave || [231, 241, 239];
  await cargarPDF();
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth();
  let y = 42;

  const logo = await logoDeLaCasa();
  let anchoLogo = 0;
  if (logo) {
    const alto = 22;
    anchoLogo = (logo.width / logo.height) * alto;
    doc.addImage(logo.dataUrl, "PNG", ancho - 40 - anchoLogo, 27, anchoLogo, alto);
  }
  // El título y el subtítulo, al ancho que deja el logo: un nombre de obra
  // largo baja de renglón en vez de escribirse encima del logo o fuera de la hoja.
  const lugar = ancho - 80 - (anchoLogo ? anchoLogo + 24 : 0);
  const lineasTitulo = partirTexto(doc, titulo, lugar, "bold", 15, medible);
  doc.setTextColor(...TINTA);
  doc.text(lineasTitulo, 40, y);
  y += 16 + (lineasTitulo.length - 1) * 17;
  if (subtitulo) {
    const lineasSub = partirTexto(doc, subtitulo, lugar, "normal", 9.5, medible);
    doc.setTextColor(...GRIS);
    doc.text(lineasSub, 40, y); y += 14 + (lineasSub.length - 1) * 11;
  }
  doc.setFontSize(8); doc.setTextColor(...GRIS);
  doc.text(`Generado el ${hoyTexto()} · FOREMAN`, 40, y);
  y += 18;

  if (resumen.length) {
    const anchoTarjeta = (ancho - 80) / resumen.length;
    resumen.forEach((r, i) => {
      const x = 40 + i * anchoTarjeta;
      doc.setDrawColor(228, 228, 225); doc.setFillColor(250, 250, 248);
      doc.roundedRect(x, y, anchoTarjeta - 8, 40, 4, 4, "FD");
      doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(...GRIS);
      doc.text(r.label.toUpperCase(), x + 9, y + 14);
      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(...(r.color || TINTA));
      // Un valor largo no se escribe encima de la tarjeta de al lado: se achica.
      for (let letra = 11; letra > 6.5 && doc.getTextWidth(String(r.valor)) > anchoTarjeta - 22; letra -= 0.5) doc.setFontSize(letra - 0.5);
      doc.text(String(r.valor), x + 9, y + 30);
    });
    y += 54;
  }

  for (const b of bloques) {
    if (b.titulo) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...FUERTE);
      doc.text(b.titulo, 40, y); y += 8;
    }
    autoTable(doc, {
      startY: y,
      head: [b.columnas],
      body: b.filas,
      margin: { left: 40, right: 40 },
      // `altoFila`: para el cuadro que se firma a mano —el rol—, cada fila
      // con el alto de una firma.
      styles: { fontSize: 7.5, cellPadding: 4, textColor: TINTA, lineColor: [235, 235, 232], lineWidth: 0.5,
        ...(b.altoFila ? { minCellHeight: b.altoFila, valign: "middle" } : {}) },
      headStyles: { fillColor: SUAVE, textColor: FUERTE, fontStyle: "bold", fontSize: 7, minCellHeight: 0 },
      alternateRowStyles: { fillColor: [252, 252, 251] },
      columnStyles: b.anchos || {},
      rowPageBreak: "avoid",   // una fila no se parte entre dos páginas
      didParseCell: d => {
        if (d.section === "body" && b.filasDestacadas?.includes(d.row.index)) {
          d.cell.styles.fillColor = SUAVE;
          if (!b.destacarSinNegrita) d.cell.styles.fontStyle = "bold";
        }
      },
    });
    y = doc.lastAutoTable.finalY + 8;
    // LA CONDICIÓN, DEBAJO DE SU CUADRO.
    //
    // Hay cuadros que no se entienden solos: un anticipo y una nota de crédito
    // no son gastos como los otros, y quien recibe el documento —el cliente—
    // no tiene por qué deducirlo de la palabra del encabezado. Se escribe.
    if (b.nota) {
      const lineas = partirTexto(doc, b.nota, 515, "normal", 7.5, medible);
      doc.setTextColor(...TINTA);
      // NO ENCIMA DEL PIE. Cuando el cuadro termina justo al borde de la
      // hoja, el segundo renglón de la nota se montaba sobre el pie de la
      // página: si no entra debajo de su cuadro, va arriba en la siguiente.
      for (const t of tandasDeRenglones({ cuantos: lineas.length, y, paso: 9, techo: 42, piso: doc.internal.pageSize.getHeight() - 18 })) {
        if (t.hojaNueva) { doc.addPage(); y = 42; }
        doc.text(lineas.slice(t.desde, t.hasta), 40, y);
        y += (t.hasta - t.desde) * 9;
      }
      y += 4;
    }
    y += 14;
    if (y > doc.internal.pageSize.getHeight() - 80) { doc.addPage(); y = 42; }
  }

  // Índice de anexos: útil cuando el PDF es solo el legajo de facturas
  if (indiceAdjuntos && adjuntos.length) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...FUERTE);
    doc.text(`Anexos (${adjuntos.length})`, 40, y); y += 8;
    autoTable(doc, {
      startY: y,
      head: [["#", "Documento"]],
      body: adjuntos.map((a, i) => [i + 1, a.titulo || `Anexo ${i + 1}`]),
      margin: { left: 40, right: 40 },
      styles: { fontSize: 8, cellPadding: 4, textColor: TINTA, lineColor: [235, 235, 232], lineWidth: 0.5 },
      headStyles: { fillColor: SUAVE, textColor: FUERTE, fontStyle: "bold", fontSize: 7 },
      columnStyles: { 0: { cellWidth: 30 } },
    });
  }

  // LOS SUSTENTOS, en el orden de la lista: cada foto en su hoja, y cada hoja
  // de un sustento en PDF en la suya.
  const porIncrustar = await pegarSustentos(doc, adjuntos, { onProgreso, onFalta });

  // Qué es, de qué proyecto y cuándo se emitió, en cada hoja.
  pieDePdf(doc, { elemento: pie?.elemento ?? titulo, proyecto: pie?.proyecto, margen: 14, abajo: 7 });
  return cerrarConSustentos(doc, porIncrustar);
}

/**
 * Pega los sustentos detrás de un documento ya dibujado: cada foto en su
 * hoja, y cada hoja de un sustento en PDF en la suya, con su título arriba.
 * Antes solo entraban las fotos y un PDF se salteaba sin decir nada
 * (adjuntosDelPdf.js).
 *
 * Lo usan el reporte con anexos y el papel de la orden de compra, que lleva
 * detrás la cotización original. Las medidas están en puntos y se pasan a la
 * unidad del documento, que en uno es puntos y en el otro milímetros.
 *
 * @param adjuntos  [{ titulo, url }]
 * @returns lo que queda por incrustar al cerrar: se le pasa a `cerrarConSustentos`
 */
export async function pegarSustentos(doc, adjuntos = [], { onProgreso, onFalta } = {}) {
  const k = doc.internal.scaleFactor || 1;   // cuántos puntos es una unidad del documento
  const u = puntos => puntos / k;
  const titular = texto => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...TINTA);
    // Un título largo se achica y, si ni así entra, baja de renglón: no se sale de la hoja.
    const lugar = doc.internal.pageSize.getWidth() - u(80);
    for (let letra = 10; letra > 8 && doc.getTextWidth(texto) > lugar; letra -= 0.5) doc.setFontSize(letra - 0.5);
    const lineas = doc.splitTextToSize(texto, lugar).slice(0, 2);
    doc.text(lineas, u(40), u(lineas.length > 1 ? 36 : 42));
  };
  const porIncrustar = [];
  let n = 0;
  for (const adj of adjuntos) {
    n++;
    onProgreso?.(n, adjuntos.length);
    const nombre = adj.titulo || `Factura ${n}`;
    const a = adj.url ? await cargarAdjunto(adj.url) : null;
    if (!a) {
      // No se pudo bajar o no es ni foto ni PDF: se dice, en su lugar, y a quien lo pidió.
      onFalta?.(adj);
      doc.addPage(); titular(nombre);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRIS);
      doc.text(adj.siFalta || "Este sustento no se pudo incluir: no se pudo abrir el archivo. Está cargado en FOREMAN, en el gasto.", u(40), u(62));
      continue;
    }
    if (a.tipo === "imagen") {
      doc.addPage();
      titular(nombre);
      const maxW = doc.internal.pageSize.getWidth() * k - 80, maxH = doc.internal.pageSize.getHeight() * k - 100;
      const escala = Math.min(maxW / a.width, maxH / a.height, 1);
      doc.addImage(a.dataUrl, "JPEG", u(40), u(56), u(a.width * escala), u(a.height * escala));
      continue;
    }
    // UN PDF: una hoja del reporte por cada hoja suya, parada o acostada como
    // ella, con el mismo título. La hoja del sustento se dibuja al final.
    a.paginas.forEach((hoja, i) => {
      doc.addPage("a4", hoja.ancho > hoja.alto ? "landscape" : "portrait");
      titular(a.paginas.length > 1 ? `${nombre} · hoja ${i + 1} de ${a.paginas.length}` : nombre);
      const W = doc.internal.pageSize.getWidth() * k, H = doc.internal.pageSize.getHeight() * k;
      porIncrustar.push({
        pagina: doc.getNumberOfPages(), origen: a.origen, indice: i, hoja,
        hueco: { x: 40, arriba: 56, ancho: W - 80, alto: H - 100 },
      });
    });
  }
  return porIncrustar;
}

/**
 * Cierra el documento. Con sustentos en PDF lo termina pdf-lib, y se devuelve
 * con las mismas salidas que el de jsPDF: guardar, blob y base64.
 */
export async function cerrarConSustentos(doc, porIncrustar = []) {
  if (!porIncrustar.length) return doc;
  const paginas = doc.getNumberOfPages();
  return comoDocumento(await incrustarPdfs(doc.output("arraybuffer"), porIncrustar), paginas);
}

/** Construye el PDF y lo descarga. */
export async function exportarPDF(opciones) {
  const doc = await construirPDF(opciones);
  doc.save(`${limpiarNombre(opciones.nombreArchivo)}.pdf`);
}

/**
 * Baja un sustento y dice qué es.
 *
 * @returns { tipo: "imagen", dataUrl, width, height } — pasada a JPEG para
 *          que jsPDF pueda incrustarla—, { tipo: "pdf", origen, paginas } o
 *          null si no se pudo bajar o no es ninguna de las dos cosas
 */
async function cargarAdjunto(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!String(blob.type || "").startsWith("image/")) {
      // UN PDF TAMBIÉN ES UN SUSTENTO. Se reconoce por cómo empieza el
      // archivo y no solo por el tipo que diga el depósito.
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (blob.type !== "application/pdf" && !esPdf(bytes)) return null;
      const { origen, paginas } = await paginasDelPdf(bytes);
      return paginas.length ? { tipo: "pdf", origen, paginas } : null;
    }
    const bitmap = await createImageBitmap(blob);
    const escala = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return { tipo: "imagen", dataUrl: canvas.toDataURL("image/jpeg", 0.8), width: canvas.width, height: canvas.height };
  } catch {
    return null;
  }
}
