// MATERIALES SOBRE EL PLANO: LAS CUENTAS, sin pantalla ni base.
//
// Hernán, 17/12/2026: «la aprobación de materiales debería tener un pdf plano
// donde se pueda señalar en dónde va tal material? […] se puede ver en planta
// y paredes? con metrajes?». El diseño —tres dibujos, del 20/12— lo aprobó el
// 28/12/2026: «Sí, programala».
//
// LA CUENTA QUE VALE ES LA DE LA BASE (migración 528). Al guardar una marca, la
// base la mide y guarda su largo y su medida; lo que se lee de una marca
// guardada sale de ahí. Acá están las MISMAS cuentas para lo que todavía no se
// guardó —lo que se está dibujando, la escala que se está por dar— y cómo se
// dice cada cosa.
//
//   · Los puntos van de 0 a 1 sobre la hoja, como en Observaciones: no dependen
//     del zoom ni de la pantalla. El alto de la hoja se lleva a «anchos de
//     hoja» con su proporción (alto ÷ ancho), y la escala dice cuántos metros
//     de verdad es un ancho.
//   · CADA LARGO SE REDONDEA AL CENTÍMETRO ANTES DE MULTIPLICARLO, y cada marca
//     a dos decimales. Así lo que se lee da lo que dice: «8,80 m × 2,40 m de
//     alto = 21,12 m²».
//   · Sin escala no hay medida: no se estima nada. Un punto no la necesita.
//   · Puertas, ventanas y huecos no se descuentan solos: se marcan.

const num = v => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
/** A dos decimales, la mitad hacia arriba: como redondea la base. */
export const r2 = n => Math.round(n * 100 + 1e-7) / 100;
const r5 = n => Math.round(n * 1e5) / 1e5;
const mismo = (a, b) => a != null && b != null && String(a) === String(b);

// ── Las formas ──

/** Cómo se marca cada material: con qué forma, y en qué sale medido. */
export const TIPOS = {
  zona: { dice: "Zona", unidad: "m²", que: "Pisos y cielos rasos. Se tocan las esquinas.", minimo: 3 },
  pared: { dice: "Pared", unidad: "m²", que: "Una línea sobre la pared, y se escribe el alto.", minimo: 2 },
  linea: { dice: "Línea", unidad: "m", que: "Barrederas, cornisas, mesones.", minimo: 2 },
  punto: { dice: "Punto", unidad: "u", que: "Un toque por cada una: inodoros, luminarias.", minimo: 1 },
};
export const FORMAS = Object.keys(TIPOS);
export const ESCALA = "escala";
export const ELEGIR = "elegir";
export const unidadDe = tipo => TIPOS[tipo]?.unidad || "";
/** Cuántas puntas le faltan a lo que se está dibujando para poder guardarse. */
export const puntasQueFaltan = (tipo, puntos = []) => Math.max(0, (TIPOS[tipo]?.minimo || 1) - puntos.length);

// ── Medir ──

/** La escala de una hoja, lista para medir: { k: metros por ancho de hoja, p: alto ÷ ancho }. null si no hay. */
const escalaLista = escala => {
  const k = num(escala?.metros_por_ancho), p = num(escala?.proporcion);
  return k > 0 && p > 0 ? { k, p } : null;
};
export const hayEscala = escala => !!escalaLista(escala);

/** La distancia entre dos puntos de la hoja, en anchos de hoja. */
const enAnchos = (a, b, p) => Math.hypot(b[0] - a[0], (b[1] - a[1]) * p);

/** El largo de una línea quebrada, en metros y redondeado al centímetro. null sin escala. */
export function largoDe(puntos = [], escala = null) {
  const e = escalaLista(escala);
  if (!e || !Array.isArray(puntos) || puntos.length < 2) return null;
  let suma = 0;
  for (let i = 0; i < puntos.length - 1; i += 1) suma += enAnchos(puntos[i], puntos[i + 1], e.p);
  return r2(suma * e.k);
}

/** La superficie de una zona, en m². null sin escala. */
export function superficieDe(puntos = [], escala = null) {
  const e = escalaLista(escala);
  if (!e || !Array.isArray(puntos) || puntos.length < 3) return null;
  let suma = 0;
  for (let i = 0; i < puntos.length; i += 1) {
    const [x0, y0] = puntos[i], [x1, y1] = puntos[(i + 1) % puntos.length];
    suma += x0 * (y1 * e.p) - x1 * (y0 * e.p);
  }
  return r2(Math.abs(suma) / 2 * e.k * e.k);
}

