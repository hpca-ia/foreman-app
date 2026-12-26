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
//
// LO QUE SE SUBE TIENE TOPE. Cada permiso deja subir un archivo, se anote
// después o no: por eso los permisos se cuentan (migración 518) y no se dan sin
// fin. Y al anotar la foto se mira lo que quedó de verdad en el depósito, no lo
// que el pedido dijo que iba a subir: si no es una foto o pesa de más, se saca.
//
// SI EL EQUIPO DEVUELVE UN PUNTO («No quedó bien»), la foto de antes ya no
// alcanza para volver a marcarlo: hace falta una nueva, y se le dice por qué
// se lo devolvieron.

import { rest, deposito, SUPABASE_URL, llaveSecreta } from "./_supabase.js";
import { acuerdosDe, horariosDe, realizadosDe, realizadoDe, enEsperaDe } from "./_acuerdosDeEntrega.js";
import { estadoDelPunto, vistosBuenos, leFaltaAlPunto, estaPorResolver, esperaElVistoBueno, esUrgente, estaAtrasada, queLeFaltaDice, motivoDeLaCancelacion } from "./_estadosDelPunto.js";

const json = async r => (r.ok ? (await r.json().catch(() => [])) || [] : []);
const DEPOSITO = "task-files";
const MB = 1024 * 1024;
const TOPE_DE_LA_FOTO_MB = 20;
const FOTOS_POR_PUNTO = 10;
// Cuántos permisos de subida se dan en un día, por punto y por enlace (migración 518).
const PERMISOS_POR_PUNTO_AL_DIA = 20;
const PERMISOS_POR_ENLACE_AL_DIA = 300;
// PostgREST corta en 1.000 filas sin avisar: lo que puede pasar de ahí se pide por tandas.
const TANDA = 1000;
const ES_FOTO = /\.(jpe?g|png|webp|heic|heif)$/i;
// El tipo con que el depósito guardó el archivo: los de esas mismas fotos, y ningún otro «image/» (un SVG es un dibujo que puede traer un programa adentro).
const TIPO_DE_FOTO = /^image\/(jpe?g|pjpeg|png|webp|heic|heif)(-sequence)?$/;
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

// A un punto le falta CERRARSE mientras no esté cerrado ni cancelado: los cinco estados son los de _estadosDelPunto.js.
const leFalta = leFaltaAlPunto;
/** Mientras no tenga el visto bueno del equipo ni esté cancelado, puede sumarle fotos de cómo quedó. */
export const puedeSubirFoto = o => !!o && ["abierta", "en_proceso", "resuelta"].includes(o.estado);
/** Lo marca terminado una vez: después el equipo le da el visto bueno, o se lo devuelve. */
export const puedeMarcar = o => !!o && ["abierta", "en_proceso"].includes(o.estado);

/**
 * Con qué empieza lo que anota FOREMAN cuando el equipo devuelve un punto
 * (src/modules/observaciones/observaciones.js → reabrir). Una prueba mira que
 * sigan diciendo lo mismo.
 */
export const SE_DEVOLVIO = "Se revisó y no quedó bien";

const milisegundos = t => { const n = Date.parse(t); return Number.isFinite(n) ? n : null; };

/** La última vez que el equipo devolvió cada punto, de lo que se conversó: { [observacion_id]: { el, motivo } }. */
export function devolucionesDe(notas = []) {
  const salida = {};
  for (const n of Array.isArray(notas) ? notas : []) {
    const texto = String(n?.texto || "");
    if (n?.de_cliente === true || !texto.startsWith(SE_DEVOLVIO)) continue;
    const antes = salida[n.observacion_id];
    if (antes && (milisegundos(antes.el) ?? 0) >= (milisegundos(n.created_at) ?? 0)) continue;
    salida[n.observacion_id] = { el: n.created_at || null, motivo: texto.slice(SE_DEVOLVIO.length).replace(/^[\s:.]+/, "").trim() };
  }
  return salida;
}

