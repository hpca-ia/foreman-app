// LAS VERSIONES DE UN EXCEL QUE ALIMENTA UN PRESUPUESTO.
//
// Hernán, 28/11/2026: «Me prepararon un presupuesto en Excel... es parte de la
// construcción de un presupuesto... eventualmente me van a actualizar el
// mismo. Quiero poder hacer que vuelva a leer otra versión y se actualicen
// rubros, cantidades y precios e ingresen nuevos rubros... verificar
// diferencias, aceptarlas y así ir construyendo el presupuesto».
//
// Lo que definió él sobre la maqueta:
//   · sirve para cualquier presupuesto («indistinto»);
//   · si un rubro se cambió en FOREMAN y el Excel trae otro valor, se ven los
//     dos, y siempre queda una nota debajo del rubro de cuál se eligió.
//   · El Excel trae costo o precio final: se pregunta con la primera versión y
//     las siguientes lo recuerdan (propuesto el 28/11 y aceptado con «dale»).
//
// Acá no se lee ni se escribe la base: se decide qué cambia. Leer el Excel es
// del lector de siempre (leerPresupuesto.js); escribir, de la pantalla.
//
// CÓMO SE RECONOCE UN RUBRO ENTRE VERSIONES. Por su capítulo y su descripción,
// y nunca por su número: entre una versión y otra se renumeran. En los Excel
// de Casa Machala, 247 de 282 rubros cambiaron de número del 20 al 21 de
// octubre. Si la misma descripción se repite en un capítulo, cuenta el orden.
//
// LO QUE SE RECUERDA DE CADA RUBRO (migración 205):
//   fuente_id       de qué Excel vino
//   fuente_llave    capítulo | descripción | vez, como se reconoce
//   fuente_valores  lo último que dijo el Excel de él, se haya aceptado o no
//   fuente_nota     cuál se eligió cuando el Excel y FOREMAN no coincidían
//
// Con fuente_valores se sabe qué cambió el Excel y qué se cambió a mano: si el
// Excel dice lo mismo que la vez pasada, no hay nada que preguntar aunque en
// FOREMAN diga otra cosa. Y lo que se dijo que no, no se vuelve a preguntar
// mientras el Excel lo traiga igual.

import { normalizarUnidad, etiquetaUnidad } from "../../lib/unidades.js";
import { alCambiarElPrecio } from "./precioYUtilidad.js";
import { nombresOpcionales } from "./opcionales.js";