/**
 * Lo que mide una marca, como la mide la base: m², m o una unidad.
 * null = sin medir: a la hoja le falta la escala, o a la pared le falta el alto.
 * @param marca   { tipo, puntos: [[x, y]], alto }
 * @param escala  la de su hoja: { proporcion, metros_por_ancho }
 */
export function medidaDe(marca, escala = null) {
  const tipo = marca?.tipo;
  if (tipo === "punto") return 1;
  if (!escalaLista(escala)) return null;
  if (tipo === "linea") return largoDe(marca.puntos, escala);
  if (tipo === "zona") return superficieDe(marca.puntos, escala);
  if (tipo !== "pared") return null;
  const alto = num(marca.alto), largo = largoDe(marca.puntos, escala);
  return alto > 0 && largo != null ? r2(largo * alto) : null;
}

// ── La escala de la hoja ──

/** Más juntas que esto (en anchos de hoja), las dos puntas no sirven para dar la escala. Lo mismo que rechaza la base. */
export const PUNTAS_JUNTAS = 0.005;
export const puntasJuntas = (a, b, proporcion) => !!a && !!b && enAnchos(a, b, num(proporcion) || 1) < PUNTAS_JUNTAS;

/** Cuántos metros de verdad es el ancho de la hoja, si la línea de `a` a `b` mide `medida`. null si no se puede saber. */
export function metrosPorAncho(a, b, medida, proporcion) {
  const p = num(proporcion), m = num(medida);
  if (!a || !b || !(p > 0) || !(m > 0)) return null;
  const d = enAnchos(a, b, p);
  return d >= PUNTAS_JUNTAS ? m / d : null;
}

/** Cuánto mide de verdad la línea de `a` a `b`, con la escala de la hoja: para probarla contra otra cota. */
export function distanciaDe(a, b, escala = null) {
  const e = escalaLista(escala);
  return e && a && b ? r2(enAnchos(a, b, e.p) * e.k) : null;
}

/** El ancho del papel, en metros: un punto de PDF es 1/72 de pulgada. */
const anchoDelPapel = anchoPt => { const a = num(anchoPt); return a > 0 ? a / 72 * 0.0254 : null; };
/** Las escalas a las que se dibuja un plano. */
const COMUNES = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 2000, 2500, 5000];

const miles = entero => entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * A QUÉ ESCALA QUEDÓ LA HOJA, para compararla con la del rótulo del plano.
 * Sale de cuánto mide el papel: por eso se puede decir solo de un PDF (de una
 * imagen no se sabe a qué tamaño se imprime).
 *   · `exacta`: da una de las escalas comunes (a menos de 3 por mil).
 *   · `cerca`: no la da, pero está a menos del 3 %. Se dice cuál quedó y de
 *     cuál está cerca: unos píxeles al tocar las puntas ya la corren.
 * @returns null o { n, dice, exacta, cerca, comun }
 */
export function escalaQueQuedo(escala = null) {
  const e = escalaLista(escala), papel = anchoDelPapel(escala?.ancho_pt);
  if (!e || !papel) return null;
  const n = e.k / papel;
  const comun = COMUNES.reduce((mejor, c) => (Math.abs(c / n - 1) < Math.abs(mejor / n - 1) ? c : mejor), COMUNES[0]);
  const lejos = Math.abs(n / comun - 1);
  if (lejos <= 0.003) return { n: comun, dice: `1:${miles(String(comun))}`, exacta: true, cerca: false, comun };
  const dicho = n < 100 ? (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "").replace(".", ",") : miles(String(Math.round(n)));
  return { n, dice: `1:${dicho}`, exacta: false, cerca: lejos <= 0.03, comun: lejos <= 0.03 ? comun : null };
}

/**
 * Cuánto tendría que medir la línea de `a` a `b` para que la hoja quede
 * EXACTA a 1:n. Con eso «usar 1:50 exacto» es volver a dar la escala con las
 * mismas dos puntas.
 */
