// EL PDF DE LA LISTA DE ENTREGA (el punch list), para mandar o imprimir.
//
// ES UNA MATRIZ, NO UN LISTADO (Hernán, 22/12/2026: «El formato pdf de salida,
// hazlo tipo matriz.. no listado»; 23/12/2026: «Que el PDF resultante sea una
// matriz»): la hoja va acostada, con una fila por punto y una columna por cada
// dato, las mismas de la ficha y de la matriz de la pantalla —lo solicitado,
// ingreso, terminación, asignación, comentarios y estado—, y al final la foto
// de cómo estaba al lado de la de cómo quedó.
//
// Primero, de qué proyecto es y cuánto falta —también por responsable—; después
// la matriz; y al final cada hoja de plano que tiene pines de la lista, con su
// número: el mismo de la matriz. El número y el pin llevan el color del estado
// del punto, uno de los cinco (estadosDelPunto.js).
//
// TAMBIÉN SALE EL DE UN SOLO RESPONSABLE (Hernán, 23/12/2026: «la lista por
// responsables para poder enviar solo a cada quien sus responsabilidades»): con
// su nombre en el título, solo sus puntos —con los números de la lista entera,
// que son los que ve todo el mundo—, su avance y las hojas de plano donde están
// sus pines. De los demás no trae nada.
//
// jsPDF y su tabla se cargan recién acá, como en el PDF del plano. Qué va
// escrito se arma sin pantalla (listaDeEntrega.js, filasDeEntrega.js) y se prueba; el dibujo
// necesita un lienzo. Lo escrito de cada renglón está en filasDeEntrega.js.
import { fechaCorta, hoyLocal } from "../planos/marcas.js";
import { hojaConMarcas, cargarImagen, papel, rgb } from "../planos/exportarPlano.js";
import { avanceDe, fraseDelAvance, detalleDelAvance, loQueDijoElClienteDeLaLista, avancePorResponsable, estaCerrada, SIN_RESPONSABLE } from "./listaDeEntrega.js";
import { nombreDelPdfDeLaLista, resumenDeLaLista, celdasDeLaFila, loSupuestoDice, losColoresDicen, COLUMNAS_DE_LA_MATRIZ, COLUMNA } from "./filasDeEntrega.js";
import { ESTADOS_DEL_PUNTO, estadoDelPunto } from "./estadosDelPunto.js";
import { nombreDeLaLista } from "./nombreDeLaLista.js";

const VERDE = [15, 61, 62];
/** El lado más largo de una foto en el PDF, en píxeles: se ve bien impresa en su casillero y el archivo no pesa de más. */
const LADO_DE_LA_FOTO = 640;
/** El casillero de cada foto en la matriz, en milímetros: chico, para que la fila no crezca; la foto grande está en FOREMAN. */
const ANCHO_DE_LA_FOTO = 18;
const ALTO_DE_LA_FOTO = 13.5;
/** La hoja de la matriz: acostada, para que entren todas las columnas. */
const HOJA_DE_LA_MATRIZ = "landscape";
/**
 * El ancho de cada columna de la matriz, en milímetros, en el orden de COLUMNAS_DE_LA_MATRIZ. «Lo solicitado» (la 1) se
 * queda con lo que sobra: en una A4 acostada, 80 mm.
 */
