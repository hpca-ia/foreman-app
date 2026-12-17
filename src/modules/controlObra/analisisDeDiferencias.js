import { supabase } from "../../lib/supabase";
import { enlacesFirmados } from "../../lib/enlacesFirmados";
import { sinRepetidas } from "./cuentaDiferencias.js";
// Las cuentas viven aparte: son lo único de este archivo que se puede probar
// sin un navegador, y son las que deciden qué se le cobra al cliente.
export { DECISIONES, decisionesPara, comoSeLlama, comoVa, vaALaOrden, recalcularContra, queSaleDe,
  queNoSePaga, respaldoDeLoQueNoSePaga, sinRepetidas, fueraDelEmparejamiento } from "./cuentaDiferencias.js";

// EL ANÁLISIS DE DIFERENCIAS, GUARDADO.
//
// Comparar una propuesta nueva contra el presupuesto no es un cálculo: es una
// conversación. Cada diferencia hay que mirarla, discutirla con el residente o
// con el cliente, y algunas se van a caer —"eso ya estaba incluido", "esa
// cantidad la medimos mal nosotros"—. Eso lleva días, y todo vivía en la
// pantalla: salir del módulo y volver borraba la lectura entera.
//
// Nadie va a discutir un adicional de quince mil dólares contra algo que se
// pierde al cambiar de pestaña.

const BUCKET = "task-files";
const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
export const SIN_145 = "Falta correr la migración 145 para guardar el análisis de diferencias.";

export async function analisisDe(obraId) {
  const { data, error } = await supabase.from("obra_analisis")
    .select("*").eq("obra_id", obraId).order("created_at", { ascending: false });
  if (error) return { analisis: [], error: falta(error) ? SIN_145 : error.message };
  return { analisis: data || [] };
}

export async function lineasDe(analisisId) {
  const { data, error } = await supabase.from("obra_analisis_lineas")
    .select("*").eq("analisis_id", analisisId).order("orden");
  if (error) return { lineas: [], error: falta(error) ? SIN_145 : error.message };
  // UN RENGLÓN DEL PAPEL, UNA SOLA VEZ. Lo que se leyó antes de que la
  // comparación dejara de partir cantidad y precio en dos sigue guardado
  // partido: acá se saca la mitad repetida, para todo el que lea las líneas.
  return sinRepetidas(data || []);
}

/**
 * Las filas de las diferencias, como se guardan. `papel` y `desde`, cuando se
 * agrega otra cotización a un análisis que ya tiene renglones.
 */
function filasDeLineas(analisisId, lineas, quien, { papel = null, desde = 0 } = {}) {
  // LO QUE SE ELIGIÓ AL MIRAR LOS EMPAREJAMIENTOS YA ES UNA DECISIÓN, con su
  // nombre y su hora. Las columnas van en todas las filas: en un guardado de
  // varias a la vez, la que falta en una entra vacía y no con su valor por defecto.
  const ahora = new Date().toISOString();
  const decidida = l => ({
    decision: l.decision || "pendiente",
    decidido_por: l.decision ? quien?.id ?? null : null,
    decidido_nombre: l.decision ? quien?.name || null : null,
    decidido_at: l.decision ? ahora : null,
    revisado_at: l.decision ? ahora : null,
    revisado_por: l.decision ? quien?.id ?? null : null,
    revisado_nombre: l.decision ? quien?.name || null : null,
  });
  return (lineas || []).map((l, i) => ({
    analisis_id: analisisId,
    descripcion: String(l.descripcion || ""),
    unidad: l.unidad || null,
    cantidad: Number(l.cantidad) || 0,
    monto: Number(l.monto) || 0,
    obra_rubro_id: l.obra_rubro_id || null,
    hallazgo: l.hallazgo || null,
    // El renglón del papel, para poder ver la cotización contra el presupuesto
    // sin abrir el PDF.
    texto_papel: l.textoPapel || null,
    unidad_papel: l.unidadPapel || null,
    cantidad_papel: l.cantidadPapel ?? null,
    monto_papel: l.montoPapel ?? null,
    // Los rubros, cuando la diferencia salió de un renglón que va contra
    // varios (migración 190). Con uno solo no viaja: manda `obra_rubro_id`.
    ...(Array.isArray(l.rubros) && l.rubros.length > 1 ? { rubros: l.rubros } : {}),
    ...((lineas || []).some(x => x.decision) ? decidida(l) : {}),
    // De qué cotización salió, cuando el análisis tiene varias (234).
    ...(papel ? { papel } : {}),
    orden: desde + i,
  }));
}

