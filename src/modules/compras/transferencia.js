// LOS DATOS PARA TRANSFERIRLE AL PROVEEDOR, y el comprobante que le llega.
// Las reglas, sin base de datos, para poder probarlas.
//
// Hernán, 13/12/2026: «me gustaría un campo para llenar datos de
// transferencia: banco, cuenta, RUC o cédula, contacto, correo. Una vez
// [compras] o admin haga la transferencia y ponga pagado, sea parcial o total,
// FOREMAN envía un correo con el comprobante al proveedor».
import { paraWhatsApp } from "../leads/aprobaciones.js";
import { bancoDeLaLista } from "./bancos.js";

// EN ESTE ORDEN Y CON ESTOS NOMBRES (Hernán, 14/12/2026): «correo: a quien se
// envía; nombre de persona o empresa; RUC o cédula: número; teléfono: número
// para eventualmente enviar a WP; banco; cuenta corriente o ahorros; N° de
// cuenta». Antes el nombre y su número compartían un solo casillero, «Titular»,
// y el número se quedaba sin lugar. El teléfono se guarda en `contacto`.
export const CAMPOS = [
  { k: "correo", etiqueta: "CORREO", ejemplo: "A quién se le envía", tipo: "email", seCopia: true },
  { k: "titular", etiqueta: "NOMBRE DE LA PERSONA O EMPRESA", ejemplo: "A nombre de quién está la cuenta", seCopia: true },
  // Con los botones al lado, «Número de: RUC | Cédula».
  { k: "identificacion", etiqueta: "RUC O CÉDULA", conBotones: "NÚMERO DE", ejemplo: "El número", seCopia: true, numeros: true },
  { k: "contacto", etiqueta: "TELÉFONO", ejemplo: "Su celular, para WhatsApp", tipo: "tel", seCopia: true },
  { k: "banco", etiqueta: "BANCO", ejemplo: "Qué banco es" },
  { k: "cuenta", etiqueta: "N° DE CUENTA", ejemplo: "El número de la cuenta", seCopia: true, numeros: true },
];

// EL LUGAR DE ENTREGA (Hernán, 14/12/2026: «lugar de entrega o despacho, a
// dónde»). Se escribe y se guarda con los demás, pero es de la obra y no del
// proveedor: «usar los de su última orden» no lo trae.
export const ENTREGA = { k: "entrega", etiqueta: "LUGAR DE ENTREGA", ejemplo: "Dirección y quién recibe, o «se retira en el local»" };

// DE QUÉ ES LA CUENTA Y DE QUÉ ES EL NÚMERO DEL TITULAR, con botones (Hernán,
// 14/12/2026: «escoger si es cuenta de ahorros o corriente», «escoger si es RUC
// o cédula, con su número»). El banco los pide los dos para transferir.
export const TIPOS = {
  cuenta: { k: "tipo_cuenta", opciones: [["corriente", "Corriente"], ["ahorros", "Ahorros"]] },
  identificacion: { k: "tipo_identificacion", opciones: [["ruc", "RUC"], ["cedula", "Cédula"]] },
};
const TODOS = [ENTREGA, ...CAMPOS, TIPOS.cuenta, TIPOS.identificacion];

export const VACIA = Object.fromEntries(TODOS.map(c => [c.k, ""]));

const texto = v => String(v ?? "").trim();
const soloDigitos = v => String(v ?? "").replace(/\D/g, "");

/** Ahorros o corriente: lo elegido o, si se escribió con el número («Ahorros 2200…»), eso. "" si no se sabe. */
export function tipoDeCuenta(datos) {
  const elegido = texto(datos?.tipo_cuenta);
  if (elegido) return elegido;
  return /ahorro/i.test(texto(datos?.cuenta)) ? "ahorros" : /corriente/i.test(texto(datos?.cuenta)) ? "corriente" : "";
}

/** RUC o cédula: lo elegido o, si no se eligió, lo que dice el largo: 13 números es un RUC y 10 una cédula. */
export function tipoDeIdentificacion(datos) {
  const elegido = texto(datos?.tipo_identificacion), n = soloDigitos(datos?.identificacion).length;
  return elegido || (n === 13 ? "ruc" : n === 10 ? "cedula" : "");
}

/** El número no tiene el largo de lo que dice ser: en una línea, o "". No traba: se avisa. */
export function avisoDeIdentificacion(datos) {
  const n = soloDigitos(datos?.identificacion).length;
  if (!n) return texto(datos?.identificacion) ? "En RUC o cédula va el número: el nombre va en su casillero." : "";
  const tipo = tipoDeIdentificacion(datos), largo = { ruc: 13, cedula: 10 }[tipo];
  if (!largo) return `Tiene ${n} números: un RUC lleva 13 y una cédula 10.`;
  return n === largo ? "" : `${tipo === "ruc" ? "Un RUC" : "Una cédula"} lleva ${largo} números: este tiene ${n}.`;
}

