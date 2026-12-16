// Lo que espera a alguien en Oficina, por correo: un gasto o el rol de un mes.
//
// Hernán, 13/12/2026: «hay gastos generales que se deben aprobar»; y quien los
// aprueba dice «de qué cuenta pagarlos o de qué proyecto». Sin aviso, lo pedido
// quedaba esperando a que alguien abriera la pantalla.
//
// POST { que: "gasto" | "rol", id }
// POST { que: "comprobante", id }   el comprobante de un sueldo pagado, a esa persona
//
// QUÉ SE DICE Y A QUIÉN LO DECIDE LA BASE, por el estado en que quedó:
//   pedido             al Director, para que apruebe y diga de dónde se paga
//   aprobado           a quien paga: los que entran a Oficina y no son el Director
//   devuelto           a quien lo pidió, con lo que hay que cambiar
// De la pantalla llega solo cuál. A quien hizo el cambio no se le escribe.
//
// LOS SUELDOS NO VAN EN EL CORREO. Dice el mes, cuántas personas y el total: un
// correo se reenvía, y lo que gana cada uno se ve adentro de FOREMAN.
//
// LOS PENDIENTES (migración 229) no se cuentan: se dice solo cuántos quedan. Al
// aprobar, se cuenta lo que falta pagar; así el aviso de una segunda aprobación
// habla de ese sueldo y no de los ya pagados.
//
// EL COMPROBANTE DE UN SUELDO (Hernán, 15/12/2026: «ponerle el correo de cada
// uno de ellos y FOREMAN envía un correo»; uno por persona, migración 231) le
// llega solo a esa persona, al correo de su ficha, con su mes y su monto. De la
// pantalla llega solo cuál sueldo: el correo, el papel y el monto se leen de la
// base. Una vez por comprobante: se anota «enviando» antes de mandarlo, así dos
// toques seguidos mandan uno solo; si falló, se puede repetir.

import { rest, deposito, configurado, usuarioDeToken } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";

const APP = process.env.APP_URL || "https://foreman-app-ebon.vercel.app";
const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const plata = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const esCorreo = c => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(String(c || "").trim());

// Con los que nace cada cargo (src/lib/permisos.js); lo que se haya cambiado en Ajustes manda.
const DE_FABRICA = ["assistant"];

/** ¿Entra a Oficina? La misma cuenta que hace la base en oficina_puede(). */
export function entraAOficina({ usuario, delRol = [], propios = [] }) {
  if (!usuario || usuario.activo === false) return false;
  if (usuario.rol === "owner") return true;
  const suyo = propios.find(p => Number(p.usuario_id) === Number(usuario.id));
  if (suyo) return !!suyo.activo;
  const rol = delRol.find(p => p.rol === usuario.rol);
  return rol ? !!rol.activo : DE_FABRICA.includes(usuario.rol);
}

