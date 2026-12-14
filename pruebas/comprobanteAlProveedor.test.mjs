// Los datos de transferencia de la orden de compra, y el comprobante que le
// llega al proveedor cuando se registra un pago (Hernán, 13/12/2026).
//
// La segunda mitad corre el servidor de verdad (api/_aviso-pago.js) contra una
// base, un depósito y un correo de mentira. Todos los datos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BANCOS, estaEnLaLista } from "../src/modules/compras/bancos.js";
import { paraGuardar, sonIguales, hayDatos, esCorreo, correoDelProveedor, cuentaEnCorto, delMismoProveedor, enUnaLinea, montoDeEstePago, montoDelQueLlegaDespues, loQuePaso, estadoDelComprobante, delMismoProyecto, dichoDelCambio, loQueFalta, tipoDeCuenta, tipoDeIdentificacion, avisoDeIdentificacion, avisoDelTelefono, paraElFormulario, CAMPOS } from "../src/modules/compras/transferencia.js";

process.env.SUPABASE_SECRET_KEY = "sb_secret_de_prueba";
process.env.RESEND_API_KEY = "re_de_prueba";
delete process.env.VERCEL_ENV;
delete process.env.SUPABASE_URL;
const { default: avisoDePago, puedePagar, correoDelPago, correoDeDespacho, expedienteDeLaOrden } = await import("../api/_aviso-pago.js");

// ── Las reglas ──

test("se guarda lo escrito sin espacios de más, y lo vacío como vacío", () => {
  assert.deepEqual(paraGuardar({ banco: " Banco de Prueba ", cuenta: "", correo: " Ventas@Proveedor.Invalid " }),
    { entrega: null, banco: "Banco de Prueba", cuenta: null, titular: null, identificacion: null, contacto: null, correo: "ventas@proveedor.invalid", tipo_cuenta: null, tipo_identificacion: null });
  assert.equal(sonIguales({ banco: "A " }, { banco: "A", cuenta: null }), true);
  assert.equal(sonIguales({ banco: "A" }, null), false);
  assert.equal(hayDatos({ banco: "  " }), false);
});

test("solo un correo entero recibe comprobantes", () => {
  for (const c of ["ventas@proveedor.ec", " Ventas@Proveedor.EC "]) assert.equal(esCorreo(c), true, c);
  for (const c of ["", "ventas", "ventas@", "ventas@proveedor", "a@b.ec, c@d.ec", "dos palabras@x.ec"]) assert.equal(esCorreo(c), false, c);
  assert.equal(correoDelProveedor({ correo: "ventas@prov" }), "");
});

test("una cuenta se nombra por sus últimos cuatro números, nunca entera", () => {
  assert.equal(cuentaEnCorto("Ahorros 2200-123-4567"), "terminada en 4567");
  assert.equal(cuentaEnCorto("1234"), "");
  assert.equal(enUnaLinea({ banco: "Banco de Prueba", cuenta: "Corriente 0001234567", correo: "" }), "Banco de Prueba · cuenta corriente terminada en 4567");
});

test("los de la orden anterior se ofrecen solo si es el MISMO proveedor", () => {
  const nucleo = n => String(n).toLowerCase().replace(/ferretería|s\.a\.|\s+/g, "");
  const filas = [
    { solicitud_id: 10, cuenta: "111111", identificacion: "0100000000001", updated_at: "2026-11-01" },
    { solicitud_id: 11, cuenta: "222222", identificacion: "0200000000001", updated_at: "2026-12-01" },
    { solicitud_id: 12, cuenta: "333333", identificacion: "0100000000001", updated_at: "2026-12-05" },
    { solicitud_id: 13, contacto: "Sin cuenta ni correo", updated_at: "2026-12-09" },
  ];
  const ordenes = [{ id: 10, proveedor: "Ferretería Alfa" }, { id: 11, proveedor: "Alfa Norte" }, { id: 12, proveedor: "Alfa S.A." }, { id: 13, proveedor: "Alfa" }];
  // «Alfa Norte» se parece y no es: ahí iría la plata de otro.
  assert.equal(delMismoProveedor({ filas, ordenes, proveedor: "Alfa", nucleo }).solicitudId, 12);
  assert.equal(delMismoProveedor({ filas, ordenes, proveedor: "Alfa", nucleo, excepto: 12 }).solicitudId, 10);
  assert.equal(delMismoProveedor({ filas, ordenes, proveedor: "Alf", nucleo }), null);
  // El RUC manda: mismo nombre con otro RUC es otro negocio.
  assert.equal(delMismoProveedor({ filas, ordenes, proveedor: "Alfa", ruc: "0900000000001", nucleo }), null);
  assert.equal(delMismoProveedor({ filas, ordenes, proveedor: "Otro nombre", ruc: "0200000000001", nucleo }).solicitudId, 11);
  assert.equal(delMismoProveedor({ filas, ordenes, proveedor: "", nucleo }), null);
});

