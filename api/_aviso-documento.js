// Los documentos que se acaban de subir, al equipo del proyecto.
//
// Si alguien sube la revisión C de un plano y nadie se entera, la obra sigue
// con la B. Este correo lo dice: qué documentos, qué revisión y qué cambió.
//
// UNO POR TANDA, con todo adentro: quien sube cuarenta planos juntos manda un
// correo, no cuarenta.
//
// A QUIÉN: a quienes entran a ese proyecto (quien lo creó y a quienes se les
// dio acceso) y además tienen prendido Documentos. A quien no lo ve no se le
// escribe: recibiría el aviso de algo que no puede abrir. Y no a quien lo subió.
//
// POST { leadId, subidos: [{ codigo, titulo, revision, nota, nueva }] }

import { rest, configurado, usuarioDeToken } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const TOPE = 60;

/**
 * Quiénes se enteran. Sin red: para poder probarlo.
 *
 * @param permisosRol      filas de permisos_rol con permiso = cde.ver
 * @param permisosUsuario  filas de usuario_permisos con permiso = cde.ver
 * @returns los usuarios, sin repetir correos
 */
export function quienesSeEnteran({ lead, accesos = [], usuarios = [], permisosRol = [], permisosUsuario = [], autorId = null }) {
  const entran = new Set([lead?.created_by, lead?.responsable_id, ...accesos.map(a => a.usuario_id)].filter(Boolean));
  const delRol = Object.fromEntries(permisosRol.map(p => [p.rol, !!p.activo]));
  const propio = Object.fromEntries(permisosUsuario.map(p => [p.usuario_id, !!p.activo]));
  // El permiso de la persona manda sobre el de su rol; el Director ve siempre.
  const loVe = u => u.rol === "owner" || (u.id in propio ? propio[u.id] : !!delRol[u.rol]);
  const vistos = new Set();
  return usuarios.filter(u => {
    const correo = String(u.email || "").trim().toLowerCase();
    if (!correo || u.activo === false || u.id === autorId || vistos.has(correo)) return false;
    // El Director se entera de todos los proyectos; los demás, de los suyos.
    if (!(u.rol === "owner" || entran.has(u.id)) || !loVe(u)) return false;
    vistos.add(correo);
    return true;
  });
}

/**
 * A cada quien, solo lo que su cargo ve (migración 502): un documento
 * restringido no se le nombra a quien no puede abrirlo. Los que ven lo mismo
 * comparten correo.
 *
 * @param cargosDe  { [codigo]: ["gerente", …] } — vacío o sin anotar: todo el equipo
 * @returns [{ para: [usuarios], subidos: [...] }]
 */
export function repartirAviso(subidos = [], cargosDe = {}, usuarios = []) {
  const ve = (u, s) => { const c = cargosDe[s.codigo] || []; return !c.length || u.rol === "owner" || c.includes(u.rol); };
  const grupos = new Map();
  usuarios.forEach(u => {
    const suyos = subidos.filter(s => ve(u, s));
    if (!suyos.length) return;
    const clave = suyos.map(s => s.codigo).join("|");
    if (!grupos.has(clave)) grupos.set(clave, { para: [], subidos: suyos });
    grupos.get(clave).para.push(u);
  });
  return [...grupos.values()];
}