/**
 * Guardar una lectura nueva, con el papel y lo que NOVA leyó.
 *
 * El archivo se guarda tal como llegó: lo que se discute con el proveedor es su
 * papel, no nuestra lectura de su papel.
 */
export async function guardarAnalisis({ obraId, titulo, proveedor, archivo, items, iva, descuento, lineas, quien,
  modo = "contrato", b = null, fecha = null, totales = null }) {
  let ruta = null, nombre = null;
  if (archivo) {
    const limpio = String(archivo.name || "propuesta").replace(/[^\w.-]+/g, "_").slice(-60);
    ruta = `obra-${obraId}/analisis/${Date.now()}-${limpio}`;
    const { error } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { upsert: false });
    if (error) return { error: `No se pudo subir el archivo: ${error.message}` };
    nombre = archivo.name || limpio;
  }
  // La segunda cotización, cuando se comparan dos papeles entre sí.
  let rutaB = null, nombreB = null;
  if (b?.archivo) {
    const limpioB = String(b.archivo.name || "propuesta-b").replace(/[^\w.-]+/g, "_").slice(-60);
    rutaB = `obra-${obraId}/analisis/${Date.now()}-b-${limpioB}`;
    const { error } = await supabase.storage.from(BUCKET).upload(rutaB, b.archivo, { upsert: false });
    if (error) return { error: `No se pudo subir la segunda cotización: ${error.message}` };
    nombreB = b.archivo.name || limpioB;
  }

  const { data, error } = await supabase.from("obra_analisis").insert({
    obra_id: obraId, titulo: titulo || null, proveedor: proveedor || null,
    archivo_path: ruta, archivo_nombre: nombre,
    items: items || [], iva: Number(iva) || 0,
    // El descuento ofrecido al pie, entero: es lo que hay que acordarse de
    // pedir cuando llegue la factura.
    descuento: Number(descuento) || 0,
    modo,
    fecha_cotizacion: fecha || null, fecha_cotizacion_b: b?.fecha || null,
    // El pie del papel, tal como está escrito: es contra esto que se comprueba
    // la lectura, y sin él no hay con qué contrastarla.
    totales: totales || null, totales_b: b?.totales || null,
    items_b: b?.items || null, proveedor_b: b?.proveedor || null,
    descuento_b: Number(b?.descuento) || 0,
    archivo_b_path: rutaB, archivo_b_nombre: nombreB,
    creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  }).select().single();
  if (error) {
    if (ruta) await supabase.storage.from(BUCKET).remove([ruta]);
    return { error: falta(error) ? SIN_145 : error.message };
  }

  const filas = filasDeLineas(data.id, lineas, quien);
  if (filas.length) {
    let { error: e2 } = await supabase.from("obra_analisis_lineas").insert(filas);
    // Sin la 190 no hay dónde guardar los varios rubros de una diferencia, y
    // guardarla contra el primero sería mentir contra qué se midió: se dice.
    if (e2 && /\brubros\b/.test(e2.message) && falta(e2) && filas.some(f => f.rubros)) {
      // Y no queda un análisis sin sus diferencias: se saca lo recién guardado.
      await supabase.from("obra_analisis").delete().eq("id", data.id);
      if (ruta) await supabase.storage.from(BUCKET).remove([ruta]);
      return { error: "Para guardar una diferencia contra varios rubros falta correr la migración 190 en Supabase." };
    }
    // Sin la 155 el análisis entra igual, sin el texto del papel: vale más
    // guardarlo que frenarlo por una columna nueva.
    if (e2 && /texto_papel|unidad_papel|cantidad_papel|monto_papel|column|schema cache/i.test(e2.message)) {
      const sinPapel = filas.map(({ texto_papel, unidad_papel, cantidad_papel, monto_papel, ...r }) => r);
      ({ error: e2 } = await supabase.from("obra_analisis_lineas").insert(sinPapel));
    }
    if (e2) return { error: falta(e2) ? SIN_145 : e2.message, analisis: data };
  }
  return { analisis: data };
}

