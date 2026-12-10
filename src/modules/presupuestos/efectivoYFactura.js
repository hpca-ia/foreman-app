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
// CADA RUBRO CON SU PORCENTAJE EN EFECTIVO (Hernán, 9/12/2026: «¿en dónde en
// cada rubro pongo su monto en efectivo?», y después: «quiero poner en
// porcentaje no en monto»). Cada rubro dice cuánto de él va en efectivo: lo
// que le toca del porcentaje de su capítulo, o el porcentaje que se le
// escriba sobre su propio total (`presupuesto_items.efectivo_pct`, migración
// 215). Un rubro con porcentaje propio sale del reparto del capítulo. El IVA
// de cada rubro es el de lo que le queda con factura.
//
// EL PORCENTAJE DEL CAPÍTULO MANDA: lo que va en efectivo de un capítulo es
// lo mismo que antes —el porcentaje sobre lo que suman sus rubros, redondeado
// una vez—, y lo que le toca a cada rubro se cuadra a eso. Los centavos que
// falten o sobren van al rubro más grande, como con el IVA (ivaPorRubro.js).
//
// LOS EXTRAS OPCIONALES TAMBIÉN (Hernán, 9/12/2026: «también tienen la
// condición de pago con IVA y en efectivo, son parte del análisis de pagos»).
// Sus capítulos y sus rubros llevan su porcentaje igual que los demás, y lo
// que costarían si el cliente los agrega sale partido en las dos formas de
// pago. Siguen sin sumar en el total del presupuesto (opcionales.js).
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
 * EL PORCENTAJE EN EFECTIVO QUE SE LE ESCRIBIÓ A UN RUBRO, de 0 a 100, o null
 * si sigue el de su capítulo. Marcado entero, 100.
 */
export function pctPropio(rubro) {
  if (!rubro) return null;
  if (esEnEfectivo(rubro)) return 100;
  const p = rubro.efectivo_pct;
  if (p == null || p === "" || !Number.isFinite(Number(p))) return null;
  return Math.min(100, Math.max(0, r2(p)));
}

/** Lo que va en efectivo de un rubro con su propio porcentaje: ese porcentaje de su total. Null si sigue el de su capítulo. */
export function montoPropio(rubro) {
  const p = pctPropio(rubro);
  if (p == null) return null;
  const total = r2(rubro.total);
  return p === 100 ? total : r2(total * p / 100);
}

/**
 * Lo que se escribió en la casilla del rubro, como porcentaje: acepta la coma
 * y el signo %, y lo deja entre 0 y 100. Vacío o algo que no es un número,
 * null: el rubro sigue el porcentaje de su capítulo. 0 vale: ese rubro va
 * todo con factura.
 */
export function leerPctDelRubro(texto) {
  const t = String(texto ?? "").replace("%", "").replace(",", ".").trim();
  if (!t) return null;
  const p = Number(t);
  if (!Number.isFinite(p)) return null;
  return Math.min(100, Math.max(0, r2(p)));
}

// El mismo orden en todas partes: si dos rubros empatan en ser el más grande,
// el centavo no puede caer en uno en la pantalla y en otro en el papel.
const porId = (a, b) => String(a.it.id ?? "").localeCompare(String(b.it.id ?? ""), undefined, { numeric: true }) || (a.k - b.k);
const clave = (it, k) => (it?.id != null ? `id:${it.id}` : `pos:${k}`);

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
  // Un capítulo opcional no suma en el presupuesto: su parte en efectivo no
  // entra acá. Se cuenta aparte, con la de los demás extras (pagoDeOpcionales).
  const opcionales = new Set(lista.filter(c => c?.opcional).map(c => c.nombre));
  // Los de la lista, en su orden; y después cualquier otro que tengan los rubros.
  const nombres = [...new Set([...lista.map(c => c.nombre), ...todos.map(i => i.capitulo || "")])].filter(x => !opcionales.has(x));
  const enOrden = todos.map((it, k) => ({ it, k }));
  const porRubro = new Map();
  const filas = [];
  for (const nombre of nombres) {
    const suyos = enOrden.filter(x => (x.it.capitulo || "") === nombre);
    const delCap = r2(suyos.reduce((s, x) => s + n(x.it.total), 0));
    const pct = pctEfectivo(lista.find(c => c.nombre === nombre));
    // Los que tienen monto propio (marcados enteros o con un monto escrito) y los que siguen el porcentaje.
    const propios = suyos.filter(x => montoPropio(x.it) != null);
    const resto = suyos.filter(x => montoPropio(x.it) == null);
    propios.forEach(x => porRubro.set(clave(x.it, x.k), montoPropio(x.it)));
    const marcados = r2(propios.reduce((s, x) => s + montoPropio(x.it), 0));
    // EL PORCENTAJE, sobre lo que suman los demás, redondeado una vez. Cada uno
    // lleva el suyo y los centavos que falten van al más grande.
    let delResto = 0;
    if (pct > 0 && resto.length) {
      delResto = r2(resto.reduce((s, x) => s + n(x.it.total), 0) * pct / 100);
      const orden = [...resto].sort(porId);
      const partes = orden.map(x => r2(n(x.it.total) * pct / 100));
      const falta = r2(delResto - partes.reduce((s, v) => s + v, 0));
      if (falta) {
        let donde = 0;
        orden.forEach((x, j) => { if (Math.abs(n(x.it.total)) > Math.abs(n(orden[donde].it.total))) donde = j; });
        partes[donde] = r2(partes[donde] + falta);
      }
      orden.forEach((x, j) => porRubro.set(clave(x.it, x.k), partes[j]));
    }
    const efectivo = r2(marcados + delResto);
    if (!efectivo) continue;
    filas.push({
      nombre, subtotal: delCap,
      // Cuántos rubros tienen un monto en efectivo propio, y lo que suman ellos.
      rubros: propios.filter(x => montoPropio(x.it) !== 0).length, marcados,
      // Lo que suman los rubros que siguen el porcentaje: sobre eso se aplica.
      base: r2(delCap - propios.reduce((s, x) => s + n(x.it.total), 0)),
      pct, efectivo, factura: r2(delCap - efectivo),
    });
  }
  const efectivo = r2(filas.reduce((s, f) => s + f.efectivo, 0));
  // Lo que va en efectivo de un rubro: el del reparto o el suyo. Se busca por su id.
  const indice = new Map(enOrden.map(x => [x.it, x.k]));
  const de = rubro => {
    if (!rubro) return 0;
    const k = indice.has(rubro) ? indice.get(rubro) : todos.findIndex(i => i?.id != null && i.id === rubro.id);
    return porRubro.get(clave(rubro, k)) ?? 0;
  };
  return { hay: efectivo !== 0, conRubros: filas.some(f => f.rubros > 0), subtotal, efectivo, factura: r2(subtotal - efectivo), capitulos: filas, de };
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

