import { supabase } from "../../lib/supabase";
import { soloVivas } from "../../lib/facturasVivas";
import { sincronizarCapitulos } from "../controlObra/sincronizarCapitulos";
import { agruparOrdenesAprobadas } from "../controlObra/agruparOrdenes.js";
import { solicitudesDeLaObra, repartirSolicitudes } from "../controlObra/calculos";
import { registrarPago as pagarFactura } from "../controlObra/pagos";
import { documentoSugerido, abonoAlControl, candidatasDelControl, pagoAlEnganchar } from "./alControl.js";
import { eleccionesDeAntes } from "./eleccionDeProforma.js";
import { avisoDeSobra, asignacionesSinTitulo } from "../controlObra/repartoDeFactura.js";
import { buscarDuplicados } from "../controlObra/duplicados";
import { rubrosParaGastarDe } from "../controlObra/quitasDeOrdenes.js";
import { enlacesFirmados } from "../../lib/enlacesFirmados";
import { cotizacionesDesdeQueSeDevolvio, tituloDelPaso } from "./devueltas.js";
import { avisoDeCopiaVieja, yaTieneOtroDocumento, AVISO_YA_TIENE_DOCUMENTO, leadDeLaTarea } from "./copiaAlDia.js";
import { DEL_HISTORIAL, decisionesDeLasOrdenes } from "./cuandoSeDecidio.js";
import { CON_VISTO, pagadoDeLasOrdenes } from "./enQueEsta.js";
import { loQuePasoAOficina } from "../controlObra/pasoAOficina";
import { faltaPagarAhora, tituloDelAvisoDePago, esElAvisoDePago, quienRecibe } from "./avisoDePago.js";
import { anticipoDe } from "./anticipo.js";
import { loQueCambiaConLaFactura } from "./facturaManda.js";
import { esDeVenta } from "./quePapelEs.js";
import { quienMasTieneEseNombre } from "./proveedorDeLaOrden.js";
import { loQueDicenSusRenglones } from "./repartoDeLaCompra.js";
import { trabaParaAnular, FALTA_EL_MOTIVO } from "./anulacion.js";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { sriParaElPapel, sriParaElControl } from "./sriDelPapel.js";
import { alOlvidarElPapel } from "../controlObra/papelDeLaTR.js";
import { APROBADO, POR_APROBAR, NO_APROBADO, ANTICIPO, ALCANCE, anticiposDeLaOrden, nombreDe, paraElTitulo, notaAlPedir, notaAlResolver,
  tareasCumplidas, esACuenta, facturaSinDatos, asignacionesAlCambiarElTotal } from "./anticipos.js";

// El flujo de una compra, de punta a punta.
//
// Cinco estados y una regla: cada paso deja escrito quién lo dio y cuándo, y le
// deja una tarea al que sigue. La tarea es el aviso —aparece en su tablero, le
// llega el correo y entra al resumen de la mañana—; la solicitud es el registro.
//
//   borrador → pendiente_aprobacion → (requiere_info ↺) → aprobada → comprada → recibida
//
// Quien pide no compra y quien compra no aprueba: son tres personas distintas y
// el sistema lo sostiene, que es lo que hace que sirva de respaldo después.

export const ESTADOS = {
  borrador:             { label: "Borrador",        color: "#9CA3AF", quien: "quien la pidió" },
  pendiente_aprobacion: { label: "Esperando visto", color: "#B45309", quien: "el gerente" },
  requiere_info:        { label: "Devuelta",        color: "#B91C1C", quien: "quien la pidió" },
  aprobada:             { label: "Aprobada",        color: "#15803D", quien: "compras" },
  comprada:             { label: "Comprada",        color: "#0F3D3E", quien: "quien la pidió" },
  recibida:             { label: "Recibida",        color: "#6B7280", quien: null },
  anulada:              { label: "Anulada",         color: "#9CA3AF", quien: null },
};

export const ABIERTAS = ["pendiente_aprobacion", "requiere_info", "aprobada", "comprada"];

// Un pedido puede no ser de ninguna obra: papel para la oficina, el
// mantenimiento de la camioneta, una herramienta del taller. En la base eso es
// `lead_id` nulo; en el selector hace falta un valor que no sea "" —que ya
// significa "no elegiste nada"— para poder distinguir las dos cosas.
export const SIN_PROYECTO = "oficina";
export const leadDe = v => (v === SIN_PROYECTO || v === "" || v == null ? null : Number(v));

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");

/**
 * ¿Esta persona ve esta compra?
 *
 * La misma regla que todo FOREMAN, dicha para una compra: es tuya, o entrás a
 * su proyecto. Antes no había regla —la pantalla traía la tabla entera— y un
 * residente de una obra veía, en "Abiertas" y en "Todas", lo que se estaba
 * comprando en las otras: montos, proveedores y a quién se le aprobó qué.
 *
 *   mia          · la pediste, la aprobaste, la compraste o la recibiste
 *   nivel        · tu nivel en el proyecto de la compra (null si no entrás)
 *   todasLasObras· gestiona compras o aprueba: necesita la lista completa para
 *                  hacer su trabajo, que es justamente mirar todas
 *
 * Una compra sin proyecto no la esconde de nadie que ya la tocó, pero tampoco
 * se la muestra a quien no tiene nada que ver con ella.
 */
export function veLaCompra({ compra, usuarioId, nivel = null, todasLasObras = false }) {
  const mia = compra?.solicitante_id === usuarioId
    || compra?.aprobador_id === usuarioId
    || compra?.comprado_por === usuarioId
    || compra?.recibido_por === usuarioId;
  return mia || todasLasObras || !!nivel;
}

/** @returns { solicitudes, sinTablas } */
export async function cargarSolicitudes(leadId = null) {
  let q = supabase.from("compras_solicitudes").select("*").order("created_at", { ascending: false });
  if (leadId) q = q.eq("lead_id", leadId);
  const { data, error } = await q;
  if (error) return { solicitudes: [], sinTablas: falta(error) };
  return { solicitudes: data || [], sinTablas: false };
}

export async function historialDe(solicitudId) {
  const { data } = await supabase.from("compras_historial")
    .select("*").eq("solicitud_id", solicitudId).order("created_at");
  return data || [];
}

export async function adjuntosDe(solicitudId) {
  const { data } = await supabase.from("compras_adjuntos")
    .select("*").eq("solicitud_id", solicitudId).order("created_at");
  return data || [];
}

export async function crearSolicitud(datos, quien) {
  // Contra qué parte del presupuesto se pide, y cuánto se cree que va a ser.
  // Eso es lo que convierte una lista de pedidos en un control: sin capítulo y
  // sin monto no hay forma de saber cuánto más quieren gastar de un capítulo
  // que ya va al 80%.
  const fila = {
    lead_id: leadDe(datos.lead_id), obra_id: datos.obra_id || null,
    destino: datos.destino?.trim() || null,
    descripcion: datos.descripcion.trim(), justificacion: datos.justificacion?.trim() || null,
    necesita_para: datos.necesita_para || null, urgente: !!datos.urgente,
    capitulo: datos.capitulo || null,
    clase: datos.clase || "material",
    obra_actividad_id: datos.obra_actividad_id ? Number(datos.obra_actividad_id) : null,
    obra_rubro_id: datos.obra_rubro_id ? Number(datos.obra_rubro_id) : null,
    // O una adición de una orden de cambio por aprobar (238), sin rubro hasta que se apruebe.
    ...(datos.orden_cambio_linea_id ? { orden_cambio_linea_id: Number(datos.orden_cambio_linea_id) } : {}),
    monto_estimado: datos.monto_estimado ? Number(datos.monto_estimado) : null,
    estado: "borrador", solicitante_id: quien?.id ?? null, solicitante_nombre: quien?.name || null,
    // A quién se le anticipa, en una orden que es solo un anticipo (Hernán, 10/12/2026).
    ...(String(datos.proveedor_a_mano || "").trim() ? { proveedor: String(datos.proveedor_a_mano).trim() } : {}),
  };
  let { data, error } = await supabase.from("compras_solicitudes").insert(fila).select().single();
  // Sin la 056 no existen esas tres columnas: la solicitud se crea igual.
  if (error && /column|schema cache/i.test(error.message)) {
    if (/orden_cambio_linea_id/i.test(error.message)) return { error: "Falta correr la migración 238: esta base todavía no guarda una orden de compra contra una orden de cambio por aprobar." };
    const { capitulo, clase, obra_actividad_id, obra_rubro_id, monto_estimado, destino, ...resto } = fila;
    ({ data, error } = await supabase.from("compras_solicitudes").insert(resto).select().single());
  }
  if (error) return { error: falta(error) ? "Falta correr la migración 048." : error.message };
  await anotar(data.id, null, "borrador", quien, null);
  return { solicitud: data };
}

export async function guardarSolicitud(id, datos) {
  const campos = {
    descripcion: datos.descripcion.trim(), justificacion: datos.justificacion?.trim() || null,
    necesita_para: datos.necesita_para || null, urgente: !!datos.urgente,
    capitulo: datos.capitulo || null,
    clase: datos.clase || "material",
    obra_actividad_id: datos.obra_actividad_id ? Number(datos.obra_actividad_id) : null,
    obra_rubro_id: datos.obra_rubro_id ? Number(datos.obra_rubro_id) : null,
    // La adición de una orden de cambio por aprobar (238), si se eligió una.
    orden_cambio_linea_id: datos.orden_cambio_linea_id ? Number(datos.orden_cambio_linea_id) : null,
    monto_estimado: datos.monto_estimado ? Number(datos.monto_estimado) : null,
    destino: datos.destino?.trim() || null,
    // El proveedor SOLO si se escribió a mano en esta ventana (la orden que es
    // solo un anticipo). El de la cotización elegida lo pone «comprar con
    // esta»: mandarlo siempre lo pisaría con lo que la ventana tenía al abrirse.
    ...(datos.proveedor_a_mano !== undefined ? { proveedor: String(datos.proveedor_a_mano || "").trim() || null } : {}),
  };
  // CON `select()`, y mirando cuántas filas tocó.
  //
  // Sin él, un UPDATE que no cambió NADA —porque una política de la base no
  // deja tocar el pedido de otra persona— devuelve éxito igual. La pantalla
  // dice que guardó, la asignación no se guardó, y el que la hizo se entera
  // recién cuando vuelve a abrir el pedido y lo ve vacío otra vez. Es
  // exactamente lo que pasaba al intentar asignarle agrupación a un pedido
  // hecho por el residente.
  let { data, error } = await supabase.from("compras_solicitudes")
    .update(campos).eq("id", id).select();

  if (error && /column|schema cache/i.test(error.message)) {
    // El reintento SOLO saca lo que la base dice que no tiene, no todo de un
    // saque. Antes tiraba juntos capítulo, agrupación, rubro, monto y destino
    // —o sea, justo lo que uno acababa de asignar— y devolvía que había
    // guardado bien. Perder un dato en silencio es peor que no guardarlo.
    const falta = c => new RegExp(c, "i").test(error.message);
    const resto = { ...campos };
    const perdidos = [];
    ["capitulo", "clase", "obra_actividad_id", "obra_rubro_id", "monto_estimado", "destino", "orden_cambio_linea_id"]
      .forEach(c => { if (falta(c)) { delete resto[c]; perdidos.push(c); } });
    if (!perdidos.length) return error.message;
    // Sin la 238, una orden de compra contra una orden de cambio por aprobar no se puede guardar: se dice.
    if (perdidos.includes("orden_cambio_linea_id") && campos.orden_cambio_linea_id) {
      return "Falta correr la migración 238: esta base todavía no guarda una orden de compra contra una orden de cambio por aprobar.";
    }
    ({ data, error } = await supabase.from("compras_solicitudes")
      .update(resto).eq("id", id).select());
    if (!error && data?.length) {
      return `Se guardó, pero esta base todavía no tiene ${perdidos.join(", ")}: falta una migración.`;
    }
  }

  if (error) return error.message;
  if (!data?.length) {
    return "No se pudo guardar: la base no dejó tocar este pedido. "
      + "Suele ser el permiso sobre un pedido de otra persona.";
  }
  return null;
}

// ── EL ANTICIPO DE LA ORDEN (migración 209) ─────────────────────────────
//
// Hernán, 3/12/2026: «la ODC solo aprueba un anticipo… [compras] debe saber
// qué porcentaje o cantidad anticipar. Así queda atado también cuánto se debe
// al proveedor». Las cuentas están en anticipo.js; acá va el ir y venir.
//
// SIN LA 209 NO SE ROMPE NADA: la pantalla pregunta primero si la base tiene
// dónde guardarlo, y si no, no muestra el anticipo y todo sigue como antes.

export const SIN_209 = "Falta correr la migración 209 en Supabase para guardar el anticipo de la compra.";

let _hayAnticipo = null;
/**
 * ¿La base ya tiene dónde guardar el anticipo? Se pregunta una vez por sesión.
 *
 * SE MIRA UN PEDIDO ENTERO, SIN NOMBRAR LAS COLUMNAS. Pedirlas por nombre en
 * una base sin la 209 es un error de la base, y en el FOREMAN de verdad cada
 * error de la base manda un aviso: saldría uno por cada persona que abre un
 * pedido, hasta correr la migración. Así no hay error: la fila viene sin esas
 * columnas y la respuesta es «todavía no».
 *
 * Sin ningún pedido a la vista no se sabe: se contesta que no y se vuelve a
 * preguntar la próxima vez.
 */
export async function hayAnticipoEnLaBase() {
  if (_hayAnticipo != null) return _hayAnticipo;
  const { data, error } = await supabase.from("compras_solicitudes").select("*").limit(1);
  if (error || !data?.length) return false;
  _hayAnticipo = "anticipo_pct" in data[0] && "anticipo_monto" in data[0];
  return _hayAnticipo;
}

/** Dejar escrito el anticipo del pedido. @returns null o el error */
export async function guardarAnticipo(id, campos) {
  const { data, error } = await supabase.from("compras_solicitudes")
    .update({ anticipo_pct: campos.anticipo_pct ?? null, anticipo_monto: campos.anticipo_monto ?? null })
    .eq("id", id).select("id");
  if (error) return /column|schema cache/i.test(error.message) ? SIN_209 : error.message;
  if (!data?.length) return "No se pudo guardar el anticipo: la base no dejó tocar este pedido.";
  return null;
}

// ── VARIOS ANTICIPOS, Y LA FACTURA QUE LLEGA DESPUÉS (migración 212) ────
//
// Hernán, 8/12/2026: «vamos a dar otro anticipo… se debería manejar como
// segundo anticipo y debe volver a aprobación, para que [compras] lo pueda ver
// y realizar el pago; si no, la info subida queda rezagada en aprobados». Las
// cuentas están en anticipos.js; acá va el ir y venir.
//
// LA ORDEN NO CAMBIA DE ESTADO. Sigue comprada —el control y Proveedores la
// siguen contando—; lo que espera el visto es ese pago, y por eso la lista la
// muestra en «Por aprobar» hasta que se decide. El aviso es una tarea, como en
// el resto de las compras: primero a quien da el visto, después a compras.

export const SIN_212 = "Falta correr la migración 212 en Supabase para manejar más de un anticipo.";
export const SIN_246 = "Falta correr la migración 246 en Supabase para pedir un alcance.";

// Sin la 212 se pregunta UNA vez por sesión: cada error de la base manda un
// aviso, y no puede salir uno por cada orden que se abre.
let _sin212 = false;

/** Los anticipos de después del visto de una orden. @returns { filas, sinTabla } */
export async function anticiposDe(solicitudId) {
  if (!solicitudId || _sin212) return { filas: [], sinTabla: _sin212 };
  const { data, error } = await supabase.from("compras_anticipos").select("*").eq("solicitud_id", solicitudId).order("created_at");
  if (error) { _sin212 = falta(error); return { filas: [], sinTabla: _sin212 }; }
  return { filas: data || [], sinTabla: false };
}

/** Los de todas las órdenes con visto de la lista: { [idDeLaOrden]: [filas] }. Sin la 212, ninguno. */
export async function anticiposDeLasCompras(solicitudes = []) {
  const ids = (solicitudes || []).filter(x => x && CON_VISTO.includes(x.estado)).map(x => x.id);
  const res = {};
  if (_sin212) return res;
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("compras_anticipos")
      .select("id,solicitud_id,tipo,numero,monto,estado,nota,tarea_id,created_at").in("solicitud_id", ids.slice(i, i + 200));
    if (error) { _sin212 = falta(error); return {}; }
    (data || []).forEach(f => { (res[f.solicitud_id] = res[f.solicitud_id] || []).push(f); });
  }
  return res;
}