/**
 * ¿Tiene una foto de cómo quedó que sirva para marcarlo? Si el equipo se lo
 * devolvió, tiene que ser de después: la de antes ya la vieron y no alcanzó.
 */
export function tieneFotoQueSirve(o, fotos = [], devuelto = null) {
  const desde = milisegundos(devuelto?.el);
  return fotos.some(f => f && String(f.observacion_id) === String(o.id) && f.momento === "solucion" && (desde == null || (milisegundos(f.created_at) ?? 0) > desde));
}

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

/**
 * Lo que ve el externo de las listas de entrega, armado. Sin red: para probarlo.
 * Ni quién anotó qué, ni lo que es solo para adentro. De cada foto sale solo su
 * enlace temporal (que, por cómo los arma el depósito, lleva adentro la carpeta
 * y el nombre del archivo; no es una llave).
 *
 * @param recorridos     los del proyecto: [{ id, fecha, tipo, cerrada_at }]
 * @param observaciones  las de esos recorridos, TODAS (también las anuladas: llevan número)
 * @param fotos          [{ id, observacion_id, momento, storage_path, created_at }]
 * @param responsables   los del equipo: [{ observacion_id, nombre }]
 * @param firmadas       { [storage_path]: enlace temporal }
 * @param devueltas      { [observacion_id]: { el, motivo } }: devolucionesDe(lo conversado en SUS puntos)
 * @param acuerdos       { [observacion_id]: texto }: lo que se quedó con el cliente sobre cada punto (migración 520)
 * @param horarios       { [observacion_id]: { hora_ingreso, hora_salida } }: a qué hora ingresa y sale quien hace el trabajo (521)
 * @param realizados     { [observacion_id]: { realizacion_fecha, realizacion_hora, culmino_fecha, culmino_hora } }: lo escrito a mano de cuándo se hizo y cuándo culminó (523)
 * @param enEspera       { [observacion_id]: true }: los que alguien puso en espera de confirmación (526)
 */
