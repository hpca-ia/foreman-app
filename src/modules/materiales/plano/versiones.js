// CUANDO LLEGA UNA VERSIÓN NUEVA DEL PLANO: las reglas, sin pantalla ni base.
//
// El dibujo 7, que Hernán aprobó el 28/12/2026: «Nada cambia solo: primero se
// ve cuánto cambia». Lo marcado queda en la versión donde se marcó hasta que
// una persona lo PASA a la nueva —las mismas formas, sobre la hoja nueva—, lo
// corrige ahí y lo APLICA. Hasta que se aplica, la cantidad sigue saliendo de
// la versión anterior.
//
// Cada marca dice en qué está (migración 529):
//   vale      cuenta para la cantidad;
//   pasada    se pasó a la versión nueva y todavía no se aplicó;
//   anterior  era de una versión que ya se reemplazó (no se lee).
//
// FOREMAN NO ADIVINA QUÉ CAMBIÓ EN EL DIBUJO: acá solo se compara lo marcado
// de un lado con lo marcado del otro. Y las cantidades del antes y el después
// NO se calculan acá: las da la base, con la misma cuenta que después aplica.
import { medidaDice, r2 } from "./medicion.js";

const mismo = (a, b) => a != null && b != null && String(a) === String(b);
const num = v => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const lista = v => (Array.isArray(v) ? v : []);

/** ¿Cuenta para la cantidad? (Una marca que no dice en qué está, vale.) */
export const vale = m => (m?.estado || "vale") === "vale";
/** ¿Se pasó a la versión nueva y todavía no se aplicó? */
export const esPasada = m => m?.estado === "pasada";

/**
 * LAS VERSIONES DE UN PLANO, PARA MARCAR.
 *   · `marcada`: donde está lo que vale (null si no hay nada marcado).
 *   · `vigente`: la de Documentos.
 *   · `vieja`: lo que vale está sobre una versión que ya no es la vigente.
 *   · `origen` y `destino`: si lo marcado se está pasando, de cuál a cuál.
 *   · `revision`: sobre cuál se trabaja ahora: el destino si se está pasando;
 *     si no, donde ya está marcado; y si no hay nada, la vigente.
 * @param documento  con sus `revisiones` y su `vigente` (cargarDocumentos)
 * @param marcas     las del plano
 * @param pasada     la pasada abierta del plano, o null
 */
export function versionesDelPlano(documento, marcas = [], pasada = null) {
  const cual = id => (id != null ? lista(documento?.revisiones).find(r => mismo(r.id, id)) || null : null);
  const vigente = documento?.vigente || null;
  const marcada = cual(lista(marcas).find(vale)?.revision_id ?? null);
  const origen = pasada ? cual(pasada.de_revision_id) : null;
  const destino = pasada ? cual(pasada.a_revision_id) : null;
  return {
    marcada, vigente, origen, destino, pasando: !!pasada,
    vieja: !!marcada && !!vigente && !mismo(marcada.id, vigente.id),
    revision: pasada ? destino : marcada || vigente,
  };
}

/**
 * QUÉ HOJAS SE PASAN. Las que tienen algo marcado o una escala en la versión
 * anterior, si la versión nueva tiene esa hoja. Lo marcado en una hoja que la
 * nueva no tiene no pasa: se dice, no se pone en otra.
 * @param marcas        las que valen, de la versión anterior
 * @param escalas       las de la versión anterior
 * @param hojasDeLaNueva cuántas hojas tiene la versión nueva
 * @returns { pasan: [n], noPasan: [{ hoja, marcas }] }
 */
