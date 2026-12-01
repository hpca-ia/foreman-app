// El enlace de alguien de afuera: un consultor, un contratista.
// Entra por api/documentos.js?hace=externo.
//
// Hernán, 1/12/2026: «externos solo por enlace con caducidad»; «los externos
// solo ven archivos elegidos»; «Ing. Pérez puede verlo, comentarlos»; «deben
// poder ver comentarios de planos».
//
// EL EXTERNO NO TIENE CUENTA. Lo único que trae es la llave de su enlace, y
// con eso el servidor decide en cada pedido qué le entrega: los documentos que
// se le eligieron, en su revisión vigente y solo si ya está compartida o
// aprobada; y los comentarios de esos documentos que no son «solo para el
// equipo». Nada más de FOREMAN sale por acá.
//
// POST { llave, que: "ver" }
// POST { llave, que: "archivo", documentoId, cual: "original" | "pdf", bajar }
// POST { llave, que: "comentar", documentoId, texto }

import { rest, deposito, configurado, SUPABASE_URL } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const DEPOSITO = "task-files";
// Los estados en que una revisión ya salió de la oficina.
const SE_COMPARTE = ["compartido", "aprobado"];
const COMENTARIOS_POR_HORA = 30;
const LARGO = 4000;

/** La fecha de hoy en Ecuador, «2026-12-01»: el enlace vence con el día de acá. */
export const hoyEnEcuador = (ahora = new Date()) => new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

/** Por qué un enlace no sirve, o "" si sirve. Vale todo el día en que vence. */
export function porQueNoSirve(acceso, hoy = hoyEnEcuador()) {
  if (!acceso) return "Este enlace no existe. Pedile uno nuevo a quien te lo mandó.";
  if (acceso.cortado_at) return "Este enlace ya no está activo. Pedile uno nuevo a quien te lo mandó.";
  if (acceso.vence_el && String(acceso.vence_el).slice(0, 10) < hoy) return "Este enlace venció. Pedile uno nuevo a quien te lo mandó.";
  return "";
}

/** La llave tiene forma de llave: letras y números, larga. Lo demás ni se busca. */
export const esLlave = t => typeof t === "string" && /^[a-f0-9]{40,80}$/.test(t);

/** La revisión que se le muestra: la vigente, y solo si ya salió de la oficina. */
export function revisionQueSale(documento, revisiones = []) {
  const suyas = revisiones.filter(r => r.documento_id === documento.id);
  const vigente = suyas.find(r => r.id === documento.revision_vigente_id) || suyas.find(r => !r.reemplazada_at) || null;
  return vigente && SE_COMPARTE.includes(vigente.estado) ? vigente : null;
}

/**
 * Lo que ve el externo, armado. Sin red: para poder probarlo.
 * Ni rutas de archivo, ni huellas, ni quién subió qué, ni comentarios internos.
 */
export function loQueVe({ acceso, proyecto, documentos = [], revisiones = [], archivos = [], disciplinas = [], comentarios = [], miniaturas = {} }) {
  const archivo = id => archivos.find(a => a.id === id) || null;
  return {
    quien: { nombre: acceso.nombre, empresa: acceso.empresa || "", vence_el: acceso.vence_el || null, puede_subir: !!acceso.puede_subir },
    proyecto: proyecto?.nombre || "",
    documentos: documentos.map(d => {
      const r = revisionQueSale(d, revisiones);
      const original = r ? archivo(r.archivo_id) : null;
      const disciplina = disciplinas.find(x => x.id === d.disciplina_id);
      return {
        id: d.id, codigo: d.codigo, titulo: d.titulo, disciplina: disciplina ? `${disciplina.codigo} · ${disciplina.nombre}` : "",
        revision: r ? {
          revision: r.revision, emision: r.emision, estado: r.estado, fecha: r.created_at, nota: r.nota || "",
          archivo: original ? { nombre: original.nombre, tamano: original.tamano, tipo: original.tipo } : null,
          tienePdf: !!r.vista_archivo_id,
          miniatura: miniaturas[r.id] || null,
        } : null,
        comentarios: comentarios.filter(c => c.documento_id === d.id && !c.interno)
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
          .map(c => ({ id: c.id, texto: c.texto, autor: c.autor_nombre || (c.acceso_id ? "Externo" : "Equipo"), deAfuera: !!c.acceso_id, mio: c.acceso_id === acceso.id, revision: c.revision || "", fecha: c.created_at })),
      };
    }).sort((a, b) => a.codigo.localeCompare(b.codigo)),
  };
}

