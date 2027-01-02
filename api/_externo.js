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
// POST { llave, que: "subir-permiso", nombre, tamano }          → { ruta, token }
// POST { llave, que: "subir-listo", ruta, documentoId?, titulo?, nota, nombre, tamano }
//
// SUBIR (migración 504). El archivo no pasa por acá —Vercel no deja recibir más
// de 4,5 MB—: el servidor le da al externo un permiso de un solo uso para una
// ruta que eligió el servidor, el navegador sube directo al depósito, y después
// avisa que terminó. Recién ahí queda anotado en Recibidos, donde espera a que
// alguien del equipo lo acepte.
//
// LA LISTA DE ENTREGA, O PUNCH LIST (16/12/2026). Por este mismo enlace el
// externo ve las listas de entrega donde tiene puntos a cargo, sube la foto de
// cómo quedó y los marca resueltos. Eso está en _entregaDelExterno.js: acá solo
// se comprueba la llave y se le pasa el pedido.
//
// LIQUIDACIONES (26 y 29/12/2026). Por este mismo enlace ve el contrato que le
// mostraron y sus planillas (_liquidacionDelExterno.js) y, si se le dejó, las
// llena (_llenarLaPlanilla.js). Acá también: se comprueba la llave y se pasa.
//
// UN ENLACE SOLO DE LIQUIDACIONES (31/12/2026, migración 531). Hernán: «hay
// porveedores que oslo deberina poder ingresar a liquidaciones y no al resto del
// cde […] El ingreso a liquidaciones deberia ser unico». Ese enlace abre su
// página, las planillas del contrato que se le mostró y, si se le dejó,
// llenarlas. Nada del CDE: ni documentos, ni subir, ni comentar, ni el punch
// list aunque un punto lo nombre. Lo decide el servidor, acá, en cada pedido.

import { rest, deposito, configurado, SUPABASE_URL } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";
import entregaDelExterno, { ES_DE_LA_ENTREGA, entregasDelExterno } from "./_entregaDelExterno.js";
import liquidacionDelExterno, { ES_DE_LA_LIQUIDACION, liquidacionesDelExterno } from "./_liquidacionDelExterno.js";
import llenarLaPlanilla, { ES_DE_LLENAR } from "./_llenarLaPlanilla.js";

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

const DEL_ACCESO = "id,lead_id,nombre,empresa,email,vence_el,cortado_at,puede_subir,ve_todo,disciplinas,creado_por";

/**
 * El enlace de esa llave. Con la migración 531 dice además si es SOLO de Liquidaciones.
 * En una base sin la 531 esa columna no existe (la base contesta 42703): se lee como antes, y ningún enlace es «solo».
 * Si la base falla por cualquier otra cosa no se vuelve a probar sin la columna: un enlace solo de Liquidaciones
 * no se lee nunca como si fuera del CDE.
 */
export async function elAcceso(llave, leer = rest) {
  const con = await leer(`documento_accesos?token=eq.${llave}&select=${DEL_ACCESO},solo_liquidaciones`);
  if (con.ok) return (await json(con))[0] || null;
  const porQue = await con.json().catch(() => null);
  if (porQue?.code !== "42703") return null;
  return (await json(await leer(`documento_accesos?token=eq.${llave}&select=${DEL_ACCESO}`)))[0] || null;
}

export const SOLO_PLANILLAS = "Este enlace es solo para las planillas de liquidación.";

/** Lo que abre un enlace SOLO de Liquidaciones: su página, las planillas del contrato que le mostraron y, si se le dejó, llenarlas. */
export const loAbreElDeLiquidaciones = que => que === "ver" || ES_DE_LA_LIQUIDACION(que) || ES_DE_LLENAR(que);

/** La página de un enlace SOLO de Liquidaciones: sus planillas y nada del CDE. Sin red: para poder probarlo. */
export function loQueVeElDeLiquidaciones({ acceso, proyecto = null, liquidaciones = [] }) {
  return {
    solo_liquidaciones: true,
    quien: { nombre: acceso.nombre, empresa: acceso.empresa || "", vence_el: acceso.vence_el || null, puede_subir: false },
    proyecto: proyecto?.nombre || "",
    documentos: [], subidos: [], entregas: [],
    liquidaciones: Array.isArray(liquidaciones) ? liquidaciones : [],
  };
}

