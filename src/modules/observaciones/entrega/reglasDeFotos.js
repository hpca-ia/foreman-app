// LAS FOTOS DE UN DOCUMENTO DEL PUNCH LIST: las reglas, sin base ni pantalla
// (Hernán, 22/12/2026: «no se importaron las fotografías…» y «se debe poder
// poner más de una foto por cada observación»).
//
// CÓMO SE TRAEN. El documento del cliente trae fotos al lado de cada
// observación. Son dos trabajos distintos, y cada uno lo hace quien lo hace
// bien:
//
//   · DÓNDE ESTÁ cada foto lo dice el PDF, no NOVA: el lector de PDF sabe el
//     rectángulo exacto de cada imagen de la página. El recorte sale justo.
//   · DE QUÉ OBSERVACIÓN ES lo dice NOVA, mirando la página con cada imagen
//     numerada. No inventa coordenadas: elige un número.
//
// Lo que NOVA contesta lo revisa `interpretarFotos` antes de recortar nada: el
// número tiene que ser de una imagen de esa página y la clave, de una
// observación de esas páginas. Ante la duda, la foto no se pone: es mejor una
// foto de menos que una en el punto equivocado.
//
// UNA PÁGINA ESCANEADA no tiene imágenes sueltas: es una sola imagen del
// tamaño de la hoja. Ahí la caja de cada foto la marca NOVA a ojo, y esa foto
// queda avisada como «recorte aproximado».
//
// Las cajas van en MILÉSIMAS de la página: [izquierda, arriba, derecha, abajo],
// de 0 a 1000, desde arriba a la izquierda.

const lista = x => (Array.isArray(x) ? x : []);
const limpio = t => String(t ?? "").replace(/\s+/g, " ").trim();
const entre = (n, a, b) => Math.max(a, Math.min(b, n));

export const SIN_521 = "Falta la migración 521 del CDE en esta base.";

/** Menos que esto no es una foto: es un ícono, una viñeta, una línea. */
export const FOTO_MINIMA = { ancho: 60, alto: 45, superficie: 4500 };
/** Una imagen que ocupa más que esto de la hoja es la hoja escaneada, o su fondo. */
export const HOJA_ENTERA = 0.8;
export const TOPE_DE_FOTOS_POR_PAGINA = 12;
/** Cuántas fotos puede tener un punto del borrador (lo mismo dice la migración 521). */
export const TOPE_POR_PUNTO = 30;
/** Cuántas páginas viajan por pedido al buscar las fotos. */
export const PAGINAS_POR_PEDIDO_DE_FOTOS = 3;
/** El recorte se guarda con este ancho como mucho. */
export const ANCHO_DEL_RECORTE = 1400;

const ancho = c => c[2] - c[0];
const alto = c => c[3] - c[1];
const superficie = c => Math.max(0, ancho(c)) * Math.max(0, alto(c));
const cruce = (a, b) => superficie([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
const casiLaMisma = (a, b) => { const c = cruce(a, b); return c > 0 && c / (superficie(a) + superficie(b) - c) > 0.9; };

// ── Dónde está cada imagen: lo dice el PDF ──

const por = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/**
 * Las cajas de todas las imágenes de una página, tal como las dibuja el lector
 * de PDF. Sigue las mismas cuentas que el lector: cada imagen ocupa un cuadrado
 * de 1 × 1 que la página estira y mueve.
 *
 * @param operaciones  { fnArray, argsArray }, de `pagina.getOperatorList()`
 * @param OPS          los nombres de las operaciones del lector (`pdfjs.OPS`)
 * @param vista        { width, height, transform }, de `pagina.getViewport({ scale: 1 })`
 * @returns [[x0, y0, x1, y1]] en milésimas, sin filtrar
 */
export function cajasDeLasImagenes(operaciones, OPS, vista) {
  const fn = lista(operaciones?.fnArray), args = lista(operaciones?.argsArray);
  const w = Number(vista?.width) || 0, h = Number(vista?.height) || 0;
  if (!w || !h || !OPS) return [];
  const base = lista(vista.transform).length === 6 ? vista.transform : [1, 0, 0, -1, 0, h];
  const deImagen = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintJpegXObject].filter(x => x != null));
  let ctm = [1, 0, 0, 1, 0, 0];
  const pila = [], cajas = [];
  for (let i = 0; i < fn.length; i++) {
    const op = fn[i], a = args[i];
    if (op === OPS.save) pila.push(ctm);
    else if (op === OPS.restore) ctm = pila.pop() || ctm;
    else if (op === OPS.transform && lista(a).length === 6) ctm = por(ctm, a);
    else if (op === OPS.paintFormXObjectBegin) { pila.push(ctm); if (lista(a?.[0]).length === 6) ctm = por(ctm, a[0]); }
    else if (op === OPS.paintFormXObjectEnd) ctm = pila.pop() || ctm;
    else if (deImagen.has(op)) {
      const m = por(base, ctm);
      const xs = [], ys = [];
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { xs.push(m[0] * x + m[2] * y + m[4]); ys.push(m[1] * x + m[3] * y + m[5]); }
      const caja = [Math.min(...xs) / w, Math.min(...ys) / h, Math.max(...xs) / w, Math.max(...ys) / h].map(n => Math.round(n * 1000));
      if (caja.every(Number.isFinite)) cajas.push(caja);
    }
  }
  return cajas;
}

