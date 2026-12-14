import { cargarPDF, pegarSustentos, cerrarConSustentos } from "../../lib/exportar";
import { pieDePdf } from "../../lib/piePdf";
import { mostrarPdf } from "../../lib/abrirPdf";
import { logoParaPDF } from "../../lib/logos";
import { logoEmpresa } from "../../lib/marca";
import { medible, partirTexto, tandasDeRenglones } from "../../lib/textoDelPdf.js";
import { montoDelVisto } from "./montoDelVisto.js";
import { anticipoDe, anticipoEnPalabras } from "./anticipo.js";
import { compraDeLaOrden, dichoDeLoQueSeCompra, dichoDeLoQueNoSeCompra } from "./porRenglones.js";

// La solicitud de compra en una hoja: lo que se lee para decidir.
//
// Nace para el correo. El que aprueba está en una obra con el teléfono, y lo
// que abre es el adjunto: tiene que poder leer de un vistazo qué se pide, para
// qué, cuánto, contra qué parte del presupuesto y quién lo pidió. Si para eso
// hay que entrar a una aplicación, la compra espera dos días.
//
// Y DESPUÉS SIRVE PARA LO OTRO. Una compra aprobada por correo necesita un
// papel que diga qué se aprobó: con el monto, la fecha y el nombre de quien dio
// el visto. Es lo que se adjunta a la factura cuando alguien pregunta, meses
// más tarde, por qué se compró eso.
//
// Una hoja, salvo por la lista de lo que se compra (Hernán, 14/12/2026: «la
// ODC debe especificar qué ítems comprar y enseñar las cantidades»). Antes el
// papel decía «… y 7 cosas más» y mandaba a leer la cotización adjunta, que
// trae todo lo que el proveedor ofreció y con las cantidades de él. La lista
// va entera aunque pase de hoja: es lo que se aprueba y lo que se compra.
//
// Y DETRÁS, LA COTIZACIÓN ORIGINAL (Hernán, 14/12/2026: «el PDF que genera la
// ODC debe tener itemizado lo que se va a comprar más la proforma original»).
// Abierto desde la orden es un solo documento: adelante qué se compra y por
// cuánto, y detrás el papel del proveedor tal como llegó. En el correo del
// visto la cotización ya viaja como adjunto aparte, y no se repite.

const TINTA = [15, 61, 62];
const NEGRO = [17, 24, 39];
const GRIS = [107, 114, 128];
const AMBAR = [146, 64, 14];

