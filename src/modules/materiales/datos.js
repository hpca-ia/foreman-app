// LA APROBACIÓN DE MATERIALES: lo que se lee y lo que se escribe en la base.
//
// Leer, directo de las tablas.
//
// Escribir, SIEMPRE por las funciones de la migración 519: ninguna tabla
// admite un cambio a mano. La función comprueba el estado, numera, firma con
// la persona de la sesión y escribe la historia, todo o nada.
//
// LOS ARCHIVOS SON ARCHIVOS DEL PROYECTO: cada uno es una fila de
// `proyecto_archivos`, carpeta «Materiales», igual que cada revisión de
// Documentos. Por eso se abren con el visor de siempre y se le pueden mostrar
// al cliente con el pedido de aprobación que FOREMAN ya tiene.
//
// AL CLIENTE SE LE PIDE CON LO QUE YA EXISTE (`agregarTarea`, `mostrarAlCliente`,
// `escribirleAlCliente` y `pedirAprobacion`, de la ficha del proyecto): acá no
// hay un mecanismo nuevo.
//
// RESPONDER, SUMAR UN ARCHIVO Y PEDIRLE AL CLIENTE SON SOBRE UNA PRESENTACIÓN:
// la que la persona tenía a la vista. Se le dice a la base cuál es
// (`p_presentacion`), y si mientras tanto se presentó de nuevo, no entra.
import { supabase } from "../../lib/supabase";
import { subirArchivo, enlacesArchivos } from "../../lib/archivos";
import { claseDeArchivo } from "../documentos/reglas";
import { losEnlacesDelCde } from "../documentos/enlacesDelCde";
import { agregarTarea, mostrarAlCliente, pedirAprobacion, escribirleAlCliente, enlaceDelClienteDe } from "../leads/proyecto";
import { rutaDelArchivo, porQueNoSube, losQueMeEsperan, CARPETA, descripcionDelArchivo, tituloDelPedido } from "./reglas";

const BUCKET = "task-files";
const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_MATERIALES = "Falta la migración 519 del CDE en esta base.";
const dice = e => (falta(e) ? SIN_MATERIALES : e?.message || "No se pudo guardar. Probá de nuevo.");
const firma = quien => ({ p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null });
const enTandas = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, i) => lista.slice(i * n, i * n + n));
const mismoId = (a, b) => String(a ?? "") === String(b ?? "");
// Los rubros que van a la base: números de verdad, sin repetir. Uno que no es un número no viaja.
const idsDeRubros = lista => [...new Set((lista || []).map(Number).filter(n => Number.isFinite(n) && n > 0))];

async function llamar(funcion, datos) {
  const { data, error } = await supabase.rpc(funcion, datos);
  return error ? { error: dice(error) } : { dato: data };
}
const conMaterial = r => (r.error ? r : { material: r.dato });

// El archivo de un material, con su fila de los archivos del proyecto.
const ARCHIVO_CON_EL_SUYO = "*, archivo:proyecto_archivos!material_archivos_archivo_id_fkey(id,nombre,storage_path,tipo,tamano)";
// `created_at` es la hora de la base: con ella se sabe a qué presentación le tocó cada pedido.
const APROBACION = "id,task_id,pedida_at,created_at,respuesta,respuesta_at,respuesta_nota,retirada_at,vence_el";

/** Si el registro del cliente no se pudo leer, se dice: no se muestra «todavía no contestó» como si se supiera. */
export const SIN_REGISTRO = "No se pudo leer lo que contestó el cliente: lo que dice acá del cliente puede no estar al día. Probá de nuevo en un momento.";

/**
 * Las filas del registro de aprobaciones del cliente de estos puntos del checklist.
 * @returns { filas, fallo }: `fallo` si alguna parte no se pudo leer
 */