/**
 * De las imágenes de una página, las que pueden ser la foto de una observación.
 *
 * Saca lo que es muy chico, junta las tiras en que algunos programas parten
 * una misma imagen, y distingue la hoja escaneada: una sola imagen del tamaño
 * de la hoja. Si además de esa hay otras, la grande es el fondo y se ignora.
 *
 * @returns { fotos: [[x0,y0,x1,y1]] en orden de lectura, escaneo: boolean }
 */
export function fotosDeLaPagina(cajas = []) {
  let todas = lista(cajas).filter(c => lista(c).length === 4 && c.every(Number.isFinite))
    .map(c => [entre(Math.min(c[0], c[2]), 0, 1000), entre(Math.min(c[1], c[3]), 0, 1000), entre(Math.max(c[0], c[2]), 0, 1000), entre(Math.max(c[1], c[3]), 0, 1000)])
    .filter(c => ancho(c) > 0 && alto(c) > 0);
  // Las tiras: una debajo de la otra, pegadas y del mismo ancho, son una sola imagen.
  todas.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const unidas = [];
  for (const c of todas) {
    const anterior = unidas[unidas.length - 1];
    if (anterior && Math.abs(anterior[0] - c[0]) <= 3 && Math.abs(anterior[2] - c[2]) <= 3 && Math.abs(c[1] - anterior[3]) <= 3) anterior[3] = Math.max(anterior[3], c[3]);
    else unidas.push([...c]);
  }
  const hoja = unidas.filter(c => superficie(c) >= HOJA_ENTERA * 1e6);
  const resto = unidas.filter(c => superficie(c) < HOJA_ENTERA * 1e6
    && ancho(c) >= FOTO_MINIMA.ancho && alto(c) >= FOTO_MINIMA.alto && superficie(c) >= FOTO_MINIMA.superficie);
  // La misma imagen dibujada dos veces en el mismo lugar cuenta una vez.
  const sinRepetir = resto.filter((c, i) => !resto.slice(0, i).some(otra => casiLaMisma(c, otra)));
  if (!sinRepetir.length) return { fotos: [], escaneo: hoja.length > 0 };
  // Si son demasiadas, quedan las más grandes.
  const elegidas = sinRepetir.length > TOPE_DE_FOTOS_POR_PAGINA
    ? [...sinRepetir].sort((a, b) => superficie(b) - superficie(a)).slice(0, TOPE_DE_FOTOS_POR_PAGINA)
    : sinRepetir;
  return { fotos: enOrdenDeLectura(elegidas), escaneo: false };
}

/** De arriba abajo y, en la misma fila, de izquierda a derecha. */
export function enOrdenDeLectura(cajas = []) {
  const porAltura = [...lista(cajas)].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const filas = [];
  for (const c of porAltura) {
    const fila = filas[filas.length - 1];
    // Misma fila si empieza antes de que la primera de la fila llegue a su mitad.
    if (fila && c[1] < fila[0][1] + alto(fila[0]) / 2) fila.push(c); else filas.push([c]);
  }
  return filas.flatMap(f => f.sort((a, b) => a[0] - b[0]));
}

// ── De qué observación es cada una: lo dice NOVA ──

export const PEDIDO_DE_FOTOS = [
  "Sos NOVA, de FOREMAN. Te paso páginas de un documento con las observaciones de una obra (un punch list) y, al final, la lista de las observaciones que ya se leyeron de esas páginas, cada una con su clave.",
  "",
  "Tu trabajo es uno solo: decir de qué observación es cada foto.",
  "",
  "- En las páginas con recuadros, cada imagen tiene un recuadro rojo con un número. Por cada número, decí la clave de la observación que esa foto muestra.",
  "- Una página que dice ESCANEO no tiene recuadros. Ahí marcá vos cada foto: su página y su caja en milésimas del ancho y del alto de la página, [izquierda, arriba, derecha, abajo], de 0 a 1000. Que la caja tome la foto entera y nada más.",
  "- Una foto es de la observación que tiene al lado, arriba o abajo: en su misma fila, o bajo su mismo número o título. Si una observación tiene varias fotos, todas son de ella.",
  "- Lo que no es la foto de una observación —un logo, una firma, un sello, un encabezado, un plano general, un adorno— va con \"de\": null.",
  "- Si no se puede saber de cuál es, null. Es mejor dejar una foto sin poner que ponerla en la observación equivocada.",
  "",
  "Contestá SOLO con JSON, sin nada antes ni después:",
  "{\"fotos\":[{\"foto\":1,\"de\":\"O1\"},{\"foto\":2,\"de\":null},{\"pagina\":4,\"caja\":[80,120,480,420],\"de\":\"O3\"}]}",
].join("\n");

