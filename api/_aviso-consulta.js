// La consulta, por correo, a quien se le preguntó.
//
// Lo dispara quien pregunta, tildando «Avisarle por correo». Sale solo si la
// consulta es para alguien del EQUIPO: a un externo se le pregunta por donde
// siempre, y acá queda la constancia.
//
// Va al correo que esa persona tiene en su ficha del equipo; del cuerpo del
// pedido se toma solo el número de la consulta. Lo manda una sola vez, y solo
// quien la preguntó, mientras está abierta. Queda anotado en la historia.
//
// En una vista previa o sobre una base de pruebas no sale nada (_vistaPrevia.js).
//
// POST { consultaId }

import { rest, configurado, usuarioDeToken } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const APP = process.env.APP_URL || "https://foreman-app-ebon.vercel.app";
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** «17 de diciembre de 2026», de una fecha «AAAA-MM-DD». */
export function fechaLarga(fecha) {
  const [a, m, d] = String(fecha || "").slice(0, 10).split("-").map(Number);
  return a && m && d ? `${d} de ${MESES[m - 1]} de ${a}` : "";
}

/** Lo que dice el correo. Todo lo que escribió una persona va escapado. */
export function cuerpoDelAviso({ consulta, proyecto = "" }) {
  const c = consulta || {};
  const sobre = [
    c.documento_codigo && `<strong>${esc(c.documento_codigo)}</strong>${c.documento_titulo ? ` · ${esc(c.documento_titulo)}` : ""}${c.documento_revision ? ` · rev. ${esc(c.documento_revision)}` : ""}`,
    c.rubro_nombre && `Rubro ${esc([c.rubro_numero, c.rubro_nombre].filter(Boolean).join(" · "))}`,
    // Si salió de una observación de obra: sus fotos se ven desde la consulta.
    c.observacion_titulo && `la observación «${esc(c.observacion_titulo)}»`,
  ].filter(Boolean);
  return `
      <p style="margin:0 0 12px">${esc(c.responsable_nombre || "")}: ${c.creado_nombre ? `<strong>${esc(c.creado_nombre)}</strong> te hizo` : "te hicieron"} una consulta${proyecto ? ` de <strong>${esc(proyecto)}</strong>` : ""}.</p>
      <p style="margin:0 0 6px;font-size:15px"><strong>${esc(c.asunto || "")}</strong></p>
      <div style="margin:0 0 12px;padding:10px 12px;background:#F9FAFB;border-radius:6px;white-space:pre-wrap">${esc(c.pregunta || "")}</div>
      ${sobre.length ? `<p style="margin:0 0 6px;color:#6B7280;font-size:13px">Sobre: ${sobre.join(" · ")}</p>` : ""}
      <p style="margin:0 0 14px">La respuesta se necesita para el <strong>${esc(fechaLarga(c.fecha_limite))}</strong>.</p>
      <p style="margin:0"><a href="${APP}" style="background:#0F3D3E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;display:inline-block">Abrir FOREMAN</a></p>
      <p style="margin:10px 0 0;color:#6B7280;font-size:12.5px">Está en «Observaciones», con el número ${esc(c.codigo || "")}: en la pestaña «Consultas» ${proyecto ? `de ${esc(proyecto)}` : "de su proyecto"} o, si ese proyecto no te aparece en la lista, en «Consultas de todos los proyectos». Se responde ahí.</p>`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  const cuenta = await usuarioDeToken(req);
  if (!cuenta) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });
  const id = Number(req.body?.consultaId);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Falta la consulta." });

  const [consulta] = await json(await rest(`consultas?id=eq.${id}&select=*`));
  if (!consulta) return res.status(404).json({ error: "No se encontró la consulta." });
  // Avisa quien la preguntó, una sola vez, y mientras espera respuesta.
  const yo = cuenta.app_metadata?.usuario_id;
  if (yo == null || String(yo) !== String(consulta.creado_por)) return res.status(403).json({ error: "El aviso lo manda quien hizo la consulta." });
  if (consulta.estado !== "abierta") return res.status(200).json({ ok: false, error: "La consulta ya no espera respuesta." });
  if (!consulta.responsable_id) return res.status(200).json({ ok: false, error: "El aviso por correo es para alguien del equipo." });
  const yaAvisada = await json(await rest(`consulta_movimientos?consulta_id=eq.${id}&que=eq.aviso&select=id&limit=1`));
  if (yaAvisada.length) return res.status(200).json({ ok: false, error: "Ya se le avisó por correo." });

  const [[persona], leads] = await Promise.all([
    json(await rest(`usuarios?id=eq.${consulta.responsable_id}&select=nombre,email,activo`)),
    json(await rest(`leads?id=eq.${consulta.lead_id}&select=nombre`)),
  ]);
  const para = String(persona?.email || "").trim().toLowerCase();
  if (!persona || persona.activo === false || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) return res.status(200).json({ ok: false, error: "Esa persona no tiene un correo válido en su ficha." });

  const proyecto = leads[0]?.nombre || "";
  const html = plantilla({ titulo: `Consulta ${consulta.codigo}`, subtitulo: proyecto, cuerpo: cuerpoDelAviso({ consulta, proyecto }) });
  const r = await enviarCorreo({ to: [para], subject: `${proyecto ? `${proyecto} · ` : ""}Consulta ${consulta.codigo}: ${String(consulta.asunto || "").slice(0, 80)}`, html });
  if (r?.vistaPrevia) return res.status(200).json({ ok: true, motivo: "En pruebas no sale ningún correo." });
  if (r?.error) return res.status(200).json({ ok: false, error: r.error });
  // Queda en la historia de la consulta que se le avisó.
  await rest("consulta_movimientos", { method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ consulta_id: id, que: "aviso", a: consulta.responsable_nombre, autor_id: consulta.creado_por, autor_nombre: consulta.creado_nombre }) });
  return res.status(200).json({ ok: true });
}