export function hojasParaPasar(marcas = [], escalas = [], hojasDeLaNueva = 1) {
  const tope = Math.max(1, Math.trunc(Number(hojasDeLaNueva) || 1));
  const conMarcas = new Map();
  for (const m of lista(marcas).filter(vale)) {
    const h = Math.trunc(Number(m.hoja) || 1);
    conMarcas.set(h, (conMarcas.get(h) || 0) + (m.descuenta_de == null ? 1 : 0));
  }
  const todas = new Set([...conMarcas.keys(), ...lista(escalas).map(e => Math.trunc(Number(e.hoja) || 1))]);
  const orden = (a, b) => a - b;
  return {
    pasan: [...todas].filter(h => h >= 1 && h <= tope).sort(orden),
    noPasan: [...conMarcas.keys()].filter(h => h > tope).sort(orden).map(hoja => ({ hoja, marcas: conMarcas.get(hoja) })),
  };
}

/**
 * LAS HOJAS DONDE LA ESCALA NO PASÓ SOLA: tenían escala en la versión anterior
 * y la de la nueva no es una copia (la hoja no mide igual, o es una imagen, que
 * no dice cuánto mide). Ahí las formas se pusieron en el mismo lugar de la hoja
 * y pueden haber quedado corridas: se avisa, también después de dar la escala.
 * @param escalas  las del plano, de las dos versiones
 * @param pasada   la pasada abierta
 * @param marcas   las del plano
 * @returns [n]  solo hojas que tienen algo pasado
 */
export function hojasQueNoMidenIgual(escalas = [], pasada = null, marcas = []) {
  if (!pasada) return [];
  const hojaDe = x => Math.trunc(Number(x?.hoja) || 1);
  const conAlgo = new Set(lista(marcas).filter(esPasada).map(hojaDe));
  const copiadas = new Set(lista(escalas).filter(e => mismo(e.revision_id, pasada.a_revision_id) && e.copiada_de != null).map(hojaDe));
  const antes = lista(escalas).filter(e => mismo(e.revision_id, pasada.de_revision_id)).map(hojaDe);
  return [...new Set(antes)].filter(h => conAlgo.has(h) && !copiadas.has(h)).sort((a, b) => a - b);
}

/** «En la hoja 2» · «En las hojas 2 y 5». */
export function enLasHojasDice(hojas = []) {
  const h = lista(hojas).map(Number).filter(n => n >= 1);
  if (!h.length) return "";
  return h.length === 1 ? `En la hoja ${h[0]}` : `En las hojas ${h.slice(0, -1).join(", ")} y ${h[h.length - 1]}`;
}

/** Cómo es una hoja de la versión nueva, para la base: su forma y el ancho de su papel. Una imagen no dice cuánto mide. */
export function hojaParaLaBase(hoja, medidas = null) {
  const ancho = num(medidas?.anchoPt), alto = num(medidas?.altoPt);
  const hay = ancho > 0 && alto > 0;
  return { hoja, proporcion: hay ? Math.round((alto / ancho) * 1e6) / 1e6 : null, ancho_pt: hay ? Math.round(ancho * 1000) / 1000 : null };
}

const mismosPuntos = (a, b) => {
  const x = lista(a), y = lista(b);
  return x.length === y.length && x.every((p, i) => Math.abs(Number(p?.[0]) - Number(y[i]?.[0])) < 1e-6 && Math.abs(Number(p?.[1]) - Number(y[i]?.[1])) < 1e-6);
};
/** ¿La forma pasada quedó distinta de la que se pasó? Mira dónde está y, en una pared, su alto. El nombre no cuenta. */
export const cambioLaForma = (original, pasada) =>
  !original || !pasada || original.tipo !== pasada.tipo || !mismosPuntos(original.puntos, pasada.puntos) || (num(original.alto) ?? null) !== (num(pasada.alto) ?? null);

/**
 * QUÉ CAMBIÓ ENTRE LO QUE VALE Y LO PASADO, marca por marca.
 *   · `cambiaron`: las pasadas que una persona corrigió (ya no son iguales a su original).
 *   · `nuevas`: las que se marcaron directamente sobre la versión nueva.
 *   · `quitadas`: las que valen y no tienen su copia del otro lado: se borró
 *     allá, o su hoja no está en la versión nueva.
 * @param marcas  las del plano: las que valen y las pasadas
 * @returns { cambiaron: Set<id>, nuevas: Set<id>, quitadas: Set<id>, hojas: [n] } — `hojas`: las que tienen algo de un lado o del otro
 */