/**
 * Los puntos que pueden tener una foto en esas páginas: los que salieron de
 * ellas, de la anterior o de la siguiente —el texto puede quedar al pie de una
 * hoja y su foto arriba de la otra—, y los que no dicen de qué página salieron.
 *
 * @param objetivos  [{ leido_id | observacion_id, titulo, ubicacion, pagina }]
 * @param paginas    los números de las páginas del pedido
 */
export function puntosParaEsasPaginas(objetivos = [], paginas = []) {
  const numeros = lista(paginas).map(Number).filter(Number.isFinite);
  if (!numeros.length) return [];
  const desde = Math.min(...numeros) - 1, hasta = Math.max(...numeros) + 1;
  return lista(objetivos).filter(o => o && limpio(o.titulo) && (o.pagina == null || (Number(o.pagina) >= desde && Number(o.pagina) <= hasta)));
}

/**
 * Le pone un número a cada imagen de un grupo de páginas, de corrido: el mismo
 * número se dibuja sobre la página y es el que NOVA contesta.
 * @param paginas  [{ pagina, fotos: [caja], escaneo }]
 * @returns las mismas, cada una con `marcas: [{ numero, caja }]`
 */
export function numerarFotos(paginas = []) {
  let numero = 0;
  return lista(paginas).map(p => ({ ...p, marcas: lista(p.fotos).map(caja => ({ numero: ++numero, caja })) }));
}

/**
 * Lo que se le manda a NOVA para un grupo de páginas, y con qué se revisa
 * después lo que conteste.
 *
 * @param paginas  las de `numerarFotos`, cada una con su imagen —`tipo` y `datos`—, que ya trae los recuadros dibujados
 * @param puntos   los de `puntosParaEsasPaginas`
 * @returns { contenido, marcas: { [numero]: { pagina, caja } }, claves: { [clave]: punto }, escaneos: [pagina] }
 */
export function pedidoDeFotos(paginas = [], puntos = [], { documento = "" } = {}) {
  const marcas = {}, claves = {}, escaneos = [];
  const contenido = [];
  if (limpio(documento)) contenido.push({ type: "text", text: `Documento: «${limpio(documento)}».` });
  for (const p of lista(paginas)) {
    for (const m of lista(p.marcas)) marcas[m.numero] = { pagina: p.pagina, caja: m.caja };
    if (p.escaneo) escaneos.push(p.pagina);
    contenido.push({ type: "text", text: p.escaneo
      ? `PÁGINA ${p.pagina} — ESCANEO: no tiene recuadros.`
      : `PÁGINA ${p.pagina} — imágenes numeradas: ${lista(p.marcas).map(m => m.numero).join(", ")}.` });
    contenido.push({ type: "image", source: { type: "base64", media_type: p.tipo || "image/jpeg", data: p.datos } });
  }
  const renglones = lista(puntos).map((o, i) => {
    const clave = `O${i + 1}`;
    claves[clave] = o;
    return `${clave}${o.pagina != null ? ` (pág. ${o.pagina})` : ""}: ${limpio(o.titulo).slice(0, 200)}${limpio(o.ubicacion) ? ` · ${limpio(o.ubicacion).slice(0, 80)}` : ""}`;
  });
  contenido.push({ type: "text", text: `OBSERVACIONES:\n${renglones.join("\n")}` });
  return { contenido, marcas, claves, escaneos };
}

const soloElJson = texto => {
  const t = String(texto || "");
  const desde = t.indexOf("{"), hasta = t.lastIndexOf("}");
  if (desde < 0 || hasta <= desde) return null;
  try { return JSON.parse(t.slice(desde, hasta + 1)); } catch { return null; }
};

/**
 * Lo que NOVA contestó, revisado. Solo pasa la foto que:
 *   · dice una clave de las que se le mandaron;
 *   · es un número de una imagen de esas páginas —y cada imagen, una sola vez—,
 *     o, en una página escaneada, una caja que cabe en la hoja, no es mínima
 *     ni es la hoja entera;
 *   · está en la página del punto, en la anterior o en la siguiente.
 *
 * @returns { fotos: [{ punto, pagina, caja, aproximada }], ilegible }
 */