export function medidaParaLaEscala(a, b, n, { ancho_pt: anchoPt = null, proporcion = null } = {}) {
  const papel = anchoDelPapel(anchoPt), p = num(proporcion);
  if (!a || !b || !papel || !(p > 0) || !(n > 0)) return null;
  return Math.round(n * papel * enAnchos(a, b, p) * 1e4) / 1e4;
}

// ── Cómo se dice ──

/** «8,80» · «1.234,50»: una medida va siempre con dos decimales. */
export function metrosDice(n) {
  const v = num(n);
  if (v == null) return "";
  const [entero, decimal] = Math.abs(v).toFixed(2).split(".");
  return `${v < 0 ? "−" : ""}${miles(entero)},${decimal}`;
}

/** «4,80 m²» · «6,40 m» · «3 u». Sin medida, nada. */
export function medidaDice(n, unidad) {
  const v = num(n);
  if (v == null) return "";
  return unidad === "u" ? `${miles(String(Math.round(v)))} u` : `${metrosDice(v)} ${unidad || ""}`.trim();
}

const ARTICULO = { puerta: "la", ventana: "la", columna: "la", viga: "la", mampara: "la", hueco: "el", ducto: "el", vano: "el", mueble: "el", pilar: "el", closet: "el", clóset: "el" };
/** Cómo se nombra un descuento en la cuenta: «la puerta», «el hueco», «un tramo». */
export function descuentoDice(marca) {
  const n = String(marca?.nombre ?? "").trim();
  if (!n) return marca?.tipo === "zona" ? "un hueco" : "un tramo";
  const articulo = ARTICULO[n.toLowerCase()];
  return articulo ? `${articulo} ${n.toLowerCase()}` : `«${n}»`;
}

/**
 * Los dos lados de una zona, cuando es un rectángulo derecho con la hoja Y los
 * lados redondeados dan la superficie guardada. Si no dan, no se dicen: no se
 * muestra una cuenta que no cierra.
 * @returns null o [ancho, alto] en metros
 */
export function ladosDe(marca, escala = null) {
  const e = escalaLista(escala), p = marca?.puntos;
  if (!e || marca?.tipo !== "zona" || !Array.isArray(p) || p.length !== 4) return null;
  const igual = (a, b) => Math.abs(a - b) < 5e-6;
  const acostado = i => igual(p[i][1], p[(i + 1) % 4][1]), parado = i => igual(p[i][0], p[(i + 1) % 4][0]);
  let ancho, alto;
  if (acostado(0) && parado(1) && acostado(2) && parado(3)) { ancho = Math.abs(p[1][0] - p[0][0]); alto = Math.abs(p[2][1] - p[1][1]); }
  else if (parado(0) && acostado(1) && parado(2) && acostado(3)) { alto = Math.abs(p[1][1] - p[0][1]); ancho = Math.abs(p[2][0] - p[1][0]); }
  else return null;
  const a = r2(ancho * e.k), b = r2(alto * e.p * e.k);
  const medida = num(marca.medida) ?? superficieDe(p, escala);
  return a > 0 && b > 0 && r2(a * b) === medida ? [a, b] : null;
}

/**
 * LO QUE DICE UNA MARCA EN LA LISTA: su cuenta, sus descuentos y lo que queda.
 * Sale de lo que guardó la base (`largo`, `alto`, `medida`).
 *   «8,80 m × 2,40 m de alto = 21,12 m²» · «menos la puerta, 0,70 × 2,10 = 1,47 m²» · 19,65
 * @param descuentos  las marcas que descuentan de ella
 * @returns { cuenta, descuentos: [{ id, dice, falta }], neto, unidad, falta }
 *   `falta`: "" · "escala" (a la hoja le falta la escala) · "alto" (a la pared le falta el alto)
 */
