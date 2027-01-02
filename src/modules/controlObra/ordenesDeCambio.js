import { supabase } from "../../lib/supabase";
import { rubrosDeLaOrden } from "./rubrosDeLaOrden.js";
import { agruparOrdenesAprobadas } from "./agruparOrdenes.js";
import { frenoPorGastos, facturasDeLasPartidas } from "./gastosPorAprobar.js";
import { codigoDeLaRevision } from "./revisionesDeOrden.js";
import { siguienteNumero, numeroDeModificacion, numeroPrincipal, huecosQueSeCierran, codigoPrincipal } from "./numeracionDeOrdenes.js";
import { armarDirectorio } from "./directorioDelProyecto.js";
import { rutasDeAceptaciones } from "./aceptacionDeLaOrdenEnLaBase.js";

// Las órdenes de cambio: lo que se pactó después.
//
// El presupuesto aprobado es un contrato. Cuando el cliente pide un adicional
// —o se saca algo de la obra— la tentación es corregir la línea base a mano, y
// ahí se pierde para siempre la historia de por qué la obra costó lo que
// costó: al final nadie sabe si se gastó de más o si se pidió de más.
//
// El documento es el que la oficina ya usa y firma, con sus cuatro capítulos:
//
//   Encabezado    · N°, fecha, tipo, lugar, título, emitido por, proyecto,
//                   cliente.
//   CAPÍTULO I    · Argumentos de la solicitud y soportes gráficos.
//   CAPÍTULO II   · Propuesta: ADICIONES y REDUCCIONES con sus subtotales, y
//                   el total. El signo lo pone el sistema.
//   CAPÍTULO III  · Impacto en cronograma.
//   CAPÍTULO IV   · Revisión y aprobación: contratista, fiscalización y
//                   contratante, cada uno con fecha y comentarios.
//
// Nada de esto toca la línea base. Al aprobarse, su resultado entra al control
// como adicionales, en su propia columna.

/** El código que se cita en las actas: OC-01, y a veces OC-08A. */
// El código y el nombre de archivo viven en su propio módulo, probado: acá
// adentro no se los podría probar sin levantar Supabase.
export { codigoDe, nombreDelArchivo } from "./nombreOrden";
import { codigoDe } from "./nombreOrden";

/** Qué pasó con ella en obra, que no es lo mismo que en qué paso va el papel. */
export const EJECUCION = {
  ejecutado:    { label: "Ejecutado", color: "success" },
  no_ejecutado: { label: "No ejecutado", color: "muted" },
  por_definir:  { label: "Por definir", color: "warning" },
};

export const ESTADOS_ORDEN = {
  borrador:  { label: "Borrador",  color: "muted",   pista: "Todavía se está armando" },
  enviada:   { label: "Enviada",   color: "warning", pista: "Mandada para revisión y aprobación" },
  aprobada:  { label: "Aprobada",  color: "success", pista: "Aceptada: ya cuenta en el control" },
  rechazada: { label: "Rechazada", color: "danger",  pista: "No se hace" },
};

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");
const SIN_125 = "Falta correr la migración 125 en Supabase para guardar el costo de la partida.";

export async function cargarOrdenes(obraId) {
  const { data, error } = await supabase.from("ordenes_cambio")
    .select("*").eq("obra_id", obraId).order("numero", { ascending: false });
  if (error) return { ordenes: [], lineas: {}, sinTablas: falta(error) };

  const ids = (data || []).map(o => o.id);
  const lineas = {}, fotos = {};
  if (ids.length) {
    const [{ data: ls }, { data: fs }] = await Promise.all([
      supabase.from("orden_cambio_lineas").select("*").in("orden_id", ids).order("orden"),
      supabase.from("orden_cambio_fotos").select("*").in("orden_id", ids).order("orden"),
    ]);
    (ls || []).forEach(l => { (lineas[l.orden_id] = lineas[l.orden_id] || []).push(l); });
    (fs || []).forEach(f => { (fotos[f.orden_id] = fotos[f.orden_id] || []).push(f); });
  }
  return { ordenes: data || [], lineas, fotos, sinTablas: false };
}

/**
 * La siguiente, numerada sola: dos con el mismo número no se pueden citar.
 *
 * Toma el PRIMER NÚMERO LIBRE, no "el último más uno": las órdenes guardan su
 * orden, y si se borró la OC-04 la que se crea ahora es la OC-04 y no una
 * OC-05 con un hueco antes. Las modificaciones no cuentan: llevan letra.
 */
export async function crearOrden(obraId, datos, quien) {
  const { data: existentes } = await supabase.from("ordenes_cambio")
    .select("numero,codigo,revision_de").eq("obra_id", obraId);
  const numero = siguienteNumero(existentes || []);

  const { data, error } = await supabase.from("ordenes_cambio").insert({
    obra_id: obraId, numero,
    codigo: codigoPrincipal(numero),
    titulo: datos.titulo?.trim() || `Orden de cambio N°${numero}`,
    tipo: datos.tipo?.trim() || null,
    lugar: datos.lugar?.trim() || "Quito",
    fecha: datos.fecha || new Date().toISOString().split("T")[0],
    emitido_por: datos.emitido_por?.trim() || quien?.name || null,
    justificacion: datos.justificacion?.trim() || null,
    // Los soportes también entran al crearla: NOVA los redacta junto con la
    // justificación, y la pantalla de la orden ya los edita y el PDF ya los
    // imprime. Se perdían acá, en el único paso que no los guardaba.
    soportes: datos.soportes?.trim() || null,
    // Qué mueve la orden —puede ser más de una— y el honorario del contrato.
    afecta: Array.isArray(datos.afecta) ? datos.afecta : [],
    // A cuál reemplaza, si esta sale a corregir una que se anuló.
    reemplaza_a: datos.reemplaza_a || null,
    honorarios_pct: Number(datos.honorarios_pct) > 0 ? Number(datos.honorarios_pct) : null,
    contratista_nombre: datos.contratista_nombre?.trim() || "HCARQ SA",
    created_by: quien?.id ?? null, created_nombre: quien?.name || null,
  }).select().single();
  if (error && /afecta|honorarios_pct|schema cache/i.test(error.message)) {
    // Sin la 149 la orden se crea igual, sin esos dos datos: no vale la pena
    // frenar una orden entera por un campo nuevo.
    const { data: d2, error: e2 } = await supabase.from("ordenes_cambio").insert({
      obra_id: obraId, numero,
      codigo: codigoPrincipal(numero),
      titulo: datos.titulo?.trim() || `Orden de cambio N°${numero}`,
      tipo: datos.tipo?.trim() || null,
      lugar: datos.lugar?.trim() || "Quito",
      fecha: datos.fecha || new Date().toISOString().split("T")[0],
      emitido_por: datos.emitido_por?.trim() || quien?.name || null,
      justificacion: datos.justificacion?.trim() || null,
      // Los soportes también entran al crearla: NOVA los redacta junto con la
      // justificación, y la pantalla de la orden ya los edita y el PDF ya los
      // imprime. Se perdían acá, en el único paso que no los guardaba.
      soportes: datos.soportes?.trim() || null,
      contratista_nombre: datos.contratista_nombre?.trim() || "HCARQ SA",
      created_by: quien?.id ?? null, created_nombre: quien?.name || null,
    }).select().single();
    if (e2) return { error: e2.message };
    return { orden: d2 };
  }
  if (error) return { error: falta(error) ? "Falta correr la migración 056." : error.message };
  return { orden: data };
}