/**
 * La tarea de un anticipo: «Aprobar…» para quien da el visto, «Pagar…» para
 * compras, y «No se aprobó…» para quien lo pidió.
 *
 * @param paso  lo que el tablero dice de esa tarea: el estado de compra que le corresponde
 */
async function tareaDelAnticipo(solicitud, { titulo, paraQuien, quien, paso, nota = "" }) {
  if (!paraQuien) return null;
  const fila = {
    title: titulo, lead_id: leadDeLaTarea(solicitud.lead_id), assignee_id: paraQuien,
    due_date: null, priority: solicitud.urgente ? "urgente" : "media", status: "en-progreso", type: "Compra",
    // El tablero dice el paso: «esperando visto», «aprobada» —le toca a compras— o «devuelta».
    compra_id: solicitud.id, compra_estado: paso,
    notes: `Gestión de compras · ${solicitud.descripcion}${nota ? `\n${nota}` : ""}`, created_by: quien?.id ?? null,
  };
  let { data } = await supabase.from("tasks").insert(fila).select().single();
  if (!data) {
    const { compra_id, compra_estado, type, ...resto } = fila;
    ({ data } = await supabase.from("tasks").insert({ ...resto, type: "Gestión" }).select().single());
  }
  // A uno mismo no se le manda un correo.
  if (data?.id && String(paraQuien) !== String(quien?.id)) {
    fetch("/api/aviso?de=tarea", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tareaId: data.id }),
    }).catch(() => {});
  }
  return data || null;
}

const cerrarTarea = id => (id ? supabase.from("tasks").update({ status: "listo" }).eq("id", id) : null);
const tituloDe = (paso, a, s, opciones = {}) => `${paso} ${paraElTitulo(a, opciones)} · N° ${s.id}${Number(s.tr) > 0 ? ` · TR${Number(s.tr)}` : ""}: ${s.descripcion || ""}`.trim();

/**
 * Otro pago que necesita un visto: un anticipo más, o la diferencia de una
 * factura que llegó por más de lo aprobado.
 *
 * Si lo pide quien da el visto, nace aprobado y la tarea le llega a compras.
 * Si lo pide otra persona, espera el visto: la tarea va a quien aprueba.
 *
 * @param pedido  { tipo, numero, monto, nota }
 * @param equipo  { aprueba, paraAprobar, paraPagar, despues }
 *   · aprueba      quien lo pide puede dar el visto
 *   · paraAprobar  a quién se le pide el visto
 *   · paraPagar    quién paga: compras
 *   · despues      lo que queda de la compra después de este anticipo, para la nota
 *   · conFactura   la factura ya está en el control: la tarea y la nota dicen «abono»
 * @returns { fila } o { error }
 */
export async function pedirAnticipo(solicitud, pedido, quien, equipo = {}) {
  const tipo = pedido.tipo || ANTICIPO;
  const a = { tipo, numero: tipo === ANTICIPO ? Number(pedido.numero) : null, monto: Number(pedido.monto), nota: (pedido.nota || "").trim() };
  if (!(a.monto > 0)) return { error: "Escribí de cuánto es." };
  const aprobado = !!equipo.aprueba;
  if (!aprobado && !equipo.paraAprobar) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
  const ahora = new Date().toISOString();
  const { data: fila, error } = await supabase.from("compras_anticipos").insert({
    solicitud_id: solicitud.id, tipo, numero: a.numero, monto: a.monto, nota: a.nota || null,
    estado: aprobado ? APROBADO : POR_APROBAR,
    pedido_por: quien?.id ?? null, pedido_nombre: quien?.name || null,
    ...(aprobado ? { resuelto_por: quien?.id ?? null, resuelto_nombre: quien?.name || null, resuelto_at: ahora } : {}),
  }).select().single();
  if (error) return { error: falta(error) ? SIN_212 : /compras_anticipos_uno_por_numero|duplicate/i.test(error.message)
    ? "Otra persona acaba de pedir un anticipo con ese número. Cerrá esta ventana, volvé a abrir la orden y pedilo de nuevo."
    : error.message };

  // Una diferencia aprobada no es algo que pagar hoy por sí sola: destraba el pago de la compra.
  const conFactura = !!equipo.conFactura;
  const tarea = await tareaDelAnticipo(solicitud, aprobado
    ? { titulo: tituloDe("Pagar", a, solicitud, { conFactura }), paraQuien: equipo.paraPagar, quien, paso: "aprobada" }
    : { titulo: tituloDe("Aprobar", a, solicitud, { conFactura }), paraQuien: equipo.paraAprobar, quien, paso: "pendiente_aprobacion" });
  if (tarea?.id) await supabase.from("compras_anticipos").update({ tarea_id: tarea.id }).eq("id", fila.id);
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, notaAlPedir(a, { aprobado, despues: equipo.despues ?? null, conFactura }));
  return { fila: { ...fila, tarea_id: tarea?.id ?? null } };
}

/**
 * El visto de ese pago: sí o no. Con el sí, la tarea le llega a compras.
 *
 * @param fila    la de compras_anticipos
 * @param equipo  { paraPagar, conFactura }  el no se le avisa a quien lo pidió (`fila.pedido_por`)
 * @returns { ok } o { error }
 */
export async function resolverAnticipo(solicitud, fila, { aprobar, motivo = "" }, quien, equipo = {}) {
  if (!aprobar && !motivo.trim()) return { error: "Para no aprobarlo hay que decir por qué." };
  const conFactura = !!equipo.conFactura;
  // Solo si sigue esperando: desde otra pantalla ya pudo decidirse.
  const { data, error } = await supabase.from("compras_anticipos").update({
    estado: aprobar ? APROBADO : NO_APROBADO, resuelto_por: quien?.id ?? null, resuelto_nombre: quien?.name || null,
    resuelto_at: new Date().toISOString(), resuelto_nota: motivo.trim() || null, tarea_id: null,
  }).eq("id", fila.id).eq("estado", POR_APROBAR).select("id");
  if (error) return { error: falta(error) ? SIN_212 : error.message };
  if (!data?.length) return { error: `${nombreDe(fila, { conFactura })} ya se decidió desde otra pantalla. Cerrá esta ventana y volvé a abrir la orden.` };
  // EL ALCANCE CON VISTO: la orden pasa a valer más y su documento a cuenta
  // crece. Si eso no se pudo, el visto no queda dado: vuelve a esperar.
  let delAlcance = null;
  if (aprobar && fila.tipo === ALCANCE) {
    delAlcance = await aplicarElAlcance(solicitud, fila, equipo.base ?? null, quien);
    if (delAlcance.error) {
      await supabase.from("compras_anticipos").update({
        estado: POR_APROBAR, resuelto_por: null, resuelto_nombre: null, resuelto_at: null, resuelto_nota: null, tarea_id: fila.tarea_id ?? null,
      }).eq("id", fila.id);
      return { error: delAlcance.error };
    }
  }
  await cerrarTarea(fila.tarea_id);
  if (aprobar) {
    const tarea = await tareaDelAnticipo(solicitud, { titulo: tituloDe("Pagar", fila, solicitud, { conFactura }), paraQuien: equipo.paraPagar, quien, paso: "aprobada" });
    if (tarea?.id) await supabase.from("compras_anticipos").update({ tarea_id: tarea.id }).eq("id", fila.id);
  } else if (fila.pedido_por != null && String(fila.pedido_por) !== String(quien?.id)) {
    // El no tiene que llegarle a quien lo pidió: la orden no cambia de estado,
    // y sin esto se entera solo si vuelve a abrirla.
    await tareaDelAnticipo(solicitud, { titulo: tituloDe("No se aprobó el", fila, solicitud, { conFactura }), paraQuien: fila.pedido_por, quien,
      paso: "requiere_info", nota: `No se aprobó: ${motivo.trim()}` });
  }
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, notaAlResolver(fila, { aprobado: aprobar, motivo: motivo.trim(), conFactura, orden: delAlcance }));
  return { ok: true, ...(delAlcance ? { alcance: delAlcance } : {}) };
}

// ── EL ALCANCE (anticipos.js · migración 246) ───────────────────────────
//
// Hernán, 29/12/2026: «en una orden de compra, que se puso un valor sin
// cotización ni factura, se hizo el pago. Quiero modificar el valor para hacer
// un alcance y posterior a eso subir la factura». Una orden pagada no se
// edita; el alcance le SUMA plata, con su visto, sin mover lo que ya se pagó.

/**
 * El alcance ya tiene el visto: la orden pasa a valer lo de antes más el
 * alcance, y el documento «a cuenta» que tiene en el control crece lo mismo.
 * Así compras lo ve como plata que falta pagar de ese documento, y
 * Proveedores, como deuda sin factura. Lo pagado no se toca.
 *
 * Se lee la orden otra vez: el monto de antes es el de la base, no el de una
 * ventana que quedó abierta.
 *
 * @param base  el monto de la orden que se vio al pedirlo, por si la orden no tiene el suyo escrito
 * @returns { antes, despues, sinDestino } o { error }
 */
async function aplicarElAlcance(solicitud, fila, base, quien) {
  const { data: orden, error: e1 } = await supabase.from("compras_solicitudes")
    .select("id,estado,monto,factura_id,obra_rubro_id,obra_actividad_id,orden_cambio_linea_id").eq("id", solicitud.id).maybeSingle();
  if (e1 || !orden) return { error: e1?.message || "No encontré la orden." };
  if (!["comprada", "recibida"].includes(orden.estado)) return { error: "La orden ya no está comprada: el alcance no se puede sumar." };
  const antes = Number(orden.monto) > 0 ? Number(orden.monto) : Number(base) > 0 ? Number(base) : null;
  if (antes == null) return { error: "Esta orden no tiene un monto cierto al que sumarle el alcance." };
  const mas = Math.round(Number(fila.monto) * 100) / 100;
  const despues = Math.round((antes + mas) * 100) / 100;

  let doc = null;
  if (orden.factura_id) {
    const { data: f } = await supabase.from("obra_facturas").select("*").eq("id", orden.factura_id).maybeSingle();
    if (f && !f.anulada_at) {
      if (!esACuenta(f)) return { error: "La factura de esta orden ya está en el control: lo que falte pagar se pide con «Autorizar otro pago»." };
      doc = f;
    }
  }

  const { data: hecho, error: e2 } = await supabase.from("compras_solicitudes").update({ monto: despues }).eq("id", orden.id).select("id");
  if (e2 || !hecho?.length) return { error: e2?.message || "La base no dejó cambiar el monto de la orden." };

  let sinDestino = false;
  if (doc) {
    const total = Math.round((Number(doc.total) + mas) * 100) / 100;
    const c = await cambiarElTotalDelDocumento(doc, total, destinoDe({ ...solicitud, ...orden }));
    if (c.error) {
      // El documento no creció: la orden vuelve a lo que valía.
      await supabase.from("compras_solicitudes").update({ monto: orden.monto ?? null }).eq("id", orden.id);
      return { error: "No se pudo sumar el alcance al documento del control: " + c.error };
    }
    sinDestino = !!c.sinDestino;
    await anotarCambio({ facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id, que: "Alcance de la orden de compra",
      nota: `el documento pasó de $${Number(doc.total).toFixed(2)} a $${total.toFixed(2)}`, antes: { total: doc.total }, despues: { total }, quien });
  }
  return { antes, despues, sinDestino };
}

/**
 * Pedir un alcance. Si lo pide quien da el visto, queda aprobado ahí mismo y
 * la tarea le llega a compras; si lo pide otra persona, espera el visto.
 *
 * Siempre nace esperando y, si corresponde, se aprueba enseguida por el mismo
 * camino que el visto de después: así hay una sola manera de sumarlo.
 *
 * @param pedido  { monto, nota }
 * @param equipo  { aprueba, paraAprobar, paraPagar, base }  `base`: lo que vale la orden hoy
 * @returns { fila, alcance? } o { error }
 */
export async function pedirAlcance(solicitud, pedido, quien, equipo = {}) {
  const monto = Math.round(Number(pedido.monto) * 100) / 100, nota = (pedido.nota || "").trim();
  if (!(monto > 0)) return { error: "Escribí de cuánto es el alcance." };
  const base = Number(equipo.base) > 0 ? Number(equipo.base) : null;
  if (base == null) return { error: "Esta orden no tiene un monto cierto al que sumarle el alcance." };
  const aprueba = !!equipo.aprueba;
  if (!aprueba && !equipo.paraAprobar) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
  const { data: fila, error } = await supabase.from("compras_anticipos").insert({
    solicitud_id: solicitud.id, tipo: ALCANCE, numero: null, monto, nota: nota || null, estado: POR_APROBAR,
    pedido_por: quien?.id ?? null, pedido_nombre: quien?.name || null,
  }).select().single();
  if (error) return { error: falta(error) ? SIN_212 : /compras_anticipos_tipo|check constraint/i.test(error.message) ? SIN_246 : error.message };

  if (aprueba) {
    const r = await resolverAnticipo(solicitud, fila, { aprobar: true }, quien, equipo);
    if (r.error) return { error: `El alcance quedó pedido, pero no se pudo aprobar: ${r.error}` };
    return { fila: { ...fila, estado: APROBADO }, alcance: r.alcance || null };
  }
  const a = { tipo: ALCANCE, monto, nota };
  const tarea = await tareaDelAnticipo(solicitud, { titulo: tituloDe("Aprobar", a, solicitud), paraQuien: equipo.paraAprobar, quien, paso: "pendiente_aprobacion" });
  if (tarea?.id) await supabase.from("compras_anticipos").update({ tarea_id: tarea.id }).eq("id", fila.id);
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien,
    notaAlPedir(a, { aprobado: false, orden: { antes: base, despues: Math.round((base + monto) * 100) / 100 } }));
  return { fila: { ...fila, tarea_id: tarea?.id ?? null } };
}

/**
 * Después de un pago: las tareas de «Pagar anticipo…» que ya se cumplieron se
 * cierran solas. Si no, a compras le queda en el tablero algo que ya hizo.
 *
 * @param base  el monto de la compra (para el anticipo dicho en porcentaje)
 */
export async function cerrarAnticiposPagados(solicitud, base = null) {
  const { filas } = await anticiposDe(solicitud.id);
  if (!filas.some(f => f.tarea_id != null && f.estado === APROBADO)) return;
  const { data: ahora } = await supabase.from("compras_solicitudes")
    .select("id,estado,monto,factura_id,pagado_at,pagado_monto,anticipo_pct,anticipo_monto").eq("id", solicitud.id).maybeSingle();
  const orden = { ...solicitud, ...(ahora || {}) };
  const { pagado, documento } = await pagadoDeLaCompra(orden);
  // Lo que vale la compra hoy: su factura, si ya está en el control.
  const total = documento && !documento.aCuenta ? documento.total - documento.aOficina : Number(orden.monto) || base;
  for (const t of tareasCumplidas(anticiposDeLaOrden({ orden, filas, base, pagado }), { total, pagado })) {
    await cerrarTarea(t.tarea_id);
    await supabase.from("compras_anticipos").update({ tarea_id: null }).eq("id", t.id);
  }
}

// ── EL AVISO DE PAGO A COMPRAS (avisoDePago.js) ─────────────────────────
//
// Cargar el documento al control cierra «Comprar» como cumplida. Si esa plata
// todavía no salió, lo que sigue es pagarla, y tiene que quedarle a quien paga
// —en su correo y en su tablero— hasta que el pago se registre.

/** Los avisos de pago de esa orden que siguen abiertos: el de la compra y los de cada anticipo. */
export async function avisosDePagoAbiertos(solicitudId) {
  if (!solicitudId) return [];
  const { data, error } = await supabase.from("tasks").select("id,title,assignee_id,status,created_at").eq("compra_id", solicitudId).neq("status", "listo");
  return error ? [] : (data || []).filter(t => /^Pagar /.test(t.title || ""));
}

/**
 * Avisarle a quien paga cuánto sale ahora, y a quién.
 *
 * @param solicitud  con su proveedor y su TR
 * @param pago       { monto, total, anticipo }
 * @returns { tarea } o null si no hay nada que pagar o a quién avisarle
 */