/** «3 documentos nuevos y 2 revisiones nuevas», para el asunto. */
export function resumenDeLoSubido(subidos = []) {
  const revisiones = subidos.filter(s => s.nueva).length;
  const nuevos = subidos.length - revisiones;
  if (subidos.length === 1) {
    const s = subidos[0];
    return s.nueva ? `${s.codigo} tiene una revisión nueva: la ${s.revision}` : `Documento nuevo: ${s.codigo}`;
  }
  return [
    nuevos ? `${nuevos} ${nuevos === 1 ? "documento nuevo" : "documentos nuevos"}` : "",
    revisiones ? `${revisiones} ${revisiones === 1 ? "revisión nueva" : "revisiones nuevas"}` : "",
  ].filter(Boolean).join(" y ");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  const cuenta = await usuarioDeToken(req);
  if (!cuenta) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });

  const leadId = Number(req.body?.leadId);
  const subidos = (Array.isArray(req.body?.subidos) ? req.body.subidos : []).slice(0, TOPE)
    .map(s => ({ codigo: String(s?.codigo || "").slice(0, 60), titulo: String(s?.titulo || "").slice(0, 200), revision: String(s?.revision || "").slice(0, 10),
      nota: String(s?.nota || "").slice(0, 500), nueva: !!s?.nueva }))
    .filter(s => s.codigo);
  if (!Number.isInteger(leadId) || leadId <= 0 || !subidos.length) return res.status(400).json({ error: "Falta el proyecto o lo que se subió." });

  const [leads, accesos, usuarios, permisosRol, permisosUsuario, documentos] = await Promise.all([
    json(await rest(`leads?id=eq.${leadId}&select=id,nombre,created_by,responsable_id`)),
    json(await rest(`lead_accesos?lead_id=eq.${leadId}&select=usuario_id`)),
    json(await rest("usuarios?select=id,nombre,email,rol,activo,auth_user_id")),
    json(await rest("permisos_rol?permiso=eq.cde.ver&select=rol,activo")),
    json(await rest("usuario_permisos?permiso=eq.cde.ver&select=usuario_id,activo")),
    json(await rest(`documentos?lead_id=eq.${leadId}&select=codigo,cargos`)),
  ]);
  const lead = leads[0];
  if (!lead) return res.status(404).json({ error: "No se encontró el proyecto." });
  const autor = usuarios.find(u => u.auth_user_id === cuenta.id) || null;
  const para = quienesSeEnteran({ lead, accesos, usuarios, permisosRol, permisosUsuario, autorId: autor?.id ?? null });
  if (!para.length) return res.status(200).json({ ok: true, mandados: 0, motivo: "Nadie más del proyecto tiene prendido Documentos." });

  const cargosDe = Object.fromEntries(documentos.map(d => [d.codigo, d.cargos || []]));
  const tabla = lista => lista.map(s => `
    <tr>
      <td style="padding:7px 10px 7px 0;border-top:1px solid #F3F4F6;vertical-align:top;white-space:nowrap"><strong>${esc(s.codigo)}</strong></td>
      <td style="padding:7px 10px 7px 0;border-top:1px solid #F3F4F6;vertical-align:top">${esc(s.titulo)}${s.nota ? `<div style="color:#6B7280;font-size:12.5px">${esc(s.nota)}</div>` : ""}</td>
      <td style="padding:7px 0;border-top:1px solid #F3F4F6;vertical-align:top;white-space:nowrap">Rev. <strong>${esc(s.revision)}</strong>${s.nueva ? "" : " · nuevo"}</td>
    </tr>`).join("");

  let mandados = 0, r = null;
  for (const grupo of repartirAviso(subidos, cargosDe, para)) {
    const html = plantilla({
      titulo: "Documentos",
      subtitulo: lead.nombre,
      cuerpo: `
        <p style="margin:0 0 12px">${autor?.nombre ? `<strong>${esc(autor.nombre)}</strong> subió` : "Se subió"} a <strong>${esc(lead.nombre)}</strong>:</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13.5px">${tabla(grupo.subidos)}</table>
        <p style="margin:14px 0 0;color:#6B7280;font-size:12.5px">
          Desde ahora, la revisión vigente de cada uno es la que dice acá. Están en FOREMAN, en Documentos.
        </p>`,
      pie: "Correo automático de FOREMAN · HCA Studio.",
    });
    r = await enviarCorreo({ to: grupo.para.map(u => String(u.email).trim().toLowerCase()), subject: `${lead.nombre} · ${resumenDeLoSubido(grupo.subidos)}`, html });
    if (!r?.error) mandados += grupo.para.length;
  }
  // En una vista previa o sobre la base de pruebas no sale nada (_vistaPrevia.js): no es un error.
  return res.status(200).json({ ok: !r?.error || !!r?.vistaPrevia, mandados, error: r?.vistaPrevia ? null : r?.error || null });
}
