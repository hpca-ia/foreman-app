// EL EXCEL QUE EXPORTA FOREMAN, LEÍDO POR FOREMAN.
//
// Hernán, 29/12/2026: exportó un presupuesto a Excel, lo modificó y lo volvió
// a subir con «Actualizar desde Excel». Salieron once avisos de sumas que no
// daban y todos los rubros como nuevos: «es el mismo presupuesto exportado
// por ti a Excel... es la misma info». Y pidió que lo que FOREMAN exporta y
// lo que FOREMAN lee no se confundan.
//
// El lector de siempre (controlObra/leerPresupuesto.js) adivina la forma de un
// Excel ajeno. La de éste no hay que adivinarla: la escribe excelPresupuesto()
// (documentoPresupuesto.js), y acá se lee renglón por renglón como allá se
// escribe. SI CAMBIA UNO, CAMBIA EL OTRO: pruebas/leerExcelDeForeman.test.mjs
// lee una hoja que escribió el exportador de verdad y vigila en su código lo
// que acá se da por hecho.
//
// Lo que el lector de siempre entendía mal de este formato:
//   · un rubro que NO COTIZA y no tiene unidad pasaba por título, y su nombre
//     quedaba delante de todos los capítulos siguientes;
//   · un capítulo con EXTRAS «no sumaba»: su fila suma lo pedido, y los extras
//     tienen la suya;
//   · un capítulo con la palabra «total» en el nombre pasaba por el TOTAL;
//   · el resumen de arriba y el cuadro «RUBROS QUE NO SE COTIZAN» del pie.
//
// CÓMO ES LA HOJA, de arriba abajo:
//   membrete y datos · RESUMEN GENERAL (si se pidió) · los títulos
//   «N° | Descripción | Unidad | Cantidad | P. unitario | Total» ·
//   [banda con el nombre de la hoja del Excel original] ·
//   capítulo (N° entero, nombre, suma) · [subcapítulo (4.1, nombre, suma)] ·
//   rubro (N°, descripción, unidad, cantidad, precio, total | «NO COTIZA») ·
//   [«EXTRAS» y sus rubros] · [«SUBTOTAL <hoja>»] ·
//   [RUBROS QUE NO SE COTIZAN] · el pie: una etiqueta sola y su monto ·
//   [EXTRAS OPCIONALES: otra vez capítulos, rubros y su pie] ·
//   NOTAS Y CONDICIONES, firmas.

import { numeroDeCelda } from "../lectura/celdas.js";
import { SEPARADOR_BLOQUE } from "./estructura.js";