export function interpretarFotos(texto, { marcas = {}, claves = {}, escaneos = [] } = {}) {
  const leido = soloElJson(texto);
  if (!leido || !Array.isArray(leido.fotos)) return { fotos: [], ilegible: true };
  const usadas = new Set(), fotos = [];
  const porPagina = {};
  const cerca = (punto, pagina) => punto.pagina == null || Math.abs(Number(punto.pagina) - Number(pagina)) <= 1;
  for (const f of leido.fotos) {
    const punto = f && typeof f.de === "string" ? claves[f.de.trim().toUpperCase()] : null;
    if (!punto) continue;
    if (f.foto != null) {
      const n = Number(f.foto), marca = marcas[n];
      if (!Number.isInteger(n) || !marca || usadas.has(n) || !cerca(punto, marca.pagina)) continue;
      usadas.add(n);
      fotos.push({ punto, pagina: marca.pagina, caja: marca.caja, aproximada: false });
      continue;
    }
    const pagina = Number(f.pagina);
    if (!lista(escaneos).map(Number).includes(pagina) || !cerca(punto, pagina)) continue;
    const c = lista(f.caja).map(Number);
    if (c.length !== 4 || !c.every(n => Number.isFinite(n) && n >= 0 && n <= 1000)) continue;
    const caja = [Math.min(c[0], c[2]), Math.min(c[1], c[3]), Math.max(c[0], c[2]), Math.max(c[1], c[3])].map(Math.round);
    if (ancho(caja) < FOTO_MINIMA.ancho || alto(caja) < FOTO_MINIMA.alto || superficie(caja) < FOTO_MINIMA.superficie || superficie(caja) >= HOJA_ENTERA * 1e6) continue;
    porPagina[pagina] = porPagina[pagina] || [];
    // Dos cajas casi iguales son la misma foto dicha dos veces.
    if (porPagina[pagina].length >= TOPE_DE_FOTOS_POR_PAGINA || porPagina[pagina].some(otra => casiLaMisma(otra, caja))) continue;
    porPagina[pagina].push(caja);
    fotos.push({ punto, pagina, caja, aproximada: true });
  }
  return { fotos, ilegible: false };
}

// ── Guardarlas ──

/** Dónde se guarda un recorte: en la carpeta de fotos de su lista (la migración 521 no acepta otra). */
export function rutaDeLaFoto(documento, pagina, orden, ahora = Date.now()) {
  return `entrega/${documento.lead_id}/${documento.recorrida_id}/fotos/d${documento.id}-p${pagina}-${orden}-${ahora}.jpg`;
}

/** Las páginas de un documento en las que todavía no se buscaron las fotos. */
export function paginasSinBuscar(documento) {
  const total = Number(documento?.paginas) || 0;
  const hechas = new Set(lista(documento?.fotos_paginas).map(Number));
  return Array.from({ length: total }, (_, i) => i + 1).filter(n => !hechas.has(n));
}

/** ¿Hay que ofrecer «Traer las fotos» en este documento? Solo si NOVA ya lo leyó y le quedan páginas sin buscar. */
export const faltanSusFotos = documento => !!documento?.leido_at && paginasSinBuscar(documento).length > 0;

export const fotosDice = n => (Number(n) === 1 ? "1 foto" : `${Number(n) || 0} fotos`);

/** Cómo termina la búsqueda, en una frase. */
export function fraseDeLasFotos({ fotos = 0, aproximadas = 0, pendientes = [] } = {}, nombre = "") {
  const de = nombre ? ` de «${nombre}»` : "";
  const faltan = lista(pendientes);
  const partes = [];
  if (fotos) partes.push(`Se ${fotos === 1 ? "trajo" : "trajeron"} ${fotosDice(fotos)}${de}.`);
  // «No se encontró ninguna» se dice solo si se pudo buscar en todas las páginas.
  else if (!faltan.length) partes.push(`No se encontró ninguna foto${de} que sea de una observación.`);
  if (aproximadas) partes.push(`${aproximadas === 1 ? "Una salió" : `${aproximadas} salieron`} de una página escaneada: el recorte es aproximado, miralo.`);
  if (faltan.length) partes.push(`${faltan.length === 1 ? `En la página ${faltan[0]}` : `En las páginas ${faltan.join(", ")}`} no se pudieron buscar las fotos${fotos ? "" : de}: tocá «Traer las fotos» para probar de nuevo.`);
  return partes.join(" ");
}