/** La decisión de una diferencia, con quién la tomó: eso es lo que vale después. */
export async function decidir(lineaId, decision, nota, quien) {
  return decidirVarias([lineaId], decision, nota, quien);
}

/**
 * LA MISMA DECISIÓN PARA VARIAS, DE UN SOLO VIAJE. Marcar un grupo entero iba
 * renglón por renglón, uno detrás de otro: treinta renglones eran treinta
 * viajes a la base con la pantalla trabada.
 */
export async function decidirVarias(lineaIds, decision, nota, quien) {
  const ids = (lineaIds || []).filter(x => x != null);
  if (!ids.length) return null;
  const campos = {
    decision,
    decidido_por: quien?.id ?? null, decidido_nombre: quien?.name || null,
    decidido_at: new Date().toISOString(),
    // DECIDIR ES HABER REVISADO. Marcar la decisión y que el renglón siguiera
    // apareciendo como "sin mirar" obligaba a hacer dos clics para decir una
    // sola cosa, y el que hace dos clics por renglón deja de hacerlos en el
    // quince.
    revisado_at: new Date().toISOString(),
    revisado_por: quien?.id ?? null, revisado_nombre: quien?.name || null,
  };
  // La nota solo se pisa cuando viene una: decidir no puede borrar lo que
  // alguien escribió sobre ese renglón.
  if (nota !== undefined && nota !== null) campos.nota = nota || null;
  let { error } = await supabase.from("obra_analisis_lineas").update(campos).in("id", ids);
  if (error && /revisado|column|schema cache/i.test(error.message)) {
    const { revisado_at, revisado_por, revisado_nombre, ...viejos } = campos;
    ({ error } = await supabase.from("obra_analisis_lineas").update(viejos).in("id", ids));
  }
  return error ? error.message : null;
}

/**
 * YA LA MIRÉ, AUNQUE TODAVÍA NO LA DECIDA.
 *
 * Revisar y decidir son dos cosas distintas. Hay renglones que uno mira,
 * entiende, y deja pendientes a propósito —"esto lo hablo con Jorge el lunes"—
 * y en la pantalla se veían igual que los que nadie abrió todavía. Al volver al
 * día siguiente no había forma de saber dónde se había quedado, así que se
 * empezaba de nuevo desde arriba: por eso los últimos renglones de una lista
 * larga no los revisaba nunca nadie.
 */
export async function marcarRevisada(lineaId, revisada, quien) {
  const { error } = await supabase.from("obra_analisis_lineas").update({
    revisado_at: revisada ? new Date().toISOString() : null,
    revisado_por: revisada ? (quien?.id ?? null) : null,
    revisado_nombre: revisada ? (quien?.name || null) : null,
  }).eq("id", lineaId);
  return error ? (/revisado|column|schema cache/i.test(error.message)
    ? "Falta correr la migración 153 para poder marcar lo revisado." : error.message) : null;
}

/**
 * CONTRA QUÉ RUBRO SE COMPARA ESTA DIFERENCIA.
 *
 * NOVA empareja por descripción y acierta casi siempre, pero "pintura de
 * fibrocemento" puede calzar con tres rubros parecidos y elegir el que no es.
 * Cuando pasa, todo lo que sigue sale mal: la cantidad contratada, el precio
 * contra el que se compara y la decisión de si ya estaba incluido.
 *
 * Y es la herramienta que faltaba para decir "esto ya estaba": no alcanza con
 * marcarlo, hay que poder señalar EN CUÁL rubro estaba, que es lo que el
 * proveedor va a pedir cuando vuelva a reclamarlo.
 */