const mesLargo = mes => new Date(`${String(mes).slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-EC", { month: "long", year: "numeric", timeZone: "UTC" });
const diaLargo = d => (/^\d{4}-\d{2}-\d{2}/.test(String(d || ""))
  ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");

/** Lo que le llega a la persona con el comprobante de su sueldo. Sin red, para poder probarlo y mirarlo. */
export function correoDelSueldo({ nombre = "", mes, monto, fecha = null, quien = null }) {
  const primero = String(nombre || "").trim().split(/\s+/)[0] || "";
  const cuando = mesLargo(mes);
  const renglon = (k, v) => (v ? `<tr>
      <td style="padding:6px 14px 6px 0;border-top:1px solid #F3F4F6;color:#6B7280;white-space:nowrap;vertical-align:top">${esc(k)}</td>
      <td style="padding:6px 0;border-top:1px solid #F3F4F6;color:#111827">${esc(v)}</td>
    </tr>` : "");
  return {
    asunto: `Comprobante de su sueldo de ${cuando}`,
    html: plantilla({
      titulo: "Comprobante de pago",
      subtitulo: `Sueldo de ${cuando}`,
      cuerpo: `
        <p style="margin:0 0 12px">${primero ? `Hola, ${esc(primero)}:` : "Buen día:"}</p>
        <p style="margin:0 0 14px">HCA Studio le pagó el sueldo de ${esc(cuando)} por <strong>${plata(monto)}</strong>. El comprobante va adjunto a este correo.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13.5px">
          ${renglon("Mes", cuando)}
          ${renglon("Monto", plata(monto))}
          ${renglon("Fecha del pago", diaLargo(fecha))}
        </table>
        <p style="margin:16px 0 0">Si algo no coincide, responda a este correo${quien?.nombre ? `: le llega a ${esc(quien.nombre)}` : ""}.</p>`,
      pie: "Correo automático de FOREMAN · HCA Studio.",
    }),
  };
}

// Un «enviando» que quedó colgado (se cortó a la mitad) se puede volver a tomar.
const A_MEDIAS = 5 * 60 * 1000;

/** Manda el comprobante de un sueldo a esa persona. Devuelve lo que pasó, para la pantalla. */
async function mandarElComprobante(id, quien) {
  const [l] = await json(await rest(`oficina_rol_lineas?id=eq.${id}&select=id,rol_id,empleado_id,nombre,monto,pago_id,comprobante_url,comprobante_nombre,correo_estado,correo_a`));
  if (!l) return { ok: false, error: "No se encontró ese sueldo." };
  if (!l.pago_id) return { ok: false, error: "Ese sueldo todavía no está pagado." };
  if (!l.comprobante_url) return { ok: false, error: "Falta el comprobante." };
  const [persona] = await json(await rest(`oficina_empleados?id=eq.${Number(l.empleado_id)}&select=id,nombre,email`));
  if (!esCorreo(persona?.email)) return { ok: false, sinCorreo: true };
  const correo = String(persona.email).trim().toLowerCase();

  // EL TURNO: solo si nadie lo mandó ya, con ESTE papel.
  const viejo = new Date(Date.now() - A_MEDIAS).toISOString();
  const tomado = await json(await rest(
    `oficina_rol_lineas?id=eq.${id}&comprobante_url=eq.${encodeURIComponent(l.comprobante_url)}&or=(correo_estado.is.null,correo_estado.eq.fallo,and(correo_estado.eq.enviando,correo_at.lt.${viejo}))`,
    { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ correo_estado: "enviando", correo_a: correo, correo_at: new Date().toISOString(), correo_motivo: null }) }));
  if (!tomado[0]) {
    return l.correo_estado === "enviado" ? { ok: true, yaEnviado: true, correo: l.correo_a } : { ok: false, correo, error: "ya se está mandando" };
  }
  const cerrar = campos => rest(`oficina_rol_lineas?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(campos) });
  const fallo = async (error, extra = {}) => {
    await cerrar({ correo_estado: "fallo", correo_motivo: String(error).slice(0, 300) });
    return { ok: false, correo, error, ...extra };
  };
  try {
    // SIN EL PAPEL NO SE MANDA NADA: el correo dice que va adjunto.
    const archivo = await deposito(`object/task-files/${String(l.comprobante_url).split("/").map(encodeURIComponent).join("/")}`);
    const contenido = archivo.ok ? Buffer.from(await archivo.arrayBuffer()).toString("base64") : null;
    if (!contenido) return await fallo("no se pudo abrir el comprobante");
    const [[rol], [pago]] = await Promise.all([
      json(await rest(`oficina_roles?id=eq.${Number(l.rol_id)}&select=mes`)),
      json(await rest(`oficina_pagos?id=eq.${Number(l.pago_id)}&select=fecha`)),
    ]);
    const { asunto, html } = correoDelSueldo({ nombre: persona.nombre || l.nombre, mes: rol?.mes, monto: l.monto, fecha: pago?.fecha, quien });
    const r = await enviarCorreo({
      to: [correo], subject: asunto, html, adjuntos: [{ filename: l.comprobante_nombre || "Comprobante de pago", content: contenido }],
      responderA: esCorreo(quien?.email) ? [String(quien.email).trim()] : null,
    });
    if (!r?.ok) return await fallo(r?.error || "no salió", r?.vistaPrevia ? { vistaPrevia: true } : {});
    await cerrar({ correo_estado: "enviado", correo_at: new Date().toISOString() });
    return { ok: true, correo };
  } catch (e) {
    return fallo(e?.message || "no salió");
  }
}

