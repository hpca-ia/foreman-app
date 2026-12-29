// EL PROVEEDOR LLENA SU PLANILLA DE LIQUIDACIÓN POR SU ENLACE (CDE)
//
// Hernán, 29/12/2026: «Aceso de porveedores a la planilla para su llenado, no
// pueden topar botones unicamente los delllenado de planilla.» Al dibujo
// («Planilla de liquidación N° 2 · para llenar») contestó «Si programalo....».
//
// Va por el mismo enlace de los Externos del CDE (…/?docs=LLAVE): _externo.js
// ya comprobó la llave, el vencimiento y si se cortó. Acá se recibe cada cosa
// que el proveedor escribe y se le pasa a la base, que es la que decide: cada
// función `liq_externo_*` (migración 530) vuelve a comprobar que el enlace siga
// activo, que ese contrato se le haya mostrado, que se le deje llenar y que la
// planilla siga siendo suya para cambiar. Esas funciones solo las puede llamar
// el servidor.
//
// QUÉ ESCRIBE: el período, la cantidad de cada renglón en este período, los
// trabajos adicionales (qué, cuánto y su precio), las actividades y sus
// archivos. «Enviar a revisión» es una entrega: la planilla sigue en borrador,
// él ya no la cambia y al equipo le queda una tarea para revisarla.
//
// QUÉ SALE: lo de la hoja de liquidación y los archivos que subió él. La lista
// de abajo nombra lo que SÍ viaja; lo demás no. No sale el presupuesto, ni el
// historial, ni los archivos del equipo, ni las rutas del depósito. Las cuentas
// las hace la base: acá no se suma nada.
//
// LOS ARCHIVOS no pasan por acá —Vercel no deja recibir más de 4,5 MB—: el
// servidor da un permiso de un solo uso para una ruta que arma él, en la
// carpeta de ese enlace; el navegador sube directo al depósito, y después avisa.
//
// POST { llave, que: "liq-llenar-lista" }                                   → { liquidaciones }
// POST { llave, que: "liq-llenar-empezar", contratoId }                     → { planilla, topeMb }
// POST { llave, que: "liq-llenar-ver", planillaId }                         → { planilla, topeMb }
// POST { llave, que: "liq-llenar-periodo", planillaId, desde, hasta }       → { planilla }
// POST { llave, que: "liq-llenar-cantidad", planillaId, rubroId, cantidad }
// POST { llave, que: "liq-llenar-actividades", planillaId, texto }
// POST { llave, que: "liq-llenar-adicional", planillaId, lineaId?, descripcion, unidad, cantidad, precio }
// POST { llave, que: "liq-llenar-adicional-quitar", planillaId, lineaId }
// POST { llave, que: "liq-llenar-subir-permiso", planillaId, nombre, tamano } → { ruta, token }
// POST { llave, que: "liq-llenar-subir-listo", planillaId, ruta, nombre, lineaId?, rubroId? }
// POST { llave, que: "liq-llenar-archivo", planillaId, archivoId }          → { url, nombre }
// POST { llave, que: "liq-llenar-archivo-quitar", planillaId, archivoId }
// POST { llave, que: "liq-llenar-enviar", planillaId }

import { rest, deposito, SUPABASE_URL } from "./_supabase.js";
import { enviarCorreo, plantilla, esc } from "./_correo.js";
import { liquidacionesDelExterno, solo, DEL_CONTRATO, DE_LA_CUENTA, DEL_RUBRO, DE_LO_DEMAS, DE_LA_ENTREGA } from "./_liquidacionDelExterno.js";

const DEPOSITO = "task-files";
const MB = 1024 * 1024;
const TOPE_DE_FABRICA_MB = 50;
/** Cuántos archivos sube un mismo enlace a una planilla. La base (530) corta en el mismo número. */
export const ARCHIVOS_POR_PLANILLA = 40;
/** La cantidad o el precio más grande que se recibe. La base (530) corta en el mismo número. */
export const NUMERO_MAS_GRANDE = 9999999;