/**
 * La revisión que se le muestra: la última que salió de la oficina (compartida
 * o aprobada). Si después se subió otra que todavía está «En curso», el
 * externo sigue viendo la última compartida: lo que está en preparación no sale.
 */
export function revisionQueSale(documento, revisiones = []) {
  return revisiones.filter(r => r.documento_id === documento.id && !r.anulada_at && SE_COMPARTE.includes(r.estado))
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || (b.id || 0) - (a.id || 0))[0] || null;
}

/** ¿Hay una revisión más nueva que la que ve, todavía sin compartir? */
export function hayOtraEnPreparacion(documento, revisiones = [], laQueSale = null) {
  const vigente = revisiones.find(r => r.documento_id === documento.id && r.id === documento.revision_vigente_id) || revisiones.find(r => r.documento_id === documento.id && !r.reemplazada_at);
  return !!vigente && !!laQueSale && vigente.id !== laQueSale.id && vigente.estado === "en_curso";
}

/**
 * Lo que ve el externo, armado. Sin red: para poder probarlo.
 * Ni rutas de archivo, ni huellas, ni quién subió qué, ni comentarios internos.
 */
export function loQueVe({ acceso, proyecto, documentos = [], revisiones = [], archivos = [], disciplinas = [], comentarios = [], miniaturas = {}, recibidos = [], topeMb = TOPE_DE_FABRICA_MB }) {
  const archivo = id => archivos.find(a => a.id === id) || null;
  return {
    topeMb,
    // Lo que subió y en qué quedó: esperando, aceptado o devuelto con su motivo.
    subidos: recibidos.map(r => ({
      id: r.id, documentoId: r.documento_id, de: documentos.find(d => d.id === r.documento_id)?.codigo || r.titulo || "Documento nuevo",
      nombre: r.nombre, tamano: r.tamano, nota: r.nota || "", estado: r.estado, motivo: r.motivo || "", fecha: r.created_at,
    })),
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
          otraEnPreparacion: hayOtraEnPreparacion(d, revisiones, r),
        } : null,
        comentarios: comentarios.filter(c => c.documento_id === d.id && !c.interno)
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
          .map(c => ({ id: c.id, texto: c.texto, autor: c.autor_nombre || (c.acceso_id ? "Externo" : "Equipo"), deAfuera: !!c.acceso_id || !c.autor_id, mio: c.acceso_id === acceso.id, revision: c.revision || "", fecha: c.created_at })),
      };
    }).sort((a, b) => a.codigo.localeCompare(b.codigo)),
  };
}

const MB = 1024 * 1024;
const TOPE_DE_FABRICA_MB = 50;
// Cuánto puede tener esperando un mismo enlace: para que no llene el depósito.
const RECIBIDOS_EN_ESPERA = 40;

/** ¿Con este archivo se pasa del cupo? Lo que ya está lleno no recibe nada más. */
export function estaLleno(filas, cupo, tamano = 0) {
  const usado = (Array.isArray(filas) ? filas : []).reduce((s, f) => s + (Number(f?.bytes) || 0), 0);
  return Number(cupo) > 0 && usado + (Number(tamano) || 0) > Number(cupo);
}

/** Dónde sube un externo: una carpeta propia de su enlace. La ruta la arma el servidor. */
export function rutaDeRecibido(leadId, accesoId, nombre, ahora = Date.now()) {
  // Dos puntos seguidos («Plano rev..pdf») no pasan después la comprobación de la ruta: se deja uno.
  const limpio = String(nombre || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]/g, "_").replace(/\.{2,}/g, ".").replace(/^\.+/, "").slice(-80) || "archivo";
  return `proyecto-${leadId}/documentos/recibidos/${accesoId}/${ahora}-${limpio}`;
}

/** ¿Esta ruta es de la carpeta de este enlace? Lo que avisa que subió tiene que ser suyo. */
export const esRutaDeEsteAcceso = (ruta, acceso) =>
  typeof ruta === "string" && !ruta.includes("..") && new RegExp(`^proyecto-${acceso.lead_id}/documentos/recibidos/${acceso.id}/\\d{10,}-[\\w.-]{1,80}$`).test(ruta);