async function aprobacionesDe(tareas = []) {
  const ids = [...new Set(tareas.filter(Boolean).map(Number))];
  const filas = [];
  let fallo = false;
  for (const tanda of enTandas(ids, 150)) {
    const { data, error } = await supabase.from("aprobaciones_cliente").select(APROBACION).in("task_id", tanda).limit(5000);
    if (error) fallo = true; else filas.push(...(data || []));
  }
  return { filas, fallo };
}

// ── Leer ──

/**
 * Los materiales de estos proyectos, por su número, con lo que la lista
 * muestra de cada uno: su presentación en vigencia, sus rubros y lo que
 * contestó el cliente. Van también los de esta persona —los que anotó, los que
 * presentó y los que le toca revisar— aunque sean de un proyecto al que no entra.
 * @returns { materiales, presentaciones: { [material_id]: p }, rubros: { [material_id]: [r] }, aprobaciones, sinRegistro, sinTablas, error }
 */
export async function cargarMateriales(leadIds = [], usuarioId = null) {
  const ids = [...new Set((leadIds || []).map(Number).filter(Boolean))];
  const yo = Number(usuarioId) || null;
  const porId = new Map();
  const pedidos = enTandas(ids, 150).map(tanda => supabase.from("materiales").select("*").in("lead_id", tanda).order("numero").limit(3000));
  if (yo) pedidos.push(supabase.from("materiales").select("*").or(`revisor_id.eq.${yo},presento_id.eq.${yo},creado_por.eq.${yo}`).limit(1000));
  for (const { data, error } of await Promise.all(pedidos)) {
    if (error) return { materiales: [], presentaciones: {}, rubros: {}, aprobaciones: [], sinTablas: falta(error), error: dice(error) };
    for (const m of data || []) porId.set(m.id, m);
  }
  const materiales = [...porId.values()].sort((a, b) => Number(a.lead_id) - Number(b.lead_id) || Number(a.numero) - Number(b.numero));
  // Lo demás es un adorno de la lista: si no llega, la lista sale igual.
  const presentaciones = {}, rubros = {};
  const vigentes = materiales.map(m => m.presentacion_id).filter(Boolean);
  const [ps, rs, delCliente] = await Promise.all([
    Promise.all(enTandas(vigentes, 200).map(t => supabase.from("material_presentaciones").select("id,material_id,numero,marca,modelo,proveedor_nombre,muestra,respuesta,respuesta_texto").in("id", t))),
    Promise.all(enTandas(materiales.map(m => m.id), 200).map(t => supabase.from("material_rubros").select("material_id,obra_rubro_id,rubro_numero,rubro_nombre,rubro_unidad").in("material_id", t).order("id").limit(5000))),
    aprobacionesDe(materiales.map(m => m.aprobacion_task_id)),
  ]);
  for (const { data } of ps) for (const p of data || []) presentaciones[p.material_id] = p;
  for (const { data } of rs) for (const r of data || []) (rubros[r.material_id] = rubros[r.material_id] || []).push(r);
  return { materiales, presentaciones, rubros, aprobaciones: delCliente.filas, sinRegistro: delCliente.fallo, sinTablas: false };
}

/**
 * Un material con todo lo suyo: sus rubros, sus presentaciones con sus
 * respuestas, los archivos, la historia y lo que contestó el cliente.
 * @returns { material, rubros, presentaciones, archivos, movimientos, aprobaciones, sinRegistro } o { error }
 */
