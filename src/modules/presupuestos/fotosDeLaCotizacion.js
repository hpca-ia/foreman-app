// LAS FOTOS DE UNA COTIZACIÓN, PARA EL ANEXO DEL PRESUPUESTO.
//
// Hernán, 30/12/2026: «en presupuestos ingresé una cotización que lleva fotos
// y descripción, me gustaría poner esos elementos como anexos, las fotos y
// descripción para que el cliente vea lo cotizado, sin los precios, ya que en
// presupuesto los variamos para arriba». Y enseguida: «podría escoger cuál es
// el documento a sacar fotos y descripción y ahí lo organices en la
// exportación».
//
// DE DÓNDE SALE CADA COSA, para que al cliente no le llegue un precio del
// proveedor:
//   · la FOTO sale del PDF de la cotización, tal como está guardada adentro;
//   · la DESCRIPCIÓN es la del rubro del presupuesto, no la del papel. Al lado
//     de cada foto el papel trae la descripción mezclada con la cantidad, el
//     precio y el total: separarlos a ojo es justo donde se cuela un precio.
//
// CÓMO SE SABE DE QUÉ RUBRO ES UNA FOTO. Por lo que el papel dice al lado: si
// las palabras del rubro están en ese texto, la foto es suya. No se guía por
// el orden ni por el número, que se mueven. Probado con sus dos cotizaciones
// de ese día: 16 rubros, 16 fotos, cada una con la suya.
//
// Lo que no se pudo emparejar no sale: una foto en el rubro equivocado es peor
// que un rubro sin foto.
//
// Sin base, sin pantalla y sin lector de PDF: se puede probar. El lector le
// pasa lo que encontró (leerFotosDelPdf.js).

const n = v => Number(v) || 0;
const texto = v => String(v ?? "").trim();
const llano = s => texto(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Las palabras que cuentan: sin «de», «la», «en». */
export const palabrasDe = s => new Set(llano(s).split(" ").filter(w => w.length > 2));

// ── DÓNDE ESTÁ CADA IMAGEN EN LA HOJA ─────────────────────────────────────

const por = (a, b) => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];

/**
 * Las imágenes de una hoja con su lugar, siguiendo las órdenes de dibujo del
 * PDF: cada imagen se pinta en un cuadro de 1×1 y la matriz vigente dice dónde
 * cae y de qué tamaño.
 *
 * @param OPS    los números de cada orden (pdfjs.OPS)
 * @param lista  { fnArray, argsArray } de la hoja
 * @returns [{ id, x, y, w, h, pw, ph }] en puntos, con el origen abajo a la
 *          izquierda; pw y ph son los píxeles reales de la imagen
 */
