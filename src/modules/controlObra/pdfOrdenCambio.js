import { cargarPDF } from "../../lib/exportar";
import { pieDePdf } from "../../lib/piePdf";
import { honorariosDe, comoSeDice, pctQueCorresponde } from "./honorariosDeOrden.js";
import { impactoDelPlazo } from "./impactoDelPlazo.js";
import { adicionesPorClase, contratadoDe } from "./clasesDePartida.js";
import { medible, partirTexto, tandasDeRenglones } from "../../lib/textoDelPdf.js";
import { mandaEnElControl } from "./revisionesDeOrden.js";
import { caratulaDe, queTraeElMonto } from "./caratulaDelConsolidado.js";

// Las órdenes de cambio en PDF, con el formato que la oficina ya firma.
//
// El correo sirve para que la lean; el PDF es el que se imprime, se firma y se
// adjunta a la liquidación. Son el mismo documento y por eso se arman con los
// mismos datos: si alguno se calculara aparte, tarde o temprano dirían cosas
// distintas y ahí no hay manera de saber cuál vale.
//
// Se arma de dos formas y la misma función pinta las dos:
//
//   · Una sola orden, para mandarla mientras se discute.
//   · El CONSOLIDADO, que es el documento que de verdad se entrega: la
//     carátula con todas las órdenes, separadas en aprobadas y por aprobar
//     —número, título, tipo, estado, si se ejecutó y el total de su hoja— y
//     después cada una completa con sus cuatro capítulos. Es lo que
//     se firma en la liquidación, y por eso se arma siempre, no solo cuando
//     alguien se acuerda de pedirlo.
//
// Cada orden empieza en su propia hoja: un documento que se firma no puede
// tener dos órdenes compartiendo página.

const TINTA = [15, 61, 62];      // el verde de la casa
const GRIS = [107, 114, 128];
const ROJO = [185, 28, 28];

const plata = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Lo que jsPDF sabe escribir.
 *
 * Las fuentes que trae usan WinAnsi, que tiene los acentos pero no el signo
 * menos tipográfico ni las rayas ni las comillas curvas. Esos caracteres
 * salían como basura —un "− $515,10" se leía como jeroglífico— o se perdían
 * sin aviso. Se cambian por su equivalente de toda la vida antes de escribir:
 * un guion se entiende, un cuadrito no.
 */
const limpiarCeldas = d => { d.cell.text = (d.cell.text || []).map(x => seguro(x)); };

/** autoTable, pero con todas las celdas ya pasadas por seguro(). */
const tabla = (autoTable, doc, opciones) => autoTable(doc, {
  ...opciones,
  didParseCell: d => { limpiarCeldas(d); opciones.didParseCell?.(d); },
});

// `medible` saca además el tabulador y el espacio duro, que jsPDF mide de una
// manera y dibuja de otra: en el párrafo y en las celdas de las tablas.
const seguro = t => medible(t)
  .replace(/[\u2212\u2013\u2014]/g, "-")     // menos, raya corta, raya larga
  .replace(/[\u2018\u2019\u2032]/g, "'")
  .replace(/[\u201C\u201D]/g, '"')
  .replace(/\u2026/g, "...");
const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, " / ") : "");

/** Una imagen remota a JPEG, que es lo único que jsPDF incrusta sin pelear. */
async function comoJpeg(url, maxAncho = 900) {
  const r = await fetch(url);
  const blob = await r.blob();
  const bitmap = await createImageBitmap(blob);
  const escala = Math.min(1, maxAncho / bitmap.width);
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(bitmap.width * escala);
  lienzo.height = Math.round(bitmap.height * escala);
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height);
  return { dataUrl: lienzo.toDataURL("image/jpeg", 0.82), ancho: lienzo.width, alto: lienzo.height };
}