export function loQueCambio(marcas = []) {
  const valen = lista(marcas).filter(vale), pasadas = lista(marcas).filter(esPasada);
  const original = new Map(valen.map(m => [String(m.id), m]));
  const conCopia = new Set();
  const cambiaron = new Set(), nuevas = new Set();
  for (const p of pasadas) {
    const o = p.copia_de != null ? original.get(String(p.copia_de)) : null;
    if (!o) { nuevas.add(p.id); continue; }
    conCopia.add(String(o.id));
    if (cambioLaForma(o, p)) cambiaron.add(p.id);
  }
  const quitadas = new Set(valen.filter(m => !conCopia.has(String(m.id))).map(m => m.id));
  const hojas = [...new Set([...valen, ...pasadas].map(m => Math.trunc(Number(m.hoja) || 1)))].sort((a, b) => a - b);
  return { cambiaron, nuevas, quitadas, hojas };
}

/**
 * «3 formas corregidas · 1 nueva · 2 que ya no están». Sin nada, «todavía no se corrigió ninguna forma»:
 * dice lo que hizo la gente, no que el dibujo siga igual (eso FOREMAN no lo sabe).
 */
export function cambiosDice({ cambiaron, nuevas, quitadas } = {}) {
  const c = cambiaron?.size || 0, n = nuevas?.size || 0, q = quitadas?.size || 0;
  const partes = [
    c ? (c === 1 ? "1 forma corregida" : `${c} formas corregidas`) : "",
    n ? (n === 1 ? "1 nueva" : `${n} nuevas`) : "",
    q ? (q === 1 ? "1 que ya no está" : `${q} que ya no están`) : "",
  ].filter(Boolean);
  return partes.length ? partes.join(" · ") : "todavía no se corrigió ninguna forma";
}