export async function cargarMaterial(id) {
  const [m, r, p, a, h] = await Promise.all([
    supabase.from("materiales").select("*").eq("id", id).maybeSingle(),
    supabase.from("material_rubros").select("*").eq("material_id", id).order("id"),
    supabase.from("material_presentaciones").select("*").eq("material_id", id).order("numero"),
    supabase.from("material_archivos").select(ARCHIVO_CON_EL_SUYO).eq("material_id", id).order("created_at"),
    supabase.from("material_movimientos").select("*").eq("material_id", id).order("created_at").order("id"),
  ]);
  const error = m.error || r.error || p.error || a.error || h.error;
  if (error) return { error: dice(error) };
  if (!m.data) return { error: "No se encontró el material." };
  const archivos = (a.data || []).map(x => ({ ...x, nombre: x.archivo?.nombre || "", storage_path: x.archivo?.storage_path || "", tipo: x.archivo?.tipo || "", tamano: x.archivo?.tamano ?? null }));
  // Las del punto vigente y las de los puntos de las presentaciones anteriores: lo que el cliente contestó de cada una.
  const delCliente = await aprobacionesDe([m.data.aprobacion_task_id, ...(p.data || []).map(x => x.aprobacion_task_id)]);
  return { material: m.data, rubros: r.data || [], presentaciones: p.data || [], archivos, movimientos: h.data || [], aprobaciones: delCliente.filas, sinRegistro: delCliente.fallo };
}

/**
 * Los que esperan algo de esta persona: los que le toca revisar y los que le
 * devolvieron para reenviar. Para el número del menú.
 */
export async function misMateriales(usuarioId) {
  const yo = Number(usuarioId);
  if (!yo) return [];
  const { data, error } = await supabase.from("materiales")
    .select("id,lead_id,codigo,nombre,estado,revisor_id,presento_id,fecha_limite")
    .in("estado", ["en_revision", "para_reenviar"])
    .or(`revisor_id.eq.${yo},presento_id.eq.${yo}`);
  return error ? [] : losQueMeEsperan(data || [], yo);
}

/**
 * Lo que hace falta para anotar o presentar un material en un proyecto: los
 * rubros de su obra, con la cantidad y la unidad del presupuesto —es la
 * referencia; sin precios—, los externos con enlace, la sigla y los proveedores.
 *
 * `rubros` son los que se pueden elegir. `rubrosDeReferencia`, aquellos de los
 * que se lee la cantidad del presupuesto: también los que el control esconde
 * por estar en $0 (`oculto`), que siguen en el presupuesto. Los que tachó una
 * orden de cambio vieja (`anulado_por_oc`) no están en ninguna de las dos.
 * `sinPresupuesto`: el presupuesto NO SE PUDO LEER. No es lo mismo que no
 * tenerlo, y la pantalla lo dice distinto.
 * @returns { rubros, rubrosDeReferencia, sinPresupuesto, accesos, sigla, proveedores, error }
 */
export async function cargarParaMateriales(lead) {
  const [x, s, r, pr] = await Promise.all([
    // Los Externos del CDE: los enlaces solo de Liquidaciones (migración 531) no revisan materiales.
    losEnlacesDelCde(soloDelCde => soloDelCde(supabase.from("documento_accesos").select("id,nombre,empresa,email,vence_el,cortado_at").eq("lead_id", lead.id)).order("nombre")),
    supabase.from("documento_proyectos").select("sigla").eq("lead_id", lead.id).maybeSingle(),
    lead.obra_id
      ? supabase.from("obra_rubros").select("id,numero,descripcion,capitulo,capitulo_orden,orden,unidad,cantidad,oculto,anulado_por_oc").eq("obra_id", lead.obra_id).order("capitulo_orden").order("orden").limit(2000)
      : Promise.resolve({ data: [] }),
    supabase.from("proveedores").select("id,nombre").order("nombre").limit(3000),
  ]);
  if (x.error) return { rubros: [], rubrosDeReferencia: [], sinPresupuesto: !!r.error, accesos: [], sigla: "", proveedores: [], error: dice(x.error) };
  const delPresupuesto = r.error ? [] : (r.data || []).filter(rubro => !rubro.anulado_por_oc);
  return {
    rubros: delPresupuesto.filter(rubro => !rubro.oculto),
    rubrosDeReferencia: delPresupuesto,
    sinPresupuesto: !!r.error,
    accesos: x.data || [],
    sigla: s.data?.sigla || "",
    proveedores: pr.error ? [] : pr.data || [],
  };
}

// ── Escribir ──

