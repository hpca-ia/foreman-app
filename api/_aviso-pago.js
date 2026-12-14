// El comprobante de un pago, por correo, al proveedor.
//
// Hernán, 13/12/2026: «una vez [compras] o admin haga la transferencia y ponga
// pagado, sea parcial o total, FOREMAN envía un correo con el comprobante al
// proveedor».
//
// POST { adjuntoId }  un comprobante subido en la orden de compra
// POST { pagoId }     un pago del control (Proveedores) con su comprobante
// POST { solicitudId, expediente }  la orden aprobada, para que despache
//
// CON `expediente` —la ruta de un PDF que la pantalla armó y dejó en la carpeta
// de esa orden— va ese documento en vez del comprobante suelto: su cotización,
// lo aprobado y los comprobantes (Hernán, 14/12/2026: «eso es lo que le
// llegaría por correo o le enviamos para despacho»). Solo vale con ese nombre y
// en la carpeta de esa orden: otra ruta no se manda. Si no se puede abrir, en un
// pago va el comprobante solo.
//
// DE LA PANTALLA LLEGA SOLO CUÁL. El correo del proveedor, el papel y el monto
// se leen de la base: lo que sale hacia afuera no puede ser lo que diga un
// pedido armado a mano.
//
// UNA VEZ POR COMPROBANTE. Antes de mandar se anota el papel en
// compras_avisos_de_pago, donde es único (migración 220): dos toques seguidos,
// o dos pantallas a la vez, mandan un solo correo. Si falló, se puede repetir.
//
// Lo que NO lleva: el nombre del proyecto, lo que falta pagar ni la cuenta
// entera. Es un correo a alguien de afuera.

import { rest, deposito, configurado, usuarioDeToken } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const plata = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const esCorreo = c => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(String(c || "").trim());

/** El expediente para el proveedor, solo si es de ESA orden. null si no. */
export function expedienteDeLaOrden(ruta, ordenId) {
  const m = String(ruta || "").match(/^compra-(\d+)\/expediente-proveedor-\d+\.pdf$/);
  return m && Number(m[1]) === Number(ordenId) ? m[0] : null;
}

// Un intento que quedó a medias —la función se cortó— se puede repetir después de esto.
const A_MEDIAS = 3 * 60 * 1000;

// Con los que nace cada cargo (src/lib/permisos.js); lo que se haya cambiado en Ajustes manda.
const DE_FABRICA = {
  assistant: { "compras.gestionar": true, "compras.aprobar": false },
  gerente: { "compras.gestionar": false, "compras.aprobar": true },
};

/**
 * ¿Esta persona registra pagos? Compras y quien da el visto. Manda lo que se le
 * puso a la persona; si no, su cargo; el Director, siempre.
 */
export function puedePagar({ usuario, delRol = [], propios = [] }) {
  if (!usuario || usuario.activo === false) return false;
  if (usuario.rol === "owner") return true;
  return ["compras.gestionar", "compras.aprobar"].some(permiso => {
    const suyo = propios.find(p => p.permiso === permiso);
    if (suyo) return !!suyo.activo;
    const rol = delRol.find(p => p.permiso === permiso);
    return rol ? !!rol.activo : !!DE_FABRICA[usuario.rol]?.[permiso];
  });
}

/** A quién se saluda. «Contacto» es el teléfono (222): solo si ahí hay un nombre, y nunca «Estimado/a 099…». */
const aQuienSaluda = datos => (/\d/.test(String(datos?.contacto || "")) ? "" : String(datos?.contacto || "").trim());

