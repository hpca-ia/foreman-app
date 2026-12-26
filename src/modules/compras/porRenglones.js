// APROBAR UNA COTIZACIÓN POR RENGLONES.
//
// Hernán, 3/12/2026: «cuando NOVA lee un documento que el residente sube, que
// lea los ítems, así se puede aprobar por ítem y no toda la cotización». Venía
// de un pedido con dos trabajos en un mismo papel —unos dinteles y unas cajas
// de registro—: uno estaba caro, y hubo que devolver los dos.
//
// NOVA transcribe los renglones del papel (el mismo lector que las órdenes de
// cambio y Beneficios). Acá está lo que NO opina: si lo leído suma lo que dice
// el papel, cuánta plata es lo que se marcó, y qué queda escrito al aprobar.
// Sin pantalla y sin base, para poder probarlo.
//
// LOS RENGLONES VAN SIN IVA, como los escribe el proveedor. El IVA de lo que se
// aprueba se saca SOLO si el papel lo cobra parejo —un mismo porcentaje sobre
// todo su subtotal—: ahí la cuenta por renglón es la misma del papel. Si no es
// parejo, o hay un descuento sobre el total, no se reparte: lo aprobado queda
// en la suma de sus renglones y se dice.
//
// CON CANTIDADES CORREGIDAS (Hernán, 13/12/2026: «poder ajustar cantidades,
// unos proveedores envían más o menos cantidad que la realidad»). Se corrigen
// en Diferencias, al elegir a quién se le compra. La orden llega con la
// cantidad que se pide, y en la `lectura` de la cotización queda lo que decía
// el papel: `cantidades: { [orden]: { cantidad, monto } }`. Con eso, aunque se
// apruebe todo, el monto no es el total del papel: es la suma de lo pedido.

import { revisarLectura, comoQuedo } from "../lectura/aritmetica.js";

