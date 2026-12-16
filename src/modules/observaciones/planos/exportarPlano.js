// EL PLANO CON SUS MARCAS Y SU LISTA, EN UN PDF PARA MANDAR.
//
// Hernán, 10/12/2026: «esos comentarios tener la capacidad de exportar y
// enviar por correo o WP, aparte de que el equipo las vean».
//
// El PDF trae cada hoja que tiene algo marcado —con sus pines, sus dibujos y
// sus números, como se ve en la pantalla— y después la lista: las
// observaciones de obra y los cambios pedidos al plano, con su estado y quién
// los tiene. Sale lo que se está mirando: esa revisión de Observaciones, con
// «Todas» o con «Pendientes».
//
// jsPDF y su tabla se cargan recién acá, como en la constancia de Documentos.
// Qué va escrito —las filas, el resumen para el mensaje, el nombre del
// archivo— no necesita pantalla y se prueba; el dibujo necesita un lienzo.
import {
  ANCHO_DE_LA_CAPA, LETRA, LETRA_DEL_CUADRO, RENGLON_DEL_CUADRO, MARGEN_DEL_CUADRO, caminoDe, cajaDelCuadro, letraDe, esGeneral, esDeCambio,
  insigniasDe, colorDeLaMarca, estadoQueSeVe, etiquetaDeCambio, etiquetaDeRonda, fechaCorta, hoyLocal, ESTADOS_DEL_CAMBIO,
} from "./marcas.js";
import { fuenteDelCuadro, LETRA_DE_LA_APP } from "./medidaDeTexto.js";
import { seguro } from "../../../lib/textoDelPdf.js";

/** Los estados de una observación, como se leen (los mismos de observaciones.js, que acá no se puede traer: lee la base). */
const ESTADO_DE_LA_OBSERVACION = { abierta: "Abierta", en_proceso: "En proceso", resuelta: "Resuelta", verificada: "Verificada", anulada: "Anulada" };
/** A cuántos píxeles de ancho se dibuja cada hoja en el PDF: se lee bien impresa y no pesa de más. */
const ANCHO_EN_EL_PDF = 2200;
const VERDE = [15, 61, 62];

/** Lo que la letra del PDF sabe escribir: sin rayas ni comillas curvas, y sin los signos que no tiene (un emoji saldría como basura). */
export const papel = t => seguro(t).replace(/\u2026/g, "...").replace(/\u2022/g, "-").replace(/[^\n\x20-\xff]/g, "").trim();

/**
 * Las hojas que van al PDF: las que tienen algo marcado, en orden. Si ninguna
 * tiene (solo hay observaciones generales), la primera: que se vea de qué
 * plano se habla.
 */
export function hojasParaExportar(marcas = [], hojas = 1) {
  const con = new Set((Array.isArray(marcas) ? marcas : []).filter(m => m && !esGeneral(m)).map(m => Number(m.hoja) || 1).filter(h => h >= 1 && h <= hojas));
  return con.size ? [...con].sort((a, b) => a - b) : [1];
}

const dondeDice = (fila, hojas) => (fila.general ? "General" : Number(hojas) > 1 ? `Hoja ${fila.hoja}` : "En el plano");

/**
 * Las observaciones de la lista (marcas.js → listaDeLaRevision), como van escritas.
 * @param responsables  { [observacion_id]: [{ nombre }] } (observaciones.js → responsablesDe)
 */
export function filasDeObservaciones(lista, { responsables = {}, hojas = 1 } = {}) {
  return (lista?.observaciones || []).map(o => ({
    numero: o.numero != null ? String(o.numero) : "-",
    que: o.observacion?.titulo || "-",
    detalle: o.observacion?.detalle || "",
    estado: ESTADO_DE_LA_OBSERVACION[o.estado] || o.estado || "",
    quien: [...(responsables[o.id] || []).map(r => r.nombre), o.observacion?.responsable_externo].filter(Boolean).join(", "),
    limite: fechaCorta(o.observacion?.fecha_limite),
    donde: dondeDice(o, hojas),
    color: colorDeLaMarca({ observacion: { estado: o.estado } }),
  }));
}