test("cuánto es este pago: lo escrito, o lo que registra el pago en blanco", () => {
  assert.equal(montoDeEstePago({ escrito: "500", conDocumento: true, falta: 1000 }), 500);
  assert.equal(montoDeEstePago({ escrito: "", conDocumento: true, falta: 350.5 }), 350.5);
  assert.equal(montoDeEstePago({ escrito: "", conDocumento: false, montoDeLaOrden: 80 }), 80);
  assert.equal(montoDeEstePago({ escrito: "", conDocumento: true, falta: 0, montoDeLaOrden: 80 }), null);
});

test("el comprobante que llega después lleva monto solo si hubo un único pago", () => {
  const uno = [{ comentario: "Pagado · $500.00" }, { comentario: "Cargó los datos para la transferencia" }];
  assert.equal(montoDelQueLlegaDespues({ historial: uno, pagadoMonto: 500 }), 500);
  assert.equal(montoDelQueLlegaDespues({ historial: [...uno, { comentario: "Pagado · $200.00" }], pagadoMonto: 700 }), null);
  assert.equal(montoDelQueLlegaDespues({ historial: [], pagadoMonto: 500 }), null);
});

test("lo que pasó con el correo se dice en una línea", () => {
  assert.equal(loQuePaso({ ok: false, sinCorreo: true }), null);
  assert.equal(loQuePaso({ ok: false, sinOrden: true }), null);
  assert.equal(loQuePaso({ sinPermiso: true, error: "x" }), null);
  assert.equal(loQuePaso({ ok: true, correo: "a@b.ec" }).tono, "bien");
  assert.match(loQuePaso({ ok: false, vistaPrevia: true, correo: "a@b.ec" }).texto, /En PRUEBAS no sale ningún correo/);
  const mal = loQuePaso({ ok: false, correo: "a@b.ec", error: "no se pudo abrir el comprobante" });
  assert.equal(mal.tono, "mal");
  assert.match(mal.texto, /El pago quedó registrado/);
});

test("cada comprobante dice si le llegó, y solo quien paga lo puede mandar", () => {
  assert.equal(estadoDelComprobante({ correo: "a@b.ec", paga: true }).boton, "Mandárselo al proveedor");
  assert.equal(estadoDelComprobante({ correo: "a@b.ec", paga: false }).boton, "");
  assert.equal(estadoDelComprobante({ correo: "", paga: true }).boton, "");
  const ya = estadoDelComprobante({ aviso: { estado: "enviado", correo: "a@b.ec", enviado_at: "2026-12-13T15:00:00Z" }, correo: "a@b.ec", paga: true });
  assert.equal(ya.boton, "", "el que ya le llegó no se manda otra vez");
  assert.match(ya.texto, /^Se le mandó a a@b\.ec el 13/);
  assert.equal(estadoDelComprobante({ aviso: { estado: "fallo", motivo: "rebotó." }, correo: "a@b.ec", paga: true }).boton, "Mandar de nuevo");
});

test("quién registra pagos: la persona manda sobre su cargo, y el Director siempre", () => {
  assert.equal(puedePagar({ usuario: { rol: "owner" } }), true);
  assert.equal(puedePagar({ usuario: { rol: "assistant" } }), true);
  assert.equal(puedePagar({ usuario: { rol: "gerente" } }), true);
  assert.equal(puedePagar({ usuario: { rol: "residente" } }), false);
  assert.equal(puedePagar({ usuario: { rol: "residente" }, propios: [{ permiso: "compras.gestionar", activo: true }] }), true);
  assert.equal(puedePagar({ usuario: { rol: "assistant" }, delRol: [{ permiso: "compras.gestionar", activo: false }] }), false);
  assert.equal(puedePagar({ usuario: { rol: "assistant", activo: false } }), false);
  assert.equal(puedePagar({ usuario: null }), false);
});