export function cuentaDe(marca, descuentos = [], escala = null) {
  const unidad = unidadDe(marca?.tipo);
  const medida = num(marca?.medida), largo = num(marca?.largo), alto = num(marca?.alto);
  let cuenta = "", falta = "";
  if (marca?.tipo === "pared") {
    if (largo == null) falta = "escala";
    else if (medida == null) { falta = "alto"; cuenta = `${metrosDice(largo)} m de largo`; }
    else cuenta = `${metrosDice(largo)} m × ${metrosDice(alto)} m de alto = ${medidaDice(medida, unidad)}`;
  } else if (marca?.tipo === "zona") {
    if (medida == null) falta = "escala";
    else { const lados = ladosDe(marca, escala); if (lados) cuenta = `${metrosDice(lados[0])} × ${metrosDice(lados[1])}`; }
  } else if (marca?.tipo === "linea" && medida == null) falta = "escala";
  const menos = (descuentos || []).map(d => {
    const m = num(d.medida), que = descuentoDice(d);
    if (m == null) {
      const sinAlto = d.tipo === "pared" && num(d.largo) != null;
      return { id: d.id, falta: sinAlto ? "alto" : "escala", dice: sinAlto ? `${que}, ${metrosDice(d.largo)} m de largo: falta el alto, todavía no descuenta` : `${que}: sin medir, todavía no descuenta` };
    }
    const lados = d.tipo === "zona" ? ladosDe(d, escala) : null;
    const como = d.tipo === "pared" ? `${metrosDice(d.largo)} × ${metrosDice(d.alto)} = ` : lados ? `${metrosDice(lados[0])} × ${metrosDice(lados[1])} = ` : "";
    return { id: d.id, falta: "", dice: `menos ${que}, ${como}${medidaDice(m, unidad)}` };
  });
  const neto = medida == null ? null : r2(Math.max(medida - (descuentos || []).reduce((s, d) => s + (num(d.medida) || 0), 0), 0));
  return { cuenta, descuentos: menos, neto, unidad, falta };
}

/** Lo que falta para que una marca tenga medida, dicho. */
export const faltaDice = falta => (falta === "alto" ? "falta el alto" : falta === "escala" ? "sin medir: falta la escala de esta hoja" : "");

/**
 * Lo que suman estas marcas de UN material, como lo suma la base: cada marca
 * menos sus descuentos (nunca menos de cero). `total` es null si ninguna está
 * medida. `sinMedir` cuenta las que no tienen medida, descuentos incluidos.
 * @returns { total, unidad, sinMedir, marcas }
 */
export function sumaDe(marcas = []) {
  const todas = Array.isArray(marcas) ? marcas : [];
  const principales = todas.filter(m => m.descuenta_de == null);
  let total = null;
  for (const p of principales) {
    const medida = num(p.medida);
    if (medida == null) continue;
    const menos = todas.filter(d => mismo(d.descuenta_de, p.id)).reduce((s, d) => s + (num(d.medida) || 0), 0);
    total = (total || 0) + Math.max(medida - menos, 0);
  }
  return {
    total: total == null ? null : r2(total),
    unidad: principales.length ? unidadDe(principales[0].tipo) : "",
    sinMedir: todas.filter(m => num(m.medida) == null).length,
    marcas: principales.length,
  };
}

/**
 * LO MARCADO EN UNA HOJA, POR MATERIAL, para la lista del costado. Los puntos
 * de un material van juntos, en un renglón («3 puntos»); las demás, una por una
 * con su cuenta.
 * @param marcas  las de esa hoja
 * @param escala  la de esa hoja
 * @returns [{ material_id, unidad, total, sinMedir, renglones: [{ marca, cuenta, descuentos, neto, unidad, falta }], puntos: [marca] }]
 */
export function loMarcadoEn(marcas = [], escala = null) {
  const grupos = new Map();
  for (const m of Array.isArray(marcas) ? marcas : []) {
    const k = String(m.material_id);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(m);
  }
  return [...grupos.values()].map(suyas => {
    const s = sumaDe(suyas);
    const renglones = suyas.filter(m => m.descuenta_de == null && m.tipo !== "punto")
      .map(marca => ({ marca, ...cuentaDe(marca, suyas.filter(d => mismo(d.descuenta_de, marca.id)), escala) }));
    return { material_id: suyas[0].material_id, unidad: s.unidad, total: s.total, sinMedir: s.sinMedir, renglones, puntos: suyas.filter(m => m.tipo === "punto") };
  });
}

/**
 * En qué hojas está marcado un material, con lo que suma en cada una: para su ficha.
 * @param marcas      las del material, de todos los planos que esta persona ve
 * @param documentos  { [documento_id]: { codigo, titulo } }
 * @returns [{ documento_id, revision_id, hoja, codigo, titulo, total, unidad, sinMedir, marcas }]
 */