/** El teléfono no sirve para WhatsApp: en una línea, o "". No traba: puede ser un fijo. */
export function avisoDelTelefono(datos) {
  return !texto(datos?.contacto) || paraWhatsApp(datos.contacto) ? "" : "Para WhatsApp hace falta un celular de 10 números, como 0991234567.";
}

/**
 * Quién es el titular y cuál es su número. Hasta la 222 el nombre se escribía
 * donde iba el número: sin titular puesto, un texto sin ningún número es él.
 */
function titularYNumero(datos) {
  const titular = texto(datos?.titular), numero = texto(datos?.identificacion);
  return !titular && numero && !soloDigitos(numero) ? { titular: numero, identificacion: "" } : { titular, identificacion: numero };
}

/** El número solo: «Ahorros 2200-123» ya dice aparte que es de ahorros. */
const numeroDeCuenta = v => (/ahorro|corriente/i.test(texto(v)) ? texto((texto(v).match(/\d[\d\s-]*/) || [""])[0]) : texto(v));

/** Lo escrito, listo para guardar: sin espacios de más, y lo vacío como vacío. */
export function paraGuardar(datos = {}) {
  const suyo = titularYNumero(datos);
  return Object.fromEntries(TODOS.map(({ k }) => {
    const v = k === "cuenta" ? numeroDeCuenta(datos?.cuenta) : k === "tipo_cuenta" ? tipoDeCuenta(datos)
      : k === "tipo_identificacion" ? tipoDeIdentificacion(datos) : k in suyo ? suyo[k] : texto(datos?.[k]);
    return [k, v ? (k === "correo" ? v.toLowerCase() : v) : null];
  }));
}

/** La fila de la base, para el formulario. */
export const paraElFormulario = fila => {
  const d = paraGuardar(fila || {});
  return Object.fromEntries(TODOS.map(({ k }) => [k, d[k] ?? ""]));
};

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
  if ([...CAMPOS, TIPOS.cuenta, TIPOS.identificacion].some(({ k }) => a[k] !== b[k])) {
    partes.push(!hayDatos(a) ? "Cargó los datos para la transferencia"
      : !hayDatos(b) ? "Borró los datos para la transferencia"
      : ["cuenta", "banco", "titular", "identificacion", "tipo_cuenta", "tipo_identificacion"].some(k => a[k] !== b[k]) ? "Cambió la cuenta para la transferencia"
      : "Cambió el teléfono o el correo del proveedor");
  }
  if (a.entrega !== b.entrega) partes.push(!a.entrega ? `Puso el lugar de entrega: ${b.entrega}` : !b.entrega ? "Borró el lugar de entrega" : `Cambió el lugar de entrega: ${b.entrega}`);
  return partes.join(" · ");
}