test("el correo no lleva la cuenta entera, y lo escrito por alguien no entra como código", () => {
  const { asunto, html } = correoDelPago({
    orden: { id: 60, proveedor: "PROVEEDOR DE PRUEBA", descripcion: "Puertas <b>x</b>" },
    datos: { banco: "Banco de Prueba", cuenta: "Ahorros 2200123456", contacto: "Persona de Prueba" }, monto: 500, factura: "001-001-000000123",
    quien: { nombre: "Compras de prueba" },
  });
  assert.match(asunto, /Comprobante de pago por \$500,00 · Orden de compra N° 60/);
  assert.ok(!html.includes("2200123456"));
  assert.match(html, /cuenta terminada en 3456/);
  assert.match(html, /Puertas &lt;b&gt;x&lt;\/b&gt;/);
  assert.match(html, /001-001-000000123/);
  // Sin monto no se inventa ninguno.
  const sin = correoDelPago({ orden: { id: 60, descripcion: "Puertas" }, datos: {}, monto: null });
  assert.ok(!sin.html.includes("$") && !sin.asunto.includes("$"));
});

// ── El servidor, de punta a punta ──

let tablas, correos, resend;
function base(cambios = {}) {
  correos = []; resend = { ok: true };
  tablas = {
    usuarios: [{ id: 1, nombre: "Director de prueba", rol: "owner", email: "director@pruebas.invalid", activo: true },
      { id: 3, nombre: "Compras de prueba", rol: "assistant", email: "compras@pruebas.invalid", activo: true },
      { id: 7, nombre: "Residente de prueba", rol: "residente", email: "residente@pruebas.invalid", activo: true }],
    permisos_rol: [], usuario_permisos: [],
    compras_solicitudes: [{ id: 60, descripcion: "Puertas de prueba", proveedor: "PROVEEDOR DE PRUEBA", factura_id: 400, estado: "comprada" }],
    compras_adjuntos: [{ id: 500, solicitud_id: 60, tipo: "pago", storage_path: "compra-60/1-transferencia.pdf", nombre: "transferencia.pdf", monto: 500 },
      { id: 501, solicitud_id: 60, tipo: "cotizacion", storage_path: "compra-60/2-cotizacion.pdf", nombre: "cotizacion.pdf", monto: 900 }],
    compras_transferencias: [{ solicitud_id: 60, banco: "Banco de Prueba", cuenta: "Ahorros 2200123456", contacto: "Persona de Prueba", correo: "ventas@proveedor.invalid" }],
    compras_avisos_de_pago: [],
    obra_facturas: [{ id: 400, clase: "factura", numero_factura: "001-001-000000123", facturada_con_id: null }],
    obra_pagos: [{ id: 800, factura_id: 400, monto: 250, fecha: "2026-12-12", archivo_url: "obra-14/pago-1.pdf", archivo_nombre: "pago.pdf" },
      { id: 801, factura_id: 999, monto: 10, fecha: "2026-12-12", archivo_url: "obra-14/pago-2.pdf", archivo_nombre: "otro.pdf" }],
    ...cambios,
  };
}
const contesta = (status, cuerpo) => ({ ok: status < 400, status, json: async () => cuerpo, text: async () => JSON.stringify(cuerpo),
  arrayBuffer: async () => new TextEncoder().encode("papel de prueba").buffer });