/** Lo que le llega al proveedor. Sin red, para poder probarlo y mirarlo. */
export function correoDelPago({ orden, datos, monto = null, fecha = null, factura = "", quien = null, conExpediente = false }) {
  const digitos = String(datos?.cuenta || "").replace(/\D/g, "");
  const cuenta = [String(datos?.banco || "").trim(), digitos.length >= 6
    ? `${{ ahorros: "cuenta de ahorros", corriente: "cuenta corriente" }[datos?.tipo_cuenta] || "cuenta"} terminada en ${digitos.slice(-4)}` : ""].filter(Boolean).join(", ");
  const hayMonto = Number(monto) > 0;
  const dia = /^\d{4}-\d{2}-\d{2}/.test(String(fecha || ""))
    ? new Date(`${String(fecha).slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
  const fila = (k, v) => (v ? `<tr>
      <td style="padding:6px 14px 6px 0;border-top:1px solid #F3F4F6;color:#6B7280;white-space:nowrap;vertical-align:top">${esc(k)}</td>
      <td style="padding:6px 0;border-top:1px solid #F3F4F6;color:#111827">${esc(v)}</td>
    </tr>` : "");
  const contacto = aQuienSaluda(datos);
  return {
    asunto: `Comprobante de pago${hayMonto ? ` por ${plata(monto)}` : ""} · Orden de compra N° ${orden.id}`,
    html: plantilla({
      titulo: "Comprobante de pago",
      subtitulo: `Orden de compra N° ${orden.id}`,
      cuerpo: `
        <p style="margin:0 0 12px">${contacto ? `Estimado/a ${esc(contacto)}:` : "Buen día:"}</p>
        <p style="margin:0 0 14px">HCA Studio le realizó un pago${hayMonto ? ` por <strong>${plata(monto)}</strong>` : ""}. ${conExpediente
          ? "Adjuntamos el documento de la orden, con lo aprobado y el comprobante." : "El comprobante va adjunto a este correo."}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13.5px">
          ${fila("Proveedor", orden.proveedor)}
          ${fila("Concepto", orden.descripcion)}
          ${fila("Factura", factura)}
          ${fila("Monto", hayMonto ? plata(monto) : "")}
          ${fila("Fecha", dia)}
          ${fila("Pagado a", cuenta)}
        </table>
        <p style="margin:16px 0 0">Si algo no coincide, responda a este correo${quien?.nombre ? `: le llega a ${esc(quien.nombre)}` : ""}.</p>`,
      pie: "Correo automático de FOREMAN · HCA Studio.",
    }),
  };
}

/** La orden aprobada, para que despache. No lleva montos en el texto: están en el documento. */
export function correoDeDespacho({ orden, datos, quien = null }) {
  const contacto = aQuienSaluda(datos), entrega = String(datos?.entrega || "").trim();
  return {
    asunto: `Orden de compra N° ${orden.id}`,
    html: plantilla({
      titulo: "Orden de compra",
      subtitulo: `N° ${orden.id}`,
      cuerpo: `
        <p style="margin:0 0 12px">${contacto ? `Estimado/a ${esc(contacto)}:` : "Buen día:"}</p>
        <p style="margin:0 0 14px">HCA Studio aprobó esta orden de compra${orden.proveedor ? ` para <strong>${esc(orden.proveedor)}</strong>` : ""}. El documento adjunto dice qué se aprobó y en qué cantidades.</p>
        <p style="margin:0 0 14px">Por favor, despachar y facturar según ese listado.</p>
        ${entrega ? `<p style="margin:0 0 14px"><strong>Lugar de entrega:</strong> ${esc(entrega)}</p>` : ""}
        <p style="margin:16px 0 0">Si algo no coincide, responda a este correo${quien?.nombre ? `: le llega a ${esc(quien.nombre)}` : ""}.</p>`,
      pie: "Correo automático de FOREMAN · HCA Studio.",
    }),
  };
}

/** El comprobante y la orden a la que va, desde la orden o desde el control. */
async function buscarElPapel({ adjuntoId, pagoId }) {
  if (adjuntoId) {
    const [a] = await json(await rest(`compras_adjuntos?id=eq.${adjuntoId}&tipo=eq.pago&select=id,solicitud_id,storage_path,nombre,monto`));
    return a ? { ruta: a.storage_path, nombre: a.nombre, monto: a.monto, fecha: null, ordenes: [a.solicitud_id] } : null;
  }
  const [p] = await json(await rest(`obra_pagos?id=eq.${pagoId}&select=id,factura_id,monto,fecha,archivo_url,archivo_nombre`));
  if (!p?.archivo_url) return null;
  // La orden de esa factura, o la del anticipo que esa factura reemplazó.
  const previas = await json(await rest(`obra_facturas?facturada_con_id=eq.${p.factura_id}&select=id`));
  const ids = [p.factura_id, ...previas.map(f => f.id)];
  const ordenes = await json(await rest(`compras_solicitudes?factura_id=in.(${ids.join(",")})&estado=neq.anulada&select=id&order=id`));
  return { ruta: p.archivo_url, nombre: p.archivo_nombre, monto: p.monto, fecha: p.fecha, ordenes: ordenes.map(o => o.id) };
}

/** Anotar que este papel se está mandando. null: ya salió, o está saliendo ahora. */
async function tomarElTurno(fila) {
  const nueva = await json(await rest("compras_avisos_de_pago?on_conflict=papel", {
    method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify(fila),
  }));
  if (nueva[0]) return nueva[0];
  const viejo = new Date(Date.now() - A_MEDIAS).toISOString();
  const otraVez = await json(await rest(
    `compras_avisos_de_pago?papel=eq.${encodeURIComponent(fila.papel)}&or=(estado.eq.fallo,and(estado.eq.enviando,intento_at.lt.${viejo}))`,
    { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ ...fila, motivo: null }) }));
  return otraVez[0] || null;
}

const cerrar = (id, campos) => rest(`compras_avisos_de_pago?id=eq.${id}`, {
  method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(campos),
});

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  const cuenta = await usuarioDeToken(req);
  if (!cuenta) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });

  const adjuntoId = Number(req.body?.adjuntoId) || null, pagoId = Number(req.body?.pagoId) || null;
  // Sin un comprobante, es la orden para que despache.
  const despachoDe = !adjuntoId && !pagoId ? Number(req.body?.solicitudId) || null : null;
  if (!adjuntoId && !pagoId && !despachoDe) return res.status(400).json({ error: "Falta el comprobante." });
  const ordenPedida = despachoDe ? expedienteDeLaOrden(req.body?.expediente, despachoDe) : null;
  if (despachoDe && !ordenPedida) return res.status(400).json({ error: "Falta el documento de la orden." });

  // QUIÉN LO PIDE sale de su sesión, no de lo que mande la pantalla.
  const usuarioId = Number(cuenta.app_metadata?.usuario_id) || 0;
  const [usuario] = await json(await rest(`usuarios?id=eq.${usuarioId}&select=id,nombre,email,rol,activo`));
  const [delRol, propios] = await Promise.all([
    json(await rest(`permisos_rol?rol=eq.${encodeURIComponent(usuario?.rol || "")}&permiso=in.(compras.gestionar,compras.aprobar)&select=permiso,activo`)),
    json(await rest(`usuario_permisos?usuario_id=eq.${usuarioId}&permiso=in.(compras.gestionar,compras.aprobar)&select=permiso,activo`)),
  ]);
  if (!puedePagar({ usuario, delRol, propios })) return res.status(403).json({ sinPermiso: true, error: "El comprobante se lo manda al proveedor quien registra los pagos." });

  const papel = despachoDe ? { ruta: ordenPedida, monto: null, fecha: null, ordenes: [despachoDe] } : await buscarElPapel({ adjuntoId, pagoId });
  if (!papel?.ruta) return res.status(404).json({ error: "No se encontró el comprobante." });
  // Un pago de una factura sin orden de compra no tiene datos de transferencia.
  if (!papel.ordenes.length) return res.status(200).json({ ok: false, sinOrden: true });

  const filas = await json(await rest(`compras_transferencias?solicitud_id=in.(${papel.ordenes.join(",")})&select=*`));
  const datos = filas.find(f => esCorreo(f.correo));
  if (!datos) return res.status(200).json({ ok: false, sinCorreo: true });
  const correo = String(datos.correo).trim().toLowerCase();

  const [orden] = await json(await rest(`compras_solicitudes?id=eq.${datos.solicitud_id}&select=id,descripcion,proveedor,factura_id,estado`));
  if (!orden) return res.status(404).json({ error: "No se encontró la orden de compra." });
  if (despachoDe && !["aprobada", "comprada", "recibida"].includes(orden.estado)) {
    return res.status(200).json({ ok: false, correo, error: "la orden no está aprobada" });
  }

  const turno = await tomarElTurno({
    solicitud_id: orden.id, papel: papel.ruta, monto: Number(papel.monto) > 0 ? Number(papel.monto) : null,
    correo, estado: "enviando", intento_at: new Date().toISOString(), por: usuario.id, por_nombre: usuario.nombre,
  });
  if (!turno) {
    const [ya] = await json(await rest(`compras_avisos_de_pago?papel=eq.${encodeURIComponent(papel.ruta)}&select=estado,correo`));
    if (ya?.estado === "enviado") return res.status(200).json({ ok: true, yaEnviado: true, correo: ya.correo });
    if (ya) return res.status(200).json({ ok: false, correo, error: "ya se está mandando" });
    return res.status(200).json({ ok: false, correo, error: "no se pudo anotar el envío" });
  }

  const fallo = async (error, extra = {}) => {
    await cerrar(turno.id, { estado: "fallo", motivo: String(error).slice(0, 300) });
    return res.status(200).json({ ok: false, correo, error, ...extra });
  };
  try {
    // SIN EL PAPEL NO SE MANDA NADA: el correo dice que va adjunto.
    const abrir = async ruta => {
      const archivo = await deposito(`object/task-files/${String(ruta).split("/").map(encodeURIComponent).join("/")}`);
      return archivo.ok ? Buffer.from(await archivo.arrayBuffer()).toString("base64") : null;
    };
    const nombreDelExpediente = `Orden de compra ${orden.id}.pdf`;
    const suExpediente = despachoDe ? ordenPedida : expedienteDeLaOrden(req.body?.expediente, orden.id);
    const expediente = suExpediente ? await abrir(suExpediente).catch(() => null) : null;
    const contenido = expediente || (despachoDe ? null : await abrir(papel.ruta));
    if (!contenido) return await fallo(despachoDe ? "no se pudo abrir el documento de la orden" : "no se pudo abrir el comprobante");

    const [doc] = orden.factura_id
      ? await json(await rest(`obra_facturas?id=eq.${orden.factura_id}&select=clase,numero_factura`)) : [];
    const { asunto, html } = despachoDe ? correoDeDespacho({ orden, datos, quien: usuario }) : correoDelPago({
      orden, datos, monto: papel.monto, fecha: papel.fecha, conExpediente: !!expediente,
      factura: doc?.clase === "factura" ? doc.numero_factura || "" : "", quien: usuario,
    });
    const r = await enviarCorreo({
      to: [correo], subject: asunto, html, adjuntos: [{ filename: expediente ? nombreDelExpediente : papel.nombre || "Comprobante de pago", content: contenido }],
      responderA: esCorreo(usuario.email) ? [String(usuario.email).trim()] : null,
    });
    if (!r?.ok) return await fallo(r?.error || "el servidor de correo no contestó", r?.vistaPrevia ? { vistaPrevia: true } : {});
    await cerrar(turno.id, { estado: "enviado", motivo: null, enviado_at: new Date().toISOString(), resend_id: r.id || null });
    return res.status(200).json({ ok: true, correo, ...(expediente && !despachoDe ? { conExpediente: true } : {}) });
  } catch (e) {
    res.causa = e;
    return fallo("se cortó el envío");
  }
}
