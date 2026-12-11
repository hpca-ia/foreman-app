// EDITAR LO DIBUJADO: elegir una forma, moverla, cambiarle el tamaño, y el
// borrador. Reglas y cuentas, sin pantalla ni base.
//
// Hernán, 10/12/2026, al probar el mark-up: «no permite editar las formas
// dibujadas, quiero poder hacer líneas rectas, borrar con borrador y editar
// sus formas, cuadros de texto aparte del texto normal».
//
// Una forma es un dibujo mientras se trabaja: { clave, id, tipo, trazo, color,
// texto, x, y }. `clave` la distingue en la pantalla; `id` lo tienen solo las
// que ya estaban guardadas. Todo va de 0 a 1 sobre la hoja, como en marcas.js.
import { ANCHO_DE_LA_CAPA, anclaDe, cajaDelCuadro, distanciaALaTinta, medirAOjo, letraDe, llevaLetra } from "./marcas.js";

const redondear = n => Math.round(n * 100000) / 100000;
const entre01 = n => Math.max(0, Math.min(1, Number(n) || 0));

/**
 * Las que se estiran por sus dos puntas, y las que se estiran por sus cuatro
 * esquinas. El trazo a mano alzada, por las esquinas del marco que lo rodea
 * (Hernán, 11/12/2026: «la opción de escoger el elemento del freehand para
 * editar no funciona»: elegido, no se veía nada de dónde agarrarlo). El texto
 * solo se mueve: su tamaño es el de la letra.
 */
const DE_DOS_PUNTAS = ["linea", "flecha"];
const DE_CUATRO_ESQUINAS = ["rect", "nube", "cuadro"];
const A_MANO = "lapiz";
/** Lo más chico que puede quedar un lado al estirar, de 0 a 1: menos que eso ya no se ve. */
const LADO_MINIMO = 0.004;

let serie = 0;
/** Una clave nueva para una forma de esta sesión. */
export const claveNueva = () => { serie += 1; return `n${serie}`; };

/** La forma con su ancla —dónde va su número—, que cambia cuando cambia de lugar. */
export const conAncla = forma => ({ ...forma, ...anclaDe(forma.tipo, forma.trazo) });

/** Una marca guardada, como forma para editarla. */
export const formaDe = marca => ({
  clave: `g${marca.id}`, id: marca.id, tipo: marca.tipo, trazo: marca.trazo, color: marca.color || null, texto: marca.texto || null,
  x: marca.x, y: marca.y,
  // El tamaño de la letra, solo en lo escrito y solo si se eligió uno: sin anotar es la mediana.
  ...(llevaLetra(marca) && marca.letra != null ? { letra: letraDe(marca) } : {}),
});

/** Los lados de una forma de cuatro esquinas, de 0 a 1. El cuadro de texto, como se ve (crece con lo escrito). */
function ladosDe(forma, alto, medir) {
  const t = forma.trazo;
  if (forma.tipo === "cuadro") {
    const c = cajaDelCuadro(forma, alto, medir);
    return { izq: c.izq / ANCHO_DE_LA_CAPA, arr: c.arr / alto, der: (c.izq + c.ancho) / ANCHO_DE_LA_CAPA, aba: (c.arr + c.alto) / alto };
  }
  const a = t[0], b = t[t.length - 1];
  return { izq: Math.min(a[0], b[0]), arr: Math.min(a[1], b[1]), der: Math.max(a[0], b[0]), aba: Math.max(a[1], b[1]) };
}
const esquinasDe = l => ({ no: [l.izq, l.arr], ne: [l.der, l.arr], se: [l.der, l.aba], so: [l.izq, l.aba] });
const OPUESTA = { no: "se", ne: "so", se: "no", so: "ne" };

/**
 * El marco que rodea a un trazo a mano alzada, de 0 a 1: se dibuja alrededor
 * del trazo elegido —que se note que está elegido— y de sus esquinas se estira.
 * @returns { izq, arr, der, aba } o null si la forma no es un trazo a mano o es apenas un punto
 */