export async function reEmparejar(lineaId, rubroId, recalculado = null) {
  // AL CAMBIAR EL RUBRO CAMBIA LO QUE EL RENGLÓN ES: un trabajo "nuevo" al que
  // se le señala su rubro pasa a ser el mismo trabajo a otro precio o con otra
  // cantidad, y lo que se cobra —o lo que queda a favor— es la diferencia, no
  // el monto entero. Sin rehacer la cuenta, la tarjeta sigue diciendo "no está
  // en el contrato" al lado del rubro que lo contiene.
  const campos = { obra_rubro_id: rubroId || null };
  if (recalculado) {
    campos.hallazgo = recalculado.hallazgo;
    campos.cantidad = recalculado.cantidad;
    campos.monto = recalculado.monto;
  }
  // Señalarle UN rubro a una diferencia que iba contra varios la deja contra
  // ese solo: la lista de antes se vacía. Sin la 190 esa columna no existe y
  // no hay nada que vaciar.
  let { error } = await supabase.from("obra_analisis_lineas").update({ ...campos, rubros: null }).eq("id", lineaId);
  if (error && /\brubros\b/.test(error.message) && falta(error)) {
    ({ error } = await supabase.from("obra_analisis_lineas").update(campos).eq("id", lineaId));
  }
  return error ? error.message : null;
}

/**
 * SACAR EL RENGLÓN DEL RUBRO: vuelve a ser lo que dice el papel, entero, y
 * queda como trabajo que no está en el contrato. `como` es lo que devuelve
 * fueraDelEmparejamiento(): acá no se calcula nada.
 */
export async function sacarDelRubro(lineaId, como) {
  const { rubros, ...campos } = como || {};
  let { error } = await supabase.from("obra_analisis_lineas").update({ ...campos, rubros: null }).eq("id", lineaId);
  // Sin la 190 no existe la lista de varios rubros: no hay nada que vaciar.
  if (error && /\brubros\b/.test(error.message) && falta(error)) {
    ({ error } = await supabase.from("obra_analisis_lineas").update(campos).eq("id", lineaId));
  }
  return error ? error.message : null;
}

/**
 * LAS LÍNEAS DE VARIOS ANÁLISIS, DE UN SOLO VIAJE. La lista de análisis las
 * pedía de a uno —una consulta por análisis, en fila— solo para decir cómo va
 * cada uno: con veinte análisis eran veinte viajes antes de mostrar nada.
 * @returns { porAnalisis: { [id]: lineas } }
 */
export async function lineasDeVarios(analisisIds = []) {
  const ids = [...new Set((analisisIds || []).filter(x => x != null))];
  if (!ids.length) return { porAnalisis: {} };
  const { data, error } = await supabase.from("obra_analisis_lineas")
    .select("*").in("analisis_id", ids).order("orden");
  if (error) return { porAnalisis: {}, error: falta(error) ? SIN_145 : error.message };
  const porAnalisis = Object.fromEntries(ids.map(id => [id, []]));
  for (const l of data || []) (porAnalisis[l.analisis_id] = porAnalisis[l.analisis_id] || []).push(l);
  // El mismo filtro que lineasDe: un renglón del papel, una sola vez.
  for (const id of Object.keys(porAnalisis)) porAnalisis[id] = sinRepetidas(porAnalisis[id]).lineas || [];
  return { porAnalisis };
}

/**
 * EL PRECIO QUE SE LE VA A COBRAR AL CLIENTE POR ESTA DIFERENCIA.
 *
 * Solo para lo que NO tiene precio en el contrato: si el rubro ya está
 * contratado, manda el precio que el cliente firmó y no hay nada que elegir.
 *
 * Puede ser un número puesto a mano o el precio de un rubro parecido que ya
 * está en el contrato —que es lo que se hace en obra—: si el cliente aceptó $12
 * el metro de resane, el resane del otro ambiente va a $12, y la orden se
 * defiende sola porque ese precio ya lo había aceptado. Por eso se guarda de
 * qué rubro salió: "este precio es el del rubro 4.12, que usted ya aprobó" es
 * una frase que cierra una discusión.
 */
export async function ponerPrecio(lineaId, precio, deRubro = null) {
  const { error } = await supabase.from("obra_analisis_lineas").update({
    precio_unitario: Number(precio) > 0 ? Number(precio) : null,
    precio_de_rubro: deRubro || null,
  }).eq("id", lineaId);
  return error ? (/precio_unitario|precio_de_rubro|column|schema cache/i.test(error.message)
    ? "Falta correr la migración 158 para poder ponerle precio a una diferencia." : error.message) : null;
}