const texto = v => String(v ?? "").trim();
const llano = s => texto(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
/** ¿La celda trae un número? Un texto («NO COTIZA», «glb») no; vacía tampoco. */
const dice = v => (typeof v === "number" ? Number.isFinite(v) : /^[\s$]*-?[\d.,]+\s*$/.test(texto(v)) && /\d/.test(texto(v)));
const num = v => (dice(v) ? Number(numeroDeCelda(v)) || 0 : 0);
const esEntero = v => /^\d+$/.test(texto(v));

const TITULOS = ["n", "descripcion", "unidad", "cantidad", "p unitario", "total"];
const NO_COTIZA = /\bno\s+(se\s+)?cotiza/i;
// Lo que excelPresupuesto() le pega a la descripción: la marca de lo que va en
// efectivo y, en otra línea, la nota del rubro.
const MARCA_DE_PAGO = /\s*\((?:en efectivo|[\d.,]+\s*% en efectivo)\)\s*$/i;
const NOTA = /\r?\n\s*⚠\s*/;

/** La fila de los títulos del detalle, o -1. */
export function filaDelDetalle(filas = []) {
  for (let k = 0; k < filas.length; k++) {
    const f = filas[k] || [];
    if (TITULOS.every((t, i) => llano(f[i]) === t)) return k;
  }
  return -1;
}

/**
 * Una línea del pie: A y B vacías, una etiqueta sola y, a su derecha, el
 * monto. `sinIva`: el monto está en la columna del total sin IVA (la F). Con
 * el IVA en cada rubro el pie va debajo de la columna «Total con IVA», y ese
 * número no se compara con la suma de los rubros, que es sin IVA.
 */
function delPie(f) {
  if (texto(f[0]) || texto(f[1])) return null;
  const i = f.findIndex((c, k) => k >= 2 && texto(c) && !dice(c));
  if (i < 0) return null;
  let col = -1, numeros = 0;
  f.forEach((c, k) => { if (k > i && dice(c)) { col = k; numeros++; } });
  // El pie trae la etiqueta y UN monto. Con cantidad, precio y total a la
  // derecha es un rubro al que le faltan el número y la descripción: tomarlo
  // por el pie cortaba ahí la lectura, y todo lo de abajo se perdía callado.
  if (numeros > 1) return null;
  return { etiqueta: texto(f[i]), monto: col < 0 ? null : num(f[col]), sinIva: col === 5 };
}

/**
 * ¿Esta hoja es un presupuesto exportado por FOREMAN? Los seis títulos del
 * detalle, en su lugar, y más abajo la línea «Subtotal» del pie, que la
 * escribe siempre. Con los títulos solos no alcanza: cualquier planilla puede
 * llamar así a sus columnas.
 */
export function esExcelDeForeman(filas = []) {
  const k = filaDelDetalle(filas);
  if (k < 0) return false;
  return filas.slice(k + 1).some(f => llano(delPie(f || [])?.etiqueta) === "subtotal");
}

/** La descripción como está en FOREMAN: sin la marca del pago y sin la nota. */
export function descripcionYNota(celda) {
  const [primera, ...resto] = String(celda ?? "").split(NOTA);
  return { descripcion: primera.replace(MARCA_DE_PAGO, "").trim(), nota: resto.join(" ").trim() };
}

/**
 * Lee una hoja exportada por FOREMAN.
 *
 * @param filas  la hoja como la da XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: "" })
 * @returns lo mismo que interpretarPresupuesto(), para que siga el camino de
 *   siempre (renglonesDeLaLectura, compararConElPresupuesto), y además:
 *   deForeman: true
 *   conOpcionales   si la hoja trae el cuadro de los extras opcionales
 *   notas           [{ texto, filas }] lo que conviene saber y no frena nada
 *   cada rubro: noCotiza (sale sin precio a propósito: su celda no dice
 *   nada), sinPrecio (la celda del precio vacía: vale 0), extra, opcional,
 *   subcapitulo
 */
export function leerExcelDeForeman(filas = [], { hoja = null } = {}) {
  const inicio = filaDelDetalle(filas);
  const rubros = [], capitulos = [], pie = [], noMultiplican = [], sinDescripcion = [];
  if (inicio < 0) return { deForeman: true, rubros, cargos: [], capitulos: [], advertencias: [], notas: [], descuadres: [], omitidas: [], sinDescripcion };

  let fase = "cuadro";      // cuadro | pie
  let bloque = null, cap = null, sub = null, enExtras = false, opcionales = false, conOpcionales = false;
  const abrir = (nombre, codigo, declarado, fila) => {
    cap = { nombre: bloque ? `${bloque}${SEPARADOR_BLOQUE}${nombre}` : nombre, nombreSolo: nombre, codigo, declarado, fila, rubros: 0, suma: 0, sumaExtras: 0, opcional: opcionales };
    capitulos.push(cap);
    sub = null; enExtras = false;
  };

  for (let k = inicio + 1; k < filas.length; k++) {
    const f = filas[k] || [];
    const A = texto(f[0]), B = texto(f[1]);
    const a = llano(A);
    if (a === "notas y condiciones") break;
    // Los extras opcionales: debajo del total, otra vez capítulos y rubros.
    if (a.startsWith("extras opcionales") && !B) { fase = "cuadro"; opcionales = true; conOpcionales = true; bloque = null; cap = null; sub = null; enExtras = false; continue; }
    if (a === "rubros que no se cotizan") { fase = "pie"; continue; }
    const linea = delPie(f);
    if (linea) { fase = "pie"; pie.push({ ...linea, fila: k, opcionales }); continue; }
    if (fase === "pie") continue;

    const sinMedida = !texto(f[2]) && !texto(f[3]) && !texto(f[4]);
    const noCotiza = NO_COTIZA.test(texto(f[5]));
    // La banda con el nombre de la hoja del Excel original: una celda sola.
    // «OTROS» es la de los capítulos que no tienen hoja: su nombre va solo.
    if (A && !B && sinMedida && !texto(f[5])) { if (!esEntero(A)) { bloque = a === "otros" ? null : A; cap = null; sub = null; enExtras = false; } continue; }
    if (!B) {
      // CANTIDAD O PRECIO, Y LA DESCRIPCIÓN VACÍA. No se puede leer como rubro,
      // pero callarlo es perderlo: se avisa cuál es (Hernán, 29/12/2026: «no
      // ingresó los rubros nuevos, es decir, no lo leyó bien»).
      if (dice(f[3]) || dice(f[4])) sinDescripcion.push({ fila: k, texto: A ? `N° ${A}` : (cap ? `sin número, en ${cap.nombreSolo}` : "sin número") });
      continue;
    }
    // «SUBTOTAL CASA PRINCIPAL» cierra esa hoja.
    if (!A && sinMedida && /^subtotal\b/.test(llano(B))) { bloque = null; cap = null; sub = null; enExtras = false; continue; }
    // Los extras del capítulo: su título, con su suma, y debajo sus rubros.
    if (!A && sinMedida && llano(B) === "extras" && cap) { enExtras = true; sub = null; continue; }
    // Un título: el capítulo lleva un número entero, o ninguno si se lo
    // escribió a mano en el Excel; el subcapítulo, el suyo (4.1).
    if (sinMedida && !noCotiza) {
      if (esEntero(A) || !A || !cap) abrir(B, A, dice(f[5]) ? num(f[5]) : null, k);
      else { sub = B; enExtras = false; }
      continue;
    }

    // Un rubro.
    if (!cap) abrir("SIN CAPÍTULO", "", null, k);
    const { descripcion, nota } = descripcionYNota(f[1]);
    if (!descripcion) continue;
    const cantidad = num(f[3]);
    const sinPrecio = !dice(f[4]);
    const precio = sinPrecio ? 0 : num(f[4]);
    const total = r2(cantidad * precio);
    // Lo que escribió el Excel en el total, si no es la cuenta: se avisa.
    if (dice(f[5]) && !sinPrecio && Math.abs(num(f[5]) - total) > 0.02) noMultiplican.push({ fila: k, texto: descripcion });
    cap.rubros++;
    if (enExtras) cap.sumaExtras += total; else cap.suma += total;
    rubros.push({
      capitulo: cap.nombre, codigo: A, descripcion, unidad: texto(f[2]), cantidad, precio_unitario: precio, total, fila: k,
      ...(hoja ? { hoja } : {}),
      ...(sub ? { subcapitulo: sub } : {}),
      ...(enExtras ? { extra: true } : {}),
      ...(opcionales ? { opcional: true } : {}),
      ...(noCotiza ? { noCotiza: true } : {}),
      ...(sinPrecio ? { sinPrecio: true } : {}),
      ...(sinPrecio && !noCotiza ? { pendiente: true } : {}),
      ...(nota ? { nota } : {}),
    });
  }

  const suma = r2(rubros.filter(x => !x.opcional).reduce((t, x) => t + x.total, 0));
  const dicho = etiqueta => pie.find(p => !p.opcionales && p.sinIva && llano(p.etiqueta) === etiqueta && p.monto != null)?.monto ?? null;
  const subtotalExcel = dicho("subtotal");
  const totalExcel = dicho("total");

  // LO QUE CONVIENE SABER Y NO FRENA NADA. Al presupuesto entran los rubros, y
  // FOREMAN suma: un subtotal del Excel que no da es una fórmula que quedó
  // corta al agregar o borrar filas, no un rubro mal leído.
  const notas = [];
  if (sinDescripcion.length) notas.push({
    texto: sinDescripcion.length === 1
      ? "Hay 1 renglón con cantidad o precio y la descripción vacía: NO se leyó. Para que entre, escribile la descripción en el Excel y volvé a subirlo."
      : `Hay ${sinDescripcion.length} renglones con cantidad o precio y la descripción vacía: NO se leyeron. Para que entren, escribiles la descripción en el Excel y volvé a subirlo.`,
    filas: sinDescripcion.slice(0, 8) });
  if (noMultiplican.length) notas.push({
    texto: `En ${noMultiplican.length} ${noMultiplican.length === 1 ? "renglón" : "renglones"} el total escrito en el Excel no es cantidad × precio. FOREMAN toma cantidad × precio.`,
    filas: noMultiplican.slice(0, 4) });
  const cortos = capitulos.filter(c => c.rubros && c.declarado != null && Math.abs(c.declarado - r2(c.suma)) > 1);
  if (cortos.length || (subtotalExcel != null && Math.abs(subtotalExcel - suma) > 1)) notas.push({
    texto: "En el Excel hay sumas que ya no coinciden con sus renglones: pasa al mover, agregar o borrar filas, porque la fórmula no las sigue. No hace falta corregirlo: FOREMAN suma los rubros.",
    filas: cortos.slice(0, 4).map(c => ({ fila: c.fila, texto: c.nombreSolo })) });

  const conRubros = capitulos.filter(c => c.rubros);
  return {
    deForeman: true, conOpcionales,
    mapa: { fila_encabezado: inicio, col_item: 0, col_descripcion: 1, col_unidad: 2, col_cantidad: 3, col_precio: 4, col_total: 5, col_capitulo: null },
    rubros, cargos: [], omitidas: [], capitulos: conRubros, descuadres: [], advertencias: [], notas, sinDescripcion,
    ivaPorFila: null, ivaEnFilas: null, baseSinIva: null,
    subtotalExcel, totalExcel, ivaExcel: null, sumaRubros: suma, sumaCargos: 0,
    hojas: [{ nombre: hoja || "", rubros: rubros.length, total: suma, declarado: subtotalExcel }],
  };
}