/**
 * UNA MODIFICACIÓN DE UNA ORDEN QUE YA SALIÓ DE LA OFICINA: OC-04 → OC-04-A.
 *
 * Una orden enviada o aprobada no se edita: lo que el cliente tiene en la mano
 * es lo que dice el sistema, y si después cambia un precio sin que cambie el
 * papel, nadie puede saber qué fue lo que se aprobó. Para cambiarla se hace
 * una modificación, que lleva su mismo número y una letra.
 *
 * Nace en borrador y con las partidas de la que revisa, porque casi nunca se
 * rehace todo: se agregan cuarenta metros, se cambia un acabado, se saca un
 * renglón. Empezar de cero obligaría a volver a escribir quince partidas para
 * cambiar una, y lo que se hace entonces es no revisar: se manda una orden
 * nueva por el mismo trabajo y el cliente recibe dos papeles que se pisan.
 *
 * La original no se toca hasta que la revisión se apruebe: hasta ese día la que
 * manda sigue siendo ella, con sus rubros en el control y su PDF firmado.
 */
export async function crearRevision(orden, ordenes, quien) {
  // UNA MODIFICACIÓN NO CONSUME NÚMERO. Es la misma orden con una letra
  // —OC-04-A, OC-04-B—, y la orden que venga después sigue la serie como si
  // nada. Su número interno va por encima de mil, solo para que la base no
  // tenga dos iguales: el que se ve es el de su orden.
  const { data: existentes } = await supabase.from("ordenes_cambio")
    .select("numero").eq("obra_id", orden.obra_id);
  const numero = numeroDeModificacion(existentes || []);
  const codigo = codigoDeLaRevision(orden, ordenes || []);

  const { data, error } = await supabase.from("ordenes_cambio").insert({
    obra_id: orden.obra_id, numero, codigo,
    titulo: orden.titulo, tipo: orden.tipo, lugar: orden.lugar,
    fecha: new Date().toISOString().split("T")[0],
    emitido_por: quien?.name || orden.emitido_por || null,
    justificacion: orden.justificacion,
    afecta: orden.afecta || [], honorarios_pct: orden.honorarios_pct,
    contratista_nombre: orden.contratista_nombre || "HCARQ SA",
    revision_de: orden.id,
    created_by: quien?.id ?? null, created_nombre: quien?.name || null,
  }).select().single();
  if (error) {
    return { error: /revision_de|column|schema cache/i.test(error.message)
      ? "Falta correr la migración 157 para poder revisar una orden aprobada." : error.message };
  }

  // Las partidas de la que se revisa, tal como quedaron aprobadas.
  const { data: lineas } = await supabase.from("orden_cambio_lineas")
    .select("*").eq("orden_id", orden.id).order("orden");
  const filas = (lineas || []).map(({ id, orden_id, created_at, ...l }) => ({ ...l, orden_id: data.id }));
  if (filas.length) await supabase.from("orden_cambio_lineas").insert(filas);

  return { orden: data, cuantas: filas.length };
}

/**
 * El visto del Director, antes de que la orden salga al cliente.
 *
 * Quien arma la orden suele ser el residente, y lo que viaja es un precio: una
 * vez que el cliente lo vio, bajarlo es una negociación y subirlo es
 * imposible. Ese control existe en la oficina pero vive en un WhatsApp —"¿la
 * mando?" / "dale"— que seis meses después no encuentra nadie.
 *
 * No mueve el estado: `estado` cuenta dónde está la orden frente al CLIENTE, y
 * meter ahí un paso interno mezcla dos conversaciones en una sola columna.
 */
export async function pedirVisto(ordenId) {
  const { error } = await supabase.from("ordenes_cambio")
    .update({ visto_pedido_at: new Date().toISOString() }).eq("id", ordenId);
  return error ? (falta(error) ? "Falta correr la migración 078." : error.message) : null;
}

/**
 * PEDIR EL VISTO DE VERDAD: con una tarea, un correo y la orden adjunta.
 *
 * Marcar una fecha en la orden no es pedir nada. El Director se enteraba
 * porque alguien se acordaba de escribirle, y mientras tanto el precio no sale
 * y el trabajo no se ejecuta. Es el mismo agujero que tenía el acta.
 *
 * Va por la misma puerta que el visto de una compra: una tarea de aprobación
 * con su llave, el correo con el PDF, y dos botones que se contestan desde el
 * teléfono. Lo que se aprueba acá es que el precio puede salir al cliente —no
 * que el cliente lo aceptó—, que es la confusión que había.
 *
 * @param pdf  { nombre, contenido } el PDF de la orden, armado por la pantalla
 *   (acá no hay librería de PDF ni los enlaces firmados de los soportes).
 */
export async function pedirElVistoAlDirector(orden, quien, pdf = null) {
  const e = await pedirVisto(orden.id);
  if (e) return { error: e };

  // Quién da el visto: el Director. Si hubiera más de uno, el primero activo;
  // sin ninguno no hay a quién pedírselo y vale la pena decirlo.
  const { data: duenos } = await supabase.from("usuarios")
    .select("id,nombre,email,rol,activo").eq("rol", "owner").eq("activo", true);
  const director = (duenos || []).find(u => String(u.email || "").trim());
  if (!director) return { error: "No hay un Director con correo cargado a quien pedirle el visto." };

  // La tarea es el registro y el aviso: aparece en su tablero, entra al
  // resumen de la mañana y es la que lleva la llave del enlace del correo.
  const { data: tarea, error: errT } = await supabase.from("tasks").insert({
    title: `Dar el visto: ${codigoDe(orden)} · ${orden.titulo || ""}`.slice(0, 200),
    lead_id: orden.lead_id ?? null, assignee_id: director.id,
    type: "Gestión", status: "en-progreso",
    priority: orden.fecha_limite_aprobacion ? "urgente" : "media",
    due_date: orden.fecha_limite_aprobacion ? String(orden.fecha_limite_aprobacion).slice(0, 10) : null,
    notes: `Orden de cambio ${codigoDe(orden)}. Aprobar acá es dejar que el precio salga al cliente, `
      + "no que el cliente lo haya aceptado.",
    created_by: quien?.id ?? null,
    es_aprobacion: true, aprobacion_estado: "pendiente",
    orden_cambio_id: orden.id,
    // Si la devuelve, le toca a quien la armó.
    aprob_no_para: quien?.id ?? null,
  }).select().single();
  if (errT) {
    return { error: /column|schema cache/i.test(errT.message)
      ? "Falta correr la migración 133 para pedir el visto por correo." : errT.message };
  }

  const r = await fetch("/api/aviso?de=aprobar", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tareaId: tarea.id, adjunto: pdf, conAdjuntos: false }),
  });
  const d = await r.json().catch(() => ({}));
  if (d?.error) return { ok: true, aviso: `La tarea quedó en el tablero de ${director.nombre}, pero el correo no salió: ${d.error}` };
  return { ok: true, pedidoA: director.nombre };
}

