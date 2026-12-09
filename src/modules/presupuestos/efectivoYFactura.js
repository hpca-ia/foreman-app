// EFECTIVO Y FACTURA: LAS DOS FORMAS DE PAGO DE UN PRESUPUESTO.
//
// Hernán, 9/12/2026: «va a tener dos tipos de rubros, los que no tienen IVA y
// se pagan en efectivo y los que sí tienen IVA y se pagan mediante factura.
// Pero no se escoge rubro a rubro sino entre capítulos un porcentaje del
// capítulo, por ejemplo en estructura se podrá pagar en efectivo el 30 % del
// valor… Entonces vamos a tener dos totales, uno de los valores más IVA y
// otro de los valores sin IVA… y un gran total.» Y lo precisó ese mismo día:
// «el 30 % es un aproximado, el presupuesto es referencial… La realidad se
// verá en control de obra, cuánto pagado en efectivo y cuánto contra factura
// al final de la obra».
//
// Cómo queda:
//   · Cada capítulo puede decir qué parte de su valor se paga en efectivo, en
//     porcentaje. Esa parte no lleva IVA. El resto va con factura y lleva el
//     IVA del presupuesto.
//   · Los honorarios se facturan enteros: se calculan sobre todo el costo
//     directo, como siempre, y llevan IVA.
//   · Al pie salen el total con factura (con su IVA), el total en efectivo y
//     el gran total, que es la suma de los dos.
//
// El porcentaje vive en la lista de capítulos del presupuesto
// (`presupuestos.capitulos[].efectivo_pct`) y ESE ES EL ÚNICO LUGAR donde se
// dice, igual que la marca de los opcionales: no hay dos datos que puedan
// dejar de coincidir.
//
// Y RUBROS SUELTOS (Hernán, 9/12/2026: «sí se necesita marcar o bien todo el
// capítulo o también rubros sueltos»). Un rubro marcado
// (`presupuesto_items.en_efectivo`, migración 214) va ENTERO en efectivo, y el
// porcentaje del capítulo se aplica sobre lo que queda: los demás rubros. Para
// todo el capítulo se escribe 100.
//
// EL PORCENTAJE SE DICE POR CAPÍTULO, NUNCA SE REPARTE RUBRO POR RUBRO. Es
// aproximado: repartirlo entre los rubros sería escribir, al lado de cada
// precio, un número que nadie dio. Por eso con una parte en efectivo el IVA
// no puede ir «en cada rubro»: va al pie. El rubro marcado sí se dice, porque
// eso lo eligió alguien.
//
// Un presupuesto sin parte en efectivo no cambia en nada: todo vale lo mismo
// que antes y estas funciones no agregan ningún renglón.
//
// Sin base de datos: números que entran, números que salen.

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;

/** El porcentaje en efectivo de un capítulo: entre 0 y 100, con dos decimales como mucho. */
export function pctEfectivo(capitulo) {
  const p = Number(capitulo?.efectivo_pct);
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.min(100, r2(p));
}

/** ¿Algún capítulo de la lista tiene una parte en efectivo? */
export const hayEfectivo = (capitulos = []) => (capitulos || []).some(c => pctEfectivo(c) > 0);

/**
 * Lo que se escribió en la casilla, como porcentaje: acepta la coma y el
 * signo %, y lo deja entre 0 y 100. Vacío o algo que no es un número, 0.
 */
export function leerPorcentaje(texto) {
  const p = Number(String(texto ?? "").replace("%", "").replace(",", ".").trim());
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.min(100, r2(p));
}

/**
 * Ponerle a un capítulo su porcentaje en efectivo, o quitárselo (0).
 *
 * @returns la lista nueva; o la misma si no hay nada que cambiar
 */
export function conPorcentaje(capitulos = [], nombre, pct) {
  const cap = (capitulos || []).find(c => c.nombre === nombre);
  const nuevo = leerPorcentaje(pct);
  if (!cap || pctEfectivo(cap) === nuevo) return capitulos;
  return capitulos.map(c => {
    if (c !== cap) return c;
    const { efectivo_pct, ...sinEso } = c;
    return nuevo > 0 ? { ...sinEso, efectivo_pct: nuevo } : sinEso;
  });
}

/** ¿Este rubro está marcado para pagarse entero en efectivo? */
export const esEnEfectivo = rubro => rubro?.en_efectivo === true;

/**
 * CUÁNTO VA EN EFECTIVO Y CUÁNTO CON FACTURA, capítulo por capítulo.
 *
 * De cada capítulo: sus rubros marcados van enteros, y sobre los demás se
 * aplica el porcentaje del capítulo. Cada capítulo redondea lo suyo a centavos
 * y el total en efectivo es la suma de esos redondeos: así el cuadro de
 * capítulos suma lo que dice el pie.
 *
 * @param items      los rubros QUE SUMAN (sin los de capítulos opcionales), con su `total` sin IVA
 * @param capitulos  la lista de capítulos del presupuesto
 * @returns { hay, conRubros, subtotal, efectivo, factura,
 *            capitulos: [{ nombre, subtotal, rubros, marcados, pct, efectivo, factura }] }
 *          — solo los capítulos que tienen parte en efectivo. `rubros` es cuántos
 *          están marcados y `marcados` lo que suman; `conRubros`, si hay alguno.
 */