/**
 * ESTOS RENGLONES YA SALIERON EN UNA ORDEN.
 *
 * Es lo único que hacía falta para no mandar dos veces lo mismo, y es mucho
 * menos que cerrar el análisis entero: los que no salieron siguen vivos, se
 * siguen decidiendo y arman la orden siguiente.
 */
export async function marcarEnOrden(ids = [], ordenId) {
  if (!ids.length) return null;
  const { error } = await supabase.from("obra_analisis_lineas")
    .update({ orden_cambio_id: ordenId }).in("id", ids);
  return error ? (/orden_cambio_id|column|schema cache/i.test(error.message)
    ? "Falta correr la migración 159 para armar la orden por partes." : error.message) : null;
}

/**
 * LO QUE NO SE VA A INSTALAR: un rubro del contrato que la cotización no trae y
 * se baja o se saca en la misma orden (bajasDelContrato.js).
 *
 * @param campos los de bajaDe()
 * @returns { linea } o { error }
 */
export async function agregarBaja(analisisId, campos, orden, quien) {
  const ahora = new Date().toISOString();
  const { data, error } = await supabase.from("obra_analisis_lineas").insert({ analisis_id: analisisId, ...campos, orden,
    decidido_por: quien?.id ?? null, decidido_nombre: quien?.name || null, decidido_at: ahora,
    revisado_at: ahora, revisado_por: quien?.id ?? null, revisado_nombre: quien?.name || null }).select().single();
  return error ? { error: falta(error) ? SIN_145 : error.message } : { linea: data };
}

/** Cuánto baja, cuando queda una parte. Solo si todavía no salió en una orden. */
export async function cambiarBaja(lineaId, { cantidad, monto }) {
  const { error } = await supabase.from("obra_analisis_lineas").update({ cantidad, monto })
    .eq("id", lineaId).eq("cantidad_papel", 0).is("orden_cambio_id", null);
  return error ? error.message : null;
}

/** Se queda en el contrato como estaba. Solo lo que se eligió a mano: lo que trajo la cotización no se borra. */
export async function sacarBaja(lineaId) {
  const { error } = await supabase.from("obra_analisis_lineas").delete()
    .eq("id", lineaId).eq("cantidad_papel", 0).is("orden_cambio_id", null);
  return error ? error.message : null;
}

/** Lo que se anotó sobre un renglón, que se puede escribir en cualquier momento. */
export async function anotar(lineaId, nota) {
  const { error } = await supabase.from("obra_analisis_lineas")
    .update({ nota: String(nota || "").trim() || null }).eq("id", lineaId);
  return error ? error.message : null;
}

export async function emparejarCon(lineaId, obraRubroId) {
  const { error } = await supabase.from("obra_analisis_lineas")
    .update({ obra_rubro_id: obraRubroId || null }).eq("id", lineaId);
  return error ? error.message : null;
}

export async function cerrarAnalisis(id, ordenCambioId = null) {
  const { error } = await supabase.from("obra_analisis").update({
    estado: "resuelto", orden_cambio_id: ordenCambioId, updated_at: new Date().toISOString(),
  }).eq("id", id);
  return error ? error.message : null;
}

export async function borrarAnalisis(a) {
  if (a.archivo_path) await supabase.storage.from(BUCKET).remove([a.archivo_path]);
  // Los papeles de una comparación de cotizaciones (218). Las órdenes de compra que salieron de ella
  // tienen su propia copia de la cotización: quedan como están.
  const papeles = (Array.isArray(a.papeles) ? a.papeles : []).map(p => p?.archivo_path).filter(Boolean);
  if (papeles.length) await supabase.storage.from(BUCKET).remove(papeles);
  // LO QUE ESTE ANÁLISIS DEJÓ EN BENEFICIOS SE VA CON ÉL.
  //
  // Sus eficiencias y su descuento viven en obra_beneficios con la marca del
  // análisis, y al borrarlo quedaban ahí sumando para siempre: un beneficio
  // huérfano, sin papel que lo sostenga, que nadie puede ir a verificar y que
  // nadie sabe de dónde salió. Peor que no tenerlo.
  await supabase.from("obra_beneficios").delete()
    .eq("obra_id", a.obra_id).like("nota", `%[dif:${a.id}]%`);
  const { error } = await supabase.from("obra_analisis").delete().eq("id", a.id);
  return error ? error.message : null;
}

