// LOS DATOS PARA TRANSFERIRLE AL PROVEEDOR, y el comprobante que le llega.
// Las reglas, sin base de datos, para poder probarlas.
//
// Hernán, 13/12/2026: «me gustaría un campo para llenar datos de
// transferencia: banco, cuenta, RUC o cédula, contacto, correo. Una vez
// [compras] o admin haga la transferencia y ponga pagado, sea parcial o total,
// FOREMAN envía un correo con el comprobante al proveedor».

export const CAMPOS = [
  { k: "banco", etiqueta: "BANCO", ejemplo: "Ej.: Pichincha" },
  { k: "cuenta", etiqueta: "CUENTA", ejemplo: "Ahorros o corriente, y el número", seCopia: true },
  { k: "identificacion", etiqueta: "RUC O CÉDULA", ejemplo: "Del titular de la cuenta", seCopia: true },
  { k: "contacto", etiqueta: "CONTACTO", ejemplo: "Con quién se habla" },
  { k: "correo", etiqueta: "CORREO", ejemplo: "A dónde va el comprobante", tipo: "email", seCopia: true },
];

// EL LUGAR DE ENTREGA (Hernán, 14/12/2026: «lugar de entrega o despacho, a
// dónde»). Se escribe y se guarda con los demás, pero es de la obra y no del
// proveedor: «usar los de su última orden» no lo trae.
export const ENTREGA = { k: "entrega", etiqueta: "LUGAR DE ENTREGA", ejemplo: "Dirección y quién recibe, o «se retira en el local»" };
const TODOS = [ENTREGA, ...CAMPOS];

export const VACIA = Object.fromEntries(TODOS.map(c => [c.k, ""]));

const texto = v => String(v ?? "").trim();

/** Lo escrito, listo para guardar: sin espacios de más, y lo vacío como vacío. */
export function paraGuardar(datos = {}) {
  return Object.fromEntries(TODOS.map(({ k }) => {
    const v = texto(datos?.[k]);
    return [k, v ? (k === "correo" ? v.toLowerCase() : v) : null];
  }));
}

/** La fila de la base, para el formulario. */
export const paraElFormulario = fila => Object.fromEntries(TODOS.map(({ k }) => [k, texto(fila?.[k])]));

/** ¿Hay algo del proveedor? El lugar de entrega no cuenta: es de la obra. */
export const hayDatos = datos => CAMPOS.some(({ k }) => !!texto(datos?.[k]));

export const sonIguales = (a, b) => {
  const x = paraGuardar(a || {}), y = paraGuardar(b || {});
  return TODOS.every(({ k }) => x[k] === y[k]);
};

/** Lo que queda en el historial al guardarlos: qué cambió, sin escribir los números. */
export function dichoDelCambio(antes, datos) {
  const a = paraGuardar(antes || {}), b = paraGuardar(datos || {});
  const partes = [];
  if (CAMPOS.some(({ k }) => a[k] !== b[k])) {
    partes.push(!hayDatos(a) ? "Cargó los datos para la transferencia"
      : !hayDatos(b) ? "Borró los datos para la transferencia"
      : a.cuenta !== b.cuenta || a.banco !== b.banco || a.identificacion !== b.identificacion ? "Cambió la cuenta para la transferencia"
      : "Cambió el contacto o el correo del proveedor");
  }
  if (a.entrega !== b.entrega) partes.push(!a.entrega ? `Puso el lugar de entrega: ${b.entrega}` : !b.entrega ? "Borró el lugar de entrega" : `Cambió el lugar de entrega: ${b.entrega}`);
  return partes.join(" · ");
}

/** Lo que falta para poder mandarle la orden, en una línea; "" si está todo. */
export function loQueFalta(datos, { pideEntrega = true } = {}) {
  const sinCorreo = !correoDelProveedor(datos), sinLugar = pideEntrega && !texto(datos?.entrega);
  if (sinCorreo && sinLugar) return "Faltan su correo y el lugar de entrega: sin el correo no le llega nada, y el expediente no dice a dónde despachar.";
  if (sinCorreo) return "Falta su correo: sin él no le llegan ni la orden ni los comprobantes de pago.";
  if (sinLugar) return "Falta el lugar de entrega: el expediente no dice a dónde despachar.";
  return "";
}

