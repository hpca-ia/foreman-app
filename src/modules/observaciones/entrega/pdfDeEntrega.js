// EL PDF DE LA LISTA DE ENTREGA (el punch list), para mandar o imprimir.
//
// Primero la lista: de qué proyecto es, cuánto falta —también por responsable—
// y la tabla de las observaciones, cada una con su número, la foto de cómo
// estaba y la de cómo quedó, quién la arregla y su estado. Después, cada hoja
// de plano que tiene pines de la lista, con su número: el mismo de la tabla.
//
// jsPDF y su tabla se cargan recién acá, como en el PDF del plano. Qué va
// escrito se arma sin pantalla (listaDeEntrega.js, filasDeEntrega.js) y se prueba; el dibujo
// necesita un lienzo. Lo escrito de cada renglón está en filasDeEntrega.js.
import { fechaCorta, hoyLocal } from "../planos/marcas.js";
import { hojaConMarcas, cargarImagen, papel, rgb } from "../planos/exportarPlano.js";
import { avanceDe, fraseDelAvance, detalleDelAvance, loQueDijoElClienteDeLaLista, avancePorResponsable, estaCerrada } from "./listaDeEntrega.js";
import { nombreDelPdfDeLaLista, resumenDeLaLista, textoDeLaFila, estadoDeLaFila } from "./filasDeEntrega.js";

const VERDE = [15, 61, 62];
/** El lado más largo de una foto en el PDF, en píxeles: se ve bien impresa en su casillero y el archivo no pesa de más. */
const LADO_DE_LA_FOTO = 640;
/** El casillero de cada foto en la tabla, en milímetros. */
const ANCHO_DE_LA_FOTO = 32;
const ALTO_DE_LA_FOTO = 24;

/** Una foto, achicada para el papel: { datos (JPEG), ancho, alto }; o null si no se pudo dibujar. */
async function fotoParaElPapel(url) {
  if (!url) return null;
  try {
    const imagen = await cargarImagen(url);
    const w = imagen.naturalWidth || 1, h = imagen.naturalHeight || 1;
    const k = Math.min(1, LADO_DE_LA_FOTO / Math.max(w, h));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(w * k)); lienzo.height = Math.max(1, Math.round(h * k));
    const ctx = lienzo.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const datos = lienzo.toDataURL("image/jpeg", 0.76);
    const medida = { ancho: lienzo.width, alto: lienzo.height };
    lienzo.width = 0; lienzo.height = 0;
    return { datos, ...medida };
  } catch {
    return null;
  }
}

/**
 * Arma el PDF.
 * @param recorrido      el de la lista: { fecha, participantes, cerrada_at }
 * @param observaciones  todas las de la lista: de ahí sale el avance, aunque el PDF traiga solo lo que falta
 * @param filas          las que van escritas (filasDeEntrega.js → filasDeLaLista)
 * @param numeros        el número de cada observación en la lista (numerosDeLaLista)
 * @param enlaces        { [foto_id]: url } y `hojas`, las de plano con sus pines (datosDeEntrega.js → loQueLlevaElPdf)
 * @param abrir          (revision) → el plano abierto (dibujoDePlano.js → abrirPlano)
 * @param alAvanzar      (texto) lo que se está haciendo, para mostrarlo
 * @returns { doc, archivo: File, nombre, paginas, titulo, resumen }
 */
