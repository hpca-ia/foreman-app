// MATERIALES SOBRE EL PLANO: lo que se lee y lo que se escribe en la base.
//
// Leer, directo de las tablas (`material_escalas`, `material_marcas`): la base
// le muestra a cada persona solo lo de los planos que su cargo ve.
//
// Escribir, SIEMPRE por las funciones de las migraciones 528 y 529: ninguna
// tabla admite un cambio a mano. La función comprueba el plano y el material,
// mide la marca, pone al día lo medido del material y firma con la persona de
// la sesión, todo o nada.
//
// Cada marca dice en qué está (529): `vale` cuenta para la cantidad; `pasada`
// se pasó a una versión nueva del plano y todavía no se aplicó; `anterior` era
// de una versión ya reemplazada, y acá no se lee.
import { supabase } from "../../../lib/supabase";
import { cargarDocumentos } from "../../documentos/datos";
import { enTandas } from "../../documentos/reglas";

const falta = e => /relation|does not exist|schema cache|Could not find/i.test(e?.message || "");
export const SIN_DONDE_VA = "Falta la migración 528 del CDE en esta base.";
export const SIN_VERSION_NUEVA = "Falta la migración 529 del CDE en esta base.";
// Lo que trajo la 529: si la base dice que no existe, es esa la que falta y no la 528.
const faltaLa529 = e => falta(e) && /estado|copia_de|copiada_de|material_pasad|material_pasar/i.test(e?.message || "");
// Sin señal, el navegador dice «Load failed» o «Failed to fetch»: acá se dice en castellano.
const sinSenal = e => /failed to fetch|load failed|networkerror|network request failed/i.test(e?.message || "");
const dice = e => (faltaLa529(e) ? SIN_VERSION_NUEVA : falta(e) ? SIN_DONDE_VA : sinSenal(e) ? "No hay conexión: eso no se guardó. Probá de nuevo." : e?.message || "No se pudo guardar. Probá de nuevo.");
const firma = quien => ({ p_autor_id: quien?.id ?? null, p_autor_nombre: quien?.name || null });
const num = v => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

const MARCA = "id,material_id,documento_id,revision_id,hoja,tipo,puntos,alto,descuenta_de,nombre,largo,medida,creada_por,creada_nombre,created_at,updated_at,estado,copia_de";
const ESCALA = "id,documento_id,revision_id,hoja,x1,y1,x2,y2,medida,proporcion,ancho_pt,metros_por_ancho,puesta_por,puesta_nombre,puesta_at,copiada_de";
const PASADA = "id,documento_id,de_revision_id,a_revision_id,estado,pasada_por,pasada_nombre,pasada_at";
/** Lo que se lee de lo marcado: lo que vale y lo pasado. Lo de una versión ya reemplazada queda en la base. */
const SE_LEEN = ["vale", "pasada"];
const MATERIAL = "id,lead_id,numero,codigo,nombre,estado,cantidad_final,cantidad_unidad,cantidad_vale,medido,medido_unidad,medido_sin_medir";

/** Una marca como la usa la pantalla: los números, números; los puntos, pares [x, y]. */
export const conNumeros = m => ({
  ...m, hoja: Number(m.hoja) || 1, alto: num(m.alto), largo: num(m.largo), medida: num(m.medida),
  puntos: (Array.isArray(m.puntos) ? m.puntos : []).map(p => [Number(p?.[0]) || 0, Number(p?.[1]) || 0]),
});
const escalaConNumeros = e => ({
  ...e, hoja: Number(e.hoja) || 1, x1: num(e.x1), y1: num(e.y1), x2: num(e.x2), y2: num(e.y2),
  medida: num(e.medida), proporcion: num(e.proporcion), ancho_pt: num(e.ancho_pt), metros_por_ancho: num(e.metros_por_ancho),
});