export function parteEnEfectivo(items = [], capitulos = []) {
  const todos = items || [];
  const subtotal = r2(todos.reduce((s, i) => s + n(i.total), 0));
  const lista = capitulos || [];
  // Un capítulo opcional no suma en el presupuesto: tampoco lleva parte en efectivo.
  const opcionales = new Set(lista.filter(c => c?.opcional).map(c => c.nombre));
  // Los de la lista, en su orden; y después cualquier otro que tengan los rubros.
  const nombres = [...new Set([...lista.map(c => c.nombre), ...todos.map(i => i.capitulo || "")])].filter(x => !opcionales.has(x));
  const filas = [];
  for (const nombre of nombres) {
    const suyos = todos.filter(i => (i.capitulo || "") === nombre);
    const delCap = r2(suyos.reduce((s, i) => s + n(i.total), 0));
    const enteros = suyos.filter(esEnEfectivo);
    const marcados = r2(enteros.reduce((s, i) => s + n(i.total), 0));
    const pct = pctEfectivo(lista.find(c => c.nombre === nombre));
    const efectivo = r2(marcados + (delCap - marcados) * pct / 100);
    if (!efectivo) continue;
    filas.push({ nombre, subtotal: delCap, rubros: enteros.length, marcados, pct, efectivo, factura: r2(delCap - efectivo) });
  }
  const efectivo = r2(filas.reduce((s, f) => s + f.efectivo, 0));
  return { hay: efectivo !== 0, conRubros: filas.some(f => f.rubros > 0), subtotal, efectivo, factura: r2(subtotal - efectivo), capitulos: filas };
}

/**
 * EL CUADRO «FORMA DE PAGO POR CAPÍTULO» del documento: sus columnas y sus
 * renglones, iguales en el PDF y en el Excel. Sin rubros marcados dice el
 * porcentaje y el valor del capítulo; con rubros marcados, cuánto suman ellos
 * y qué porcentaje va sobre lo demás.
 *
 * @returns { conRubros, columnas: [5 títulos], filas: [{ nombre, rubros, marcados, pct, subtotal, efectivo, factura }] }
 */
export function cuadroDePago(pago) {
  const conRubros = !!pago?.conRubros;
  return {
    conRubros,
    columnas: conRubros
      ? ["Capítulo", "Rubros en efectivo", "% del resto", "En efectivo", "Con factura"]
      : ["Capítulo", "% en efectivo", "Valor", "En efectivo", "Con factura"],
    filas: pago?.capitulos || [],
  };
}

/** Cómo se lee, en una línea, la parte en efectivo de un capítulo: «2 rubros y 30 % del resto». */
export function comoSePaga(fila) {
  const r = n(fila?.rubros), p = n(fila?.pct);
  const rubros = r === 1 ? "1 rubro" : `${r} rubros`;
  if (r > 0 && p > 0) return `${rubros} y ${tasa(p)} % del resto`;
  if (r > 0) return rubros;
  return `${tasa(p)} %`;
}

/** Lo que se le agrega a la descripción de un rubro marcado, en el documento. */
export const MARCA_EN_EFECTIVO = "(en efectivo)";

const tasa = v => n(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });

/**
 * LOS RENGLONES DEL PIE cuando hay una parte en efectivo. Los escriben igual
 * la pantalla, el PDF, el Excel y lo que ve el cliente: los nombres salen de
 * acá para que no digan una cosa en un lado y otra en otro.
 *
 * @param tot  lo que devuelve totalesPresupuesto() con su parte en efectivo
 * @returns [] si no hay parte en efectivo; si no, en orden:
 *          factura (con sus honorarios), iva (si lleva), totalFactura, efectivo y total
 */
export function renglonesDePago(tot) {
  if (!tot || !(n(tot.efectivo) > 0)) return [];
  const conIva = n(tot.iva_pct) > 0;
  return [
    { k: "factura", etiqueta: "Con factura", monto: tot.facturado },
    conIva && { k: "iva", etiqueta: `IVA (${tasa(tot.iva_pct)} %) de lo facturado`, monto: tot.iva },
    conIva && { k: "totalFactura", etiqueta: "Total con factura", monto: tot.total_factura },
    { k: "efectivo", etiqueta: "Total en efectivo, sin IVA", monto: tot.efectivo },
    { k: "total", etiqueta: "GRAN TOTAL", monto: tot.total },
  ].filter(Boolean);
}

/** Cómo se lee el porcentaje de un capítulo: «30 %», «12,5 %». */
export const porcentajeDice = pct => `${tasa(pct)} %`;

/** Lo que se le aclara a quien lee el documento. Son sus palabras del 9/12/2026. */
export const NOTA_REFERENCIAL = "La parte en efectivo es referencial. Lo pagado en efectivo y lo pagado contra factura se liquidan en el control de obra.";