/** Pinta una orden completa, empezando en la página actual del documento. */
async function pintarOrden({ doc, autoTable, orden, lineas = [], fotos = [], enlaces = {}, obra, proyecto, codigo, subtotales, resumenContrato, aprobadores = [], iva = 0, rubros = [] }) {
  // El honorario del contrato sobre el neto de esta orden, para el pie.
  const hon = honorariosDe({ lineas, pct: pctQueCorresponde(orden, obra), iva });
  const afecta = comoSeDice(orden);
  // La orden anulada que esta viene a reemplazar, si la hay.
  const reemplazada = orden?.reemplazada || null;
  const ancho = doc.internal.pageSize.getWidth();
  const margen = 40;
  const util = ancho - margen * 2;
  let y = 44;

  // ── Encabezado ──────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(...TINTA);
  doc.text(seguro("ORDEN DE CAMBIO"), margen, y);
  y += 6;

  if (orden.anulada) {
    // POR QUÉ SE ANULÓ, EN EL PAPEL. El sello solo no le explica nada a quien
    // la recibe: el cliente que tiene dos órdenes por el mismo trabajo quiere
    // saber cuál vale y qué pasó con la otra.
    const porQue = String(orden.anulada_motivo || "").trim();
    const alto = porQue ? 28 : 18;
    y += 12;
    doc.setFillColor(254, 242, 242).rect(margen, y - 11, util, alto, "F");
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...ROJO);
    doc.text(seguro("ORDEN DE CAMBIO ANULADA — NO EJECUTADA"), ancho / 2, y + 1, { align: "center" });
    if (porQue) {
      doc.setFont("helvetica", "normal").setFontSize(8);
      doc.text(seguro(porQue).slice(0, 150), ancho / 2, y + 11, { align: "center" });
      y += 10;
    }
    y += 12;
  }
  y += 12;

  // Los datos, en dos columnas como en el papel.
  const datos = [
    ["CAMBIO N°:", codigo, "TÍTULO:", orden.titulo],
    ["FECHA:", dia(orden.fecha || orden.created_at), "EMITIDO POR:", orden.emitido_por || orden.created_nombre || ""],
    ["TIPO:", orden.tipo || "", "PROYECTO:", proyecto || obra?.nombre || ""],
    ["LUGAR:", orden.lugar || "", "CLIENTE:", obra?.cliente_nombre || ""],
    // QUÉ MUEVE ESTA ORDEN, arriba y no enterrado en el detalle: el que la
    // recibe quiere saber antes que nada si le cuesta plata, si le cambia lo
    // que se construye o si le corre la fecha de entrega.
    ...(afecta ? [["AFECTA:", afecta, "", ""]] : []),
    // A CUÁL REEMPLAZA. Una orden que sale a corregir otra anulada tiene que
    // decirlo en la carátula: si no, el cliente recibe dos papeles por el
    // mismo trabajo y no sabe cuál vale.
    ...(reemplazada ? [["REEMPLAZA A:", `${reemplazada.codigo || `OC-${String(reemplazada.numero ?? "").padStart(2, "0")}`}`
      + `${reemplazada.anulada_motivo ? ` · anulada: ${reemplazada.anulada_motivo}` : " · anulada"}`, "", ""]] : []),
  ];
  tabla(autoTable, doc, {
    startY: y,
    body: datos,
    theme: "plain",
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [17, 24, 39] },
    columnStyles: {
      0: { cellWidth: 68, fontStyle: "bold", textColor: GRIS },
      1: { cellWidth: util / 2 - 68 },
      2: { cellWidth: 74, fontStyle: "bold", textColor: GRIS },
      3: { cellWidth: util / 2 - 74 },
    },
    margin: { left: margen, right: margen },
  });
  y = doc.lastAutoTable.finalY + 14;

  const capitulo = (n, titulo) => {
    if (y > 740) { doc.addPage(); y = 44; }
    doc.setFillColor(...TINTA).rect(margen, y - 9, util, 15, "F");
    doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(255, 255, 255);
    doc.text(seguro(`CAPÍTULO ${n}: ${titulo}`), margen + 6, y + 1);
    y += 18;
  };

  const parrafo = texto => {
    // Se limpia ANTES de partir: lo que se mide es lo que se escribe. Se
    // partía el texto crudo y se escribía el limpio.
    const lineas = partirTexto(doc, texto || "—", util, "normal", 9, seguro);
    doc.setTextColor(55, 65, 81);
    lineas.forEach(l => {
      if (y > 780) { doc.addPage(); y = 44; }
      doc.text(l, margen, y);
      y += 12;
    });
    y += 4;
  };

  // ── CAPÍTULO I ──────────────────────────────────────────────────────────
  capitulo("I", "Argumentos para la solicitud.");
  doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(...GRIS);
  doc.text(seguro("Argumentos:"), margen, y); y += 12;
  parrafo(orden.justificacion);

  // LA LISTA DE "SOPORTES" YA NO VA. Era el nombre del archivo de la proforma
  // y una fila por cada rubro citado —"Rubro 96 del presupuesto contractual",
  // doce veces—: media página que no le dice nada al que aprueba, porque cada
  // partida ya trae su rubro en su columna. Los soportes de verdad —las fotos y
  // los planos— siguen al final, en su hoja.

  // ── CAPÍTULO II ─────────────────────────────────────────────────────────
  capitulo("II", "Propuesta de imprevisto y cotización preliminar.");
  // CUÁNTO HABÍA CONTRATADO, debajo de la partida que cambia una cantidad: un
  // "46 pto de más" no se puede leer sin saber que el contrato tenía 65.
  const filaDe = l => [
    l.item || "", l.rubro_codigo || "",
    [l.descripcion, l.especificacion, contratadoDe(l, rubros, plata)].filter(Boolean).join("\n"),
    l.unidad || "", plata(l.cantidad), plata(l.precio_unitario),
    plata((Number(l.cantidad) || 0) * (Number(l.precio_unitario) || 0)),
  ];

  // LAS ADICIONES, PARTIDAS POR LO QUE SON.
  //
  // Lo que no estaba cotizado —una especificación o un pedido nuevo del
  // cliente— y lo que es más cantidad de un rubro que ya tiene precio firmado
  // son dos conversaciones distintas, y en una sola lista de ADICIONES el que
  // aprueba no puede saber cuál está leyendo. Cada bloque lleva su rótulo, y
  // su subtotal cuando hay de los dos. El orden dentro de cada bloque es el
  // que se le dio a las partidas.
  const adic = adicionesPorClase(lineas);
  const rotulo = b => [{ content: `${b.titulo}  ·  ${b.pista}`, colSpan: 7,
    styles: { fontStyle: "bold", fontSize: 7, textColor: [75, 85, 99], fillColor: [249, 250, 251] } }];
  const subDe = b => [
    { content: `Subtotal ${b.titulo.toLowerCase()}`, colSpan: 6, styles: { halign: "right", fontSize: 7.5, textColor: GRIS } },
    { content: `$${plata(b.subtotal)}`, styles: { halign: "right", fontSize: 7.5, textColor: GRIS } },
  ];
  const filasDe = tipo => {
    if (tipo === "quita") return lineas.filter(l => l.tipo === "quita").map(filaDe);
    if (!adic.separar) return adic.bloques.flatMap(b => b.lineas.map(filaDe));
    return adic.bloques.flatMap(b => [
      rotulo(b), ...b.lineas.map(filaDe), ...(adic.bloques.length > 1 ? [subDe(b)] : []),
    ]);
  };

  const seccion = (titulo, tipo, subtotal) => {
    const filas = filasDe(tipo);
    return [
      [{ content: titulo, colSpan: 7, styles: { fillColor: [243, 244, 246], fontStyle: "bold", fontSize: 7.5, textColor: [55, 65, 81] } }],
      ...(filas.length ? filas : [[{ content: "—", colSpan: 7, styles: { textColor: GRIS } }]]),
      [{ content: `SUBTOTAL ${titulo}`, colSpan: 6, styles: { halign: "right", fontStyle: "bold", fontSize: 8 } },
       { content: `$${plata(subtotal)}`, styles: { halign: "right", fontStyle: "bold" } }],
    ];
  };

  tabla(autoTable, doc, {
    startY: y,
    head: [["ITEM", "RUBRO", "DESCRIPCIÓN", "UNIDAD", "CANT", "P. UNIT", "TOTAL"]],
    body: [
      ...seccion("ADICIONES", "aumenta", subtotales.adiciones),
      ...seccion("REDUCCIONES", "quita", subtotales.reducciones),
      // ── EL PIE, COMO EL DE CUALQUIER FACTURA ──────────────────────────
      //
      // La orden se cotiza sin IVA: el precio de cada partida, el margen y lo
      // que se discute con el proveedor van sin impuesto. Pero el documento
      // que firma el cliente tiene que cerrar como cierra un documento
      // comercial —subtotal, IVA, total— y por dos razones:
      //
      //   · El cliente paga el total con IVA. Firmar $12.508,62 y recibir una
      //     factura por $14.384,91 obliga a explicar la diferencia cada vez.
      //   · Y ese total CON IVA es el que entra al control de obra, que maneja
      //     IVA. Sin el pie, el papel firmado y el control dicen dos números
      //     distintos y nadie puede atar los dos.
      [{ content: hon.hay || iva > 0 ? "NETO DE LA ORDEN" : "TOTAL", colSpan: 6,
         styles: { halign: "right", fontStyle: "bold", fontSize: 10 } },
       { content: `${subtotales.total < 0 ? "− " : ""}$${plata(Math.abs(subtotales.total))}`,
         styles: { halign: "right", fontStyle: "bold", fontSize: 10, textColor: subtotales.total < 0 ? ROJO : TINTA } }],
      // EL HONORARIO, AL PIE Y NO ADENTRO DE LOS RUBROS.
      //
      // Administrar un adicional es trabajo igual que administrar el resto, y
      // el contrato ya dice el porcentaje. Repartirlo dentro de los precios
      // dejaría a cada partida mintiendo sobre lo que cuesta, y escondería
      // justo la parte que el cliente acepta aparte. Si la orden reduce
      // alcance, el honorario baja con ella.
      ...(hon.hay ? [
        [{ content: `HONORARIOS ${plata(hon.pct).replace(/[.,]00$/, "")} % sobre el neto`, colSpan: 6,
           styles: { halign: "right", textColor: GRIS } },
         { content: `${hon.honorarios < 0 ? "− " : ""}$${plata(Math.abs(hon.honorarios))}`,
           styles: { halign: "right", textColor: hon.honorarios < 0 ? ROJO : GRIS } }],
      ] : []),
      ...(hon.hay && iva > 0 ? [
        [{ content: "SUBTOTAL", colSpan: 6, styles: { halign: "right", fontStyle: "bold", fontSize: 9 } },
         { content: `${hon.subtotal < 0 ? "− " : ""}$${plata(Math.abs(hon.subtotal))}`,
           styles: { halign: "right", fontStyle: "bold", fontSize: 9 } }],
      ] : []),
      ...(iva > 0 ? [
        [{ content: `IVA ${plata(iva).replace(/[.,]00$/, "")} %`, colSpan: 6, styles: { halign: "right", textColor: GRIS } },
         { content: `${hon.subtotal < 0 ? "− " : ""}$${plata(Math.abs(hon.subtotal) * iva / 100)}`,
           styles: { halign: "right", textColor: GRIS } }],
        [{ content: "TOTAL", colSpan: 6, styles: { halign: "right", fontStyle: "bold", fontSize: 10 } },
         { content: `${hon.subtotal < 0 ? "− " : ""}$${plata(Math.abs(hon.subtotal) * (1 + iva / 100))}`,
           styles: { halign: "right", fontStyle: "bold", fontSize: 10, textColor: hon.subtotal < 0 ? ROJO : TINTA } }],
      ] : hon.hay ? [
        [{ content: "TOTAL", colSpan: 6, styles: { halign: "right", fontStyle: "bold", fontSize: 10 } },
         { content: `${hon.subtotal < 0 ? "− " : ""}$${plata(Math.abs(hon.subtotal))}`,
           styles: { halign: "right", fontStyle: "bold", fontSize: 10, textColor: hon.subtotal < 0 ? ROJO : TINTA } }],
      ] : []),
    ],
    theme: "grid",
    headStyles: { fillColor: [249, 250, 251], textColor: GRIS, fontSize: 7, fontStyle: "bold", lineColor: [229, 231, 235] },
    styles: { fontSize: 8, cellPadding: 3.5, lineColor: [229, 231, 235], textColor: [17, 24, 39] },
    columnStyles: {
      0: { cellWidth: 42 }, 1: { cellWidth: 52 }, 2: { cellWidth: "auto" },
      3: { cellWidth: 38, halign: "center" }, 4: { cellWidth: 42, halign: "right" },
      5: { cellWidth: 52, halign: "right" }, 6: { cellWidth: 58, halign: "right" },
    },
    margin: { left: margen, right: margen },
  });
  y = doc.lastAutoTable.finalY + 6;

  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...GRIS);
  doc.text(seguro((subtotales.total >= 0 ? "Mayor valor del contrato." : "Menor valor del contrato.")
    + (iva > 0 ? " Los precios de las partidas son sin IVA; el impuesto se suma al pie." : "")), margen, y);
  y += 16;

  // ── CAPÍTULO III ────────────────────────────────────────────────────────
  capitulo("III", "Impacto en cronograma.");
  doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(...GRIS);
  doc.text(seguro("Argumentos:"), margen, y); y += 12;
  // EL PAPEL NO AFIRMA LO QUE NADIE DIJO. Antes, con el campo vacío imprimía
  // "Sin impacto en el cronograma": una afirmación que viajaba firmada al
  // cliente y que el día del atraso decía lo contrario de lo que pasó.
  parrafo(impactoDelPlazo(orden).frase);

  // ── CAPÍTULO IV ─────────────────────────────────────────────────────────
  capitulo("IV", "Revisión y aprobación.");
  tabla(autoTable, doc, {
    startY: y,
    head: [["INTERESADO", "NOMBRE", "FECHA", "FIRMA", "COMENTARIOS"]],
    // EL CUADRO DICE QUIÉN FIRMÓ DE VERDAD.
    //
    // Eran tres renglones fijos con un nombre tecleado por alguien de la
    // oficina. Si la orden tiene su lista de firmantes, el cuadro es esa
    // lista, con la empresa de cada uno y la fecha en que aprobó u objetó: eso
    // es lo que se discute el día que se discute el adicional. Sin lista
    // —órdenes viejas, o una que se va a firmar en papel— quedan los tres
    // renglones para firmar a mano.
    body: aprobadores.length
      ? aprobadores.map(a => [
        (a.rol || "INTERESADO").toUpperCase(),
        [a.nombre || a.email, a.empresa].filter(Boolean).join("\n"),
        dia(a.aprobado_at || a.observacion_at),
        a.aprobado_at ? "APROBADO\nELECTRÓNICAMENTE" : a.observacion ? "CON OBSERVACIÓN"
          : a.aprueba === false ? "RECIBE COPIA" : "",
        a.observacion || "",
      ])
      : [
        ["CONTRATISTA", orden.contratista_nombre || "HCARQ SA", dia(orden.contratista_fecha), "", orden.contratista_comentario || ""],
        ["FISCALIZACIÓN", orden.fiscalizacion_nombre || "NOMBRE:", dia(orden.fiscalizacion_fecha), "", orden.fiscalizacion_comentario || ""],
        ["CONTRATANTE", orden.contratante_nombre || "NOMBRE:", dia(orden.contratante_fecha), "", orden.contratante_comentario || ""],
      ],
    theme: "grid",
    headStyles: { fillColor: [249, 250, 251], textColor: GRIS, fontSize: 7, fontStyle: "bold", lineColor: [229, 231, 235] },
    // Alto de verdad: una fila de 10pt no deja firmar a nadie.
    styles: { fontSize: 8, cellPadding: 6, minCellHeight: 34, lineColor: [229, 231, 235], valign: "middle" },
    // La firma, con ancho para «ELECTRÓNICAMENTE» entero: en 92 se partía y la
    // última letra caía sola en otro renglón.
    columnStyles: { 0: { cellWidth: 74, fontStyle: "bold", textColor: [55, 65, 81] }, 2: { cellWidth: 62 }, 3: { cellWidth: 108 } },
    margin: { left: margen, right: margen },
  });
  y = doc.lastAutoTable.finalY + 14;

  // ── El contrato, antes y después ────────────────────────────────────────
  if (resumenContrato) {
    if (y > 700) { doc.addPage(); y = 44; }
    // LA CUENTA, EN UNA SOLA MONEDA Y SIN CONTAR DOS VECES.
    //
    // El contrato y las órdenes aprobadas salen del control, que lleva
    // honorarios e IVA; «esta orden» entraba con sus partidas solas, y si ya
    // estaba aprobada se sumaba otra vez, porque el control ya la tenía. El
    // «nuevo valor» no era real. Ahora esta orden entra con el total de su
    // propia hoja, y si ya está aprobada se la saca de las demás.
    const yaCuenta = mandaEnElControl(orden);
    const lasDemas = Math.round((resumenContrato.adicionales - (yaCuenta ? hon.total : 0)) * 100) / 100;
    tabla(autoTable, doc, {
      startY: y,
      body: [
        ["Contrato original", `$${plata(resumenContrato.base)}`],
        [yaCuenta ? "Otras órdenes de cambio aprobadas" : "Órdenes de cambio aprobadas", `${lasDemas < 0 ? "− " : ""}$${plata(Math.abs(lasDemas))}`],
        ["Esta orden", `${hon.total < 0 ? "− " : ""}$${plata(Math.abs(hon.total))}`],
        [{ content: "Nuevo valor del contrato", styles: { fontStyle: "bold" } },
         { content: `$${plata(resumenContrato.base + lasDemas + hon.total)}`, styles: { fontStyle: "bold" } }],
      ],
      theme: "plain",
      styles: { fontSize: 8.5, cellPadding: 3, fillColor: [249, 250, 251] },
      columnStyles: { 0: { cellWidth: util - 110, textColor: GRIS }, 1: { cellWidth: 110, halign: "right", textColor: [17, 24, 39] } },
      margin: { left: margen, right: margen },
    });
    y = doc.lastAutoTable.finalY + 14;
  }

  doc.setFont("helvetica", "italic").setFontSize(7.5).setTextColor(...GRIS);
  doc.text(seguro("Esta orden no modifica el presupuesto contratado: se aprueba aparte y su resultado se lleva como adicional."), margen, y);

  // ── Los soportes, al final y en grande ──────────────────────────────────
  const conEnlace = fotos.filter(f => enlaces[f.id]);
  if (conEnlace.length) {
    doc.addPage();
    let py = 44;
    doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...TINTA);
    doc.text(seguro("Soportes gráficos"), margen, py);
    py += 8;
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...GRIS);
    doc.text(seguro(`${codigo} · ${proyecto || ""}`), margen, py + 6);
    py += 22;

    for (const f of conEnlace) {
      try {
        const img = await comoJpeg(enlaces[f.id]);
        const escala = Math.min(util / img.ancho, 300 / img.alto);
        const w = img.ancho * escala, h = img.alto * escala;
        if (py + h > 780) { doc.addPage(); py = 44; }
        // LA FOTO Y SU PIE, JUNTOS Y ARRIBA DEL MARGEN. Solo se medía la foto:
        // con una que terminaba al borde, el pie de cuatro renglones se
        // escribía encima del pie de la hoja, y el de siete, fuera del papel.
        // El bloque es la foto con su pie: si acá no entra y en una hoja vacía
        // sí, pasan los dos (por eso el techo cuenta la foto).
        const pie = f.descripcion ? partirTexto(doc, f.descripcion, util, "normal", 8, seguro) : [];
        const tandas = tandasDeRenglones({ cuantos: pie.length, y: py + h + 6, paso: 10, techo: 44 + h + 6, piso: 820 });
        if (tandas[0]?.hojaNueva) { doc.addPage(); py = 44; }
        doc.addImage(img.dataUrl, "JPEG", margen, py, w, h);
        py += h + 6;
        doc.setTextColor(...GRIS);
        tandas.forEach((t, n) => {
          // Un pie más largo que la hoja sigue en la otra, ya sin la foto.
          if (n && t.hojaNueva) { doc.addPage(); py = 44; }
          pie.slice(t.desde, t.hasta).forEach(l => { doc.text(l, margen, py); py += 10; });
        });
        py += 12;
      } catch {
        // Una imagen que no se pudo traer no puede tumbar el documento entero.
      }
    }
  }

}