const MIL = 1000;
/** Todas las filas de una consulta: la base no entrega más de mil por vez. */
async function todasLasFilas(consulta) {
  const filas = [];
  for (let desde = 0; ; desde += MIL) {
    const { data, error } = await consulta().range(desde, desde + MIL - 1);
    if (error) return { filas, error };
    filas.push(...(data || []));
    if ((data || []).length < MIL) return { filas };
  }
}

async function llamar(funcion, datos) {
  const { data, error } = await supabase.rpc(funcion, datos);
  return error ? { error: dice(error) } : { dato: data };
}

// ── Leer ──

/**
 * Los planos de un proyecto, con lo que cada uno ya tiene marcado y en qué
 * hojas tiene escala: para elegir sobre cuál se marca.
 * @returns { documentos, marcas, escalas, pasadas, sinTablas, error }
 *   `marcas` y `escalas` son un resumen: de cada una, solo de qué plano, versión, hoja y material es.
 *   `marcas` son las que valen; `pasadas`, los planos cuyo marcado se está pasando a una versión nueva.
 */
export async function cargarPlanosParaMarcar(leadId) {
  const d = await cargarDocumentos(leadId);
  if (d.error) return { documentos: [], marcas: [], escalas: [], pasadas: [], sinTablas: !!d.sinTablas, error: d.error };
  const documentos = (d.documentos || []).filter(x => x.vigente);
  const marcas = [], escalas = [], pasadas = [];
  for (const tanda of enTandas(documentos.map(x => x.id), 100)) {
    const [m, e, p] = await Promise.all([
      todasLasFilas(() => supabase.from("material_marcas").select("id,material_id,documento_id,revision_id,hoja,descuenta_de,estado").in("documento_id", tanda).eq("estado", "vale").order("id")),
      todasLasFilas(() => supabase.from("material_escalas").select("id,documento_id,revision_id,hoja").in("documento_id", tanda).order("id")),
      supabase.from("material_pasadas").select(PASADA).in("documento_id", tanda).eq("estado", "abierta"),
    ]);
    const error = m.error || e.error || p.error;
    if (error) return { documentos, marcas: [], escalas: [], pasadas: [], sinTablas: falta(error), error: dice(error) };
    marcas.push(...m.filas); escalas.push(...e.filas); pasadas.push(...(p.data || []));
  }
  return { documentos, marcas, escalas, pasadas, sinTablas: false, error: null };
}

/**
 * Lo marcado y las escalas de un plano, de todas sus hojas. Si lo marcado se
 * está pasando a una versión nueva, también lo pasado (`estado` de cada marca
 * dice cuál es cuál) y la `pasada` abierta.
 * @returns { marcas, escalas, pasada } o { marcas: [], escalas: [], pasada: null, error, sinTablas }
 */
export async function cargarLoMarcado(documentoId) {
  const [m, e, p] = await Promise.all([
    todasLasFilas(() => supabase.from("material_marcas").select(MARCA).eq("documento_id", documentoId).in("estado", SE_LEEN).order("id")),
    supabase.from("material_escalas").select(ESCALA).eq("documento_id", documentoId),
    supabase.from("material_pasadas").select(PASADA).eq("documento_id", documentoId).eq("estado", "abierta").maybeSingle(),
  ]);
  const error = m.error || e.error || p.error;
  if (error) return { marcas: [], escalas: [], pasada: null, sinTablas: falta(error), error: dice(error) };
  return { marcas: m.filas.map(conNumeros), escalas: (e.data || []).map(escalaConNumeros), pasada: p.data || null };
}

/** Los materiales de un proyecto, por su número: para elegir cuál se marca, y lo que suma cada uno en todas sus hojas. */
export async function cargarMaterialesDelProyecto(leadId) {
  const { data, error } = await supabase.from("materiales").select(MATERIAL).eq("lead_id", leadId).order("numero").limit(3000);
  return error ? { materiales: [], sinTablas: falta(error), error: dice(error) } : { materiales: data || [] };
}