let quienEntra = 3, sinArchivo = false;
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url);
  if (u.hostname === "api.resend.com") {
    correos.push(JSON.parse(op.body));
    return resend.ok ? contesta(200, { id: "re_1" }) : contesta(422, { message: "dirección rechazada", name: "validation_error" });
  }
  if (u.pathname === "/auth/v1/user") return quienEntra ? contesta(200, { app_metadata: { usuario_id: quienEntra, rol: "lo que sea" } }) : contesta(401, {});
  if (u.pathname.startsWith("/storage/")) {
    const ruta = decodeURIComponent(u.pathname);
    return sinArchivo === true || (sinArchivo && ruta.endsWith(sinArchivo)) ? contesta(404, {})
      : { ...contesta(200, {}), arrayBuffer: async () => new TextEncoder().encode(ruta.includes("expediente-proveedor") ? "expediente de prueba" : "papel de prueba").buffer };
  }
  const tabla = u.pathname.replace("/rest/v1/", "");
  const metodo = op.method || "GET";
  const cuerpo = op.body ? JSON.parse(op.body) : null;
  if (metodo === "POST") {
    if (tablas[tabla].some(f => f.papel === cuerpo.papel)) return contesta(200, []);
    const fila = { id: tablas[tabla].length + 1, ...cuerpo };
    tablas[tabla].push(fila);
    return contesta(201, [{ ...fila }]);
  }
  let filas = tablas[tabla] || [];
  for (const [k, v] of u.searchParams) {
    if (["select", "order", "limit", "on_conflict"].includes(k)) continue;
    if (k === "or") {
      const [, hasta] = v.match(/intento_at\.lt\.([^)]+)\)/);
      filas = filas.filter(f => f.estado === "fallo" || (f.estado === "enviando" && f.intento_at < hasta));
    } else if (v.startsWith("eq.")) filas = filas.filter(f => String(f[k]) === v.slice(3));
    else if (v.startsWith("neq.")) filas = filas.filter(f => String(f[k]) !== v.slice(4));
    else if (v.startsWith("in.(")) { const s = v.slice(4, -1).split(","); filas = filas.filter(f => s.includes(String(f[k]))); }
  }
  if (metodo === "PATCH") filas.forEach(f => Object.assign(f, cuerpo));
  return contesta(200, filas.map(f => ({ ...f })));
};
async function pedir(body, quien = 3) {
  quienEntra = quien;
  const res = { status(c) { this.codigo = c; return this; }, json(d) { this.cuerpo = d; return this; } };
  const callado = console.error; console.error = () => {};
  try { await avisoDePago({ method: "POST", headers: { authorization: "Bearer x" }, body }, res); } finally { console.error = callado; }
  return res;
}

test("compras registra el pago con su comprobante: al proveedor le llega un correo con el papel", async () => {
  base();
  const r = await pedir({ adjuntoId: 500 });
  assert.deepEqual(r.cuerpo, { ok: true, correo: "ventas@proveedor.invalid" });
  assert.equal(correos.length, 1);
  assert.deepEqual(correos[0].to, ["ventas@proveedor.invalid"]);
  assert.deepEqual(correos[0].reply_to, ["compras@pruebas.invalid"], "la respuesta le llega a quien pagó");
  assert.equal(correos[0].attachments[0].filename, "transferencia.pdf");
  assert.equal(Buffer.from(correos[0].attachments[0].content, "base64").toString(), "papel de prueba");
  assert.match(correos[0].html, /\$500,00/);
  const [a] = tablas.compras_avisos_de_pago;
  assert.equal(a.estado, "enviado"); assert.equal(a.por, 3); assert.equal(a.monto, 500);
});

test("el mismo comprobante no se manda dos veces, ni con dos toques a la vez", async () => {
  base();
  await Promise.all([pedir({ adjuntoId: 500 }), pedir({ adjuntoId: 500 })]);
  assert.equal(correos.length, 1);
  const r = await pedir({ adjuntoId: 500 });
  assert.deepEqual(r.cuerpo, { ok: true, yaEnviado: true, correo: "ventas@proveedor.invalid" });
  assert.equal(correos.length, 1);
});

test("si el correo no sale queda dicho por qué, y se puede mandar de nuevo", async () => {
  base();
  resend.ok = false;
  const r = await pedir({ adjuntoId: 500 });
  assert.equal(r.codigo, 200); assert.equal(r.cuerpo.ok, false);
  assert.equal(tablas.compras_avisos_de_pago[0].estado, "fallo");
  resend.ok = true;
  // Corregido el correo, va al nuevo.
  tablas.compras_transferencias[0].correo = "cobros@proveedor.invalid";
  assert.deepEqual((await pedir({ adjuntoId: 500 })).cuerpo, { ok: true, correo: "cobros@proveedor.invalid" });
  assert.equal(tablas.compras_avisos_de_pago.length, 1);
  assert.equal(tablas.compras_avisos_de_pago[0].correo, "cobros@proveedor.invalid");
  assert.equal(tablas.compras_avisos_de_pago[0].motivo, null);
});

test("sin el papel no sale ningún correo: dice que va adjunto", async () => {
  base();
  sinArchivo = true;
  const r = await pedir({ adjuntoId: 500 });
  sinArchivo = false;
  assert.equal(r.cuerpo.ok, false);
  assert.equal(correos.length, 0);
  assert.equal(tablas.compras_avisos_de_pago[0].estado, "fallo");
});

