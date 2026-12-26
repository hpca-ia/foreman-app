// MANDARLE LA LISTA DE ENTREGA (EL PUNCH LIST) A SUS RESPONSABLES, POR CORREO.
// Entra por api/documentos.js?hace=entrega, con la sesión de alguien del equipo.
//
// Hernán, 16/12/2026: «El punch list llega a todos los responsables mediante un
// link, así todos tienen la misma info hecha en el recorrido?».
//
// A CADA UNO LE LLEGA UN CORREO CON LO SUYO Y LA PUERTA A LA LISTA ENTERA:
//  · a alguien del EQUIPO, con el botón «Abrir FOREMAN»: la lista está en
//    «Punch list», su entrada del menú (16/12/2026); quien no tiene esa entrada
//    —es del CDE— la ve en «Observaciones», y el correo dice las dos cosas;
//  · a un EXTERNO, con SU enlace (el mismo de sus documentos, `documento_accesos`):
//    ahí ve la lista completa, sube la foto de cómo quedó y marca lo suyo.
//
// Quién recibe lo elige quien la manda, en el panel de la lista. El servidor no
// le cree: de cada persona vuelve a contar sus puntos, y a quien no tiene
// ninguno, no tiene un correo válido o tiene el enlace vencido, no le manda.
// El correo sale al que está guardado —en su ficha del equipo o en su enlace—,
// nunca a uno que venga en el pedido.
//
// La manda quien tiene el punch list, que es donde está el panel: con «Gestión
// técnica (CDE)» o con el interruptor del punch list solo (22/12/2026). El
// servidor lo vuelve a mirar, igual que la pantalla: primero lo que se le puso a
// esa persona y, si no se le puso nada, su cargo. A la misma persona no se le manda dos
// veces seguidas ni más de cinco veces en un día. Y salen de a uno y con una
// pausa: el servicio de correo acepta dos por segundo (ver _aviso-acta.js).
//
// Cada correo que sale queda anotado en `entrega_avisos` (migración 517): a
// quién, a qué correo, cuántos puntos tenía y quién lo mandó.
//
// En una vista previa o sobre una base de pruebas no sale nada (_vistaPrevia.js).
//
// POST { recorridaId, usuarios: [id…], accesos: [id…] }
//   → { resultados: [{ tipo: "equipo" | "externo", id, nombre, ok, motivo }], enPruebas }

import { rest, configurado, usuarioDeToken } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";
import { ENTREGA, nombraA, numerosDe, puntosQueSalen } from "./_entregaDelExterno.js";
import { esLlave } from "./_externo.js";
import { horariosDe, enEsperaDe } from "./_acuerdosDeEntrega.js";
import { ESTADOS_DEL_PUNTO, estadoDelPunto, leFaltaAlPunto, estaPorResolver, esperaElVistoBueno } from "./_estadosDelPunto.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const APP = process.env.APP_URL || "https://foreman-app-ebon.vercel.app";
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const ES_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// A cuántos se les manda de una, y cada cuánto se le puede volver a mandar a la misma persona.
const TOPE_DE_PERSONAS = 40;
const ESPERA_SEGUNDOS = 90;
const VECES_AL_DIA = 5;
// Resend acepta dos pedidos por segundo: de a uno, con una pausa y, si igual choca, un reintento.
const PAUSA_MS = 550;
const pausa = ms => new Promise(ok => setTimeout(ok, ms));
const esTope = e => /429|rate|too many/i.test(String(e || ""));
// La función se corta a los 60 segundos: lo que no llegó a salir se dice, y se vuelve a tocar «Mandar».
const TIEMPO_MS = 45000;

/** «14 de diciembre de 2026», de una fecha «AAAA-MM-DD». */
export function fechaLarga(fecha) {
  const [a, m, d] = String(fecha || "").slice(0, 10).split("-").map(Number);
  return a && m && d ? `${d} de ${MESES[m - 1]} de ${a}` : "";
}
const fechaCorta = fecha => {
  const [a, m, d] = String(fecha || "").slice(0, 10).split("-").map(Number);
  return a && m && d ? `${d} de ${MESES[m - 1]}` : "";
};