/**
 * Los documentos que ve un acceso (migración 505). Sin red: para probarlo.
 *
 * Los elegidos uno por uno, siempre. Además, si «ve todo» o ve una disciplina
 * entera, los que entren por ahí —también los que se suban después—, con dos
 * frenos: uno restringido a ciertos cargos no entra solo, hay que elegirlo a
 * mano; y uno que todavía no tiene nada compartido no se muestra.
 *
 * @param documentos  todos los del proyecto, con `cargos` y `disciplina_id`
 * @param elegidos    ids elegidos a mano
 */
export function documentosDelAcceso(acceso, documentos = [], elegidos = [], revisiones = []) {
  const aMano = new Set(elegidos);
  const enteras = new Set(acceso?.disciplinas || []);
  return documentos.filter(d => {
    if (aMano.has(d.id)) return true;
    if (!(acceso?.ve_todo || enteras.has(d.disciplina_id))) return false;
    if ((d.cargos || []).length) return false;
    return !!revisionQueSale(d, revisiones);
  });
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

async function topeDeLaOrganizacion() {
  const [o] = await json(await rest("organizaciones?select=tope_archivo_mb&order=id&limit=1"));
  return Number(o?.tope_archivo_mb) > 0 ? Number(o.tope_archivo_mb) : TOPE_DE_FABRICA_MB;
}

/** Todo lo de un acceso: sus documentos elegidos y lo que cuelga de ellos. */
async function cargar(acceso) {
  const [items, proyectos, delProyecto, disciplinas] = await Promise.all([
    json(await rest(`documento_acceso_items?acceso_id=eq.${acceso.id}&select=documento_id`)),
    json(await rest(`leads?id=eq.${acceso.lead_id}&select=id,nombre`)),
    json(await rest(`documentos?lead_id=eq.${acceso.lead_id}&select=id,codigo,titulo,disciplina_id,revision_vigente_id,cargos`)),
    json(await rest("documento_disciplinas?select=id,codigo,nombre")),
  ]);
  const todosLosIds = delProyecto.map(d => d.id);
  const todas = todosLosIds.length ? await json(await rest(`documento_revisiones?documento_id=${enLista(todosLosIds)}&select=id,documento_id,revision,emision,estado,archivo_id,vista_archivo_id,vista_previa,nota,reemplazada_at,anulada_at,created_at`)) : [];
  const documentos = documentosDelAcceso(acceso, delProyecto, items.map(i => i.documento_id), todas);
  const docIds = documentos.map(d => d.id);
  const revisiones = todas.filter(r => docIds.includes(r.documento_id));
  const comentarios = docIds.length ? await json(await rest(`documento_comentarios?documento_id=${enLista(docIds)}&interno=eq.false&select=id,documento_id,revision,texto,autor_id,autor_nombre,acceso_id,interno,created_at`)) : [];
  const recibidos = await json(await rest(`documento_recibidos?acceso_id=eq.${acceso.id}&select=id,documento_id,titulo,nota,nombre,tamano,estado,motivo,created_at&order=created_at.desc&limit=60`));
  return { proyecto: proyectos[0] || null, documentos, revisiones, comentarios, disciplinas, recibidos };
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(503).json({ error: "FOREMAN no está disponible en este momento." });

  const { llave, que } = req.body || {};
  if (!esLlave(llave)) return res.status(404).json({ error: porQueNoSirve(null) });
  const acceso = await elAcceso(llave);
  const motivo = porQueNoSirve(acceso);
  if (motivo) return res.status(acceso ? 410 : 404).json({ error: motivo });

  // Un enlace solo de Liquidaciones (migración 531) no abre nada del CDE: tampoco la lista de entrega, aunque un punto lo nombre.
  const soloPlanillas = acceso.solo_liquidaciones === true;
  if (soloPlanillas && !loAbreElDeLiquidaciones(que)) return res.status(403).json({ error: SOLO_PLANILLAS });

  // Lo de la lista de entrega no necesita los documentos: va por su lado.
  if (ES_DE_LA_ENTREGA(que)) return entregaDelExterno(req, res, acceso);
  // Ni lo de Liquidaciones: el contrato que le mostraron y sus planillas (_liquidacionDelExterno.js).
  if (ES_DE_LA_LIQUIDACION(que)) return liquidacionDelExterno(req, res, acceso);
  // Ni llenar su planilla, si se le dejó (_llenarLaPlanilla.js): cada cosa la vuelve a comprobar la base.
  if (ES_DE_LLENAR(que)) return llenarLaPlanilla(req, res, acceso);

  const anotar = fila => rest("documento_aperturas", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ acceso_id: acceso.id, ...fila }) });
  const abrio = () => Promise.all([
    anotar({ que: "abrio" }),
    rest(`documento_accesos?id=eq.${acceso.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ultima_apertura_at: new Date().toISOString() }) }),
  ]);

  // De acá para abajo todo es del CDE. El enlace solo de Liquidaciones llega hasta acá únicamente para ver su página:
  // el nombre del proyecto y sus planillas. De los documentos del proyecto no se lee ni la lista.
  if (soloPlanillas) {
    const [proyecto] = await json(await rest(`leads?id=eq.${acceso.lead_id}&select=id,nombre`));
    await abrio();
    return res.status(200).json(loQueVeElDeLiquidaciones({ acceso, proyecto, liquidaciones: await liquidacionesDelExterno(acceso) }));
  }

  const todo = await cargar(acceso);

  if (que === "ver") {
    const salen = todo.documentos.map(d => revisionQueSale(d, todo.revisiones)).filter(Boolean);
    const archivoIds = salen.map(r => r.archivo_id).filter(Boolean);
    const [archivos, firmadas] = await Promise.all([
      archivoIds.length ? json(await rest(`proyecto_archivos?id=${enLista(archivoIds)}&select=id,nombre,tamano,tipo`)) : [],
      firmar(salen.map(r => r.vista_previa), 4 * 3600),
    ]);
    const miniaturas = Object.fromEntries(salen.filter(r => firmadas[r.vista_previa]).map(r => [r.id, firmadas[r.vista_previa]]));
    await abrio();
    // Y las listas de entrega donde tiene puntos a cargo. Si eso falla, los documentos se ven igual.
    const entregas = await entregasDelExterno(acceso).catch(() => []);
    // Y el contrato de Liquidaciones que le mostraron, con sus planillas. Si no hay o falla, lo demás se ve igual.
    const liquidaciones = await liquidacionesDelExterno(acceso);
    return res.status(200).json({ ...loQueVe({ acceso, ...todo, archivos, miniaturas, topeMb: await topeDeLaOrganizacion() }), entregas, liquidaciones });
  }

  // ── Subir ──
  if (que === "subir-permiso" || que === "subir-listo") {
    if (!acceso.puede_subir) return res.status(403).json({ error: "Este enlace es solo para ver. Pedile a quien te lo mandó que te deje subir archivos." });
    const topeMb = await topeDeLaOrganizacion();
    const tamano = Number(req.body?.tamano) || 0;
    const nombre = String(req.body?.nombre || "").trim().slice(0, 200);
    if (!nombre || !(tamano > 0)) return res.status(400).json({ error: "Falta el archivo." });
    if (tamano > topeMb * MB) return res.status(400).json({ error: `El archivo pesa ${(tamano / MB).toFixed(1).replace(".", ",")} MB y el tope es ${topeMb} MB.` });

    if (que === "subir-permiso") {
      // Con el espacio lleno no se sube más (migración 509). Sin el dato, no se frena.
      const [o] = await json(await rest("organizaciones?select=cupo_bytes&order=id&limit=1"));
      if (Number(o?.cupo_bytes) > 0) {
        const r = await rest("rpc/cde_espacio", { method: "POST", body: "{}" });
        const filas = r.ok ? await r.json().catch(() => null) : null;
        if (Array.isArray(filas) && estaLleno(filas, o.cupo_bytes, tamano)) {
          return res.status(507).json({ error: "No hay espacio para recibir el archivo. Avisale a quien te mandó el enlace." });
        }
      }
      if (todo.recibidos.filter(r => r.estado === "recibido").length >= RECIBIDOS_EN_ESPERA) {
        return res.status(429).json({ error: "Ya subiste muchos archivos que todavía no se revisaron. Esperá a que el equipo los revise." });
      }
      const ruta = rutaDeRecibido(acceso.lead_id, acceso.id, nombre);
      const r = await deposito(`object/upload/sign/${DEPOSITO}/${ruta.split("/").map(encodeURIComponent).join("/")}`, { method: "POST", body: "{}" });
      const permiso = r.ok ? await r.json().catch(() => null) : null;
      let token = "";
      try { token = new URL(permiso?.url || "", "https://x").searchParams.get("token") || ""; } catch { /* sin permiso */ }
      if (!token) return res.status(502).json({ error: "FOREMAN no pudo preparar la subida. Probá de nuevo." });
      return res.status(200).json({ ruta, token });
    }

    // «subir-listo»: la ruta tiene que ser de su carpeta, y el archivo tiene que estar.
    const ruta = req.body?.ruta;
    if (!esRutaDeEsteAcceso(ruta, acceso)) return res.status(400).json({ error: "Ese archivo no es de este enlace." });
    if (todo.recibidos.length && (await json(await rest(`documento_recibidos?storage_path=eq.${encodeURIComponent(ruta)}&select=id`))).length) {
      return res.status(200).json({ ok: true });   // ya estaba anotado: se tocó dos veces
    }
    if (!Object.values(await firmar([ruta], 60))[0]) return res.status(400).json({ error: "El archivo no terminó de subir. Probá de nuevo." });
    const documentoId = Number(req.body?.documentoId) || null;
    const documento = documentoId ? todo.documentos.find(d => d.id === documentoId) : null;
    if (documentoId && !documento) return res.status(404).json({ error: "Ese documento no está entre los que te compartieron." });
    const titulo = documento ? null : String(req.body?.titulo || "").trim().slice(0, 200);
    if (!documento && !titulo) return res.status(400).json({ error: "Falta decir qué es el archivo." });
    const autor = [acceso.nombre, acceso.empresa].filter(Boolean).join(" · ");
    const nota = String(req.body?.nota || "").trim().slice(0, 2000) || null;
    const r = await rest("documento_recibidos", { method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ lead_id: acceso.lead_id, acceso_id: acceso.id, de_nombre: autor, documento_id: documento?.id ?? null, titulo, nota, storage_path: ruta, nombre, tamano }) });
    if (!r.ok) return res.status(502).json({ error: "El archivo subió, pero no se pudo anotar. Probá de nuevo." });
    const [fila] = await r.json().catch(() => [{}]);
    if (acceso.creado_por) {
      const [quien] = await json(await rest(`usuarios?id=eq.${acceso.creado_por}&select=email,activo`));
      if (quien?.email && quien.activo !== false) {
        await enviarCorreo({
          to: [String(quien.email).trim().toLowerCase()],
          subject: `${todo.proyecto?.nombre || "Documentos"} · ${acceso.nombre} subió ${documento ? `una actualización de ${documento.codigo}` : "un documento"}`,
          html: plantilla({ titulo: "Documentos · Recibidos", subtitulo: todo.proyecto?.nombre,
            cuerpo: `<p style="margin:0 0 10px"><strong>${esc(autor)}</strong> subió <strong>${esc(nombre)}</strong>${documento ? ` como actualización de <strong>${esc(documento.codigo)}</strong> · ${esc(documento.titulo)}` : `: ${esc(titulo)}`}.</p>
              ${nota ? `<div style="margin:0 0 12px;padding:10px 12px;background:#F9FAFB;border-radius:6px;white-space:pre-wrap">${esc(nota)}</div>` : ""}
              <p style="margin:0;color:#6B7280;font-size:12.5px">Está en FOREMAN, en Documentos → Recibidos. No reemplaza nada hasta que alguien lo acepte.</p>`,
            pie: "Correo automático de FOREMAN · HCA Studio." }),
        }).catch(() => {});
      }
    }
    return res.status(200).json({ ok: true, subido: { id: fila?.id, documentoId: documento?.id ?? null, de: documento?.codigo || titulo, nombre, tamano, nota: nota || "", estado: "recibido", motivo: "", fecha: fila?.created_at || new Date().toISOString() } });
  }

  // De acá en más todo es sobre UN documento, y tiene que ser de los suyos.
  const documento = todo.documentos.find(d => d.id === Number(req.body?.documentoId));
  if (!documento) return res.status(404).json({ error: "Ese documento no está entre los que te compartieron." });
  const revision = revisionQueSale(documento, todo.revisiones);

  if (que === "archivo") {
    if (!revision) return res.status(404).json({ error: "Ese documento todavía no tiene una revisión disponible." });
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