export async function avisarElPago(solicitud, pago, paraQuien, quien) {
  if (!(Number(pago?.monto) > 0.005) || !paraQuien) return null;
  // Uno solo por orden: si cambió lo que hay que pagar, vale el último.
  const viejos = (await avisosDePagoAbiertos(solicitud.id)).filter(t => esElAvisoDePago(t, solicitud.id));
  const tarea = await tareaDelAnticipo(solicitud, { titulo: tituloDelAvisoDePago(solicitud, pago), paraQuien, quien, paso: "aprobada" });
  if (!tarea) return null;
  for (const t of viejos) await cerrarTarea(t.id);
  return { tarea };
}

/** Después de un pago, desde donde se haya registrado: si ya salió lo que tocaba, el aviso se cierra solo. */
export async function cerrarElAvisoDePago(solicitudId) {
  const abiertos = (await avisosDePagoAbiertos(solicitudId)).filter(t => esElAvisoDePago(t, solicitudId));
  if (!abiertos.length) return;
  const { data: orden } = await supabase.from("compras_solicitudes")
    .select("id,estado,monto,factura_id,pagado_at,pagado_monto,anticipo_pct,anticipo_monto").eq("id", solicitudId).maybeSingle();
  if (!orden) return;
  const { pagado, documento } = await pagadoDeLaCompra(orden);
  const total = documento ? documento.total - documento.aOficina : Number(orden.monto) || 0;
  const anticipo = anticipoDe(orden, Number(orden.monto) || total)?.monto ?? null;
  if (orden.estado !== "anulada" && faltaPagarAhora({ total, pagado, anticipo }) > 0.005) return;
  for (const t of abiertos) await cerrarTarea(t.id);
}

/** Lo mismo, cuando el pago se registró sobre la factura: en Proveedores o en el control. */
export async function cerrarElAvisoDePagoDeLaFactura(facturaId) {
  if (!facturaId) return;
  const { data } = await supabase.from("compras_solicitudes").select("id").eq("factura_id", facturaId);
  for (const s of data || []) await cerrarElAvisoDePago(s.id);
}

/** Quién paga: compras o, si no hay nadie, el Director. */
async function quienPaga() {
  const { data } = await supabase.from("usuarios").select("id,rol").eq("activo", true);
  const gente = data || [];
  return (gente.find(u => u.rol === "assistant") || gente.find(u => u.rol === "gerente") || gente.find(u => u.rol === "owner"))?.id ?? null;
}

/** A quién se le encarga decir que llegó, o null (avisoDePago.js, `quienRecibe`). Columnas por nombre: `usuarios` no se lee entera. */
export async function aQuienLeLlega(solicitud, quien) {
  if (solicitud?.solicitante_id == null) return null;
  const { data } = await supabase.from("usuarios").select("id,rol,activo").eq("id", solicitud.solicitante_id).maybeSingle();
  return quienRecibe(data, quien);
}

/**
 * EL PROVEEDOR, ESCRITO A MANO, en el estado en que esté la orden (Hernán,
 * 14/12/2026). Lo que tenía el mismo nombre equivocado se corrige con ella: la
 * cotización con la que se compra y su documento en el control.
 *
 * @param papel  la cotización con la que se compra, o null
 * @returns { proveedor, papel, factura } lo que se corrigió, o { error }
 */
export async function ponerProveedor(solicitud, nombre, quien, { papel = null } = {}) {
  const proveedor = String(nombre || "").replace(/\s+/g, " ").trim();
  if (!proveedor) return { error: "Escribí el nombre del proveedor." };
  const { data: hoy } = await supabase.from("compras_solicitudes").select("id,estado,proveedor,proforma_id,factura_id").eq("id", solicitud.id).maybeSingle();
  const orden = hoy || solicitud;
  const antes = orden.proveedor || papel?.proveedor || "";
  let factura = null;
  if (orden.factura_id != null) {
    const { data } = await supabase.from("obra_facturas").select("id,tr,razon_social,anulada_at").eq("id", orden.factura_id).maybeSingle();
    factura = data || null;
  }
  const tambien = quienMasTieneEseNombre({ antes, papel, factura, elegida: papel != null && Number(orden.proforma_id) === Number(papel.id) });

  const { data, error } = await supabase.from("compras_solicitudes").update({ proveedor }).eq("id", solicitud.id).select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "La base no dejó tocar esta orden." };
  if (tambien.papel) await supabase.from("compras_adjuntos").update({ proveedor }).eq("id", papel.id);
  if (tambien.factura) {
    const { error: e2 } = await supabase.from("obra_facturas").update({ razon_social: proveedor }).eq("id", factura.id);
    if (e2) tambien.factura = false;
    else await anotarCambio({ tr: factura.tr ?? null, facturaId: factura.id, tabla: "obra_facturas", filaId: factura.id, que: "Se corrigió el proveedor",
      nota: `${factura.razon_social || "sin nombre"} → ${proveedor}, desde la orden N° ${solicitud.id}`, antes: { razon_social: factura.razon_social }, despues: { razon_social: proveedor }, quien });
  }
  if (antes !== proveedor) {
    await anotar(solicitud.id, orden.estado, orden.estado, quien,
      `Proveedor: ${antes ? `«${antes}» → ` : ""}«${proveedor}»${tambien.factura ? ". También en su documento del control" : ""}`);
  }
  return { proveedor, papel: tambien.papel, factura: tambien.factura };
}

/**
 * El archivo que tenía el documento del control antes de la factura, como
 * anexo suyo. Apunta al mismo archivo: no se sube otra vez. Sin la 201 (anexos)
 * no hay dónde, y el papel sigue en la orden de compra.
 */
async function guardarElPapelDeAntes(doc, quien) {
  const era = doc.clase === "anticipo" ? "El anticipo" : "La proforma";
  const numero = String(doc.numero_factura || "").trim();
  await supabase.from("anexos_de_gasto").insert({
    obra_factura_id: doc.id, storage_path: doc.archivo_url, nombre: doc.archivo_nombre || "proforma",
    nota: `${era}${numero ? ` ${numero}` : ""} de $${Number(doc.total || 0).toFixed(2)} que estaba antes de la factura.`,
    subido_por: quien?.id ?? null, subido_por_nombre: quien?.name || null,
  }).then(() => {}, () => {});
}

/** «Es la factura» / «es una cotización», en un papel que ya está subido. @returns null o el error */
export async function marcarComoFactura(adjuntoId, si) {
  return marcarPapel(adjuntoId, si ? "factura" : "cotizacion");
}

/**
 * QUÉ PAPEL ES: cotización, factura, nota de venta o recibo (migración 233).
 * La marca de antes (`es_factura`) va con él: es la que mira todo lo demás.
 * Sin la 233 queda solo esa marca. @returns null o el error
 */
export async function marcarPapel(adjuntoId, papel) {
  const es_factura = esDeVenta(papel);
  let { error } = await supabase.from("compras_adjuntos").update({ es_factura, papel_es: papel }).eq("id", adjuntoId);
  if (error && /papel_es/i.test(error.message || "")) {
    ({ error } = await supabase.from("compras_adjuntos").update({ es_factura }).eq("id", adjuntoId));
  }
  return error ? (falta(error) ? SIN_212 : error.message) : null;
}

/**
 * Contra qué va la orden: su rubro, su agrupación o —mientras su orden de
 * cambio espera la aprobación— la adición de esa orden (Hernán, 23/12/2026;
 * migraciones 236 y 238). Lo que entra al control con la partida queda
 * aparte, en ámbar, y la base lo pasa al rubro cuando la orden se aprueba.
 */
const destinoDe = s => (s?.obra_rubro_id ? { obra_rubro_id: s.obra_rubro_id }
  : s?.obra_actividad_id ? { obra_actividad_id: s.obra_actividad_id }
    : s?.orden_cambio_linea_id ? { orden_cambio_linea_id: s.orden_cambio_linea_id } : null);
/** Las columnas de una parte del reparto, con la partida solo si la tiene. */
const columnasDeLaParte = x => ({
  obra_rubro_id: x.obra_rubro_id ?? null,
  obra_actividad_id: x.obra_actividad_id ?? null,
  ...(x.obra_rubro_id == null && x.obra_actividad_id == null && x.orden_cambio_linea_id != null
    ? { orden_cambio_linea_id: Number(x.orden_cambio_linea_id) } : {}),
  monto: Number(x.monto),
});
/** La fila es de la misma partida de una orden por aprobar, sin rubro todavía. */
const mismaPartida = (x, f) => f.obra_rubro_id == null && f.obra_actividad_id == null && f.orden_cambio_linea_id != null
  && x.obra_rubro_id == null && x.obra_actividad_id == null && Number(x.orden_cambio_linea_id) === Number(f.orden_cambio_linea_id);

/**
 * Cambiar el total de un documento del control, con sus asignaciones: lo que
 * sube va al destino de la orden; si baja, todo en proporción.
 *
 * @returns { error, sinDestino }  `sinDestino`: subió y la orden no dice contra qué va
 */
async function cambiarElTotalDelDocumento(doc, total, destino, otros = {}) {
  const { data: hecho, error } = await supabase.from("obra_facturas").update({ ...otros, total }).eq("id", doc.id).select("id");
  if (error) return { error: error.message };
  if (!hecho?.length) return { error: "la base no dejó tocar ese documento." };
  const { data: asignadas } = await supabase.from("obra_asignaciones")
    .select("id,obra_rubro_id,obra_actividad_id,orden_cambio_linea_id,monto").eq("factura_id", doc.id);
  const plan = asignacionesAlCambiarElTotal(asignadas || [], total, destino);
  for (const c of plan.cambiar) await supabase.from("obra_asignaciones").update({ monto: c.monto }).eq("id", c.id);
  if (plan.agregar.length) {
    // Una agrupación con rubros entra repartida entre ellos, como siempre. Y
    // si el documento ya tenía plata en ese rubro, crece esa fila.
    const filas = await aSusRubros(doc.obra_id, plan.agregar);
    for (const f of filas) {
      const misma = (asignadas || []).find(x => (f.obra_rubro_id != null && Number(x.obra_rubro_id) === Number(f.obra_rubro_id))
        || (f.obra_rubro_id == null && f.obra_actividad_id != null && Number(x.obra_actividad_id) === Number(f.obra_actividad_id))
        || mismaPartida(x, f));
      if (misma) {
        misma.monto = Math.round((Number(misma.monto) + Number(f.monto)) * 100) / 100;
        await supabase.from("obra_asignaciones").update({ monto: misma.monto }).eq("id", misma.id);
      } else {
        await supabase.from("obra_asignaciones").insert({ factura_id: doc.id, ...f });
      }
    }
  }
  return { error: null, sinDestino: plan.sinDestino };
}

/**
 * El documento a cuenta pasa a ser la factura, y la factura dice a qué rubro
 * va cada renglón (Hernán, 11/12/2026): sus asignaciones son las del reparto.
 *
 * Primero se ponen las nuevas y después se sacan las de antes: si la base no
 * deja poner las nuevas, el documento se queda con las que tenía y no sin
 * ninguna.
 */
async function cambiarElDocumentoConSuReparto(doc, total, repartos, otros = {}) {
  const { data: hecho, error } = await supabase.from("obra_facturas").update({ ...otros, total }).eq("id", doc.id).select("id");
  if (error) return { error: error.message };
  if (!hecho?.length) return { error: "la base no dejó tocar ese documento." };
  const { data: antes } = await supabase.from("obra_asignaciones").select("id").eq("factura_id", doc.id);
  const filas = await aSusRubros(doc.obra_id, repartos.map(columnasDeLaParte));
  const { error: e1 } = await supabase.from("obra_asignaciones").insert(filas.map(f => ({ factura_id: doc.id, ...f })));
  if (e1) return { error: "la factura cambió de total, pero sus rubros no se pudieron poner: " + e1.message };
  const viejas = (antes || []).map(x => x.id);
  if (viejas.length) await supabase.from("obra_asignaciones").delete().in("id", viejas);
  return { error: null, sinDestino: false };
}

/**
 * LLEGÓ LA FACTURA de una compra que ya se hizo: entra directo al control.
 *
 * Hernán, 8/12/2026: «cuando es factura puede ir directo a control, como en
 * caja chica». Tres casos:
 *
 *   · la orden no tiene nada en el control: la factura entra como siempre;
 *   · tiene un documento «a cuenta» —el anticipo, una proforma—: ESE documento
 *     pasa a ser la factura. No se carga otro: los pagos ya hechos quedan como
 *     abonos de la factura, y Proveedores muestra lo que de verdad se debe;
 *   · ya tiene su factura: no se toca, y se dice.
 *
 * La orden queda con el proveedor y el monto de la factura: es lo que se debe.
 *
 * @param datos  { clase, proveedor, ruc, numero, fecha, total, archivo_url, archivo_nombre, origen }
 * @returns { factura, convertido, sinDestino, antes } o { error }
 */
export async function facturaAlControl(solicitud, datos, quien) {
  const total = Math.round((Number(datos.total) || 0) * 100) / 100;
  if (!(total > 0)) return { error: "¿Por cuánto es la factura?" };
  if (!solicitud.lead_id) return { error: "Un gasto de oficina no entra al control de una obra." };
  // Los renglones a sus rubros, si se repartió. Sin reparto, todo al destino de la orden, como siempre.
  // Una parte puede ir a una adición de una orden de cambio por aprobar (236).
  const repartos = (datos.repartos || []).filter(x => Number(x.monto) > 0 && (x.obra_rubro_id || x.obra_actividad_id || x.orden_cambio_linea_id));
  const pasado = avisoDeSobra(repartos, total, "la factura");
  if (pasado) return { error: pasado };

  const ahora = await pedidoAhora(solicitud.id);
  const facturaId = ahora ? ahora.factura_id : solicitud.factura_id;
  let doc = null;
  if (facturaId != null) {
    const { data } = await supabase.from("obra_facturas").select("*").eq("id", facturaId).maybeSingle();
    doc = data && !data.anulada_at ? data : null;
  }
  const alDia = { ...solicitud, factura_id: facturaId ?? null };
  const proveedor = datos.proveedor?.trim() || solicitud.proveedor || null;
  // LA FACTURA MANDA (Hernán, 25/12/2026): la orden pasa al total de la
  // factura, el anticipo que se aprobó en % queda en la plata que se aprobó, y
  // la diferencia con lo aprobado queda dicha en el historial (facturaManda.js).
  const manda = loQueCambiaConLaFactura({ solicitud, antes: datos.antes, total, proveedor });
  const fijo = manda.anticipo ? { campos: manda.anticipo } : null;
  const diferencia = manda.diferencia;
  const alOrden = manda.campos;
  const loQueCambio = manda.nota;

  if (!doc) {
    const r = await facturarCompra(alDia, { ...datos, total }, quien);
    if (r.error) return r;
    await supabase.from("compras_solicitudes").update(alOrden).eq("id", solicitud.id);
    if (loQueCambio) await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, loQueCambio);
    return { factura: r.factura, convertido: false, sinDestino: r.sinDestino, antes: null, anticipo: fijo?.campos || null, diferencia };
  }

  if (!esACuenta(doc)) {
    return { error: `Esta orden ya tiene su factura en el control${doc.numero_factura ? ` (${doc.numero_factura})` : ""}, por $${Number(doc.total).toFixed(2)}. Si llegó otra factura de la misma compra, cargala en el control de obra.` };
  }
  if (datos.numero?.trim() && datos.ruc?.trim()) {
    const ya = await buscarDuplicados({ obraId: doc.obra_id, ruc: datos.ruc, numeroFactura: datos.numero, excluirId: doc.id });
    const f = ya.exactos[0];
    if (f) return { error: `Esa factura ya está en el control: ${f.razon_social || "ese proveedor"} #${f.numero_factura}, por $${Number(f.total).toFixed(2)}${f.subido_por_nombre ? `, cargada por ${f.subido_por_nombre}` : ""}. No se carga otra vez.` };
  }
  const { data: pagos } = await supabase.from("obra_pagos").select("monto").eq("factura_id", doc.id);
  const pagado = Math.round((pagos || []).reduce((t, x) => t + (Number(x.monto) || 0), 0) * 100) / 100;
  if (total < pagado - 0.005) {
    return { error: `Esa factura es por $${total.toFixed(2)} y de esta compra ya se pagaron $${pagado.toFixed(2)}. Revisá el total antes de cargarla.` };
  }

  const clase = ["factura", "nota_venta", "recibo"].includes(datos.clase) ? datos.clase : "factura";
  const campos = {
    clase, tipo_documento: clase.toUpperCase(),
    numero_factura: datos.numero?.trim() || null,
    razon_social: proveedor, ruc: datos.ruc?.trim() || null,
    fecha: datos.fecha || new Date().toISOString().slice(0, 10),
    ...(datos.archivo_url ? { archivo_url: datos.archivo_url, archivo_nombre: datos.archivo_nombre || null } : {}),
    // Lo que dijo el SRI al subirla en la orden: entra al control ya revisada.
    ...sriParaElControl(datos.sri),
  };
  const c = repartos.length
    ? await cambiarElDocumentoConSuReparto(doc, total, repartos, campos)
    : await cambiarElTotalDelDocumento(doc, total, destinoDe(solicitud), campos);
  if (c.error) return { error: "No se pudo cargar la factura: " + c.error };
  const sinDestino = !!c.sinDestino;
  // Lo que NOVA había dicho del papel de antes ya no vale: ahora es la factura (227).
  if (doc.papel_revisado_at || doc.sin_factura_at) await olvidarLaRevisionDelPapel(doc.id);
  // EL PAPEL DE ANTES NO SE PIERDE (Hernán, 16/12/2026: «se debe guardar la
  // información de la proforma, factura y comprobante de pago… todas
  // visibles»). La factura pasa a ser el archivo del documento, y la proforma
  // que se pagó queda como su anexo, con lo que era y por cuánto.
  if (doc.archivo_url && datos.archivo_url && doc.archivo_url !== datos.archivo_url) {
    await guardarElPapelDeAntes(doc, quien);
  }

  const eraQue = doc.clase === "anticipo" ? "el anticipo" : doc.clase === "proforma" ? "la proforma" : "el documento";
  await anotarCambio({ tr: doc.tr ?? null, facturaId: doc.id, tabla: "obra_facturas", filaId: doc.id,
    que: "Llegó la factura de la compra",
    nota: `${eraQue} de $${Number(doc.total).toFixed(2)} pasó a ser ${clase === "factura" ? "la factura" : clase === "recibo" ? "el recibo" : "la nota de venta"}${campos.numero_factura ? ` ${campos.numero_factura}` : ""} por $${total.toFixed(2)}`,
    antes: { clase: doc.clase, total: doc.total, razon_social: doc.razon_social, ruc: doc.ruc, numero_factura: doc.numero_factura },
    despues: { ...campos, total }, quien });

  avisarSiElSriNoLaAcepta(doc.id, datos.sri);
  await supabase.from("compras_solicitudes").update(alOrden).eq("id", solicitud.id);
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien,
    `Llegó la factura${campos.numero_factura ? ` ${campos.numero_factura}` : ""} por $${total.toFixed(2)}: en el control, ${eraQue} de $${Number(doc.total).toFixed(2)} pasó a ser esta factura${pagado > 0.005 ? `, con $${pagado.toFixed(2)} ya pagados` : ""}${sinDestino ? " — falta asignarle el rubro a la diferencia" : ""}.${loQueCambio ? ` ${loQueCambio}` : ""}`);
  return { factura: { ...doc, ...campos, total }, convertido: true, sinDestino, antes: doc, anticipo: fijo?.campos || null, diferencia };
}