/** El cuadro alrededor de una marca, de 0 a 1 sobre la hoja: para señalar la que cambió. */
export function cuadroDe(marca) {
  const p = lista(marca?.puntos);
  if (!p.length) return null;
  const xs = p.map(x => Number(x[0]) || 0), ys = p.map(x => Number(x[1]) || 0);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

// ── Antes de aplicar ──

/** Lo que mide un material de un lado: «27,10 m²» · «20,00 m² · 1 sin medir» · «sin medir» · «sin marcar». */
export function ladoDice(lado = {}) {
  const medido = num(lado?.medido), sin = Math.max(0, Math.trunc(num(lado?.sin_medir) || 0));
  if (medido == null) return sin > 0 ? "sin medir" : "sin marcar";
  return `${medidaDice(medido, lado.unidad)}${sin > 0 ? ` · ${sin === 1 ? "1 sin medir" : `${sin} sin medir`}` : ""}`;
}

/**
 * CUÁNTO CAMBIA un material al aplicar: «+1,50 m²» · «−1,50 m²» · «igual».
 * La resta se hace con los dos números que se muestran, ya a dos decimales:
 * lo que se lee da lo que dice. Sin marcar cuenta como cero. Si de un lado
 * hay marcas sin medir, la suma está a medias y NO se compara.
 * @returns { dice, signo: -1 | 0 | 1 | null }  `signo` null = no se compara
 */
export function cambiaDice(antes = {}, despues = {}) {
  const a = num(antes?.medido), d = num(despues?.medido);
  const sinA = num(antes?.sin_medir) > 0, sinD = num(despues?.sin_medir) > 0;
  if (sinA || sinD) return { dice: "no se compara: hay marcas sin medir", signo: null };
  const unidad = (d != null ? despues.unidad : antes.unidad) || antes?.unidad || "";
  if (a != null && d != null && antes.unidad && despues.unidad && antes.unidad !== despues.unidad) return { dice: "cambia de unidad", signo: null };
  const resta = r2((d || 0) - (a || 0));
  if (resta === 0) return { dice: "igual", signo: 0 };
  return { dice: `${resta > 0 ? "+" : "−"}${medidaDice(Math.abs(resta), unidad)}`, signo: resta > 0 ? 1 : -1 };
}

/**
 * LA TABLA «ANTES DE APLICAR»: un renglón por material, en el orden de la lista.
 * @param comparacion  lo que devuelve la base (`material_pasada_comparar`)
 * @param materiales   { [id]: material }
 * @returns [{ material_id, material, antes, despues, antesDice, despuesDice, cambia, enOtros, laFinalNoCambia }]
 *   `laFinalNoCambia`: su cantidad final es la escrita a mano; lo medido cambia, pero la final no
 */
export function filasDeLaComparacion(comparacion, materiales = {}) {
  return lista(comparacion?.materiales).map(f => {
    const material = materiales[f.material_id] || null;
    const hayAMano = num(material?.cantidad_final) != null;
    return {
      material_id: f.material_id, material, antes: f.antes || {}, despues: f.despues || {},
      antesDice: ladoDice(f.antes), despuesDice: ladoDice(f.despues), cambia: cambiaDice(f.antes, f.despues),
      enOtros: !!f.en_otros,
      laFinalNoCambia: hayAMano && material.cantidad_vale !== "plano",
    };
  }).sort((a, b) => (Number(a.material?.numero) || 0) - (Number(b.material?.numero) || 0) || Number(a.material_id) - Number(b.material_id));
}

/**
 * Debajo de la tabla: «Cambian 2 materiales de 5.» · «Ningún material cambia de cantidad.»
 * Un material con marcas sin medir no cuenta como cambio: todavía no se puede comparar, y se dice aparte.
 * @param filas  las de `filasDeLaComparacion`
 */
export function cuantosCambianDice(filas = []) {
  const f = lista(filas);
  const cambian = f.filter(x => x.cambia?.signo === 1 || x.cambia?.signo === -1).length;
  const sin = f.filter(x => x.cambia?.signo == null).length;
  const queda = sin > 0 ? ` ${sin === 1 ? "1 todavía no se puede comparar: tiene" : `${sin} todavía no se pueden comparar: tienen`} marcas sin medir.` : "";
  if (cambian === 0) return `${sin > 0 ? "Por ahora ningún material cambia de cantidad." : "Ningún material cambia de cantidad."}${queda}`;
  return `${cambian === 1 ? "Cambia 1 material" : `Cambian ${cambian} materiales`} de ${f.length}.${queda}`;
}

/** «Falta la escala de la hoja 2» · «Faltan las escalas de las hojas 2 y 5». Sin ninguna, nada. */
export function faltanEscalasDice(hojas = []) {
  const h = lista(hojas).map(Number).filter(n => n >= 1);
  if (!h.length) return "";
  if (h.length === 1) return `Falta la escala de la hoja ${h[0]}`;
  return `Faltan las escalas de las hojas ${h.slice(0, -1).join(", ")} y ${h[h.length - 1]}`;
}

/** «2 marcas de la hoja 3» · «1 marca de la hoja 3 y 2 de la hoja 4»: lo que no tiene dónde ir en la versión nueva. */
export function noPasanDice(noPasan = []) {
  const n = lista(noPasan).filter(x => x.marcas > 0);
  if (!n.length) return "";
  const uno = (x, i) => `${x.marcas === 1 ? (i ? "1" : "1 marca") : (i ? String(x.marcas) : `${x.marcas} marcas`)} de la hoja ${x.hoja}`;
  const partes = n.map(uno);
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/** «pasándose a la rev. 2: falta aplicar». Para la lista de planos. */
export const pasandoDice = revision => `pasándose a la rev. ${String(revision ?? "").trim()}: falta aplicar`;