/** Los enlaces a los papeles guardados, firmados de antemano. */
export async function enlacesDeAnalisis(lista = []) {
  const conPapel = lista.filter(a => a?.archivo_path).map(a => ({ id: a.id, storage_path: a.archivo_path }));
  if (!conPapel.length) return {};
  return enlacesFirmados(conPapel, BUCKET);
}

export const SIN_234 = "Falta la migración 234 en esta base para agregar otra cotización: avisale a Claude.";

/**
 * OTRA COTIZACIÓN EN LA MISMA COMPARACIÓN CONTRA EL CONTRATO (Hernán,
 * 16/12/2026: «quiero poder subir más y que estén identificadas»).
 *
 * El papel queda en `papeles` con su número, y sus diferencias entran al mismo
 * análisis marcadas con ese número. Si algo falla, no queda nada a medias: ni el
 * papel anotado sin sus diferencias, ni el archivo suelto.
 *
 * @returns { analisis, cuantas } o { error }
 */
export async function agregarCotizacion({ analisis, n, archivo, proveedor, items, iva, descuento, fecha, totales, lineas, quien, desde = 0 }) {
  if (!analisis?.id || !(n > 1)) return { error: "No se sabe a qué comparación se agrega." };
  let ruta = null, nombre = null;
  if (archivo) {
    const limpio = String(archivo.name || "cotizacion").replace(/[^\w.-]+/g, "_").slice(-60);
    ruta = `obra-${analisis.obra_id}/analisis/${Date.now()}-c${n}-${limpio}`;
    const { error } = await supabase.storage.from(BUCKET).upload(ruta, archivo, { upsert: false });
    if (error) return { error: `No se pudo subir el archivo: ${error.message}` };
    nombre = archivo.name || limpio;
  }
  const quitarArchivo = async () => { if (ruta) await supabase.storage.from(BUCKET).remove([ruta]); };

  // Primero las diferencias: si la base no tiene la 234, no se anota el papel.
  const filas = filasDeLineas(analisis.id, lineas, quien, { papel: n, desde });
  let puestas = [];
  if (filas.length) {
    const { data, error } = await supabase.from("obra_analisis_lineas").insert(filas).select("id");
    if (error) {
      await quitarArchivo();
      return { error: /\bpapel\b/.test(error.message) && falta(error) ? SIN_234 : falta(error) ? SIN_145 : error.message };
    }
    puestas = (data || []).map(x => x.id);
  }

  const papel = {
    n, proveedor: proveedor || "", archivo_path: ruta, archivo_nombre: nombre,
    items: items || [], iva: Number(iva) || 0, descuento: Number(descuento) || 0,
    fecha: fecha || null, totales: totales || null,
    agregado_nombre: quien?.name || null, agregado_at: new Date().toISOString(),
  };
  const antes = Array.isArray(analisis.papeles) ? analisis.papeles : [];
  const { data: a, error } = await supabase.from("obra_analisis")
    .update({ papeles: [...antes.filter(p => Number(p?.n) !== n), papel] })
    .eq("id", analisis.id).select().single();
  if (error) {
    if (puestas.length) await supabase.from("obra_analisis_lineas").delete().in("id", puestas);
    await quitarArchivo();
    return { error: falta(error) ? SIN_234 : error.message };
  }
  return { analisis: a, cuantas: filas.length };
}

/** Los enlaces a los papeles agregados de un análisis, firmados: { n: url }. */
export async function enlacesDeCotizaciones(analisis) {
  const otras = (Array.isArray(analisis?.papeles) ? analisis.papeles : [])
    .filter(p => p?.archivo_path && Number(p.n) > 1)
    .map(p => ({ id: Number(p.n), storage_path: p.archivo_path }));
  if (!otras.length) return {};
  return enlacesFirmados(otras, BUCKET);
}
