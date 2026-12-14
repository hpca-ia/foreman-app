// EL ANTICIPO DE UNA ORDEN DE COMPRA.
//
// Hernán, 3/12/2026: «si suben una cotización y la ODC solo aprueba un
// anticipo, eso se podría poner acá también y coteja con el gasto hecho en
// Control… se puede subir una cotización de 2000 pero solo se debe anticipar,
// [compras] debe saber qué porcentaje o cantidad anticipar. Así queda atado
// también cuánto se debe al proveedor».
//
// Se guarda LO QUE SE ESCRIBIÓ —un porcentaje o una cantidad, nunca los dos— y
// lo demás se calcula cada vez: el monto de un porcentaje sale del monto de la
// compra de ese momento, y lo pagado y lo que se debe salen de los pagos. Un
// número guardado queda viejo el día que alguien corrige la cotización o un
// pago, y ahí hay dos verdades.
//
// Sin base ni pantalla, para poder probarlo. ESTE ARCHIVO ESTÁ COPIADO IGUAL
// en api/_anticipo.js (el servidor no puede leer de src/): si cambia uno,
// cambia el otro. Lo cuida pruebas/anticipoDeLaCompra.test.mjs.

const num = v => (v == null || v === "" || isNaN(Number(v)) ? null : Number(v));
const c2 = v => Math.round((Number(v) || 0) * 100) / 100;