/** En qué quedó, dicho para el correo; null si no hay nada que avisar. */
export const momentoDe = ({ que, fila }) => (
  fila?.estado === "pedido" ? "pedido"
    : fila?.estado === "aprobado" ? "aprobado"
      : que === "gasto" && fila?.estado === "devuelto" ? "devuelto"
        : que === "rol" && fila?.estado === "borrador" && fila.nota ? "devuelto" : null);

/** Lo que dice el correo. Sin red, para poder probarlo y mirarlo. */
export function correoDeOficina({ que, momento, fila, lineas = [], deDonde = "", pendientes = 0 }) {
  const gasto = que === "gasto";
  // Un abono de una cuenta por pagar también es un gasto: solo cambia dónde se lo busca.
  const solapa = !gasto ? "Sueldos" : fila.deuda_id ? "Cuentas por pagar" : "Gastos";
  const cosa = gasto ? String(fila.concepto || "Gasto de oficina").trim() : `Sueldos de ${mesLargo(fila.mes)}`;
  const monto = gasto ? Number(fila.monto) || 0 : lineas.reduce((s, l) => s + (Number(l.monto) || 0), 0);
  const titulo = { pedido: "Para aprobar", aprobado: "Aprobado, para pagar", devuelto: "Hay que revisarlo" }[momento];
  const nota = gasto ? fila.devuelto_nota : fila.nota;
  const renglon = (k, v) => (v ? `<tr>
      <td style="padding:6px 14px 6px 0;border-top:1px solid #F3F4F6;color:#6B7280;white-space:nowrap;vertical-align:top">${esc(k)}</td>
      <td style="padding:6px 0;border-top:1px solid #F3F4F6;color:#111827">${esc(v)}</td>
    </tr>` : "");
  const dice = {
    pedido: `${esc(fila.pedido_nombre || "La administración")} pide aprobar esto. Al aprobarlo, se dice de dónde se paga.`,
    aprobado: `${esc(fila.aprobado_nombre || "El Director")} lo aprobó. Falta pagarlo y marcarlo como pagado.`,
    devuelto: `Volvió con una nota: <strong>${esc(nota || "hay que revisarlo")}</strong>`,
  }[momento];
  return {
    asunto: `${titulo}: ${cosa} · ${plata(monto)}`,
    html: plantilla({
      titulo, subtitulo: `Oficina · ${solapa}`,
      cuerpo: `
        <p style="margin:0 0 14px">${dice}</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13.5px">
          ${renglon(gasto ? "Qué es" : "Rol", cosa)}
          ${renglon("Proveedor", gasto ? fila.proveedor : "")}
          ${renglon("Personas", gasto ? "" : String(lineas.length))}
          ${renglon("Pendientes", !gasto && pendientes ? `${pendientes} ${pendientes === 1 ? "queda" : "quedan"} para una segunda aprobación` : "")}
          ${renglon("Monto", plata(monto))}
          ${renglon("Se paga desde", momento === "aprobado" ? deDonde : "")}
        </table>
        <div style="margin-top:18px"><a href="${APP}" style="display:inline-block;background:#0F3D3E;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:13.5px;font-weight:600">Abrir FOREMAN</a></div>`,
    }),
  };
}

/** Los sueldos de los que habla el correo, y cuántos quedan pendientes. */
export function lineasDelAviso(todas = [], momento) {
  const pendientes = todas.filter(l => l.pendiente && !l.pago_id).length;
  const lineas = todas.filter(l => !l.pendiente && (momento !== "aprobado" || !l.pago_id));
  return { lineas, pendientes };
}