/** El pie de todas las hojas, puesto al final, cuando ya se sabe cuántas hay. */
function numerar(doc, elemento, proyecto) {
  pieDePdf(doc, { elemento, proyecto, margen: 14, abajo: 7.8 });
}

/** Una sola orden: la que se manda mientras todavía se está discutiendo. */
export async function pdfDeOrden(datos) {
  const { jsPDF, autoTable } = await cargarPDF();
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  await pintarOrden({ doc, autoTable, ...datos });
  numerar(doc, `Orden de cambio ${datos.codigo || ""}`.trim(), datos.proyecto || datos.obra?.nombre);
  return doc;
}

/**
 * El consolidado: la carátula con todas y después cada una completa.
 *
 * Es el documento de la liquidación. La carátula existe porque nadie se lee 51
 * hojas para saber cuánto sumaron los adicionales: ahí está la lista, separada
 * en aprobadas y por aprobar, con el total de cada grupo.
 *
 * @param iva          el IVA de la obra, el mismo que lleva la hoja de cada orden
 * @param aprobadores  quién firmó cada orden, por id de la orden
 */
export async function pdfConsolidado({ ordenes = [], lineasPorOrden = {}, fotosPorOrden = {}, enlaces = {}, obra, proyecto, resumenContrato, subtotalesDe, codigoDe, rubros = [], iva = 0, aprobadores = {} }) {
  const { jsPDF, autoTable } = await cargarPDF();
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth();
  const margen = 40;
  const util = ancho - margen * 2;
  const monto = v => `${v < 0 ? "− " : ""}$${plata(Math.abs(v))}`;

  // ── Carátula ────────────────────────────────────────────────────────────
  doc.setFont("helvetica", "bold").setFontSize(19).setTextColor(...TINTA);
  doc.text(seguro("ÓRDENES DE CAMBIO"), margen, 60);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...GRIS);
  doc.text(seguro(`${proyecto || obra?.nombre || ""}  ·  HCA Studio  ·  ${new Date().getFullYear()}`), margen, 78);

  // CUÁLES ESTÁN APROBADAS Y CUÁLES NO, Y UN SOLO TOTAL DE CADA COSA.
  // La cuenta vive en caratulaDelConsolidado.js: cada monto es el total de la
  // hoja de esa orden, así que la carátula suma lo mismo que dicen las hojas.
  const caratula = caratulaDe({ ordenes, lineasPorOrden, obra, iva });
  const cuerpo = [];
  const queEs = [];       // qué es cada renglón, para pintarlo
  for (const g of caratula.grupos) {
    cuerpo.push([{ content: `${g.titulo}  (${g.filas.length})`, colSpan: 6,
      styles: { fontStyle: "bold", fontSize: 8, fillColor: [243, 244, 246], textColor: TINTA } }]);
    queEs.push({ titulo: g });
    for (const f of g.filas) {
      const o = f.orden;
      cuerpo.push([
        codigoDe(o), o.titulo, o.tipo || "", f.estado,
        o.ejecucion === "ejecutado" ? "Ejecutado" : o.ejecucion === "no_ejecutado" ? "No ejecutado" : "Por definir",
        // Una anulada o una que no se ejecutó, todavía sin partidas, no vale cero: no se sabe.
        !f.total && (o.anulada || o.ejecucion === "no_ejecutado") ? "Por definir" : monto(f.total),
      ]);
      queEs.push({ fila: f, grupo: g });
    }
    if (g.pie) {
      cuerpo.push([
        { content: g.pie, colSpan: 5, styles: { halign: "right", fontStyle: "bold", fontSize: 8.5, fillColor: [249, 250, 251] } },
        { content: monto(g.total), styles: { halign: "right", fontStyle: "bold", fontSize: 8.5, fillColor: [249, 250, 251] } },
      ]);
      queEs.push({ pie: g });
    }
  }

  tabla(autoTable, doc, {
    startY: 96,
    head: [["N°", "TÍTULO", "TIPO", "ESTADO", "EJECUCIÓN", iva > 0 ? "TOTAL CON IVA" : "TOTAL"]],
    body: cuerpo,
    theme: "grid",
    headStyles: { fillColor: TINTA, textColor: [255, 255, 255], fontSize: 7.5, fontStyle: "bold" },
    styles: { fontSize: 8, cellPadding: 4, lineColor: [229, 231, 235], textColor: [17, 24, 39] },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: "bold" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 92, textColor: GRIS },
      3: { cellWidth: 58, halign: "center", fontSize: 7.5 },
      4: { cellWidth: 60, halign: "center", fontSize: 7.5 },
      5: { cellWidth: 72, halign: "right", fontStyle: "bold" },
    },
    didParseCell: d => {
      if (d.section !== "body") return;
      const r = queEs[d.row.index];
      if (!r?.fila) return;
      const o = r.fila.orden;
      // Una anulada se lee de un vistazo, sin buscar su hoja.
      if (o?.anulada) { d.cell.styles.textColor = ROJO; if (d.column.index === 3) d.cell.styles.fontStyle = "bold"; }
      // Lo que no cuenta va apagado: está en la lista, pero no suma.
      else if (r.grupo.clave === "no_cuentan") d.cell.styles.textColor = GRIS;
      else if (d.column.index === 3) d.cell.styles.fontStyle = "bold";
      else if (o?.ejecucion === "no_ejecutado" && d.column.index === 4) d.cell.styles.textColor = GRIS;
    },
    margin: { left: margen, right: margen },
  });

  let y = doc.lastAutoTable.finalY + 16;
  if (resumenContrato) {
    if (y > 740) { doc.addPage(); y = 50; }
    // El contrato y las órdenes, en la misma moneda: el contrato sale del
    // control, que lleva IVA, y las órdenes entran con el total de su hoja.
    tabla(autoTable, doc, {
      startY: y,
      body: [
        ["Contrato original", `$${plata(resumenContrato.base)}`],
        ["Órdenes de cambio aprobadas", monto(caratula.aprobadas)],
        [{ content: "Valor final del contrato", styles: { fontStyle: "bold" } },
         { content: `$${plata(resumenContrato.base + caratula.aprobadas)}`, styles: { fontStyle: "bold" } }],
      ],
      theme: "plain",
      styles: { fontSize: 9, cellPadding: 3.5, fillColor: [249, 250, 251] },
      columnStyles: { 0: { cellWidth: util - 120, textColor: GRIS }, 1: { cellWidth: 120, halign: "right", textColor: [17, 24, 39] } },
      margin: { left: margen, right: margen },
    });
    y = doc.lastAutoTable.finalY + 14;
  }
  if (y > 790) { doc.addPage(); y = 50; }
  doc.setFont("helvetica", "italic").setFontSize(7.5).setTextColor(...GRIS);
  doc.text(seguro(queTraeElMonto({ conHonorarios: caratula.conHonorarios, iva })
    + (caratula.grupos.some(g => g.clave === "por_aprobar") ? " Las órdenes por aprobar no suman al contrato hasta que se aprueben." : "")), margen, y);
  y += 11;
  doc.text(seguro("Ninguna de estas órdenes modifica el presupuesto contratado: se aprueban aparte y su resultado se lleva como adicional."), margen, y);

  // ── Y cada una, en su hoja ──────────────────────────────────────────────
  //
  // LA HOJA ES LA ORDEN, TAL COMO SE MANDÓ. Con su IVA y con quién la firmó,
  // igual que el PDF de esa orden sola, y SIN el cuadro de a cuánto asciende
  // el contrato: en el consolidado ese cuadro se repetía en cada hoja, sumaba
  // la orden aunque no estuviera aprobada y contaba dos veces la que sí. El
  // contrato se dice una vez, en la carátula.
  const enOrden = [...ordenes].sort((a, b) => (a.numero || 0) - (b.numero || 0));
  for (const o of enOrden) {
    doc.addPage();
    const lineas = lineasPorOrden[o.id] || [];
    await pintarOrden({
      doc, autoTable,
      orden: { ...o, reemplazada: ordenes.find(x => Number(x.id) === Number(o.reemplaza_a)) || null },
      lineas, fotos: fotosPorOrden[o.id] || [], enlaces, obra, proyecto,
      codigo: codigoDe(o), subtotales: subtotalesDe(lineas), resumenContrato: null,
      aprobadores: aprobadores[o.id] || [], iva, rubros,
    });
  }

  numerar(doc, "Órdenes de cambio", proyecto || obra?.nombre);
  return doc;
}