const ACCIONES = [
  "liq-llenar-lista", "liq-llenar-empezar", "liq-llenar-ver", "liq-llenar-periodo", "liq-llenar-cantidad", "liq-llenar-actividades",
  "liq-llenar-adicional", "liq-llenar-adicional-quitar", "liq-llenar-subir-permiso", "liq-llenar-subir-listo",
  "liq-llenar-archivo", "liq-llenar-archivo-quitar", "liq-llenar-enviar",
];
/** Los pedidos de la página del Externo que son de llenar su planilla. */
export const ES_DE_LLENAR = que => ACCIONES.includes(que);

const NO_ES_SUYA = "Esa planilla no está entre las tuyas.";
const SOLO_MIRA = "Este enlace es solo para ver: no puede llenar la planilla.";
const NO_SE_PUDO = "No se pudo guardar. Probá de nuevo.";

// ── Lo que se recibe: se limpia antes de que llegue a la base ────────────────

/** Un número de planilla, de renglón o de archivo: entero y positivo. Lo demás no llega a la base. */
export const idLimpio = v => (typeof v === "number"
  ? (Number.isSafeInteger(v) && v > 0 ? v : null)
  : typeof v === "string" && /^[1-9]\d{0,14}$/.test(v) ? Number(v) : null);

/** Una fecha «2026-12-15». Vacía es null; mal escrita, o un día que no existe, undefined. */
export function fechaLimpia(v) {
  if (v == null || v === "") return null;
  const m = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  if (!m) return undefined;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const existe = d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  return existe && +m[1] >= 2000 && +m[1] <= 2100 ? v : undefined;
}

/** Una cantidad o un precio: entre 0 y 9.999.999, con hasta cuatro decimales. Lo que no es eso, undefined. */
export function numeroLimpio(v) {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,7}(\.\d{1,8})?$/.test(v.trim()) ? Number(v.trim()) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > NUMERO_MAS_GRANDE) return undefined;
  return Math.round(n * 1e4) / 1e4;
}

const texto = (v, largo) => (typeof v === "string" ? v.trim().slice(0, largo) : "");

// ── Los archivos: dónde suben ────────────────────────────────────────────────

/** ¿Esa carpeta es la de este enlace en esa planilla? La arma la base (`liq_externo_carpeta`, 530). */
export const esCarpetaDeEsteEnlace = (carpeta, acceso, planillaId) =>
  typeof carpeta === "string" && Number(acceso?.id) > 0 && Number(planillaId) > 0
  && new RegExp(`^liquidaciones/\\d+/planilla-${Number(planillaId)}/externo-${Number(acceso.id)}/$`).test(carpeta);

/** Dónde sube un archivo: en la carpeta de su enlace, con la hora adelante y el nombre limpio. La ruta la arma el servidor. */
export function rutaDelExterno(carpeta, nombre, ahora = Date.now()) {
  // Dos puntos seguidos («Foto rev..jpg») no pasan después la comprobación de la ruta: se deja uno.
  const limpio = String(nombre || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9_.-]/g, "_").replace(/\.{2,}/g, ".").replace(/^\.+/, "").slice(-80) || "archivo";
  return `${carpeta}${ahora}-${limpio}`;
}

/** ¿Esa ruta está en esa carpeta y tiene la forma de las que arma el servidor? La base lo vuelve a comprobar. */
export const esRutaDeEsaCarpeta = (ruta, carpeta) =>
  typeof ruta === "string" && typeof carpeta === "string" && !!carpeta && !ruta.includes("..") && ruta.startsWith(carpeta)
  && /^[0-9]{10,}-[A-Za-z0-9_.-]{1,80}$/.test(ruta.slice(carpeta.length));

/** Por qué no se recibe ese archivo, o "" si se recibe. */
export function porQueNoEntraElArchivo({ nombre, tamano }, topeMb = TOPE_DE_FABRICA_MB) {
  if (!String(nombre || "").trim() || !(Number(tamano) > 0)) return "Falta el archivo.";
  if (Number(tamano) > topeMb * MB) return `El archivo pesa ${(Number(tamano) / MB).toFixed(1).replace(".", ",")} MB y el tope es ${topeMb} MB.`;
  return "";
}