/** Anotar un material: queda «por presentar». El número lo da la base. @returns { material } o { error } */
export const nuevoMaterial = async ({ leadId, nombre, rubros = [], conCliente = false, quien = null }) =>
  conMaterial(await llamar("material_nuevo", { p_lead_id: Number(leadId), p_nombre: nombre, p_rubros: idsDeRubros(rubros), p_con_cliente: !!conCliente, ...firma(quien) }));

export const renombrar = async (material, nombre, quien) => conMaterial(await llamar("material_renombrar", { p_material: material.id, p_nombre: nombre, ...firma(quien) }));
export const ponerRubros = async (material, rubros, quien) => conMaterial(await llamar("material_poner_rubros", { p_material: material.id, p_rubros: idsDeRubros(rubros), ...firma(quien) }));
export const marcarConCliente = async (material, con, quien) => conMaterial(await llamar("material_con_cliente", { p_material: material.id, p_con: !!con, ...firma(quien) }));
export const cambiarFecha = async (material, fecha, quien) => conMaterial(await llamar("material_cambiar_fecha", { p_material: material.id, p_fecha_limite: fecha, ...firma(quien) }));
export const anular = async (material, motivo, quien) => conMaterial(await llamar("material_anular", { p_material: material.id, p_motivo: motivo, ...firma(quien) }));

/** @param aQuien  lo que devuelve reglas.aQuienDe */
export async function cambiarRevisor(material, aQuien, quien) {
  const porNombre = !aQuien?.responsableId && !aQuien?.accesoId;
  return conMaterial(await llamar("material_cambiar_revisor", {
    p_material: material.id, p_revisor_id: aQuien?.responsableId ?? null, p_acceso_id: aQuien?.accesoId ?? null,
    p_revisor_nombre: porNombre ? aQuien?.nombre || null : null, p_revisor_empresa: porNombre ? aQuien?.empresa || null : null,
    ...firma(quien),
  }));
}

/** La cantidad final, escrita a mano. @param cantidad  lo que devuelve reglas.cantidadParaGuardar */
export const anotarCantidad = async (material, cantidad, quien) => conMaterial(await llamar("material_cantidad", {
  p_material: material.id, p_cantidad: cantidad.cantidad, p_unidad: cantidad.unidad, p_nota: cantidad.nota, ...firma(quien),
}));

/**
 * Presentar un material, por primera vez o de nuevo: lo deja en revisión.
 * @param datos  lo que devuelve reglas.paraPresentar
 * @returns { presentacion } o { error }
 */
export async function presentar(material, datos, quien) {
  const r = await llamar("material_presentar", {
    p_material: material.id, p_fecha_limite: datos.fecha,
    p_revisor_id: datos.revisorId, p_acceso_id: datos.accesoId, p_revisor_nombre: datos.revisorNombre, p_revisor_empresa: datos.revisorEmpresa,
    p_marca: datos.marca, p_modelo: datos.modelo, p_proveedor_id: datos.proveedorId, p_proveedor_nombre: datos.proveedorNombre,
    p_muestra: !!datos.muestra, p_muestra_donde: datos.muestraDonde, p_nota: datos.nota, ...firma(quien),
  });
  return r.error ? r : { presentacion: r.dato };
}

/**
 * La respuesta de quien lo revisa, o la que llegó por otro lado y alguien anota.
 * Es sobre la presentación que el material tenía en vigencia EN LA PANTALLA: si
 * mientras tanto se presentó de nuevo, la base no la toma.
 * @param datos  lo que devuelve reglas.paraResponder
 * @returns { presentacion } o { error }
 */
export async function responder(material, datos, quien) {
  const r = await llamar("material_responder", {
    p_material: material.id, p_respuesta: datos.respuesta, p_texto: datos.texto,
    p_de_nombre: datos.deNombre, p_de_empresa: datos.deEmpresa, p_por_donde: datos.porDonde, p_presentacion: material.presentacion_id ?? null, ...firma(quien),
  });
  return r.error ? r : { presentacion: r.dato };
}