export async function darVisto(orden, quien, comentario) {
  const { error } = await supabase.from("ordenes_cambio").update({
    visto_at: new Date().toISOString(),
    visto_por: quien?.id ?? null, visto_nombre: quien?.name || null,
    visto_comentario: comentario?.trim() || null,
  }).eq("id", orden.id);
  return error ? (falta(error) ? "Falta correr la migración 078." : error.message) : null;
}

export async function quitarVisto(ordenId) {
  const { error } = await supabase.from("ordenes_cambio")
    .update({ visto_at: null, visto_por: null, visto_nombre: null, visto_comentario: null }).eq("id", ordenId);
  return error ? error.message : null;
}

export async function guardarOrden(id, campos) {
  const { error } = await supabase.from("ordenes_cambio")
    .update({ ...campos, updated_at: new Date().toISOString() }).eq("id", id);
  return error ? error.message : null;
}

/**
 * Borrarla, con todo lo que dejó puesto.
 *
 * Una orden aprobada metió rubros en el control de obra. Si se borra la orden
 * y esos rubros se quedan, aparecen en el presupuesto sin que exista ya el
 * papel que los justifica: nadie puede explicar de dónde salieron y el total
 * de la obra tiene una plata que no está en ningún contrato. Se van con ella.
 *
 * Los soportes también: son archivos de una orden que ya no existe.
 */
export async function borrarOrden(id) {
  // CON GASTOS ASIGNADOS NO SE BORRA (236): se perderían. Se reasignan antes.
  const { data: suyas } = await supabase.from("orden_cambio_lineas").select("id").eq("orden_id", id);
  const freno = await frenoDeLasPartidas((suyas || []).map(l => l.id), "esta orden");
  if (freno) return freno;
  const { data: laOrden } = await supabase.from("ordenes_cambio").select("obra_id").eq("id", id).maybeSingle();
  await supabase.from("obra_rubros").delete().eq("orden_cambio_id", id);
  // Lo que la orden prometía de beneficio se va con ella. Lo ya comprado se
  // queda —fue plata de verdad— y pierde la referencia a la orden sola.
  await supabase.from("obra_beneficios").delete().eq("orden_cambio_id", id).eq("estado", "previsto");
  const { data: cots } = await supabase.from("orden_cambio_cotizaciones").select("archivo_path").eq("orden_id", id);
  const papeles = (cots || []).map(c => c.archivo_path).filter(Boolean);
  if (papeles.length) await supabase.storage.from("task-files").remove(papeles);
  await supabase.from("obra_rubros").update({ anulado_por_oc: null }).eq("anulado_por_oc", id);
  const { data: fotos } = await supabase.from("orden_cambio_fotos").select("storage_path").eq("orden_id", id);
  const rutas = (fotos || []).map(f => f.storage_path).filter(Boolean);
  if (rutas.length) await supabase.storage.from("task-files").remove(rutas);
  // La aceptación del cliente (249) es un papel de esta orden: se anota antes,
  // y se quita del depósito recién cuando la orden de verdad se borró.
  const aceptaciones = await rutasDeAceptaciones(id);
  const { error } = await supabase.from("ordenes_cambio").delete().eq("id", id);
  if (error) return error.message;
  if (aceptaciones.length) await supabase.storage.from("task-files").remove(aceptaciones);
  // LAS QUE LE SIGUEN OCUPAN SU LUGAR, si todavía no salieron de la oficina.
  // Borrar la OC-04 con una OC-05 en borrador deja una 05 sin 04: la 05 baja.
  if (laOrden?.obra_id) await cerrarHuecos(laOrden.obra_id);
  return null;
}

/**
 * CERRAR LOS HUECOS DE LA NUMERACIÓN.
 *
 * Solo baja las órdenes que todavía están en borrador y nunca se mandaron: el
 * número de una orden enviada o aprobada está en un papel que alguien tiene, y
 * ese no se cambia. Va de menor a mayor para que ninguna pise a otra.
 *
 * @returns { cambios: [{ codigoDe, codigoA }] } o { error }
 */
export async function cerrarHuecos(obraId) {
  const { data, error } = await supabase.from("ordenes_cambio")
    .select("id,numero,codigo,estado,anulada,revision_de,visto_pedido_at,visto_at").eq("obra_id", obraId);
  if (error) return { error: error.message, cambios: [] };
  const plan = huecosQueSeCierran(data || []);
  for (const p of plan) {
    const { error: e } = await supabase.from("ordenes_cambio")
      .update({ numero: p.a, codigo: p.codigoA }).eq("id", p.id);
    if (e) return { error: e.message, cambios: [] };
  }
  return { cambios: plan };
}

/** El ITEM de la tabla: ADIC-01, ADIC-02, RED-01… numerado por su lado. */
export function siguienteItem(lineas = [], tipo) {
  const prefijo = tipo === "quita" ? "RED" : "ADIC";
  const n = lineas.filter(l => l.tipo === tipo).length + 1;
  return `${prefijo}-${String(n).padStart(2, "0")}`;
}

export async function agregarLinea(ordenId, linea, yaPuestas = []) {
  const tipo = linea.tipo === "quita" ? "quita" : "aumenta";
  const fila = {
    orden_id: ordenId, tipo,
    item: linea.item?.trim() || siguienteItem(yaPuestas, tipo),
    rubro_codigo: linea.rubro_codigo?.trim() || null,
    obra_rubro_id: linea.obra_rubro_id ? Number(linea.obra_rubro_id) : null,
    capitulo: linea.capitulo || null,
    descripcion: linea.descripcion.trim(),
    especificacion: linea.especificacion?.trim() || null,
    unidad: linea.unidad || null,
    cantidad: Number(linea.cantidad) || 0,
    precio_unitario: Number(linea.precio_unitario) || 0,
    orden: Number(linea.orden) || 0,
    obra_rubro_id: linea.obra_rubro_id || null,
  };
  // El costo y la cotización de donde salió son de la 125. Sin ella la
  // partida entra igual —sin la partida no hay orden— y se avisa que el costo
  // no quedó guardado.
  const tieneCosto = linea.costo_unitario !== undefined && linea.costo_unitario !== null && linea.costo_unitario !== "";
  if (tieneCosto) fila.costo_unitario = Number(linea.costo_unitario) || 0;
  if (linea.cotizacion_id) fila.cotizacion_id = Number(linea.cotizacion_id);
  // LA CLASE SE GUARDA AL NACER LA PARTIDA: trabajo nuevo, o más cantidad de
  // un rubro del contrato. Quien arma la orden lo sabe —Diferencias lo trae
  // dicho— y si no lo dice se deduce de lo único seguro: una adición que
  // apunta a un rubro es más de ese rubro. Una reducción no la necesita.
  if (tipo !== "quita") {
    fila.clase = linea.clase === "nuevo" || linea.clase === "mas" ? linea.clase
      : (fila.obra_rubro_id || fila.rubro_codigo ? "mas" : "nuevo");
  }
  let { data, error } = await supabase.from("orden_cambio_lineas").insert(fila).select().single();
  // Sin la 168 la partida entra igual —sin la partida no hay orden—, y su
  // clase se deduce cada vez del rubro al que apunta.
  if (error && /clase/i.test(error.message || "") && "clase" in fila) {
    delete fila.clase;
    ({ data, error } = await supabase.from("orden_cambio_lineas").insert(fila).select().single());
  }
  if (error && falta(error) && (tieneCosto || fila.cotizacion_id)) {
    const { costo_unitario, cotizacion_id, ...sinCosto } = fila;
    ({ data, error } = await supabase.from("orden_cambio_lineas").insert(sinCosto).select().single());
    if (!error) return { linea: data, sinCosto: true };
  }
  return error ? { error: error.message } : { linea: data };
}

