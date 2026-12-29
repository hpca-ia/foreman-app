// EN QUÉ ESTÁ UNA ORDEN QUE YA TIENE EL VISTO, dicho en la lista.
//
// (Hernán, 3/12/2026: «en los aprobados esta diferenciación está confusa…
// Recibido ¿qué es? y el resto de textos confunde en qué está cada una».)
//
// La fila decía el estado del flujo —Aprobada, Comprada, Recibida— y al lado
// «PAGADO» si el pedido tenía un pago anotado. Eran tres preguntas distintas
// contestadas con una sola palabra: ¿se compró?, ¿se pagó?, ¿llegó? Una
// «Recibida» sola, en gris, parecía terminada y le faltaba el pago; una
// «Recibida · PAGADO» podía tener pagada solo una parte; y una pagada en el
// control de obra, sin la marca en el pedido, salía como sin pagar.
//
// Ahora el título dice LO QUE FALTA y debajo va lo que ya se hizo. Lo pagado
// es lo mismo que dice el pedido por dentro («LA PLATA DE ESTA COMPRA»): los
// pagos del control de obra cuando el documento está ahí, y si no, lo que
// dice el pedido.
//
// Sin base ni pantalla, para poder probarlo.

const num = v => (v == null || v === "" || isNaN(Number(v)) ? null : Number(v));
const c2 = v => Math.round((Number(v) || 0) * 100) / 100;
const plata = v => `$${c2(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const CON_VISTO = ["aprobada", "comprada", "recibida"];

/**
 * Lo pagado de cada orden con visto, de una sola vez para toda la lista.
 * Es la misma regla que `pagadoDeLaCompra`, que lo hace de a una.
 *
 * @param solicitudes  los pedidos
 * @param documentos   los del control que esos pedidos tienen enganchados: [{ id, facturada_con_id }]
 * @param pagos        los pagos del control de esos documentos y de la factura que los liquidó: [{ factura_id, monto }]
 * @returns { [idDelPedido]: { pagado, segun: "control" | "pedido", aOficina? } }
 *   · aOficina  lo que faltaba pagar y pasó a Oficina (migración 224), si pasó algo
 */
export function pagadoDeLasOrdenes(solicitudes, documentos = [], pagos = []) {
  const doc = new Map((documentos || []).map(f => [Number(f.id), f]));
  const suma = new Map();
  for (const p of pagos || []) {
    const k = Number(p.factura_id);
    suma.set(k, (suma.get(k) || 0) + (Number(p.monto) || 0));
  }
  const res = {};
  for (const s of solicitudes || []) {
    if (!s || !CON_VISTO.includes(s.estado)) continue;
    const f = s.factura_id != null ? doc.get(Number(s.factura_id)) : null;
    // Sin documento, o con uno que ya no está en el control: lo que dice el pedido.
    if (!f) { res[s.id] = { pagado: s.pagado_at ? c2(s.pagado_monto) : 0, segun: "pedido" }; continue; }
    const deLosDos = [...new Set([f.id, f.facturada_con_id].filter(x => x != null).map(Number))];
    const aOficina = c2(deLosDos.reduce((t, id) => t + (Number(doc.get(id)?.a_oficina) || 0), 0));
    res[s.id] = { pagado: c2(deLosDos.reduce((t, id) => t + (suma.get(id) || 0), 0)), segun: "control", ...(aOficina > 0.005 ? { aOficina } : {}) };
  }
  return res;
}

/**
 * Cuánto de la compra está pagado.
 *
 * @param base     el monto de la compra (null si no hay un número cierto)
 * @param pagado   lo que ya se pagó
 * @param marcada  el pedido tiene la marca de pagado
 * @param segun    "control" si `pagado` son los pagos del control de obra; "pedido" si es lo que dice el pedido
 * @param aOficina  lo que faltaba y pasó a Oficina: ya no lo paga el proyecto
 * @returns "entero" | "parte" | "nada" | "oficina"
 */
export function pagoDe({ base = null, pagado = 0, marcada = false, segun = "pedido", aOficina = 0 } = {}) {
  const p = c2(pagado), b = num(base) > 0 ? c2(base) : null;
  if (c2(aOficina) > 0.005 && (b == null || p + c2(aOficina) >= b - 0.005)) return "oficina";
  // Sin un monto cierto contra qué comparar no se puede decir «una parte».
  if (p > 0.005) return b != null && p < b - 0.005 ? "parte" : "entero";
  // Alguien dijo «se pagó» sin decir cuánto, y no hay control que diga otra cosa.
  if (segun !== "control" && marcada) return "entero";
  return "nada";
}

const enLista = partes => (partes.length <= 1 ? partes.join("")
  : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`);