/**
 * Cuánto se pagó de esta compra, y quién lo dice.
 *
 * Con el documento en el control, mandan los pagos del control: son los que
 * Proveedores resta para decir qué se debe. Si el documento es un anticipo que
 * después se liquidó contra su factura, cuentan los pagos de los dos. Sin
 * documento —un gasto de oficina, o una compra que todavía no entró al
 * control— vale lo que dice el pedido.
 *
 * @returns { pagado, segun: "control" | "pedido", documento: { id, clase, total, numero, aCuenta, aOficina } | null }
 *   · aOficina  lo que faltaba de él y pasó a Oficina (migración 224): ya no se paga desde la obra
 */
export async function pagadoDeLaCompra(solicitud) {
  const delPedido = { pagado: solicitud?.pagado_at ? Number(solicitud.pagado_monto) || 0 : 0, segun: "pedido", documento: null, comprobantes: [] };
  if (!solicitud?.factura_id) return delPedido;
  // Entero: si es «a cuenta» lo dicen también la clave y la marca de «sin factura» (227).
  const { data: f, error } = await supabase.from("obra_facturas")
    .select("*").eq("id", solicitud.factura_id).maybeSingle();
  // El documento ya no está en el control: queda lo que dice el pedido.
  if (error || !f) return delPedido;
  const suyos = [f.id, f.facturada_con_id].filter(Boolean);
  const [{ data: pagos, error: e2 }, alla] = await Promise.all([
    supabase.from("obra_pagos").select("factura_id,monto,archivo_url,nota_credito_id").in("factura_id", [f.id, f.facturada_con_id].filter(Boolean)),
    loQuePasoAOficina(suyos),
  ]);
  if (e2) return delPedido;
  const aOficina = [...alla.values()].reduce((t, x) => t + x, 0);
  const pagado = Math.round((pagos || []).reduce((t, x) => t + (Number(x.monto) || 0), 0) * 100) / 100;
  // Los que se subieron al registrar el pago en Proveedores: también van en el documento del proveedor.
  const comprobantes = (pagos || []).filter(x => x.archivo_url && !x.nota_credito_id).map(x => x.archivo_url);
  // `aCuenta`: es un anticipo o una proforma, y la factura que llegue lo reemplaza (anticipos.js).
  return { pagado, segun: "control", comprobantes, documento: { id: f.id, clase: f.clase || "factura", total: Number(f.total) || 0, numero: f.numero_factura || null, aCuenta: esACuenta(f), aOficina } };
}

/**
 * Lo pagado de TODAS las órdenes con visto, para la lista: la misma regla que
 * `pagadoDeLaCompra`, en dos consultas en vez de dos por orden.
 *
 * Si el control no contesta, queda lo que dice cada pedido: la lista no se
 * queda sin decir nada porque falló una consulta.
 *
 * @returns { [idDelPedido]: { pagado, segun: "control" | "pedido", conFactura } }
 *   · conFactura  el documento del control ya es la factura (no uno a cuenta):
 *                 lo que se pide después es un abono (Hernán, 11/12/2026)
 */
export async function pagadoDeLasCompras(solicitudes) {
  const conVisto = (solicitudes || []).filter(s => s && CON_VISTO.includes(s.estado));
  const ids = [...new Set(conVisto.map(s => s.factura_id).filter(x => x != null))];
  const documentos = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("obra_facturas")
      .select("*").in("id", ids.slice(i, i + 100));
    if (error) return pagadoDeLasOrdenes(conVisto);
    documentos.push(...(data || []));
  }
  const dePagos = [...new Set(documentos.flatMap(f => [f.id, f.facturada_con_id]).filter(x => x != null))];
  const alla = await loQuePasoAOficina(dePagos);
  const pagos = [];
  for (let i = 0; i < dePagos.length; i += 100) {
    const { data, error } = await supabase.from("obra_pagos")
      .select("factura_id,monto").in("factura_id", dePagos.slice(i, i + 100));
    if (error) return pagadoDeLasOrdenes(conVisto);
    pagos.push(...(data || []));
  }
  // La factura que reemplazó a un anticipo no es el documento de ninguna orden, pero puede tener algo en Oficina.
  const conOficina = [...documentos, ...dePagos.filter(id => !documentos.some(f => Number(f.id) === Number(id))).map(id => ({ id }))]
    .map(f => (alla.has(Number(f.id)) ? { ...f, a_oficina: alla.get(Number(f.id)) } : f));
  const res = pagadoDeLasOrdenes(conVisto, conOficina, pagos);
  const doc = new Map(documentos.map(f => [Number(f.id), f]));
  for (const s of conVisto) {
    const f = s.factura_id != null ? doc.get(Number(s.factura_id)) : null;
    if (f && res[s.id]) res[s.id].conFactura = !esACuenta(f);
  }
  return res;
}

/**
 * CUÁNDO SE DECIDIÓ CADA ORDEN de la lista, y quién (cuandoSeDecidio.js). La
 * fecha del visto está en la orden; la de una devuelta, una anulada o una que
 * espera el visto, en su historial: una consulta para todas.
 *
 * Si el historial no se puede leer, esas filas no dicen la fecha; las demás sí.
 *
 * @returns { [idDeLaOrden]: { verbo, cuando, quien } }
 */
export async function decisionesDeLasCompras(solicitudes = []) {
  const lista = solicitudes || [];
  const ids = lista.filter(s => s && DEL_HISTORIAL.includes(s.estado)).map(s => s.id);
  const pasos = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from("compras_historial")
      .select("solicitud_id,estado_anterior,estado_nuevo,usuario_nombre,created_at")
      .in("solicitud_id", ids.slice(i, i + 100)).in("estado_nuevo", DEL_HISTORIAL);
    if (error) break;
    pasos.push(...(data || []));
  }
  return decisionesDeLasOrdenes(lista, pasos);
}

/**
 * Guardar SOLO contra qué va la compra.
 *
 * Existe aparte porque es la corrección más común de la obra y la hace alguien
 * que no pidió la compra: el residente apunta como puede y quien mira el
 * presupuesto entero lo corrige. Con el "Guardar" general esa corrección
 * viajaba con la descripción, la justificación y la fecha —campos que el que
 * corrige no tocó y no tiene por qué reescribir— y encima quedaba escondido al
 * final de un formulario largo.
 *
 * Escribe cuatro campos y nada más, y DICE SI GUARDÓ: con `select()`, porque
 * un update que no tocó ninguna fila devuelve éxito igual, y entonces la
 * pantalla dice que guardó mientras la asignación sigue vacía.
 */
export async function guardarImputacion(id, { obra_actividad_id, obra_rubro_id, capitulo, destino, orden_cambio_linea_id }) {
  const campos = {
    obra_actividad_id: obra_actividad_id ? Number(obra_actividad_id) : null,
    obra_rubro_id: obra_rubro_id ? Number(obra_rubro_id) : null,
    capitulo: capitulo || null,
    destino: destino?.trim() || null,
    // O la adición de una orden de cambio por aprobar (Hernán, 23/12/2026,
    // migración 238): sin rubro ni agrupación hasta que se apruebe. Elegir un
    // rubro la borra; si es el de una orden ya aprobada, la base la vuelve a
    // poner, para volver a ella si se deshace la aprobación.
    orden_cambio_linea_id: orden_cambio_linea_id ? Number(orden_cambio_linea_id) : null,
  };
  let { data, error } = await supabase.from("compras_solicitudes")
    .update(campos).eq("id", id).select();
  // Sin la 238 en la base: lo demás se guarda como antes; la partida, no se puede.
  if (error && /orden_cambio_linea_id/i.test(error.message)) {
    if (campos.orden_cambio_linea_id) return "Falta correr la migración 238: esta base todavía no guarda una orden de compra contra una orden de cambio por aprobar.";
    const { orden_cambio_linea_id: _sin, ...resto } = campos;
    ({ data, error } = await supabase.from("compras_solicitudes").update(resto).eq("id", id).select());
  }
  if (error) {
    return falta(error)
      ? "Falta correr la migración 067: esta base todavía no guarda la agrupación de una compra."
      : error.message;
  }
  if (!data?.length) {
    return "No se pudo guardar: la base no dejó tocar este pedido.";
  }
  return null;
}

/**
 * Los rubros de la obra de un proyecto, para poder apuntar la solicitud.
 *
 * Se piden por proyecto y no por obra porque quien pide está pensando en el
 * proyecto; la obra la encuentra el código.
 */
export async function rubrosDelProyecto(leadId) {
  if (!leadId) return { obra: null, rubros: [] };
  const { data: obras } = await supabase.from("obras").select("id,nombre,presupuesto_id").eq("lead_id", leadId).limit(1);
  const obra = obras?.[0];
  if (!obra) return { obra: null, rubros: [] };
  // Antes de ofrecer los capítulos, que sean los de hoy: si alguien reorganizó
  // el presupuesto después de activar la obra, acá salían los viejos y no
  // había desde dónde arreglarlo. No toca un solo monto.
  await sincronizarCapitulos(obra);
  // LAS ÓRDENES DE CAMBIO APROBADAS TAMBIÉN SE COMPRAN. Sus rubros entran al
  // control sin agrupación, y como acá se elige primero la agrupación, no
  // había desde dónde apuntarles un pedido. Cada orden aprobada tiene la suya
  // —«OC-01 · título»—; si a alguna le falta, se arma ahora.
  await agruparOrdenesAprobadas(obra.id).catch(() => 0);
  // Las agrupaciones son contra qué se pide: "obra civil", "instalaciones".
  // El capítulo —cómo se contrató— se deduce del rubro cuando hay uno.
  const [{ data }, { data: acts }] = await Promise.all([
    supabase.from("obra_rubros")
      .select("id,numero,capitulo,descripcion,total_base,actividad_id").eq("obra_id", obra.id).order("orden"),
    supabase.from("obra_actividades").select("id,nombre,codigo,orden,origen").eq("obra_id", obra.id).order("orden"),
  ]);
  // Con lo que quitan las órdenes ya cancelado: un rubro anulado no se ofrece.
  return { obra, rubros: await rubrosParaGastarDe(obra.id, data || []), actividades: acts || [] };
}

/**
 * Lo que el control de obra usa para su cuenta, traído igual que lo trae su
 * pantalla: rubros, agrupaciones, facturas con el número de su planilla,
 * asignaciones, pagos, y los pedidos de la obra con sus cotizaciones.
 *
 * Es para mostrar el presupuesto al aprobar (presupuestoDelDestino.js). Se
 * trae una vez por pedido; cambiar el rubro en la pantalla no vuelve a pedirlo.
 *
 * @returns null si el proyecto no tiene obra; si no, las filas
 */
export async function datosDelControlPara(leadId) {
  if (!leadId) return null;
  const { data: obras } = await supabase.from("obras").select("id,lead_id").eq("lead_id", leadId).limit(1);
  const obra = obras?.[0];
  if (!obra) return null;
  const [{ data: rubros }, { data: planillas }, { data: facturas }, { data: actividades }, { data: pagos }, a, b] = await Promise.all([
    supabase.from("obra_rubros").select("*").eq("obra_id", obra.id).order("capitulo_orden").order("orden"),
    supabase.from("planillas").select("id,numero").eq("obra_id", obra.id).order("numero"),
    supabase.from("obra_facturas").select("*").eq("obra_id", obra.id).order("fecha", { ascending: false }),
    supabase.from("obra_actividades").select("*").eq("obra_id", obra.id).order("orden"),
    supabase.from("obra_pagos").select("factura_id,monto,nota_credito_id").eq("obra_id", obra.id),
    supabase.from("compras_solicitudes").select("*").eq("obra_id", obra.id),
    supabase.from("compras_solicitudes").select("*").eq("lead_id", leadId),
  ]);
  const numero = {};
  (planillas || []).forEach(pl => { numero[pl.id] = pl.numero; });
  // Sin las anuladas: no suman ni descuentan de ningún rubro (migración 204).
  const conNumero = (facturas || []).filter(f => !f.anulada_at).map(f => ({ ...f, _planillaNumero: f.planilla_id ? numero[f.planilla_id] ?? null : null }));
  let asignaciones = [];
  if (conNumero.length) {
    const { data } = await supabase.from("obra_asignaciones").select("*").in("factura_id", conNumero.map(f => f.id));
    asignaciones = data || [];
  }
  const solicitudes = repartirSolicitudes([...(a.data || []), ...(b.data || [])], { id: obra.id, lead_id: leadId }).dentro;
  let adjuntos = [], renglones = [];
  if (solicitudes.length) {
    const ids = solicitudes.map(x => x.id);
    const [{ data }, deRenglones] = await Promise.all([
      supabase.from("compras_adjuntos").select("id,solicitud_id,monto,proveedor,tipo").in("solicitud_id", ids),
      renglonesConDestino(ids),
    ]);
    adjuntos = data || [];
    renglones = deRenglones;
  }
  // La misma cuenta que el control: lo que quitan las órdenes, cancelado.
  return { obra, rubros: await rubrosParaGastarDe(obra.id, rubros || []), actividades: actividades || [], facturas: conNumero, asignaciones, pagos: pagos || [], solicitudes, adjuntos, renglones };
}

/**
 * Los renglones de las cotizaciones de esos pedidos, con a qué rubro va cada
 * uno (migración 217): con ellos una orden le resta a cada rubro su parte
 * (repartoDeLaCompra.js, ordenesPorRenglones). Si la base no los tiene, ninguno:
 * cada orden se cuenta entera en su destino, como antes.
 */