const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`)
  .toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" }) : "");
const plata = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const cant = v => Number(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });

/**
 * @param items   los renglones de sus cotizaciones (compras_items), si se leyeron
 * @param detras  [{ titulo, url }] los papeles que van detrás, en el mismo documento
 * @param modo    "base64" para adjuntarlo al correo, "abrir" para mirarlo,
 *   "bajar" para guardarlo.
 */
export async function pdfSolicitud({ solicitud, obra, pidio, historial = [], adjuntos = [], items = [], detras = [] }, modo = "base64") {
  const { jsPDF } = await cargarPDF();
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const ANCHO = doc.internal.pageSize.getWidth();
  const ALTO = doc.internal.pageSize.getHeight();
  const M = 16;
  let y = 14;
  // Con el visto dado ya no es una solicitud: es la orden de compra.
  const autorizada = !["anulada", "rechazada"].includes(solicitud.estado)
    && (!!solicitud.aprobado_at || ["aprobada", "comprada", "recibida"].includes(solicitud.estado));

  try {
    const url = logoEmpresa();
    if (url) {
      const logo = await logoParaPDF(url);
      if (logo) doc.addImage(logo.dataUrl, "PNG", M, y, 26, (26 * logo.height) / logo.width);
    }
  } catch { /* sin logo se sigue: lo que importa es el pedido */ }

  doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...TINTA);
  doc.text(autorizada ? "ORDEN DE COMPRA" : "SOLICITUD DE COMPRA", ANCHO - M, y + 6, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...NEGRO);
  doc.text(obra || "Gasto de oficina", ANCHO - M, y + 12, { align: "right" });
  doc.setFontSize(8.5); doc.setTextColor(...GRIS);
  doc.text(`N° ${solicitud.id}  ·  pedida el ${dia(solicitud.created_at)}`, ANCHO - M, y + 17, { align: "right" });
  y += 24;
  doc.setDrawColor(...TINTA); doc.setLineWidth(0.5);
  doc.line(M, y, ANCHO - M, y);
  y += 8;

  // LO QUE SE PIDE, GRANDE. Es lo único que se lee en la vista previa del
  // adjunto en un teléfono.
  // `partirTexto` pone la letra y parte con ella, y antes saca los tabuladores
  // de lo que se pegó desde Word o Excel (lib/textoDelPdf.js cuenta por qué).
  const pedido = partirTexto(doc, solicitud.descripcion, ANCHO - M * 2, "bold", 13, medible);
  doc.setTextColor(...NEGRO);
  pedido.forEach(l => { doc.text(l, M, y); y += 6; });
  y += 1;

  if (solicitud.urgente) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...AMBAR);
    doc.text(`URGENTE${solicitud.necesita_para ? ` — se necesita para el ${dia(solicitud.necesita_para)}` : ""}`, M, y);
    y += 6;
  }

  const dato = (k, v) => {
    if (!v) return;
    if (y > ALTO - 30) { doc.addPage(); y = 18; }
    const lineas = partirTexto(doc, v, ANCHO - M * 2 - 42, "normal", 10, medible);
    // A LO ALTO TAMBIÉN. Un "para qué" largo se escribía renglón tras renglón
    // sin mirar dónde terminaba la hoja: entero acá o en la siguiente, y si no
    // entra ni en una hoja vacía, sigue en la otra.
    tandasDeRenglones({ cuantos: lineas.length, y, paso: 5, techo: 18, piso: ALTO - 15 }).forEach((t, n) => {
      if (t.hojaNueva) { doc.addPage(); y = 18; }
      if (n === 0) {
        doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
        doc.text(k, M, y);
      }
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...NEGRO);
      lineas.slice(t.desde, t.hasta).forEach(l => { doc.text(l, M + 42, y); y += 5; });
    });
    y += 1.5;
  };

  // Autorizada, el número es uno solo y va en su recuadro.
  if (!autorizada) dato("Monto estimado", solicitud.monto_estimado ? plata(solicitud.monto_estimado) : "sin estimar");
  dato("Para qué", solicitud.justificacion);
  dato("Dónde va", [solicitud.destino, solicitud.capitulo].filter(Boolean).join("  ·  "));
  dato("Clase", solicitud.clase);
  dato("Se necesita para", solicitud.necesita_para ? dia(solicitud.necesita_para) : "sin fecha");
  dato("La pidió", pidio || solicitud.solicitante_nombre);

  // EL MONTO, OTRA VEZ Y APARTE. Es el número sobre el que se decide, y en una
  // lista de datos se pierde entre los otros seis.
  const seAprueba = montoDelVisto(solicitud, adjuntos);
  if (seAprueba) {
    y += 2;
    doc.setFillColor(244, 247, 246); doc.setDrawColor(207, 224, 220);
    doc.roundedRect(M, y, ANCHO - M * 2, 14, 2, 2, "FD");
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRIS);
    // YA APROBADA, ES EL VALOR AUTORIZADO (Hernán, 14/12/2026), con quién lo
    // autorizó y cuándo. Antes de eso es lo que se pide aprobar.
    doc.text(seAprueba.de === "estimado" ? "ESTIMADO DE QUIEN PIDE" : autorizada ? "VALOR AUTORIZADO" : "LO QUE SE APRUEBA", M + 5, y + 6);
    if (autorizada && seAprueba.de !== "estimado" && solicitud.aprobador_nombre) {
      doc.setFontSize(8);
      doc.text(`por ${solicitud.aprobador_nombre}${solicitud.aprobado_at ? `  ·  ${dia(solicitud.aprobado_at)}` : ""}`, M + 5, y + 10.5);
    }
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...TINTA);
    doc.text(plata(seAprueba.monto), ANCHO - M - 5, y + 9.5, { align: "right" });
    y += 20;
  }
  // Y CUÁNTO DE ESO SE PAGA AL COMPRAR, si es un anticipo (migración 209).
  const anticipo = anticipoDe(solicitud, seAprueba?.monto ?? null);
  if (anticipo) {
    // Sin el recuadro de arriba —no hay un monto cierto— la línea necesita su lugar.
    if (!seAprueba) y += 5;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...TINTA);
    doc.text(`Al comprar se paga un anticipo: ${anticipoEnPalabras(anticipo)}. El saldo se paga después.`, M, y - 3);
    y += 4;
  }

  // QUÉ SE COMPRA, RENGLÓN POR RENGLÓN: solo lo que entra, con la cantidad que
  // se pide. Es la misma lista y la misma cuenta que muestra la orden en la
  // pantalla (porRenglones.loQueSeCompra).
  const compra = compraDeLaOrden(solicitud, adjuntos, items);
  if (compra?.renglones.length) {
    const DER = ANCHO - M;                       // donde termina el total
    const X_UNIT = DER - 26, X_CANT = DER - 52;  // donde terminan el unitario y la cantidad
    const X_QUE = M + 8, ANCHO_QUE = X_CANT - 30 - X_QUE;
    const cabecera = () => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(...GRIS);
      doc.text("N°", M, y); doc.text("QUÉ", X_QUE, y);
      doc.text("CANTIDAD", X_CANT, y, { align: "right" });
      doc.text("P. UNITARIO", X_UNIT, y, { align: "right" });
      doc.text("TOTAL", DER, y, { align: "right" });
      y += 2; doc.setDrawColor(...GRIS); doc.setLineWidth(0.2); doc.line(M, y, DER, y); y += 4.5;
    };
    if (y > ALTO - 50) { doc.addPage(); y = 18; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text(solicitud.estado === "pendiente_aprobacion" || solicitud.estado === "borrador" || solicitud.estado === "requiere_info"
      ? "QUÉ SE PIDE COMPRAR" : "QUÉ SE COMPRA", M, y);
    y += 5;
    const aQuien = `${compra.proveedor ? `A ${compra.proveedor}. ` : ""}${dichoDeLoQueSeCompra(compra)} Sin IVA en cada renglón.`;
    const dichas = partirTexto(doc, aQuien, ANCHO - M * 2, "normal", 9, medible);
    doc.setTextColor(...NEGRO);
    dichas.forEach(l => { doc.text(l, M, y); y += 4.4; });
    y += 2.5;
    cabecera();

    compra.renglones.forEach((r, k) => {
      const lineas = partirTexto(doc, r.descripcion, ANCHO_QUE, "normal", 9, medible);
      const corregida = r.delPapel
        ? `Cantidad corregida: su cotización dice ${cant(r.delPapel.cantidad)}${r.unidad ? ` ${r.unidad}` : ""}, ${plata(r.delPapel.monto)}` : "";
      const alto = lineas.length * 4.2 + (corregida ? 3.8 : 0) + 2.2;
      // El renglón entero en una hoja: partido, la cantidad queda lejos de su texto.
      if (y + alto > ALTO - 16) { doc.addPage(); y = 18; cabecera(); }
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRIS);
      doc.text(String(k + 1), M, y);
      doc.setTextColor(...NEGRO);
      doc.text(r.unitario ? plata(r.unitario) : "—", X_UNIT, y, { align: "right" });
      doc.setFont("helvetica", "bold");
      doc.text(r.cantidad ? `${cant(r.cantidad)}${r.unidad ? ` ${medible(r.unidad)}` : ""}` : "—", X_CANT, y, { align: "right" });
      doc.text(plata(r.monto), DER, y, { align: "right" });
      doc.setFont("helvetica", "normal");
      lineas.forEach(l => { doc.text(l, X_QUE, y); y += 4.2; });
      if (corregida) {
        doc.setFontSize(7.5); doc.setTextColor(...AMBAR);
        doc.text(corregida, X_QUE, y - 0.4); y += 3.8;
      }
      y += 2.2;
    });

    if (y + compra.totales.length * 5 + 4 > ALTO - 16) { doc.addPage(); y = 18; }
    doc.setDrawColor(...NEGRO); doc.setLineWidth(0.3); doc.line(M, y - 2, DER, y - 2); y += 2.5;
    compra.totales.forEach(([rotulo, monto], k) => {
      const ultimo = k === compra.totales.length - 1;
      doc.setFont("helvetica", ultimo ? "bold" : "normal"); doc.setFontSize(ultimo ? 10.5 : 9); doc.setTextColor(...(ultimo ? TINTA : NEGRO));
      doc.text(rotulo, X_UNIT, y, { align: "right" });
      doc.text(plata(monto), DER, y, { align: "right" });
      y += 5;
    });
    if (compra.nota) {
      const notas = partirTexto(doc, compra.nota, ANCHO - M * 2, "normal", 8.5, medible);
      doc.setTextColor(...AMBAR);
      notas.forEach(l => { doc.text(l, M, y); y += 4.2; });
    }
    if (compra.noVan.length) {
      const fuera = dichoDeLoQueNoSeCompra(compra);
      const lineas = partirTexto(doc, fuera, ANCHO - M * 2, "normal", 8.5, medible);
      doc.setTextColor(...GRIS);
      tandasDeRenglones({ cuantos: lineas.length, y, paso: 4.2, techo: 18, piso: ALTO - 15 }).forEach(t => {
        if (t.hojaNueva) { doc.addPage(); y = 18; }
        lineas.slice(t.desde, t.hasta).forEach(l => { doc.text(l, M, y); y += 4.2; });
      });
    }
    y += 5;
  }

  if (adjuntos.length) {
    if (y > ALTO - 30) { doc.addPage(); y = 18; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text("RESPALDOS", M, y); y += 5;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...NEGRO);
    adjuntos.forEach(a => {
      if (y > ALTO - 26) { doc.addPage(); y = 18; }
      doc.text(`·  ${a.nombre || a.tipo || "respaldo"}`, M, y); y += 5;
    });
    doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text(modo === "base64" ? "Van adjuntos en el mismo correo."
      : detras.length ? `${detras.length === 1 ? "La cotización original va" : "Las cotizaciones originales van"} detrás, en este mismo documento.`
        : "Están en FOREMAN, en la orden.", M, y); y += 7;
  }

  // LO QUE SE DIJO ANTES. Una compra que ya volvió una vez se aprueba distinto
  // si se sabe por qué volvió.
  const dicho = (historial || []).filter(h => h.comentario);
  if (dicho.length) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text("LO QUE SE DIJO", M, y); y += 5;
    dicho.forEach(h => {
      if (y > ALTO - 26) { doc.addPage(); y = 18; }
      const lineas = partirTexto(doc, h.comentario, ANCHO - M * 2, "normal", 9.5, medible);
      doc.setTextColor(...NEGRO);
      // Con su firma (`cola`): que el nombre no quede solo en la otra hoja.
      tandasDeRenglones({ cuantos: lineas.length, y, paso: 4.6, techo: 18, piso: ALTO - 15, cola: 6 }).forEach(t => {
        if (t.hojaNueva) { doc.addPage(); y = 18; }
        lineas.slice(t.desde, t.hasta).forEach(l => { doc.text(l, M, y); y += 4.6; });
      });
      doc.setFontSize(8); doc.setTextColor(...GRIS);
      doc.text(`${h.usuario_nombre || "—"}  ·  ${dia(h.created_at)}`, M, y); y += 6;
    });
  }

  // DÓNDE FIRMA EL QUE APRUEBA EN PAPEL. El visto se da por el correo, pero el
  // papel circula igual: va a la carpeta de la obra, se engrapa a la factura.
  if (y < ALTO - 42) y = ALTO - 42;
  else { doc.addPage(); y = ALTO - 42; }
  doc.setDrawColor(...GRIS); doc.setLineWidth(0.2);
  const mitad = (ANCHO - M * 2 - 12) / 2;
  [["LO PIDE", pidio || solicitud.solicitante_nombre], ["LO APRUEBA", solicitud.aprobador_nombre]].forEach(([rotulo, nombre], i) => {
    const x = M + i * (mitad + 12);
    doc.line(x, y + 10, x + mitad, y + 10);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...GRIS);
    doc.text(rotulo, x, y + 15);
    if (nombre) { doc.setFontSize(9.5); doc.setTextColor(...NEGRO); doc.text(String(nombre), x, y + 20); }
  });

  // LA COTIZACIÓN ORIGINAL, DETRÁS: cada hoja suya en una hoja de este papel.
  const porIncrustar = modo !== "base64" && detras.length ? await pegarSustentos(doc, detras) : [];

  pieDePdf(doc, {
    elemento: `${autorizada ? "Orden" : "Solicitud"} de compra N° ${solicitud.id}${solicitud.tr ? ` · ${solicitud.lead_id ? `PR${solicitud.lead_id}-` : ""}TR${solicitud.tr}` : ""}`,
    proyecto: obra, margen: M, abajo: 9,
  });

  const nombre = `Compra ${solicitud.id} - ${String(solicitud.descripcion || "pedido")
    .replace(/[^\w\sáéíóúñÁÉÍÓÚÑ-]/g, "").trim().slice(0, 40)}.pdf`;
  if (modo === "base64") return { nombre, contenido: doc.output("datauristring").split(",")[1] };
  return mostrarPdf(await cerrarConSustentos(doc, porIncrustar), nombre, modo);
}