export function listasQueVe({ acceso, recorridos = [], observaciones = [], fotos = [], responsables = [], firmadas = {}, devueltas = {}, acuerdos = {}, horarios = {}, realizados = {}, enEspera = {}, hoy = "" }) {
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
      // Solo mientras lo tiene que arreglar: si el equipo se lo devolvió, cuándo y por qué.
      const devuelto = mio && puedeMarcar(o) ? devueltas[o.id] || null : null;
      // Lo del punto de lo que sale su estado: el horario, si alguien lo puso en espera de confirmación y, para saber
      // si está atrasado, la terminación que se haya escrito.
      const delPunto = { ...(horarios[o.id] || {}), espera_confirmacion: enEspera[o.id] === true, culmino_fecha: realizadoDe(realizados, o.id).culmino_fecha };
      return {
        id: o.id, numero: numeros[o.id], mio, titulo: o.titulo || "", detalle: o.detalle || "", ubicacion: o.ubicacion || "",
        acuerdo: acuerdos[o.id] || "",
        hora_ingreso: horarios[o.id]?.hora_ingreso || "", hora_salida: horarios[o.id]?.hora_salida || "",
        // Cuándo se hizo y cuándo culminó: lo escrito a mano y, para lo que FOREMAN supone, el momento en que se marcó terminado.
        ...realizadoDe(realizados, o.id), resuelta_at: o.resuelta_at || null,
        // Cuál de los seis estados es (abierta, confirmar, ejecutando, terminada, cerrada, cancelada): el mismo que ve el equipo.
        estadoDelPunto: estadoDelPunto(o, delPunto),
        // URGENTE Y ATRASADO (Hernán, 26/12/2026): terminado, ni lo uno ni lo otro; atrasado, solo si se está ejecutando
        // o espera confirmación y ya pasó su día. La regla es la de la pantalla del equipo (_estadosDelPunto.js).
        estado: o.estado, urgente: esUrgente(o), limite: o.fecha_limite || null,
        vencido: estaAtrasada(o, delPunto, hoy || ""),
        quienes: quienesLoArreglan(o, responsables), antes: fotosDe(o, "problema"), despues,
        // Lo que sigue, solo en lo suyo.
        ...(mio ? {
          puedeSubir: puedeSubirFoto(o), puedeMarcar: puedeMarcar(o), faltaLaFoto: puedeMarcar(o) && !tieneFotoQueSirve(o, fotos, devuelto),
          ...(devuelto ? { devuelto: { el: devuelto.el, motivo: devuelto.motivo } } : {}),
          resueltaEl: o.resuelta_at || null, resueltaPor: o.resuelta_nombre || "", verificadaEl: o.verificada_at || null,
          // Qué visto bueno le falta, o por qué se canceló.
          queLeFalta: queLeFaltaDice(o, delPunto, "externo"), motivo: motivoDeLaCancelacion(o),
          // Lo que contestó el cliente, si todavía vale: lo de antes de que el punto se terminara de nuevo no cuenta.
          cliente: ["si", "no"].includes(vistosBuenos(o).cliente) ? { conforme: !!o.cliente_conforme, nota: o.cliente_nota || "" } : null,
        } : {}),
      };
    };
    const vivos = salen.filter(o => o.estado !== "anulada");
    const misVivos = suyos.filter(o => o.estado !== "anulada");
    const porNumero = (a, b) => numeros[a.id] - numeros[b.id];
    return {
      id: r.id, fecha: r.fecha, cerrada: !!r.cerrada_at,
      // Cómo se llama la lista («Opción A»): con una lista y su copia, las dos son del mismo día (migración 525).
      nombre: String(r.nota || "").replace(/\s+/g, " ").trim(),
      // LA CUENTA DE LA LISTA (Hernán, 25/12/2026): FALTA lo que nadie marcó terminado; lo terminado que no está
      // cerrado ESPERA EL VISTO BUENO. Es la misma cuenta de la pantalla del equipo y del correo.
      total: vivos.length, faltan: vivos.filter(estaPorResolver).length, esperan: vivos.filter(esperaElVistoBueno).length,
      mios: misVivos.length, meFaltan: misVivos.filter(leFalta).length, porHacer: misVivos.filter(puedeMarcar).length,
      // LOS SUYOS Y LOS DEMÁS, CADA GRUPO EN EL ORDEN DE SUS NÚMEROS (Hernán, 26/12/2026: «Poner el listado en el mismo
      // orden siempre, debería ser en su orden numérico»): terminar un punto no lo mueve de lugar.
      puntos: [...[...suyos].sort(porNumero), ...salen.filter(o => !esSuyo.has(o.id)).sort(porNumero)].map(punto),
    };
  }).filter(Boolean).sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")) || Number(b.id) - Number(a.id));
}

