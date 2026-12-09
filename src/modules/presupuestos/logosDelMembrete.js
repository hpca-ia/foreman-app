// EL MEMBRETE CON DOS LOGOS.
//
// Un presupuesto que se hace en colaboración sale con las dos marcas (Hernán,
// 2/12/2026: «al exportar se puede poner un logo... quiero la opción de poner
// dos logos... el segundo es una colaboración»). El segundo va al lado del
// primero, a la misma altura.
//
// CON UN SOLO LOGO NADA DE ESTO SE USA: el documento sale con las cuentas de
// siempre, que están en documentoPresupuesto.js. Acá está solo lo que hace
// falta cuando son dos, sin nada de pantalla ni de base, para poder probarlo.

/** El segundo logo elegido, o null: si no hay, si se borró o si es el mismo que el primero. */
export function segundoLogo(id, primero, logos) {
  const l = id ? (logos || []).find(x => x.id === id) : null;
  return l && l.id !== primero?.id ? l : null;
}

/**
 * Al tocar un logo en la fila del primero. Si era el que estaba de segundo, se
 * cruzan: el que estaba primero pasa a segundo, y no se pierde ninguno.
 * `primero` puede ser "ninguno"; `segundo`, "" cuando no hay.
 */
export function alElegirElPrimero(id, { primero, segundo }) {
  if (id && id === segundo) return { primero: id, segundo: primero && primero !== "ninguno" ? primero : "" };
  return { primero: id, segundo: segundo || "" };
}

// ── En el PDF, en puntos ──
// La caja de cada logo es la del logo solo: agregar el segundo no achica el primero.
const CAJA_PDF = { ancho: 140, alto: 50 };
/** Entre cada logo y la raya del medio. */
export const AIRE_DE_LA_RAYA = 12;
/** Entre el segundo logo y el texto del membrete, que va contra el margen derecho. */
const AIRE_DEL_TEXTO = 18;
/** Si el texto es larguísimo, los logos se achican hasta acá y no más. */
const ACHIQUE_MINIMO = 0.5;

/**
 * Dónde va cada logo cuando son dos: uno al lado del otro, centrados a la
 * misma altura, con una raya fina en el medio.
 *
 * @param logos       [{ width, height }, { width, height }]
 * @param izquierda   el margen de la hoja
 * @param arriba      dónde empieza el membrete
 * @param ancho       de margen a margen
 * @param anchoTexto  lo que ocupa el texto del membrete (0 si no hay)
 * @returns { piezas: [{ x, y, w, h }, { x, y, w, h }], raya: { x, desde, hasta }, alto }
 */
export function dosLogosEnElPdf(logos, { izquierda, arriba, ancho, anchoTexto = 0 }) {
  const enCaja = logos.map(l => {
    const e = Math.min(CAJA_PDF.ancho / l.width, CAJA_PDF.alto / l.height);
    return { w: l.width * e, h: l.height * e };
  });
  const medio = 2 * AIRE_DE_LA_RAYA;
  const libre = ancho - (anchoTexto > 0 ? anchoTexto + AIRE_DEL_TEXTO : 0);
  const suma = enCaja[0].w + enCaja[1].w;
  const f = suma + medio > libre ? Math.max(ACHIQUE_MINIMO, (libre - medio) / suma) : 1;
  const m = enCaja.map(c => ({ w: c.w * f, h: c.h * f }));
  const alto = Math.max(m[0].h, m[1].h);
  const xRaya = izquierda + m[0].w + AIRE_DE_LA_RAYA;
  return {
    piezas: [
      { x: izquierda, y: arriba + (alto - m[0].h) / 2, ...m[0] },
      { x: xRaya + AIRE_DE_LA_RAYA, y: arriba + (alto - m[1].h) / 2, ...m[1] },
    ],
    raya: { x: xRaya, desde: arriba, hasta: arriba + alto },
    alto,
  };
}

// ── En el Excel ──
// Las imágenes se anclan a una celda, con lo que se corren adentro de ella. La
// medida es el EMU: 9.525 por pixel, 12.700 por punto. Estos números repiten
// los de documentoPresupuesto.js (columna A de ancho 7, filas del membrete de
// 16 puntos, logo solo en { col: 0.15, row: 0.4 }): si cambian allá, cambian acá.
const EMU = 9525;
const CAJA_EXCEL = { ancho: 190, alto: 60 };
const ANCHO_DE_A = 49 * EMU;          // un ancho 7 son 49 pixeles en Excel
const ALTO_DE_FILA = 16 * 12700;
const DONDE_EMPIEZA = { x: 10500, y: 72000 };
/** Pixeles entre los dos logos. En el Excel no hay raya: son imágenes sueltas. */
export const AIRE_EN_EL_EXCEL = 28;

// Un corrimiento más grande que su celda no vale: se pasa a la celda que toca.
const ancla = (x, y) => {
  const enB = x >= ANCHO_DE_A;
  return { nativeCol: enB ? 1 : 0, nativeColOff: enB ? x - ANCHO_DE_A : x, nativeRow: Math.floor(y / ALTO_DE_FILA), nativeRowOff: y % ALTO_DE_FILA };
};

/**
 * Lo mismo en el Excel: el primero donde va siempre, el segundo después, y los
 * dos centrados a la misma altura. Devuelve, por logo, lo que pide
 * `ws.addImage`: { tl, ext }.
 */
export function dosLogosEnElExcel(logos) {
  const m = logos.map(l => {
    const e = Math.min(CAJA_EXCEL.ancho / l.width, CAJA_EXCEL.alto / l.height);
    return { width: l.width * e, height: l.height * e };
  });
  const alto = Math.max(m[0].height, m[1].height);
  const y = k => DONDE_EMPIEZA.y + Math.round(((alto - m[k].height) / 2) * EMU);
  const x2 = DONDE_EMPIEZA.x + Math.round((m[0].width + AIRE_EN_EL_EXCEL) * EMU);
  return [
    { tl: ancla(DONDE_EMPIEZA.x, y(0)), ext: m[0] },
    { tl: ancla(x2, y(1)), ext: m[1] },
  ];
}