/** Enlaces temporales a archivos del depósito: { [ruta]: enlace }. */
async function firmar(rutas, segundos) {
  const limpias = [...new Set(rutas.filter(Boolean))];
  if (!limpias.length) return {};
  const r = await deposito(`object/sign/${DEPOSITO}`, { method: "POST", body: JSON.stringify({ expiresIn: segundos, paths: limpias }) });
  const data = r.ok ? await r.json().catch(() => []) : [];
  return Object.fromEntries((Array.isArray(data) ? data : []).filter(x => x?.signedURL).map(x => [x.path, `${SUPABASE_URL}/storage/v1${x.signedURL}`]));
}

const enLista = ids => `in.(${ids.join(",")})`;

/** Todo lo de un acceso: sus documentos elegidos y lo que cuelga de ellos. */
async function cargar(acceso) {
  const items = await json(await rest(`documento_acceso_items?acceso_id=eq.${acceso.id}&select=documento_id`));
  const ids = items.map(i => i.documento_id);
  const [proyectos, documentos] = await Promise.all([
    json(await rest(`leads?id=eq.${acceso.lead_id}&select=id,nombre`)),
    ids.length ? json(await rest(`documentos?id=${enLista(ids)}&lead_id=eq.${acceso.lead_id}&select=id,codigo,titulo,disciplina_id,revision_vigente_id`)) : [],
  ]);
  const docIds = documentos.map(d => d.id);
  const [revisiones, comentarios, disciplinas] = await Promise.all([
    docIds.length ? json(await rest(`documento_revisiones?documento_id=${enLista(docIds)}&select=id,documento_id,revision,emision,estado,archivo_id,vista_archivo_id,vista_previa,nota,reemplazada_at,created_at`)) : [],
    docIds.length ? json(await rest(`documento_comentarios?documento_id=${enLista(docIds)}&interno=eq.false&select=id,documento_id,revision,texto,autor_nombre,acceso_id,interno,created_at`)) : [],
    json(await rest("documento_disciplinas?select=id,codigo,nombre")),
  ]);
  return { proyecto: proyectos[0] || null, documentos, revisiones, comentarios, disciplinas };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(503).json({ error: "FOREMAN no está disponible en este momento." });

  const { llave, que } = req.body || {};
  if (!esLlave(llave)) return res.status(404).json({ error: porQueNoSirve(null) });
  const acceso = (await json(await rest(`documento_accesos?token=eq.${llave}&select=id,lead_id,nombre,empresa,email,vence_el,cortado_at,puede_subir,creado_por`)))[0] || null;
  const motivo = porQueNoSirve(acceso);
  if (motivo) return res.status(acceso ? 410 : 404).json({ error: motivo });

  const todo = await cargar(acceso);
  const anotar = fila => rest("documento_aperturas", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ acceso_id: acceso.id, ...fila }) });

  if (que === "ver") {
    const salen = todo.documentos.map(d => revisionQueSale(d, todo.revisiones)).filter(Boolean);
    const archivoIds = salen.map(r => r.archivo_id).filter(Boolean);
    const [archivos, firmadas] = await Promise.all([
      archivoIds.length ? json(await rest(`proyecto_archivos?id=${enLista(archivoIds)}&select=id,nombre,tamano,tipo`)) : [],
      firmar(salen.map(r => r.vista_previa), 4 * 3600),
    ]);
    const miniaturas = Object.fromEntries(salen.filter(r => firmadas[r.vista_previa]).map(r => [r.id, firmadas[r.vista_previa]]));
    await Promise.all([
      anotar({ que: "abrio" }),
      rest(`documento_accesos?id=eq.${acceso.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ultima_apertura_at: new Date().toISOString() }) }),
    ]);
    return res.status(200).json(loQueVe({ acceso, ...todo, archivos, miniaturas }));
  }

  // De acá en más todo es sobre UN documento, y tiene que ser de los suyos.
  const documento = todo.documentos.find(d => d.id === Number(req.body?.documentoId));
  if (!documento) return res.status(404).json({ error: "Ese documento no está entre los que te compartieron." });
  const revision = revisionQueSale(documento, todo.revisiones);

  if (que === "archivo") {
    if (!revision) return res.status(404).json({ error: "Ese documento todavía no tiene una revisión compartida." });
    const id = req.body?.cual === "pdf" && revision.vista_archivo_id ? revision.vista_archivo_id : revision.archivo_id;
    const archivo = (await json(await rest(`proyecto_archivos?id=eq.${id}&select=storage_path,nombre`)))[0];
    // Se pidió uno solo: se toma el que vuelva, sin depender de cómo el depósito escribe la ruta al contestar.
    const firmado = archivo ? Object.values(await firmar([archivo.storage_path], 300))[0] || null : null;
    if (!firmado) return res.status(404).json({ error: "No se encontró el archivo. Avisale a quien te mandó el enlace." });
    const nombre = `${documento.codigo} rev ${revision.revision} - ${archivo.nombre}`;
    if (req.body?.bajar) await anotar({ que: "descargo", documento_id: documento.id, revision: revision.revision });
    return res.status(200).json({ url: req.body?.bajar ? `${firmado}&download=${encodeURIComponent(nombre)}` : firmado, nombre });
  }

  if (que === "comentar") {
    const texto = String(req.body?.texto || "").trim().slice(0, LARGO);
    if (!texto) return res.status(400).json({ error: "El comentario está vacío." });
    const desde = new Date(Date.now() - 3600 * 1000).toISOString();
    const recientes = await json(await rest(`documento_comentarios?acceso_id=eq.${acceso.id}&created_at=gte.${desde}&select=id`));
    if (recientes.length >= COMENTARIOS_POR_HORA) return res.status(429).json({ error: "Son muchos comentarios en poco tiempo. Probá en un rato." });
    const autor = [acceso.nombre, acceso.empresa].filter(Boolean).join(" · ");
    const r = await rest("documento_comentarios", { method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ documento_id: documento.id, revision: revision?.revision || null, texto, acceso_id: acceso.id, autor_nombre: autor }) });
    if (!r.ok) return res.status(502).json({ error: "No se pudo guardar el comentario. Probá de nuevo." });
    // Se le avisa a quien armó el enlace: si no, el comentario espera a que alguien abra el documento.
    if (acceso.creado_por) {
      const [quien] = await json(await rest(`usuarios?id=eq.${acceso.creado_por}&select=email,activo`));
      if (quien?.email && quien.activo !== false) {
        await enviarCorreo({
          to: [String(quien.email).trim().toLowerCase()],
          subject: `${todo.proyecto?.nombre || "Documentos"} · ${acceso.nombre} comentó ${documento.codigo}`,
          html: plantilla({ titulo: "Documentos", subtitulo: todo.proyecto?.nombre,
            cuerpo: `<p style="margin:0 0 10px"><strong>${esc(autor)}</strong> comentó <strong>${esc(documento.codigo)}</strong> · ${esc(documento.titulo)}${revision ? ` (rev. ${esc(revision.revision)})` : ""}:</p>
              <div style="margin:0 0 12px;padding:10px 12px;background:#F9FAFB;border-radius:6px;white-space:pre-wrap">${esc(texto)}</div>
              <p style="margin:0;color:#6B7280;font-size:12.5px">Se contesta desde FOREMAN, en Documentos, abriendo el documento.</p>`,
            pie: "Correo automático de FOREMAN · HCA Studio." }),
        }).catch(() => {});
      }
    }
    const [nuevo] = await r.json().catch(() => [{}]);
    return res.status(200).json({ ok: true, comentario: { id: nuevo?.id, texto, autor, deAfuera: true, mio: true, revision: revision?.revision || "", fecha: nuevo?.created_at || new Date().toISOString() } });
  }

  return res.status(400).json({ error: "No sé hacer eso." });
}