export function cajasDeLaPagina(OPS, { fnArray = [], argsArray = [] } = {}) {
  const pila = [];
  let m = [1, 0, 0, 1, 0, 0];
  const cajas = [];
  fnArray.forEach((fn, k) => {
    const a = argsArray[k];
    if (fn === OPS.save) pila.push(m);
    else if (fn === OPS.restore) m = pila.pop() || m;
    else if (fn === OPS.transform) m = por(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { pila.push(m); if (Array.isArray(a?.[0]) && a[0].length === 6) m = por(m, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) m = pila.pop() || m;
    else if (fn === OPS.paintImageXObject || (OPS.paintJpegXObject && fn === OPS.paintJpegXObject)) {
      const xs = [m[4], m[0] + m[4], m[2] + m[4], m[0] + m[2] + m[4]];
      const ys = [m[5], m[1] + m[5], m[3] + m[5], m[1] + m[3] + m[5]];
      const x = Math.min(...xs), y = Math.min(...ys);
      cajas.push({ id: a?.[0], x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, pw: n(a?.[1]), ph: n(a?.[2]) });
    }
  });
  return cajas;
}

/**
 * ¿Puede ser la foto de un producto? No lo es un ícono ni una raya, y tampoco
 * la hoja entera escaneada: de un escaneo no se puede recortar nada.
 */
export function puedeSerFoto(caja, pagina = {}) {
  if (!caja) return false;
  if (n(caja.pw) < 48 || n(caja.ph) < 48 || n(caja.w) < 18 || n(caja.h) < 18) return false;
  const hoja = n(pagina.ancho) * n(pagina.alto);
  return !(hoja > 0 && caja.w * caja.h > hoja * 0.45);
}

/** Hasta dónde se lee hacia abajo o hacia arriba de una foto que no tiene vecina (puntos). */
const HUECO = 40;
const HOLGURA = 6;

/**
 * Cada foto con el texto que el papel trae a su derecha, en su renglón.
 *
 * No se sabe si el papel alinea la foto con el primer renglón del texto o la
 * centra en su fila, así que se leen las dos maneras y cada una da su texto:
 * el emparejamiento se queda con la que más se parece.
 *
 * @param paginas [{ numero, ancho, alto, cajas: [{ x, y, w, h, pw, ph, imagen }], textos: [{ s, x, y }] }]
 * @returns [{ pagina, caja, imagen, textos: [arriba, centrada] }] de arriba hacia abajo
 */
export function renglonesConFoto(paginas = []) {
  const salida = [];
  for (const pag of paginas) {
    const fotos = (pag.cajas || []).filter(c => puedeSerFoto(c, pag)).sort((a, b) => b.y - a.y || a.x - b.x);
    for (const c of fotos) {
      const columna = fotos.filter(o => o !== c && o.x < c.x + c.w && o.x + o.w > c.x);
      const arriba = columna.filter(o => o.y > c.y).sort((a, b) => a.y - b.y)[0];
      const abajo = columna.filter(o => o.y < c.y).sort((a, b) => b.y - a.y)[0];
      const alLado = (pag.textos || []).filter(t => texto(t.s) && t.x >= c.x + c.w - 2);
      const une = (techo, piso) => alLado.filter(t => t.y <= techo && t.y > piso).map(t => t.s).join(" ");
      const alineada = une(c.y + c.h + HOLGURA, Math.max(abajo ? abajo.y + abajo.h + HOLGURA : -Infinity, c.y - HUECO));
      const centrada = une(arriba ? (arriba.y + c.y + c.h) / 2 : c.y + c.h + HUECO, abajo ? (abajo.y + abajo.h + c.y) / 2 : c.y - HUECO);
      salida.push({ pagina: pag.numero, caja: c, imagen: c.imagen || null, textos: [alineada, centrada] });
    }
  }
  return salida;
}

// ── DE QUÉ RUBRO ES CADA FOTO ─────────────────────────────────────────────

/** Qué parte de las palabras del rubro tiene que estar al lado de la foto. */
export const MINIMO = 0.85;
/** Con menos palabras que estas no se puede decir de quién es: «Silla» está en diez renglones. */
export const PALABRAS_MINIMAS = 3;

/**
 * Cada rubro con su foto, mirando juntos todos los documentos elegidos.
 *
 * DOS COTIZACIONES TRAEN MUEBLES PARECIDOS. En las de ese día, cinco de los
 * seis productos de una estaban también en la otra, y un rubro de la primera
 * se parecía en un 94 % a una foto de la segunda. Por eso:
 *   · cada foto va primero a un solo rubro, el que más se le parece;
 *   · un rubro que quedó sin foto comparte la de otro solo si es EXACTAMENTE
 *     lo mismo (todas sus palabras están al lado de esa foto): el mismo mueble
 *     cotizado dos veces. Parecido no alcanza: sería la foto de otro color o
 *     de otra medida.
 *
 * @param items      los rubros del presupuesto ({ id, descripcion, orden })
 * @param renglones  renglonesConFoto() de todos los documentos, uno atrás de otro
 * @returns { pares: [{ item, renglon, indice, puntaje, compartida }], sobran }
 *   `sobran`: las imágenes que no quedaron con ningún rubro (el logo del
 *   proveedor es siempre una).
 */
export function emparejarFotos({ items = [], renglones = [], minimo = MINIMO } = {}) {
  const bolsas = renglones.map(r => (r.textos || []).map(palabrasDe));
  const enOrden = [...items].sort((a, b) => n(a.orden) - n(b.orden));
  const candidatos = [];
  enOrden.forEach((item, k) => {
    const suyas = palabrasDe(item.descripcion);
    if (suyas.size < PALABRAS_MINIMAS) return;
    bolsas.forEach((bs, i) => {
      const p = Math.max(0, ...bs.map(b => { let c = 0; for (const w of suyas) if (b.has(w)) c++; return c / suyas.size; }));
      if (p >= minimo) candidatos.push({ k, i, p });
    });
  });
  // Primero lo más parecido; a igual parecido, en el orden del presupuesto y del papel.
  candidatos.sort((a, b) => b.p - a.p || a.k - b.k || a.i - b.i);
  const suFoto = new Map(), conDueno = new Set();
  for (const c of candidatos) {
    if (suFoto.has(c.k) || conDueno.has(c.i)) continue;
    suFoto.set(c.k, { ...c, compartida: false }); conDueno.add(c.i);
  }
  for (const c of candidatos) {
    if (suFoto.has(c.k) || c.p < 1) continue;
    suFoto.set(c.k, { ...c, compartida: true });
  }
  const pares = [...suFoto.values()].sort((a, b) => a.k - b.k)
    .map(c => ({ item: enOrden[c.k], renglon: renglones[c.i], indice: c.i, puntaje: c.p, compartida: c.compartida }));
  return { pares, sobran: renglones.length - conDueno.size };
}

// ── LA IMAGEN, EN PÍXELES QUE EL PDF NUEVO SABE ESCRIBIR ──────────────────

/**
 * La imagen como la entrega el lector, pasada a rojo-verde-azul-opacidad.
 * Lo transparente queda blanco: en el papel no hay fondo.
 * @returns { data, width, height } o null si no se entiende el formato
 */
export function aRGBA(img) {
  const w = n(img?.width), h = n(img?.height), d = img?.data;
  if (!(w > 0 && h > 0) || !d?.length) return null;
  const puntos = w * h;
  const out = new Uint8ClampedArray(puntos * 4);
  if (d.length === puntos * 4) {
    for (let i = 0; i < puntos * 4; i += 4) {
      const a = d[i + 3] / 255;
      out[i] = Math.round(d[i] * a + 255 * (1 - a));
      out[i + 1] = Math.round(d[i + 1] * a + 255 * (1 - a));
      out[i + 2] = Math.round(d[i + 2] * a + 255 * (1 - a));
      out[i + 3] = 255;
    }
  } else if (d.length === puntos * 3) {
    for (let i = 0, j = 0; j < puntos * 3; i += 4, j += 3) { out[i] = d[j]; out[i + 1] = d[j + 1]; out[i + 2] = d[j + 2]; out[i + 3] = 255; }
  } else if (d.length === ((w + 7) >> 3) * h) {
    // Un bit por punto, cada fila rellena hasta el byte.
    const fila = (w + 7) >> 3;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = (d[y * fila + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0;
      const i = (y * w + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = v; out[i + 3] = 255;
    }
  } else return null;
  return { data: out, width: w, height: h };
}

// ── LO QUE SE LE DICE A QUIEN EXPORTA ─────────────────────────────────────

/**
 * En palabras, qué se encontró en los documentos elegidos.
 * @param r { documentos, fotos, rubros, sobran }
 */
export function dichoDeLasFotos(r = {}) {
  const docs = Math.max(1, n(r.documentos)), fotos = n(r.fotos), rubros = n(r.rubros), sobran = n(r.sobran);
  const el = docs === 1 ? "Este documento" : "Estos documentos";
  if (!fotos) return { bien: false, texto: `${el} no ${docs === 1 ? "trae" : "traen"} fotos que se puedan sacar. Pasa cuando es un papel escaneado o una foto del papel: ahí la hoja entera es una sola imagen.` };
  if (!rubros) return { bien: false, texto: `${docs === 1 ? "Trae" : "Traen"} ${fotos === 1 ? "1 imagen" : `${fotos} imágenes`}, pero lo que dice al lado no coincide con la descripción de ningún rubro de este presupuesto. Si cambiaste las descripciones, la foto ya no encuentra su rubro.` };
  const base = rubros === 1 ? "1 rubro del presupuesto sale con su foto." : `${rubros} rubros del presupuesto salen con su foto.`;
  // El logo del proveedor es una imagen más y nunca tiene rubro: una por documento no se cuenta.
  const sueltas = sobran - docs;
  const resto = sueltas > 0 ? ` ${sueltas === 1 ? "Quedó 1 imagen" : `Quedaron ${sueltas} imágenes`} sin rubro: lo que dice al lado no coincide con ninguno del presupuesto.` : "";
  return { bien: true, texto: base + resto };
}