/** Lo que dice la descripción de un rubro en el documento, según su porcentaje propio: entero, una parte, o nada. */
export function marcaDelRubro(rubro) {
  const m = montoPropio(rubro);
  if (!m) return "";
  return m === r2(rubro.total) ? MARCA_EN_EFECTIVO : `(${tasa(pctPropio(rubro))} % en efectivo)`;
}

const tasa = v => n(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });

/**
 * LOS RENGLONES DEL PIE cuando hay una parte en efectivo. Los escriben igual
 * la pantalla, el PDF, el Excel y lo que ve el cliente: los nombres salen de
 * acá para que no digan una cosa en un lado y otra en otro.
 *
 * @param tot  lo que devuelve totalesPresupuesto() con su parte en efectivo
 * @param ivaAdentro  el IVA va en cada rubro: lo de arriba ya lo trae, y al pie
 *                    van solo el total con factura, el de efectivo y el gran total
 * @returns [] si no hay parte en efectivo; si no, en orden:
 *          factura (con sus honorarios), iva (si lleva), totalFactura, efectivo y total
 */
export function renglonesDePago(tot, { ivaAdentro = false } = {}) {
  if (!tot || !(n(tot.efectivo) > 0)) return [];
  const conIva = n(tot.iva_pct) > 0;
  if (ivaAdentro) return [
    { k: "totalFactura", etiqueta: "Total con factura", monto: tot.total_factura },
    { k: "efectivo", etiqueta: "Total en efectivo, sin IVA", monto: tot.efectivo },
    { k: "total", etiqueta: "GRAN TOTAL", monto: tot.total },
  ];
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

// PRENDER Y APAGAR LA PARTE EN EFECTIVO (Hernán, 9/12/2026: «de algún lugar
// del presupuesto quiero poder prender y apagar esta opción del efectivo y
// factura con IVA, no es una práctica común como para verla siempre»).
//
// Se elige en cada presupuesto, arriba, al lado de dónde va el IVA, y queda
// con él junto a lo demás que decide cómo se presenta
// (`presupuestos.exportacion.conEfectivo`). Sin elegir, está prendida solo si
// el presupuesto ya tiene algo en efectivo: los nuevos no la muestran, y los
// que ya la usaban siguen igual.
//
// APAGADA, TODO VA CON FACTURA Y CON IVA: los porcentajes y las marcas no se
// borran, pero no cuentan en ningún lado —la pantalla, el PDF, el Excel, lo
// que ve el cliente, activar la obra—. Al prenderla vuelven como estaban.

const laEleccion = presupuesto => presupuesto?.exportacion?.conEfectivo;

/** ¿Tiene guardado algo en efectivo? Un capítulo con su porcentaje, o un rubro marcado o con el suyo. */
export function tieneAlgoEnEfectivo(items = [], capitulos = []) {
  return hayEfectivo(capitulos) || (items || []).some(i => esEnEfectivo(i) || (pctPropio(i) ?? 0) > 0);
}

/** ¿Este presupuesto usa la parte en efectivo? Lo que se eligió; sin elegir, si ya tiene algo en efectivo. */
export function usaEfectivo(presupuesto, items = [], capitulos = presupuesto?.capitulos || []) {
  const e = laEleccion(presupuesto);
  if (typeof e === "boolean") return e;
  return tieneAlgoEnEfectivo(items, capitulos);
}

/** ¿Se apagó? Solo entonces lo guardado deja de contar. */
export const efectivoApagado = presupuesto => laEleccion(presupuesto) === false;

/**
 * LOS RUBROS Y LOS CAPÍTULOS COMO SE CUENTAN. Con la parte en efectivo
 * apagada, sin sus porcentajes ni sus marcas: todo con factura. Si no, los
 * mismos de siempre, sin copiarlos. Lo guardado no se toca.
 *
 * @returns { items, capitulos }
 */
export function segunElEfectivo(presupuesto, items = [], capitulos = []) {
  if (!efectivoApagado(presupuesto)) return { items, capitulos };
  return {
    items: (items || []).map(i => (i && (i.en_efectivo === true || i.efectivo_pct != null) ? { ...i, en_efectivo: false, efectivo_pct: null } : i)),
    capitulos: (capitulos || []).map(c => {
      if (!c || c.efectivo_pct == null) return c;
      const { efectivo_pct, ...sinEso } = c;
      return sinEso;
    }),
  };
}

/** La elección, lista para guardar con el presupuesto: lo demás que ya tenía, igual. */
export function conLaEleccion(exportacion, si) {
  return { ...(exportacion || {}), conEfectivo: !!si };
}