// ── Los archivos ──

/**
 * Sube un archivo, lo anota en los archivos del proyecto (carpeta
 * «Materiales») y lo liga al material: a la presentación en vigencia o, con
 * `deLaRespuesta`, a su respuesta. Va a la presentación que el material tenía
 * en la pantalla: si ya es otra, no entra. Si no se puede ligar, se deshace:
 * suelto en el depósito no lo vería nadie.
 * @returns { archivo } o { error }
 */
export async function adjuntar(material, archivo, { deLaRespuesta = false, numero = material?.presentacion_numero, quien = null, orden = 0 } = {}) {
  const no = porQueNoSube(archivo);
  if (no) return { error: no };
  const ruta = rutaDelArchivo(material, archivo.name, Date.now(), orden);
  const subida = await subirArchivo(ruta, archivo);
  if (subida.error) return { error: `«${archivo.name}» no subió${subida.error.message ? `: ${subida.error.message}` : "."}` };
  const { data: fila, error } = await supabase.from("proyecto_archivos").insert({
    lead_id: material.lead_id, storage_path: ruta, nombre: archivo.name, carpeta: CARPETA,
    descripcion: descripcionDelArchivo(material, numero, deLaRespuesta),
    tipo: claseDeArchivo(archivo.name), tamano: archivo.size,
    subido_por: quien?.id ?? null, subido_nombre: quien?.name || null,
  }).select("id,nombre,storage_path,tipo,tamano").single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: `«${archivo.name}» no se pudo guardar: ${error.message}` };
  }
  const r = await llamar("material_adjuntar", { p_material: material.id, p_archivo_id: fila.id, p_de_la_respuesta: !!deLaRespuesta, p_presentacion: material.presentacion_id ?? null, ...firma(quien) });
  if (r.error) {
    await supabase.from("proyecto_archivos").delete().eq("id", fila.id);
    await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: `«${archivo.name}» no quedó anotado: ${r.error}` };
  }
  return { archivo: { ...r.dato, nombre: fila.nombre, storage_path: fila.storage_path, tipo: fila.tipo, tamano: fila.tamano } };
}

/**
 * Varios, de a uno: si uno falla, los demás siguen.
 * @returns { subidos: [archivo], fallas: [texto] }
 */
export async function adjuntarVarios(material, archivos = [], opciones = {}) {
  const subidos = [], fallas = [];
  let orden = 0;
  for (const archivo of archivos) {
    const r = await adjuntar(material, archivo, { ...opciones, orden: orden++ });
    if (r.error) fallas.push(r.error); else subidos.push(r.archivo);
  }
  return { subidos, fallas };
}

/** Un enlace que caduca para cada archivo: { [id]: dirección }. */
export async function enlacesDeArchivos(archivos = []) {
  const conRuta = archivos.filter(a => a.storage_path);
  if (!conRuta.length) return {};
  const enlaces = await enlacesArchivos(conRuta.map(a => a.storage_path));
  return Object.fromEntries(conRuta.map((a, i) => [a.id, enlaces[i]]).filter(([, url]) => url));
}

// ── El cliente ──

/** El punto del checklist, con la forma que piden las funciones de la ficha del proyecto. */
const puntoDe = (material, taskId) => ({ id: taskId, lead_id: material.lead_id, texto: tituloDelPedido(material) });

/** Lo que se dice cuando el material ya no está como se veía en la pantalla. */
export const CAMBIO_MIENTRAS = "El material cambió mientras lo tenías abierto: al cliente no se le pidió nada. Mirá cómo quedó y, si corresponde, pedíselo de nuevo.";