/**
 * Dónde está marcado UN material: sus marcas en todos los planos que esta
 * persona ve, con el código de cada plano y sobre qué versión está. Para su ficha.
 * @returns { marcas, documentos: { [id]: { codigo, titulo, marcada, vigente, vieja, esNueva } } } o { marcas: [], documentos: {}, error }
 */
export async function cargarDondeEsta(materialId) {
  // Solo lo que vale: es lo que suma su cantidad. Lo pasado a una versión nueva todavía no cuenta.
  const m = await todasLasFilas(() => supabase.from("material_marcas").select(MARCA).eq("material_id", materialId).eq("estado", "vale").order("id"));
  if (m.error) return { marcas: [], documentos: {}, sinTablas: falta(m.error), error: dice(m.error) };
  const marcas = m.filas.map(conNumeros);
  const ids = [...new Set(marcas.map(x => x.documento_id))];
  const documentos = {};
  for (const tanda of enTandas(ids, 100)) {
    const { data: docs } = await supabase.from("documentos").select("id,lead_id,codigo,titulo,revision_vigente_id").in("id", tanda);
    const revs = [...new Set([...(docs || []).map(x => x.revision_vigente_id), ...marcas.map(x => x.revision_id)].filter(Boolean))];
    const { data: rs } = revs.length ? await supabase.from("documento_revisiones").select("id,revision").in("id", revs) : { data: [] };
    const nombre = Object.fromEntries((rs || []).map(r => [r.id, r.revision]));
    for (const doc of docs || []) {
      const marcadaId = marcas.find(x => x.documento_id === doc.id)?.revision_id ?? null;
      documentos[doc.id] = {
        id: doc.id, lead_id: doc.lead_id, codigo: doc.codigo, titulo: doc.titulo,
        marcada: nombre[marcadaId] ?? "", vigente: nombre[doc.revision_vigente_id] ?? "",
        vieja: marcadaId != null && doc.revision_vigente_id != null && marcadaId !== doc.revision_vigente_id,
        esNueva: Number(doc.revision_vigente_id) > Number(marcadaId),
      };
    }
  }
  return { marcas, documentos };
}

/**
 * Los materiales marcados sobre una versión que ya no es la vigente de su
 * plano, para avisarlo en la lista. Es un adorno: si no se puede leer, ninguno.
 * @returns { [material_id]: [{ codigo, marcada, vigente, es_nueva }] }
 */
export async function marcasViejas(leadIds = []) {
  const ids = [...new Set((leadIds || []).map(Number).filter(Boolean))];
  if (!ids.length) return {};
  const { data, error } = await supabase.rpc("material_marcas_viejas", { p_leads: ids });
  if (error) return {};
  const por = {};
  for (const v of data || []) (por[v.material_id] = por[v.material_id] || []).push(v);
  return por;
}

// ── Escribir ──

/**
 * La escala de una hoja: las dos puntas de una medida conocida y cuánto mide
 * de verdad. Si la hoja ya tenía, la reemplaza, y la base calcula de nuevo lo
 * ya marcado ahí.
 * @param a, b  las dos puntas, [x, y] de 0 a 1
 * @returns { escala } o { error }
 */
export async function ponerEscala({ documentoId, revisionId, hoja, a, b, medida, proporcion, anchoPt = null }, quien) {
  const r = await llamar("material_escala_poner", {
    p_documento: documentoId, p_revision: revisionId, p_hoja: hoja,
    p_x1: a[0], p_y1: a[1], p_x2: b[0], p_y2: b[1], p_medida: medida, p_proporcion: proporcion, p_ancho_pt: anchoPt, ...firma(quien),
  });
  return r.error ? r : { escala: escalaConNumeros(r.dato) };
}

/**
 * Una marca nueva de un material. Con `descuentaDe`, es un descuento de esa
 * marca: la puerta de una pared, el hueco de un piso.
 * @returns { marca } o { error }
 */
