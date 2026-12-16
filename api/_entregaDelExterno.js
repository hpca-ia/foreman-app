// LA LISTA DE ENTREGA (EL PUNCH LIST), PARA UN EXTERNO, POR SU ENLACE.
// Entra por api/documentos.js?hace=externo, con la misma llave de sus documentos.
//
// Hernán, 16/12/2026: «El punch list llega a todos los responsables mediante un
// link, así todos tienen la misma info hecha en el recorrido?». Eligió la «A»:
// cada responsable ve la lista ENTERA, con lo suyo arriba. Y el 9/12 había
// aprobado que el contratista suba la foto de cómo quedó y marque lo suyo como
// resuelto, y que el equipo lo verifique.
//
// DE QUIÉN ES CADA PUNTO. No hay una tabla que lo diga: un punto es de un
// externo cuando lo que quedó escrito en «O un contratista, por su nombre» es
// su nombre o el de su empresa (sin mirar tildes, mayúsculas ni signos). Así
// lo que se anota caminando la obra, con el nombre a mano, ya queda a su cargo.
//
// QUÉ LISTAS VE: las de tipo «Entrega» de su proyecto donde tiene al menos un
// punto que no esté anulado. De esa lista ve lo suyo, siempre; y de los demás,
// lo que ve el cliente y no está anulado: lo que el equipo dejó solo para
// adentro no sale por ningún enlace.
//
// QUÉ PUEDE HACER, y solo en lo suyo: subir fotos de cómo quedó y marcarlo
// «resuelto». No verifica, no anula, no cambia nada de los demás. Lo que
// contestó el cliente lo lee solo en sus puntos.
//
// POST { llave, que: "entregas" }                                         → { entregas }
// POST { llave, que: "punto-foto-permiso", observacionId, nombre, tamano } → { ruta, token }
// POST { llave, que: "punto-foto-lista", observacionId, ruta }             → { ok, foto }
// POST { llave, que: "punto-resuelto", observacionId, nota }               → { ok }
//
// La llave ya la comprobó _externo.js (existe, no venció, no se desactivó).
// La foto no pasa por acá —Vercel no deja recibir más de 4,5 MB—: sube directo
// al depósito con un permiso de un solo uso para una ruta que eligió el servidor.

import { rest, deposito, SUPABASE_URL } from "./_supabase.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const DEPOSITO = "task-files";
const MB = 1024 * 1024;
const TOPE_DE_LA_FOTO_MB = 20;
const FOTOS_POR_PUNTO = 10;
const ES_FOTO = /\.(jpe?g|png|webp|heic|heif)$/i;
const LARGO_DE_LA_NOTA = 1000;

/** El tipo de recorrido que es una lista de entrega (src/…/entrega/listaDeEntrega.js → ENTREGA). */
export const ENTREGA = "entrega";

/** Lo que este archivo sabe hacer: _externo.js le pasa esos pedidos sin cargar los documentos. */
export const ES_DE_LA_ENTREGA = que => ["entregas", "punto-foto-permiso", "punto-foto-lista", "punto-resuelto"].includes(que);

const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/**
 * Un nombre, como se compara: sin tildes, sin mayúsculas, sin espacios ni
 * signos. «Carpintería Ruiz S.A.» y «carpinteria ruiz sa» son el mismo.
 * (La misma regla, copiada, está en src/…/entrega/responsablesDeEntrega.js:
 * si cambia una, cambia la otra. Una prueba las compara.)
 */
export const nombreLlano = t => sinTildes(t).toLowerCase().replace(/[^a-z0-9]+/g, "");

/** ¿Lo escrito en la observación nombra a este externo? Por su nombre, por su empresa o por los dos juntos. */
export function nombraA(texto, acceso) {
  const t = nombreLlano(texto);
  if (t.length < 2 || !acceso) return false;
  const n = nombreLlano(acceso.nombre), e = nombreLlano(acceso.empresa);
  return t === n || (!!e && (t === e || t === n + e || t === e + n));
}