/**
 * La liquidación INTERNA de las órdenes de cambio: lo cobrado contra lo que
 * costó.
 *
 * Es otro documento y no una hoja más del consolidado, a propósito: el
 * consolidado lo firma el cliente, y que por un descuido le llegue lo que nos
 * costó cada orden es entregarle la negociación de la próxima. Este lleva
 * "uso interno" en la cabecera y en el pie, y nunca se adjunta a nada.
 */
export async function pdfLiquidacionInterna({ liquidacion, obra, proyecto }) {
  const { jsPDF, autoTable } = await cargarPDF();
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const margen = 40;
  const $ = v => (v == null ? "-" : `${Number(v) < 0 ? "- " : ""}$${plata(Math.abs(Number(v)))}`);

  doc.setFont("helvetica", "bold").setFontSize(17).setTextColor(...TINTA);
  doc.text(seguro("LIQUIDACIÓN INTERNA · ÓRDENES DE CAMBIO"), margen, 54);
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(...GRIS);
  doc.text(seguro(`${proyecto || obra?.nombre || ""}  ·  ${new Date().toLocaleDateString("es-EC")}`), margen, 70);
  doc.setFont("helvetica", "bold").setFontSize(8.5).setTextColor(...ROJO);
  doc.text(seguro("USO INTERNO — NO ENTREGAR AL CLIENTE"), margen, 84);

  const { filas, total } = liquidacion;
  tabla(autoTable, doc, {
    startY: 98,
    head: [["N°", "TÍTULO", "PROVEEDOR", "TOTAL ODC", "COBRADO CON COSTO", "COSTO COTIZADO", "COSTO REAL", "COSTO VIGENTE", "MARGEN", "%"]],
    body: filas.map(f => [
      f.codigo,
      `${f.titulo || ""}${f.sinCosto ? `\n${f.sinCosto} partida(s) sin costo` : ""}`,
      f.proveedores.join(", ") || "-",
      $(f.total),
      f.conCosto ? $(f.cobradoConCosto) : "-",
      f.conCosto ? $(f.costoCotizado) : "-",
      $(f.costoReal),
      f.conCosto ? $(f.costo) : "-",
      f.conCosto ? $(f.margen) : "sin costo",
      f.pct != null ? `${String(f.pct).replace(".", ",")}%` : "-",
    ]),
    foot: [["", "TOTAL", "", $(total.total), $(total.cobradoConCosto), $(total.costoCotizado), "", $(total.costo), $(total.margen),
      total.pct != null ? `${String(total.pct).replace(".", ",")}%` : "-"]],
    theme: "grid",
    headStyles: { fillColor: TINTA, textColor: [255, 255, 255], fontSize: 7, fontStyle: "bold" },
    footStyles: { fillColor: [243, 244, 246], textColor: [17, 24, 39], fontSize: 8.5, fontStyle: "bold", halign: "right" },
    styles: { fontSize: 8, cellPadding: 4, lineColor: [229, 231, 235], textColor: [17, 24, 39] },
    columnStyles: {
      0: { cellWidth: 44, fontStyle: "bold" },
      1: { cellWidth: "auto" },
      2: { cellWidth: 100, textColor: GRIS },
      3: { cellWidth: 68, halign: "right" }, 4: { cellWidth: 72, halign: "right" },
      5: { cellWidth: 68, halign: "right" }, 6: { cellWidth: 64, halign: "right" },
      7: { cellWidth: 68, halign: "right" }, 8: { cellWidth: 66, halign: "right", fontStyle: "bold" },
      9: { cellWidth: 38, halign: "right" },
    },
    didParseCell: d => {
      if (d.section === "body" && d.column.index === 8 && filas[d.row.index]?.margen < 0) d.cell.styles.textColor = ROJO;
    },
    margin: { left: margen, right: margen },
  });

  const y = doc.lastAutoTable.finalY + 14;
  doc.setFont("helvetica", "italic").setFontSize(7.5).setTextColor(...GRIS);
  doc.text(seguro("Margen = lo cobrado en las partidas con costo, menos su costo. El costo vigente es el real si la partida ya se compró y el de la cotización si no. Las reducciones no tienen cotización y no entran."), margen, y, { maxWidth: doc.internal.pageSize.getWidth() - margen * 2 });

  numerar(doc, "Liquidación interna — uso interno", proyecto || obra?.nombre);
  return doc;
}