export async function renglonesConDestino(solicitudIds = []) {
  if (!solicitudIds.length) return [];
  const { data, error } = await supabase.from("compras_items")
    .select("id,solicitud_id,adjunto_id,monto,aprobado,obra_rubro_id,obra_actividad_id,capitulo")
    .in("solicitud_id", solicitudIds);
  if (error) return [];
  return (data || []).filter(x => x.obra_rubro_id != null || x.obra_actividad_id != null || x.capitulo)
    .length ? data || [] : [];
}

/**
 * De las órdenes que no dicen contra qué van, cuáles lo dicen en sus renglones.
 * @returns { [ordenId]: "todos" | "parte" }  las demás no aparecen
 */
export async function asignadasPorRenglones(solicitudes = []) {
  const sinDestino = (solicitudes || []).filter(s => !s.obra_rubro_id && !s.obra_actividad_id && !s.capitulo && !s.orden_cambio_linea_id && !s.factura_id);
  return loQueDicenSusRenglones(sinDestino, await renglonesConDestino(sinDestino.map(s => s.id)));
}

/** Cada paso queda escrito: sin esto el flujo es una conversación de WhatsApp. */
export async function anotar(solicitudId, antes, despues, quien, comentario) {
  const { error } = await supabase.from("compras_historial").insert({
    solicitud_id: solicitudId, estado_anterior: antes, estado_nuevo: despues,
    usuario_id: quien?.id ?? null, usuario_nombre: quien?.name || null,
    comentario: comentario || null,
  });
  return error ? error.message : null;
}

/**
 * COMENTAR SIN MOVER NADA.
 *
 * Entre "aprobar" y "devolver" faltaba el caso más común de todos: la compra
 * no está para aprobar, pero tampoco hay por qué devolvérsela a nadie. Falta
 * un dato que lo tiene un tercero, hay que confirmar una medida, hay que
 * preguntarle al proveedor. Sin esto, las dos salidas que quedaban eran malas:
 * aprobar algo incompleto, o devolvérsela a quien la pidió como si se hubiera
 * equivocado.
 *
 * La solicitud se queda exactamente donde está —mismo estado, misma tarea, en
 * el tablero de la misma persona— y el comentario queda en su historial. Lo
 * que sí pasa es que los involucrados se enteran hoy: un comentario que nadie
 * ve no sirve para nada, y leerlo recién cuando alguien abre la solicitud es
 * no leerlo.
 */
export async function comentarSolicitud(solicitud, { quien, texto }) {
  const limpio = String(texto || "").trim();
  if (!limpio) return { error: "Escribí el comentario." };
  // Mismo estado de un lado y del otro: en el historial eso se lee como un
  // comentario y no como un movimiento, que es exactamente lo que es.
  const e = await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, limpio);
  if (e) return { error: e };

  // El correo no puede frenar el comentario: si falla, lo escrito ya está.
  fetch("/api/aviso?de=compra", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ solicitudId: solicitud.id, texto: limpio, autorId: quien?.id ?? null }),
  }).catch(() => {});

  return { ok: true };
}

/**
 * Cómo está el pedido AHORA en la base. La ventana tiene una copia de cuando
 * se abrió (copiaAlDia.js). Si no se puede leer, null: no frena nada.
 */
export async function pedidoAhora(id) {
  if (!id) return null;
  const { data, error } = await supabase.from("compras_solicitudes")
    .select("id,estado,tarea_id,factura_id").eq("id", id).maybeSingle();
  return error ? null : data || null;
}

/**
 * Lo que dice si una orden aprobada todavía se puede reabrir para editarla
 * (editarAprobada.js): su paso, lo pagado y su documento en el control, como
 * están ahora. Un pago o una carga desde otra pantalla no llegan a la ventana.
 */
export async function pagoDeLaOrdenAhora(id) {
  if (!id) return null;
  const { data, error } = await supabase.from("compras_solicitudes")
    .select("id,estado,tarea_id,factura_id,pagado_at,pagado_monto").eq("id", id).maybeSingle();
  return error ? null : data || null;
}

/** Lo mismo, dicho: el aviso de que la copia quedó vieja, o "". */
export async function siCambioElPedido(solicitud) {
  return avisoDeCopiaVieja(solicitud, await pedidoAhora(solicitud?.id), ESTADOS);
}

/**
 * Mover la solicitud al siguiente paso y avisarle al que sigue.
 *
 * El aviso es una tarea de FOREMAN: así aparece en el tablero de esa persona,
 * le llega el correo y entra a su resumen de la mañana, sin inventar un segundo
 * sistema de alertas que después nadie mira.
 */
export async function moverA(solicitud, estado, { quien, comentario, paraQuien, titulo, extra = {}, siguientes = null, sinCorreo = false }) {
  // ANTES DE MOVERLO, CÓMO ESTÁ HOY. Si otra pantalla —o el correo— ya lo
  // movió, esta copia es vieja: moverlo de nuevo deja dos tareas para el mismo
  // paso, o lo devuelve a un estado que ya pasó.
  const ahora = await pedidoAhora(solicitud.id);
  const vieja = avisoDeCopiaVieja(solicitud, ahora, ESTADOS);
  if (vieja) return { error: vieja, cambio: true };

  const campos = { estado, ...extra };
  // La fecha del PRIMER pedido de visto: reenviar una devuelta no reinicia la
  // cuenta de cuánto tardó en aprobarse.
  if (estado === "pendiente_aprobacion" && !solicitud.enviado_at) campos.enviado_at = new Date().toISOString();
  if (estado === "aprobada") { campos.aprobador_id = quien?.id ?? null; campos.aprobador_nombre = quien?.name || null; campos.aprobado_at = new Date().toISOString(); }
  if (estado === "comprada") { campos.comprado_por = quien?.id ?? null; campos.comprado_nombre = quien?.name || null; campos.comprado_at = new Date().toISOString(); }
  if (estado === "recibida") { campos.recibido_por = quien?.id ?? null; campos.recibido_nombre = quien?.name || null; campos.recibido_at = new Date().toISOString(); }

  // La tarea anterior ya se cumplió: se cierra para que no quede dando vueltas
  // en el tablero de alguien que ya hizo lo suyo.
  // La que el pedido tiene HOY: la de la copia puede ser de una vuelta anterior.
  const tareaDeAntes = ahora ? ahora.tarea_id : solicitud.tarea_id;
  if (tareaDeAntes) {
    await supabase.from("tasks").update({ status: "listo" }).eq("id", tareaDeAntes);
  }

  let tarea = null;
  if (paraQuien) {
    const fila = {
      // Un gasto de oficina no tiene proyecto. La ventana lo trae como «oficina»,
      // y con eso la tarea no se creaba: el pedido quedaba esperando el visto
      // sin tarea ni correo, y parecía enviado.
      title: titulo, lead_id: leadDeLaTarea(solicitud.lead_id), assignee_id: paraQuien,
      due_date: solicitud.necesita_para || null,
      priority: solicitud.urgente ? "urgente" : "media",
      status: "en-progreso", type: "Compra",
      // El paso va escrito en la tarea: el tablero muestra "esperando visto" en
      // vez de "en proceso", que es cierto y no sirve para nada.
      compra_id: solicitud.id, compra_estado: estado,
      notes: `Gestión de compras · ${solicitud.descripcion}`,
      created_by: quien?.id ?? null,
      ...(estado === "pendiente_aprobacion" ? { es_aprobacion: true, aprobacion_estado: "pendiente" } : {}),
    };
    let { data } = await supabase.from("tasks").insert(fila).select().single();
    // Sin la 069 no existen esas tres columnas: el aviso sale igual, con el
    // aspecto de antes. Que falte una migración no puede frenar una compra.
    if (!data) {
      const { compra_id, compra_estado, type, ...resto } = fila;
      ({ data } = await supabase.from("tasks").insert({ ...resto, type: "Gestión" }).select().single());
    }
    tarea = data;
  }
  campos.tarea_id = tarea?.id ?? null;

  let { error } = await supabase.from("compras_solicitudes").update(campos).eq("id", solicitud.id);
  // Sin la 065 no existe `enviado_at`: la solicitud avanza igual.
  if (error && /column|schema cache/i.test(error.message)) {
    const { enviado_at, ...resto } = campos;
    ({ error } = await supabase.from("compras_solicitudes").update(resto).eq("id", solicitud.id));
  }
  if (error) return { error: error.message };
  await anotar(solicitud.id, solicitud.estado, estado, quien, comentario);

  // La historia de la compra está en la compra (`anotar`, arriba). La bitácora
  // del proyecto ya no repite cada paso: eran 90 de 278 renglones, y tapaban
  // lo que el proyecto tiene para contar.

  // El correo lo manda el servidor, igual que cualquier tarea encargada.
  //
  // Con una excepción: cuando lo que se pide es un VISTO, el correo no puede
  // ser "Verla en FOREMAN →". El que aprueba está en una obra con el teléfono
  // en la mano y lo que tiene abierto es el correo; si para decidir hay que
  // entrar a una aplicación y acordarse de una contraseña, el material espera
  // dos días por un sí que ya estaba decidido. Ese correo lleva la solicitud
  // en PDF, las proformas adjuntas y dos botones.
  // `sinCorreo`: quien la reactiva es quien tiene que dar el visto. La tarea
  // le queda en su tablero; mandarse un correo a sí mismo pidiéndose el visto
  // es ruido.
  if (tarea?.id && estado === "pendiente_aprobacion" && sinCorreo) {
    // nada: ya está mirándola
  } else if (tarea?.id && estado === "pendiente_aprobacion") {
    // Con lo que se acaba de guardar: con qué cotización se compra y por
    // cuánto. El papel adjunto se armaba con la copia de antes del paso, y en
    // una orden recién salida de Diferencias decía el total de la cotización
    // entera en vez de lo que se pide.
    await pedirElVistoPorCorreo({ ...solicitud, ...campos }, tarea, siguientes);
  } else if (tarea?.id) {
    fetch("/api/aviso?de=tarea", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tareaId: tarea.id }),
    }).catch(() => {});
  }
  // Lo que cambió en la solicitud vuelve a la pantalla: si la ventana sigue
  // abierta —una devuelta que volvió sola al subir la cotización— tiene que
  // saber su estado y su tarea nuevos, o el paso siguiente cierra la tarea vieja.
  return { ok: true, campos };
}

/**
 * El pedido de visto, por correo, con el documento adjunto.
 *
 * El PDF se arma ACÁ, en el navegador, porque es donde está la librería; sale
 * en base64 y viaja con el pedido. Las proformas las baja el servidor del
 * depósito, que es donde viven.
 *
 * A QUIÉN LE TOCA DESPUÉS VIAJA RESUELTO. Al aprobar le toca a compras, al
 * devolver a quien la pidió, y esa regla la conoce la pantalla de la solicitud
 * —sabe quién es el asistente de compras y quién el gerente del proyecto—. Si
 * el servidor la volviera a decidir serían dos verdades que se separan el día
 * que cambie el equipo.
 *
 * Y si algo de esto falla, la solicitud ya se movió: la tarea está en el
 * tablero de quien tiene que aprobar y el correo se puede volver a mandar. Un
 * correo que no sale no puede trabar una compra.
 */
async function pedirElVistoPorCorreo(solicitud, tarea, siguientes) {
  let adjunto = null;
  try {
    const [{ pdfSolicitud }, lead, historial, adjuntos, renglones] = await Promise.all([
      import("./pdfSolicitud"),
      solicitud.lead_id
        ? supabase.from("leads").select("nombre").eq("id", solicitud.lead_id).maybeSingle()
        : Promise.resolve({ data: null }),
      historialDe(solicitud.id),
      adjuntosDe(solicitud.id),
      // Los renglones de su cotización: el papel lista qué se pide y cuánto de cada cosa.
      // Si no se pueden traer, el papel sale como antes, sin la lista.
      import("./renglones.js").then(m => m.renglonesDe(solicitud.id)).catch(() => ({ items: [] })),
    ]);
    adjunto = await pdfSolicitud({
      solicitud, obra: lead?.data?.nombre || null,
      pidio: solicitud.solicitante_nombre, historial, adjuntos, items: renglones?.items || [],
    }, "base64");
  } catch { /* sin PDF el correo sale igual: el resumen va en el cuerpo */ }

  try {
    const r = await fetch("/api/aviso?de=aprobar", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tareaId: tarea.id, adjunto,
        okPara: siguientes?.ok ?? null, noPara: siguientes?.no ?? solicitud.solicitante_id ?? null,
      }),
    });
    const d = await r.json().catch(() => ({}));
    return { ok: !d?.error, error: d?.error || null };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ── Los papeles de la solicitud ──────────────────────────────────────────
//
// Dos cosas distintas con el mismo mecanismo: los ANEXOS —la foto de lo que se
// rompió, el plano, la especificación— y las PROFORMAS, que además traen de
// quién son y cuánto cobran, porque son para comparar.

export async function subirAdjunto(solicitud, archivo, { tipo = "respaldo", proveedor, monto, nota, quien, esFactura = false, papel = null }) {
  const limpio = archivo.name.replace(/[^\w.\-]/g, "_").slice(-60);
  const ruta = `compra-${solicitud.id}/${Date.now()}-${limpio}`;
  const { error } = await supabase.storage.from("task-files").upload(ruta, archivo, { upsert: false });
  if (error) return { error: error.message };

  const fila = {
    solicitud_id: solicitud.id, tipo, storage_path: ruta, nombre: archivo.name,
    subido_por: quien?.id ?? null,
    proveedor: proveedor?.trim() || null,
    monto: monto ? Number(monto) : null,
    nota: nota?.trim() || null,
    // Se copia el rubro de la solicitud: así la colección de proformas se lee
    // por rubro sin tener que entrar solicitud por solicitud.
    obra_rubro_id: solicitud.obra_rubro_id || null,
    capitulo: solicitud.capitulo || null,
    // «Es la factura», dicho por quien la sube (migración 212). Solo viaja
    // cuando es que sí: sin la 212 una cotización se sube igual que siempre.
    ...(esFactura ? { es_factura: true } : {}),
    // Qué papel es, con su nombre (233). Solo cuando se sabe.
    ...(papel ? { papel_es: papel } : {}),
  };
  let { data, error: e2 } = await supabase.from("compras_adjuntos").insert(fila).select().single();
  // Sin la 233 no está dónde decir qué papel es: se sube con su marca de antes.
  if (e2 && fila.papel_es && /papel_es/i.test(e2.message)) {
    delete fila.papel_es;
    ({ data, error: e2 } = await supabase.from("compras_adjuntos").insert(fila).select().single());
  }
  // Sin la 212 no está la marca: el papel se sube igual, con todo lo demás.
  if (e2 && esFactura && /es_factura/i.test(e2.message)) {
    delete fila.es_factura;
    ({ data, error: e2 } = await supabase.from("compras_adjuntos").insert(fila).select().single());
  }
  // Sin la 059 no están las columnas nuevas: el archivo se guarda igual.
  if (e2 && /column|schema cache/i.test(e2.message)) {
    const { proveedor: p, monto: m, nota: nt, obra_rubro_id: r, capitulo: c, ...resto } = fila;
    ({ data, error: e2 } = await supabase.from("compras_adjuntos").insert(resto).select().single());
  }
  return e2 ? { error: e2.message } : { adjunto: data };
}

/**
 * LO QUE DIJO EL SRI DE UN PAPEL DE LA ORDEN (migración 226).
 *
 * Se guarda con el papel para verlo en su fila y para que la factura entre al
 * control ya revisada. Sin la 226 no hay dónde: el papel queda igual, y lo que
 * contestó el SRI se ve mientras la ventana esté abierta.
 *
 * @returns null, o el error
 */
/**
 * Lo que NOVA dijo del papel de un documento del control deja de valer: llegó
 * la factura, se subió otro papel o se cambió el número (migración 227). Sin la
 * 227 no hay nada que olvidar, y el error no frena lo demás.
 */
export async function olvidarLaRevisionDelPapel(facturaId) {
  if (!facturaId) return;
  await supabase.from("obra_facturas").update(alOlvidarElPapel()).eq("id", facturaId).then(() => {}, () => {});
}

export async function guardarSriDelPapel(adjuntoId, respuesta) {
  const campos = sriParaElPapel(respuesta);
  if (!adjuntoId || !campos) return null;
  const { error } = await supabase.from("compras_adjuntos").update(campos).eq("id", adjuntoId);
  if (error && /column|schema cache/i.test(error.message)) return null;
  return error ? error.message : null;
}