/**
 * PEDIRLE AL CLIENTE QUE APRUEBE UN MATERIAL, con lo que FOREMAN ya tiene.
 *
 * Es el mismo pedido que sale de la pestaña «Aprobaciones» del proyecto y el
 * que usa Documentos con una revisión: un punto del checklist con el número y
 * el nombre del material, mostrado al cliente, con lo que se le dice y con SOLO
 * los archivos de la presentación aprobada (migración 191), su fecha límite y
 * su aviso.
 *
 * ANTES DE TOCAR NADA DEL CLIENTE se mira cómo está el material AHORA. Si
 * mientras la ficha estaba abierta se presentó de nuevo, se anuló u otra
 * persona ya se lo pidió, al cliente no le sale un pedido por algo que cambió.
 *
 * UN MATERIAL, UN PUNTO: si ya se le había pedido por una presentación
 * anterior, se le pide de nuevo sobre el mismo punto —lo que había contestado
 * queda en el registro— y el checklist no se llena de puntos repetidos. Lo
 * mismo si un intento anterior se cortó a mitad de camino: se usa el punto que
 * dejó.
 *
 * LO QUE APRUEBA ES ESTA PRESENTACIÓN: los archivos de las anteriores que
 * estaban en ese punto dejan de mostrársele (siguen en el material y en los
 * archivos del proyecto, y lo que ya contestó quedó en el registro con los
 * suyos). Si esta no tiene archivos, aprueba lo que se le escribe.
 *
 * @param presentaciones  todas las del material: de ahí sale el punto anterior
 * @param archivos        los del material (con presentacion_id y archivo_id)
 * @returns { ok, aviso, material } o { error }
 */
export async function pedirleAlCliente({ lead, material, presentaciones = [], archivos = [], quien = null, hasta = null, descripcion = "" }) {
  const { data: ahora, error: e0 } = await supabase.from("materiales").select("id,estado,con_cliente,presentacion_id,aprobacion_task_id").eq("id", material.id).maybeSingle();
  if (e0 || !ahora) return { error: "No se pudo comprobar cómo está el material: al cliente no se le pidió nada. Probá de nuevo." };
  if (ahora.estado !== material.estado || !ahora.con_cliente || !mismoId(ahora.presentacion_id, material.presentacion_id) || !mismoId(ahora.aprobacion_task_id, material.aprobacion_task_id)) {
    return { error: CAMBIO_MIENTRAS };
  }
  // ¿Hay un punto de antes que siga abierto en el checklist? Uno que ya se dio por hecho no se reabre: entra otro.
  let item = null;
  const anteriores = [...presentaciones].sort((a, b) => Number(b.numero) - Number(a.numero)).map(p => p.aprobacion_task_id).filter(Boolean);
  if (anteriores.length) {
    const { data } = await supabase.from("tasks").select("id,lead_id,title,status").eq("id", anteriores[0]).eq("lead_id", material.lead_id).maybeSingle();
    if (data && data.status !== "listo") item = { id: data.id, lead_id: data.lead_id, texto: data.title };
  }
  // ¿Quedó el punto de un intento que se cortó antes de anotarse en el material? Se usa ese: reintentar no repite el punto.
  if (!item) {
    const { data } = await supabase.from("tasks").select("id,lead_id,title,status").eq("lead_id", material.lead_id).eq("title", tituloDelPedido(material)).order("id", { ascending: false }).limit(5);
    const suelto = (data || []).find(t => t.status !== "listo");
    if (suelto) item = { id: suelto.id, lead_id: suelto.lead_id, texto: suelto.title };
  }
  if (!item) {
    const { count } = await supabase.from("tasks").select("id", { count: "exact", head: true }).eq("lead_id", lead.id);
    const r = await agregarTarea({
      lead, titulo: tituloDelPedido(material), tipo: "Gestión", orden: (count || 0) + 1,
      assignee_id: quien?.id ?? null, nombreResponsable: quien?.name || null, quien,
    });
    if (r.error) return { error: r.error };
    item = r.item;
  }
  const e1 = await mostrarAlCliente(item, true, quien);
  if (e1) return { error: `El punto quedó en el checklist, pero no se le pudo mostrar al cliente: ${e1}` };
  // Lo que se le dice es lo que lee en su enlace, junto al punto. Vacío, se quita lo que decía por la presentación anterior.
  const e2 = await escribirleAlCliente(item, { descripcion });
  if (e2) return { error: `El punto quedó en el checklist, pero no se pudo guardar lo que se le dice al cliente: ${e2}` };
  // Los archivos de la presentación aprobada pasan a ser de ese punto y a verse en su enlace; los de las
  // anteriores que estaban en ese punto dejan de mostrársele. Los de la respuesta de quien revisa no se le muestran nunca.
  const deEsta = a => mismoId(a.presentacion_id, material.presentacion_id);
  const ids = archivos.filter(a => deEsta(a) && !a.de_la_respuesta).map(a => a.archivo_id).filter(Boolean);
  const deAntes = archivos.filter(a => !deEsta(a) && !a.de_la_respuesta).map(a => a.archivo_id).filter(Boolean);
  if (deAntes.length) {
    const { error: e3 } = await supabase.from("proyecto_archivos").update({ visible_cliente: false }).in("id", deAntes).eq("task_id", item.id);
    if (e3) return { error: `El punto quedó en el checklist, pero no se pudieron dejar de mostrar los archivos de la presentación anterior: ${e3.message}` };
  }
  if (ids.length) {
    const { error: e4 } = await supabase.from("proyecto_archivos").update({ task_id: item.id, visible_cliente: true }).in("id", ids);
    if (e4) return { error: `El punto quedó en el checklist, pero no se le pudieron mostrar los archivos al cliente: ${e4.message}` };
  }
  const e5 = await pedirAprobacion(item, true, quien, { descripcion, hasta, archivos: ids });
  if (e5 && !/^Quedó pedido/.test(e5)) return { error: `El punto quedó en el checklist, pero no se pudo pedir la aprobación: ${e5}` };
  const r = await llamar("material_pedido_al_cliente", { p_material: material.id, p_task_id: item.id, p_hasta: hasta || null, p_presentacion: material.presentacion_id ?? null, ...firma(quien) });
  if (r.error) return { error: `El pedido le llegó al cliente, pero no quedó anotado en el material: ${r.error}` };
  const enlace = await enlaceDelClienteDe(lead.id);
  return {
    ok: true, material: r.dato,
    aviso: [e5, enlace ? "" : "Este proyecto todavía no tiene prendido el enlace del cliente: sin él no tiene dónde aprobar. Se prende en la ficha del proyecto."].filter(Boolean).join(" "),
  };
}

