// EL ANEXO DEL PRESUPUESTO: LAS FOTOS DE LO COTIZADO, SIN PRECIOS.
//
// Hernán, 30/12/2026: «poner esos elementos como anexos, las fotos y
// descripción para que el cliente vea lo cotizado, sin los precios».
//
// Va al final del PDF, en hojas aparte. De cada rubro que tiene foto sale su
// número —el mismo del presupuesto, para ubicarlo—, la foto y la descripción.
// Nada más: ni precio, ni cantidad, ni el nombre del proveedor. Las fotos las
// encuentra fotosDeLaCotizacion.js; acá solo se acomodan en el papel.
//
// La foto sale ENTERA, a su proporción, dentro de su cuadro (Hernán,
// 25/12/2026: enteras, nunca recortadas; no hace falta que sean grandes). Y
// no se agranda más allá de sus píxeles: las de una cotización son chicas y
// estiradas se ven borrosas.
//
// Vive aparte del documento para poder probarse: recibe el PDF ya abierto.

import { partirTexto, medible } from "../../lib/textoDelPdf.js";

export const TITULO_DEL_ANEXO = "ANEXO · FOTOS DE LO COTIZADO";
export const BAJADA_DEL_ANEXO = "Lo cotizado para este presupuesto, con su foto de referencia.";

/** El lado del cuadro de cada foto, en puntos (3,7 cm). */
export const LADO_DE_LA_FOTO = 104;
const SEPARA = 16, LETRA = 9, PASO = 11.5;

const n = v => Number(v) || 0;

/**
 * Los rubros que llevan foto, por capítulo y con el número del documento.
 * Sale de la misma estructura con que se dibuja el presupuesto: un rubro que
 * no está en el documento no aparece en el anexo.
 *
 * @param caps   estructura() —cada rubro con su `id`—
 * @param fotos  Map de id del rubro → { data, width, height }
 */
export function gruposDelAnexo(caps = [], fotos = null) {
  if (!fotos?.size) return [];
  return caps.map(c => ({
    numero: c.numero, nombre: c.nombre,
    rubros: (c.rubros || []).filter(r => r.id != null && fotos.get(r.id)).map(r => ({ id: r.id, numero: r.numero, descripcion: r.descripcion, foto: fotos.get(r.id) })),
  })).filter(g => g.rubros.length);
}

/** El tamaño de la foto en el papel: entera, a su proporción, sin pasar del cuadro ni de sus píxeles. */
export function tamanoEnElPapel(foto, lado = LADO_DE_LA_FOTO) {
  const w = n(foto?.width), h = n(foto?.height);
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  const esc = Math.min(lado / w, lado / h, 1);
  return { w: w * esc, h: h * esc };
}

/**
 * Dibuja el anexo al final del documento.
 *
 * @param doc     el PDF (jsPDF), en puntos
 * @param grupos  gruposDelAnexo()
 * @param t       la plantilla de diseño
 * @returns cuántas fotos puso
 */
export function dibujarAnexo(doc, { grupos = [], t, M = 48, W, H, piso = null } = {}) {
  if (!grupos.length) return 0;
  const fondo = piso ?? H - 56;
  // Seis puntos de aire: la medida de jsPDF se queda corta por un par de puntos y el renglón pisaba el margen.
  const anchoTexto = W - 2 * M - LADO_DE_LA_FOTO - SEPARA - 6;
  const hojaNueva = () => { doc.addPage(); return M + 8; };
  const medir = r => {
    const { w, h } = tamanoEnElPapel(r.foto);
    const renglones = partirTexto(doc, r.descripcion, anchoTexto, "normal", LETRA, medible);
    return { w, h, renglones, alto: Math.max(h, 12 + renglones.length * PASO) };
  };

  let y = hojaNueva();
  doc.setFont(t.fuenteTitulo || "helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...t.primario);
  doc.text(TITULO_DEL_ANEXO, M, y); y += 14;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...t.gris);
  doc.text(BAJADA_DEL_ANEXO, M, y); y += 9;
  doc.setDrawColor(...t.linea); doc.setLineWidth(0.6); doc.line(M, y, W - M, y); y += 18;

  let puestas = 0;
  for (const g of grupos) {
    // El nombre del capítulo no queda solo al pie de la hoja: va con su primer rubro.
    if (y + 16 + medir(g.rubros[0]).alto > fondo) y = hojaNueva();
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(...(t.capTexto || t.primario));
    doc.text(medible(`${g.numero}. ${g.nombre}`), M, y); y += 16;
    for (const r of g.rubros) {
      const { w, h, renglones, alto } = medir(r);
      if (y + alto > fondo) y = hojaNueva();
      if (w > 0 && h > 0) {
        doc.addImage(r.foto, "RGBA", M + (LADO_DE_LA_FOTO - w) / 2, y, w, h, `foto-${r.id}`, "FAST");
        puestas++;
      }
      const x = M + LADO_DE_LA_FOTO + SEPARA;
      doc.setFont("helvetica", "bold"); doc.setFontSize(LETRA); doc.setTextColor(...t.texto);
      doc.text(String(r.numero ?? ""), x, y + 8);
      doc.setFont("helvetica", "normal"); doc.setFontSize(LETRA);
      renglones.forEach((l, k) => doc.text(l, x, y + 8 + 12 + k * PASO));
      y += alto + 9;
      doc.setDrawColor(...t.linea); doc.setLineWidth(0.3); doc.line(M, y, W - M, y);
      y += 12;
    }
    y += 4;
  }
  return puestas;
}