/** Dónde sube un externo la foto de cómo quedó: en la carpeta de esa observación. La ruta la arma el servidor. */
export function rutaDeLaFoto(observacionId, accesoId, nombre, ahora = Date.now()) {
  // Dos puntos seguidos («Captura… p. m..png») no pasan después la comprobación de la ruta: se deja uno.
  const limpio = sinTildes(nombre).replace(/[^\w.-]/g, "_").replace(/\.{2,}/g, ".").replace(/^\.+/, "").slice(-60) || "foto.jpg";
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

/**
 * Lo mismo, mirando lo que quedó de verdad en el depósito: lo que el pedido dijo
 * que iba a subir no alcanza. `tipo` es el que guardó el depósito; un teléfono
 * que no conoce el HEIC lo manda sin tipo, y por eso ese caso pasa por su nombre.
 * Lo que el depósito no informa no se rechaza.
 */
export function porQueNoQuedaLaFoto({ ruta, bytes, tipo }) {
  const noEsFoto = "Tiene que ser una foto (JPG, PNG, HEIC o WEBP).";
  if (!ES_FOTO.test(String(ruta || ""))) return noEsFoto;
  if (Number.isFinite(Number(bytes)) && Number(bytes) > TOPE_DE_LA_FOTO_MB * MB) return `La foto pesa ${(Number(bytes) / MB).toFixed(1).replace(".", ",")} MB y el tope es ${TOPE_DE_LA_FOTO_MB} MB.`;
  const t = String(tipo || "").toLowerCase().split(";")[0].trim();
  if (t && !TIPO_DE_FOTO.test(t) && !t.includes("octet-stream")) return noEsFoto;
  return "";
}

/** ¿Ya se dieron los permisos de subida de hoy? `dados`: los de este enlace en las últimas 24 horas, [{ observacion_id }]. */
export function yaSubioMucho(dados, observacionId) {
  const filas = Array.isArray(dados) ? dados : [];
  return filas.length >= PERMISOS_POR_ENLACE_AL_DIA || filas.filter(d => Number(d?.observacion_id) === Number(observacionId)).length >= PERMISOS_POR_PUNTO_AL_DIA;
}

/**
 * ¿A este pedido le toca su permiso? Se anota primero y se mira después en qué
 * lugar quedó entre los de hoy (`dados`, en el orden en que se anotaron): le
 * toca a los primeros 300 del enlace y, de ese punto, a los primeros 20. Así,
 * aunque lleguen muchos pedidos a la vez, no salen más permisos que el tope.
 */
export function leTocaElPermiso(dados, miId, observacionId) {
  const filas = Array.isArray(dados) ? dados : [];
  const esElMio = d => d?.id != null && String(d.id) === String(miId);
  const enElEnlace = filas.findIndex(esElMio);
  if (enElEnlace < 0 || enElEnlace >= PERMISOS_POR_ENLACE_AL_DIA) return false;
  const enElPunto = filas.filter(d => Number(d?.observacion_id) === Number(observacionId)).findIndex(esElMio);
  return enElPunto >= 0 && enElPunto < PERMISOS_POR_PUNTO_AL_DIA;
}

/** Cómo firma el externo lo que hace: su nombre y su empresa. */
export const firmaDe = acceso => [acceso?.nombre, acceso?.empresa].map(t => String(t || "").trim()).filter(Boolean).join(" · ");

// ── Con la base ──────────────────────────────────────────────────────────────

const enLista = ids => `in.(${ids.join(",")})`;
const hoyEnEcuador = (ahora = new Date()) => new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

/** Todas las filas de una consulta, de a 1.000. La consulta tiene que venir ordenada por algo que no se repita. */
async function todas(ruta) {
  const filas = [];
  for (let desde = 0; desde < 20 * TANDA; desde += TANDA) {
    const tanda = await json(await rest(`${ruta}&limit=${TANDA}&offset=${desde}`));
    filas.push(...tanda);
    if (tanda.length < TANDA) break;
  }
  return filas;
}

/** Lo mismo cuando se pide por una lista de ids: una lista muy larga no entra en la dirección, así que va de a 150. */
async function porIds(ids, armar) {
  const filas = [];
  for (let i = 0; i < ids.length; i += 150) filas.push(...await todas(armar(enLista(ids.slice(i, i + 150)))));
  return filas;
}

/** Enlaces temporales a archivos del depósito: { [ruta]: enlace }. */
async function firmar(rutas, segundos) {
  const limpias = [...new Set(rutas.filter(Boolean))];
  const salida = {};
  for (let i = 0; i < limpias.length; i += 200) {
    const r = await deposito(`object/sign/${DEPOSITO}`, { method: "POST", body: JSON.stringify({ expiresIn: segundos, paths: limpias.slice(i, i + 200) }) });
    const data = r.ok ? await r.json().catch(() => []) : [];
    for (const x of Array.isArray(data) ? data : []) if (x?.signedURL) salida[x.path] = `${SUPABASE_URL}/storage/v1${x.signedURL}`;
  }
  return salida;
}

// Mirar y sacar un archivo del depósito sin que una falla de eso dispare un
// aviso: es una comprobación de más, y si no se puede hacer no frena a nadie.
const alDeposito = (ruta, op = {}) => {
  const k = llaveSecreta();
  return fetch(`${SUPABASE_URL}/storage/v1/${ruta}`, { ...op, headers: { apikey: k, ...(k.startsWith("eyJ") ? { Authorization: `Bearer ${k}` } : {}), "Content-Type": "application/json" } }).catch(() => null);
};
const porPartes = ruta => ruta.split("/").map(encodeURIComponent).join("/");

/** Lo que el depósito guardó en esa ruta: { bytes, tipo }. Si no lo informa, null. */
async function loQueQuedo(ruta) {
  const corte = ruta.lastIndexOf("/");
  const carpeta = ruta.slice(0, corte), nombre = ruta.slice(corte + 1);
  const r = await alDeposito(`object/list/${DEPOSITO}`, { method: "POST", body: JSON.stringify({ prefix: carpeta, search: nombre, limit: 20, offset: 0, sortBy: { column: "name", order: "asc" } }) });
  const filas = r?.ok ? await r.json().catch(() => null) : null;
  const suya = (Array.isArray(filas) ? filas : []).find(o => o?.name === nombre && o.metadata);
  return suya ? { bytes: Number(suya.metadata.size), tipo: String(suya.metadata.mimetype || "") } : null;
}

/** Saca del depósito algo que este enlace subió y que no va a quedar anotado. */
const sacarDelDeposito = ruta => alDeposito(`object/${DEPOSITO}/${porPartes(ruta)}`, { method: "DELETE" });

/** Las listas de entrega del proyecto de este enlace y sus observaciones. Si no figura en ninguna, nada. */
async function cargar(acceso) {
  const vacio = { recorridos: [], observaciones: [] };
  const recorridos = await todas(`obra_recorridas?lead_id=eq.${acceso.lead_id}&tipo=eq.${ENTREGA}&select=id,fecha,tipo,nota,cerrada_at&order=id`);
  if (!recorridos.length) return vacio;
  const observaciones = await porIds(recorridos.map(r => r.id), lista => `obra_observaciones?lead_id=eq.${acceso.lead_id}&recorrida_id=${lista}`
    + "&select=id,recorrida_id,titulo,detalle,ubicacion,estado,prioridad,fecha_limite,responsable_nombre,responsable_externo,visible_cliente,"
    + "resuelta_at,resuelta_nombre,verificada_at,cierre_nota,cliente_visto_at,cliente_conforme,cliente_nota&order=id");
  return observaciones.some(o => nombraA(o.responsable_externo, acceso)) ? { recorridos, observaciones } : vacio;
}

/** Lo que ve este externo de las listas de entrega: lo que va en su página. */
export async function entregasDelExterno(acceso, todo = null) {
  const { recorridos, observaciones } = todo || await cargar(acceso);
  if (!recorridos.length) return [];
  // Las fotos y los responsables, solo de lo que le sale: de las listas donde tiene algún punto.
  const ids = recorridos.flatMap(r => {
    const { suyos, salen } = puntosQueSalen(acceso, observaciones.filter(o => String(o.recorrida_id) === String(r.id)));
    return suyos.some(o => o.estado !== "anulada") ? salen.map(o => o.id) : [];
  });
  if (!ids.length) return [];
  // Y de lo que se conversó, solo lo de SUS puntos por arreglar: ahí está si el equipo se lo devolvió.
  const porArreglar = observaciones.filter(o => puedeMarcar(o) && nombraA(o.responsable_externo, acceso)).map(o => o.id);
  const [fotos, responsables, notas, acuerdos, horarios, realizados, enEspera] = await Promise.all([
    porIds(ids, lista => `observacion_fotos?observacion_id=${lista}&select=id,observacion_id,momento,storage_path,created_at&order=id`),
    porIds(ids, lista => `observacion_responsables?observacion_id=${lista}&select=observacion_id,nombre&order=id`),
    porIds(porArreglar, lista => `observacion_notas?observacion_id=${lista}&select=observacion_id,texto,de_cliente,created_at&order=id`),
    // Lo que se quedó con el cliente sobre cada punto: quien lo arregla tiene que saberlo.
    acuerdosDe(ids),
    // Y a qué hora tiene que ingresar y salir.
    horariosDe(ids),
    // Y cuándo se hizo y cuándo culminó cada punto.
    realizadosDe(ids),
    // Y cuáles están en espera de confirmación.
    enEsperaDe(ids),
  ]);
  const firmadas = await firmar(fotos.map(f => f.storage_path), 4 * 3600);
  return listasQueVe({ acceso, recorridos, observaciones, fotos, responsables, firmadas, devueltas: devolucionesDe(notas), acuerdos, horarios, realizados, enEspera, hoy: hoyEnEcuador() });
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
    if (!puedeSubirFoto(punto)) return res.status(409).json({ error: punto.estado === "verificada" ? "Ese punto ya tiene el visto bueno: no hace falta otra foto." : "Ese punto ya no recibe fotos." });

    if (que === "punto-foto-permiso") {
      const nombre = String(req.body?.nombre || "").trim().slice(0, 200);
      const noEntra = porQueNoEntraLaFoto({ nombre, tamano: req.body?.tamano });
      if (noEntra) return res.status(400).json({ error: noEntra });
      const yaTiene = await json(await rest(`observacion_fotos?observacion_id=eq.${punto.id}&momento=eq.solucion&select=id`));
      if (yaTiene.length >= FOTOS_POR_PUNTO) return res.status(429).json({ error: `Ese punto ya tiene ${FOTOS_POR_PUNTO} fotos de cómo quedó.` });
      // Los permisos se cuentan (migración 518): cada uno deja subir un archivo, se anote después o no.
      // Si ya llegó al tope, no se anota nada más. Si no, el pedido se anota y se vuelve a mirar en qué
      // lugar quedó: muchos pedidos a la vez no sacan más permisos que el tope. Sin la cuenta, no hay permiso.
      const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const losDeHoy = () => rest(`entrega_subidas?acceso_id=eq.${Number(acceso.id)}&created_at=gte.${desde}&select=id,observacion_id&order=id&limit=${TANDA}`);
      const noSePuede = () => res.status(503).json({ error: "Todavía no se pueden subir fotos por acá. Avisale a quien te mandó el enlace." });
      const sonMuchas = () => res.status(429).json({ error: "Hoy ya subiste muchas fotos por este enlace. Probá mañana, o avisale a quien te lo mandó." });
      const antes = await losDeHoy();
      if (!antes.ok) return noSePuede();
      if (yaSubioMucho(await antes.json().catch(() => []), punto.id)) return sonMuchas();
      const ruta = rutaDeLaFoto(punto.id, acceso.id, nombre);
      const anotado = await rest("entrega_subidas", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ acceso_id: Number(acceso.id), observacion_id: punto.id, ruta }) });
      const nuevas = anotado.ok ? await anotado.json().catch(() => null) : null;
      const mio = Array.isArray(nuevas) ? nuevas[0] : null;
      if (mio?.id == null) return noSePuede();
      const despues = await losDeHoy();
      if (!despues.ok) return noSePuede();
      if (!leTocaElPermiso(await despues.json().catch(() => []), mio.id, punto.id)) return sonMuchas();
      const r = await deposito(`object/upload/sign/${DEPOSITO}/${porPartes(ruta)}`, { method: "POST", body: "{}" });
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
    const anotadas = `observacion_fotos?storage_path=eq.${encodeURIComponent(ruta)}&select=id&order=id`;
    const [ya] = await json(await rest(anotadas));
    if (ya) return res.status(200).json({ ok: true, foto: { id: ya.id, url: firmada } });   // se tocó dos veces
    // Lo que dijo que iba a subir no alcanza: se mira lo que quedó de verdad. Lo que no va, se saca.
    const quedo = await loQueQuedo(ruta);
    const noQueda = porQueNoQuedaLaFoto({ ruta, ...(quedo || {}) });
    if (noQueda) { await sacarDelDeposito(ruta); return res.status(400).json({ error: noQueda }); }
    // El tope de fotos se vuelve a contar acá: entre el permiso y este aviso pudieron entrar otras.
    const yaTiene = await json(await rest(`observacion_fotos?observacion_id=eq.${punto.id}&momento=eq.solucion&select=id,storage_path&order=id`));
    // Si mientras tanto la anotó el mismo aviso, llegado dos veces a la vez, ya está: no se saca del depósito una foto anotada.
    const gemela = yaTiene.find(f => f.storage_path === ruta);
    if (gemela) return res.status(200).json({ ok: true, foto: { id: gemela.id, url: firmada } });
    if (yaTiene.length >= FOTOS_POR_PUNTO) { await sacarDelDeposito(ruta); return res.status(429).json({ error: `Ese punto ya tiene ${FOTOS_POR_PUNTO} fotos de cómo quedó.` }); }
    const r = await rest("observacion_fotos", { method: "POST", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ observacion_id: punto.id, momento: "solucion", storage_path: ruta, autor_id: null, autor_nombre: firma }) });
    if (!r.ok) return res.status(502).json({ error: "La foto subió, pero no se pudo anotar. Probá de nuevo." });
    const [fila] = await r.json().catch(() => [{}]);
    // Dos avisos a la vez de la misma foto no dejan dos renglones: queda el primero.
    const repetidas = await json(await rest(anotadas));
    if (repetidas.length > 1) await rest(`observacion_fotos?storage_path=eq.${encodeURIComponent(ruta)}&id=${enLista(repetidas.slice(1).map(f => Number(f.id)))}`, { method: "DELETE" });
    return res.status(200).json({ ok: true, foto: { id: repetidas[0]?.id ?? fila?.id, url: firmada } });
  }

  if (que === "punto-resuelto") {
    if (!puedeMarcar(punto)) return res.status(409).json({ error: punto.estado === "resuelta" ? "Ese punto ya está marcado como terminado: falta el visto bueno." : "Ese punto ya no se puede marcar." });
    // «Ya lo arreglé» sin foto es una promesa: con foto es un hecho al que el equipo le da el visto bueno.
    // Y si el equipo se lo devolvió, la foto tiene que ser de después: la de antes ya la vieron.
    const [fotos, notas] = await Promise.all([
      json(await rest(`observacion_fotos?observacion_id=eq.${punto.id}&momento=eq.solucion&select=observacion_id,momento,created_at&order=id`)),
      json(await rest(`observacion_notas?observacion_id=eq.${punto.id}&select=observacion_id,texto,de_cliente,created_at&order=id`)),
    ]);
    const devuelto = devolucionesDe(notas)[punto.id] || null;
    if (!tieneFotoQueSirve(punto, fotos, devuelto)) {
      return res.status(400).json({ error: devuelto ? "El equipo lo revisó y no quedó bien: subí una foto nueva de cómo quedó." : "Subí primero la foto de cómo quedó." });
    }
    const nota = String(req.body?.nota || "").trim().slice(0, LARGO_DE_LA_NOTA) || null;
    const cuando = new Date().toISOString();
    // El filtro por estado va también en la base: si el equipo lo cambió mientras tanto, no se pisa.
    const r = await rest(`obra_observaciones?id=eq.${punto.id}&lead_id=eq.${acceso.lead_id}&estado=in.(abierta,en_proceso)`, { method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify({ estado: "resuelta", resuelta_at: cuando, resuelta_por: null, resuelta_nombre: firma, ...(nota ? { cierre_nota: nota } : {}), updated_at: cuando }) });
    if (!(await json(r)).length) return res.status(409).json({ error: "Ese punto cambió mientras tanto. Volvé a abrir la lista." });
    // Queda en lo que se conversa de la observación: el equipo ve quién lo marcó y qué dijo.
    await rest("observacion_notas", { method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ observacion_id: punto.id, texto: `Lo marcó terminado desde su enlace.${nota ? ` «${nota}»` : ""} Falta el visto bueno.`, autor_id: null, autor_nombre: firma, de_cliente: false }) });
    return res.status(200).json({ ok: true });
  }

  return res.status(400).json({ error: "No sé hacer eso." });
}