export const plata = v => `$${c2(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const porciento = p => `${Number(p).toLocaleString("es-EC", { maximumFractionDigits: 2 })} %`;

/** Las tres formas de decirlo. */
export const TODO = "todo", PCT = "pct", MONTO = "monto";

/** Lo que el pedido tiene escrito: { tipo, valor }. Sin anticipo es «todo». */
export function anticipoEscrito(s) {
  const p = num(s?.anticipo_pct), m = num(s?.anticipo_monto);
  if (p != null && p > 0) return { tipo: PCT, valor: p };
  if (m != null && m > 0) return { tipo: MONTO, valor: m };
  return { tipo: TODO, valor: null };
}

/**
 * De lo que se escribió en la pantalla a lo que se guarda.
 *
 * @param base  el monto de la compra, si ya hay un número cierto
 * @returns { campos: { anticipo_pct, anticipo_monto } } o { error }
 */
export function anticipoParaGuardar({ tipo, valor } = {}, base = null) {
  if (!tipo || tipo === TODO) return { campos: { anticipo_pct: null, anticipo_monto: null } };
  const v = num(valor);
  if (v == null || !(v > 0)) {
    return { error: tipo === PCT ? "Escribí qué porcentaje se anticipa, o elegí «Todo»." : "Escribí cuánto se anticipa, o elegí «Todo»." };
  }
  if (tipo === PCT) {
    if (v >= 100) return { error: "Un anticipo del 100 % es pagar todo: elegí «Todo»." };
    return { campos: { anticipo_pct: c2(v), anticipo_monto: null } };
  }
  const b = num(base);
  if (b != null && b > 0 && v >= b - 0.005) {
    return { error: `El anticipo (${plata(v)}) es igual o mayor que la compra (${plata(b)}): si se paga todo, elegí «Todo».` };
  }
  return { campos: { anticipo_pct: null, anticipo_monto: c2(v) } };
}

/**
 * El anticipo del pedido, en plata.
 *
 * @param base  el monto de la compra, o null si todavía no hay un número cierto
 * @returns null si se paga todo; si no { tipo, pct, monto, base, saldo }.
 *          `monto` es null cuando es un porcentaje y no hay sobre qué calcularlo.
 */
export function anticipoDe(s, base = null) {
  const e = anticipoEscrito(s);
  if (e.tipo === TODO) return null;
  const b = num(base) > 0 ? c2(base) : null;
  const monto = e.tipo === MONTO ? c2(e.valor) : (b != null ? c2(b * e.valor / 100) : null);
  return {
    tipo: e.tipo, pct: e.tipo === PCT ? e.valor : null, monto, base: b,
    saldo: b != null && monto != null ? c2(Math.max(0, b - monto)) : null,
  };
}

/** «50 % · $1.000,00 de $2.000,00», «$1.000,00 de $2.000,00», o «50 %» si no hay sobre qué calcular. */
export function anticipoEnPalabras(a) {
  if (!a) return "";
  const de = a.base != null ? ` de ${plata(a.base)}` : "";
  if (a.tipo === PCT) return a.monto != null ? `${porciento(a.pct)} · ${plata(a.monto)}${de}` : porciento(a.pct);
  return `${plata(a.monto)}${de}`;
}

/** Lo que queda escrito en el historial y le llega a quien compra, al aprobar. */
export function notaDelAnticipo(a) {
  if (!a) return "";
  return `Se aprueba un anticipo: ${anticipoEnPalabras(a)}.`
    + (a.saldo != null ? ` El saldo, ${plata(a.saldo)}, se paga después.` : " El saldo se paga después.");
}

/**
 * LO APROBADO CONTRA LO PAGADO: las filas y los avisos del recuadro del pedido.
 *
 * «Se le debe al proveedor» sale recién cuando la compra se hizo o ya salió
 * plata: una compra aprobada que nadie compró no le debe nada a nadie.
 *
 * El anticipo manda hasta que la compra se recibe. Pagar el saldo después es
 * lo esperado; pagar más que el anticipo antes de recibir es lo que se avisa.
 *
 * @param estado     el del pedido
 * @param base       el monto de la compra (null si no hay un número cierto)
 * @param de         de dónde sale ese monto: "acordado" | "cotizacion" | "estimado"
 * @param anticipo   lo de anticipoDe, o null
 * @param pagado     lo que ya se pagó
 * @param segun      "control" si son los pagos del control de obra; "pedido" si es lo que dice el pedido
 * @param documento  el del control, si lo hay: { clase, total, aOficina }
 *                   · aOficina  lo que faltaba de él y pasó a Oficina: se le debe al proveedor, pero no desde la obra
 * @param listados   los anticipos van en su lista, al lado, cada uno con lo que
 *                   le falta: acá no se repiten
 * @returns { filas: [{ k, etiqueta, valor?, texto?, nota? }], avisos: [texto] }
 */
export function plataDeLaCompra({ estado, base = null, de = null, anticipo = null, pagado = 0, segun = "pedido", documento = null, listados = false } = {}) {
  const b = num(base) > 0 ? c2(base) : null;
  const p = c2(pagado);
  const hecha = estado === "comprada" || estado === "recibida";
  const filas = [], avisos = [];

  if (b != null) filas.push({ k: "compra", etiqueta: de === "estimado" ? "La compra · estimado de quien pide" : "La compra", valor: b });
  if (anticipo && !listados) {
    filas.push({
      k: "anticipo", etiqueta: "Anticipo aprobado",
      ...(anticipo.tipo === PCT
        ? { texto: anticipo.monto != null ? `${porciento(anticipo.pct)} · ${plata(anticipo.monto)}` : porciento(anticipo.pct) }
        : { valor: anticipo.monto }),
    });
  }
  if (p > 0.005 || hecha) {
    filas.push({ k: "pagado", etiqueta: "Pagado", valor: p, nota: segun === "control" ? "según el control de obra" : "según este pedido" });
  }
  if (b != null && (hecha || p > 0.005)) {
    const pasado = c2(num(documento?.aOficina) || 0);
    const debe = c2(Math.max(0, b - p - pasado));
    if (pasado > 0.005) filas.push({ k: "oficina", etiqueta: "Pasó a Oficina", valor: pasado, nota: "se paga desde «Cuentas por pagar»" });
    if (debe > 0.005) filas.push({ k: "debe", etiqueta: "Se le debe al proveedor", valor: debe });
    else if (!(pasado > 0.005)) filas.push({ k: "debe", etiqueta: "Se le debe al proveedor", texto: "Nada: está pagada entera" });
  }

  if (anticipo && anticipo.monto == null) {
    avisos.push("El anticipo es un porcentaje y esta compra todavía no tiene un monto cierto: no se puede decir cuánto es.");
  }
  if (anticipo?.monto != null && estado !== "recibida") {
    if (p > anticipo.monto + 0.005) {
      avisos.push(`Se pagaron ${plata(p - anticipo.monto)} más que el anticipo aprobado, y la compra todavía no se recibió.`);
    } else if (!listados && p < anticipo.monto - 0.005 && (hecha || p > 0.005)) {
      avisos.push(`Del anticipo aprobado faltan pagar ${plata(anticipo.monto - p)}.`);
    }
  }
  if (b != null && p > b + 0.005) avisos.push(`Se pagaron ${plata(p - b)} más que el monto de la compra.`);
  if (segun === "control" && documento?.clase === "anticipo" && Number(documento.total) > 0 && p < 0.005) {
    avisos.push(`En el control hay un anticipo a proveedor por ${plata(documento.total)} y ningún pago registrado contra él.`);
  }
  return { filas, avisos };
}