/** Los tres números del CAPÍTULO II, que es lo que se firma. */
export function subtotales(lineas = []) {
  const suma = t => lineas.filter(l => l.tipo === t)
    .reduce((s, l) => s + (Number(l.cantidad) || 0) * (Number(l.precio_unitario) || 0), 0);
  const adiciones = suma("aumenta");
  const reducciones = suma("quita");
  return { adiciones, reducciones, total: adiciones - reducciones };
}

/**
 * Corregir una partida ya guardada.
 *
 * Una orden de cambio se arma de a poco: el argumento el día del problema, las
 * partidas cuando llega la cotización, y el precio cambia una vez más antes de
 * mandarla. Sin esto la única manera de corregir una cantidad era borrar la
 * línea y volver a escribirla entera.
 */
export async function guardarLinea(id, campos) {
  const limpio = {};
  if (campos.descripcion != null) limpio.descripcion = String(campos.descripcion).trim();
  if (campos.unidad != null) limpio.unidad = String(campos.unidad).trim() || null;
  if (campos.cantidad != null) limpio.cantidad = Number(campos.cantidad) || 0;
  if (campos.precio_unitario != null) limpio.precio_unitario = Number(campos.precio_unitario) || 0;
  // Vacío borra el costo: "no sé lo que cuesta" no es lo mismo que cero.
  if (campos.costo_unitario !== undefined) {
    limpio.costo_unitario = campos.costo_unitario === "" || campos.costo_unitario === null ? null : Number(campos.costo_unitario) || 0;
  }
  // Lo que además cambia al seguirla en la ventana (seguirLaOrden.js): si
  // suma o resta, a qué rubro del contrato apunta, y su lugar en el cuadro.
  if (campos.tipo != null) limpio.tipo = campos.tipo === "quita" ? "quita" : "aumenta";
  if (campos.obra_rubro_id !== undefined) limpio.obra_rubro_id = Number(campos.obra_rubro_id) || null;
  if (campos.rubro_codigo !== undefined) limpio.rubro_codigo = String(campos.rubro_codigo || "").trim() || null;
  if (campos.orden != null) limpio.orden = Number(campos.orden) || 0;
  if (campos.item != null) limpio.item = String(campos.item).trim() || null;
  if (campos.clase === "nuevo" || campos.clase === "mas") limpio.clase = campos.clase;
  if (!Object.keys(limpio).length) return {};
  const { error } = await supabase.from("orden_cambio_lineas").update(limpio).eq("id", id);
  if (error && falta(error) && "costo_unitario" in limpio) return { error: SIN_125 };
  return error ? { error: error.message } : {};
}

/**
 * Los gastos asignados a estas partidas (migración 236). Sin la 236 la
 * columna no existe y no hay nada que frenar.
 */
async function frenoDeLasPartidas(ids = [], que = "esta partida") {
  if (!ids.length) return "";
  const { data, error } = await supabase.from("obra_asignaciones")
    .select("orden_cambio_linea_id,monto").in("orden_cambio_linea_id", ids);
  if (error) return falta(error) ? "" : error.message;
  return frenoPorGastos(ids, data || [], que);
}

export async function borrarLinea(id) {
  const freno = await frenoDeLasPartidas([id]);
  if (freno) return freno;
  const { error } = await supabase.from("orden_cambio_lineas").delete().eq("id", id);
  return error ? error.message : null;
}

/**
 * Aprobar una orden: recién acá toca el control de obra.
 *
 * Lo que la orden agrega entra como rubro de la obra con `origen` en
 * 'orden_cambio', para que se vea aparte de la línea base y se pueda decir en
 * cualquier momento "esto es contrato y esto se pactó después". Lo que quita
 * Lo que QUITA, cuando apunta a un rubro del presupuesto, no entra como una
 * línea negativa al final: marca ese rubro como anulado. El neto es el mismo,
 * pero la lectura cambia por completo —antes el rubro seguía ahí con su monto
 * entero, como si se fuera a hacer, y alguien lo planificaba y lo compraba. La
 * plata estaba corregida; la obra no se enteraba.
 *
 * Se marca y no se borra: un presupuesto es un documento con historia, y el
 * día que alguien pregunte por qué no se hizo la mampostería del eje 4, la
 * respuesta tiene que estar a la vista con el número de la orden.
 *
 * Una quita escrita a mano —sin rubro al que apuntar— sigue entrando en
 * negativo: no hay nada que tachar.
 */