export async function marcar({ materialId, documentoId, revisionId, hoja, tipo, puntos, alto = null, descuentaDe = null, nombre = null }, quien) {
  const r = await llamar("material_marcar", {
    p_material: materialId, p_documento: documentoId, p_revision: revisionId, p_hoja: hoja, p_tipo: tipo, p_puntos: puntos,
    p_alto: alto, p_descuenta_de: descuentaDe, p_nombre: nombre, ...firma(quien),
  });
  return r.error ? r : { marca: conNumeros(r.dato) };
}

/**
 * Mover las puntas de una marca, o cambiarle el alto o el nombre. Lo que no
 * se nombra en `cambio` queda como estaba.
 * @returns { marca } o { error }
 */
export async function cambiarMarca(marca, cambio = {}, quien) {
  const r = await llamar("material_marca_cambiar", {
    p_marca: marca.id, p_puntos: cambio.puntos || null,
    p_alto: "alto" in cambio ? cambio.alto : marca.alto ?? null,
    p_nombre: "nombre" in cambio ? cambio.nombre : marca.nombre ?? null,
    ...firma(quien),
  });
  return r.error ? r : { marca: conNumeros(r.dato) };
}

/** Borra una marca; sus descuentos se van con ella. @returns { material } o { error } */
export async function borrarMarca(marcaId, quien) {
  const r = await llamar("material_marca_borrar", { p_marca: marcaId, ...firma(quien) });
  return r.error ? r : { material: r.dato };
}

/**
 * Cuando hay las dos —la escrita a mano y la medida en el plano—, cuál es la final.
 * @param vale  "mano" | "plano"
 * @returns { material } o { error }
 */
export async function elegirCualVale(materialId, vale, quien) {
  const r = await llamar("material_cantidad_vale", { p_material: materialId, p_vale: vale, ...firma(quien) });
  return r.error ? r : { material: r.dato };
}

// ── Cuando llega una versión nueva del plano (migración 529) ──

/**
 * «Pasar lo marcado a la rev. N»: pone las mismas formas sobre la versión
 * vigente. Todavía no cuentan: la cantidad sigue saliendo de la anterior.
 * @param hojas  las de la versión nueva donde hay algo para poner: [{ hoja, proporcion, ancho_pt }]
 * @returns { pasada } o { error }
 */
export async function pasarALaVersionNueva({ documentoId, revisionId, hojas }, quien) {
  const r = await llamar("material_pasar", { p_documento: documentoId, p_revision: revisionId, p_hojas: hojas, ...firma(quien) });
  return r.error ? r : { pasada: r.dato };
}

/**
 * Antes de aplicar: de cada material, lo que mide hoy y lo que mediría con la
 * versión nueva. Lo calcula la base, con la misma cuenta que después aplica.
 * @returns { comparacion } ({ a_revision_id, de_revision_id, materiales: [{ material_id, antes, despues, en_otros }], faltan_escalas: [hoja] } o null) o { error }
 */
export async function compararLoPasado(documentoId) {
  const r = await llamar("material_pasada_comparar", { p_documento: documentoId });
  return r.error ? r : { comparacion: r.dato || null };
}

/** «Aplicar la rev. N»: lo pasado empieza a contar. `revisionId` es la versión que la persona tiene a la vista. @returns { pasada } o { error } */
export async function aplicarLoPasado({ documentoId, revisionId }, quien) {
  const r = await llamar("material_pasada_aplicar", { p_documento: documentoId, p_revision: revisionId, ...firma(quien) });
  return r.error ? r : { pasada: r.dato };
}

/** «Descartar lo pasado»: borra las formas pasadas; lo de la versión anterior queda como estaba. @returns { pasada } o { error } */
export async function descartarLoPasado({ documentoId, revisionId }, quien) {
  const r = await llamar("material_pasada_descartar", { p_documento: documentoId, p_revision: revisionId, ...firma(quien) });
  return r.error ? r : { pasada: r.dato };
}