test("sin un correo entero no se manda ni se anota nada", async () => {
  for (const correo of [null, "", "ventas@proveedor"]) {
    base();
    tablas.compras_transferencias[0].correo = correo;
    assert.deepEqual((await pedir({ adjuntoId: 500 })).cuerpo, { ok: false, sinCorreo: true });
    assert.equal(correos.length, 0);
    assert.equal(tablas.compras_avisos_de_pago.length, 0);
  }
});

test("solo sale lo que es un comprobante de pago: una cotización no se le manda a nadie", async () => {
  base();
  // El servidor pide los de tipo «pago»: el 501 es una cotización.
  assert.equal((await pedir({ adjuntoId: 501 })).codigo, 404);
  assert.equal(correos.length, 0);
});

test("un residente no le manda correos al proveedor, y sin sesión tampoco", async () => {
  base();
  const r = await pedir({ adjuntoId: 500 }, 7);
  assert.equal(r.codigo, 403); assert.equal(r.cuerpo.sinPermiso, true);
  assert.equal((await pedir({ adjuntoId: 500 }, null)).codigo, 401);
  assert.equal(correos.length, 0);
});

test("un pago registrado en Proveedores también llega, si la factura es de una orden", async () => {
  base();
  assert.equal((await pedir({ pagoId: 800 }, 1)).cuerpo.ok, true);
  assert.equal(correos[0].attachments[0].filename, "pago.pdf");
  assert.match(correos[0].html, /\$250,00/);
  assert.match(correos[0].html, /12 de diciembre de 2026/);
  // La factura 999 no tiene orden: no hay a quién mandarle.
  assert.deepEqual((await pedir({ pagoId: 801 }, 1)).cuerpo, { ok: false, sinOrden: true });
  assert.equal(correos.length, 1);
});

test("en una vista previa no sale nada, y se dice", async () => {
  base();
  process.env.VERCEL_ENV = "preview";
  try {
    const r = await pedir({ adjuntoId: 500 });
    assert.equal(r.cuerpo.vistaPrevia, true); assert.equal(r.cuerpo.ok, false);
    assert.equal(correos.length, 0);
  } finally { delete process.env.VERCEL_ENV; }
});

// ── Su expediente, en vez del comprobante suelto (Hernán, 14/12/2026) ──

const EXPEDIENTE = "compra-60/expediente-proveedor-1765731600000.pdf";
const contenido = n => Buffer.from(correos[n].attachments[0].content, "base64").toString();

test("con un pago le llega su expediente, y sigue siendo un correo por comprobante", async () => {
  base();
  const r = await pedir({ adjuntoId: 500, expediente: EXPEDIENTE });
  assert.deepEqual(r.cuerpo, { ok: true, correo: "ventas@proveedor.invalid", conExpediente: true });
  assert.equal(correos[0].attachments.length, 1);
  assert.equal(correos[0].attachments[0].filename, "Orden de compra 60.pdf");
  assert.equal(contenido(0), "expediente de prueba");
  assert.match(correos[0].html, /con lo aprobado y el comprobante/);
  assert.equal(tablas.compras_avisos_de_pago[0].papel, "compra-60/1-transferencia.pdf");
  assert.equal((await pedir({ adjuntoId: 500, expediente: EXPEDIENTE.replace("600000", "600001") })).cuerpo.yaEnviado, true);
  assert.equal(correos.length, 1);
  assert.match(loQuePaso(r.cuerpo).texto, /con su cotización y lo aprobado/);
});

test("si el expediente no abre, el comprobante le llega igual", async () => {
  base(); sinArchivo = EXPEDIENTE;
  const r = await pedir({ adjuntoId: 500, expediente: EXPEDIENTE });
  sinArchivo = false;
  assert.deepEqual(r.cuerpo, { ok: true, correo: "ventas@proveedor.invalid" });
  assert.equal(contenido(0), "papel de prueba");
  assert.match(correos[0].html, /El comprobante va adjunto/);
});