/**
 * UNA FACTURA QUE EL SRI NO ACEPTA, avisada por correo a quien paga: el mismo
 * aviso que manda el control (api/_aviso-sri.js). Solo las graves. Si el correo
 * falla, la factura ya está en el control: lo que no se pierde es el gasto.
 */
function avisarSiElSriNoLaAcepta(facturaId, sri) {
  if (sri?.estado !== "grave" || !facturaId || typeof fetch !== "function") return;
  fetch("/api/aviso?de=sri", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ factura_id: facturaId }),
  }).catch(() => {});
}

/** Ponerle nombre y precio a una proforma después de subirla. */
export async function actualizarAdjunto(id, campos) {
  const { error } = await supabase.from("compras_adjuntos").update({
    proveedor: campos.proveedor?.trim() || null,
    monto: campos.monto === "" || campos.monto == null ? null : Number(campos.monto),
  }).eq("id", id);
  return error ? error.message : null;
}

export async function borrarAdjunto(adjunto) {
  await supabase.storage.from("task-files").remove([adjunto.storage_path]);
  const { error } = await supabase.from("compras_adjuntos").delete().eq("id", adjunto.id);
  return error ? error.message : null;
}

/** Enlaces temporales para abrirlos: el depósito es privado. */
export async function enlacesDeAdjuntos(archivos = []) {
  return enlacesFirmados(archivos);
}

/**
 * Elegir con qué proforma se compra.
 *
 * El monto y el proveedor de la solicitud pasan a ser los de esa proforma: a
 * partir de acá, "cuánto cuesta esto" tiene una sola respuesta y un papel
 * detrás. Queda escrito en el historial, que es lo que contesta seis meses
 * después por qué se le compró a ese y no al más barato.
 */
export async function elegirProforma(solicitud, proforma, quien, comentario, { anticipoFijo = null } = {}) {
  const campos = { proforma_id: proforma.id, proveedor: proforma.proveedor || solicitud.proveedor || null };
  if (proforma.monto) campos.monto = Number(proforma.monto);
  // Con plata ya pagada, el anticipo aprobado en % queda en su plata: si no,
  // con el monto de la otra cotización daba otra (revisión del 26/12/2026).
  if (campos.monto && anticipoFijo?.campos) Object.assign(campos, anticipoFijo.campos);
  let { error } = await supabase.from("compras_solicitudes").update(campos).eq("id", solicitud.id);
  if (error && /column|schema cache/i.test(error.message)) {
    const { proforma_id, ...resto } = campos;
    ({ error } = await supabase.from("compras_solicitudes").update(resto).eq("id", solicitud.id));
  }
  if (error) return error.message;
  // EN EL HISTORIAL QUEDA LA ELECCIÓN FINAL (eleccionDeProforma.js): las
  // elecciones seguidas de antes —cambios de idea, toques de más— se quitan,
  // y se anota esta. Si no se pueden leer o quitar, se anota igual: la
  // pantalla saltea las repetidas al mostrarlas.
  const antes = eleccionesDeAntes(await historialDe(solicitud.id));
  if (antes.length) await supabase.from("compras_historial").delete().in("id", antes);
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien,
    `Proforma elegida: ${proforma.proveedor || proforma.nombre}${proforma.monto ? ` · $${Number(proforma.monto).toFixed(2)}` : ""}${comentario ? ` · ${comentario}` : ""}${campos.monto && anticipoFijo?.nota ? ` · ${anticipoFijo.nota}` : ""}`);
  return null;
}

/**
 * Borrar el pedido.
 *
 * Se pide desde el teléfono, parado en la obra, y se escribe mal: el proyecto
 * equivocado, dos veces el mismo, "200 sacos" donde iban 20. Sin poder
 * borrarlo, lo que queda es un pedido muerto en la lista de todos —que alguien
 * va a tener que anular, explicar o simplemente aprender a ignorar—. Una lista
 * con basura adentro se deja de leer, y entonces el módulo no sirve.
 *
 * Lo borra quien lo pidió mientras no se haya comprado: después hay plata
 * comprometida contra un rubro y un proveedor esperando. Gerencia y compras
 * borran también después, salvo que ya tenga factura en el control de obra:
 * ahí el gasto existe por su cuenta y borrar el pedido solo rompería el
 * vínculo, dejando una factura que nadie puede explicar de dónde salió.
 *
 * Se lleva lo suyo: las cotizaciones del depósito, el historial, y la tarea
 * que le dejó a alguien. Un aviso de algo que ya no existe es peor que
 * ninguno: el que lo abre no entiende qué pasó.
 */
/**
 * De las compras devueltas, cuáles tienen una cotización que llegó después de
 * la devolución (ver devueltas.js). Para la lista: una devuelta que ya tiene
 * lo que se le pidió no puede verse igual que una que sigue esperando.
 *
 * @param solicitudes  las de la lista
 * @returns Set con los id de las que tienen cotización nueva
 */
export async function devueltasConCotizacionNueva(solicitudes = []) {
  const devueltas = (solicitudes || []).filter(s => s.estado === "requiere_info");
  if (!devueltas.length) return new Set();
  const ids = devueltas.map(s => s.id);
  const [{ data: pasos }, { data: papeles }] = await Promise.all([
    supabase.from("compras_historial").select("solicitud_id,estado_anterior,estado_nuevo,created_at").in("solicitud_id", ids).eq("estado_nuevo", "requiere_info"),
    supabase.from("compras_adjuntos").select("solicitud_id,tipo,created_at").in("solicitud_id", ids).eq("tipo", "cotizacion"),
  ]);
  return new Set(devueltas.filter(s => cotizacionesDesdeQueSeDevolvio({
    solicitud: s, historial: (pasos || []).filter(h => h.solicitud_id === s.id), adjuntos: (papeles || []).filter(a => a.solicitud_id === s.id),
  }).length).map(s => s.id));
}

/**
 * ANULAR UNA ORDEN (Hernán, 3/12/2026; las reglas, en anulacion.js).
 *
 * No se borra nada: la orden pasa a «Anulada» con sus papeles y su historial,
 * se cierra la tarea que tenía pendiente —ya no le toca a nadie— y queda
 * escrito quién la anuló y por qué. Deja de contar sola: todas las sumas piden
 * por su nombre los estados que cuentan, y «anulada» no es ninguno.
 *
 * @param motivo  por qué se anula; sin motivo no se anula
 * @returns { ok, campos } o { error }
 */
export async function anularSolicitud(solicitud, motivo, quien) {
  const porQue = String(motivo || "").trim();
  if (!porQue) return { error: FALTA_EL_MOTIVO };
  // CÓMO ESTÁ HOY: el documento pudo cargarse desde el control después de
  // que se abrió esta ventana. Si no se puede leer, vale la copia.
  const ahora = await pedidoAhora(solicitud.id);
  const traba = trabaParaAnular(ahora ? { ...solicitud, factura_id: ahora.factura_id } : solicitud);
  if (traba) return { error: traba };

  const m = await moverA(solicitud, "anulada", { quien, comentario: porQue, paraQuien: null, titulo: "" });
  if (m.error) return m;
  await cerrarElAvisoDePago(solicitud.id);

  // A los de esta orden —quien la pidió, quien la aprobó, quien la compraba—,
  // para que no se enteren al buscarla. Si el correo falla, ya está anulada.
  fetch("/api/aviso?de=compra", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ solicitudId: solicitud.id, texto: porQue, autorId: quien?.id ?? null, anulada: true }),
  }).catch(() => {});
  return m;
}

export async function borrarSolicitud(solicitud) {
  if (solicitud.factura_id) {
    return "Esta compra ya tiene su factura en el control de obra. Borrá la factura allá si hace falta; el pedido es el respaldo de ese gasto.";
  }
  const adjuntos = await adjuntosDe(solicitud.id);
  const rutas = adjuntos.map(a => a.storage_path).filter(Boolean);
  if (rutas.length) await supabase.storage.from("task-files").remove(rutas);
  if (solicitud.tarea_id) await supabase.from("tasks").delete().eq("id", solicitud.tarea_id);
  // El historial y los adjuntos se van solos por la llave foránea, pero no
  // todas las bases tienen el borrado en cascada activo: se piden explícitos.
  await supabase.from("compras_adjuntos").delete().eq("solicitud_id", solicitud.id);
  await supabase.from("compras_historial").delete().eq("solicitud_id", solicitud.id);

  const { error } = await supabase.from("compras_solicitudes").delete().eq("id", solicitud.id);
  if (error) return error.message;

  if (solicitud.lead_id) {
    await supabase.from("lead_movimientos").insert({
      lead_id: solicitud.lead_id, tipo: "compra", automatico: true,
      detalle: `Pedido borrado: ${solicitud.descripcion}`,
    }).select();
  }
  return null;
}

/**
 * El pedido estaba en el proyecto equivocado.
 *
 * Pasa: se pide desde el teléfono, el selector venía con otro proyecto cargado
 * y nadie lo mira hasta que la compra aparece en el control de la obra que no
 * es. Corregirlo tiene que poder hacerse, y solo gerencia o compras pueden —si
 * lo pudiera mover quien lo pidió, el pedido desaparecería de su propia vista
 * y de la de su gerente sin que ninguno de los dos se entere.
 *
 * El capítulo y el rubro se borran al mover: eran de la obra anterior, y
 * dejarlos apuntando ahí carga plata comprometida contra un rubro de otro
 * proyecto. Se vuelven a elegir, que es un clic y es honesto.
 */
export async function moverDeProyecto(solicitud, leadId, quien, nombreNuevo) {
  const campos = { lead_id: leadDe(leadId), capitulo: null, obra_actividad_id: null, obra_rubro_id: null, obra_id: null };
  let { error } = await supabase.from("compras_solicitudes").update(campos).eq("id", solicitud.id);
  if (error && /column|schema cache/i.test(error.message)) {
    const { capitulo, obra_actividad_id, obra_rubro_id, ...resto } = campos;
    ({ error } = await supabase.from("compras_solicitudes").update(resto).eq("id", solicitud.id));
  }
  if (error) return error.message;

  const donde = nombreNuevo || (campos.lead_id ? "otro proyecto" : "gasto de oficina");
  const detalle = `Pedido movido a ${donde}: ${solicitud.descripcion}`;
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien,
    `Movido a ${donde} — hay que volver a elegir la agrupación`);
  // Las dos bitácoras se enteran: de dónde salió y a dónde entró. Un gasto de
  // oficina no tiene bitácora, así que esa punta simplemente no se escribe.
  const movimientos = [];
  if (solicitud.lead_id) movimientos.push({ lead_id: solicitud.lead_id, tipo: "compra", automatico: true, detalle,
    autor_id: quien?.id ?? null, autor_nombre: quien?.name || null });
  if (campos.lead_id) movimientos.push({ lead_id: campos.lead_id, tipo: "compra", automatico: true,
    detalle: `Pedido recibido de otro proyecto: ${solicitud.descripcion}`,
    autor_id: quien?.id ?? null, autor_nombre: quien?.name || null });
  if (movimientos.length) await supabase.from("lead_movimientos").insert(movimientos).select();
  return null;
}

/**
 * La compra entra al control de obra.
 *
 * Este es el momento en que la plata deja de estar hablada. Hasta acá la
 * solicitud estaba COMPROMETIDA contra su agrupación: se dijo que se iban a
 * gastar mil dólares. Con el documento cargado pasa a ser INVERTIDO y descuenta
 * el rubro de verdad.
 *
 * Entra el total del documento, no lo que se pagó. Una factura con un anticipo
 * del 40% ya se debe entera —el material ya está en obra y el rubro ya se
 * consumió—; lo que falta pagar es un problema de caja, no de avance, y vive en
 * Proveedores. Mezclar las dos cosas hace que una obra con buen crédito parezca
 * ir mejor que una que paga al contado.
 *
 * Faltaba justo este paso: Johanna marcaba "ya la compré" y alguien tenía que
 * acordarse de ir a cargar la factura a mano. Si no lo hacía, la compra quedaba
 * comprometida para siempre y el control mentía en los dos sentidos.
 */
export async function facturarCompra(solicitud, datos, quien) {
  const total = Number(datos.total) || 0;
  if (!(total > 0)) return { error: "¿Por cuánto es el documento?" };
  if (!solicitud.lead_id) return { error: "Un gasto de oficina no entra al control de una obra." };

  // EL PEDIDO NO ENTRA DOS VECES AL CONTROL. Si hoy ya tiene un documento que
  // esta copia no conoce —se cargó hace un momento y un paso de después
  // falló, o se cargó desde otra pantalla—, cargarlo de nuevo es una factura
  // repetida con sus asignaciones repetidas.
  if (yaTieneOtroDocumento(solicitud, await pedidoAhora(solicitud.id))) return { error: AVISO_YA_TIENE_DOCUMENTO };

  // LOS RENGLONES REPARTIDOS NO PUEDEN SUMAR MÁS QUE EL DOCUMENTO.
  //
  // El anticipo de $400 sobre una proforma de $1.000: NOVA lee los renglones
  // del papel —los mil— y el documento que entra al control es por
  // cuatrocientos. Guardar los renglones tal cual deja mil asignados a rubros
  // por un documento de cuatrocientos. Se mira antes de escribir nada.
  const repartos = (datos.repartos || []).filter(x => Number(x.monto) > 0 && (x.obra_rubro_id || x.obra_actividad_id || x.orden_cambio_linea_id));
  const pasado = avisoDeSobra(repartos, total, "el documento");
  if (pasado) return { error: pasado };

  const { data: obras } = await supabase.from("obras").select("id").eq("lead_id", solicitud.lead_id).limit(1);
  const obra = obras?.[0];
  if (!obra) return { error: "Este proyecto todavía no tiene una obra activa en Control de Obra." };

  // LA MISMA FACTURA NO ENTRA DOS VECES, tampoco desde Compras. Mismo RUC y
  // mismo número es el mismo documento, entre por donde entre: si ya está en
  // el control —cargado desde la planilla o desde caja chica— se engancha, no
  // se vuelve a cargar.
  if (datos.numero?.trim() && datos.ruc?.trim()) {
    const ya = await buscarDuplicados({ obraId: obra.id, ruc: datos.ruc, numeroFactura: datos.numero });
    const f = ya.exactos[0];
    if (f) {
      const como = { manual: "a mano", nova: "con NOVA", caja_chica: "desde caja chica" }[f.origen] || "";
      return { error: `Esa factura ya está en el control: ${f.razon_social || "ese proveedor"} #${f.numero_factura}, por $${Number(f.total).toFixed(2)}, cargada ${como}${f.subido_por_nombre ? ` por ${f.subido_por_nombre}` : ""}. No se carga otra vez: enganchala desde el aviso de arriba, o desde Alertas en el control.` };
    }
  }

  // A la planilla abierta; si no hay ninguna, queda sin corte y se asigna
  // después. Una factura sin planilla ya salió de la caja igual.
  const { data: planillas } = await supabase.from("planillas")
    .select("id,numero,estado").eq("obra_id", obra.id).order("numero");
  const abierta = (planillas || []).find(p => p.estado === "abierta") || (planillas || []).slice(-1)[0] || null;

  // EL PAPEL VIAJA CON LA FACTURA. El documento que se leyó o se adjuntó en
  // Compras está en el mismo depósito que las facturas del control: se apunta
  // a él, no se vuelve a subir. Sin esto la factura entraba al control "sin
  // archivo" aunque el PDF estuviera a un clic, en el pedido.
  const papel = datos.archivo_url
    ? { archivo_url: datos.archivo_url, archivo_nombre: datos.archivo_nombre || null }
    : await papelDelPedido(solicitud);

  const fila = {
    obra_id: obra.id, planilla_id: abierta?.id || null,
    ...papel,
    fecha: datos.fecha || new Date().toISOString().slice(0, 10),
    clase: datos.clase || "factura",
    tipo_documento: (datos.clase || "factura").toUpperCase(),
    numero_factura: datos.numero?.trim() || null,
    razon_social: datos.proveedor?.trim() || solicitud.proveedor || null,
    ruc: datos.ruc?.trim() || null,
    detalle: solicitud.descripcion,
    justificacion: solicitud.justificacion || null,
    total,
    // «nova» solo cuando el papel lo leyó NOVA y se registra tal cual: desde
    // un pendiente de la compra (pendientes.js).
    origen: datos.origen === "nova" ? "nova" : "manual",
    subido_por: quien?.id ?? null, subido_por_nombre: quien?.name || null,
    // Lo que dijo el SRI al subirla en la orden (sriDelPapel.js): entra al
    // control ya revisada, como si se hubiera cargado allá.
    ...sriParaElControl(datos.sri),
    // LA MISMA TR QUE LA ORDEN (migración 202): la factura no abre una
    // transacción nueva, es el papel de la que ya existe.
    ...(solicitud.tr ? { tr: solicitud.tr } : {}),
  };
  let { data: factura, error } = await supabase.from("obra_facturas").insert(fila).select().single();
  if (error && /column|schema cache/i.test(error.message)) {
    const { clase, tr, clave_acceso, sri_estado, sri_hallazgos, sri_revisado_at, ...resto } = fila;
    ({ data: factura, error } = await supabase.from("obra_facturas").insert(resto).select().single());
  }
  if (error) return { error: "No se pudo cargar el documento: " + error.message };
  avisarSiElSriNoLaAcepta(factura.id, datos.sri);

  // Contra qué del presupuesto.
  //
  // UNA FACTURA PUEDE SERVIR A VARIOS RUBROS: la de ferretería trae cemento,
  // varilla y alambre, y eso es albañilería, estructura e instalaciones. Si
  // vienen renglones repartidos —NOVA los leyó y alguien los emparejó— se
  // guarda uno por cada rubro, que es el dato exacto.
  //
  // Si no vienen, el destino es el del pedido: lo eligió quien pidió, hace
  // semanas, y volver a preguntarlo acá es pedirle a Johanna que adivine de qué
  // era la compra.
  // Si quedó sin asignar hay que decirlo: una factura sin destino entra al
  // control y no descuenta de ningún lado.
  //
  // Y EL TÍTULO NO LLEVA EL PESO, SOLO SUS RUBROS: un pedido contra una
  // agrupación entra repartido entre sus rubros (`aSusRubros`).
  let asignado = false;
  if (repartos.length) {
    const filas = await aSusRubros(obra.id, repartos.map(columnasDeLaParte));
    await supabase.from("obra_asignaciones").insert(filas.map(f => ({ factura_id: factura.id, ...f })));
    asignado = true;
  } else {
    // Su rubro, su agrupación o la adición de una orden de cambio por aprobar.
    const destino = destinoDe(solicitud);
    if (destino) {
      const filas = await aSusRubros(obra.id, [{ ...destino, monto: total }]);
      await supabase.from("obra_asignaciones").insert(filas.map(f => ({ factura_id: factura.id, ...f })));
      asignado = true;
    }
  }

  // Enganchada al pedido: con esto deja de contarse como comprometido —si no,
  // la misma plata pesaría dos veces sobre el mismo rubro.
  // Y con a quién se le compró y por cuánto, si el pedido no lo sabía. Un
  // anticipo no es el precio de la compra: ese no pisa el monto.
  await supabase.from("compras_solicitudes").update({
    factura_id: factura.id, obra_id: obra.id,
    ...(fila.razon_social && !solicitud.proveedor ? { proveedor: fila.razon_social } : {}),
    ...(solicitud.monto == null && fila.clase !== "anticipo" ? { monto: total } : {}),
  }).eq("id", solicitud.id);

  // Sin número no es la factura: se dice que es la proforma y que la factura
  // falta (Hernán, 16/12/2026). Cuenta como gasto igual, porque se pagó.
  const queEs = fila.clase === "anticipo" ? "Anticipo" : fila.clase === "proforma" || facturaSinDatos(fila) ? "Proforma"
    : fila.clase === "nota_venta" ? "Nota de venta" : fila.clase === "recibo" ? "Recibo" : "Factura";
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien,
    `${queEs}${fila.numero_factura ? ` ${fila.numero_factura}` : ""} por $${total.toFixed(2)} cargad${queEs === "Anticipo" || queEs === "Recibo" ? "o" : "a"} al control de obra${facturaSinDatos(fila) ? ": falta la factura" : ""}${asignado ? "" : " — falta asignarle el rubro"}`);

  return { factura, sinDestino: !asignado, sinPlanilla: !abierta };
}