export function dondeEsta(marcas = [], documentos = {}) {
  const grupos = new Map();
  for (const m of Array.isArray(marcas) ? marcas : []) {
    const k = `${m.documento_id}|${m.revision_id}|${m.hoja}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(m);
  }
  return [...grupos.values()].map(suyas => {
    const d = documentos[suyas[0].documento_id] || {};
    return { documento_id: suyas[0].documento_id, revision_id: suyas[0].revision_id, hoja: Number(suyas[0].hoja) || 1, codigo: d.codigo || "", titulo: d.titulo || "", ...sumaDe(suyas) };
  }).sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), "es", { numeric: true }) || a.hoja - b.hoja);
}

// ── Tocar ──

const aUnTramo = (p, a, b, prop) => {
  const ax = a[0], ay = a[1] * prop, bx = b[0], by = b[1] * prop, px = p[0], py = p[1] * prop;
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};
const adentro = (p, puntos) => {
  let si = false;
  for (let i = 0, j = puntos.length - 1; i < puntos.length; j = i, i += 1) {
    const [xi, yi] = puntos[i], [xj, yj] = puntos[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) si = !si;
  }
  return si;
};

/** A qué distancia de una marca cayó el toque, en anchos de hoja. Adentro de una zona es cero. */
export function distanciaALaMarca(marca, punto, proporcion = 1) {
  const ps = marca?.puntos || [], prop = num(proporcion) || 1;
  if (!ps.length || !punto) return Infinity;
  if (ps.length === 1) return enAnchos(punto, ps[0], prop);
  if (marca.tipo === "zona" && ps.length >= 3 && adentro(punto, ps)) return 0;
  let d = Infinity;
  const tramos = marca.tipo === "zona" ? ps.length : ps.length - 1;
  for (let i = 0; i < tramos; i += 1) d = Math.min(d, aUnTramo(punto, ps[i], ps[(i + 1) % ps.length], prop));
  return d;
}

/**
 * LAS MARCAS TOCADAS, de la que más probablemente se quiso tocar a la que
 * menos. Adentro de una zona cuenta como tocarla, pero le gana lo que esté más
 * cerca del dedo: un punto, una línea, o un hueco de esa zona. Entre dos zonas
 * encimadas (el piso y el cielo raso del mismo cuarto), el toque siguiente
 * elige la otra: para eso va la lista entera.
 * @param perdon  cuánto se perdona, en anchos de hoja
 */
export function marcasTocadas(marcas = [], punto, proporcion = 1, perdon = 0) {
  const tocadas = [];
  for (const m of Array.isArray(marcas) ? marcas : []) {
    const d = distanciaALaMarca(m, punto, proporcion);
    if (!(d <= perdon)) continue;
    const deAdentro = m.tipo === "zona" && d === 0;
    tocadas.push({ m, peso: deAdentro ? perdon * (m.descuenta_de != null ? 1.5 : 2) : d });
  }
  return tocadas.sort((a, b) => a.peso - b.peso || Number(b.m.id) - Number(a.m.id)).map(x => x.m);
}

/** Qué punta de la marca se tocó: su lugar en `puntos`, o -1. */
export function puntaTocada(marca, punto, proporcion = 1, perdon = 0) {
  let cual = -1, d = Infinity;
  (marca?.puntos || []).forEach((p, i) => {
    const di = enAnchos(punto, p, num(proporcion) || 1);
    if (di <= perdon && di < d) { cual = i; d = di; }
  });
  return cual;
}

/**
 * EL TOQUE, A UN PELO. El dedo no cae justo: si el punto nuevo quedó a muy
 * poco de una punta que ya está, ES esa punta (así una pared arranca en la
 * esquina de la zona); y si quedó a muy poco de la horizontal o de la vertical
 * de la punta anterior —o de la primera, al cerrar—, se alinea con ella. Lo que
 * se corre es menos de lo que el dedo ya erra: nunca lleva el punto a otro lado.
 * @param puntas  puntas ya marcadas en la hoja: [[x, y]]
 * @param guias   contra cuáles se alinea: la anterior y la primera
 * @param cerca   cuánto se perdona para pegarse a una punta, en anchos de hoja
 * @param derecho cuánto, para alinearse
 * @returns [x, y]
 */
export function afinarElToque(punto, { puntas = [], guias = [], cerca = 0, derecho = 0, proporcion = 1 } = {}) {
  const prop = num(proporcion) || 1;
  let mejor = null, d = Infinity;
  for (const p of puntas) {
    const di = enAnchos(punto, p, prop);
    if (di <= cerca && di < d) { mejor = p; d = di; }
  }
  if (mejor) return [mejor[0], mejor[1]];
  let [x, y] = punto, enX = false, enY = false;
  for (const g of guias) {
    if (!g) continue;
    if (!enX && Math.abs(punto[0] - g[0]) <= derecho) { x = g[0]; enX = true; }
    if (!enY && Math.abs(punto[1] - g[1]) * prop <= derecho) { y = g[1]; enY = true; }
  }
  return [r5(x), r5(y)];
}

/**
 * QUÉ HACE UN TOQUE MIENTRAS SE DIBUJA UNA FORMA. Cada toque agrega una
 * punta. Una zona se cierra tocando de nuevo la primera; una pared o una
 * línea se termina tocando de nuevo la última. Un tramo que se descuenta de
 * una pared (una puerta) son dos puntas: con la segunda queda terminado.
 * @param puntos  las puntas que ya van
 * @param punto   el toque, ya afinado: [x, y]
 * @param cerca   cuánto se perdona al tocar una punta, en anchos de hoja
 * @param deADos  si la forma se termina sola con la segunda punta
 * @returns { puntos, termina }
 */
export function conElToque(tipo, puntos = [], punto, { cerca = 0, proporcion = 1, deADos = false } = {}) {
  const prop = num(proporcion) || 1;
  const n = puntos.length;
  if (tipo === "zona" && n >= 3 && enAnchos(punto, puntos[0], prop) <= cerca) return { puntos, termina: true };
  if (tipo !== "zona" && n >= 2 && enAnchos(punto, puntos[n - 1], prop) <= cerca) return { puntos, termina: true };
  // El mismo lugar dos veces no es una punta nueva.
  if (n && enAnchos(punto, puntos[n - 1], prop) < 1e-6) return { puntos, termina: false };
  const con = [...puntos, [punto[0], punto[1]]];
  return { puntos: con, termina: deADos && con.length === 2 };
}

/**
 * El punto de una pared más cercano al toque: una puerta se marca SOBRE la
 * pared, y así su largo se mide a lo largo de ella aunque el dedo caiga al lado.
 * @param pared  las puntas de la pared: [[x, y]]
 * @returns [x, y]
 */
export function sobreLaLinea(punto, pared = [], proporcion = 1) {
  const prop = num(proporcion) || 1;
  let mejor = null, d = Infinity;
  for (let i = 0; i < pared.length - 1; i += 1) {
    const ax = pared[i][0], ay = pared[i][1] * prop, bx = pared[i + 1][0], by = pared[i + 1][1] * prop;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((punto[0] - ax) * dx + (punto[1] * prop - ay) * dy) / l2)) : 0;
    const x = ax + t * dx, y = ay + t * dy;
    const di = Math.hypot(punto[0] - x, punto[1] * prop - y);
    if (di < d) { d = di; mejor = [r5(x), r5(y / prop)]; }
  }
  return mejor || [punto[0], punto[1]];
}

/** Dónde va la etiqueta de una marca: el medio de una zona, el medio del tramo más largo de una línea, o el punto. */
export function anclaDe(marca, proporcion = 1) {
  const ps = marca?.puntos || [], prop = num(proporcion) || 1;
  if (!ps.length) return [0, 0];
  if (ps.length === 1) return ps[0];
  if (marca.tipo === "zona" && ps.length >= 3) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < ps.length; i += 1) {
      const [x0, y0] = ps[i], [x1, y1] = ps[(i + 1) % ps.length];
      const f = x0 * y1 - x1 * y0;
      a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
    }
    if (Math.abs(a) > 1e-12) return [cx / (3 * a), cy / (3 * a)];
    return [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
  }
  let cual = 0, largo = -1;
  for (let i = 0; i < ps.length - 1; i += 1) {
    const l = enAnchos(ps[i], ps[i + 1], prop);
    if (l > largo) { largo = l; cual = i; }
  }
  return [(ps[cual][0] + ps[cual + 1][0]) / 2, (ps[cual][1] + ps[cual + 1][1]) / 2];
}

// ── Los materiales en el plano ──

/** Cada material, con su color: siempre el mismo, por su número. */
export const COLORES = ["#2563EB", "#C2410C", "#15803D", "#7E22CE", "#0E7490", "#B45309", "#BE185D", "#4D7C0F", "#4338CA", "#B91C1C"];
export const colorDe = material => COLORES[Math.abs(Math.trunc(Number(material?.numero) || 0)) % COLORES.length];
/** «007»: lo último del código, que es lo que entra en una etiqueta sobre el plano. */
export const numeroCorto = material => String(material?.codigo || "").split("-").pop() || String(material?.numero ?? "");

/**
 * Por qué este material no se puede marcar con esta herramienta ("" si se
 * puede). Un material se mide en una sola unidad: no se le suma una línea (m)
 * a una zona (m²). La base lo rechaza igual; acá se dice antes.
 * @param suyas  sus marcas que se conocen (las de este plano), por si todavía no tiene nada medido
 */
export function porQueNoSeMarca(material, tipo, suyas = []) {
  if (!material) return "";
  if (material.estado === "anulado") return "está anulado";
  const principal = (suyas || []).find(m => m.descuenta_de == null);
  const ya = String(material.medido_unidad || "") || (principal ? unidadDe(principal.tipo) : "");
  const con = unidadDe(tipo);
  return ya && con && ya !== con ? `ya está marcado en ${ya}: con ${TIPOS[tipo].dice} saldría en ${con}, y no se pueden sumar` : "";
}

// ── La versión del plano ──

/**
 * SOBRE QUÉ VERSIÓN DE UN PLANO SE MARCA. Donde ya está marcado: nada cambia
 * solo cuando llega una versión nueva. Si todavía no hay nada marcado, la
 * vigente.
 * @param documento  con sus `revisiones` y su `vigente` (cargarDocumentos)
 * @param marcadaId  la versión que tienen sus marcas (la base no deja marcar un plano sobre dos)
 * @returns { revision, vigente, vieja }: `vieja` si lo marcado está sobre una versión que ya no es la vigente
 */
export function versionParaMarcar(documento, marcadaId = null) {
  const vigente = documento?.vigente || null;
  const marcada = marcadaId != null ? (documento?.revisiones || []).find(r => mismo(r.id, marcadaId)) || null : null;
  return { revision: marcada || vigente, vigente, vieja: !!marcada && !!vigente && !mismo(marcada.id, vigente.id) };
}

/**
 * LOS PLANOS DE UN PROYECTO, PARA ELEGIR SOBRE CUÁL SE MARCA: de cada uno,
 * sobre qué versión se marca, cuánto tiene marcado y en cuántas hojas tiene
 * escala.
 * @param marcas, escalas  el resumen que trae `cargarPlanosParaMarcar`
 * @returns [{ documento, revision, vigente, vieja, marcas, materiales, hojasConEscala }]
 */
export function planosParaMarcar(documentos = [], marcas = [], escalas = []) {
  return (documentos || []).map(documento => {
    const suyas = (marcas || []).filter(m => mismo(m.documento_id, documento.id));
    const v = versionParaMarcar(documento, suyas[0]?.revision_id ?? null);
    const principales = suyas.filter(m => m.descuenta_de == null);
    return {
      documento, ...v,
      marcas: principales.length,
      materiales: new Set(principales.map(m => String(m.material_id))).size,
      hojasConEscala: (escalas || []).filter(e => mismo(e.documento_id, documento.id) && mismo(e.revision_id, v.revision?.id)).length,
    };
  });
}

/** «3 marcas de 2 materiales» · «1 marca» · «sin marcar». */
export function marcadoDice(marcas = 0, materiales = 0) {
  if (!marcas) return "sin marcar";
  const m = marcas === 1 ? "1 marca" : `${miles(String(marcas))} marcas`;
  return materiales > 1 ? `${m} de ${materiales} materiales` : m;
}

/** «marcado sobre la rev. 1; ya hay rev. 2». Si la vigente no es más nueva (se anuló la última), se dice cuál es. */
export const versionViejaDice = (marcada, vigente, esNueva = true) =>
  `marcado sobre la rev. ${String(marcada ?? "").trim()}; ${esNueva ? "ya hay" : "la vigente es la"} rev. ${String(vigente ?? "").trim()}`;