// ── Lo que sale ──────────────────────────────────────────────────────────────

const num = v => (v == null || v === "" || Number.isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(num(v) * 100) / 100;
const enteros = ids => [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];

const DE_LA_PLANILLA = ["id", "contrato_id", "numero", "desde", "hasta", "es_final", "estado", "actividades"];
const DE_LO_SUYO = ["id", "nombre", "linea_id", "rubro_id"];
// Si el renglón ya tiene algún respaldo, de quien sea: es lo que mira la base para dejar enviar (`liq_externo_que_falta`, 530).
// De los archivos del equipo viaja solo ese sí o no.
const conRespaldo = fila => Array.isArray(fila?.respaldos) && fila.respaldos.length > 0;

/**
 * La planilla como la ve quien la llena. Sin red: para poder probarlo.
 * @param v  lo que devuelve liq_externo_ver (530): { d, llena, entrega, pide, mios, carpeta }
 * @returns null si no hay planilla, o si ella o su contrato están anulados
 */
export function loQueLlena(v) {
  const d = v?.d, p = d?.planilla, k = d?.contrato;
  if (!p || !k || p.estado === "anulada" || k.estado === "anulado") return null;
  const entrega = v.entrega && typeof v.entrega === "object" ? solo(v.entrega, DE_LA_ENTREGA) : null;
  return {
    planilla: solo(p, DE_LA_PLANILLA),
    contrato: solo(k, DEL_CONTRATO),
    cuentas: (d.cuentas || []).map(c => solo(c, DE_LA_CUENTA)),
    rubros: (d.rubros || []).map(r => ({ ...solo(r, DEL_RUBRO), por_planilla: (r.por_planilla || []).map(x => solo(x, ["numero", "cantidad", "valor"])), con_respaldo: conRespaldo(r) })),
    otras: (d.otras || []).map(l => ({ ...solo(l, DE_LO_DEMAS), con_respaldo: conRespaldo(l) })),
    anticipo_total: c2(d.anticipo_total),
    contrato_total: c2(d.contrato_total),
    entrega,
    // La puede cambiar mientras se le deje llenar, siga en borrador y no la haya enviado a revisión.
    editable: v.llena === true && p.estado === "borrador" && entrega?.estado !== "entregada",
    // Lo que le falta para enviarla a revisión, dicho por la base.
    pide: (Array.isArray(v.pide) ? v.pide : []).filter(t => typeof t === "string" && t).slice(0, 80),
    // Sus archivos: el nombre y a qué renglón respaldan. La ruta del depósito no viaja.
    mios: (Array.isArray(v.mios) ? v.mios : []).map(a => solo(a, DE_LO_SUYO)),
  };
}

// ── Con la base y el depósito ────────────────────────────────────────────────

const filasDe = async r => { const d = r?.ok ? await r.json().catch(() => null) : null; return Array.isArray(d) ? d : []; };
const porPartes = ruta => ruta.split("/").map(encodeURIComponent).join("/");

/** Un enlace temporal a un archivo del depósito, o "" si el archivo no está. */
async function firmar(ruta, segundos) {
  const r = await deposito(`object/sign/${DEPOSITO}`, { method: "POST", body: JSON.stringify({ expiresIn: segundos, paths: [ruta] }) });
  const [x] = await filasDe(r);
  return x?.signedURL ? `${SUPABASE_URL}/storage/v1${x.signedURL}` : "";
}

/** El permiso de un solo uso para subir a esa ruta, o "" si no se pudo. */
async function permisoParaSubir(ruta) {
  const r = await deposito(`object/upload/sign/${DEPOSITO}/${porPartes(ruta)}`, { method: "POST", body: "{}" });
  const d = r?.ok ? await r.json().catch(() => null) : null;
  try { return new URL(d?.url || "", "https://x").searchParams.get("token") || ""; } catch { return ""; }
}

/** Cuánto pesa lo que quedó de verdad en esa ruta: { bytes }. Si el depósito no lo informa, null. */
async function loQueQuedo(ruta) {
  const corte = ruta.lastIndexOf("/");
  const carpeta = ruta.slice(0, corte), nombre = ruta.slice(corte + 1);
  const r = await deposito(`object/list/${DEPOSITO}`, { method: "POST", body: JSON.stringify({ prefix: carpeta, search: nombre, limit: 20, offset: 0, sortBy: { column: "name", order: "asc" } }) });
  const suya = (await filasDe(r)).find(o => o?.name === nombre && o.metadata);
  return suya ? { bytes: Number(suya.metadata.size) } : null;
}

/** Saca del depósito un archivo que este enlace subió y que ya no queda anotado. */
const sacarDelDeposito = ruta => deposito(`object/${DEPOSITO}/${porPartes(ruta)}`, { method: "DELETE" });

async function topeDeLaOrganizacion() {
  const [o] = await filasDe(await rest("organizaciones?select=tope_archivo_mb&order=id&limit=1"));
  return Number(o?.tope_archivo_mb) > 0 ? Number(o.tope_archivo_mb) : TOPE_DE_FABRICA_MB;
}

/** Con el espacio lleno no se sube más (migración 509). Sin el dato, no se frena. */
async function hayEspacio(tamano) {
  const [o] = await filasDe(await rest("organizaciones?select=cupo_bytes&order=id&limit=1"));
  if (!(Number(o?.cupo_bytes) > 0)) return true;
  const r = await rest("rpc/cde_espacio", { method: "POST", body: "{}" });
  const usado = r?.ok ? await r.json().catch(() => null) : null;
  if (!Array.isArray(usado)) return true;
  return usado.reduce((suma, f) => suma + (Number(f?.bytes) || 0), 0) + (Number(tamano) || 0) <= Number(o.cupo_bytes);
}

// Lo que el servidor usa de afuera. Las pruebas le pasan otros, de mentira.
const DE_VERDAD = {
  base: rest, firmar, permiso: permisoParaSubir, loQueQuedo, sacar: sacarDelDeposito,
  tope: topeDeLaOrganizacion, hayEspacio, correo: enviarCorreo, lista: liquidacionesDelExterno,
};

/** Con qué número contesta cada freno de la base. El texto es el de la base: está escrito para el Externo. */
export function estadoDelFreno(mensaje) {
  if (/no está entre l[ao]s tuy[ao]s/.test(mensaje)) return 404;
  if (/ya no está activo/.test(mensaje)) return 410;
  if (/solo para ver/.test(mensaje)) return 403;
  return 409;
}

/**
 * Llama a una función `liq_externo_*`.
 * @returns { v } con lo que devolvió, o { estado, error } con lo que hay que contestar
 */
async function llamar(base, funcion, cuerpo) {
  const r = await base(`rpc/${funcion}`, { method: "POST", body: JSON.stringify(cuerpo) });
  if (r?.ok) {
    const v = await r.json().catch(() => null);
    return v && typeof v === "object" && !Array.isArray(v) ? { v } : { estado: 502, error: NO_SE_PUDO };
  }
  const e = r ? await r.json().catch(() => null) : null;
  // P0001: una regla que frena a propósito («ya la enviaste a revisión»). Se le dice tal cual.
  if (e?.code === "P0001" && typeof e.message === "string" && e.message) return { estado: estadoDelFreno(e.message), error: e.message };
  // La base todavía no tiene la 530.
  if (e?.code === "PGRST202" || e?.code === "42883") return { estado: 404, error: "Todavía no se puede llenar la planilla por acá. Avisale a quien te mandó el enlace.", sinLa530: true };
  return { estado: 502, error: NO_SE_PUDO };
}

/** Le avisa por correo a quien le quedó la tarea de revisarla. Si no sale, la planilla quedó entregada igual. */
async function avisarLaEntrega(c, acceso, v) {
  try {
    const tareas = enteros(v?.tareas);
    if (!tareas.length) return;
    const quienes = enteros((await filasDe(await c.base(`tasks?id=in.(${tareas.join(",")})&select=assignee_id`))).map(t => t.assignee_id));
    if (!quienes.length) return;
    const usuarios = await filasDe(await c.base(`usuarios?id=in.(${quienes.join(",")})&select=email,activo`));
    const para = [...new Set(usuarios.filter(u => u?.email && u.activo !== false).map(u => String(u.email).trim().toLowerCase()))];
    if (!para.length) return;
    const [proyecto] = await filasDe(await c.base(`leads?id=eq.${Number(acceso.lead_id)}&select=nombre`));
    const p = v.d?.planilla || {}, k = v.d?.contrato || {};
    const firma = [acceso.nombre, acceso.empresa].map(t => String(t || "").trim()).filter(Boolean).join(" · ");
    const contrato = [k.codigo, k.objeto].map(t => String(t || "").trim()).filter(Boolean).join(" · ");
    await c.correo({
      to: para,
      subject: `${proyecto?.nombre || "Liquidaciones"} · ${k.proveedor_nombre || firma} llenó la planilla de liquidación N° ${p.numero}`,
      html: plantilla({ titulo: "Liquidaciones", subtitulo: proyecto?.nombre,
        cuerpo: `<p style="margin:0 0 10px"><strong>${esc(firma)}</strong> llenó por su enlace la <strong>planilla de liquidación N° ${esc(String(p.numero ?? ""))}</strong>${contrato ? ` del contrato <strong>${esc(contrato)}</strong>` : ""} y la envió a revisión.</p>
          <p style="margin:0;color:#6B7280;font-size:12.5px">Está en FOREMAN, en Liquidaciones. Revisá las cantidades y enviala a aprobación, o devolvésela con una nota.</p>`,
        pie: "Correo automático de FOREMAN · HCA Studio." }),
    });
  } catch { /* el correo es un aviso de más: la tarea ya quedó */ }
}

/**
 * Lo que el proveedor hace con su planilla. La llave del enlace ya se comprobó.
 * @param con  lo que se usa de afuera (la base, el depósito, el correo): solo para probarlo
 */
export default async function llenarLaPlanilla(req, res, acceso, con = {}) {
  const c = { ...DE_VERDAD, ...con };
  const cuerpo = req.body || {};
  const que = cuerpo.que;
  const corta = (estado, error, mas = {}) => res.status(estado).json({ error, ...mas });
  const noEsta = () => corta(404, NO_ES_SUYA);
  if (!ES_DE_LLENAR(que) || !(Number(acceso?.id) > 0)) return corta(400, "No sé hacer eso.");

  if (que === "liq-llenar-lista") return res.status(200).json({ liquidaciones: await c.lista(acceso, c.base) });

  if (que === "liq-llenar-empezar") {
    const contrato = idLimpio(cuerpo.contratoId);
    if (!contrato) return corta(404, "Ese contrato no está entre los tuyos.");
    const r = await llamar(c.base, "liq_externo_empezar", { p_acceso: Number(acceso.id), p_contrato: contrato });
    if (r.error) return corta(r.estado, r.error);
    const sale = loQueLlena(r.v);
    return sale ? res.status(200).json({ planilla: sale, topeMb: await c.tope() }) : noEsta();
  }

  // De acá en más todo es sobre UNA planilla.
  const planilla = idLimpio(cuerpo.planillaId);
  if (!planilla) return noEsta();
  const de = { p_acceso: Number(acceso.id), p_planilla: planilla };
  // Una planilla ajena y una que no existe contestan lo mismo.
  const frena = r => (r.estado === 404 && !r.sinLa530 ? noEsta() : corta(r.estado, r.error));
  const ver = () => llamar(c.base, "liq_externo_ver", de);
  const guardar = async (funcion, mas = {}, despues = null) => {
    const r = await llamar(c.base, funcion, { ...de, ...mas });
    if (r.error) return frena(r);
    const sale = loQueLlena(r.v);
    if (!sale) return noEsta();
    if (despues) await despues(r.v);
    return res.status(200).json({ planilla: sale });
  };
  // Los archivos que la base dejó de anotar se sacan del depósito. Solo los de la carpeta de este enlace.
  const sacarLosQuitados = async v => {
    if (!esCarpetaDeEsteEnlace(v.carpeta, acceso, planilla)) return;
    for (const ruta of (Array.isArray(v.quitados) ? v.quitados : [])) {
      if (!esRutaDeEsaCarpeta(ruta, v.carpeta)) continue;
      try { await c.sacar(ruta); } catch { /* queda en el depósito: no frena a nadie */ }
    }
  };

  if (que === "liq-llenar-ver") {
    const r = await ver();
    if (r.error) return frena(r);
    // Sin permiso de llenar, de un borrador no sale ningún número.
    if (r.v.llena !== true) return corta(403, SOLO_MIRA);
    const sale = loQueLlena(r.v);
    if (!sale) return noEsta();
    if (sale.planilla.estado !== "borrador") return corta(409, "Esa planilla ya pasó a aprobación: ya no se llena.", { yaPaso: true });
    return res.status(200).json({ planilla: sale, topeMb: await c.tope() });
  }

  if (que === "liq-llenar-periodo") {
    const desde = fechaLimpia(cuerpo.desde), hasta = fechaLimpia(cuerpo.hasta);
    if (desde === undefined || hasta === undefined) return corta(400, "Esa fecha no se entiende: revisala.");
    return guardar("liq_externo_periodo", { p_desde: desde, p_hasta: hasta });
  }

  if (que === "liq-llenar-actividades") {
    if (typeof cuerpo.texto !== "string") return corta(400, "Falta el texto.");
    return guardar("liq_externo_actividades", { p_texto: texto(cuerpo.texto, 4000) });
  }

  if (que === "liq-llenar-cantidad") {
    const rubro = idLimpio(cuerpo.rubroId), cuanto = numeroLimpio(cuerpo.cantidad);
    if (!rubro) return corta(404, "Ese renglón no es de este contrato.");
    if (cuanto === undefined) return corta(400, "Esa cantidad no es un número que se pueda guardar: revisala.");
    return guardar("liq_externo_cantidad", { p_rubro: rubro, p_cantidad: cuanto });
  }

  if (que === "liq-llenar-adicional") {
    const linea = cuerpo.lineaId == null ? null : idLimpio(cuerpo.lineaId);
    if (cuerpo.lineaId != null && !linea) return corta(404, "Ese trabajo adicional no es de esta planilla.");
    const cuanto = cuerpo.cantidad == null ? 0 : numeroLimpio(cuerpo.cantidad), precio = cuerpo.precio == null ? 0 : numeroLimpio(cuerpo.precio);
    if (cuanto === undefined || precio === undefined) return corta(400, "La cantidad o el precio no es un número que se pueda guardar: revisalo.");
    return guardar("liq_externo_adicional", { p_linea: linea, p_descripcion: texto(cuerpo.descripcion, 300), p_unidad: texto(cuerpo.unidad, 20), p_cantidad: cuanto, p_precio: precio });
  }

  if (que === "liq-llenar-adicional-quitar") {
    const linea = idLimpio(cuerpo.lineaId);
    if (!linea) return corta(404, "Ese trabajo adicional no es de esta planilla.");
    return guardar("liq_externo_adicional_quitar", { p_linea: linea }, sacarLosQuitados);
  }

  if (que === "liq-llenar-archivo-quitar") {
    const archivo = idLimpio(cuerpo.archivoId);
    if (!archivo) return corta(404, "Ese archivo no es de los que subiste.");
    return guardar("liq_externo_archivo_quitar", { p_archivo: archivo }, sacarLosQuitados);
  }

  if (que === "liq-llenar-enviar") return guardar("liq_externo_entregar", {}, v => avisarLaEntrega(c, acceso, v));

  // ── Sus archivos: lo que sigue necesita saber en qué está la planilla ──
  const r = await ver();
  if (r.error) return frena(r);
  const v = r.v, sale = loQueLlena(v);
  if (!sale || !esCarpetaDeEsteEnlace(v.carpeta, acceso, planilla)) return noEsta();
  const suyos = (Array.isArray(v.mios) ? v.mios : []).filter(a => esRutaDeEsaCarpeta(a?.ruta, v.carpeta));

  if (que === "liq-llenar-archivo") {
    const archivo = suyos.find(a => Number(a.id) === idLimpio(cuerpo.archivoId));
    const url = archivo ? await c.firmar(archivo.ruta, 300) : "";
    if (!url) return corta(404, "No se encontró el archivo. Avisale a quien te mandó el enlace.");
    return res.status(200).json({ url, nombre: archivo.nombre || "" });
  }

  // Subir es cambiarla: si ya no es suya para cambiar, ni se da el permiso.
  if (!sale.editable) {
    if (sale.planilla.estado !== "borrador") return corta(409, "Esa planilla ya pasó a aprobación: ya no se cambia.");
    if (sale.entrega?.estado === "entregada") return corta(409, "Ya la enviaste a revisión: ya no se cambia. Si hay algo que corregir, te la devuelven con una nota.");
    return corta(403, SOLO_MIRA);
  }

  if (que === "liq-llenar-subir-permiso") {
    const nombre = texto(cuerpo.nombre, 200), tamano = Number(cuerpo.tamano) || 0;
    const noEntra = porQueNoEntraElArchivo({ nombre, tamano }, await c.tope());
    if (noEntra) return corta(400, noEntra);
    if (suyos.length >= ARCHIVOS_POR_PLANILLA) return corta(429, "Ya subiste muchos archivos en esta planilla. Quitá alguno antes de subir otro.");
    if (!(await c.hayEspacio(tamano))) return corta(507, "No hay espacio para recibir el archivo. Avisale a quien te mandó el enlace.");
    const ruta = rutaDelExterno(v.carpeta, nombre);
    const token = await c.permiso(ruta);
    if (!token) return corta(502, "FOREMAN no pudo preparar la subida. Probá de nuevo.");
    return res.status(200).json({ ruta, token });
  }

  if (que === "liq-llenar-subir-listo") {
    // La ruta tiene que ser de su carpeta, y el archivo tiene que estar.
    const ruta = cuerpo.ruta;
    if (!esRutaDeEsaCarpeta(ruta, v.carpeta)) return corta(400, "Ese archivo no es de este enlace.");
    const nombre = texto(cuerpo.nombre, 200);
    if (!nombre) return corta(400, "Falta el nombre del archivo.");
    const linea = cuerpo.lineaId == null ? null : idLimpio(cuerpo.lineaId), rubro = cuerpo.rubroId == null ? null : idLimpio(cuerpo.rubroId);
    if ((cuerpo.lineaId != null && !linea) || (cuerpo.rubroId != null && !rubro)) return corta(404, "Ese renglón no es de esta planilla.");
    if (!suyos.some(a => a.ruta === ruta)) {   // si ya estaba anotado, se tocó dos veces: la base contesta sin repetirlo
      if (!(await c.firmar(ruta, 60))) return corta(400, "El archivo no terminó de subir. Probá de nuevo.");
      // Lo que dijo que iba a subir no alcanza: se mira lo que quedó de verdad. Lo que pesa de más, se saca.
      const quedo = await c.loQueQuedo(ruta);
      const topeMb = await c.tope();
      if (quedo && Number.isFinite(quedo.bytes) && quedo.bytes > topeMb * MB) {
        try { await c.sacar(ruta); } catch { /* no frena */ }
        return corta(400, `El archivo pesa ${(quedo.bytes / MB).toFixed(1).replace(".", ",")} MB y el tope es ${topeMb} MB.`);
      }
    }
    return guardar("liq_externo_archivo", { p_ruta: ruta, p_nombre: nombre, p_linea: linea, p_rubro: rubro });
  }

  return corta(400, "No sé hacer eso.");
}
