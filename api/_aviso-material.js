// El material presentado, por correo, a quien lo revisa.
//
// Lo dispara quien lo presenta, tildando «Avisarle por correo». Sale solo si
// quien lo revisa es del EQUIPO: a un Externo se le presenta por donde
// siempre, y acá queda la constancia.
//
// Va al correo que esa persona tiene en su ficha del equipo; del cuerpo del
// pedido se toma solo el número del material. Lo manda quien lo presentó, una
// sola vez por presentación, y mientras está en revisión. Queda anotado en la
// historia.
//
// En una vista previa o sobre una base de pruebas no sale nada (_vistaPrevia.js).
//
// POST { materialId }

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
export function cuerpoDelAviso({ material, presentacion = null, rubros = [], archivos = 0, proyecto = "" }) {
  const m = material || {}, p = presentacion || {};
  const datos = [
    p.marca && `Marca: <strong>${esc(p.marca)}</strong>`,
    p.modelo && `Modelo: <strong>${esc(p.modelo)}</strong>`,
    p.proveedor_nombre && `Proveedor: ${esc(p.proveedor_nombre)}`,
  ].filter(Boolean);
  const deQue = (rubros || []).map(r => esc([r.rubro_numero, r.rubro_nombre].filter(Boolean).join(" · "))).filter(Boolean);
  const cuantos = Number(archivos) || 0;
  return `
      <p style="margin:0 0 12px">${esc(m.revisor_nombre || "")}: ${m.presento_nombre ? `<strong>${esc(m.presento_nombre)}</strong> te presentó` : "te presentaron"} un material${proyecto ? ` de <strong>${esc(proyecto)}</strong>` : ""} para que lo revises.</p>
      <p style="margin:0 0 6px;font-size:15px"><strong>${esc(m.nombre || "")}</strong>${Number(p.numero) > 1 ? ` <span style="color:#6B7280;font-size:13px">· ${Number(p.numero)}ª presentación</span>` : ""}</p>
      ${datos.length ? `<p style="margin:0 0 6px">${datos.join(" · ")}</p>` : ""}
      ${deQue.length ? `<p style="margin:0 0 6px;color:#6B7280;font-size:13px">${deQue.length === 1 ? "Rubro" : "Rubros"}: ${deQue.join("; ")}</p>` : ""}
      ${p.muestra ? `<p style="margin:0 0 6px">Hay una muestra física${p.muestra_donde ? `: ${esc(p.muestra_donde)}` : ""}.</p>` : ""}
      ${p.nota ? `<div style="margin:0 0 12px;padding:10px 12px;background:#F9FAFB;border-radius:6px;white-space:pre-wrap">${esc(p.nota)}</div>` : ""}
      ${cuantos ? `<p style="margin:0 0 6px;color:#6B7280;font-size:13px">${cuantos === 1 ? "Tiene 1 archivo" : `Tiene ${cuantos} archivos`}: se ven en FOREMAN.</p>` : ""}
      <p style="margin:0 0 14px">La respuesta se necesita para el <strong>${esc(fechaLarga(m.fecha_limite))}</strong>.</p>
      <p style="margin:0"><a href="${APP}" style="background:#0F3D3E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;display:inline-block">Abrir FOREMAN</a></p>
      <p style="margin:10px 0 0;color:#6B7280;font-size:12.5px">Está en «Materiales», con el número ${esc(m.codigo || "")}: aparece arriba, entre los que te esperan. Se responde ahí: aprobado, aprobado con observaciones, reenviar o rechazado.</p>`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  const cuenta = await usuarioDeToken(req);
  if (!cuenta) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });
  const id = Number(req.body?.materialId);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Falta el material." });

  const [material] = await json(await rest(`materiales?id=eq.${id}&select=*`));
  if (!material) return res.status(404).json({ error: "No se encontró el material." });
  // Avisa quien lo presentó, una sola vez por presentación, y mientras espera la revisión.
  const yo = cuenta.app_metadata?.usuario_id;
  if (yo == null || String(yo) !== String(material.presento_id)) return res.status(403).json({ error: "El aviso lo manda quien presentó el material." });
  if (material.estado !== "en_revision") return res.status(200).json({ ok: false, error: "El material ya no espera la revisión." });
  if (!material.revisor_id) return res.status(200).json({ ok: false, error: "El aviso por correo es para alguien del equipo." });
  const numero = Number(material.presentacion_numero) || 1;
  const yaAvisado = await json(await rest(`material_movimientos?material_id=eq.${id}&que=eq.aviso&de=eq.${numero}&select=id&limit=1`));
  if (yaAvisado.length) return res.status(200).json({ ok: false, error: "Ya se le avisó por correo." });

  const [[persona], leads, [presentacion], rubros, archivos] = await Promise.all([
    json(await rest(`usuarios?id=eq.${material.revisor_id}&select=nombre,email,activo`)),
    json(await rest(`leads?id=eq.${material.lead_id}&select=nombre`)),
    json(await rest(`material_presentaciones?id=eq.${material.presentacion_id}&select=numero,marca,modelo,proveedor_nombre,muestra,muestra_donde,nota`)),
    json(await rest(`material_rubros?material_id=eq.${id}&select=rubro_numero,rubro_nombre&order=id`)),
    json(await rest(`material_archivos?presentacion_id=eq.${material.presentacion_id}&de_la_respuesta=is.false&select=id`)),
  ]);
  const para = String(persona?.email || "").trim().toLowerCase();
  if (!persona || persona.activo === false || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) return res.status(200).json({ ok: false, error: "Esa persona no tiene un correo válido en su ficha." });

  const proyecto = leads[0]?.nombre || "";
  const html = plantilla({ titulo: `Material ${material.codigo}`, subtitulo: proyecto, cuerpo: cuerpoDelAviso({ material, presentacion, rubros, archivos: archivos.length, proyecto }) });
  const r = await enviarCorreo({ to: [para], subject: `${proyecto ? `${proyecto} · ` : ""}Material para revisar ${material.codigo}: ${String(material.nombre || "").slice(0, 80)}`, html });
  if (r?.vistaPrevia) return res.status(200).json({ ok: true, motivo: "En pruebas no sale ningún correo." });
  if (r?.error) return res.status(200).json({ ok: false, error: r.error });
  // Queda en la historia del material que se le avisó, y por cuál presentación.
  await rest("material_movimientos", { method: "POST", headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ material_id: id, que: "aviso", de: String(numero), a: material.revisor_nombre, autor_id: material.presento_id, autor_nombre: material.presento_nombre }) });
  return res.status(200).json({ ok: true });
}