export async function aprobarOrden(orden, lineas, quien, { aprobada_por, observaciones } = {}) {

  // EN LA BASE DEL CONTROL, QUE ES CON IVA.
  //
  // La orden se arma SIN IVA —así se cotiza, así se mide su margen y así va el
  // documento que firma el cliente, con el IVA al pie—. El control de
  // presupuesto, en cambio, tiene sus rubros con el impuesto adentro: es
  // contra eso que se descuenta lo que se gasta.
  //
  // Metiendo la línea tal cual, el adicional entraba un 15% corto y el
  // contrato vigente quedaba corto con él, sin que nada lo dijera.
  const { data: unRubro } = await supabase.from("obra_rubros")
    .select("iva_pct").eq("obra_id", orden.obra_id).not("iva_pct", "is", null).limit(1).maybeSingle();
  const iva = Number(unRubro?.iva_pct) || 0;

  // EL HONORARIO SALE DEL CONTRATO DE LA OBRA, salvo que la orden traiga el
  // suyo: por eso hace falta la obra.
  const { data: laObra } = await supabase.from("obras")
    .select("honorarios_pct").eq("id", orden.obra_id).maybeSingle();
  // AL CAPÍTULO DE HONORARIOS QUE LA OBRA YA TIENE, con el nombre que le puso
  // su presupuesto: en Plaza Lagos se llama "HONORARIOS Y CARGOS" y en el
  // Aéreo "HONORARIOS". Creando uno nuevo a nombre fijo, la obra terminaría con
  // dos capítulos de honorarios y el del contrato en uno y el de las órdenes en
  // el otro, que es la forma más segura de que alguien sume solo la mitad.
  const { data: capHon } = await supabase.from("obra_rubros")
    .select("capitulo,capitulo_orden").eq("obra_id", orden.obra_id)
    .ilike("capitulo", "%honorario%").order("capitulo_orden").limit(1).maybeSingle();

  // LAS FILAS SE ARMAN EN UN SOLO LUGAR: una por partida, todas en el capítulo
  // de la orden, y el honorario aparte en el suyo. Es la misma cuenta que corre
  // el servidor cuando el cliente firma por su enlace (api/portal.js), y está
  // probada contra ella fila por fila: acá solo se trae lo que hay que leer de
  // la base.
  const filas = rubrosDeLaOrden({ orden, lineas, iva, obra: laObra, capHon });

  if (filas.length) {
    let { error } = await supabase.from("obra_rubros").insert(filas);
    // Sin la 236 entra igual, sin la partida: los gastos que esperaban en ella
    // quedan para reasignar. Y sin las columnas de la Fase 2, sin distinguirse.
    if (error && /column|schema cache/i.test(error.message)) {
      const sinPartida = filas.map(({ orden_cambio_linea_id, ...resto }) => resto);
      ({ error } = await supabase.from("obra_rubros").insert(sinPartida));
      if (error && /column|schema cache/i.test(error.message)) {
        const limpias = sinPartida.map(({ origen, orden_cambio_id, ...resto }) => resto);
        ({ error } = await supabase.from("obra_rubros").insert(limpias));
      }
    }
    if (error) return error.message;
  }

  // EN EL CONTROL MANDA LA ÚLTIMA VERSIÓN. Aprobar una revisión saca del
  // control los rubros de la versión anterior: si quedaran las dos, el contrato
  // vigente sumaría el mismo trabajo dos veces. La vieja no se borra —queda con
  // su PDF y sus firmas, que es lo que se firmó ese día— pero deja de contar.
  if (orden.revision_de) {
    await supabase.from("obra_rubros").delete().eq("orden_cambio_id", orden.revision_de);
    await supabase.from("obra_rubros").update({ anulado_por_oc: null }).eq("anulado_por_oc", orden.revision_de);
    await guardarOrden(orden.revision_de, { reemplazada_at: new Date().toISOString() });
  }

  const quedo = await guardarOrden(orden.id, {
    estado: "aprobada",
    aprobada_at: new Date().toISOString(),
    // Aprobar deja también el visto interno: son la misma decisión. Separados,
    // alguien "daba el visto", la orden seguía en borrador, y el consolidado
    // —que suma solo las aprobadas— no la contaba. Dos botones para una cosa
    // y un total que no cuadra.
    visto_at: orden.visto_at || new Date().toISOString(),
    visto_por: orden.visto_por ?? (quien?.id ?? null),
    visto_nombre: orden.visto_nombre || quien?.name || null,
    contratante_nombre: aprobada_por?.trim() || orden.contratante_nombre || null,
    contratante_fecha: new Date().toISOString().split("T")[0],
    contratante_comentario: observaciones?.trim() || orden.contratante_comentario || null,
    ejecucion: orden.ejecucion === "por_definir" ? "ejecutado" : orden.ejecucion,
  });
  // Y SUS RUBROS QUEDAN CON SU AGRUPACIÓN —«OC-01 · título»—, que es contra lo
  // que se pide una compra. Sin eso estaban en el control y no había desde
  // dónde comprarles nada. Si esto falla la orden ya está aprobada: se
  // acomoda sola la próxima vez que alguien abra la obra o un pedido.
  if (!quedo) await agruparOrdenesAprobadas(orden.obra_id).catch(() => 0);
  return quedo;
}

/**
 * ANULAR UNA ORDEN: deshacer lo que hizo aprobarla, y dejar escrito por qué.
 *
 * Una orden aprobada con un error —una cantidad mal medida, un precio viejo, el
 * rubro equivocado— no se corrige editándola: ya está firmada y el cliente tiene
 * su copia. Se anula y se emite otra que la reemplaza.
 *
 * Hasta ahora el botón marcaba la casilla y nada más: los rubros que la orden
 * había metido al control seguían ahí, sumando al contrato vigente. La anulada
 * y su reemplazo quedaban las dos adentro, el contrato inflado por el valor
 * entero de la anulada, y nada que lo dijera. Anular tiene que deshacer lo que
 * hizo aprobar, igual que desaprobar.
 *
 * La orden NO se borra ni cambia de estado: queda aprobada y anulada, que es la
 * verdad —se aprobó, y después se anuló—. Todo lo que cuenta plata ya filtra
 * por `anulada`, así que deja de sumar sola.
 */
export async function anularOrden(orden, quien, motivo) {
  const { error } = await supabase.from("obra_rubros").delete().eq("orden_cambio_id", orden.id);
  if (error) return error.message;
  // Las viejas tachaban un rubro del contrato en vez de restar con una línea
  // propia: ese rubro vuelve, porque el trabajo se sigue haciendo.
  await supabase.from("obra_rubros").update({ anulado_por_oc: null }).eq("anulado_por_oc", orden.id);
  return guardarOrden(orden.id, {
    anulada: true,
    anulada_at: new Date().toISOString(),
    anulada_por: quien?.id ?? null,
    anulada_nombre: quien?.name || null,
    anulada_motivo: String(motivo || "").trim() || null,
  });
}

/**
 * Deshacer la anulación: vuelve a estar en revisión, no aprobada.
 *
 * Sus rubros se fueron del control al anularla y la única forma de meterlos de
 * nuevo es el camino de siempre, que es aprobarla. Devolverla directo a
 * "aprobada" dejaría una orden aprobada sin un solo rubro en el control, que es
 * peor que el problema que esto arregla.
 */
export async function desanularOrden(orden) {
  return guardarOrden(orden.id, {
    anulada: false, anulada_at: null, anulada_por: null, anulada_nombre: null, anulada_motivo: null,
    estado: orden.estado === "aprobada" ? "enviada" : orden.estado,
    aprobada_at: orden.estado === "aprobada" ? null : orden.aprobada_at,
  });
}

/** Deshacer: se van sus rubros y vuelve a estar en revisión. */
export async function desaprobarOrden(orden) {
  await supabase.from("obra_rubros").delete().eq("orden_cambio_id", orden.id);
  // Y si esta orden es de las viejas, que tachaban un rubro del contrato en vez
  // de restar con una línea propia, ese rubro vuelve: deshacer la aprobación
  // tiene que dejar las cosas como estaban, también de ese lado.
  await supabase.from("obra_rubros").update({ anulado_por_oc: null }).eq("anulado_por_oc", orden.id);
  return guardarOrden(orden.id, { estado: "enviada", aprobada_at: null, contratante_fecha: null });
}