test("la pantalla no puede hacer salir cualquier archivo: solo el expediente de ESA orden", async () => {
  assert.equal(expedienteDeLaOrden(EXPEDIENTE, 60), EXPEDIENTE);
  for (const ruta of ["compra-61/expediente-proveedor-1.pdf", "compra-60/2-cotizacion.pdf", "compra-60/../compra-61/expediente-proveedor-1.pdf",
    "compra-60/expediente-proveedor-1.pdf/../2-cotizacion.pdf", "x/compra-60/expediente-proveedor-1.pdf", "", null]) {
    assert.equal(expedienteDeLaOrden(ruta, 60), null, String(ruta));
    base();
    assert.equal((await pedir({ solicitudId: 60, expediente: ruta })).codigo, 400);
    assert.equal(correos.length, 0);
    // En un pago va el comprobante, y no ese archivo.
    await pedir({ adjuntoId: 500, expediente: ruta });
    assert.equal(contenido(0), "papel de prueba");
  }
});

test("para despacho: la orden aprobada le llega sin montos en el texto, y queda anotado", async () => {
  base();
  const r = await pedir({ solicitudId: 60, expediente: EXPEDIENTE });
  assert.deepEqual(r.cuerpo, { ok: true, correo: "ventas@proveedor.invalid" });
  assert.equal(correos[0].subject, "Orden de compra N° 60");
  assert.equal(contenido(0), "expediente de prueba");
  assert.ok(!correos[0].html.includes("$") && !correos[0].html.includes("2200123456"));
  const [a] = tablas.compras_avisos_de_pago;
  assert.deepEqual([a.papel, a.monto, a.estado], [EXPEDIENTE, null, "enviado"]);
  // Y no gasta el turno del comprobante, que le llega cuando se paga.
  assert.equal((await pedir({ adjuntoId: 500 })).cuerpo.ok, true);
  assert.equal(correos.length, 2);
});

test("para despacho no sale si no está aprobada, si no abre el documento o si lo pide un residente", async () => {
  base(); tablas.compras_solicitudes[0].estado = "pendiente_aprobacion";
  assert.match((await pedir({ solicitudId: 60, expediente: EXPEDIENTE })).cuerpo.error, /no está aprobada/);
  base(); sinArchivo = true;
  assert.equal((await pedir({ solicitudId: 60, expediente: EXPEDIENTE })).cuerpo.ok, false);
  sinArchivo = false; base();
  assert.equal((await pedir({ solicitudId: 60, expediente: EXPEDIENTE }, 7)).codigo, 403);
  assert.equal(correos.length, 0);
  // Lo tocó alguien: si no salió, siempre se le dice por qué.
  assert.match(loQuePaso({ ok: false, sinCorreo: true, despacho: true }).texto, /falta el correo/);
  assert.match(loQuePaso({ ok: false, vistaPrevia: true, correo: "a@b.ec", despacho: true }).texto, /En PRUEBAS no sale ningún correo.*esta orden/);
  assert.equal(loQuePaso({ ok: true, correo: "a@b.ec", despacho: true }).tono, "bien");
});

// ── El lugar de entrega (Hernán, 14/12/2026: «lugar de entrega o despacho, a dónde») ──

test("el lugar de entrega sale en el correo de despacho, y nunca como código", async () => {
  base(); tablas.compras_transferencias[0].entrega = "Calle de Prueba 123 <b>piso 2</b>";
  await pedir({ solicitudId: 60, expediente: EXPEDIENTE });
  assert.match(correos[0].html, /Lugar de entrega:<\/strong> Calle de Prueba 123 &lt;b&gt;piso 2/);
  base();
  await pedir({ solicitudId: 60, expediente: EXPEDIENTE });
  assert.ok(!correos[0].html.includes("Lugar de entrega"));
});

test("solo el lugar no es «tener sus datos»: los del proveedor se siguen ofreciendo", () => {
  assert.equal(hayDatos({ entrega: "Calle de Prueba 123" }), false);
  assert.equal(sonIguales({ entrega: "A" }, { entrega: "B" }), false);
});

test("el lugar que se ofrece es el de la última orden de ESE proyecto", () => {
  const filas = [
    { solicitud_id: 70, entrega: "Obra vieja", updated_at: "2026-12-01" }, { solicitud_id: 71, entrega: "Obra nueva", updated_at: "2026-12-10" },
    { solicitud_id: 72, entrega: "La de OTRO proyecto", updated_at: "2026-12-12" }, { solicitud_id: 73, entrega: " ", updated_at: "2026-12-13" }];
  const ordenes = [{ id: 70, lead_id: 5 }, { id: 71, lead_id: 5 }, { id: 72, lead_id: 6 }, { id: 73, lead_id: 5 }];
  assert.deepEqual(delMismoProyecto({ filas, ordenes, leadId: "5" }), { entrega: "Obra nueva", solicitudId: 71 });
  assert.deepEqual(delMismoProyecto({ filas, ordenes, leadId: 5, excepto: 71 }), { entrega: "Obra vieja", solicitudId: 70 });
  assert.equal(delMismoProyecto({ filas, ordenes, leadId: 9 }), null);
  assert.equal(delMismoProyecto({ filas, ordenes, leadId: null }), null);
});

