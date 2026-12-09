// El envío formal, por correo, a quien lo recibe.
//
// Lo dispara quien registra el envío, tildando «Avisarle por correo». Lleva la
// lista de lo que se le mandó —código, título y revisión, tal como quedó en el
// envío— y, si el destinatario es un externo con enlace, su enlace para abrirlo.
//
// Sale solo al correo que quedó guardado en el envío. En una vista previa o
// sobre una base de pruebas no sale nada (_vistaPrevia.js).
//
// POST { envioId }

import { rest, configurado, usuarioDeToken } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const APP = process.env.APP_URL || "https://foreman-app-ebon.vercel.app";
const PROPOSITO = { informacion: "para información", revision: "para revisión", aprobacion: "para aprobación", construccion: "para construcción" };

/** El enlace vale si no se desactivó y no venció. */
export function enlaceQueSirve(acceso, hoy) {
  if (!acceso?.token || acceso.cortado_at) return "";
  if (acceso.vence_el && String(acceso.vence_el).slice(0, 10) < hoy) return "";
  return `${APP}/?docs=${acceso.token}`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  if (!(await usuarioDeToken(req))) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });
  const id = Number(req.body?.envioId);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Falta el envío." });

  const [envio] = await json(await rest(`documento_envios?id=eq.${id}&select=*`));
  if (!envio) return res.status(404).json({ error: "No se encontró el envío." });
  const para = String(envio.para_email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) return res.status(200).json({ ok: false, error: "El envío no tiene un correo válido." });

  const [items, leads, accesos] = await Promise.all([
    json(await rest(`documento_envio_items?envio_id=eq.${id}&select=codigo,titulo,revision&order=codigo`)),
    json(await rest(`leads?id=eq.${envio.lead_id}&select=nombre`)),
    envio.acceso_id ? json(await rest(`documento_accesos?id=eq.${envio.acceso_id}&select=token,vence_el,cortado_at`)) : [],
  ]);
  const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
  const enlace = enlaceQueSirve(accesos[0], hoy);
  const filas = items.map(i => `
    <tr>
      <td style="padding:6px 10px 6px 0;border-top:1px solid #F3F4F6;white-space:nowrap"><strong>${esc(i.codigo)}</strong></td>
      <td style="padding:6px 10px 6px 0;border-top:1px solid #F3F4F6">${esc(i.titulo)}</td>
      <td style="padding:6px 0;border-top:1px solid #F3F4F6;white-space:nowrap">Rev. <strong>${esc(i.revision)}</strong></td>
    </tr>`).join("");
  const proyecto = leads[0]?.nombre || "";
  const html = plantilla({
    titulo: `Envío ${envio.codigo}`,
    subtitulo: proyecto,
    cuerpo: `
      <p style="margin:0 0 12px">${esc(envio.para_nombre)}: ${envio.enviado_nombre ? `<strong>${esc(envio.enviado_nombre)}</strong> le envía` : "se le envían"} estos documentos de <strong>${esc(proyecto)}</strong>, ${PROPOSITO[envio.proposito] || ""}.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13.5px">${filas}</table>
      ${envio.nota ? `<div style="margin:12px 0 0;padding:10px 12px;background:#F9FAFB;border-radius:6px;white-space:pre-wrap">${esc(envio.nota)}</div>` : ""}
      ${enlace ? `<p style="margin:16px 0 0"><a href="${enlace}" style="background:#0F3D3E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;display:inline-block">Abrir los documentos</a></p>
        <p style="margin:10px 0 0;color:#6B7280;font-size:12.5px">El enlace es personal: no lo reenvíe.</p>` : ""}`,
    pie: "Correo automático de FOREMAN · HCA Studio.",
  });
  const r = await enviarCorreo({ to: [para], subject: `${proyecto} · Envío ${envio.codigo}`, html });
  if (r?.vistaPrevia) return res.status(200).json({ ok: true, motivo: "En pruebas no sale ningún correo." });
  return res.status(200).json({ ok: !r?.error, error: r?.error || null });
}