/**
 * El papel con el que el pedido entra al control: el último respaldo —la
 * factura, el recibo— o, si nadie subió uno, la cotización que se eligió.
 *
 * Muchas veces son el mismo papel: quien pide el pago sube la factura como
 * cotización, se aprueba y se paga. Sin esto esa factura entraba al control
 * «sin archivo» con el PDF a un clic, en el pedido.
 */
async function papelDelPedido(solicitud) {
  const { data } = await supabase.from("compras_adjuntos")
    .select("id,tipo,storage_path,nombre,proveedor,monto,created_at").eq("solicitud_id", solicitud.id);
  const a = documentoSugerido(solicitud, data || []).papel;
  return a ? { archivo_url: a.storage_path, archivo_nombre: a.nombre } : {};
}

/**
 * Los papeles que esa factura tiene en Compras: los adjuntos del pedido que
 * la originó. Para que quien la abre en el control pueda decir "el documento
 * es este" sin volver a subirlo.
 */
export async function papelesDeLaFactura(facturaId) {
  if (!facturaId) return [];
  const { data: sols } = await supabase.from("compras_solicitudes").select("id").eq("factura_id", facturaId);
  if (!sols?.length) return [];
  const { data } = await supabase.from("compras_adjuntos").select("*")
    .in("solicitud_id", sols.map(x => x.id)).order("created_at", { ascending: false });
  return data || [];
}

/**
 * Se pagó.
 *
 * No mueve el estado y es a propósito: el estado contesta a quién le toca
 * ahora —comprar, recibir—, y el pago no se mete en esa fila. Se paga por
 * adelantado, contra entrega o a treinta días, y en los tres casos la compra
 * sigue su camino. Es una fecha al costado, no un paso más.
 *
 * El monto es opcional: muchas veces se paga exactamente lo de la proforma y
 * repetirlo es trabajo de más. En blanco, vale el de la compra.
 */
export async function registrarPago(solicitud, { monto, quien, comentario, forma = "otro", fecha = null, anticipoAprobado = null }) {
  // CON EL DOCUMENTO EN EL CONTROL, EL PAGO ES UN ABONO A ESE DOCUMENTO.
  //
  // Proveedores calcula lo que se debe restando los pagos de `obra_pagos` al
  // total del documento: un pago que solo se marca en el pedido deja una
  // deuda que ya no existe. Y lo que se escribe acá es ESTE pago, no el total
  // pagado: en blanco es «lo que falta». Antes, pagar el saldo de una factura
  // ya abonada no registraba nada, y subir el comprobante de un anticipo del
  // 50% dejaba el pedido como pagado entero.
  let pagaAhora = null, pagado = null;
  if (solicitud.factura_id) {
    const { data: f } = await supabase.from("obra_facturas")
      .select("id,obra_id,total,clase").eq("id", solicitud.factura_id).maybeSingle();
    if (f) {
      const { data: ya } = await supabase.from("obra_pagos").select("monto").eq("factura_id", f.id);
      const antes = (ya || []).reduce((t, x) => t + (Number(x.monto) || 0), 0);
      // OTRO ANTICIPO, Y LA FACTURA TODAVÍA NO LLEGÓ. El documento del control
      // es el anticipo: lo que se le adelantó al proveedor. Con el segundo
      // anticipo ya aprobado, ese documento crece hasta lo adelantado —no se
      // abre otro—, y el pago entra contra él. Nunca más que lo aprobado.
      const conEste = Math.round((antes + (Number(monto) || 0)) * 100) / 100;
      if (f.clase === "anticipo" && Number(monto) > 0 && Number(anticipoAprobado) > 0
        && conEste > Number(f.total) + 0.005 && conEste <= Number(anticipoAprobado) + 0.005) {
        const c = await cambiarElTotalDelDocumento(f, conEste, destinoDe(solicitud));
        if (c.error) return "No se pudo sumar este anticipo al del control: " + c.error;
        await anotarCambio({ facturaId: f.id, tabla: "obra_facturas", filaId: f.id, que: "Otro anticipo al mismo proveedor",
          nota: `el anticipo pasó de $${Number(f.total).toFixed(2)} a $${conEste.toFixed(2)}`, antes: { total: f.total }, despues: { total: conEste }, quien });
        f.total = conEste;
      }
      const aOficina = (await loQuePasoAOficina([f.id])).get(Number(f.id)) || 0;
      const a = abonoAlControl({ total: f.total, pagado: antes, escrito: monto, esAnticipo: f.clase === "anticipo", aOficina });
      if (a.error) return a.error;
      if (a.monto > 0.005) {
        const r = await pagarFactura(f, { monto: a.monto, forma, fecha, nota: "Registrado desde Órdenes de compra" }, quien);
        if (r?.error) return "No se pudo registrar el pago en el control: " + r.error;
      }
      pagaAhora = a.monto;
      pagado = Math.round((antes + a.monto) * 100) / 100;
    }
  }
  // Sin documento en el control —un gasto de oficina— la marca del pedido es
  // todo lo que hay.
  //
  // CADA PAGO SE SUMA A LOS DE ANTES (revisión del 26/12/2026): el segundo
  // pisaba al primero, y una orden pagada en dos partes decía solo la última.
  // En blanco, como con documento, es lo que falta.
  if (pagado == null) {
    const { data: hoy } = await supabase.from("compras_solicitudes").select("pagado_at,pagado_monto").eq("id", solicitud.id).maybeSingle();
    const ya = hoy || solicitud;
    const antes = ya.pagado_at ? Number(ya.pagado_monto) || 0 : 0;
    const vale = Number(solicitud.monto ?? solicitud.monto_estimado) || 0;
    pagaAhora = monto ? Number(monto)
      : antes > 0.005 ? (vale > antes + 0.005 ? Math.round((vale - antes) * 100) / 100 : 0)
        : (solicitud.monto ?? solicitud.monto_estimado ?? null);
    pagado = pagaAhora == null && !(antes > 0) ? null : Math.round((antes + (Number(pagaAhora) || 0)) * 100) / 100;
  }

  const campos = {
    pagado_at: new Date().toISOString(),
    pagado_por: quien?.id ?? null,
    pagado_nombre: quien?.name || null,
    pagado_monto: pagado,
  };
  const { error } = await supabase.from("compras_solicitudes").update(campos).eq("id", solicitud.id);
  if (error) return /column|schema cache/i.test(error.message) ? "Falta correr la migración 065." : error.message;

  const cuanto = pagaAhora ? ` · $${Number(pagaAhora).toFixed(2)}` : "";
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, `Pagado${cuanto}${comentario ? ` · ${comentario}` : ""}`);
  if (solicitud.lead_id) await supabase.from("lead_movimientos").insert({
    lead_id: solicitud.lead_id, tipo: "compra", automatico: true,
    detalle: `Pagado${cuanto}: ${solicitud.descripcion}`,
    autor_id: quien?.id ?? null, autor_nombre: quien?.name || null,
  }).select();
  return null;
}

/**
 * El pedido se entera de un pago que ya se registró en el control al cargar
 * el documento. Sin esto la compra quedaba «en el control, falta registrar el
 * pago» con el pago hecho, y alguien lo registraba otra vez.
 */
export async function marcarPagoDelPedido(solicitud, monto, quien) {
  const { error } = await supabase.from("compras_solicitudes").update({
    pagado_at: new Date().toISOString(), pagado_por: quien?.id ?? null, pagado_nombre: quien?.name || null,
    pagado_monto: Number(monto) || null,
  }).eq("id", solicitud.id);
  if (error) return error.message;
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, `Pagado · $${Number(monto).toFixed(2)} · al cargar el documento al control`);
  return null;
}

/**
 * Los documentos del control que pueden ser el de este pedido: para cuando la
 * factura ya se cargó desde la planilla y nadie la enganchó.
 *
 * @returns { obra, candidatas }
 */
export async function documentosDelControlPara(solicitud) {
  if (!solicitud?.lead_id) return { obra: null, candidatas: [] };
  const { data: obras } = await supabase.from("obras").select("id").eq("lead_id", solicitud.lead_id).limit(1);
  const obra = obras?.[0];
  if (!obra) return { obra: null, candidatas: [] };
  const [{ data: facturas }, { data: tomadas }, { data: adjuntos }, { data: pagos }] = await Promise.all([
    // Una anulada no se le ofrece a nadie para enganchar (migración 204).
    soloVivas(f => f(supabase.from("obra_facturas").select("id,obra_id,fecha,clase,numero_factura,razon_social,total").eq("obra_id", obra.id).order("fecha", { ascending: false }))),
    supabase.from("compras_solicitudes").select("id,factura_id").not("factura_id", "is", null),
    supabase.from("compras_adjuntos").select("id,tipo,proveedor,monto").eq("solicitud_id", solicitud.id),
    supabase.from("obra_pagos").select("factura_id,monto").eq("obra_id", obra.id),
  ]);
  return {
    obra,
    candidatas: candidatasDelControl(solicitud, {
      facturas: facturas || [], enganchadas: (tomadas || []).map(x => x.factura_id), adjuntos: adjuntos || [], pagos: pagos || [],
    }),
  };
}

/**
 * «Es este»: enganchar el pedido a un documento que ya estaba en el control, y
 * dejar los dos diciendo lo mismo.
 *
 *   · el pedido deja de contar como comprometido (engancharFactura);
 *   · si Compras decía «pagado» y el control no tenía ese pago, se registra
 *     —nunca por más de lo que el documento vale—;
 *   · el pedido queda con lo que de verdad está pagado, y avanza a «comprada».
 *
 * @returns { ok, pagado } o { error }
 */
export async function engancharYPonerAlDia(solicitud, factura, quien) {
  const err = await engancharFactura(solicitud, factura, quien);
  if (err) return { error: err };

  const { data: ya } = await supabase.from("obra_pagos").select("monto").eq("factura_id", factura.id);
  const enControl = (ya || []).reduce((t, x) => t + (Number(x.monto) || 0), 0);
  const aOficina = (await loQuePasoAOficina([factura.id])).get(Number(factura.id)) || 0;
  const p = pagoAlEnganchar({
    total: (Number(factura.total) || 0) - aOficina, pagadoEnControl: enControl,
    pagadoEnCompras: solicitud.pagado_monto, estabaPagado: !!solicitud.pagado_at,
  });
  let pagado = enControl;
  if (p.registrar > 0.005) {
    const r = await pagarFactura({ id: factura.id, obra_id: factura.obra_id }, {
      monto: p.registrar, forma: "otro", nota: "Registrado desde Órdenes de compra",
      fecha: solicitud.pagado_at ? String(solicitud.pagado_at).slice(0, 10) : null,
    }, quien);
    if (r?.error) return { error: "Quedó enganchada, pero el pago no se registró en el control: " + r.error };
    pagado = p.pagado;
  }

  const campos = {};
  if (pagado > 0.005) {
    campos.pagado_monto = Math.round(pagado * 100) / 100;
    if (!solicitud.pagado_at) Object.assign(campos, { pagado_at: new Date().toISOString(), pagado_por: quien?.id ?? null, pagado_nombre: quien?.name || null });
  }
  if (!solicitud.proveedor && factura.razon_social) campos.proveedor = factura.razon_social;
  // LA FACTURA MANDA TAMBIÉN POR ACÁ (revisión del 26/12/2026). Enganchada
  // desde el control, desde Alertas o desde caja chica, la orden seguía en lo
  // de la cotización: solo la factura subida en la orden la cambiaba. Con una
  // factura de verdad —con su número o su clave del SRI—, la orden pasa a su
  // total, el anticipo aprobado en % queda en su plata y la diferencia se dice.
  // Un anticipo o una proforma pagada no son la factura: ahí no cambia.
  const { data: doc } = await supabase.from("obra_facturas")
    .select("id, clase, total, numero_factura, clave_acceso, sin_factura_at, facturada_con_id, razon_social")
    .eq("id", factura.id).maybeSingle();
  // Si la misma factura es también de otra orden, no se sabe cuánto le toca a
  // cada una: esta queda en lo que tenía (en los datos del 26/12, ninguna).
  const { data: otras } = await supabase.from("compras_solicitudes").select("id")
    .eq("factura_id", factura.id).neq("id", solicitud.id).limit(1);
  let loQueCambio = "";
  if (doc && !esACuenta(doc) && Number(doc.total) > 0 && !otras?.length) {
    const manda = loQueCambiaConLaFactura({ solicitud, total: doc.total, proveedor: solicitud.proveedor || doc.razon_social });
    Object.assign(campos, manda.campos);
    loQueCambio = manda.nota;
  } else if (solicitud.monto == null && (doc?.clase || factura.clase) !== "anticipo") {
    campos.monto = Number(doc?.total ?? factura.total) || null;
  }
  if (Object.keys(campos).length) await supabase.from("compras_solicitudes").update(campos).eq("id", solicitud.id);
  if (loQueCambio) await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, loQueCambio);

  // Con el documento en el control la compra está hecha: le toca a quien la
  // pidió decir que llegó, si está en la obra.
  if (solicitud.estado === "aprobada") {
    const r = await moverA({ ...solicitud, ...campos, factura_id: factura.id }, "comprada", {
      quien, comentario: null, paraQuien: await aQuienLeLlega(solicitud, quien), titulo: tituloDelPaso("Recibir", solicitud),
    });
    if (r?.error) return r;
    // Y si esa factura todavía no se pagó, a quien paga.
    const alDia = { ...solicitud, ...campos };
    const total = (Number(factura.total) || 0) - aOficina, anticipo = anticipoDe(alDia, Number(alDia.monto) || total)?.monto ?? null;
    await avisarElPago(alDia, { monto: faltaPagarAhora({ total, pagado, anticipo }), total, anticipo }, await quienPaga(), quien);
  }
  return { ok: true, pagado };
}