test("el historial dice qué cambió, sin escribir la cuenta", () => {
  const datos = { banco: "Banco de Prueba", cuenta: "2200123456", entrega: "Calle de Prueba 123" };
  assert.equal(dichoDelCambio(null, datos), "Cargó los datos para la transferencia · Puso el lugar de entrega: Calle de Prueba 123");
  assert.equal(dichoDelCambio(datos, { ...datos, entrega: "Bodega de Prueba" }), "Cambió el lugar de entrega: Bodega de Prueba");
  assert.equal(dichoDelCambio(datos, { ...datos, entrega: "" }), "Borró el lugar de entrega");
  assert.equal(dichoDelCambio(datos, { ...datos, cuenta: "2200999999" }), "Cambió la cuenta para la transferencia");
  assert.equal(dichoDelCambio(datos, { ...datos, contacto: "Persona de Prueba" }), "Cambió el teléfono o el correo del proveedor");
});

test("lo que falta para mandársela se dice, y a un servicio no se le pide lugar", () => {
  const suyo = { correo: "ventas@proveedor.invalid", banco: "Banco de Prueba", cuenta: "2200123456", identificacion: "0100000000" };
  assert.match(loQueFalta({ ...suyo, correo: "", entrega: "Calle" }), /^Falta su correo/);
  assert.equal(loQueFalta(suyo), "Falta el lugar de entrega.");
  assert.equal(loQueFalta(suyo, { pideEntrega: false }), "");
  assert.equal(loQueFalta({ ...suyo, entrega: "Calle" }), "");
});

test("AHORROS O CORRIENTE, RUC O CÉDULA: lo elegido, y lo que ya dice el número (Hernán, 14/12/2026)", () => {
  // Escrito junto, como se hacía hasta la 221: se separa y el número queda solo, para copiarlo.
  const d = paraGuardar({ banco: "Banco de Prueba", cuenta: "Ahorros 2200-123456", identificacion: "1790000000001" });
  assert.deepEqual([d.tipo_cuenta, d.cuenta, d.tipo_identificacion], ["ahorros", "2200-123456", "ruc"]);
  assert.equal(paraGuardar({ cuenta: "Cta. corriente 0001234567" }).tipo_cuenta, "corriente");
  // Lo elegido manda sobre lo que se deduce, y sin elegir no se inventa nada.
  assert.equal(tipoDeCuenta({ tipo_cuenta: "corriente", cuenta: "2200123456" }), "corriente");
  assert.equal(tipoDeCuenta({ cuenta: "2200123456" }), "");
  assert.equal(tipoDeIdentificacion({ identificacion: "0100000000" }), "cedula");
  assert.equal(tipoDeIdentificacion({ identificacion: "01000" }), "");
  // El largo que no corresponde se avisa, no traba.
  assert.equal(avisoDeIdentificacion({ tipo_identificacion: "ruc", identificacion: "1790000000001" }), "");
  assert.match(avisoDeIdentificacion({ tipo_identificacion: "ruc", identificacion: "0100000000" }), /Un RUC lleva 13 números: este tiene 10/);
  assert.match(avisoDeIdentificacion({ identificacion: "12345" }), /un RUC lleva 13 y una cédula 10/);
  assert.equal(avisoDeIdentificacion({}), "");
  // Lo viejo, leído de la base, no se toma por un cambio.
  const fila = { cuenta: "Ahorros 2200123456", identificacion: "1790000000001" };
  assert.equal(sonIguales(paraElFormulario(fila), fila), true);
  // Cambiar de ahorros a corriente es cambiar la cuenta, y así queda en el historial.
  assert.equal(dichoDelCambio({ ...fila }, { ...fila, cuenta: "2200123456", tipo_cuenta: "corriente" }), "Cambió la cuenta para la transferencia");
  assert.match(correoDelPago({ orden: { id: 1 }, datos: { banco: "Banco de Prueba", cuenta: "2200123456", tipo_cuenta: "ahorros" }, monto: 10 }).html, /Banco de Prueba, cuenta de ahorros terminada en 3456/);
});