/**
 * Antes de presentar de nuevo o de anular: si el cliente tiene un pedido
 * abierto por este material, se retira —lo que se presentó ya no es lo que
 * tendría que aprobar—. Queda en el registro como retirado. Lo que el cliente
 * ya contestó no se toca.
 * @returns null o el error (también si no se pudo leer el registro)
 */
export async function retirarElPedidoAlCliente(material, quien) {
  if (!material?.aprobacion_task_id) return null;
  const { data, error } = await supabase.from("aprobaciones_cliente").select("id").eq("task_id", material.aprobacion_task_id).is("respuesta", null).is("retirada_at", null).limit(1);
  // Si no se pudo leer, no se sigue como si no tuviera ninguno: el cliente se quedaría con un pedido por algo que ya no vale.
  if (error) return "no se pudo leer el registro de aprobaciones. Probá de nuevo en un momento.";
  if (!data?.length) return null;
  return pedirAprobacion(puntoDe(material, material.aprobacion_task_id), false, quien);
}

// ── El aviso ──

/** Le avisa por correo a quien lo revisa, si es del equipo (api/_aviso-material.js). @returns { ok, motivo } */
export async function avisarElMaterial(materialId) {
  try {
    const r = await fetch("/api/aviso?de=material", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ materialId }) });
    const d = await r.json().catch(() => ({}));
    return { ok: r.ok && d.ok !== false, motivo: d.error || d.motivo || "" };
  } catch { return { ok: false, motivo: "No hay conexión." }; }
}