export async function armarPdfDeLaEntrega({ proyecto = "", recorrido = null, observaciones = [], filas = [], numeros = {}, responsables = {}, enlaces = {}, hojas = [],
  abrir, soloLoQueFalta = false, quien = null, hoy = hoyLocal(), alAvanzar = null }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);

  // ── Las fotos, de a cuatro ──
  const pedidas = filas.flatMap(f => [f.antes, f.despues]).filter(Boolean);
  const fotos = {};
  for (let i = 0; i < pedidas.length; i += 4) {
    alAvanzar?.(pedidas.length > 4 ? `Preparando las fotos (${Math.min(i + 4, pedidas.length)} de ${pedidas.length})…` : "Preparando las fotos…");
    await Promise.all(pedidas.slice(i, i + 4).map(async f => { fotos[f.id] = await fotoParaElPapel(enlaces[f.id]); }));
  }

  // ── La lista ──
  alAvanzar?.("Escribiendo la lista…");
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
  const m = 14;
  let y = 18;
  const avance = avanceDe(observaciones);
  const cerrada = estaCerrada(recorrido);
  const delCliente = loQueDijoElClienteDeLaLista(avance, { corto: true });
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...VERDE);
  // De dónde sale: de «Punch list», su entrada del menú (16/12/2026). Antes decía «OBSERVACIONES».
  doc.text("FOREMAN · PUNCH LIST", m, y);
  y += 8;
  doc.setFontSize(15); doc.setTextColor(20, 20, 20);
  doc.text(soloLoQueFalta ? "Lista de entrega: lo que falta" : "Lista de entrega", m, y);
  y += 3;
  autoTable(doc, {
    startY: y, margin: { left: m, right: m }, theme: "plain",
    styles: { fontSize: 10, cellPadding: { top: 1.1, bottom: 1.1, left: 0, right: 2 }, textColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 26, fontStyle: "bold", textColor: [110, 110, 110] } },
    body: [
      proyecto ? ["Proyecto", papel(proyecto)] : null,
      ["Recorrido", papel([fechaCorta(recorrido?.fecha), recorrido?.participantes].filter(Boolean).join(" · ")) || "-"],
      ["La lista", cerrada ? `Cerrada el ${fechaCorta(hoyLocal(new Date(recorrido.cerrada_at)))}: ya no recibe observaciones` : "Abierta: todavía recibe observaciones"],
      ["Avance", papel([fraseDelAvance(avance), detalleDelAvance(avance)].filter(Boolean).join(" · "))],
      delCliente ? ["Cliente", papel(delCliente)] : null,
      ["Exportado", papel(`${fechaCorta(hoy)}${quien?.name ? `, por ${quien.name}` : ""}`)],
    ].filter(Boolean),
  });
  y = doc.lastAutoTable.finalY + 7;

  const estilos = { fontSize: 9, cellPadding: 2, textColor: [30, 30, 30], lineColor: [225, 225, 222], lineWidth: 0.1, overflow: "linebreak" };
  const cabeza = { fillColor: VERDE, textColor: 255, fontStyle: "bold" };
  const titulo = texto => {
    if (y > 262) { doc.addPage("a4", "portrait"); y = 18; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(60, 60, 60);
    doc.text(texto, m, y);
    y += 2.5;
  };

  const porQuien = avancePorResponsable(observaciones, responsables);
  if (porQuien.length) {
    titulo("POR RESPONSABLE");
    autoTable(doc, {
      startY: y, margin: { left: m, right: m }, tableWidth: 120, styles: estilos, headStyles: cabeza, rowPageBreak: "avoid",
      head: [["Quién la arregla", "Tiene", "Le faltan"]],
      body: porQuien.map(g => [papel(g.nombre), String(g.total), String(g.faltan)]),
      columnStyles: { 1: { cellWidth: 20, halign: "center" }, 2: { cellWidth: 24, halign: "center" } },
    });
    y = doc.lastAutoTable.finalY + 9;
  }

  titulo(`${soloLoQueFalta ? "LO QUE FALTA" : "LAS OBSERVACIONES"} · ${filas.length}`);
  if (!filas.length) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(120, 120, 120);
    doc.text(soloLoQueFalta && avance.total ? "No falta nada." : "Todavía no hay nada anotado.", m, y + 4);
    y += 11;
  } else {
    // La foto de una columna: la de cómo estaba (2) o la de cómo quedó (3).
    const laDe = (f, columna) => (columna === 2 ? f?.antes : f?.despues) || null;
    autoTable(doc, {
      startY: y, margin: { left: m, right: m, bottom: 14 }, styles: estilos, headStyles: cabeza, rowPageBreak: "avoid",
      head: [["N°", "Observación", "Cómo estaba", "Cómo quedó", "Estado"]],
      body: filas.map(f => [f.numero, papel(textoDeLaFila(f)), "", "", papel(estadoDeLaFila(f))]),
      columnStyles: { 0: { cellWidth: 11 }, 2: { cellWidth: ANCHO_DE_LA_FOTO + 4 }, 3: { cellWidth: ANCHO_DE_LA_FOTO + 4 }, 4: { cellWidth: 27 } },
      didParseCell: datos => {
        if (datos.section !== "body") return;
        const f = filas[datos.row.index];
        const columna = datos.column.index;
        if (columna === 0) {
          // El número va con el color de su estado, como el pin en el plano.
          datos.cell.styles.fillColor = rgb(f?.color); datos.cell.styles.textColor = 255; datos.cell.styles.fontStyle = "bold"; datos.cell.styles.halign = "center";
        }
        if (columna !== 2 && columna !== 3) return;
        const foto = laDe(f, columna);
        if (foto && fotos[foto.id]) { datos.cell.styles.minCellHeight = ALTO_DE_LA_FOTO + 4; return; }
        datos.cell.text = [foto ? "La foto no se pudo dibujar" : "Sin foto"];
        datos.cell.styles.textColor = [150, 150, 150]; datos.cell.styles.fontSize = 8;
      },
      didDrawCell: datos => {
        if (datos.section !== "body" || (datos.column.index !== 2 && datos.column.index !== 3)) return;
        const foto = fotos[laDe(filas[datos.row.index], datos.column.index)?.id];
        if (!foto) return;
        const k = Math.min((datos.cell.width - 4) / foto.ancho, (datos.cell.height - 4) / foto.alto);
        const w = foto.ancho * k, h = foto.alto * k;
        doc.addImage(foto.datos, "JPEG", datos.cell.x + (datos.cell.width - w) / 2, datos.cell.y + (datos.cell.height - h) / 2, w, h, undefined, "FAST");
      },
    });
    y = doc.lastAutoTable.finalY + 6;
    if (y > 280) { doc.addPage("a4", "portrait"); y = 18; }
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(120, 120, 120);
    doc.text(`El número lleva el color de su estado: rojo, abierta; naranja, en proceso; azul, resuelta (falta verificarla); verde, verificada${filas.some(f => f.anulada) ? "; gris, anulada" : ""}.`, m, y);
  }

  // ── Las hojas de plano, con los pines de la lista ──
  const estadoDe = Object.fromEntries(observaciones.filter(Boolean).map(o => [o.id, o.estado]));
  const margen = 8;
  const abiertos = new Map();
  try {
    for (let i = 0; i < hojas.length; i += 1) {
      const h = hojas[i];
      alAvanzar?.(hojas.length > 1 ? `Dibujando la hoja ${i + 1} de ${hojas.length}…` : "Dibujando el plano…");
      if (!abiertos.has(h.revision.id)) abiertos.set(h.revision.id, abrir ? await abrir(h.revision) : null);
      const plano = abiertos.get(h.revision.id);
      if (!plano || plano.error || h.hoja > (plano.hojas || 1)) continue;
      let imagen = null;
      try {
        const marcas = h.pines.map(p => ({ id: p.observacion_id, observacion_id: p.observacion_id, tipo: "pin", hoja: h.hoja, x: p.x, y: p.y, observacion: { estado: estadoDe[p.observacion_id] } }));
        imagen = await hojaConMarcas(await plano.hoja(h.hoja), { marcas, ronda: null, numeros });
      } catch {
        continue;
      }
      const orientacion = imagen.ancho >= imagen.alto ? "landscape" : "portrait";
      doc.addPage("a4", orientacion);
      const anchoHoja = doc.internal.pageSize.getWidth(), altoHoja = doc.internal.pageSize.getHeight();
      const delPlano = papel(`${h.documento.codigo} · rev. ${h.revision.revision || "-"}${h.documento.titulo ? ` - ${h.documento.titulo}` : ""}`);
      doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...VERDE);
      doc.text(doc.splitTextToSize(delPlano, anchoHoja - margen * 2 - 70)[0] || "", margen, margen + 3);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(90, 90, 90);
      doc.text(papel([plano.hojas > 1 ? `Hoja ${h.hoja} de ${plano.hojas}` : "", "Lista de entrega"].filter(Boolean).join(" · ")), anchoHoja - margen, margen + 3, { align: "right" });
      const arriba = margen + 6, lugarAncho = anchoHoja - margen * 2, lugarAlto = altoHoja - arriba - margen - 4;
      const escala = Math.min(lugarAncho / imagen.ancho, lugarAlto / imagen.alto);
      const w = imagen.ancho * escala, alt = imagen.alto * escala;
      doc.addImage(imagen.datos, "JPEG", margen + (lugarAncho - w) / 2, arriba, w, alt, undefined, "FAST");
      doc.setDrawColor(200, 200, 200); doc.setLineWidth(0.1); doc.rect(margen + (lugarAncho - w) / 2, arriba, w, alt);
    }
  } finally {
    for (const plano of abiertos.values()) { try { plano?.cerrar?.(); } catch { /* ya estaba cerrado */ } }
  }

  // ── El pie de cada hoja ──
  const paginas = doc.getNumberOfPages();
  const alPie = papel(`FOREMAN · Lista de entrega${proyecto ? ` · ${proyecto}` : ""} · exportado el ${fechaCorta(hoy)}`);
  for (let p = 1; p <= paginas; p += 1) {
    doc.setPage(p);
    const anchoHoja = doc.internal.pageSize.getWidth(), altoHoja = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(140, 140, 140);
    doc.text(doc.splitTextToSize(alPie, anchoHoja - margen * 2 - 30)[0] || "", margen, altoHoja - 4);
    doc.text(`Página ${p} de ${paginas}`, anchoHoja - margen, altoHoja - 4, { align: "right" });
  }

  const nombre = nombreDelPdfDeLaLista({ proyecto, hoy });
  const resumen = resumenDeLaLista({ proyecto, fecha: recorrido?.fecha, cerrada, avance, filas, soloLoQueFalta });
  const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
  return { doc, archivo, nombre, paginas, titulo: `Lista de entrega${proyecto ? ` · ${proyecto}` : ""}`, resumen };
}