test("EL TITULAR Y SU NÚMERO VAN APARTE: «falta el campo para poner el número de cédula o RUC» (Hernán, 14/12/2026)", () => {
  assert.deepEqual(CAMPOS.map(c => c.k), ["correo", "titular", "identificacion", "contacto", "banco", "cuenta"], "en el orden que pidió");
  // Lo que se escribió cuando había un solo casillero: el nombre, donde iba el número.
  const vieja = { banco: "Banco de Prueba", cuenta: "2200123456", identificacion: "Persona de Prueba", tipo_identificacion: "cedula", correo: "a@proveedor.invalid" };
  const form = paraElFormulario(vieja);
  assert.deepEqual([form.titular, form.identificacion, form.tipo_identificacion], ["Persona de Prueba", "", "cedula"]);
  assert.equal(sonIguales(form, vieja), true, "abrirla no guarda nada");
  assert.equal(loQueFalta(form, { pideEntrega: false }), "Falta el número de cédula.");
  // Con el número puesto quedan los dos.
  const ya = paraGuardar({ ...form, identificacion: "0100000000" });
  assert.deepEqual([ya.titular, ya.identificacion], ["Persona de Prueba", "0100000000"]);
  assert.equal(loQueFalta(ya, { pideEntrega: false }), "");
  assert.equal(dichoDelCambio(vieja, ya), "Cambió la cuenta para la transferencia");
  // Con el titular puesto, otro texto en el lugar del número no se pierde: se avisa.
  const mal = { titular: "Persona de Prueba", identificacion: "Otra Persona" };
  assert.equal(paraGuardar(mal).identificacion, "Otra Persona");
  assert.match(avisoDeIdentificacion(mal), /va el número/);
  assert.equal(loQueFalta({ ...vieja, identificacion: "", tipo_identificacion: "" }, { pideEntrega: false }), "Falta el número de RUC o cédula.");
});

test("CONTACTO ES EL TELÉFONO: no se lo saluda por su número, y se avisa si no sirve para WhatsApp", () => {
  const saludo = contacto => [correoDelPago({ orden: { id: 1 }, datos: { contacto }, monto: 10 }).html, correoDeDespacho({ orden: { id: 1 }, datos: { contacto } }).html];
  for (const html of saludo("0990000000")) { assert.match(html, /Buen día:/); assert.doesNotMatch(html, /0990000000/); }
  for (const html of saludo("Persona de Prueba")) assert.match(html, /Estimado\/a Persona de Prueba:/);
  for (const bien of ["", "0990000000", "099 000 0000", "+593 99 000 0000"]) assert.equal(avisoDelTelefono({ contacto: bien }), "");
  for (const raro of ["09900", "022000000", "Persona de Prueba"]) assert.match(avisoDelTelefono({ contacto: raro }), /celular de 10 números/);
});

test("lo que falta para poder pagarle y mandarle la orden, en una línea", () => {
  assert.equal(loQueFalta({}), "Faltan su correo, su cuenta del banco y el lugar de entrega. Sin el correo no le llegan ni la orden ni los comprobantes de pago.");
  assert.equal(loQueFalta({ correo: "a@proveedor.invalid" }, { pideEntrega: false }), "Falta su cuenta del banco.");
});

test("LA LISTA DE BANCOS: sin repetidos, con los del Ecuador, y lo que no está se puede escribir", () => {
  const todos = BANCOS.flatMap(g => g.nombres);
  assert.equal(new Set(todos).size, todos.length);
  assert.deepEqual(BANCOS.map(g => g.nombres.length), [7, 17, 44, 4]);
  ["Banco Pichincha", "Produbanco", "BanEcuador", "Cooperativa 29 de Octubre", "Mutualista Pichincha"].forEach(b => assert.ok(estaEnLaLista(b), b));
  assert.equal(estaEnLaLista("Cooperativa chica de prueba"), false);
  const d = readFileSync(new URL("../src/modules/compras/DatosDeTransferencia.jsx", import.meta.url), "utf8");
  assert.match(d, /<option value="otro">Otro: escribirlo<\/option>/);
});