const ANCHOS = { 0: 9, 2: 21, 3: 21, 4: 28, 5: 48, 6: 28, 7: ANCHO_DE_LA_FOTO + 3, 8: ANCHO_DE_LA_FOTO + 3 };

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
 * @param puntos         { [observacion_id]: lo del punto }: su hora de ingreso, para saber en qué estado está
 * @param filas          las que van escritas (filasDeEntrega.js → filasDeLaLista)
 * @param numeros        el número de cada observación en la lista (numerosDeLaLista)
 * @param enlaces        { [foto_id]: url } y `hojas`, las de plano con sus pines (datosDeEntrega.js → loQueLlevaElPdf)
 * @param abrir          (revision) → el plano abierto (dibujoDePlano.js → abrirPlano)
 * @param alAvanzar      (texto) lo que se está haciendo, para mostrarlo
 * @param deQuien        el PDF DE UN SOLO RESPONSABLE (Hernán, 23/12/2026: «enviar solo a cada quien sus
 *                       responsabilidades»): su nombre, como está en «Por responsable». Entonces `observaciones` y
 *                       `filas` son solo las suyas: el avance que se escribe es el suyo, y no va la tabla de los demás
 *                       ni lo que contestó el cliente de la lista entera. Los números siguen siendo los de la lista.
 * @returns { doc, archivo: File, nombre, paginas, titulo, resumen }
 */