/** Lo que falta para poder mandarle la orden, en una línea; "" si está todo. */
export function loQueFalta(datos, { pideEntrega = true } = {}) {
  const sinCorreo = !correoDelProveedor(datos), sinCuenta = !texto(datos?.banco) || !texto(datos?.cuenta);
  // Sin el número del titular el banco no deja transferir.
  const sinNumero = !sinCuenta && !soloDigitos(datos?.identificacion);
  const cual = { ruc: "RUC", cedula: "cédula" }[tipoDeIdentificacion(datos)] || "RUC o cédula";
  const faltan = [sinCorreo && "su correo", sinCuenta && "su cuenta del banco", sinNumero && `el número de ${cual}`,
    pideEntrega && !texto(datos?.entrega) && "el lugar de entrega"].filter(Boolean);
  if (!faltan.length) return "";
  const lista = faltan.length === 1 ? faltan[0] : `${faltan.slice(0, -1).join(", ")} y ${faltan[faltan.length - 1]}`;
  return `Falta${faltan.length > 1 ? "n" : ""} ${lista}.${sinCorreo ? " Sin el correo no le llegan ni la orden ni los comprobantes de pago." : ""}`;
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

/** Cómo se nombra lo que se ofrece: «Pichincha · cuenta de ahorros terminada en 4321». */
export function enUnaLinea(datos) {
  const corta = cuentaEnCorto(datos?.cuenta);
  const tipo = { ahorros: "cuenta de ahorros", corriente: "cuenta corriente" }[tipoDeCuenta(datos)] || "cuenta";
  return [texto(datos?.banco), corta ? `${tipo} ${corta}` : "", texto(datos?.correo)].filter(Boolean).join(" · ");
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

// ── LA FOTO CON LOS DATOS DE LA CUENTA ─────────────────────────────────────
//
// Hernán, 16/12/2026: «en órdenes de compra subo una imagen con los datos de
// cuenta de la persona a pagar. Que NOVA lea esa foto y se complete los datos,
// o bien llenar manualmente como estaba». NOVA lee (leerDatosDeCuenta.js); acá
// se decide qué entra a los casilleros.

/**
 * Lo que NOVA leyó, listo para los casilleros. Solo lo que vino: lo que no leyó
 * no borra lo que ya estaba escrito. Los números, solo sus dígitos; el banco, el
 * de la lista si es uno de ellos.
 *
 * @param leido  { titular, identificacion, tipo_identificacion, banco, tipo_cuenta, cuenta, correo, telefono }
 * @returns los casilleros que se llenan, con su valor
 */
/**
 * LAS CUENTAS DE LA FOTO (Hernán, 16/12/2026). Un proveedor manda a veces dos o
 * más (Bermeo Hnos.: Pichincha y Pacífico): NOVA las lee todas y se elige a cuál
 * se le paga. Cada una con su banco (el de la lista), su tipo y sus dígitos; sin
 * número ni banco no es una cuenta. La misma, una sola vez.
 *
 * @param leido  { cuentas: [{ banco, tipo_cuenta, cuenta }] } o, como antes, banco / tipo_cuenta / cuenta sueltos
 * @returns [{ banco?, tipo_cuenta?, cuenta? }]
 */
export function cuentasDeLaFoto(leido = {}) {
  const lista = Array.isArray(leido?.cuentas) && leido.cuentas.length ? leido.cuentas : [leido || {}];
  const vistas = new Set(), cuentas = [];
  for (const c of lista) {
    const una = {};
    if (texto(c?.banco)) una.banco = bancoDeLaLista(texto(c.banco));
    const tipo = texto(c?.tipo_cuenta).toLowerCase();
    if (tipo === "ahorros" || tipo === "corriente") una.tipo_cuenta = tipo;
    const cuenta = soloDigitos(c?.cuenta);
    if (cuenta) una.cuenta = cuenta;
    // Sin número ni banco no es una cuenta; un número que no se leyó queda para escribirlo.
    const clave = cuenta || (una.banco && `banco:${una.banco}`);
    if (!clave || vistas.has(clave)) continue;
    vistas.add(clave);
    cuentas.push(una);
  }
  return cuentas;
}

/** «Banco Pichincha · corriente · 3095187704», para elegir entre las cuentas de la foto. */
export const cuentaParaElegir = c => [c.banco, c.tipo_cuenta, c.cuenta].filter(Boolean).join(" · ");

export function datosDeLaFoto(leido = {}) {
  const d = {}, t = k => texto(leido?.[k]);
  if (t("titular")) d.titular = t("titular");
  const id = soloDigitos(leido?.identificacion);
  if (id) {
    d.identificacion = id;
    // El largo manda: 13 números es un RUC y 10 una cédula. Si no, lo que dijo NOVA.
    const tipo = id.length === 13 ? "ruc" : id.length === 10 ? "cedula" : t("tipo_identificacion").toLowerCase();
    if (tipo === "ruc" || tipo === "cedula") d.tipo_identificacion = tipo;
  }
  // La cuenta entra sola si la foto trae una. Con dos o más, se elige (cuentasDeLaFoto).
  const cuentas = cuentasDeLaFoto(leido);
  if (cuentas.length === 1) Object.assign(d, cuentas[0]);
  if (esCorreo(leido?.correo)) d.correo = t("correo").toLowerCase();
  if (soloDigitos(leido?.telefono).length >= 7) d.contacto = t("telefono");
  return d;
}

const DICHO = { titular: "el nombre", identificacion: "el número de RUC o cédula", banco: "el banco", tipo_cuenta: "si es de ahorros o corriente",
  cuenta: "el N° de cuenta", correo: "el correo", contacto: "el teléfono" };
const enLista = partes => (partes.length < 2 ? partes.join("") : `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`);

/**
 * Qué llenó NOVA y qué no, en una línea, para mirarlo contra la foto.
 *
 * @param antes  lo que había en los casilleros
 * @param leido  lo que devolvió datosDeLaFoto
 * @returns { tono: "bien" | "ojo", texto }
 */
export function queLeyoLaFoto(antes = {}, leido = {}, cuentas = []) {
  const llenos = Object.keys(DICHO).filter(k => k in leido);
  // Varias cuentas en la foto: el banco y el número esperan a que se elija una.
  if (cuentas.length > 1) {
    return { tono: "ojo", texto: [`La foto trae ${cuentas.length} cuentas: tocá a cuál se le paga y se llenan el banco y el N° de cuenta.`,
      llenos.length && `NOVA ya llenó ${enLista(llenos.map(k => DICHO[k]))}: miralos contra la foto antes de transferir.`].filter(Boolean).join(" ") };
  }
  if (!llenos.length) return { tono: "ojo", texto: "NOVA no encontró los datos de una cuenta en esa imagen. Escribilos a mano." };
  // Lo que hace falta para transferir y no se leyó.
  const faltan = ["titular", "identificacion", "banco", "cuenta"].filter(k => !(k in leido) && !texto(antes?.[k]));
  const otra = texto(antes?.cuenta) && leido.cuenta && soloDigitos(antes.cuenta) !== leido.cuenta ? cuentaEnCorto(antes.cuenta) : "";
  return {
    tono: faltan.length ? "ojo" : "bien",
    texto: [`NOVA llenó ${enLista(llenos.map(k => DICHO[k]))}: miralos contra la foto antes de transferir.`,
      otra && `Antes había otra cuenta (${otra}).`,
      faltan.length && `No leyó ${enLista(faltan.map(k => DICHO[k]))}: escribilo a mano.`].filter(Boolean).join(" "),
  };
}

// ── LA FICHA DEL PROVEEDOR ─────────────────────────────────────────────────
//
// Hernán, 16/12/2026: «es importante ir haciendo una base de datos de los
// proveedores para que el llenado a futuro sea más rápido», y que en la orden
// nueva «se llenan solos». Lo guardado en una orden queda también en la ficha
// de ese proveedor (proveedores_cuentas, migración 232), y de ahí lo trae la
// próxima. Es plata: se escribe y se lee solo cuando no hay duda de cuál es.

/** Lo de la cuenta que va en la ficha. El lugar de entrega no: es de la obra. */
export const DE_LA_FICHA = ["titular", "identificacion", "tipo_identificacion", "banco", "tipo_cuenta", "cuenta", "correo", "contacto"];

/**
 * A QUÉ FICHA VA lo guardado en una orden: la del proveedor que se llama igual
 * (el mismo nombre, sacado lo que no distingue). Si hay dos así, o solo uno que
 * se parece, no se adivina; si no hay ninguno, es un proveedor nuevo.
 *
 * @param lista     proveedores [{ id, nombre }]
 * @param parecido  (a, b) => se parecen (lib/proveedores.js, esElMismo)
 * @returns { id } | { nuevo: true } | null si no se escribe en ninguna
 */
export function aQueFicha({ lista = [], proveedor = "", nucleo = texto, parecido = () => false }) {
  const suyo = texto(proveedor) ? nucleo(proveedor) : "";
  if (!suyo) return null;
  const iguales = lista.filter(p => nucleo(p.nombre) === suyo);
  if (iguales.length === 1) return { id: iguales[0].id };
  if (iguales.length > 1) return null;
  return lista.some(p => parecido(p, { nombre: proveedor })) ? null : { nuevo: true };
}

/**
 * DE QUÉ FICHA SE TRAEN: la del mismo RUC o, sin él, la del mismo nombre. Una
 * sola: con dos no se sabe de quién es la cuenta.
 * @returns el id del proveedor, o null
 */
export function deQueFicha({ lista = [], proveedor = "", ruc = "", nucleo = texto }) {
  const suRuc = soloDigitos(ruc);
  if (suRuc) {
    const porRuc = lista.filter(p => soloDigitos(p.ruc) === suRuc);
    if (porRuc.length === 1) return porRuc[0].id;
  }
  const suyo = texto(proveedor) ? nucleo(proveedor) : "";
  if (!suyo) return null;
  const iguales = lista.filter(p => nucleo(p.nombre) === suyo);
  return iguales.length === 1 ? iguales[0].id : null;
}

/**
 * Lo que se escribe en la ficha: lo guardado en la orden. Lo que la orden deja
 * en blanco no borra lo que la ficha ya sabía.
 * @returns la fila nueva, o null si no cambia nada
 */
export function paraLaFicha(guardado = {}, ficha = null) {
  const d = paraGuardar(guardado);
  const nuevo = Object.fromEntries(DE_LA_FICHA.map(k => [k, d[k] ?? ficha?.[k] ?? null]));
  if (!DE_LA_FICHA.some(k => nuevo[k])) return null;
  return DE_LA_FICHA.some(k => nuevo[k] !== (ficha?.[k] ?? null)) ? nuevo : null;
}

/** «Puestos de su ficha: Banco Pichincha · cuenta de ahorros terminada en 3456 · cobros@…». */
export function dichoDeLosPuestos(puestos) {
  if (!puestos?.fila) return "";
  const de = puestos.de === "ficha" ? "su ficha de proveedor" : `la orden N° ${puestos.solicitudId} de este proveedor`;
  return `Puestos de ${de}: ${enUnaLinea(puestos.fila)}. Si cambió algo, corregilo acá o leé una foto.`;
}