// EL ESTADO DE CADA PUNTO es uno de los seis de _estadosDelPunto.js, con las mismas palabras que en la pantalla y en
// el enlace: Abierta, En espera de confirmación, Se está ejecutando, Terminada, Cerrada. Lo cancelado no se manda: no se hace.
// `horarios` trae la hora de ingreso de cada punto: con su fecha y su hora, «Abierta» pasa a «Se está ejecutando».
// Si alguien lo puso en espera de confirmación, el punto lo trae en `espera_confirmacion`.
const estadoDe = (o, horarios = {}) => estadoDelPunto(o, { hora_ingreso: horarios?.[o?.id]?.hora_ingreso || o?.hora_ingreso || "", espera_confirmacion: o?.espera_confirmacion === true });
/** Cómo se lee el estado de un punto en el correo. */
export const estadoEnElCorreo = (o, horarios = {}) => {
  const e = estadoDe(o, horarios);
  return e === "terminada" ? "Terminada: falta el visto bueno" : ESTADOS_DEL_PUNTO[e].label;
};
const viva = o => !!o && o.estado !== "anulada";
const porArreglar = o => o.estado === "abierta" || o.estado === "en_proceso";

/**
 * Los puntos de alguien del equipo: donde figura entre los responsables o, si
 * la observación no tiene a nadie en esa lista, donde es el responsable de
 * antes (`responsable_id`). Lo anulado no cuenta.
 */
export function puntosDelUsuario(usuarioId, observaciones = [], responsables = []) {
  const conLista = new Set(responsables.map(r => String(r.observacion_id)));
  const suyos = new Set(responsables.filter(r => String(r.usuario_id) === String(usuarioId)).map(r => String(r.observacion_id)));
  return observaciones.filter(o => viva(o) && (suyos.has(String(o.id)) || (!conLista.has(String(o.id)) && o.responsable_id != null && String(o.responsable_id) === String(usuarioId))));
}

/** Los puntos de un externo: donde lo escrito lo nombra (la misma regla de su enlace). Lo anulado no cuenta. */
export const puntosDelExterno = (acceso, observaciones = []) => observaciones.filter(o => viva(o) && nombraA(o.responsable_externo, acceso));

/**
 * Cuántos puntos tiene la lista, cuántos faltan y cuántos esperan el visto bueno, como lo ve quien recibe el
 * correo. Para alguien del equipo, todos. Para un externo, los que le salen por
 * su enlace: si no, el correo diría un número y su página otro.
 */
export function cuentaDeLaLista(observaciones = [], acceso = null) {
  const vivas = (acceso ? puntosQueSalen(acceso, observaciones).salen : observaciones).filter(viva);
  // La misma cuenta que la pantalla y que su enlace (Hernán, 25/12/2026): FALTA lo que nadie marcó terminado; lo
  // terminado que todavía no está cerrado ESPERA EL VISTO BUENO.
  return { total: vivas.length, faltan: vivas.filter(estaPorResolver).length, esperan: vivas.filter(esperaElVistoBueno).length };
}

/** Por qué el enlace de un externo no sirve para mandárselo, o "" si sirve. */
export function porQueNoSirveSuEnlace(acceso, hoy) {
  // La llave la escribe la pantalla al crear el enlace: una que no tenga forma de llave no va a ningún correo.
  if (!acceso?.token || !esLlave(acceso.token)) return "No tiene enlace.";
  if (acceso.cortado_at) return "Su enlace está desactivado: activalo en Documentos → Externos.";
  if (acceso.vence_el && String(acceso.vence_el).slice(0, 10) < hoy) return "Su enlace venció: extendelo antes de mandárselo.";
  return "";
}

/** Cómo sigue «Tiene N puntos a su cargo…»: lo que queda por arreglar o, si no queda nada, en qué están. */
export function comoVanSusPuntos(puntos = []) {
  const n = puntos.length, quedan = puntos.filter(porArreglar).length, terminados = puntos.filter(p => estadoDelPunto(p) === "terminada").length;
  if (quedan) return `; por arreglar, <strong>${quedan}</strong>`;
  if (!terminados) return n === 1 ? ": ya está cerrado" : ": ya están todos cerrados";
  if (terminados === n) return n === 1 ? ": ya está terminado, falta el visto bueno" : ": ya están terminados, falta el visto bueno";
  return `: no queda ninguno por arreglar; falta el visto bueno de <strong>${terminados}</strong>`;
}