/** Los cambios al plano de la lista, como van escritos. Uno incorporado dice en qué versión; uno descartado, por qué. */
export function filasDeCambios(lista, { revisiones = [], hojas = 1 } = {}) {
  return (lista?.cambios || []).map(c => {
    const version = revisiones.find(r => r.id === c.cambio?.incorporado_en);
    const estado = c.estado === "incorporado" && version ? `Incorporado en la rev. ${version.revision}`
      : c.estado === "descartado" && c.cambio?.motivo ? `Descartado: ${c.cambio.motivo}`
      : ESTADOS_DEL_CAMBIO[c.estado]?.label || c.estado || "";
    return {
      numero: etiquetaDeCambio(c.cambio), que: c.cambio?.texto || "-", estado, quien: c.cambio?.responsable_nombre || "",
      pidio: c.cambio?.creado_nombre || "", donde: dondeDice(c, hojas), color: ESTADOS_DEL_CAMBIO[c.estado]?.color || "#666666",
    };
  });
}

/** El nombre del archivo: «RBG-ARQ-101 rev B - observaciones - 2026-12-10.pdf». Sin signos que un teléfono o Windows no acepten. */
export function nombreDelPdf({ codigo, revision, hoy = hoyLocal() } = {}) {
  const limpio = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._ -]+/g, "-").replace(/\s+/g, " ").trim();
  return `${limpio(codigo) || "plano"} rev ${limpio(revision) || "-"} - observaciones - ${hoy}.pdf`;
}

/**
 * La lista en texto, para el mensaje que acompaña al PDF (o para mandarla
 * sola por WhatsApp o por correo). Si es muy larga se corta en un renglón
 * entero y dice que sigue en el PDF: un enlace no aguanta cualquier largo.
 * @param observaciones, cambios  las filas (filasDeObservaciones, filasDeCambios)
 */
export function resumenParaMandar({ proyecto = "", documento = {}, revision = "", ronda = null, soloPendientes = false, observaciones = [], cambios = [], tope = 1400 } = {}) {
  const deLaRevision = [etiquetaDeRonda(ronda), soloPendientes ? "solo lo pendiente" : ""].filter(Boolean).join(" · ");
  const lineas = [
    `Plano ${documento.codigo || ""} · rev. ${revision || "-"}${documento.titulo ? ` — ${documento.titulo}` : ""}`,
    proyecto ? `Proyecto: ${proyecto}` : "",
    deLaRevision,
  ].filter(Boolean);
  if (observaciones.length) {
    lineas.push("", `OBSERVACIONES DE OBRA (${observaciones.length})`);
    for (const o of observaciones) lineas.push(`${o.numero}. ${o.que} — ${o.estado}${o.quien ? ` — ${o.quien}` : ""}${o.donde ? ` — ${o.donde.toLowerCase()}` : ""}`);
  }
  if (cambios.length) {
    lineas.push("", `CAMBIOS AL PLANO (${cambios.length})`);
    for (const c of cambios) lineas.push(`${c.numero}. ${c.que} — ${c.estado}${c.quien ? ` — lo cambia ${c.quien}` : ""}`);
  }
  if (!observaciones.length && !cambios.length) lineas.push("", soloPendientes ? "Nada pendiente." : "Sin observaciones ni cambios.");
  const texto = lineas.join("\n");
  if (texto.length <= tope) return texto;
  return `${texto.slice(0, tope).replace(/\n[^\n]*$/, "")}\n… (sigue en el PDF)`;
}

// ── El dibujo ────────────────────────────────────────────────────────────────