const c2 = v => Math.round((Number(v) || 0) * 100) / 100;
const num = v => (v == null || v === "" || isNaN(Number(v)) ? null : Number(v));
export const plata = v => `${Number(v) < 0 ? "−" : ""}$${Math.abs(c2(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** Los renglones que leyó NOVA, como se guardan. Lo que no tiene texto, o no tiene ni cantidad ni monto, no es un renglón. */
export function renglonesParaGuardar(items = []) {
  return (items || [])
    .filter(x => x && String(x.descripcion || "").trim() && ((Number(x.monto) || 0) !== 0 || (Number(x.cantidad) || 0) !== 0))
    .map((x, k) => ({
      orden: k + 1,
      item: x.item == null || x.item === "" ? null : String(x.item).slice(0, 20),
      descripcion: String(x.descripcion).trim().slice(0, 400),
      cantidad: Number(x.cantidad) || null,
      unidad: String(x.unidad || "").trim().slice(0, 12) || null,
      // El unitario del papel, tal cual: si el renglón no lo trae, queda vacío.
      unitario: Number(x.unitario) || null,
      monto: c2(x.monto),
    }));
}

/** Lo que se guarda en el adjunto: el pie del papel y cuándo se leyeron sus renglones. */
export function pieParaGuardar(leida = {}, cuando = null) {
  const t = leida?.totales || {};
  return {
    leida_at: cuando,
    renglones: renglonesParaGuardar(leida?.items).length,
    subtotal: num(t.subtotal), iva: num(t.iva), total: num(t.total),
    descuento: Math.abs(c2(leida?.descuento)) || null,
    // Si NOVA no llegó al final del papel, lo leído está incompleto.
    ...(leida?.cortado ? { cortado: true } : {}),
  };
}

/**
 * ¿LO LEÍDO SUMA LO QUE DICE EL PAPEL? La misma aritmética que juzga toda
 * lectura (lectura/aritmetica.js): la suma de los renglones contra el subtotal
 * del pie, y cantidad × unitario contra el total de cada renglón.
 *
 * Un papel sin IVA aparte —la cotización de un maestro: renglones y un TOTAL—
 * no trae subtotal: ahí los renglones tienen que dar el total.
 *
 * @returns { quedo: "cuadra" | "no-cuadra" | "sin-comprobar" | "sin-renglones",
 *            suman, esperado, falta, malos, contra }
 */
export function comprobar(items = [], pie = null) {
  // La lectura se comprueba con las cantidades del papel, no con las corregidas.
  const filas = (items || []).map(x => {
    const papel = delPapelDe(x, pie);
    return { descripcion: x.descripcion, cantidad: papel ? papel.cantidad : x.cantidad, unitario: x.unitario, monto: papel ? papel.monto : x.monto };
  });
  if (!filas.length) return { quedo: "sin-renglones", suman: 0, esperado: null, falta: null, malos: [], contra: null };
  const descuento = Number(pie?.descuento) || 0;
  let contra = "subtotal";
  let r = revisarLectura(filas, num(pie?.subtotal) != null ? { subtotal: pie.subtotal } : null, descuento);
  if (r.cuadra == null && num(pie?.total) != null && !(Number(pie?.iva) > 0)) {
    r = revisarLectura(filas, { subtotal: pie.total }, descuento);
    contra = "total";
  }
  return { quedo: comoQuedo(r), suman: r.suman, esperado: r.esperado, falta: r.falta, malos: r.malos || [],
    contra: r.esperado == null ? null : contra };
}

/** Lo que decía el papel de un renglón con la cantidad corregida: { cantidad, monto }, o null si va como lo cotizó. */
export const delPapelDe = (item, pie = null) => pie?.cantidades?.[item?.orden] || null;

/** La comprobación, dicha para quien mira la pantalla. */
export function dichoDeLaComprobacion(c, n = 0) {
  if (!c || c.quedo === "sin-renglones") return "NOVA no encontró renglones en este papel.";
  if (c.quedo === "cuadra") return `${n === 1 ? "El renglón suma" : `Los ${n} renglones suman`} ${plata(c.suman)}, lo mismo que el ${c.contra} del papel.`;
  if (c.quedo === "sin-comprobar") return `Suman ${plata(c.suman)}. No se pudo comprobar contra el papel: no trae subtotal ni total.`;
  const partes = [];
  if (c.falta != null && Math.abs(c.falta) > 0.005 && c.esperado != null && Math.abs(c.suman - c.esperado) > Math.max(0.05, n * 0.01)) {
    partes.push(`los renglones leídos suman ${plata(c.suman)} y el ${c.contra} del papel dice ${plata(c.esperado)}: `
      + (c.falta > 0 ? `faltan ${plata(c.falta)}` : `sobran ${plata(-c.falta)}`));
  }
  if (c.malos?.length) partes.push(`en ${cuantos(c.malos.length, "renglón", "renglones")} cantidad por precio no da su total`);
  return `Ojo: ${partes.join("; y ")}. Mirá el papel antes de aprobar por renglón, o leelo de nuevo.`;
}

/** Las tarifas de IVA que cobra un papel de acá: las mismas que separa el control de obra (5 % y 15 %). */
export const TARIFAS_DE_IVA = [5, 15];

/**
 * CÓMO COBRA EL IVA ESTE PAPEL.
 *
 *   parejo        · una de esas tarifas sobre todo el subtotal: se puede sacar por renglón
 *   sin-iva       · el papel no cobra IVA aparte
 *   sin-pie       · no se leyó ningún total: no se sabe
 *   no-se-reparte · hay IVA pero no es parejo, o hay un descuento sobre el total
 */
export function ivaDelPapel(pie = null) {
  const sub = num(pie?.subtotal), iva = num(pie?.iva), tot = num(pie?.total);
  if (sub == null && tot == null) return { tipo: "sin-pie" };
  if ((Number(pie?.descuento) || 0) > 0) return { tipo: "no-se-reparte", porque: "descuento", descuento: c2(pie.descuento) };
  if (!(iva > 0)) {
    // El total es más que el subtotal y no se leyó de qué: no se inventa.
    if (sub != null && tot != null && tot - sub > 0.02) return { tipo: "no-se-reparte", porque: "iva" };
    return { tipo: "sin-iva" };
  }
  const base = sub != null ? sub : c2(tot - iva);
  if (!(base > 0)) return { tipo: "no-se-reparte", porque: "iva" };
  const pct = Math.round((iva / base) * 100);
  // Parejo es UNA de las tarifas que existen sobre todo el subtotal. Un papel
  // con renglones al 15 % y otros al 0 % puede dar justo un 9 % o un 10 % del
  // subtotal: tomarlo por parejo le cobraba IVA al renglón que no lo lleva.
  if (TARIFAS_DE_IVA.includes(pct) && Math.abs(c2(base * pct / 100) - iva) <= 0.02) return { tipo: "parejo", pct };
  return { tipo: "no-se-reparte", porque: "iva" };
}

/**
 * EL MONTO DEL PEDIDO AL APROBARLO ENTERO.
 *
 * Aprobar una parte deja en el pedido el monto de esa parte. Si después vuelve
 * a pedir el visto y se aprueba entero, ese monto ya no vale: el del pedido
 * vuelve a ser el de su papel.
 *
 * Que hubo una parte no se puede saber solo por los renglones —«Leer de
 * nuevo» los reemplaza, y borrar la cotización se los lleva—. Lo dice el
 * pedido mismo:
 *
 *   · tiene un monto y su cotización elegida ya no existe → el monto es de un
 *     papel que no está: se saca, con la elección;
 *   · tiene un monto distinto al de su cotización elegida → vuelve a ser el
 *     del papel.
 *
 * @returns los campos a escribir junto con la aprobación, o null si no hay nada que reponer
 */
export function montoAlAprobarEntera({ solicitud, cotizaciones = [], enJuego = null, habiaDecision = false }) {
  const delPedido = num(solicitud?.monto);
  const elegida = solicitud?.proforma_id != null
    ? (cotizaciones || []).find(a => Number(a.id) === Number(solicitud.proforma_id)) || null : null;
  const delPapel = num(elegida?.monto);
  if (solicitud?.proforma_id != null && !elegida) {
    return delPedido != null || habiaDecision ? { monto: null, proforma_id: null } : null;
  }
  if (elegida && delPapel > 0 && delPedido != null && Math.abs(delPedido - delPapel) > 0.005) return { monto: c2(delPapel) };
  if (habiaDecision) return { monto: num(enJuego?.monto) > 0 ? c2(enJuego.monto) : null };
  return null;
}

/**
 * CUÁNTA PLATA ES LO QUE SE MARCÓ.
 *
 * Con todo marcado no hay cuenta que hacer: es la cotización entera, por el
 * monto de su papel. Con algo afuera, es la suma de los renglones marcados y,
 * si el papel cobra el IVA parejo, ese IVA.
 *
 * @param items         los renglones de la cotización
 * @param fuera         Set con los id de los que NO se aprueban
 * @param pie           lo guardado en `lectura` del adjunto
 * @param montoDelPapel el monto de la cotización (el total de su papel)
 */
export function cuentaDeLoAprobado({ items = [], fuera = new Set(), pie = null, montoDelPapel = null } = {}) {
  const si = (items || []).filter(x => !fuera.has(x.id));
  const no = (items || []).filter(x => fuera.has(x.id));
  const subtotal = c2(si.reduce((t, x) => t + (Number(x.monto) || 0), 0));
  // Con alguna cantidad corregida, lo que se pide ya no es el total del papel: se suma, aunque vaya todo.
  const corregidos = si.filter(x => delPapelDe(x, pie)).length;
  if (!no.length && !corregidos) return { parcial: false, si, no, subtotal, iva: null, pct: null, total: num(montoDelPapel), comoVa: "entera" };
  const elIva = ivaDelPapel(pie);
  if (elIva.tipo === "parejo" && renglonesConElIvaAdentro(items, pie)) {
    // LOS RENGLONES YA TRAEN EL IVA (revisión del 26/12/2026): todos juntos
    // suman el total del papel, no su subtotal. Sumarles el IVA lo cobraba dos
    // veces: un renglón de $115 se aprobaba por $132,25.
    return { parcial: true, si, no, corregidos, subtotal, iva: null, pct: null, total: subtotal, comoVa: "iva-adentro" };
  }
  if (elIva.tipo === "parejo") {
    const iva = c2(subtotal * elIva.pct / 100);
    return { parcial: true, si, no, corregidos, subtotal, iva, pct: elIva.pct, total: c2(subtotal + iva), comoVa: "con-iva" };
  }
  return { parcial: true, si, no, corregidos, subtotal, iva: null, pct: null, total: subtotal,
    comoVa: elIva.tipo === "no-se-reparte" ? `sin-repartir-${elIva.porque}` : elIva.tipo,
    ...(elIva.descuento ? { descuento: elIva.descuento } : {}) };
}

/**
 * ¿Los renglones leídos ya traen el IVA adentro? Todos juntos, como dice el
 * papel (sin las cantidades corregidas), suman su total y no su subtotal.
 */
export function renglonesConElIvaAdentro(items = [], pie = null) {
  const sub = num(pie?.subtotal), tot = num(pie?.total);
  if (sub == null || tot == null || !(tot - sub > 0.02) || !(items || []).length) return false;
  const suman = c2((items || []).reduce((t, x) => {
    const papel = delPapelDe(x, pie);
    return t + (Number(papel ? papel.monto : x.monto) || 0);
  }, 0));
  return Math.abs(suman - tot) <= 0.02 && Math.abs(suman - sub) > 0.02;
}

/** La cuenta, dicha debajo de los renglones mientras se marca. */
export function dichoDeLaCuenta(cuenta) {
  if (!cuenta?.parcial) return "";
  const n = cuenta.si.length + cuenta.no.length;
  const cabeza = `Se ${cuenta.si.length === 1 ? "aprueba" : "aprueban"} ${cuenta.si.length} de ${n} renglones`
    + (cuenta.corregidos ? `, ${cuenta.corregidos} con la cantidad corregida` : "");
  if (!cuenta.si.length) return "No hay ningún renglón marcado: si no se aprueba nada, devolvela.";
  if (cuenta.comoVa === "con-iva") return `${cabeza}: ${plata(cuenta.subtotal)} + IVA ${cuenta.pct} % ${plata(cuenta.iva)} = ${plata(cuenta.total)}.`;
  if (cuenta.comoVa === "sin-repartir-iva") return `${cabeza}: ${plata(cuenta.subtotal)}, sin IVA. El IVA de este papel no es parejo y no se puede sacar por renglón.`;
  if (cuenta.comoVa === "sin-repartir-descuento") return `${cabeza}: ${plata(cuenta.subtotal)}, a precio de lista y sin IVA. El papel trae un descuento de ${plata(cuenta.descuento)} sobre el total, que no se reparte por renglón.`;
  if (cuenta.comoVa === "sin-pie") return `${cabeza}: ${plata(cuenta.subtotal)}, la suma de esos renglones.`;
  if (cuenta.comoVa === "iva-adentro") return `${cabeza}: ${plata(cuenta.total)}, con el IVA que ya traen los renglones.`;
  return `${cabeza}: ${plata(cuenta.total)}.`;
}

/** Qué impide aprobar por renglones. Null si se puede. */
export function faltaParaAprobar(cuenta, comentario = "") {
  if (!cuenta?.parcial) return null;
  if (!cuenta.si.length) return "No hay ningún renglón marcado: si no se aprueba nada, devolvela.";
  if (!(cuenta.total > 0)) return "Los renglones marcados no tienen monto: no hay qué aprobar.";
  // Nada quedó afuera: son las cantidades corregidas, y eso ya está dicho en el historial.
  if (!cuenta.no.length) return null;
  if (!String(comentario || "").trim()) return "Escribí en el comentario por qué no se aprueba lo que queda afuera: es lo que va a leer quien la pidió.";
  return null;
}

const corto = (t, n = 70) => { const s = String(t || "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
const lista = (filas, tope = 8) => {
  const dichos = filas.slice(0, tope).map(x => `«${corto(x.descripcion)}» (${plata(x.monto)})`);
  if (filas.length > tope) dichos.push(`y ${filas.length - tope} más`);
  return dichos.join("; ");
};

/**
 * Lo que queda en el historial al aprobar por renglones: qué sí, qué no y por
 * cuánto. Es lo que lee quien la pidió y quien la compra.
 */
export function notaDeLaAprobacion({ cuenta, proveedor = "", comentario = "" }) {
  const n = cuenta.si.length + cuenta.no.length;
  const plataDe = cuenta.comoVa === "con-iva"
    ? `${plata(cuenta.total)} (${plata(cuenta.subtotal)} + IVA ${cuenta.pct} %)`
    : cuenta.comoVa.startsWith("sin-repartir") ? `${plata(cuenta.total)} sin IVA`
      : cuenta.comoVa === "iva-adentro" ? `${plata(cuenta.total)}, IVA incluido en los renglones` : plata(cuenta.total);
  return [
    `Aprobada ${cuenta.no.length ? "por renglones" : "con las cantidades corregidas"}: ${cuenta.si.length} de ${n}${proveedor ? ` de la cotización de ${proveedor}` : ""}, por ${plataDe}.`,
    `Se aprueba: ${lista(cuenta.si)}.`,
    cuenta.no.length ? `No se aprueba: ${lista(cuenta.no)}.` : "",
    String(comentario || "").trim(),
  ].filter(Boolean).join(" ");
}

/** Los renglones que quedaron afuera la última vez que se decidió: así vuelve a abrirse la pantalla. */
export const fueraDeAntes = (items = []) => new Set((items || []).filter(x => x.aprobado === false).map(x => x.id));

/** ¿Esta cotización ya se decidió por renglones, con alguno afuera? */
export function comoSeDecidio(items = []) {
  const no = (items || []).filter(x => x.aprobado === false).length;
  const si = (items || []).filter(x => x.aprobado === true).length;
  return { porRenglones: no > 0, si, no };
}

const TIPOS = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  heic: "image/heic", gif: "image/gif",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12", xls: "application/vnd.ms-excel",
};
/** El tipo de un papel por su nombre: el depósito a veces lo devuelve sin tipo, y el lector lo necesita para saber si es un PDF o una foto. */
export function tipoDelPapel(nombre = "", tipoDelDeposito = "") {
  const t = String(tipoDelDeposito || "");
  if (t && t !== "application/octet-stream" && t !== "binary/octet-stream") return t;
  const ext = /\.([a-z0-9]+)$/i.exec(String(nombre || ""))?.[1]?.toLowerCase();
  return TIPOS[ext] || t || "application/pdf";
}

/**
 * La cotización cuyos renglones se pueden marcar: la elegida, o la única. Con
 * varias y ninguna elegida todavía no se sabe con cuál se compra, y un pedido
 * se compra con una sola.
 */
export function cotizacionEnJuego(cotizaciones = [], solicitud = null) {
  const lista2 = cotizaciones || [];
  if (solicitud?.proforma_id != null) {
    const elegida = lista2.find(a => Number(a.id) === Number(solicitud.proforma_id));
    if (elegida) return elegida;
  }
  return lista2.length === 1 ? lista2[0] : null;
}

/**
 * QUÉ SE COMPRA CON ESTA ORDEN, RENGLÓN POR RENGLÓN.
 *
 * Hernán, 14/12/2026: «después que Diferencias realiza la ODC, esta debe
 * especificar qué ítems comprar y enseñar las cantidades, tal cual como en su
 * proforma analizada». La orden ya guardaba cada renglón con la cantidad que
 * se pide, pero arriba mostraba el papel entero del proveedor —con lo que no
 * se le compra y con las cantidades de él— y un título «… y 7 cosas más».
 * Quien compra tenía que deducir de una nota del historial cuáles eran.
 *
 * Sale de la misma cuenta que lo aprobado (`cuentaDeLoAprobado`): el total de
 * la lista es el monto de la orden, no otra suma hecha aparte.
 *
 * @param items          los renglones de la cotización con la que se compra
 * @param fuera          Set con los id de los que no van; sin él, los que quedaron sin aprobar
 * @param pie            la `lectura` de esa cotización
 * @param montoDelPapel  el total de su papel
 * @returns { renglones, noVan, cuenta, totales: [[rótulo, monto]], nota }
 */
export function loQueSeCompra({ items = [], fuera = null, pie = null, montoDelPapel = null } = {}) {
  const cuenta = cuentaDeLoAprobado({ items, fuera: fuera || fueraDeAntes(items), pie, montoDelPapel });
  const fila = x => {
    const papel = delPapelDe(x, pie);
    return {
      id: x.id, orden: x.orden, descripcion: String(x.descripcion || "").trim(),
      cantidad: num(x.cantidad), unidad: String(x.unidad || "").trim(),
      // El unitario del papel, tal cual: si el renglón no lo trae, no se saca dividiendo.
      unitario: num(x.unitario), monto: c2(x.monto),
      ...(papel ? { delPapel: papel } : {}),
    };
  };
  return { renglones: cuenta.si.map(fila), noVan: cuenta.no.map(fila), cuenta, ...totalesDeLoQueSeCompra(cuenta, pie) };
}

/**
 * EL PIE DE LA LISTA. Entera y como la cotizó, es el pie de su papel. Con algo
 * afuera o una cantidad corregida, es la cuenta de lo que se pide; y si el IVA
 * o el descuento del papel no se pueden sacar por renglón, se dice y no se
 * reparte.
 */
function totalesDeLoQueSeCompra(cuenta, pie = null) {
  if (!cuenta.parcial) {
    const sub = num(pie?.subtotal), iva = num(pie?.iva), delPie = num(pie?.total);
    const descuento = Number(pie?.descuento) || 0;
    const total = cuenta.total != null ? cuenta.total : delPie;
    if (total == null) return { totales: [["Suma de los renglones", cuenta.subtotal]], nota: "" };
    // El pie del papel se muestra si da el monto de la cotización: si alguien
    // corrigió ese monto a mano, sus partes ya no lo explican.
    const coincide = delPie != null && Math.abs(delPie - total) <= 0.02;
    return {
      totales: [
        coincide && sub != null ? ["Subtotal", sub] : null,
        coincide && descuento > 0 ? ["Descuento", -descuento] : null,
        coincide && iva > 0 ? ["IVA", iva] : null,
        ["Total", c2(total)],
      ].filter(Boolean),
      nota: "",
    };
  }
  if (cuenta.comoVa === "con-iva") {
    return { totales: [["Subtotal", cuenta.subtotal], [`IVA ${cuenta.pct} %`, cuenta.iva], ["Total", cuenta.total]], nota: "" };
  }
  if (cuenta.comoVa === "sin-repartir-iva") {
    return { totales: [["Suma de estos renglones, sin IVA", cuenta.subtotal]],
      nota: "El IVA de esta cotización no es parejo y no se puede sacar por renglón: va aparte." };
  }
  if (cuenta.comoVa === "sin-repartir-descuento") {
    return { totales: [["Suma de estos renglones, a precio de lista y sin IVA", cuenta.subtotal]],
      nota: `La cotización trae un descuento de ${plata(cuenta.descuento)} sobre su total, que no se reparte por renglón.` };
  }
  if (cuenta.comoVa === "sin-pie") return { totales: [["Suma de estos renglones", cuenta.subtotal]], nota: "" };
  if (cuenta.comoVa === "iva-adentro") return { totales: [["Total, con el IVA que traen los renglones", cuenta.total]], nota: "" };
  return { totales: [["Total", cuenta.total]], nota: "" };
}

/** Cuántos de los renglones de la cotización entran, dicho en una línea. */
export function dichoDeLoQueSeCompra(compra) {
  if (!compra) return "";
  const si = compra.renglones.length, n = si + compra.noVan.length;
  const corregidos = compra.renglones.filter(r => r.delPapel).length;
  const cola = corregidos ? `, ${corregidos === 1 ? "1 con la cantidad corregida" : `${corregidos} con la cantidad corregida`}` : "";
  if (!compra.noVan.length) return `${n === 1 ? "El único renglón" : `Los ${n} renglones`} de su cotización${cola}.`;
  return `${si} de ${cuantos(n, "renglón", "renglones")} de su cotización${cola}.`;
}

/**
 * Lo que se compra con una orden, desde sus papeles y sus renglones: para el
 * papel de la orden (pdfSolicitud). Null si todavía no dice con qué cotización
 * se compra o si esa cotización no tiene renglones leídos.
 */
export function compraDeLaOrden(solicitud, adjuntos = [], items = []) {
  if (solicitud?.proforma_id == null) return null;
  const elegida = (adjuntos || []).find(a => Number(a.id) === Number(solicitud.proforma_id));
  if (!elegida) return null;
  const suyos = (items || []).filter(x => Number(x.adjunto_id) === Number(elegida.id));
  if (!suyos.length) return null;
  return {
    ...loQueSeCompra({ items: suyos, pie: elegida.lectura || null, montoDelPapel: elegida.monto }),
    proveedor: String(elegida.proveedor || solicitud.proveedor || "").trim(),
  };
}

/**
 * EL CUADRO DE LO QUE SE COMPRA, para un documento: el mismo en nuestro
 * expediente y en el que se le manda al proveedor.
 *
 * @param compra  lo de `compraDeLaOrden`
 * @returns { columnas, filas, anchos, filasDestacadas }
 */
export function cuadroDeLaCompra(compra) {
  const cuanto = v => Number(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });
  const filas = compra.renglones.map((r, i) => [String(i + 1),
    r.delPapel ? `${r.descripcion}\nCantidad corregida: su cotización dice ${cuanto(r.delPapel.cantidad)}${r.unidad ? ` ${r.unidad}` : ""}, ${plata(r.delPapel.monto)}` : r.descripcion,
    r.cantidad != null ? `${cuanto(r.cantidad)}${r.unidad ? ` ${r.unidad}` : ""}` : "—",
    r.unitario ? plata(r.unitario) : "—", plata(r.monto)]);
  const totales = compra.totales.map(([rotulo, monto]) => ["", "", "", rotulo, plata(monto)]);
  return {
    columnas: ["N°", "Qué", "Cantidad", "P. unitario", "Total"], filas: [...filas, ...totales],
    anchos: { 0: { cellWidth: 26 }, 2: { cellWidth: 80, halign: "right" }, 3: { cellWidth: 120, halign: "right" }, 4: { cellWidth: 80, halign: "right" } },
    filasDestacadas: [filas.length + totales.length - 1],
  };
}

// ── LA COTIZACIÓN ORIGINAL, DETRÁS DEL PAPEL DE LA ORDEN ─────────────────────
//
// Hernán, 14/12/2026: «el PDF que genera la ODC debe tener itemizado lo que se
// va a comprar más la proforma original». Y el monto de esa cotización es el
// del papel ENTERO: en una orden que le compra 3 de sus 12 renglones se leía
// como si fuera lo que hay que comprar. Donde se nombra el papel se dice que
// es la cotización entera, y cuánto de eso se compra.

/**
 * Qué cotizaciones van detrás del papel de la orden: la que se eligió para
 * comprar o, si todavía no se eligió ninguna, todas.
 */
export function cotizacionesOriginales(solicitud, adjuntos = []) {
  const todas = (adjuntos || []).filter(a => (a.tipo || "cotizacion") === "cotizacion" && !a.es_factura);
  const elegida = solicitud?.proforma_id != null
    ? todas.find(a => Number(a.id) === Number(solicitud.proforma_id)) : null;
  return elegida ? [elegida] : todas;
}

/**
 * Cómo se nombra una cotización donde aparece con su monto.
 *
 * @param compra  lo de `compraDeLaOrden`, si esa es la cotización con la que se compra
 * @returns «Cotización original — PROVEEDOR — entera $3.048,70; de ahí se compran $1.588,75»
 */
export function tituloDeLaCotizacion(adjunto, compra = null) {
  const partes = [`Cotización original${adjunto?.proveedor ? ` — ${adjunto.proveedor}` : ""}`];
  const monto = c2(adjunto?.monto);
  const parte = compra?.cuenta?.parcial && compra.cuenta.total > 0 ? compra.cuenta.total : null;
  if (monto > 0) partes.push(parte != null ? `entera ${plata(monto)}; de ahí se compran ${plata(parte)}` : plata(monto));
  return partes.join(" — ");
}

/** «De su cotización no se compran: «…» ($x); «…» ($y).» Vacío si se le compra todo. */
export function dichoDeLoQueNoSeCompra(compra) {
  if (!compra?.noVan?.length) return "";
  const corto = t => (t.length > 70 ? t.slice(0, 69).trimEnd() + "…" : t);
  return (compra.noVan.length === 1 ? "De su cotización no se compra: " : "De su cotización no se compran: ")
    + compra.noVan.map(r => "«" + corto(r.descripcion) + "» (" + plata(r.monto) + ")").join("; ") + ".";
}