export function marcoDe(forma) {
  const t = Array.isArray(forma?.trazo) ? forma.trazo : [];
  if (forma?.tipo !== A_MANO || t.length < 2) return null;
  let izq = 1, der = 0, arr = 1, aba = 0;
  for (const p of t) { izq = Math.min(izq, p[0]); der = Math.max(der, p[0]); arr = Math.min(arr, p[1]); aba = Math.max(aba, p[1]); }
  return der - izq < LADO_MINIMO && aba - arr < LADO_MINIMO ? null : { izq, arr, der, aba };
}

/**
 * De dónde se agarra una forma para cambiarle el tamaño: las dos puntas de una
 * línea o una flecha; las cuatro esquinas de un rectángulo, una nube o un
 * cuadro de texto; y las cuatro esquinas del marco de un trazo a mano alzada.
 * El texto no tiene: solo se mueve.
 * @returns [{ id, x, y }] de 0 a 1
 */
export function manijasDe(forma, alto, medir = medirAOjo) {
  const t = Array.isArray(forma?.trazo) ? forma.trazo : [];
  if (!t.length) return [];
  if (DE_DOS_PUNTAS.includes(forma.tipo)) {
    const a = t[0], b = t[t.length - 1];
    return [{ id: "a", x: a[0], y: a[1] }, { id: "b", x: b[0], y: b[1] }];
  }
  if (DE_CUATRO_ESQUINAS.includes(forma.tipo)) {
    return Object.entries(esquinasDe(ladosDe(forma, alto, medir))).map(([id, [x, y]]) => ({ id, x, y }));
  }
  const marco = marcoDe(forma);
  return marco ? Object.entries(esquinasDe(marco)).map(([id, [x, y]]) => ({ id, x, y })) : [];
}

/** La manija que se tocó: la más cercana, a menos de `tolerancia` (en unidades de la capa). */
export function manijaTocada(forma, punto, alto, tolerancia = 16, medir = medirAOjo) {
  if (!punto) return null;
  let mejor = null, menor = Infinity;
  for (const m of manijasDe(forma, alto, medir)) {
    const d = Math.hypot((m.x - punto.x) * ANCHO_DE_LA_CAPA, (m.y - punto.y) * alto);
    if (d < menor) { menor = d; mejor = m.id; }
  }
  return menor <= tolerancia ? mejor : null;
}

/**
 * La forma corrida `dx, dy` (de 0 a 1). No se sale de la hoja: se frena en el
 * borde, entera, sin deformarse.
 */
export function moverForma(forma, dx = 0, dy = 0) {
  const t = Array.isArray(forma?.trazo) ? forma.trazo : [];
  if (!t.length) return forma;
  let izq = 1, der = 0, arr = 1, aba = 0;
  for (const p of t) { izq = Math.min(izq, p[0]); der = Math.max(der, p[0]); arr = Math.min(arr, p[1]); aba = Math.max(aba, p[1]); }
  const mx = Math.max(-izq, Math.min(1 - der, Number(dx) || 0));
  const my = Math.max(-arr, Math.min(1 - aba, Number(dy) || 0));
  if (!mx && !my) return forma;
  return conAncla({ ...forma, trazo: t.map(p => [redondear(p[0] + mx), redondear(p[1] + my)]) });
}

/**
 * La forma con una de sus manijas llevada a `punto`: la otra punta —o la
 * esquina opuesta— se queda donde está. Si quedaría demasiado chica, no cambia.
 * Se le pasa siempre la forma como estaba al empezar a estirar.
 */