/** «Banco de Prueba $60,00 y Casa Uno $40,00»: de dónde dijo el Director que se paga. */
async function nombrarElOrigen(origenes) {
  const suma = new Map(), aMano = new Map();
  for (const o of origenes.flatMap(x => (Array.isArray(x) ? x : []))) {
    // «Otro», escrito a mano: plata que no está en FOREMAN (migración 230).
    const texto = o.otro != null ? String(o.otro).trim().replace(/\s+/g, " ") || "Otro" : null;
    if (texto) aMano.set(`o${texto}`, `${texto} (fuera de FOREMAN)`);
    const clave = texto ? `o${texto}` : o.cuenta_id ? `c${Number(o.cuenta_id)}` : o.lead_id ? `p${Number(o.lead_id)}` : null;
    if (clave) suma.set(clave, (suma.get(clave) || 0) + (Number(o.monto) || 0));
  }
  if (!suma.size) return "";
  const ids = letra => [...suma.keys()].filter(k => k[0] === letra).map(k => Number(k.slice(1)));
  const [cuentas, leads] = await Promise.all([
    ids("c").length ? json(await rest(`oficina_cuentas?id=in.(${ids("c").join(",")})&select=id,nombre`)) : [],
    ids("p").length ? json(await rest(`leads?id=in.(${ids("p").join(",")})&select=id,nombre`)) : [],
  ]);
  const nombre = new Map([...cuentas.map(c => [`c${c.id}`, c.nombre]), ...leads.map(l => [`p${l.id}`, l.nombre]), ...aMano]);
  const partes = [...suma].map(([k, v]) => `${nombre.get(k) || "una cuenta"}${suma.size > 1 ? ` ${plata(v)}` : ""}`);
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}` : partes[0];
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  const cuenta = await usuarioDeToken(req);
  if (!cuenta) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });

  const que = ["rol", "gasto", "comprobante"].includes(req.body?.que) ? req.body.que : null, id = Number(req.body?.id) || null;
  if (!que || !id) return res.status(400).json({ error: "Falta qué avisar." });

  const [gente, delRol, propios] = await Promise.all([
    json(await rest("usuarios?activo=eq.true&select=id,nombre,email,rol,activo")),
    json(await rest("permisos_rol?permiso=eq.oficina.ver&select=rol,activo")),
    json(await rest("usuario_permisos?permiso=eq.oficina.ver&select=usuario_id,activo")),
  ]);
  const usuarioId = Number(cuenta.app_metadata?.usuario_id) || 0;
  const quien = gente.find(u => Number(u.id) === usuarioId);
  if (!entraAOficina({ usuario: quien, delRol, propios })) return res.status(403).json({ error: "Esto es de Oficina." });
  if (que === "comprobante") return res.status(200).json(await mandarElComprobante(id, quien));

  const [fila] = await json(await rest(que === "gasto"
    ? `oficina_gastos?id=eq.${id}&select=*`
    : `oficina_roles?id=eq.${id}&select=id,mes,estado,nota,pedido_por,pedido_nombre,aprobado_nombre`));
  const momento = momentoDe({ que, fila });
  if (!momento) return res.status(200).json({ ok: false, nada: true });

  const todas = que === "rol" ? await json(await rest(`oficina_rol_lineas?rol_id=eq.${id}&select=*`)) : [];
  const { lineas, pendientes } = lineasDelAviso(todas, momento);
  const entran = gente.filter(u => entraAOficina({ usuario: u, delRol, propios }));
  const para = {
    pedido: entran.filter(u => u.rol === "owner"),
    aprobado: entran.filter(u => u.rol !== "owner"),
    devuelto: entran.filter(u => Number(u.id) === Number(fila.pedido_por)),
  }[momento].filter(u => Number(u.id) !== usuarioId && esCorreo(u.email)).map(u => u.email.trim());
  if (!para.length) return res.status(200).json({ ok: false, sinDestino: true });

  const deDonde = momento === "aprobado" ? await nombrarElOrigen(que === "gasto" ? [fila.origen] : lineas.map(l => l.origen)) : "";
  const { asunto, html } = correoDeOficina({ que, momento, fila, lineas, deDonde, pendientes });
  const r = await enviarCorreo({ to: para, subject: asunto, html });
  return res.status(200).json({ ok: !!r?.ok, ...(r?.vistaPrevia ? { vistaPrevia: true } : {}), ...(r?.ok ? {} : { error: r?.error }) });
}