/** Mandar el documento por correo. Queda escrito a quién y cuándo. */
/**
 * @param aprobadores [{nombre, email, rol}] — los que TIENEN QUE FIRMAR.
 *   Cada uno recibe su propio enlace: la firma es de alguien, y con una llave
 *   compartida cualquiera podría aprobar en nombre de los otros. Los demás
 *   reciben la misma orden sin botón, de puro informativa.
 */
export async function enviarOrden(orden, destinatarios, cuerpo, quien, aprobadores = [], motivo = "envio") {
  const limpios = (destinatarios || []).map(d => String(d).trim()).filter(Boolean);
  const firman = (aprobadores || []).filter(a => a?.email);
  if (!limpios.length && !firman.length) return { error: "No hay a quién mandársela." };

  // UN BORRADOR NO SE MANDA. Ahora una orden se puede guardar sin partidas
  // —el argumento se escribe el día del problema y el precio llega después—,
  // así que hay que atajar el caso acá: lo que recibiría el cliente sería un
  // documento formal con el cuadro de partidas vacío.
  const { count } = await supabase.from("orden_cambio_lineas")
    .select("id", { count: "exact", head: true }).eq("orden_id", orden.id);
  if (!count) return { error: "Esta orden todavía no tiene partidas: es un borrador. Agregale las partidas antes de mandarla." };

  const r = await fetch("/api/aviso?de=orden", {
    method: "POST", headers: { "Content-Type": "application/json" },
    // QUIÉN LA MANDA, para que la respuesta le llegue a él.
    //
    // El remitente es una casilla de avisos que nadie lee. Una orden de cambio
    // se discute —"esto no es así", "¿de dónde sale ese precio?"— y el cliente
    // contesta apretando Responder, como contesta todo el mundo. Sin esto esa
    // respuesta se perdía, y además un correo que no se puede responder tiene
    // más chance de terminar en no deseados.
    body: JSON.stringify({ orden_id: orden.id, destinatarios: limpios, cuerpo, aprobadores: firman,
      de: quien?.email ? { nombre: quien.name || "", email: quien.email } : null }),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) return { error: datos.error || "No se pudo mandar el correo." };

  // LA CONSTANCIA, CON TODOS LOS QUE LO RECIBIERON. Al insistir los
  // destinatarios iban vacíos —los firmantes viajaban aparte— y el registro
  // decía que se había mandado a nadie.
  const constancia = {
    orden_id: orden.id,
    destinatarios: [...new Set([...limpios, ...firman.map(f => String(f.email).trim())])],
    enviado_por: quien?.id ?? null, enviado_nombre: quien?.name || null,
  };
  const { error: eC } = await supabase.from("orden_cambio_envios").insert({ ...constancia, motivo, cuerpo: cuerpo || null });
  // Sin la migración 166 no están motivo ni cuerpo: la constancia se guarda igual.
  if (eC && /column|schema cache/i.test(eC.message)) await supabase.from("orden_cambio_envios").insert(constancia);
  if (orden.estado === "borrador") {
    await guardarOrden(orden.id, { estado: "enviada", enviada_at: new Date().toISOString() });
  }
  // LA MODIFICACIÓN REEMPLAZA A LA QUE TODAVÍA NO SE APROBÓ, DESDE QUE SALE.
  //
  // Si la OC-04 está enviada y sin firmar y sale la OC-04-A, el cliente tiene
  // dos papeles por el mismo cambio y dos enlaces para aprobar. La anterior
  // deja de valer en este momento: su enlace se cierra y dice cuál la
  // reemplaza. Una que ya estaba APROBADA es distinta —sigue mandando en el
  // control hasta que el cliente apruebe la modificación—, y esa se reemplaza
  // recién al aprobarse.
  if (orden.revision_de) {
    const { data: anterior } = await supabase.from("ordenes_cambio")
      .select("id,estado,reemplazada_at").eq("id", orden.revision_de).maybeSingle();
    if (anterior && anterior.estado !== "aprobada" && !anterior.reemplazada_at) {
      await guardarOrden(anterior.id, { reemplazada_at: new Date().toISOString() });
    }
  }
  return { ok: true, enviadoA: datos.enviadoA || limpios };
}

/**
 * INSISTIR: el mismo correo, otra vez, solo a quien no contestó.
 *
 * Una orden enviada y sin firmar es trabajo que no se ejecuta —o peor, trabajo
 * ya ejecutado que nadie se comprometió a pagar—. Y lo que pasa en la práctica
 * no es que el cliente se niegue: es que el correo quedó sepultado, o lo abrió
 * en el auto y se olvidó. Insistir es la mitad del trabajo de cobrar un
 * adicional, y hasta ahora había que hacerlo por WhatsApp, sin que quedara
 * registrado que se insistió.
 *
 * Va solo a los que faltan: al que ya firmó, un recordatorio de algo que
 * cumplió le enseña a ignorar los correos de FOREMAN.
 *
 * El enlace de cada uno es el mismo de siempre —el servidor no cambia la
 * llave al volver a mandar—, así que el cliente puede apretar el botón del
 * correo viejo o el del nuevo y los dos abren.
 */
export async function insistirConLaOrden(orden, faltan = [], quien, texto = null) {
  const firman = (faltan || [])
    .map(f => ({ id: f.id, nombre: f.nombre, email: f.email, rol: f.rol, empresa: f.empresa }))
    .filter(f => f.email);
  if (!firman.length) return { error: "No queda nadie a quien insistirle: ya firmaron todos." };

  const cuerpo = texto || "Les recordamos que esta orden de cambio sigue sin aprobación. "
    + "Mientras no esté aprobada, este trabajo no se ejecuta y el plazo de obra corre igual. "
    + "Si algo del detalle no está bien, escribilo en el enlace: queda como constancia y lo resolvemos.";

  const r = await enviarOrden(orden, [], cuerpo, quien, firman, "insistencia");
  if (r?.error) return r;
  return { ok: true, insistidoA: firman.map(f => f.nombre || f.email) };
}

// ── Los soportes gráficos del CAPÍTULO I ─────────────────────────────────
//
// La foto de lo que se encontró y el plano con la solución. Van al depósito
// privado, como las del libro de obra, y viajan adjuntas en el correo: un
// enlace que caduca deja el respaldo inservible justo cuando alguien lo
// necesita, seis meses después, para justificar un adicional.

/** Guardar o corregir a quien firma. Mientras no se mandó, se edita. */
/**
 * Subir o bajar una partida dentro de su grupo.
 *
 * EL ORDEN DE LAS PARTIDAS ES EL ORDEN EN QUE SE LEE EL CAMBIO. NOVA las carga
 * en el orden en que vienen en la proforma del proveedor, que es el de él:
 * primero lo que factura más fácil. El que aprueba las lee en el orden del
 * trabajo —primero lo que se demuele, después lo que se construye— y una lista
 * desordenada obliga a saltar de arriba abajo para entender un cambio que es
 * uno solo.
 *
 * Las adiciones se mueven entre adiciones y las reducciones entre
 * reducciones: son dos cuadros con su propio subtotal, y una reducción en
 * medio de las adiciones no es un orden, es un error de lectura.
 *
 * Se renumera el grupo entero en vez de intercambiar dos filas: el `item`
 * —ADIC-03— es una etiqueta de posición, y un cuadro que va 01, 03, 02 se lee
 * como si faltara una partida.
 */
export async function moverLinea(lineas, id, direccion) {
  const todas = [...(lineas || [])];
  const esta = todas.find(l => l.id === id);
  if (!esta) return "Esa partida ya no está.";
  const mismoGrupo = l => (l.tipo === "quita") === (esta.tipo === "quita");
  const grupo = todas.filter(mismoGrupo);
  const i = grupo.findIndex(l => l.id === id);
  const j = i + (direccion < 0 ? -1 : 1);
  if (j < 0 || j >= grupo.length) return null;
  [grupo[i], grupo[j]] = [grupo[j], grupo[i]];

  // El `orden` se reparte sobre la lista completa para que la otra mitad no
  // quede intercalada, y el `item` por posición dentro del grupo.
  const otros = todas.filter(l => !mismoGrupo(l));
  const completa = esta.tipo === "quita" ? [...otros, ...grupo] : [...grupo, ...otros];
  const prefijo = l => (l.tipo === "quita" ? "RED" : "ADIC");
  const cuantas = { ADIC: 0, RED: 0 };
  const posicion = {};
  for (const l of completa) posicion[l.id] = ++cuantas[prefijo(l)];
  for (let k = 0; k < completa.length; k++) {
    const l = completa[k];
    const item = `${prefijo(l)}-${String(posicion[l.id]).padStart(2, "0")}`;
    if (l.orden === k && l.item === item) continue;
    const { error } = await supabase.from("orden_cambio_lineas")
      .update({ orden: k, item }).eq("id", l.id);
    if (error) return error.message;
  }
  return null;
}

/**
 * La gente del proyecto, de las dos listas donde vive.
 *
 * Los involucrados se cargan una vez: los convocados del acta de reunión
 * —nombre, empresa, cargo y correo— y los invitados del pipeline. Son dos
 * tablas por historia, no por decisión, y el que arma una orden de cambio no
 * tiene por qué saber en cuál quedó cada uno: termina volviendo a tipear
 * correos que ya están escritos, que es de donde sale la letra cambiada que
 * después rebota.
 *
 * Se juntan y se deduplica por correo, que es la identidad que importa para
 * mandar. Gana el convocado, que trae empresa y cargo.
 */
export async function gentePara(leadId) {
  if (!leadId) return [];
  // Cómo se juntan —por correo, lo cargado a mano manda— está en
  // directorioDelProyecto.js, sin base de datos, para poder probarlo.
  return armarDirectorio(await fuentesDeLaGente(leadId));
}

/**
 * Las cinco listas donde está escrita la gente de un proyecto, tal cual.
 * De acá salen el directorio para mandar (gentePara) y la lista de
 * involucrados de la ficha del proyecto.
 */
export async function fuentesDeLaGente(leadId) {
  if (!leadId) return { convocados: [], invitados: [], asistentes: [], firmantes: [], delLibro: [], ocultos: [] };
  // LAS CUATRO LISTAS SON UNA SOLA PERSONA.
  //
  // El mismo arquitecto de la fiscalización está cargado como convocado del
  // acta, como invitado del pipeline, como asistente de las seis actas que ya
  // se hicieron y como firmante de las dos órdenes anteriores. Son cuatro
  // tablas por historia, no por decisión, y el que arma una orden no tiene por
  // qué saber en cuál quedó: termina tipeando un correo que ya está escrito
  // tres veces, y ahí es donde se cuela la letra cambiada que después rebota
  // sin que nadie lo note —un correo de aprobación que no llega se parece a un
  // cliente que no contestó—.
  //
  // Así que el directorio del proyecto se arma de las cuatro y se alimenta
  // solo: cada persona que entra a un acta o a una orden ya está disponible
  // para la próxima, sin que nadie la vuelva a cargar.
  //
  // `deSiempre` marca a los convocados, que es otra cosa: esos entran solos en
  // cada acta nueva. Un proveedor que vino una vez a una reunión queda en el
  // directorio —para no volver a tipearlo— pero no se cuela en todas las actas
  // del año.
  //
  // Y LA QUINTA: a quién se le mandó el libro de obra. La dirección que se
  // escribía a mano al mandarlo quedaba solo en la entrega (16/11/2026).
  const [{ data: convocados }, { data: invitados }, { data: actas }, { data: obras }, { data: delLibro }, { data: ocultos }] = await Promise.all([
    supabase.from("obra_convocados").select("*").eq("lead_id", leadId).eq("activo", true).order("orden"),
    supabase.from("pipeline_invitados").select("*").eq("lead_id", leadId),
    supabase.from("obra_actas").select("id").eq("lead_id", leadId),
    supabase.from("obras").select("id").eq("lead_id", leadId),
    // Si la tabla del libro no está, el directorio sale igual con las otras cuatro.
    supabase.from("libro_envios").select("nombre,email").eq("lead_id", leadId),
    // A QUIÉN SE QUITÓ de las listas (migración 183). Si todavía no se corrió,
    // esto vuelve sin filas y nadie está quitado: todo sigue como antes.
    supabase.from("proyecto_gente_oculta").select("email,nombre").eq("lead_id", leadId),
  ]);

  const [{ data: asistentes }, { data: firmantes }] = await Promise.all([
    (actas || []).length
      ? supabase.from("acta_asistentes").select("nombre,empresa,cargo,email").in("acta_id", (actas || []).map(a => a.id))
      : Promise.resolve({ data: [] }),
    (obras || []).length
      ? supabase.from("ordenes_cambio").select("id").in("obra_id", (obras || []).map(o => o.id))
        .then(async ({ data: ords }) => ((ords || []).length
          ? supabase.from("orden_cambio_aprobaciones").select("nombre,empresa,rol,email").in("orden_id", ords.map(o => o.id))
          : { data: [] }))
      : Promise.resolve({ data: [] }),
  ]);

  return { convocados: convocados || [], invitados: invitados || [], asistentes: asistentes || [],
    firmantes: firmantes || [], delLibro: delLibro || [], ocultos: ocultos || [] };
}

/**
 * LA GENTE DE LAS OTRAS OBRAS, para cuando este proyecto todavía no tiene.
 *
 * "Traer los de siempre" no hacía nada en una obra nueva, y decía "ya están
 * todos los del proyecto": no era cierto —no había ninguno— y mandaba a
 * tipear cuatro correos a mano, que es de donde sale la letra cambiada que
 * después rebota sin que nadie lo note.
 *
 * Y casi siempre son los mismos: el mismo cliente abre la obra del aeropuerto
 * y la de Plaza Lagos con la misma gente. Se ofrecen los de los otros
 * proyectos, diciendo de cuál vienen, para elegir y traerlos.
 *
 * Gana el más completo: el convocado de un acta trae empresa y cargo.
 */
export async function genteDeOtrosProyectos(leadId) {
  const [{ data: convocados }, { data: leads }] = await Promise.all([
    supabase.from("obra_convocados").select("*").eq("activo", true).order("orden"),
    supabase.from("leads").select("id,nombre"),
  ]);
  const nombreDe = new Map((leads || []).map(l => [Number(l.id), l.nombre]));
  const por = new Map();
  for (const c of convocados || []) {
    if (Number(c.lead_id) === Number(leadId)) continue;
    const email = String(c.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) continue;
    const ya = por.get(email);
    const fila = {
      nombre: c.nombre || "", empresa: c.empresa || "", rol: c.cargo || "", email,
      proyectos: new Set([nombreDe.get(Number(c.lead_id)) || ""].filter(Boolean)),
    };
    if (!ya) { por.set(email, fila); continue; }
    fila.proyectos.forEach(x => ya.proyectos.add(x));
    if (String(fila.nombre).length > String(ya.nombre).length) ya.nombre = fila.nombre;
    if (!ya.empresa) ya.empresa = fila.empresa;
    if (!ya.rol) ya.rol = fila.rol;
  }
  return [...por.values()].map(x => ({ ...x, proyectos: [...x.proyectos] }));
}

export async function guardarAprobador(fila) {
  const { id, ...campos } = fila;
  const q = id
    ? supabase.from("orden_cambio_aprobaciones").update(campos).eq("id", id)
    : supabase.from("orden_cambio_aprobaciones").insert(campos);
  const { data, error } = await q.select().single();
  if (error) return { error: /relation|column|schema cache/i.test(error.message)
    ? "Falta correr la migración 118 para la aprobación por correo." : error.message };
  return { aprobador: data };
}

export async function borrarAprobador(id) {
  const { error } = await supabase.from("orden_cambio_aprobaciones").delete().eq("id", id);
  return error ? error.message : null;
}

/**
 * ¿Le llegó el correo a cada firmante? Se le pide al servidor que vuelva a
 * preguntar por estas órdenes. Si no se puede preguntar no es un error: queda
 * como estaba y se pregunta la próxima vez.
 *
 * @returns { cambiaron, rebotaron: [{ orden_id, nombre, email }] }
 */
export async function confirmarEntregas(ordenIds = []) {
  if (!ordenIds.length) return { cambiaron: 0, rebotaron: [] };
  try {
    const r = await fetch("/api/aviso?de=orden", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revisar: true, orden_ids: ordenIds }),
    });
    const d = await r.json().catch(() => null);
    return r.ok && d ? { cambiaron: d.cambiaron || 0, rebotaron: d.rebotaron || [] } : { cambiaron: 0, rebotaron: [] };
  } catch {
    return { cambiaron: 0, rebotaron: [] };
  }
}

