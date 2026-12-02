// LA CUENTA DE LA CALCULADORA DEL PRESUPUESTO.
//
// Hernán, 1/12/2026: «calculadora en presupuestos como widget». Acá está solo
// la cuenta: recibe lo que se escribió —"12,5 × 3,2 + 40"— y devuelve el
// número. Sin base de datos y sin navegador, para probarla sola.
//
// No usa eval: lo escrito se lee signo por signo, y lo que no es una cuenta no
// se ejecuta, se rechaza.

const SIGNOS = { "×": "*", x: "*", X: "*", "·": "*", "÷": "/", ":": "/", "−": "-", "–": "-", "—": "-" };

/**
 * Un número como se escribe acá: con coma o con punto para los decimales
 * ("12,5" y "12.5" son lo mismo). Si trae los dos, o el mismo varias veces, es
 * un número copiado de la pantalla con sus miles ("1.234,56", "1.234.567"): el
 * último separador distinto es el decimal y los demás se sacan.
 * @returns el número, o null si no se entiende
 */
export function leerNumero(texto) {
  const t = String(texto);
  if (!/^[0-9.,]+$/.test(t) || !/[0-9]/.test(t)) return null;
  const puntos = (t.match(/\./g) || []).length, comas = (t.match(/,/g) || []).length;
  let limpio;
  if (puntos && comas) {
    const decimal = t.lastIndexOf(".") > t.lastIndexOf(",") ? "." : ",";
    if ((decimal === "." ? puntos : comas) > 1) return null;
    limpio = t.split(decimal === "." ? "," : ".").join("").replace(",", ".");
  } else if (puntos > 1 || comas > 1) {
    limpio = t.replace(/[.,]/g, "");
  } else {
    limpio = t.replace(",", ".");
  }
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

function partir(texto) {
  const piezas = [];
  const t = String(texto || "").replace(/\s+/g, "");
  for (let i = 0; i < t.length;) {
    const c = SIGNOS[t[i]] || t[i];
    if (/[0-9.,]/.test(c)) {
      let j = i;
      while (j < t.length && /[0-9.,]/.test(t[j])) j++;
      const n = leerNumero(t.slice(i, j));
      // Una coma sola al final es un número que se está empezando a escribir.
      if (n == null && j === t.length && !/[0-9]/.test(t.slice(i, j)) && j - i === 1) return "falta";
      if (n == null) return null;
      piezas.push({ n });
      i = j;
    } else if ("+-*/()%".includes(c)) {
      piezas.push({ s: c });
      i++;
    } else return null;
  }
  return piezas;
}

const FALTA = { falta: true };          // la cuenta todavía no está completa
const MAL = { mal: true };              // eso no es una cuenta
const ENTRE_CERO = { entreCero: true }; // dividir para cero

/**
 * Hace la cuenta.
 *
 * El porcentaje es el de una calculadora de mano: «200 + 15 %» son 230 (el
 * 15 % de lo que venía), «200 × 15 %» son 30, y «15 %» solo es 0,15.
 *
 * @returns {{ valor: number } | { error: string } | null} null mientras la
 *   cuenta está a medio escribir ("12 ×", "(3 +"): todavía no hay resultado, y
 *   tampoco es un error.
 */
export function calcular(texto) {
  const piezas = partir(texto);
  if (piezas == null) return { error: "No entiendo esa cuenta" };
  if (piezas === "falta" || !piezas.length) return null;
  let k = 0;
  const ve = () => piezas[k];
  const es = s => ve()?.s === s;

  function factor() {
    if (!ve()) throw FALTA;
    if (es("-")) { k++; const f = factor(); return { v: -f.v, pct: f.pct }; }
    if (es("+")) { k++; return factor(); }
    let v;
    if (es("(")) {
      k++;
      v = suma();
      if (es(")")) k++;
      else if (ve()) throw MAL;        // sin cerrar al final se da por cerrado
    } else if (ve().n != null) {
      v = ve().n; k++;
    } else throw MAL;
    if (es("%")) { k++; return { v: v / 100, pct: true }; }
    return { v, pct: false };
  }
  function producto() {
    let a = factor(), solo = true;
    while (es("*") || es("/") || es("(") || (ve() && ve().n != null)) {
      const dividir = es("/");
      if (es("*") || es("/")) k++;     // «2(3+4)» también multiplica
      const b = factor();
      if (dividir && b.v === 0) throw ENTRE_CERO;
      a = { v: dividir ? a.v / b.v : a.v * b.v, pct: false };
      solo = false;
    }
    return solo ? a : { v: a.v, pct: false };
  }
  function suma() {
    let a = producto().v;
    while (es("+") || es("-")) {
      const resta = es("-"); k++;
      const b = producto();
      const cuanto = b.pct ? a * b.v : b.v;
      a = resta ? a - cuanto : a + cuanto;
    }
    return a;
  }

  try {
    const v = suma();
    if (k < piezas.length) return { error: "No entiendo esa cuenta" };
    if (!Number.isFinite(v)) return { error: "Ese número es demasiado grande" };
    // Sin los restos de la coma flotante: 0,1 + 0,2 da 0,3 y no 0,30000000000000004.
    return { valor: Math.round(v * 1e10) / 1e10 };
  } catch (e) {
    if (e === FALTA) return null;
    if (e === ENTRE_CERO) return { error: "No se puede dividir para cero" };
    if (e === MAL) return { error: "No entiendo esa cuenta" };
    throw e;
  }
}

/** El resultado para leerlo: con los miles y la coma de acá, hasta seis decimales. */
export const paraLeer = v => Number(v).toLocaleString("es-EC", { maximumFractionDigits: 6 });

/**
 * El resultado para pegarlo en una casilla del presupuesto. Las casillas de
 * cantidad y precio son de número y solo aceptan "1234.56": sin miles y con
 * punto. Pegado como se lee ("1.234,56") la casilla queda vacía.
 */
export const paraPegar = v => String(Math.round(Number(v) * 1e6) / 1e6);

/** El resultado para seguir la cuenta con él: sin miles y con coma. */
export const paraSeguir = v => paraPegar(v).replace(".", ",");

/**
 * Dónde queda la calculadora al arrastrarla: se corre lo pedido, pero nunca
 * sale de la pantalla (queda entera adentro, con un margen), porque una
 * calculadora que se fue de la pantalla no se puede volver a agarrar.
 *
 * @param caja    dónde está ahora: { left, top, width, height }
 * @param corrida cuánto está corrida ahora de su lugar: { x, y }
 * @param mover   cuánto se la quiere mover: { x, y }
 * @param ventana { ancho, alto }
 * @returns la corrida nueva { x, y }
 */
export function dentroDeLaPantalla(caja, corrida, mover, ventana, margen = 8) {
  const entre = (v, a, b) => Math.min(Math.max(v, a), Math.max(a, b));
  const left = entre(caja.left + mover.x, margen, ventana.ancho - caja.width - margen);
  const top = entre(caja.top + mover.y, margen, ventana.alto - caja.height - margen);
  return { x: corrida.x + (left - caja.left), y: corrida.y + (top - caja.top) };
}