// Los dos interruptores que abren el punch list: el del CDE entero y el suyo (src/lib/permisos.js;
// la misma regla que en la pantalla, src/modules/observaciones/entrega/listaDeEntrega.js → tieneElPunchList).
export const PERMISOS_DEL_PUNCH_LIST = ["cde.ver", "cde.punchList"];

/**
 * ¿Esta persona tiene el punch list? Sin red: para poder probarlo.
 * El Director, siempre. Los demás, si tienen prendido alguno de los dos interruptores; y de cada uno manda
 * lo que se le puso a esa persona —«Sí» o «No»— sobre lo de su cargo, igual que en la pantalla (crearPuede).
 * De fábrica están los dos apagados para todos los cargos.
 * @param delCargo      filas de permisos_rol de SU cargo: [{ permiso, activo }]
 * @param deLaPersona   filas de usuario_permisos SUYAS: [{ permiso, activo }]
 */
export function tieneElPunchList(usuario, delCargo = [], deLaPersona = []) {
  if (!usuario || usuario.activo === false) return false;
  if (usuario.rol === "owner") return true;
  const fila = (filas, permiso) => (Array.isArray(filas) ? filas : []).find(f => f && f.permiso === permiso);
  return PERMISOS_DEL_PUNCH_LIST.some(permiso => {
    const suyo = fila(deLaPersona, permiso);
    return suyo ? suyo.activo === true : fila(delCargo, permiso)?.activo === true;
  });
}

/** Lo mismo, leyendo de la base lo de su cargo y lo que se le puso a esa persona. */
async function tieneElPunchListEnLaBase(usuario) {
  if (!usuario || usuario.activo === false) return false;
  if (usuario.rol === "owner") return true;
  const cuales = `in.(${PERMISOS_DEL_PUNCH_LIST.join(",")})`;
  const [delCargo, deLaPersona] = await Promise.all([
    json(await rest(`permisos_rol?rol=eq.${encodeURIComponent(usuario.rol || "")}&permiso=${cuales}&select=permiso,activo`)),
    json(await rest(`usuario_permisos?usuario_id=eq.${Number(usuario.id) || 0}&permiso=${cuales}&select=permiso,activo`)),
  ]);
  return tieneElPunchList(usuario, delCargo, deLaPersona);
}

/**
 * Lo que dice el correo. Todo lo que escribió una persona va escapado.
 * Al externo se le habla de usted y lleva su enlace; al del equipo, la puerta de FOREMAN.
 * @param puntos  los suyos: [{ numero, titulo, ubicacion, fecha_limite, estado, hora_ingreso, y lo que dijo el cliente }]
 */