export function estirarForma(forma, manija, punto, alto, medir = medirAOjo) {
  const t = Array.isArray(forma?.trazo) ? forma.trazo : [];
  if (!t.length || !punto) return forma;
  const p = [redondear(entre01(punto.x)), redondear(entre01(punto.y))];
  if (DE_DOS_PUNTAS.includes(forma.tipo) && (manija === "a" || manija === "b")) {
    const fija = manija === "a" ? t[t.length - 1] : t[0];
    if (Math.hypot(p[0] - fija[0], p[1] - fija[1]) < LADO_MINIMO) return forma;
    return conAncla({ ...forma, trazo: manija === "a" ? [p, fija] : [fija, p] });
  }
  if (DE_CUATRO_ESQUINAS.includes(forma.tipo) && OPUESTA[manija]) {
    const fija = esquinasDe(ladosDe(forma, alto, medir))[OPUESTA[manija]].map(redondear);
    if (Math.abs(p[0] - fija[0]) < LADO_MINIMO || Math.abs(p[1] - fija[1]) < LADO_MINIMO) return forma;
    return conAncla({ ...forma, trazo: [fija, p] });
  }
  const marco = OPUESTA[manija] ? marcoDe(forma) : null;
  if (marco) {
    // El trazo a mano alzada: todos sus puntos se acercan a la esquina opuesta —o se alejan— lo mismo que la que
    // se lleva. No se da vuelta ni se achica hasta desaparecer; y un trazo derecho, sin ancho o sin alto, se
    // estira solo a lo largo.
    const fija = esquinasDe(marco)[OPUESTA[manija]], llevada = esquinasDe(marco)[manija];
    const cuanto = (hasta, desde, lado) => (Math.abs(lado) < LADO_MINIMO ? 1 : Math.max(LADO_MINIMO / Math.abs(lado), (hasta - desde) / lado));
    const kx = cuanto(p[0], fija[0], llevada[0] - fija[0]), ky = cuanto(p[1], fija[1], llevada[1] - fija[1]);
    if (kx === 1 && ky === 1) return forma;
    return conAncla({ ...forma, trazo: t.map(q => [redondear(entre01(fija[0] + (q[0] - fija[0]) * kx)), redondear(entre01(fija[1] + (q[1] - fija[1]) * ky))]) });
  }
  return forma;
}

/** Un toque con el cuadro de texto: un cuadro de tamaño cómodo para esa letra desde donde se tocó, sin salirse de la hoja. */
export function cuadroPorDefecto(punto, alto, { ancho = 240, altoDelCuadro = 60, letra = 1 } = {}) {
  const w = Math.min(1, (ancho * letra) / ANCHO_DE_LA_CAPA), h = Math.min(1, (altoDelCuadro * letra) / alto);
  const x = Math.min(entre01(punto?.x), 1 - w), y = Math.min(entre01(punto?.y), 1 - h);
  return [[redondear(x), redondear(y)], [redondear(x + w), redondear(y + h)]];
}

// ── El borrador ──────────────────────────────────────────────────────────────

/** El pedazo de un tramo que cae adentro de un círculo: [t0, t1] entre 0 y 1, o null si no lo toca. */
function tramoAdentro(a, b, c, r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], fx = a[0] - c[0], fy = a[1] - c[1];
  const A = dx * dx + dy * dy, C = fx * fx + fy * fy - r * r;
  if (A < 1e-12) return C <= 0 ? [0, 1] : null;
  const B = 2 * (fx * dx + fy * dy);
  const disc = B * B - 4 * A * C;
  if (disc < 0) return null;
  const raiz = Math.sqrt(disc);
  const t0 = (-B - raiz) / (2 * A), t1 = (-B + raiz) / (2 * A);
  if (t1 < 0 || t0 > 1) return null;
  return [Math.max(0, t0), Math.min(1, t1)];
}
const entre = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const largoDe = p => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);

/**
 * El lápiz, sin lo que tocó el borrador: los pedazos que quedan, cada uno un
 * trazo. Se corta justo en el borde del borrador, no en el punto más cercano.
 * @param radio  el del borrador, en unidades de la capa
 * @returns [trazo, …] (vacío si se borró entero), o null si no lo tocó
 */