export async function armarPdfDeLaEntrega({ proyecto = "", recorrido = null, observaciones = [], puntos = {}, filas = [], numeros = {}, responsables = {}, enlaces = {}, hojas = [],
  abrir, soloLoQueFalta = false, deQuien = "", quien = null, hoy = hoyLocal(), alAvanzar = null }) {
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
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: HOJA_DE_LA_MATRIZ });
  const m = 10;
  const altoDeLaHoja = doc.internal.pageSize.getHeight();
  let y = 15;
  const avance = avanceDe(observaciones, puntos);
  const cerrada = estaCerrada(recorrido);
  // Cómo se llama la lista («Opción A»), si tiene nombre: con una lista y su copia, el PDF dice de cuál es.
  const comoSeLlama = nombreDeLaLista(recorrido);
  const delCliente = deQuien ? "" : loQueDijoElClienteDeLaLista(avance, { corto: true });
  const sinNadie = deQuien === SIN_RESPONSABLE;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...VERDE);
  // De dónde sale: de «Punch list», su entrada del menú (16/12/2026). Antes decía «OBSERVACIONES».
  doc.text("FOREMAN · PUNCH LIST", m, y);
  y += 8;
  doc.setFontSize(15); doc.setTextColor(20, 20, 20);
  const anchoDeLaHoja = doc.internal.pageSize.getWidth();
  // La de un solo responsable lleva su nombre en el título: es lo primero que lee quien la recibe.
  const elTitulo = `${soloLoQueFalta ? "Lista de entrega: sin cerrar" : "Lista de entrega"}${deQuien ? ` · ${sinNadie ? "sin responsable" : papel(deQuien)}` : ""}`;
  doc.text(doc.splitTextToSize(elTitulo, anchoDeLaHoja - m * 2)[0] || "", m, y);
  y += 3;
  // De qué lista es, a la izquierda; y a su derecha, si entra, cuánto le falta a cada responsable: así la matriz empieza más arriba.
  const arribaDeLosDatos = y;
  // En la de un solo responsable no va la tabla de los demás.
  const porQuien = deQuien ? [] : avancePorResponsable(observaciones, responsables);
  const alCostado = porQuien.length > 0 && porQuien.length <= 14;
  const ANCHO_POR_RESPONSABLE = 100;
  autoTable(doc, {
    startY: y, margin: { left: m, right: alCostado ? m + ANCHO_POR_RESPONSABLE + 8 : m }, theme: "plain",
    styles: { fontSize: 10, cellPadding: { top: 1.1, bottom: 1.1, left: 0, right: 2 }, textColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 26, fontStyle: "bold", textColor: [110, 110, 110] } },
    body: [
      proyecto ? ["Proyecto", papel(proyecto)] : null,
      comoSeLlama ? ["Nombre", papel(comoSeLlama)] : null,
      ["Recorrido", papel([fechaCorta(recorrido?.fecha), recorrido?.participantes].filter(Boolean).join(" · ")) || "-"],
      ["La lista", cerrada ? `Cerrada el ${fechaCorta(hoyLocal(new Date(recorrido.cerrada_at)))}: ya no recibe observaciones` : "Abierta: todavía recibe observaciones"],
      deQuien && !sinNadie ? ["A cargo de", papel(deQuien)] : null,
      [deQuien ? (sinNadie ? "Sin responsable" : "Lo suyo") : "Avance", papel([fraseDelAvance(avance), detalleDelAvance(avance)].filter(Boolean).join(" · "))],
      delCliente ? ["Cliente", papel(delCliente)] : null,
      ["Exportado", papel(`${fechaCorta(hoy)}${quien?.name ? `, por ${quien.name}` : ""}`)],
    ].filter(Boolean),
  });
  y = doc.lastAutoTable.finalY + 7;

  const estilos = { fontSize: 8, cellPadding: 1.5, textColor: [30, 30, 30], lineColor: [205, 205, 200], lineWidth: 0.1, overflow: "linebreak", valign: "top" };
  const cabeza = { fillColor: VERDE, textColor: 255, fontStyle: "bold", fontSize: 7.5, valign: "middle" };
  const titulo = texto => {
    if (y > altoDeLaHoja - 35) { doc.addPage("a4", HOJA_DE_LA_MATRIZ); y = 15; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(60, 60, 60);
    doc.text(texto, m, y);
    y += 2.5;
  };

  if (porQuien.length) {
    const izquierda = alCostado ? anchoDeLaHoja - m - ANCHO_POR_RESPONSABLE : m;
    if (alCostado) {
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(60, 60, 60);
      doc.text("POR RESPONSABLE", izquierda, arribaDeLosDatos + 3.5);
    } else {
      titulo("POR RESPONSABLE");
    }
    autoTable(doc, {
      startY: alCostado ? arribaDeLosDatos + 5.5 : y, margin: { left: izquierda, right: m }, tableWidth: ANCHO_POR_RESPONSABLE, styles: estilos, headStyles: cabeza, rowPageBreak: "avoid",
      // «Le faltan»: lo que nadie marcó terminado. Lo terminado que no está cerrado va aparte: espera el visto bueno (25/12/2026).
      head: [["Quién la arregla", "Tiene", "Le faltan", "Esperan visto bueno"]],
      body: porQuien.map(g => [papel(g.nombre), String(g.total), String(g.faltan), String(g.esperan)]),
      columnStyles: { 1: { cellWidth: 13, halign: "center" }, 2: { cellWidth: 17, halign: "center" }, 3: { cellWidth: 24, halign: "center" } },
    });
    y = Math.max(y, doc.lastAutoTable.finalY + 8);
  }

  titulo(`${deQuien && !sinNadie ? (soloLoQueFalta ? "SUS PUNTOS SIN CERRAR" : "SUS PUNTOS") : soloLoQueFalta ? "SIN CERRAR" : "LOS PUNTOS"} · ${filas.length}`);
  if (!filas.length) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(120, 120, 120);
    doc.text(soloLoQueFalta && avance.total ? "Está todo cerrado." : "Todavía no hay nada anotado.", m, y + 4);
    y += 11;
  } else {
    // LA MATRIZ. La foto de una columna: la de cómo estaba o la de cómo quedó.
    const laDe = (f, columna) => (columna === COLUMNA.antes ? f?.antes : columna === COLUMNA.despues ? f?.despues : null) || null;
    const esDeFoto = columna => columna === COLUMNA.antes || columna === COLUMNA.despues;
    autoTable(doc, {
      startY: y, margin: { left: m, right: m, top: 12, bottom: 12 }, styles: estilos, headStyles: cabeza, rowPageBreak: "avoid", theme: "grid",
      head: [COLUMNAS_DE_LA_MATRIZ],
      body: filas.map(f => celdasDeLaFila(f).map(papel)),
      columnStyles: Object.fromEntries(Object.entries(ANCHOS).map(([columna, ancho]) => [columna, { cellWidth: ancho }])),
      didParseCell: datos => {
        if (datos.section !== "body") return;
        const f = filas[datos.row.index];
        const columna = datos.column.index;
        // Lo cancelado va apagado: no se hace.
        if (f?.cancelada) datos.cell.styles.textColor = [140, 140, 140];
        if (columna === COLUMNA.numero) {
          // El número va con el color de su estado, como el pin en el plano.
          datos.cell.styles.fillColor = rgb(f?.color); datos.cell.styles.textColor = 255; datos.cell.styles.fontStyle = "bold"; datos.cell.styles.halign = "center";
        }
        if (!esDeFoto(columna)) return;
        const foto = laDe(f, columna);
        if (foto && fotos[foto.id]) { datos.cell.styles.minCellHeight = ALTO_DE_LA_FOTO + 3; return; }
        datos.cell.text = [foto ? "No se pudo dibujar" : "Sin foto"];
        datos.cell.styles.textColor = [165, 165, 165]; datos.cell.styles.fontSize = 6.5;
      },
      // El estado se escribe a mano: su nombre con su color, y debajo, más chico, lo que le falta.
      willDrawCell: datos => {
        if (datos.section === "body" && datos.column.index === COLUMNA.estado) datos.cell.text = [];
      },
      didDrawCell: datos => {
        if (datos.section !== "body") return;
        const f = filas[datos.row.index];
        const columna = datos.column.index, celda = datos.cell;
        if (columna === COLUMNA.estado && f) {
          const x = celda.x + 1.5, ancho = celda.width - 3;
          let renglon = celda.y + 1.5 + 2.4;
          doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...rgb(f.color));
          for (const linea of doc.splitTextToSize(papel(f.estado), ancho)) { doc.text(linea, x, renglon); renglon += 3.3; }
          const resto = celdasDeLaFila(f)[COLUMNA.estado].split("\n").slice(1).join("\n");
          if (resto) {
            doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(95, 95, 95);
            for (const linea of doc.splitTextToSize(papel(resto), ancho)) { doc.text(linea, x, renglon); renglon += 2.9; }
          }
          return;
        }
        if (!esDeFoto(columna)) return;
        const foto = fotos[laDe(f, columna)?.id];
        if (!foto) return;
        const k = Math.min((celda.width - 3) / foto.ancho, (celda.height - 3) / foto.alto);
        const w = foto.ancho * k, h = foto.alto * k;
        doc.addImage(foto.datos, "JPEG", celda.x + (celda.width - w) / 2, celda.y + (celda.height - h) / 2, w, h, undefined, "FAST");
      },
    });
    y = doc.lastAutoTable.finalY + 5;
    // Al pie de la matriz: qué color es cada estado y qué quiere decir la marca de la terminación.
    const alPieDeLaMatriz = [losColoresDicen(filas), loSupuestoDice(filas)].filter(Boolean);
    if (alPieDeLaMatriz.length && y > altoDeLaHoja - 12 - alPieDeLaMatriz.length * 3.6) { doc.addPage("a4", HOJA_DE_LA_MATRIZ); y = 15; }
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(120, 120, 120);
    for (const linea of alPieDeLaMatriz) { doc.text(papel(linea), m, y); y += 3.6; }
  }

  // ── Las hojas de plano, con los pines de la lista ──
  // El pin se pinta con el color del estado del punto: el mismo de su número en la matriz.
  const estadoDe = Object.fromEntries(observaciones.filter(Boolean).map(o => [o.id, ESTADOS_DEL_PUNTO[estadoDelPunto(o, (puntos || {})[o.id] || {})].como]));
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

  const nombre = nombreDelPdfDeLaLista({ proyecto, hoy, deQuien, nombre: comoSeLlama });
  const resumen = resumenDeLaLista({ proyecto, fecha: recorrido?.fecha, cerrada, avance, filas, soloLoQueFalta, deQuien, nombre: comoSeLlama });
  const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
  return { doc, archivo, nombre, paginas, titulo: `Lista de entrega${proyecto ? ` · ${proyecto}` : ""}${comoSeLlama ? ` · ${comoSeLlama}` : ""}${deQuien ? ` · ${sinNadie ? "sin responsable" : deQuien}` : ""}`, resumen };
}