export function correoDeLaLista({ nombre, deAfuera = false, proyecto = "", fecha = "", lista = "", puntos = [], total = 0, faltan = 0, esperan = 0, enlace = "", venceEl = null, manda = "", app = APP }) {
  const n = puntos.length;
  // Cómo va la lista entera: lo que falta, lo que espera el visto bueno, o que ya está toda cerrada.
  const esperanDice = esperan ? `${esperan === 1 ? "1 espera" : `${esperan} esperan`} visto bueno` : "";
  const comoVaLaLista = faltan ? `; ${faltan === 1 ? "falta 1" : `faltan ${faltan}`}${esperanDice ? ` y ${esperanDice}` : ""}`
    : esperanDice ? `: están todos terminados y ${esperanDice}` : ": están todos cerrados";
  const filas = puntos.map(p => `
    <tr>
      <td style="padding:7px 10px 7px 0;border-top:1px solid #F3F4F6;vertical-align:top;white-space:nowrap;color:#6B7280"><strong>${esc(p.numero ?? "")}</strong></td>
      <td style="padding:7px 10px 7px 0;border-top:1px solid #F3F4F6;vertical-align:top"><strong>${esc(p.titulo || "")}</strong>${p.ubicacion ? `<br><span style="color:#6B7280;font-size:12.5px">${esc(p.ubicacion)}</span>` : ""}${p.fecha_limite ? `<br><span style="color:#6B7280;font-size:12.5px">Para el ${esc(fechaCorta(p.fecha_limite))}</span>` : ""}</td>
      <td style="padding:7px 0;border-top:1px solid #F3F4F6;vertical-align:top;white-space:nowrap;font-size:12.5px">${esc(estadoEnElCorreo(p))}</td>
    </tr>`).join("");
  const deQue = `la lista de entrega (punch list)${proyecto ? ` de <strong>${esc(proyecto)}</strong>` : ""}${fecha ? `, del recorrido del ${esc(fechaLarga(fecha))}` : ""}${lista ? ` («${esc(lista)}»)` : ""}`;
  const saludo = deAfuera
    ? `${esc(nombre || "")}: ${manda ? `<strong>${esc(manda)}</strong> le envía` : "se le envía"} ${deQue}.`
    : `${esc(nombre || "")}: ${manda ? `<strong>${esc(manda)}</strong> te manda` : "te mandan"} ${deQue}.`;
  const cuenta = `${deAfuera ? "Tiene" : "Tenés"} <strong>${n} ${n === 1 ? "punto" : "puntos"}</strong> a ${deAfuera ? "su" : "tu"} cargo${comoVanSusPuntos(puntos)}.`;
  const puerta = deAfuera
    ? `${enlace ? `<p style="margin:16px 0 0"><a href="${esc(enlace)}" style="background:#0F3D3E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;display:inline-block">Abrir la lista</a></p>` : ""}
      <p style="margin:12px 0 0;color:#6B7280;font-size:12.5px">En el enlace ve la lista completa, con las fotos. En cada punto suyo puede subir la foto de cómo quedó y marcarlo terminado; después el equipo le da el visto bueno en obra.</p>
      <p style="margin:8px 0 0;color:#6B7280;font-size:12.5px">El enlace es personal: no lo reenvíe.${venceEl ? ` Vale hasta el ${esc(fechaLarga(venceEl))}.` : ""}</p>`
    : `<p style="margin:16px 0 0"><a href="${esc(app)}" style="background:#0F3D3E;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600;display:inline-block">Abrir FOREMAN</a></p>
      <p style="margin:12px 0 0;color:#6B7280;font-size:12.5px">La lista completa está en el menú, en «Punch list»${proyecto ? `, adentro de ${esc(proyecto)}` : ""}. Ahí se sube la foto de cómo quedó cada punto y se marca terminado.</p>
      <p style="margin:8px 0 0;color:#6B7280;font-size:12.5px">Si en tu menú no está «Punch list», buscala en «Observaciones», en el mismo proyecto: es el recorrido «Punch list»${fecha ? ` del ${esc(fechaLarga(fecha))}` : ""}. Ahí, terminado se marca con el botón «Resuelta».</p>`;
  return {
    asunto: `${proyecto ? `${proyecto} · ` : ""}Lista de entrega: ${n} ${n === 1 ? "punto" : "puntos"} a ${deAfuera ? "su" : "tu"} cargo`,
    cuerpo: `
      <p style="margin:0 0 10px">${saludo}</p>
      <p style="margin:0 0 12px">${cuenta}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:13.5px">${filas}</table>
      <p style="margin:12px 0 0;color:#6B7280;font-size:12.5px">La lista tiene ${total} ${total === 1 ? "punto" : "puntos"} en total${comoVaLaLista}.</p>
      ${puerta}`,
  };
}