export function cortarLapiz(trazo = [], punto, alto, radio) {
  const P = (Array.isArray(trazo) ? trazo : []).map(q => [Number(q[0]) * ANCHO_DE_LA_CAPA, Number(q[1]) * alto]);
  if (!P.length || !punto) return null;
  const c = [punto.x * ANCHO_DE_LA_CAPA, punto.y * alto];
  if (P.length === 1) return Math.hypot(P[0][0] - c[0], P[0][1] - c[1]) <= radio ? [] : null;
  const pedazos = [];
  let actual = [], toco = false;
  const cerrar = () => { if (actual.length >= 2) pedazos.push(actual); actual = []; };
  for (let i = 0; i < P.length - 1; i += 1) {
    const a = P[i], b = P[i + 1];
    const corte = tramoAdentro(a, b, c, radio);
    if (!corte) { if (!actual.length) actual.push(a); actual.push(b); continue; }
    toco = true;
    if (corte[0] > 0) { if (!actual.length) actual.push(a); actual.push(entre(a, b, corte[0])); }
    cerrar();
    if (corte[1] < 1) actual = [entre(a, b, corte[1]), b];
  }
  cerrar();
  if (!toco) return null;
  // Un resto de menos de 3 unidades es una mota: no queda.
  return pedazos.filter(p => largoDe(p) >= 3).map(p => p.map(([x, y]) => [redondear(entre01(x / ANCHO_DE_LA_CAPA)), redondear(entre01(y / alto))]));
}

/**
 * El borrador pasa por un punto. Una forma que toca —su tinta: adentro de una
 * nube o un rectángulo no hay nada que borrar— se va entera; al lápiz le borra
 * solo lo que toca, y queda en pedazos (el primero sigue siendo el mismo
 * dibujo; los demás son nuevos).
 * @param radio  el del borrador, en unidades de la capa
 * @returns las formas que quedan; el mismo arreglo si no tocó nada
 */
export function pasarLaGoma(formas = [], punto, alto, radio, medir = medirAOjo) {
  if (!punto) return formas;
  let cambio = false;
  const quedan = [];
  for (const f of formas) {
    if (f?.tipo === "lapiz") {
      const pedazos = cortarLapiz(f.trazo, punto, alto, radio);
      if (!pedazos) { quedan.push(f); continue; }
      cambio = true;
      pedazos.forEach((trazo, i) => quedan.push(conAncla(i === 0 ? { ...f, trazo } : { ...f, id: undefined, clave: claveNueva(), trazo })));
      continue;
    }
    if (f && distanciaALaTinta(f, punto, alto, medir) <= radio) { cambio = true; continue; }
    quedan.push(f);
  }
  return cambio ? quedan : formas;
}

// ── Qué cambió ───────────────────────────────────────────────────────────────

const igual = (a, b) => a.tipo === b.tipo && (a.color || null) === (b.color || null) && (a.texto || "") === (b.texto || "")
  && letraDe(a) === letraDe(b) && JSON.stringify(a.trazo) === JSON.stringify(b.trazo);

/**
 * Qué cambió al dibujar, para guardar solo eso: las formas nuevas, las
 * guardadas que se movieron o cambiaron, y las guardadas que se borraron.
 * @param antes  las formas guardadas con las que se empezó
 * @param ahora  las formas al terminar (las guardadas conservan su `id`)
 * @returns { nuevas, cambiadas, borradas }
 */
export function cambiosDelDibujo(antes = [], ahora = []) {
  const guardadas = new Map((Array.isArray(antes) ? antes : []).filter(a => a?.id != null).map(a => [a.id, a]));
  const siguen = new Set();
  const nuevas = [], cambiadas = [];
  for (const f of Array.isArray(ahora) ? ahora : []) {
    if (!f) continue;
    if (f.id == null || !guardadas.has(f.id)) { nuevas.push(f); continue; }
    siguen.add(f.id);
    if (!igual(f, guardadas.get(f.id))) cambiadas.push(f);
  }
  return { nuevas, cambiadas, borradas: [...guardadas.values()].filter(a => !siguen.has(a.id)) };
}

/** ¿Cambió algo? */
export function hayCambios(antes = [], ahora = []) {
  const c = cambiosDelDibujo(antes, ahora);
  return c.nuevas.length + c.cambiadas.length + c.borradas.length > 0;
}