/** Un correo entero: uno a medio escribir no recibe ningún comprobante. */
export const esCorreo = c => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(texto(c));

/** A dónde va el comprobante, o "" si no hay un correo que sirva. */
export const correoDelProveedor = datos => (esCorreo(datos?.correo) ? texto(datos.correo).toLowerCase() : "");

/** «terminada en 4321»: para nombrar una cuenta sin escribirla entera. */
export function cuentaEnCorto(cuenta) {
  const digitos = String(cuenta ?? "").replace(/\D/g, "");
  return digitos.length >= 6 ? `terminada en ${digitos.slice(-4)}` : "";
}

const soloDigitos = v => String(v ?? "").replace(/\D/g, "");

/**
 * LOS DE LA ÚLTIMA ORDEN DE ESE MISMO PROVEEDOR, para ofrecerlos.
 *
 * Es plata: acá no alcanza con que los nombres se parezcan. Vale el mismo RUC,
 * o el mismo nombre una vez sacado lo que no distingue («Ferretería», «S.A.»).
 * Y aun así se ofrecen, no se llenan solos: alguien mira la cuenta antes.
 *
 * @param filas     compras_transferencias, cualquier orden
 * @param ordenes   { id, proveedor } de esas filas
 * @param nucleo    (nombre) => lo que distingue a ese nombre (lib/proveedores.js)
 * @returns { fila, solicitudId } | null
 */
export function delMismoProveedor({ filas = [], ordenes = [], proveedor = "", ruc = "", excepto = null, nucleo = texto }) {
  const suyo = texto(proveedor) ? nucleo(proveedor) : "";
  const suRuc = soloDigitos(ruc);
  if (!suyo && !suRuc) return null;
  const nombreDe = new Map(ordenes.map(o => [String(o.id), o.proveedor]));
  const sirven = filas.filter(f => {
    if (excepto != null && String(f.solicitud_id) === String(excepto)) return false;
    // Sin la cuenta o el correo no hay nada que ahorrarle a nadie.
    if (!texto(f.cuenta) && !texto(f.correo)) return false;
    const otroRuc = soloDigitos(f.identificacion);
    if (suRuc && otroRuc) return suRuc === otroRuc;
    const otro = texto(nombreDe.get(String(f.solicitud_id)));
    return !!suyo && !!otro && nucleo(otro) === suyo;
  }).sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")));
  return sirven[0] ? { fila: sirven[0], solicitudId: sirven[0].solicitud_id } : null;
}

/**
 * EL LUGAR DE ENTREGA DE LA ÚLTIMA ORDEN DE ESE PROYECTO, para ofrecerlo: se
 * despacha casi siempre a la misma obra. Tampoco se llena solo.
 *
 * @param ordenes  { id, lead_id } de esas filas
 * @returns { entrega, solicitudId } | null
 */
export function delMismoProyecto({ filas = [], ordenes = [], leadId = null, excepto = null }) {
  if (!leadId) return null;
  const suyas = new Set(ordenes.filter(o => String(o.lead_id) === String(leadId)).map(o => String(o.id)));
  const f = filas.filter(x => texto(x.entrega) && suyas.has(String(x.solicitud_id)) && (excepto == null || String(x.solicitud_id) !== String(excepto)))
    .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")))[0];
  return f ? { entrega: texto(f.entrega), solicitudId: f.solicitud_id } : null;
}

/** Cómo se nombra lo que se ofrece: «Pichincha, cuenta terminada en 4321». */
export function enUnaLinea(datos) {
  const corta = cuentaEnCorto(datos?.cuenta);
  return [texto(datos?.banco), corta ? `cuenta ${corta}` : "", texto(datos?.correo)].filter(Boolean).join(" · ");
}

const c2 = v => Math.round((Number(v) || 0) * 100) / 100;