/**
 * Lo que la fila dice de una orden con visto.
 *
 * @param conPendiente  alguien dejó un pendiente, o a su factura le falta el papel o el número
 * @param anticipoPorPagar  { numero, monto } del anticipo con visto que todavía no se pagó (anticipos.js), o null.
 *   Con él la fila dice cuál es —«Por pagar el anticipo N° 2»— y que le toca a compras: sin eso un anticipo
 *   nuevo quedaba entre las aprobadas sin que nadie supiera que había algo por pagar (Hernán, 8/12/2026).
 *   En una orden sin comprar también se dice: pagar el anticipo ES comprarla (Hernán, 10/12/2026).
 * @param conFactura  el documento del control ya es la factura: un anticipo después del N° 1 es un abono
 *   («Por pagar el abono N° 2», Hernán, 11/12/2026)
 * @param autorizadoPorPagar  lo que se autorizó pagar de la factura de la orden y todavía no se pagó
 *   (pagosAutorizados.js): «Por pagar los $400,00 autorizados», y le toca a compras.
 * @param alcancePorPagar  lo que falta pagar de un alcance con visto (anticipos.js): «Por pagar el alcance»,
 *   y le toca a compras (Hernán, 29/12/2026)
 * @returns null si la orden no tiene el visto todavía (o está anulada); si no
 *   { titulo, hecho, toca, completa, pago }
 *   · titulo   lo que falta: «Por comprar», «Por pagar y recibir»… o «Completa»
 *   · hecho    lo que ya se hizo: «comprada y pagada»…
 *   · toca     a quién espera el paso que sigue, cuando es uno solo
 *   · completa comprada, pagada entera y recibida, sin nada pendiente
 */
export function enQueEsta({ estado, base = null, pagado = 0, marcada = false, segun = "pedido", conPendiente = false, anticipoPorPagar = null,
  autorizadoPorPagar = 0, conFactura = false, aOficina = 0, alcancePorPagar = 0 } = {}) {
  if (!CON_VISTO.includes(estado)) return null;
  const pago = pagoDe({ base, pagado, marcada, segun, aOficina });
  const parte = pago === "parte" ? " · pagó una parte" : pago === "oficina" ? " · lo que faltaba pagar pasó a Oficina" : "";
  const cerrado = pago === "entero" || pago === "oficina";

  if (estado === "aprobada") {
    const conAnticipo = anticipoPorPagar?.numero != null && !cerrado ? ` y pagar el anticipo N° ${anticipoPorPagar.numero}` : "";
    return { titulo: `Por comprar${conAnticipo}`, hecho: (pago === "entero" ? "aprobada y pagada" : "aprobada") + parte, toca: "compras", completa: false, pago };
  }

  const llego = estado === "recibida";
  const falta = [];
  const delAnticipo = anticipoPorPagar?.numero != null && !cerrado
    ? `pagar el ${conFactura && Number(anticipoPorPagar.numero) > 1 ? "abono" : "anticipo"} N° ${anticipoPorPagar.numero}`
    : c2(alcancePorPagar) > 0.005 && !cerrado ? "pagar el alcance"
      : c2(autorizadoPorPagar) > 0.005 && !cerrado ? `pagar los ${plata(autorizadoPorPagar)} autorizados` : "";
  if (delAnticipo) falta.push(delAnticipo);
  else if (pago === "nada") falta.push("pagar");
  else if (pago === "parte") falta.push("pagar el saldo");
  if (!llego) falta.push("recibir");

  const hecho = enLista(["comprada", pago === "entero" ? "pagada" : null, llego ? "recibida" : null].filter(Boolean)) + parte;
  const titulo = falta.length ? `Por ${falta.join(" y ")}` : conPendiente ? "Con pendiente" : "Completa";
  // Recibir lo dice quien la pidió. Si además falta pagar, son dos personas y no se nombra a ninguna.
  const toca = falta.length !== 1 ? null : falta[0] === "recibir" ? "quien la pidió" : falta[0] === delAnticipo ? "compras" : null;
  return { titulo, hecho, toca, completa: !falta.length && !conPendiente, pago };
}