const enLista = ids => `in.(${ids.join(",")})`;
const ids = lista => [...new Set((Array.isArray(lista) ? lista : []).map(Number).filter(n => Number.isSafeInteger(n) && n > 0))];

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido" });
  if (!configurado()) return res.status(500).json({ error: "Falta la llave de la base en el servidor." });
  const cuenta = await usuarioDeToken(req);
  if (!cuenta) return res.status(401).json({ error: "Tu sesión venció. Volvé a entrar a FOREMAN." });

  // Mandarla es del panel de la lista, que está detrás del permiso del punch list: no alcanza con tener sesión.
  const yo = Number(cuenta.app_metadata?.usuario_id) || 0;
  const [quien] = yo ? await json(await rest(`usuarios?id=eq.${yo}&select=id,nombre,rol,activo`)) : [];
  if (!(await tieneElPunchListEnLaBase(quien))) return res.status(403).json({ error: "No tenés permiso para mandar esta lista." });

  const recorridaId = Number(req.body?.recorridaId);
  if (!Number.isSafeInteger(recorridaId) || recorridaId <= 0) return res.status(400).json({ error: "Falta la lista." });
  const usuarioIds = ids(req.body?.usuarios), accesoIds = ids(req.body?.accesos);
  if (!usuarioIds.length && !accesoIds.length) return res.status(400).json({ error: "Elegí a quién mandársela." });
  if (usuarioIds.length + accesoIds.length > TOPE_DE_PERSONAS) return res.status(400).json({ error: `Son muchas personas de una vez: mandala de a ${TOPE_DE_PERSONAS}.` });

  const [recorrido] = await json(await rest(`obra_recorridas?id=eq.${recorridaId}&select=id,lead_id,fecha,tipo,nota`));
  if (!recorrido) return res.status(404).json({ error: "No se encontró la lista." });
  if (recorrido.tipo !== ENTREGA) return res.status(400).json({ error: "Ese recorrido no es una lista de entrega." });

  const empezo = Date.now();
  const desdeAyer = new Date(empezo - 24 * 3600 * 1000).toISOString();
  const [leads, observaciones, usuarios, accesos, deHoy] = await Promise.all([
    json(await rest(`leads?id=eq.${recorrido.lead_id}&select=nombre`)),
    json(await rest(`obra_observaciones?recorrida_id=eq.${recorridaId}&lead_id=eq.${recorrido.lead_id}&select=id,titulo,ubicacion,estado,fecha_limite,responsable_id,responsable_externo,visible_cliente,resuelta_at,cliente_visto_at,cliente_conforme&order=id`)),
    usuarioIds.length ? json(await rest(`usuarios?id=${enLista(usuarioIds)}&select=id,nombre,email,activo`)) : [],
    // El enlace tiene que ser de ESE proyecto: el de otro no recibe esta lista.
    accesoIds.length ? json(await rest(`documento_accesos?id=${enLista(accesoIds)}&lead_id=eq.${recorrido.lead_id}&select=id,nombre,empresa,email,token,vence_el,cortado_at`)) : [],
    json(await rest(`entrega_avisos?recorrida_id=eq.${recorridaId}&created_at=gte.${desdeAyer}&select=usuario_id,acceso_id,created_at&order=id&limit=1000`)),
  ]);
  const responsables = observaciones.length ? await json(await rest(`observacion_responsables?observacion_id=${enLista(observaciones.map(o => o.id))}&select=observacion_id,usuario_id`)) : [];

  const proyecto = leads[0]?.nombre || "";
  const manda = quien.nombre || "";
  const numeros = numerosDe(observaciones);
  const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
  // La hora de ingreso de cada punto: con su fecha y su hora, el punto «se está ejecutando». Y cuáles están en espera de confirmación.
  const [horarios, enEspera] = await Promise.all([horariosDe(observaciones.map(o => o.id)), enEsperaDe(observaciones.map(o => o.id))]);
  const conNumero = puntos => puntos.map(o => ({ ...o, numero: numeros[o.id], hora_ingreso: horarios[o.id]?.hora_ingreso || "", espera_confirmacion: enEspera[o.id] === true }));

  const resultados = [];
  let enPruebas = false;
  let salioAlguno = false;   // antes del correo siguiente va la pausa

  async function mandar({ tipo, id, nombre, email, deAfuera, puntos, total, faltan, esperan = 0, enlace = "", venceEl = null }) {
    const dice = (ok, motivo = "", mas = {}) => resultados.push({ tipo, id, nombre, ok, motivo, ...mas });
    if (!puntos.length) return dice(false, "No tiene puntos a cargo en esta lista.");
    const para = String(email || "").trim().toLowerCase();
    if (!ES_CORREO.test(para)) return dice(false, deAfuera ? "No tiene un correo válido en su enlace." : "No tiene un correo válido en su ficha.");
    const yaSeLeMando = deHoy.filter(a => (deAfuera ? String(a.acceso_id) === String(id) : String(a.usuario_id) === String(id)));
    if (yaSeLeMando.some(a => empezo - Date.parse(a.created_at) < ESPERA_SEGUNDOS * 1000)) return dice(false, "Se le acaba de mandar.");
    if (yaSeLeMando.length >= VECES_AL_DIA) return dice(false, `Hoy ya se le mandó ${VECES_AL_DIA} veces.`);
    if (Date.now() - empezo > TIEMPO_MS) return dice(false, "No se llegó a mandar: volvé a tocar «Mandar».");
    const { asunto, cuerpo } = correoDeLaLista({ nombre, deAfuera, proyecto, fecha: recorrido.fecha, lista: String(recorrido.nota || "").replace(/\s+/g, " ").trim(), puntos: conNumero(puntos), total, faltan, esperan, enlace, venceEl, manda });
    const enviar = () => enviarCorreo({ to: [para], subject: asunto, html: plantilla({ titulo: "Lista de entrega · punch list", subtitulo: proyecto, cuerpo, ...(deAfuera ? { pie: "Correo automático de FOREMAN · HCA Studio." } : {}) }) });
    if (salioAlguno) await pausa(PAUSA_MS);
    let r = await enviar();
    if (r?.vistaPrevia) { enPruebas = true; return dice(true, "En pruebas no sale ningún correo."); }
    salioAlguno = true;
    if (r?.error && esTope(r.error)) { await pausa(1500); r = await enviar(); }
    if (r?.error) return dice(false, `No salió: ${r.error}`);
    // La constancia. Si no se puede anotar, el correo igual salió: se dice, para que la pantalla no lo deje listo para mandar otra vez.
    const anotado = await rest("entrega_avisos", { method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ lead_id: recorrido.lead_id, recorrida_id: recorridaId, usuario_id: deAfuera ? null : id, acceso_id: deAfuera ? id : null, para_nombre: nombre || para, para_email: para,
        puntos: puntos.length, faltaban: puntos.filter(leFaltaAlPunto).length, enviado_por: yo, enviado_nombre: manda || null }) }).then(x => !!x?.ok, () => false);
    return dice(true, "", { anotado });
  }

  // De a uno: cada correo lleva lo de esa persona, y el de un externo, su enlace.
  for (const idPedido of usuarioIds) {
    const u = usuarios.find(x => Number(x.id) === idPedido);
    if (!u || u.activo === false) { resultados.push({ tipo: "equipo", id: idPedido, nombre: u?.nombre || "", ok: false, motivo: "Esa persona ya no está activa en el equipo." }); continue; }
    await mandar({ tipo: "equipo", id: idPedido, nombre: u.nombre, email: u.email, deAfuera: false, puntos: puntosDelUsuario(idPedido, observaciones, responsables), ...cuentaDeLaLista(observaciones) });
  }
  for (const idPedido of accesoIds) {
    const a = accesos.find(x => Number(x.id) === idPedido);
    if (!a) { resultados.push({ tipo: "externo", id: idPedido, nombre: "", ok: false, motivo: "Ese externo no es de este proyecto." }); continue; }
    const noSirve = porQueNoSirveSuEnlace(a, hoy);
    if (noSirve) { resultados.push({ tipo: "externo", id: idPedido, nombre: a.nombre, ok: false, motivo: noSirve }); continue; }
    await mandar({ tipo: "externo", id: idPedido, nombre: a.nombre, email: a.email, deAfuera: true, puntos: puntosDelExterno(a, observaciones), ...cuentaDeLaLista(observaciones, a),
      enlace: `${APP}/?docs=${encodeURIComponent(a.token)}`, venceEl: a.vence_el });
  }

  return res.status(200).json({ resultados, enPruebas });
}