/**
 * CUÁNTO ES ESTE PAGO, para decirlo en el comprobante y en el correo. Lo
 * escrito; en blanco, lo mismo que registra el pago: lo que falta del
 * documento del control o, sin documento, el monto de la orden.
 *
 * @returns el monto, o null si no se sabe: entonces no se dice ninguno
 */
export function montoDeEstePago({ escrito, conDocumento = false, falta = 0, montoDeLaOrden = null }) {
  if (Number(escrito) > 0) return c2(escrito);
  const n = conDocumento ? falta : montoDeLaOrden;
  return Number(n) > 0.005 ? c2(n) : null;
}

/**
 * EL COMPROBANTE QUE LLEGA DESPUÉS del «Se pagó». Con un solo pago hecho es de
 * ese, y se sabe por cuánto. Con dos o más no se sabe de cuál es: no se dice
 * ningún monto, que está en el papel.
 */
export function montoDelQueLlegaDespues({ historial = [], pagadoMonto = null }) {
  const pagos = historial.filter(h => /^Pagado\b/.test(texto(h?.comentario)));
  return pagos.length === 1 && Number(pagadoMonto) > 0.005 ? c2(pagadoMonto) : null;
}

/**
 * QUÉ PASÓ CON EL CORREO, dicho en una línea.
 *
 * @param r  la respuesta de /api/aviso?de=pago
 * @returns { tono: "bien" | "ojo" | "mal", texto } | null si no había a quién mandarlo
 */
export function loQuePaso(r) {
  // «Mandárselo» lo toca alguien: si no salió, se le dice siempre.
  if (r?.despacho) {
    if (r.ok) return { tono: "bien", texto: `La orden se le mandó a ${r.correo}.` };
    if (r.vistaPrevia) return { tono: "ojo", texto: `En PRUEBAS no sale ningún correo. En el FOREMAN de verdad, esta orden le llega a ${r.correo}.` };
    return { tono: "mal", texto: `No se le mandó: ${String(r.error || (r.sinCorreo ? "falta el correo del proveedor" : "el correo no salió")).replace(/\.$/, "")}.` };
  }
  if (!r || r.sinOrden || r.sinCorreo || r.sinPermiso) return null;
  if (r.ok) {
    return { tono: "bien", texto: r.yaEnviado
      ? `Este comprobante ya se le había mandado a ${r.correo}.`
      : r.conExpediente ? `El comprobante se le mandó a ${r.correo}, con su cotización y lo aprobado.`
        : `El comprobante se le mandó a ${r.correo}.` };
  }
  if (r.vistaPrevia) return { tono: "ojo", texto: `En PRUEBAS no sale ningún correo. En el FOREMAN de verdad, este comprobante le llega a ${r.correo}.` };
  return { tono: "mal", texto: `El pago quedó registrado, pero el correo al proveedor no salió${r.error ? `: ${String(r.error).replace(/\.$/, "")}` : ""}. Se puede mandar de nuevo desde su comprobante.` };
}

/**
 * Lo que dice cada comprobante debajo de su nombre, y si se puede mandar.
 *
 * @param aviso   la fila de compras_avisos_de_pago de ese papel, o undefined
 * @param correo  el correo del proveedor, ya validado, o ""
 * @param paga    quien mira puede registrar pagos
 */
export function estadoDelComprobante({ aviso = null, correo = "", paga = false }) {
  if (aviso?.estado === "enviado") {
    const dia = aviso.enviado_at ? new Date(aviso.enviado_at).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }) : "";
    return { tono: "bien", texto: `Se le mandó a ${aviso.correo}${dia ? ` el ${dia}` : ""}`, boton: "" };
  }
  const boton = paga && correo ? (aviso ? "Mandar de nuevo" : "Mandárselo al proveedor") : "";
  if (aviso?.estado === "fallo") return { tono: "mal", texto: `No le llegó al proveedor${aviso.motivo ? `: ${String(aviso.motivo).replace(/\.$/, "")}` : ""}`, boton };
  if (aviso) return { tono: "ojo", texto: "Se está mandando, o quedó a medias", boton };
  return { tono: "", texto: "", boton };
}