/** Se pagó por error, o se deshizo el pago. */
export async function deshacerPago(solicitud, quien) {
  const { error } = await supabase.from("compras_solicitudes")
    .update({ pagado_at: null, pagado_por: null, pagado_nombre: null, pagado_monto: null })
    .eq("id", solicitud.id);
  if (error) return error.message;
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien, "Se deshizo el pago");
  return null;
}

/**
 * Todas las proformas de un proyecto, agrupadas por rubro del presupuesto.
 *
 * Es el historial de precios que la oficina ya tiene y no puede consultar:
 * "¿a cómo nos han cotizado el hormigón este año?" hoy se contesta buscando en
 * WhatsApp.
 */
export async function proformasPorRubro(leadId) {
  const { data: solicitudes } = await supabase.from("compras_solicitudes")
    .select("id,descripcion,capitulo,obra_rubro_id,estado,proforma_id").eq("lead_id", leadId);
  const ids = (solicitudes || []).map(s => s.id);
  if (!ids.length) return { grupos: [], solicitudes: [] };

  const { data: adjuntos } = await supabase.from("compras_adjuntos")
    .select("*").in("solicitud_id", ids).eq("tipo", "cotizacion").order("created_at", { ascending: false });

  const porSolicitud = new Map((solicitudes || []).map(s => [s.id, s]));
  const grupos = new Map();
  (adjuntos || []).forEach(a => {
    const s = porSolicitud.get(a.solicitud_id);
    const clave = a.capitulo || s?.capitulo || "SIN CAPÍTULO";
    if (!grupos.has(clave)) grupos.set(clave, { capitulo: clave, proformas: [] });
    grupos.get(clave).proformas.push({ ...a, solicitud: s, elegida: s?.proforma_id === a.id });
  });
  return { grupos: [...grupos.values()].sort((a, b) => a.capitulo.localeCompare(b.capitulo)), solicitudes: solicitudes || [] };
}

/**
 * Los pedidos de esta obra que todavía no tienen su factura.
 *
 * Son los que están pesando como "comprometido" en el control. Se ofrecen al
 * cargar una factura para poder engancharlos: hasta acá la factura entraba por
 * Control de Obra y el pedido se quedaba comprometido para siempre, así que la
 * misma plata pesaba dos veces sobre el mismo rubro —una como invertido y otra
 * como comprometido— y el comprometido no llegaba a cero nunca.
 *
 * `facturarCompra` sí los engancha, pero solo sirve cuando la factura se carga
 * DESDE la compra. Casi nunca pasa: la factura llega a la oficina y se carga
 * donde se cargan las facturas.
 */
export async function comprasSinFacturar(obraId, leadId) {
  const vivas = ["aprobada", "comprada", "recibida"];
  // El pedido entero: para reconocer su factura hace falta si ya figura
  // pagado y cuál proforma se eligió, y para engancharlo, su tarea y quién lo pidió.
  const base = () => supabase.from("compras_solicitudes").select("*")
    .is("factura_id", null).in("estado", vivas);
  // LAS DOS, Y DESPUÉS SE UNEN. Pedir las del proyecto solo cuando la obra no
  // tiene ninguna propia esconde las que se pidieron antes de que la obra
  // existiera —que son la mayoría, porque el `obra_id` recién se escribe al
  // facturar—. `solicitudesDeLaObra` decide cuál es de quién.
  const [a, b] = await Promise.all([
    obraId ? base().eq("obra_id", obraId) : Promise.resolve({ data: [] }),
    leadId ? base().eq("lead_id", leadId) : Promise.resolve({ data: [] }),
  ]);
  return solicitudesDeLaObra([...(a.data || []), ...(b.data || [])], { id: obraId, lead_id: leadId });
}

/**
 * Esos mismos pedidos, CON SUS COTIZACIONES: lo que hace falta para reconocer,
 * al cargar un documento, de qué pedido es (`pedidoDelDocumento`). El monto de
 * un pedido casi nunca está en el pedido: está en la proforma que se eligió, y
 * el proveedor también.
 *
 * Lo usan las dos puertas por donde entra un documento a una obra: la factura
 * del control y el gasto de caja chica. Caja chica sabe la obra y no siempre
 * el proyecto: si no viene, se busca.
 *
 * @returns { pedidos, adjuntos }
 */
export async function pedidosParaEnganchar(obraId, leadId) {
  if (!obraId) return { pedidos: [], adjuntos: [], aCuenta: [] };
  let lead = leadId;
  if (lead === undefined) {
    const { data } = await supabase.from("obras").select("lead_id").eq("id", obraId).maybeSingle();
    lead = data?.lead_id ?? null;
  }
  const [pedidos, aCuenta] = await Promise.all([
    comprasSinFacturar(obraId, lead),
    ordenesConPagoACuenta(obraId, lead).catch(() => []),
  ]);
  const ids = [...pedidos.map(p => p.id), ...aCuenta.map(x => x.pedido.id)];
  if (!ids.length) return { pedidos: [], adjuntos: [], aCuenta: [] };
  const { data: adjuntos } = await supabase.from("compras_adjuntos")
    .select("id,solicitud_id,monto,proveedor,tipo").in("solicitud_id", ids);
  return { pedidos, adjuntos: adjuntos || [], aCuenta };
}

/**
 * LAS ÓRDENES QUE YA TIENEN UN PAGO A CUENTA EN EL CONTROL y esperan su
 * factura: se pagó un anticipo, una proforma o un pago sin papel.
 *
 * Hernán, 15/12/2026: «¿se puede regularizar una orden de compra desde el
 * control? ¿En control se ve ese gasto y ahí se lo sube y cierra el ciclo de la
 * orden?». No se podía: el control solo ofrecía las órdenes sin ningún
 * documento, y la factura de una con pago a cuenta entraba como un gasto
 * aparte. Eran 26.
 *
 * Solo las de esta obra: su documento está en ella.
 *
 * @returns [{ pedido, documento: { id, clase, total, razon_social, ruc, tr, fecha, pagado } }]
 */
async function ordenesConPagoACuenta(obraId, leadId) {
  const vivas = ["aprobada", "comprada", "recibida"];
  const base = () => supabase.from("compras_solicitudes").select("*")
    .not("factura_id", "is", null).in("estado", vivas);
  const [a, b] = await Promise.all([
    obraId ? base().eq("obra_id", obraId) : Promise.resolve({ data: [] }),
    leadId ? base().eq("lead_id", leadId) : Promise.resolve({ data: [] }),
  ]);
  const ordenes = [...new Map([...(a.data || []), ...(b.data || [])].map(s => [s.id, s])).values()];
  if (!ordenes.length) return [];
  const { data: docs, error } = await supabase.from("obra_facturas")
    .select("*")
    .in("id", [...new Set(ordenes.map(s => s.factura_id))]).eq("obra_id", obraId);
  if (error) return [];
  const porId = new Map((docs || []).filter(d => !d.anulada_at && esACuenta(d)).map(d => [Number(d.id), d]));
  if (!porId.size) return [];
  const { data: pagos } = await supabase.from("obra_pagos").select("factura_id,monto").in("factura_id", [...porId.keys()]);
  const pagadoDe = {};
  (pagos || []).forEach(p => { pagadoDe[p.factura_id] = (pagadoDe[p.factura_id] || 0) + (Number(p.monto) || 0); });
  return ordenes
    .filter(s => porId.has(Number(s.factura_id)))
    .map(s => {
      const d = porId.get(Number(s.factura_id));
      return { pedido: s, documento: { ...d, pagado: Math.round((pagadoDe[d.id] || 0) * 100) / 100 } };
    });
}

/**
 * LAS ÓRDENES DE ESTA OBRA CON LA COTIZACIÓN PAGADA Y SIN FACTURA, para
 * preguntar si la factura que se subió en otra es de alguna de ellas
 * (Hernán, 25/12/2026; facturaManda.js). Cada una con su agrupación: la suya,
 * o la de su rubro.
 *
 * @returns [{ id, descripcion, proveedor, total, pagado, actividad }]
 */
export async function cotizacionesPagadasSinFactura({ obraId, leadId } = {}) {
  if (!obraId) return [];
  const lista = (await ordenesConPagoACuenta(obraId, leadId).catch(() => []))
    .filter(x => Number(x.documento?.pagado) > 0.005);
  if (!lista.length) return [];
  const sinAgrupacion = [...new Set(lista.filter(x => !x.pedido.obra_actividad_id && x.pedido.obra_rubro_id).map(x => x.pedido.obra_rubro_id))];
  const { data: rubros } = sinAgrupacion.length
    ? await supabase.from("obra_rubros").select("id,actividad_id").in("id", sinAgrupacion)
    : { data: [] };
  const agrupacionDe = new Map((rubros || []).map(r => [String(r.id), r.actividad_id ?? null]));
  return lista.map(({ pedido: p, documento: d }) => ({
    id: p.id, descripcion: p.descripcion || "", proveedor: d.razon_social || p.proveedor || "",
    total: Number(d.total) || 0, pagado: d.pagado,
    actividad: p.obra_actividad_id ?? (p.obra_rubro_id ? agrupacionDe.get(String(p.obra_rubro_id)) ?? null : null),
  }));
}

/**
 * LA FACTURA DE UNA ORDEN CON PAGO A CUENTA, CARGADA DESDE EL CONTROL.
 *
 * Es lo mismo que «Llegó la factura» en la orden (`facturaAlControl`): el pago
 * a cuenta PASA A SER esta factura, con sus pagos. No queda un gasto aparte, y
 * la orden sale de «Pendientes de factura». Después se le pone lo que el
 * control sabe y la orden no: los subtotales, el IVA, el tipo de gasto, el
 * papel y lo que dijo el SRI.
 *
 * @param solicitud  la orden
 * @param payload    la factura como la arma el control (columnas de obra_facturas)
 * @param repartos   [{ tipo: "rubro" | "actividad" | "capitulo", id, monto }]
 * @returns { factura, convertido, sinDestino } o { error }
 */
export async function facturaSobreElPagoACuenta(solicitud, payload, repartos, quien) {
  const conPlata = (repartos || []).filter(x => Math.abs(Number(x.monto) || 0) > 0.005);
  if (conPlata.some(x => x.tipo === "capitulo")) {
    return { error: "Una parte va a un capítulo entero sin rubros. Para juntarla con la orden, elegí rubros o una agrupación." };
  }
  const r = await facturaAlControl(solicitud, {
    clase: payload.clase, proveedor: payload.razon_social, ruc: payload.ruc,
    numero: payload.numero_factura, fecha: payload.fecha, total: payload.total,
    ...(payload.archivo_url ? { archivo_url: payload.archivo_url, archivo_nombre: payload.archivo_nombre } : {}),
    // Una parte en la adición de una orden de cambio por aprobar va con su
    // partida (236): sin esto quedaba sin rubro ni partida, y se perdía.
    repartos: conPlata.map(x => ({
      obra_rubro_id: x.tipo === "rubro" ? x.id : null,
      obra_actividad_id: x.tipo === "actividad" ? x.id : null,
      ...(x.tipo === "linea" ? { orden_cambio_linea_id: x.id } : {}),
      monto: Number(x.monto),
    })),
  }, quien);
  if (r.error) return r;
  const extra = {
    subtotal_0: payload.subtotal_0, subtotal_5: payload.subtotal_5, subtotal_15: payload.subtotal_15,
    iva: payload.iva, tipo: payload.tipo || "material",
    tipo_documento: payload.tipo_documento || String(payload.clase || "factura").toUpperCase(),
    ...(payload.detalle ? { detalle: payload.detalle } : {}),
    ...(payload.numero_cheque ? { numero_cheque: payload.numero_cheque } : {}),
    ...(payload.archivo_url ? { origen: payload.origen || "nova", archivo_hash: payload.archivo_hash || null } : {}),
    ...(payload.duplicado_de ? { duplicado_de: payload.duplicado_de, duplicado_justificacion: payload.duplicado_justificacion } : {}),
    ...(payload.clave_acceso || payload.sri_estado ? {
      clave_acceso: payload.clave_acceso || null, sri_estado: payload.sri_estado || null,
      sri_hallazgos: payload.sri_hallazgos || null, sri_revisado_at: payload.sri_revisado_at || null,
    } : {}),
  };
  // Si esto falla, la factura ya está y la orden ya la tiene: falta un detalle,
  // que se corrige abriendo la factura.
  const { error } = await supabase.from("obra_facturas").update(extra).eq("id", r.factura.id);
  return { ...r, factura: { ...r.factura, ...(error ? {} : extra) }, faltoElDetalle: !!error };
}

/**
 * EL TÍTULO NO LLEVA EL PESO, SOLO SUS RUBROS (Hernán, 15/11/2026).
 *
 * Un pedido apunta casi siempre a una agrupación —«EHS», «OC-03»— porque es lo
 * que se sabe cuando se pide. Al llegar la factura, esa plata va a los rubros
 * de la agrupación, por lo que presupuesta cada uno, con la misma regla del
 * control: ni el «(–)» de una orden ni lo que una orden tachó reciben gasto.
 * Una agrupación sin rubros se queda como está.
 *
 * Si los rubros no se pueden leer, las filas van como vinieron: el control
 * igual reparte lo que quedó en el título.
 */
async function aSusRubros(obraId, filas) {
  if (!obraId || !filas.some(f => f.obra_rubro_id == null)) return filas;
  const { data, error } = await supabase.from("obra_rubros")
    .select("id,numero,descripcion,capitulo,actividad_id,oculto,anulado_por_oc,total_base,origen,orden_cambio_id,iva_pct")
    .eq("obra_id", obraId);
  if (error || !data?.length) return filas;
  return asignacionesSinTitulo(filas, await rubrosParaGastarDe(obraId, data));
}

/**
 * Enganchar un pedido a una factura que ya se cargó en el control.
 *
 * Con esto el pedido deja de contarse como comprometido. Y si el pedido sabía
 * contra qué iba y la factura no tiene asignación, se le pone: lo eligió quien
 * pidió, hace semanas, y volver a preguntarlo es pedirle a quien carga la
 * factura que adivine de qué era la compra.
 */
export async function engancharFactura(solicitud, factura, quien) {
  if (!solicitud?.id || !factura?.id) return "Falta el pedido o la factura.";
  const { error } = await supabase.from("compras_solicitudes")
    .update({ factura_id: factura.id, obra_id: factura.obra_id ?? solicitud.obra_id ?? null })
    .eq("id", solicitud.id);
  if (error) return error.message;

  const { data: yaTiene } = await supabase.from("obra_asignaciones")
    .select("id").eq("factura_id", factura.id).limit(1);
  // Su rubro, su agrupación o la adición de una orden de cambio por aprobar.
  const destino = destinoDe(solicitud);
  if (!yaTiene?.length && destino) {
    // Contra una agrupación, repartido entre sus rubros: el título no lleva el peso.
    const filas = await aSusRubros(factura.obra_id ?? solicitud.obra_id, [{ ...destino, monto: Number(factura.total) || 0 }]);
    await supabase.from("obra_asignaciones").insert(filas.map(f => ({ factura_id: factura.id, ...f })));
  }
  await anotar(solicitud.id, solicitud.estado, solicitud.estado, quien,
    `Enganchada a la factura ${factura.numero_factura || `#${factura.id}`} del control de obra`);
  return null;
}