/** El capítulo de los cargos del pie (imprevistos, honorarios), el mismo de «Desde Excel». */
export const CAP_CARGOS = "HONORARIOS Y CARGOS";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const texto = v => String(v ?? "").trim();
const llano = s => texto(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const unidadDe = u => normalizarUnidad(u).canon || texto(u);
const plata = v => n(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cant = v => n(v).toLocaleString("es-EC", { maximumFractionDigits: 4 });

const base = (capitulo, descripcion) => `${llano(capitulo)}|${llano(descripcion)}`;

/**
 * Los renglones del Excel como los va a tener el presupuesto: sin IVA, como
 * «Desde Excel». Cada uno con su llave.
 *
 * @param r     lo que devuelve interpretarPresupuesto / interpretarVariasHojas
 * @param hojas los nombres de las hojas del libro: al pie de una hoja suele
 *              haber un cuadro con el total de cada una («CASA PRINCIPAL
 *              7.763.442,49», «WELLNESS 596.180,16»), y el lector lo toma por
 *              cargos. No son plata de esta obra: son las otras hojas.
 */
export function renglonesDeLaLectura(r, { hojas = [] } = {}) {
  const iva = r?.ivaPorFila != null ? n(r.ivaPorFila) : null;
  const f = iva != null ? 1 + iva / 100 : 1;
  const sonHojas = new Set(hojas.map(llano).filter(Boolean));
  const lineas = [];
  for (const x of r?.rubros || []) {
    if (!texto(x.descripcion)) continue;
    // El lector deja el precio sin IVA; el total puede traerlo.
    const precio = n(x.precio_unitario);
    const cantidad = n(x.cantidad);
    lineas.push({
      capitulo: texto(x.capitulo) || "SIN CAPÍTULO", descripcion: texto(x.descripcion), unidad: unidadDe(x.unidad),
      cantidad, precio, total: cantidad > 0 && precio > 0 ? r2(cantidad * precio) : r2(n(x.total) / f),
      hoja: x.hoja || null, fila: x.fila ?? null, codigo: texto(x.codigo), pendiente: !!x.pendiente,
      nota: texto(x.nota) || null, extra: !!x.extra,
      // Del Excel que exporta FOREMAN (leerExcelDeForeman.js): el rubro que
      // NO COTIZA sale sin precio a propósito, y su celda no dice nada.
      ...(x.noCotiza ? { noCotiza: true } : {}),
      ...(x.subcapitulo && !x.extra ? { subcapitulo: texto(x.subcapitulo) } : {}),
    });
  }
  for (const c of r?.cargos || []) {
    if (!texto(c.descripcion) || sonHojas.has(llano(c.descripcion))) continue;
    const t = r2(n(c.total) / f);
    lineas.push({ capitulo: CAP_CARGOS, descripcion: texto(c.descripcion), unidad: "glb", cantidad: 1, precio: t, total: t,
      hoja: c.hoja || null, fila: c.fila ?? null, codigo: "", cargo: true });
  }
  const vistos = new Map();
  return lineas.map(l => {
    const b = base(l.capitulo, l.descripcion);
    const k = (vistos.get(b) || 0) + 1;
    vistos.set(b, k);
    return { ...l, llave: `${b}|${k}` };
  });
}

/** El precio que se compara: el costo si el Excel trae costo, el precio final si no. */
export const precioEnForeman = (item, trae) =>
  (trae === "costo" ? (n(item?.precio_base) > 0 ? n(item.precio_base) : n(item?.precio_unitario)) : n(item?.precio_unitario));

const igual = (campo, a, b) => (campo === "unidad" || campo === "capitulo" ? llano(a) === llano(b) : r2(a) === r2(b));
const vacio = (campo, v) => (campo === "unidad" || campo === "capitulo" ? !texto(v) : !n(v));

/** Los valores del Excel que se recuerdan con el rubro. */
const valoresDe = l => ({ capitulo: l.capitulo, descripcion: l.descripcion, unidad: l.unidad, cantidad: r2(l.cantidad), precio: r2(l.precio) });

/**
 * QUÉ CAMBIA, comparando el Excel con el presupuesto.
 *
 * @param items      los rubros del presupuesto
 * @param fuenteId   el Excel del que es esta versión, o null si es el primero
 * @param lineas     renglonesDeLaLectura()
 * @param trae       "costo" | "final"
 * @param yaNo       lo que se dijo que no en versiones anteriores de este Excel: [{ llave, valores }]
 * @param deForeman  el Excel lo exportó FOREMAN de este presupuesto (Hernán,
 *                   29/12/2026: «es el mismo presupuesto exportado por ti a
 *                   Excel»). Va por compararConElDeForeman: no es la versión de
 *                   un Excel ajeno, es el presupuesto mismo, ida y vuelta.
 * @param conOpcionales  si el Excel trae el cuadro de los extras opcionales. Al
 *                   exportar se elige si salen: si no salieron, no «faltan».
 * @param capitulos  los capítulos del presupuesto, que dicen cuáles son opcionales
 * @returns { filas, iguales, igualesPorCap, sinTocar, deOtroExcel, yaDijisteQueNo }
 *   cada fila: { tipo: "cambia" | "nuevo" | "quitado" | "falta" | "igual", linea?, item?, campos?, ligar?, mover? }
 *   cada campo: { campo, foreman, excel, choque }
 *   `ligar`: el rubro todavía no es de este Excel y se reconoce ahora.
 */
export function compararConElPresupuesto({ items = [], fuenteId = null, lineas = [], trae = "final", yaNo = [], deForeman = false, conOpcionales = true, capitulos = [] } = {}) {
  if (deForeman) return compararConElDeForeman({ items, lineas, conOpcionales, capitulos });
  const deEste = fuenteId == null ? [] : items.filter(i => i.fuente_id != null && String(i.fuente_id) === String(fuenteId));
  const libres = items.filter(i => i.fuente_id == null);
  const deOtroExcel = items.length - deEste.length - libres.length;

  // La llave de los rubros que no son de ningún Excel, en el orden en que están.
  const ordenados = [...libres].sort((a, b) => n(a.orden) - n(b.orden));
  const vistos = new Map();
  const llaveLibre = new Map();
  for (const i of ordenados) {
    const b = base(i.capitulo, i.descripcion);
    const k = (vistos.get(b) || 0) + 1;
    vistos.set(b, k);
    llaveLibre.set(`${b}|${k}`, i);
  }
  const porLlave = new Map(deEste.map(i => [texto(i.fuente_llave), i]));

  const usados = new Set();
  const pares = new Map();   // índice de línea → { item, ligar, mover }
  // 1. Los de este Excel, por su llave.
  lineas.forEach((l, k) => {
    const i = porLlave.get(l.llave);
    if (i && !usados.has(i.id)) { usados.add(i.id); pares.set(k, { item: i, ligar: false, mover: false }); }
  });
  // 2. Los que todavía no son de ningún Excel, por capítulo y descripción.
  lineas.forEach((l, k) => {
    if (pares.has(k)) return;
    const i = llaveLibre.get(l.llave);
    if (i && !usados.has(i.id)) { usados.add(i.id); pares.set(k, { item: i, ligar: true, mover: false }); }
  });
  // 3. Uno de este Excel que pasó a otro capítulo: la misma descripción, en otro lado.
  lineas.forEach((l, k) => {
    if (pares.has(k)) return;
    const d = llano(l.descripcion);
    const i = deEste.find(x => !usados.has(x.id) && llano(x.fuente_valores?.descripcion ?? x.descripcion) === d);
    if (i) { usados.add(i.id); pares.set(k, { item: i, ligar: false, mover: true }); }
  });

  const dichoQueNo = new Map(yaNo.map(x => [x.llave, x.valores]));
  const filas = [];
  let iguales = 0, yaDijisteQueNo = 0;
  const igualesPorCap = {};
  lineas.forEach((l, k) => {
    const par = pares.get(k);
    if (!par) {
      const antes = dichoQueNo.get(l.llave);
      if (antes && ["cantidad", "precio", "unidad"].every(c => igual(c, antes[c], valoresDe(l)[c]))) { yaDijisteQueNo++; return; }
      filas.push({ tipo: "nuevo", linea: l });
      return;
    }
    const { item, ligar, mover } = par;
    const previo = item.fuente_valores || null;
    const enForeman = { cantidad: n(item.cantidad), precio: precioEnForeman(item, trae), unidad: texto(item.unidad), capitulo: texto(item.capitulo) };
    const campos = [];
    for (const campo of ["cantidad", "precio", "unidad", ...(mover ? ["capitulo"] : [])]) {
      if (campo === "precio" && l.noCotiza) continue;
      const excel = campo === "unidad" ? l.unidad : campo === "capitulo" ? l.capitulo : r2(l[campo]);
      const foreman = enForeman[campo];
      if (igual(campo, excel, foreman)) continue;
      if (previo && previo[campo] !== undefined) {
        // El Excel dice lo mismo que la vez pasada: lo que haya en FOREMAN se
        // puso a mano, o ya se dijo que no. No hay nada que preguntar.
        if (igual(campo, excel, previo[campo])) continue;
        campos.push({ campo, foreman, excel, choque: !igual(campo, foreman, previo[campo]) });
      } else {
        // La primera vez: si en FOREMAN está vacío, el Excel lo llena; si ya
        // tenía otra cosa, se ven los dos.
        campos.push({ campo, foreman, excel, choque: campo !== "capitulo" && !vacio(campo, foreman) });
      }
    }
    if (campos.length) filas.push({ tipo: "cambia", linea: l, item, campos, ligar, mover });
    else {
      iguales++;
      igualesPorCap[l.capitulo] = (igualesPorCap[l.capitulo] || 0) + 1;
      // Igual, pero hay que recordarlo con lo que dijo el Excel esta vez.
      filas.push({ tipo: "igual", linea: l, item, ligar });
    }
  });
  for (const i of deEste) if (!usados.has(i.id)) filas.push({ tipo: "quitado", item: i });
  const sinTocar = libres.filter(i => !usados.has(i.id)).length;
  return { filas, iguales, igualesPorCap, sinTocar, deOtroExcel, yaDijisteQueNo };
}

/**
 * EL EXCEL QUE EXPORTÓ FOREMAN, contra el presupuesto como está ahora.
 *
 * No es la versión nueva de un Excel ajeno: es el presupuesto mismo, que salió
 * a Excel, se modificó ahí y vuelve. Por eso:
 *   · se compara con TODOS los rubros, vengan del Excel que vengan, por su
 *     capítulo y su descripción de ahora (el Excel salió con esos);
 *   · NADA SE LIGA a este archivo. Ligado, un rubro renombrado después en
 *     FOREMAN volvería en el Excel siguiente como «nuevo», y el de siempre como
 *     «ya no viene», marcado para quitar: se borraría y se crearía otro,
 *     perdiendo lo que cuelga de él;
 *   · lo distinto es lo que se cambió en el Excel, no un choque entre dos
 *     fuentes: se propone lo del Excel y no deja nota;
 *   · el que NO COTIZA no compara el precio: su celda sale vacía a propósito;
 *   · los rubros que no están en el Excel se muestran (tipo "falta"), SIN
 *     marcar: se borraron en el Excel o se agregaron en FOREMAN después de
 *     exportar, y eso no se puede saber. Se quitan solo si se los marca. Los de
 *     un capítulo opcional no «faltan» si el Excel salió sin los opcionales.
 */
function compararConElDeForeman({ items = [], lineas = [], conOpcionales = true, capitulos = [] } = {}) {
  const ordenados = [...items].sort((a, b) => n(a.orden) - n(b.orden));
  const vistos = new Map(), porLlave = new Map();
  for (const i of ordenados) {
    const b = base(i.capitulo, i.descripcion);
    const k = (vistos.get(b) || 0) + 1;
    vistos.set(b, k);
    porLlave.set(`${b}|${k}`, i);
  }
  const usados = new Set(), filas = [], igualesPorCap = {};
  let iguales = 0;
  for (const l of lineas) {
    const item = porLlave.get(l.llave);
    if (!item || usados.has(item.id)) { filas.push({ tipo: "nuevo", linea: l }); continue; }
    usados.add(item.id);
    const enForeman = { cantidad: n(item.cantidad), precio: n(item.precio_unitario), unidad: texto(item.unidad) };
    const campos = [];
    for (const campo of ["cantidad", "precio", "unidad"]) {
      if (campo === "precio" && l.noCotiza) continue;
      const excel = campo === "unidad" ? l.unidad : r2(l[campo]);
      if (!igual(campo, excel, enForeman[campo])) campos.push({ campo, foreman: enForeman[campo], excel, choque: false });
    }
    if (campos.length) filas.push({ tipo: "cambia", linea: l, item, campos, ligar: false, mover: false });
    else {
      iguales++;
      igualesPorCap[l.capitulo] = (igualesPorCap[l.capitulo] || 0) + 1;
      filas.push({ tipo: "igual", linea: l, item, ligar: false });
    }
  }
  const sueltos = ordenados.filter(i => !usados.has(i.id));
  const opcionales = nombresOpcionales(capitulos);
  const faltan = sueltos.filter(i => conOpcionales || !opcionales.has(i.capitulo));
  for (const i of faltan) filas.push({ tipo: "falta", item: i });
  return { filas, iguales, igualesPorCap, sinTocar: sueltos.length - faltan.length, deOtroExcel: 0, yaDijisteQueNo: 0 };
}

/**
 * Lo que se elige de entrada: lo del Excel, salvo donde choca con lo de
 * FOREMAN. Lo que está en el presupuesto y no en el Excel de FOREMAN ("falta")
 * va sin marcar: quitarlo se decide a propósito.
 */
export function eleccionesDeEntrada(filas = []) {
  return filas.map(f => ({
    si: f.tipo !== "igual" && f.tipo !== "falta",
    campos: Object.fromEntries((f.campos || []).filter(c => c.choque).map(c => [c.campo, "foreman"])),
  }));
}

/** Lo que queda de un rubro con lo elegido. */
function queda(f, e, trae) {
  const actual = { cantidad: n(f.item.cantidad), precio: precioEnForeman(f.item, trae), unidad: texto(f.item.unidad), capitulo: texto(f.item.capitulo) };
  const toma = {};
  for (const c of f.campos || []) {
    const delExcel = c.choque ? e?.campos?.[c.campo] === "excel" : !!e?.si;
    if (delExcel) toma[c.campo] = c.excel;
  }
  return { ...actual, ...toma, toma };
}

/** El precio final y el total, con el costo o con el precio final. */
function precioYTotal(item, cantidad, precio, trae) {
  if (trae === "costo") {
    const u = n(item?.utilidad_pct);
    const pu = r2(precio * (1 + u / 100));
    return { precio_base: r2(precio), precio_unitario: pu, total: r2(cantidad * pu) };
  }
  const pu = r2(precio);
  // Si el precio no cambió (cambió solo la cantidad), ni la base ni la utilidad
  // se tocan. Y un rubro sin base sigue sin base: el Excel no dice cuánto cuesta.
  if (pu === r2(item?.precio_unitario) || !(n(item?.precio_base) > 0)) return { precio_unitario: pu, total: r2(cantidad * pu) };
  // Como al escribir el precio final a mano: es un ajuste de precio, no una
  // utilidad (precioYUtilidad.js). La base se mueve con el precio.
  return { ...alCambiarElPrecio(item, pu), total: r2(cantidad * pu) };
}

/** Cuánto suman los rubros, antes y con lo elegido. */
export function efectoEnPlata(filas = [], elecciones = [], trae = "final", items = []) {
  const antes = r2(items.reduce((t, i) => t + n(i.total), 0));
  let mueve = 0;
  filas.forEach((f, k) => {
    const e = elecciones[k];
    if (f.tipo === "nuevo") { if (e?.si) mueve += f.linea.total; return; }
    if (f.tipo === "quitado" || f.tipo === "falta") { if (e?.si) mueve -= n(f.item.total); return; }
    if (f.tipo !== "cambia") return;
    const q = queda(f, e, trae);
    if (!Object.keys(q.toma).length) return;
    mueve += precioYTotal(f.item, q.cantidad, q.precio, trae).total - n(f.item.total);
  });
  return { antes, mueve: r2(mueve), despues: r2(antes + mueve) };
}

/** Cuánto mueve un renglón con lo elegido en él. */
export const efectoDeLaFila = (f, e, trae = "final") => efectoEnPlata([f], [e], trae, []).mueve;

/** ¿Este renglón cambia algo con lo elegido? */
export function entraAlgo(f, e) {
  if (f.tipo === "igual") return false;
  if (f.tipo !== "cambia") return !!e?.si;
  return (f.campos || []).some(c => (c.choque ? e?.campos?.[c.campo] === "excel" : !!e?.si));
}

const nombreCampo = { cantidad: "la cantidad", precio: "el precio", unidad: "la unidad", capitulo: "el capítulo" };
const mostrar = (campo, v) => (campo === "precio" ? `$${plata(v)}` : campo === "cantidad" ? cant(v) : campo === "unidad" ? etiquetaUnidad(v) : texto(v));

/**
 * LA NOTA DE CUÁL SE ELIGIÓ, debajo del rubro (Hernán: «siempre con una nota
 * de cuál se eligió abajo del rubro»). Solo donde el Excel y FOREMAN no
 * coincidían: lo demás es el Excel, que es lo que se esperaba.
 */
export function notaDeLaEleccion(f, e, etiqueta) {
  const choques = (f.campos || []).filter(c => c.choque);
  if (!choques.length) return null;
  const partes = choques.map(c => (e?.campos?.[c.campo] === "excel"
    ? `quedó ${nombreCampo[c.campo]} del Excel, ${mostrar(c.campo, c.excel)}; en FOREMAN era ${mostrar(c.campo, c.foreman)}`
    : `quedó ${nombreCampo[c.campo]} de FOREMAN, ${mostrar(c.campo, c.foreman)}; el Excel decía ${mostrar(c.campo, c.excel)}`));
  return `${etiqueta}: ${partes.join(" · ")}.`;
}

/**
 * LO QUE HAY QUE ESCRIBIR. Sin tocar la base: la pantalla lo escribe.
 *
 * @returns {
 *   actualizar: [{ id, campos }]       rubros que ya están
 *   entran:     [{ capitulo, campos }] rubros nuevos, al final de su capítulo
 *   quitar:     [id]
 *   noAceptados:[{ llave, valores }]   nuevos que se dijo que no, para no volver a preguntarlos
 *   resumen
 * }
 * @param sinLigar  el Excel lo exportó FOREMAN: los rubros no quedan ligados a
 *                  ese archivo (ver compararConElDeForeman) y no se deja nota.
 */
export function planDeLaVersion({ filas = [], elecciones = [], fuenteId, trae = "final", etiqueta = "Versión del Excel", sinLigar = false } = {}) {
  const actualizar = [], entran = [], quitar = [], noAceptados = [];
  // `entran`, `cambiosTomados` y `quitan`: lo que se escribe. `nuevosAfuera` y
  // `cambiosAfuera`: lo que estaba sin marcar y no se escribe. Se dicen los dos
  // al terminar, para que nada quede afuera sin que se sepa.
  const cuenta = { cambian: 0, nuevos: 0, quitados: 0, faltan: 0, iguales: 0, aceptados: 0, noAceptados: 0, choques: 0,
    entran: 0, cambiosTomados: 0, quitan: 0, nuevosAfuera: 0, cambiosAfuera: 0 };
  const ligado = l => (sinLigar ? {} : { fuente_id: fuenteId, fuente_llave: l.llave, fuente_valores: valoresDe(l) });
  filas.forEach((f, k) => {
    const e = elecciones[k] || {};
    if (f.tipo === "igual") {
      cuenta.iguales++;
      if (sinLigar) return;
      const v = valoresDe(f.linea);
      const yaEsta = !f.ligar && texto(f.item.fuente_llave) === f.linea.llave
        && JSON.stringify(f.item.fuente_valores || null) === JSON.stringify(v);
      if (!yaEsta) actualizar.push({ id: f.item.id, campos: ligado(f.linea) });
      return;
    }
    if (f.tipo === "nuevo") {
      cuenta.nuevos++;
      if (!e.si) { cuenta.noAceptados++; cuenta.nuevosAfuera++; noAceptados.push({ llave: f.linea.llave, valores: valoresDe(f.linea) }); return; }
      cuenta.aceptados++; cuenta.entran++;
      const l = f.linea;
      entran.push({
        capitulo: l.capitulo,
        campos: {
          capitulo: l.capitulo, descripcion: l.descripcion, unidad: l.unidad, cantidad: r2(l.cantidad), utilidad_pct: 0,
          ...(trae === "costo" ? { precio_base: r2(l.precio), precio_unitario: r2(l.precio) } : { precio_unitario: r2(l.precio) }),
          total: r2(l.total),
          // TODOS LOS QUE ENTRAN LLEVAN LAS MISMAS COLUMNAS. Se escriben juntos,
          // y a la base una columna que falta en un rubro y está en otro le
          // llega vacía, no con su valor de siempre: «extra» no admite vacío, y
          // con un extra y uno que no lo era la escritura se cortaba a la mitad
          // (Hernán, 29/12/2026: «null value in column "extra"»).
          nota: l.nota || null, extra: !!l.extra,
          ...(sinLigar ? { subcapitulo: l.subcapitulo || null } : {}),
          ...ligado(l),
        },
      });
      return;
    }
    if (f.tipo === "falta") {
      // No está en el Excel que exportó FOREMAN. Se quita solo si se marcó;
      // si no, queda como está, sin ligarlo a nada y sin nota.
      cuenta.faltan++;
      if (e.si) { cuenta.aceptados++; cuenta.quitan++; quitar.push(f.item.id); }
      return;
    }
    if (f.tipo === "quitado") {
      cuenta.quitados++;
      if (e.si) { cuenta.aceptados++; cuenta.quitan++; quitar.push(f.item.id); return; }
      // Se queda: deja de ser del Excel, para que no se vuelva a preguntar.
      cuenta.noAceptados++;
      actualizar.push({ id: f.item.id, campos: { fuente_id: null, fuente_llave: null, fuente_valores: null,
        fuente_nota: `${etiqueta}: ya no venía en el Excel y se dejó.` } });
      return;
    }
    // Cambia.
    cuenta.cambian++;
    const choques = f.campos.filter(c => c.choque).length;
    cuenta.choques += choques;
    const q = queda(f, e, trae);
    const tomados = Object.keys(q.toma);
    if (tomados.length) { cuenta.aceptados++; cuenta.cambiosTomados++; } else { cuenta.noAceptados++; cuenta.cambiosAfuera++; }
    const campos = { ...ligado(f.linea) };
    if ("cantidad" in q.toma || "precio" in q.toma) Object.assign(campos, { cantidad: q.cantidad, ...precioYTotal(f.item, q.cantidad, q.precio, trae) });
    if ("unidad" in q.toma) campos.unidad = q.unidad;
    if ("capitulo" in q.toma) campos.capitulo = q.capitulo;
    const nota = sinLigar ? null : notaDeLaEleccion(f, e, etiqueta);
    if (nota) campos.fuente_nota = nota;
    // Sin ligar y sin tomar nada no hay nada que escribir en ese rubro.
    if (!Object.keys(campos).length) return;
    actualizar.push({ id: f.item.id, campos, mover: "capitulo" in q.toma ? q.capitulo : null });
  });
  return { actualizar, entran, quitar, noAceptados, resumen: cuenta };
}

/**
 * LO QUE ENTRÓ Y LO QUE QUEDÓ AFUERA, dicho entero al terminar (Hernán,
 * 29/12/2026: de 36 rubros nuevos se escribieron 14 y la pantalla dijo solo
 * «Entraron 14 cambios»; de los otros 22 no dijo nada).
 * @returns { entro, afuera }: `afuera` va vacío si no quedó nada sin marcar.
 */
export function dichoDeLoQueEntro(r = {}) {
  const e = n(r.entran), c = n(r.cambiosTomados), q = n(r.quitan), na = n(r.nuevosAfuera), ca = n(r.cambiosAfuera);
  const entro = `${e === 1 ? "Entró 1 rubro nuevo" : `Entraron ${e} rubros nuevos`}, ${c === 1 ? "cambió 1 rubro" : `cambiaron ${c} rubros`} y ${q === 1 ? "se quitó 1" : `se quitaron ${q}`}.`;
  const partes = [];
  if (na) partes.push(na === 1 ? "1 rubro nuevo" : `${na} rubros nuevos`);
  if (ca) partes.push(ca === 1 ? "1 cambio" : `${ca} cambios`);
  const afuera = !partes.length ? "" : `${na + ca === 1 ? "Quedó sin marcar y NO entró" : "Quedaron sin marcar y NO entraron"}: ${partes.join(" y ")}.`;
  return { entro, afuera };
}

/**
 * Los capítulos del Excel que el presupuesto no tiene: sus rubros abren un
 * capítulo nuevo, al final. Se compara como conLosCapitulosDelPresupuesto().
 */
export function capitulosQueNoEstan(lineas = [], nombres = []) {
  const suyos = new Set(nombres.map(llano).filter(Boolean));
  return new Set(lineas.map(l => texto(l.capitulo)).filter(c => c && !suyos.has(llano(c))));
}

/**
 * Los capítulos del Excel con el nombre que ya tienen en el presupuesto. El
 * Excel de FOREMAN los escribe en mayúsculas: sin esto, un rubro nuevo de
 * «Acabados» abriría otro capítulo, «ACABADOS», al final.
 */
export function conLosCapitulosDelPresupuesto(lineas = [], nombres = []) {
  const suyo = new Map();
  for (const nombre of nombres) { const k = llano(nombre); if (k && !suyo.has(k)) suyo.set(k, texto(nombre)); }
  return lineas.map(l => (suyo.has(llano(l.capitulo)) ? { ...l, capitulo: suyo.get(llano(l.capitulo)) } : l));
}

/**
 * ¿CUADRA EL EXCEL? Lo que dijo el lector, para verlo antes de comparar: las
 * hojas que leyó, lo que sumó cada una contra lo que el Excel dice, y los
 * errores de sumas que encontró.
 */
export function cuadreDeLaLectura(r, { afuera = [] } = {}) {
  const errores = (r?.advertencias || []).filter(a => a.nivel === "error").map(a => ({ texto: a.titulo, hoja: a.hoja || null, filas: (a.filas || []).slice(0, 4) }));
  const hojas = (r?.hojas || []).map(h => ({ nombre: h.nombre, rubros: h.rubros, suma: h.total, escrito: h.declarado,
    cuadra: h.declarado != null ? Math.abs(n(h.total) - n(h.declarado)) <= 1 : null }));
  return { errores, hojas, afuera, ok: !errores.length };
}

/** Cómo se nombra una versión en las notas: «Versión 2 (28/11)». */
export function etiquetaDeVersion(numero, fecha = new Date()) {
  const d = new Date(fecha);
  return `Versión ${numero} (${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")})`;
}