/** Quiénes tienen que firmar esta orden, y quién firmó ya. */
export async function aprobacionesDe(ordenId) {
  const { data, error } = await supabase.from("orden_cambio_aprobaciones")
    .select("*").eq("orden_id", ordenId).order("id");
  if (error) return [];
  return data || [];
}

/**
 * La lista de quién firma, para varias órdenes de una vez.
 *
 * El panel muestra todas las órdenes de la obra abiertas a la vez; pedir la
 * lista de firmantes de a una es una consulta por orden y un parpadeo por
 * orden.
 */
export async function aprobacionesDeOrdenes(ids) {
  if (!ids?.length) return {};
  const { data, error } = await supabase.from("orden_cambio_aprobaciones")
    .select("*").in("orden_id", ids).order("id");
  if (error) return {};
  const por = {};
  for (const f of data || []) (por[f.orden_id] = por[f.orden_id] || []).push(f);
  return por;
}

/** Los envíos de cada orden, el más nuevo primero: la constancia. */
export async function enviosDeOrdenes(ids) {
  if (!ids?.length) return {};
  const { data, error } = await supabase.from("orden_cambio_envios")
    .select("*").in("orden_id", ids).order("enviado_at", { ascending: false });
  if (error) return {};
  const por = {};
  for (const e of data || []) (por[e.orden_id] = por[e.orden_id] || []).push(e);
  return por;
}