function rectRedondo(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Las marcas de una hoja, sobre su imagen: lo mismo que dibuja la pantalla
 * (CapaDeMarcas y los números del visor), en un lienzo. Se trabaja en las
 * unidades de la capa —1000 de ancho—, estiradas al tamaño del lienzo.
 * @param marcas  las que se ven en esa hoja
 */
export function pintarMarcas(ctx, { marcas = [], ancho, alto, ronda = null, numeros = {} }) {
  const k = ancho / ANCHO_DE_LA_CAPA;
  const altoDeLaHoja = alto / k;
  // Con el tamaño con que se escribe, como en la pantalla: los renglones caen igual en el papel.
  const medir = (t, tamano = LETRA_DEL_CUADRO) => { ctx.font = fuenteDelCuadro(tamano); return ctx.measureText(String(t ?? "")).width; };
  ctx.save();
  ctx.scale(k, k);
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  for (const m of marcas) {
    if (!m || m.tipo === "pin" || esGeneral(m)) continue;
    // Un cambio que ya no está pendiente se ve más claro, como en la pantalla.
    ctx.globalAlpha = esDeCambio(m) && estadoQueSeVe(m, ronda) !== "pendiente" ? 0.4 : 1;
    const color = m.color || "#DC2626";
    if (m.tipo === "texto") {
      const [x, y] = m.trazo?.[0] || [0, 0];
      const letra = letraDe(m);
      ctx.font = `700 ${LETRA * letra}px ${LETRA_DE_LA_APP}`;
      ctx.lineWidth = 4 * letra; ctx.strokeStyle = "#fff"; ctx.strokeText(m.texto || "", x * ANCHO_DE_LA_CAPA, y * altoDeLaHoja);
      ctx.fillStyle = color; ctx.fillText(m.texto || "", x * ANCHO_DE_LA_CAPA, y * altoDeLaHoja);
      continue;
    }
    if (m.tipo === "cuadro") {
      const c = cajaDelCuadro(m, altoDeLaHoja, medir);
      if (!c) continue;
      rectRedondo(ctx, c.izq, c.arr, c.ancho, c.alto, 4);
      ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
      // Con la letra que se le eligió: los renglones ya vienen partidos para ese tamaño.
      ctx.font = fuenteDelCuadro(LETRA_DEL_CUADRO * c.letra); ctx.fillStyle = color;
      c.renglones.forEach((renglon, i) => ctx.fillText(renglon, c.izq + MARGEN_DEL_CUADRO * c.letra, c.arr + (MARGEN_DEL_CUADRO + LETRA_DEL_CUADRO * 0.9 + i * RENGLON_DEL_CUADRO) * c.letra));
      continue;
    }
    const d = caminoDe(m, altoDeLaHoja);
    if (!d) continue;
    ctx.lineWidth = 2.4; ctx.strokeStyle = color;
    ctx.stroke(new Path2D(d));
  }
  ctx.globalAlpha = 1;
  // Los números: redondo el de una observación, en su pin; cuadrado el de un cambio (M1, M2…), en su primer dibujo.
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const i of insigniasDe(marcas)) {
    if (i.x == null || i.y == null) continue;
    const cx = i.x * ANCHO_DE_LA_CAPA, cy = i.y * altoDeLaHoja;
    const deCambio = i.cambio_id != null;
    const dice = deCambio ? etiquetaDeCambio(i.marca.cambio) : String(numeros[i.observacion_id] ?? "");
    ctx.font = `700 11px ${LETRA_DE_LA_APP}`;
    ctx.fillStyle = colorDeLaMarca(i.marca, ronda); ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.8;
    if (deCambio) {
      const w = Math.max(24, ctx.measureText(dice).width + 10), h = 20;
      const x = cx - 0.7 * w, y = cy - 0.7 * h;
      rectRedondo(ctx, x, y, w, h, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.fillText(dice, x + w / 2, y + h / 2 + 0.5);
    } else {
      ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.fillText(dice, cx, cy + 0.5);
    }
  }
  ctx.restore();
}

export const cargarImagen = src => new Promise((listo, fallo) => {
  const im = new Image();
  // Un plano que es una imagen viene de otro sitio (el depósito de archivos): se pide con permiso, o el lienzo no deja sacar el PDF.
  if (!/^data:/i.test(String(src))) im.crossOrigin = "anonymous";
  im.onload = () => listo(im);
  im.onerror = () => fallo(new Error("No se pudo dibujar una hoja."));
  im.src = src;
});

/** Una hoja con sus marcas, como imagen: { datos (JPEG), ancho, alto }. La usa también el PDF de la lista de entrega (entrega/pdfDeEntrega.js). */
export async function hojaConMarcas(dibujo, opciones) {
  const imagen = await cargarImagen(dibujo.src);
  const ancho = Math.min(ANCHO_EN_EL_PDF, imagen.naturalWidth || dibujo.ancho || ANCHO_EN_EL_PDF);
  const alto = Math.round(ancho * ((imagen.naturalHeight || dibujo.alto || 1) / (imagen.naturalWidth || dibujo.ancho || 1)));
  const lienzo = document.createElement("canvas");
  lienzo.width = ancho; lienzo.height = alto;
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  pintarMarcas(ctx, { ...opciones, ancho, alto });
  const datos = lienzo.toDataURL("image/jpeg", 0.82);
  lienzo.width = 0; lienzo.height = 0;
  return { datos, ancho, alto };
}

export const rgb = hex => [1, 3, 5].map(i => parseInt(String(hex || "#666666").slice(i, i + 2), 16) || 0);

/**
 * Arma el PDF.
 * @param plano         lo que da abrirPlano: { hojas, hoja(n) → { src, ancho, alto } }
 * @param marcas        las que se ven en esa revisión, de todas las hojas (marcasQueSeVen, con o sin «Pendientes»)
 * @param lista         listaDeLaRevision de lo mismo
 * @param responsables  { [observacion_id]: [{ nombre }] }
 * @param alAvanzar     (texto) lo que se está haciendo, para mostrarlo
 * @returns { doc, archivo: File, nombre, paginas, titulo, resumen }
 */
export async function armarPdfDelPlano({ plano, proyecto = "", documento, revision, ronda = null, soloPendientes = false, marcas = [], lista, numeros = {},
  responsables = {}, revisiones = [], quien = null, hoy = hoyLocal(), alAvanzar = null }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const hojas = plano?.hojas || 1;
  const cuales = hojasParaExportar(marcas, hojas);
  const observaciones = filasDeObservaciones(lista, { responsables, hojas });
  const cambios = filasDeCambios(lista, { revisiones, hojas });
  const delPlano = papel(`${documento.codigo} · rev. ${revision?.revision || "-"}${documento.titulo ? ` - ${documento.titulo}` : ""}`);
  const deLaRevision = papel([etiquetaDeRonda(ronda), ronda?.cerrada_at ? "cerrada" : "", soloPendientes ? "solo lo pendiente" : ""].filter(Boolean).join(" · "));
  const margen = 8;

  // ── Las hojas, con sus marcas ──
  let doc = null;
  for (let i = 0; i < cuales.length; i += 1) {
    const n = cuales[i];
    alAvanzar?.(cuales.length > 1 ? `Dibujando la hoja ${i + 1} de ${cuales.length}…` : "Dibujando el plano…");
    const dibujo = await plano.hoja(n);
    const deLaHoja = marcas.filter(m => m && !esGeneral(m) && (Number(m.hoja) || 1) === n);
    const h = await hojaConMarcas(dibujo, { marcas: deLaHoja, ronda, numeros });
    const orientacion = h.ancho >= h.alto ? "landscape" : "portrait";
    if (!doc) doc = new jsPDF({ unit: "mm", format: "a4", orientation: orientacion });
    else doc.addPage("a4", orientacion);
    const anchoHoja = doc.internal.pageSize.getWidth(), altoHoja = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...VERDE);
    doc.text(doc.splitTextToSize(delPlano, anchoHoja - margen * 2 - 70)[0] || "", margen, margen + 3);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(90, 90, 90);
    doc.text(papel([hojas > 1 ? `Hoja ${n} de ${hojas}` : "", deLaRevision].filter(Boolean).join(" · ")), anchoHoja - margen, margen + 3, { align: "right" });
    const arriba = margen + 6, lugarAncho = anchoHoja - margen * 2, lugarAlto = altoHoja - arriba - margen - 4;
    const escala = Math.min(lugarAncho / h.ancho, lugarAlto / h.alto);
    const w = h.ancho * escala, alt = h.alto * escala;
    doc.addImage(h.datos, "JPEG", margen + (lugarAncho - w) / 2, arriba, w, alt, undefined, "FAST");
    doc.setDrawColor(200, 200, 200); doc.setLineWidth(0.1); doc.rect(margen + (lugarAncho - w) / 2, arriba, w, alt);
  }

  // ── La lista ──
  alAvanzar?.("Escribiendo la lista…");
  doc.addPage("a4", "portrait");
  const m = 14;
  let y = 18;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...VERDE);
  doc.text("FOREMAN · OBSERVACIONES", m, y);
  y += 8;
  doc.setFontSize(15); doc.setTextColor(20, 20, 20);
  doc.text("Observaciones y cambios al plano", m, y);
  y += 3;
  autoTable(doc, {
    startY: y, margin: { left: m, right: m }, theme: "plain",
    styles: { fontSize: 10, cellPadding: { top: 1.1, bottom: 1.1, left: 0, right: 2 }, textColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 26, fontStyle: "bold", textColor: [110, 110, 110] } },
    body: [
      proyecto ? ["Proyecto", papel(proyecto)] : null,
      ["Plano", delPlano],
      deLaRevision ? ["Revisión", deLaRevision] : null,
      ["Exportado", papel(`${fechaCorta(hoy)}${quien?.name ? `, por ${quien.name}` : ""}`)],
    ].filter(Boolean),
  });
  y = doc.lastAutoTable.finalY + 7;
  const estilos = { fontSize: 9, cellPadding: 2, textColor: [30, 30, 30], lineColor: [225, 225, 222], lineWidth: 0.1, overflow: "linebreak" };
  const cabeza = { fillColor: VERDE, textColor: 255, fontStyle: "bold" };
  // El número va con el color de su estado, como en el plano.
  const pintarNumero = filas => datos => {
    if (datos.section !== "body" || datos.column.index !== 0) return;
    datos.cell.styles.fillColor = rgb(filas[datos.row.index]?.color);
    datos.cell.styles.textColor = 255; datos.cell.styles.fontStyle = "bold"; datos.cell.styles.halign = "center";
  };
  const titulo = (texto, cuantos) => {
    if (y > 262) { doc.addPage("a4", "portrait"); y = 18; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(60, 60, 60);
    doc.text(`${texto} · ${cuantos}`, m, y);
    y += 2.5;
  };
  const nada = texto => { doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(120, 120, 120); doc.text(texto, m, y + 4); y += 11; };

  titulo("OBSERVACIONES DE OBRA", observaciones.length);
  if (!observaciones.length) nada(soloPendientes ? "Nada pendiente." : "Ninguna en esta revisión.");
  else {
    autoTable(doc, {
      startY: y, margin: { left: m, right: m }, styles: estilos, headStyles: cabeza, rowPageBreak: "avoid",
      head: [["N°", "Observación", "Estado", "Quién la arregla", "Para cuándo", "Dónde"]],
      body: observaciones.map(o => [o.numero, papel(o.detalle ? `${o.que}\n${o.detalle}` : o.que), papel(o.estado), papel(o.quien), o.limite, o.donde]),
      columnStyles: { 0: { cellWidth: 11 }, 2: { cellWidth: 23 }, 3: { cellWidth: 36 }, 4: { cellWidth: 22 }, 5: { cellWidth: 21 } },
      didParseCell: pintarNumero(observaciones),
    });
    y = doc.lastAutoTable.finalY + 9;
  }
  titulo("MARK-UP · CAMBIOS AL PLANO", cambios.length);
  if (!cambios.length) nada(soloPendientes ? "Nada pendiente." : "Ningún cambio pedido en esta revisión.");
  else {
    autoTable(doc, {
      startY: y, margin: { left: m, right: m }, styles: estilos, headStyles: cabeza, rowPageBreak: "avoid",
      head: [["N°", "Qué hay que cambiar", "Estado", "Quién lo cambia", "Lo pidió", "Dónde"]],
      body: cambios.map(c => [c.numero, papel(c.que), papel(c.estado), papel(c.quien), papel(c.pidio), c.donde]),
      columnStyles: { 0: { cellWidth: 13 }, 2: { cellWidth: 34 }, 3: { cellWidth: 30 }, 4: { cellWidth: 26 }, 5: { cellWidth: 21 } },
      didParseCell: pintarNumero(cambios),
    });
    y = doc.lastAutoTable.finalY + 9;
  }

  // ── El pie de cada hoja ──
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p += 1) {
    doc.setPage(p);
    const anchoHoja = doc.internal.pageSize.getWidth(), altoHoja = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(140, 140, 140);
    doc.text(papel(`FOREMAN · ${delPlano} · exportado el ${fechaCorta(hoy)}`), margen, altoHoja - 4);
    doc.text(`Página ${p} de ${paginas}`, anchoHoja - margen, altoHoja - 4, { align: "right" });
  }

  const nombre = nombreDelPdf({ codigo: documento.codigo, revision: revision?.revision, hoy });
  const resumen = resumenParaMandar({ proyecto, documento, revision: revision?.revision, ronda, soloPendientes, observaciones, cambios });
  const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
  return { doc, archivo, nombre, paginas, titulo: `Plano ${documento.codigo} rev. ${revision?.revision || "-"}: observaciones`, resumen };
}