/** El número de cada punto en su lista: en el orden en que se anotó (como en la pantalla y en el PDF). */
export function numerosDe(observaciones = []) {
  const enOrden = (Array.isArray(observaciones) ? observaciones : []).filter(o => o && o.id != null).sort((a, b) => Number(a.id) - Number(b.id));
  return Object.fromEntries(enOrden.map((o, i) => [o.id, i + 1]));
}

const leFalta = o => o.estado !== "verificada" && o.estado !== "anulada";
/** Mientras no esté verificado ni anulado, puede sumarle fotos de cómo quedó. */
export const puedeSubirFoto = o => !!o && ["abierta", "en_proceso", "resuelta"].includes(o.estado);
/** Lo marca resuelto una vez: después lo verifica —o lo devuelve— el equipo. */
export const puedeMarcar = o => !!o && ["abierta", "en_proceso"].includes(o.estado);

/** Quiénes arreglan un punto: los del equipo y, si hay, el contratista escrito a mano. Sin repetir. */
function quienesLoArreglan(o, responsables = []) {
  const prolijo = t => String(t || "").replace(/\s+/g, " ").trim();
  const delEquipo = responsables.filter(r => r && String(r.observacion_id) === String(o.id)).map(r => prolijo(r.nombre)).filter(Boolean);
  const nombres = delEquipo.length ? delEquipo : [prolijo(o.responsable_nombre)];
  const vistos = new Set();
  return [...nombres, prolijo(o.responsable_externo)].filter(n => {
    const clave = nombreLlano(n);
    if (!n || vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

/** Los puntos que salen por el enlace de este externo, de las observaciones de UNA lista. */
export function puntosQueSalen(acceso, deLaLista = []) {
  const suyos = deLaLista.filter(o => nombraA(o.responsable_externo, acceso));
  const ids = new Set(suyos.map(o => o.id));
  return { suyos, salen: deLaLista.filter(o => ids.has(o.id) || (o.visible_cliente === true && o.estado !== "anulada")) };
}

// En qué orden van los suyos: primero lo que tiene que hacer, al final lo anulado.
const ORDEN_DE_LO_SUYO = { abierta: 0, en_proceso: 0, resuelta: 1, verificada: 2, anulada: 3 };

/**
 * Lo que ve el externo de las listas de entrega, armado. Sin red: para probarlo.
 * Ni rutas de archivo, ni quién anotó qué, ni lo que es solo para adentro.
 *
 * @param recorridos     los del proyecto: [{ id, fecha, tipo, cerrada_at }]
 * @param observaciones  las de esos recorridos, TODAS (también las anuladas: llevan número)
 * @param fotos          [{ id, observacion_id, momento, storage_path }]
 * @param responsables   los del equipo: [{ observacion_id, nombre }]
 * @param firmadas       { [storage_path]: enlace temporal }
 */
export function listasQueVe({ acceso, recorridos = [], observaciones = [], fotos = [], responsables = [], firmadas = {}, hoy = "" }) {
  const fotosDe = (o, momento) => fotos.filter(f => f && String(f.observacion_id) === String(o.id) && f.momento === momento && firmadas[f.storage_path])
    .map(f => ({ id: f.id, url: firmadas[f.storage_path] }));
  return (Array.isArray(recorridos) ? recorridos : []).filter(r => r && r.tipo === ENTREGA).map(r => {
    const deLaLista = observaciones.filter(o => o && String(o.recorrida_id) === String(r.id));
    const { suyos, salen } = puntosQueSalen(acceso, deLaLista);
    if (!suyos.some(o => o.estado !== "anulada")) return null;
    const numeros = numerosDe(deLaLista);
    const esSuyo = new Set(suyos.map(o => o.id));
    const punto = o => {
      const mio = esSuyo.has(o.id);
      const despues = fotosDe(o, "solucion");
      return {
        id: o.id, numero: numeros[o.id], mio, titulo: o.titulo || "", detalle: o.detalle || "", ubicacion: o.ubicacion || "",
        estado: o.estado, urgente: o.prioridad === "urgente" && leFalta(o), limite: o.fecha_limite || null,
        vencido: !!o.fecha_limite && !!hoy && String(o.fecha_limite).slice(0, 10) < hoy && ["abierta", "en_proceso"].includes(o.estado),
        quienes: quienesLoArreglan(o, responsables), antes: fotosDe(o, "problema"), despues,
        // Lo que sigue, solo en lo suyo.
        ...(mio ? {
          puedeSubir: puedeSubirFoto(o), puedeMarcar: puedeMarcar(o), faltaLaFoto: puedeMarcar(o) && !despues.length,
          resueltaEl: o.resuelta_at || null, resueltaPor: o.resuelta_nombre || "", verificadaEl: o.verificada_at || null,
          cliente: o.cliente_visto_at ? { conforme: !!o.cliente_conforme, nota: o.cliente_nota || "" } : null,
        } : {}),
      };
    };
    const vivos = salen.filter(o => o.estado !== "anulada");
    const misVivos = suyos.filter(o => o.estado !== "anulada");
    const porNumero = (a, b) => numeros[a.id] - numeros[b.id];
    return {
      id: r.id, fecha: r.fecha, cerrada: !!r.cerrada_at,
      total: vivos.length, faltan: vivos.filter(leFalta).length,
      mios: misVivos.length, meFaltan: misVivos.filter(leFalta).length, porHacer: misVivos.filter(puedeMarcar).length,
      puntos: [
        ...[...suyos].sort((a, b) => (ORDEN_DE_LO_SUYO[a.estado] ?? 0) - (ORDEN_DE_LO_SUYO[b.estado] ?? 0) || porNumero(a, b)),
        ...salen.filter(o => !esSuyo.has(o.id)).sort(porNumero),
      ].map(punto),
    };
  }).filter(Boolean).sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")) || Number(b.id) - Number(a.id));
}

/** Dónde sube un externo la foto de cómo quedó: en la carpeta de esa observación. La ruta la arma el servidor. */
export function rutaDeLaFoto(observacionId, accesoId, nombre, ahora = Date.now()) {
  const limpio = sinTildes(nombre).replace(/[^\w.-]/g, "_").replace(/^\.+/, "").slice(-60) || "foto.jpg";
  return `obs-${Number(observacionId)}/solucion-${ahora}-x${Number(accesoId)}-${limpio}`;
}

/** ¿Esta ruta es la de una foto que este enlace subió para ESE punto? Lo que avisa que subió tiene que ser suyo. */
export const esFotoDeEsteAcceso = (ruta, acceso, observacionId) =>
  typeof ruta === "string" && !ruta.includes("..") && Number(observacionId) > 0 && Number(acceso?.id) > 0
  && new RegExp(`^obs-${Number(observacionId)}/solucion-\\d{10,}-x${Number(acceso.id)}-[\\w.-]{1,60}$`).test(ruta);

/** Por qué no se recibe esa foto, o "" si se recibe. */
export function porQueNoEntraLaFoto({ nombre, tamano }) {
  if (!String(nombre || "").trim() || !(Number(tamano) > 0)) return "Falta la foto.";
  if (!ES_FOTO.test(String(nombre))) return "Tiene que ser una foto (JPG, PNG, HEIC o WEBP).";
  if (Number(tamano) > TOPE_DE_LA_FOTO_MB * MB) return `La foto pesa ${(Number(tamano) / MB).toFixed(1).replace(".", ",")} MB y el tope es ${TOPE_DE_LA_FOTO_MB} MB.`;
  return "";
}

/** Cómo firma el externo lo que hace: su nombre y su empresa. */
export const firmaDe = acceso => [acceso?.nombre, acceso?.empresa].map(t => String(t || "").trim()).filter(Boolean).join(" · ");

// ── Con la base ──────────────────────────────────────────────────────────────

const enLista = ids => `in.(${ids.join(",")})`;
const hoyEnEcuador = (ahora = new Date()) => new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

/** Enlaces temporales a archivos del depósito: { [ruta]: enlace }. */
async function firmar(rutas, segundos) {
  const limpias = [...new Set(rutas.filter(Boolean))];
  if (!limpias.length) return {};
  const r = await deposito(`object/sign/${DEPOSITO}`, { method: "POST", body: JSON.stringify({ expiresIn: segundos, paths: limpias }) });
  const data = r.ok ? await r.json().catch(() => []) : [];
  return Object.fromEntries((Array.isArray(data) ? data : []).filter(x => x?.signedURL).map(x => [x.path, `${SUPABASE_URL}/storage/v1${x.signedURL}`]));
}

/** Las listas de entrega del proyecto de este enlace y sus observaciones. Si no figura en ninguna, nada. */
async function cargar(acceso) {
  const vacio = { recorridos: [], observaciones: [] };
  const recorridos = await json(await rest(`obra_recorridas?lead_id=eq.${acceso.lead_id}&tipo=eq.${ENTREGA}&select=id,fecha,tipo,cerrada_at&order=fecha.desc`));
  if (!recorridos.length) return vacio;
  const observaciones = await json(await rest(`obra_observaciones?lead_id=eq.${acceso.lead_id}&recorrida_id=${enLista(recorridos.map(r => r.id))}`
    + "&select=id,recorrida_id,titulo,detalle,ubicacion,estado,prioridad,fecha_limite,responsable_nombre,responsable_externo,visible_cliente,"
    + "resuelta_at,resuelta_nombre,verificada_at,cliente_visto_at,cliente_conforme,cliente_nota&order=id"));
  return observaciones.some(o => nombraA(o.responsable_externo, acceso)) ? { recorridos, observaciones } : vacio;
}

/** Lo que ve este externo de las listas de entrega: lo que va en su página. */
export async function entregasDelExterno(acceso, todo = null) {
  const { recorridos, observaciones } = todo || await cargar(acceso);
  if (!recorridos.length) return [];
  // Las fotos y los responsables, solo de lo que le sale.
  const ids = recorridos.flatMap(r => puntosQueSalen(acceso, observaciones.filter(o => String(o.recorrida_id) === String(r.id))).salen.map(o => o.id));
  if (!ids.length) return [];
  const [fotos, responsables] = await Promise.all([
    json(await rest(`observacion_fotos?observacion_id=${enLista(ids)}&select=id,observacion_id,momento,storage_path&order=id`)),
    json(await rest(`observacion_responsables?observacion_id=${enLista(ids)}&select=observacion_id,nombre`)),
  ]);
  const firmadas = await firmar(fotos.map(f => f.storage_path), 4 * 3600);
  return listasQueVe({ acceso, recorridos, observaciones, fotos, responsables, firmadas, hoy: hoyEnEcuador() });
}

export default async function entregaDelExterno(req, res, acceso) {
  const { que } = req.body || {};
  const todo = await cargar(acceso);
  if (que === "entregas") return res.status(200).json({ entregas: await entregasDelExterno(acceso, todo) });

  // De acá en más todo es sobre UN punto, y tiene que ser de los suyos: de una
  // lista de entrega de su proyecto y con su nombre.
  const id = Number(req.body?.observacionId);
  const punto = todo.observaciones.find(o => o.id === id && nombraA(o.responsable_externo, acceso));
  if (!punto) return res.status(404).json({ error: "Ese punto no está entre los tuyos." });
  const firma = firmaDe(acceso);

  if (que === "punto-foto-permiso" || que === "punto-foto-lista") {
    if (!puedeSubirFoto(punto)) return res.status(409).json({ error: punto.estado === "verificada" ? "Ese punto ya está verificado: no hace falta otra foto." : "Ese punto ya no recibe fotos." });

    if (que === "punto-foto-permiso") {
      const nombre = String(req.body?.nombre || "").trim().slice(0, 200);
      const noEntra = porQueNoEntraLaFoto({ nombre, tamano: req.body?.tamano });
      if (noEntra) return res.status(400).json({ error: noEntra });
      const yaTiene = await json(await rest(`observacion_fotos?observacion_id=eq.${punto.id}&momento=eq.solucion&select=id`));
      if (yaTiene.length >= FOTOS_POR_PUNTO) return res.status(429).json({ error: `Ese punto ya tiene ${FOTOS_POR_PUNTO} fotos de cómo quedó.` });
      const ruta = rutaDeLaFoto(punto.id, acceso.id, nombre);
      const r = await deposito(`object/upload/sign/${DEPOSITO}/${ruta.split("/").map(encodeURIComponent).join("/")}`, { method: "POST", body: "{}" });
      const permiso = r.ok ? await r.json().catch(() => null) : null;
      let token = "";
      try { token = new URL(permiso?.url || "", "https://x").searchParams.get("token") || ""; } catch { /* sin permiso */ }
      if (!token) return res.status(502).json({ error: "FOREMAN no pudo preparar la subida. Probá de nuevo." });
      return res.status(200).json({ ruta, token });
    }

    // «punto-foto-lista»: la ruta tiene que ser la que se le dio para ESE punto, y la foto tiene que estar.
    const ruta = req.body?.ruta;
    if (!esFotoDeEsteAcceso(ruta, acceso, punto.id)) return res.status(400).json({ error: "Esa foto no es de este punto." });
    const firmada = Object.values(await firmar([ruta], 4 * 3600))[0];
    if (!firmada) return res.status(400).json({ error: "La foto no terminó de subir. Probá de nuevo." });
    const [ya] = await json(await rest(`observacion_fotos?storage_path=eq.${encodeURIComponent(ruta)}&select=id`));
    if (ya) return res.status(200).json({ ok: true, foto: { id: ya.id, url: firmada } });   // se tocó dos veces
    const r = await rest("observacion_fotos", { method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ observacion_id: punto.id, momento: "solucion", storage_path: ruta, autor_id: null, autor_nombre: firma }) });
    if (!r.ok) return res.status(502).json({ error: "La foto subió, pero no se pudo anotar. Probá de nuevo." });
    const [fila] = await r.json().catch(() => [{}]);
    return res.status(200).json({ ok: true, foto: { id: fila?.id, url: firmada } });
  }

  if (que === "punto-resuelto") {
    if (!puedeMarcar(punto)) return res.status(409).json({ error: punto.estado === "resuelta" ? "Ese punto ya está marcado como resuelto: falta que el equipo lo verifique." : "Ese punto ya no se puede marcar." });
    // «Ya lo arreglé» sin foto es una promesa: con foto es un hecho que el equipo va a verificar.
    const conFoto = await json(await rest(`observacion_fotos?observacion_id=eq.${punto.id}&momento=eq.solucion&select=id&limit=1`));
    if (!conFoto.length) return res.status(400).json({ error: "Subí primero la foto de cómo quedó." });
    const nota = String(req.body?.nota || "").trim().slice(0, LARGO_DE_LA_NOTA) || null;
    const cuando = new Date().toISOString();
    // El filtro por estado va también en la base: si el equipo lo cambió mientras tanto, no se pisa.
    const r = await rest(`obra_observaciones?id=eq.${punto.id}&lead_id=eq.${acceso.lead_id}&estado=in.(abierta,en_proceso)`, { method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ estado: "resuelta", resuelta_at: cuando, resuelta_por: null, resuelta_nombre: firma, ...(nota ? { cierre_nota: nota } : {}), updated_at: cuando }) });
    if (!(await json(r)).length) return res.status(409).json({ error: "Ese punto cambió mientras tanto. Volvé a abrir la lista." });
    // Queda en lo que se conversa de la observación: el equipo ve quién lo marcó y qué dijo.
    await rest("observacion_notas", { method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ observacion_id: punto.id, texto: `Lo marcó resuelto desde su enlace.${nota ? ` «${nota}»` : ""} Falta verificarlo.`, autor_id: null, autor_nombre: firma, de_cliente: false }) });
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: "No sé hacer eso." });
}