export async function subirSoporte(orden, archivo, descripcion, quien, cuantasHay = 0) {
  const limpio = archivo.name.replace(/[^\w.\-]/g, "_").slice(-60);
  const ruta = `orden-${orden.id}/${Date.now()}-${limpio}`;
  const { error } = await supabase.storage.from("task-files").upload(ruta, archivo, { upsert: false });
  if (error) return { error: error.message };
  const { data, error: e2 } = await supabase.from("orden_cambio_fotos").insert({
    orden_id: orden.id, storage_path: ruta, descripcion: descripcion?.trim() || null,
    orden: cuantasHay, autor_id: quien?.id ?? null, autor_nombre: quien?.name || null,
  }).select().single();
  return e2 ? { error: e2.message } : { foto: data };
}

export async function borrarSoporte(foto) {
  await supabase.storage.from("task-files").remove([foto.storage_path]);
  const { error } = await supabase.from("orden_cambio_fotos").delete().eq("id", foto.id);
  return error ? error.message : null;
}

/** Enlaces temporales para mirarlos en pantalla, que el depósito es privado. */
export async function enlacesDeSoportes(fotos = []) {
  if (!fotos.length) return {};
  const { data } = await supabase.storage.from("task-files")
    .createSignedUrls(fotos.map(f => f.storage_path), 3600);
  const mapa = {};
  (data || []).forEach((x, i) => { if (x?.signedUrl) mapa[fotos[i].id] = x.signedUrl; });
  return mapa;
}

/**
 * Las facturas cargadas a las partidas de estas órdenes, con su papel, para
 * verlas debajo de cada adición (gastosPorAprobar.js → facturasDeLasPartidas).
 * Sin la migración 236 no hay ninguna: se devuelve vacío.
 */
export async function facturasEnLasPartidas(lineaIds = []) {
  const ids = [...new Set((lineaIds || []).map(Number).filter(Boolean))];
  if (!ids.length) return {};
  const { data: asignaciones, error } = await supabase.from("obra_asignaciones")
    .select("id,factura_id,obra_rubro_id,obra_actividad_id,orden_cambio_linea_id,monto").in("orden_cambio_linea_id", ids);
  if (error || !asignaciones?.length) return {};
  const fids = [...new Set(asignaciones.map(a => a.factura_id).filter(x => x != null))];
  const [{ data: facturas }, { data: ordenesDeCompra }] = await Promise.all([
    supabase.from("obra_facturas")
      .select("id,fecha,razon_social,numero_factura,clase,facturada_con_id,tr,archivo_url,archivo_nombre,caja_gasto_id,anulada_at,detalle").in("id", fids),
    supabase.from("compras_solicitudes").select("id,factura_id").in("factura_id", fids),
  ]);
  return facturasDeLasPartidas({ lineaIds: ids, asignaciones, facturas: facturas || [], ordenesDeCompra: ordenesDeCompra || [] });
}
