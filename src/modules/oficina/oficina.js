import { supabase } from "../../lib/supabase";
import { subirArchivo } from "../../lib/archivos";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { cargarContrapartes } from "../controlObra/fondos";
import { cerrarAutorizadosPagados } from "../controlObra/pagosAutorizadosEnLaBase.js";
import { ordenesPorPagarSinDocumento } from "../controlObra/ordenesPorPagar.js";
import { documentosParaTraer } from "./deudasDeOficina.js";
import { asientosDelPago } from "./repartoDeOficina.js";
import { lineaDelEmpleado } from "./gastosYSueldos.js";

// Lo de la oficina, en la base (migraciones 219, 223 y 224). Lo que se ve acá lo decide la
// base con el permiso «oficina.ver»: sin él, las cuentas, los movimientos y los
// préstamos entre la central y una persona vuelven vacíos.

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");

/**
 * Todo lo que muestra el módulo.
 * @returns { prestamos, devoluciones, cuentas, movimientos, proyectos, sinObra, nombres, personas, gastos,
 *   empleados, roles, lineas, pagos, deudas, sinTabla, sinGastos, sinDeudas, error }
 *   sinGastos: falta la 223; sinDeudas: falta la 224. Lo demás se ve igual.
 */
export async function cargarOficina() {
  const vacio = { prestamos: [], devoluciones: [], cuentas: [], movimientos: [], proyectos: [], sinObra: [], nombres: [], personas: [],
    gastos: [], empleados: [], roles: [], lineas: [], pagos: [], deudas: [], sinTabla: false, sinGastos: false, sinDeudas: false, error: null };
  const nuevas = Promise.all([
    supabase.from("oficina_gastos").select("*").order("id", { ascending: false }),
    supabase.from("oficina_empleados").select("*").order("nombre"),
    supabase.from("oficina_roles").select("*").order("mes", { ascending: false }),
    supabase.from("oficina_rol_lineas").select("*").order("id"),
    supabase.from("oficina_pagos").select("*").order("fecha", { ascending: false }).order("id", { ascending: false }),
  ]);
  const lasDeudas = Promise.all([supabase.from("oficina_deudas").select("*").order("id", { ascending: false })]);
  const r = await Promise.all([
    supabase.from("prestamos").select("*"),
    supabase.from("prestamo_devoluciones").select("*"),
    supabase.from("oficina_cuentas").select("*").order("id"),
    supabase.from("oficina_movimientos").select("*").order("fecha", { ascending: false }).order("id", { ascending: false }),
  ]);
  const mal = r.find(x => x.error)?.error;
  if (mal) return { ...vacio, sinTabla: falta(mal), error: falta(mal) ? null : mal.message };
  const [prestamos, devoluciones, cuentas, movimientos] = r.map(x => x.data || []);
  const r2 = await nuevas;
  const mal2 = r2.find(x => x.error)?.error;
  if (mal2 && !falta(mal2)) return { ...vacio, error: mal2.message };
  const [gastos, empleados, roles, lineas, pagos] = r2.map(x => (mal2 ? [] : x.data || []));
  const [{ data: deudas, error: mal3 }] = await lasDeudas;
  if (mal3 && !falta(mal3)) return { ...vacio, error: mal3.message };
  const [{ proyectos, personas }, { data: leads }] = await Promise.all([
    cargarContrapartes(prestamos.flatMap(p => [p.presta_lead_id, p.recibe_lead_id])),
    supabase.from("leads").select("id,nombre,resultado"),
  ]);
  // PAGAR, paga un proyecto que tiene caja: uno con obra. TRABAJAR se trabaja
  // también en los que todavía no la tienen, y su parte del sueldo es de ellos.
  const conCaja = new Set(proyectos.map(p => p.id));
  const nombres = (leads || []).map(l => ({ id: Number(l.id), nombre: l.nombre || `Proyecto ${l.id}`, resultado: l.resultado }));
  const sinObra = nombres.filter(l => !conCaja.has(l.id) && l.resultado !== "perdido")
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
  return { ...vacio, prestamos, devoluciones, cuentas, movimientos, proyectos, sinObra, nombres, personas, gastos, empleados, roles, lineas, pagos, sinGastos: !!mal2, deudas: deudas || [], sinDeudas: !!mal3 };
}

/**
 * Cuántas cosas de Oficina esperan a esta persona, para el número del menú: al
 * Director, lo que tiene que aprobar; a la administración, lo aprobado que hay
 * que pagar y lo que le devolvieron.
 */
export async function pendientesDeOficina({ aprueba }) {
  const [g, rol] = await Promise.all([
    supabase.from("oficina_gastos").select("id").in("estado", aprueba ? ["pedido"] : ["aprobado", "devuelto"]),
    supabase.from("oficina_roles").select("id,estado,nota").in("estado", aprueba ? ["pedido"] : ["aprobado", "borrador"]),
  ]);
  if (g.error || rol.error) return 0;
  const roles = rol.data || [];
  if (aprueba) return (g.data || []).length + roles.length;
  const aprobados = roles.filter(x => x.estado === "aprobado").map(x => x.id);
  let porPagar = [];
  if (aprobados.length) {
    const { data } = await supabase.from("oficina_rol_lineas").select("*").in("rol_id", aprobados).is("pago_id", null).gt("monto", 0);
    porPagar = [...new Set((data || []).filter(l => !l.pendiente).map(l => l.rol_id))];
  }
  return (g.data || []).length + porPagar.length + roles.filter(x => x.estado === "borrador" && x.nota).length;
}

async function guardarEn(tabla, fila, id, quien) {
  const { error } = id
    ? await supabase.from(tabla).update(fila).eq("id", id)
    : await supabase.from(tabla).insert({ ...fila, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null });
  return error ? error.message : null;
}

export const guardarCuenta = (fila, id, quien) => guardarEn("oficina_cuentas", fila, id, quien);
export const guardarMovimiento = (fila, id, quien) => guardarEn("oficina_movimientos", fila, id, quien);

export async function borrarMovimiento(id) {
  const { error } = await supabase.from("oficina_movimientos").delete().eq("id", id);
  return error ? error.message : null;
}

// ── GASTOS, GENTE Y ROLES ───────────────────────────────────────────────────

/** Guarda y devuelve el id. Si la base no tocó ninguna fila, lo dice: no se guardó. */
async function guardarUno(tabla, id, campos, quien) {
  const q = id
    ? supabase.from(tabla).update(campos).eq("id", id)
    : supabase.from(tabla).insert({ ...campos, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null });
  const { data, error } = await q.select("id");
  if (error) return { error: falta(error) ? `Falta correr la migración ${tabla === "oficina_deudas" || campos.deuda_id ? 224 : "email" in campos ? 231 : 223}.` : error.message };
  if (!data?.length) return { error: "No se guardó: volvé a entrar a Oficina y probá de nuevo." };
  return { id: data[0].id };
}

export const guardarGasto = (id, campos, quien) => guardarUno("oficina_gastos", id, campos, quien);
export const guardarEmpleado = (id, campos, quien) => guardarUno("oficina_empleados", id, campos, quien);
export const guardarRol = (id, campos) => guardarUno("oficina_roles", id, campos);

export async function borrarGasto(id) {
  const { error } = await supabase.from("oficina_gastos").delete().eq("id", id);
  return error ? error.message : null;
}

// ── CUENTAS POR PAGAR ───────────────────────────────────────────────────────

export const guardarDeuda = (id, campos, quien) => guardarUno("oficina_deudas", id, campos, quien);

export async function borrarDeuda(id) {
  const { error } = await supabase.from("oficina_deudas").delete().eq("id", id);
  return error ? error.message : null;
}

/**
 * Lo que debe un proyecto, para elegir qué pasa a Cuentas por pagar.
 * @returns { docs, ordenes } o { error }
 *   · ordenes  las de compra que se deben y no tienen su factura en el control: sin ella no pueden pasar
 */
export async function deudasDeUnProyecto(leadId) {
  const { data: obras, error } = await supabase.from("obras").select("id").eq("lead_id", leadId);
  if (error) return { error: `No se pudo leer lo que debe: ${error.message}` };
  const ids = (obras || []).map(o => o.id);
  if (!ids.length) return { docs: [], ordenes: [] };
  const [f, p, a, s] = await Promise.all([
    supabase.from("obra_facturas").select("*").in("obra_id", ids),
    supabase.from("obra_pagos").select("id,factura_id,monto,fecha,created_at,nota_credito_id").in("obra_id", ids),
    supabase.from("obra_pagos_autorizados").select("*").in("obra_id", ids),
    supabase.from("compras_solicitudes").select("*").eq("lead_id", leadId).in("estado", ["comprada", "recibida"]),
  ]);
  const mal = f.error || p.error;
  if (mal) return { error: `No se pudo leer lo que debe: ${mal.message}` };
  const facturas = (f.data || []).filter(x => !x.anulada_at), solicitudes = s.data || [];
  const { data: adjuntos } = solicitudes.length
    ? await supabase.from("compras_adjuntos").select("id,solicitud_id,monto,proveedor,tipo").in("solicitud_id", solicitudes.map(x => x.id)) : { data: [] };
  return {
    docs: documentosParaTraer({ facturas, pagos: p.data || [], autorizados: a.data || [] }),
    ordenes: ordenesPorPagarSinDocumento({ solicitudes, adjuntos: adjuntos || [], facturas, pagos: p.data || [] }),
  };
}

const enPlata = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Pasa esas deudas del proyecto a Oficina: todas o ninguna. La base vuelve a sacar
 * cada saldo; si alguien pagó algo mientras tanto, lo dice y no pasa nada.
 */
export async function traerDeudas(docs, quien) {
  const { error } = await supabase.rpc("oficina_traer_deudas", { p: {
    docs: docs.map(d => ({ factura_id: d.factura_id, monto: d.monto })), quien_id: quien?.id ?? null, quien_nombre: quien?.name || null,
  } });
  if (error) return falta(error) ? "Falta correr la migración 224." : error.message;
  for (const d of docs) {
    await anotarCambio({ tr: d.tr, facturaId: d.factura_id, tabla: "obra_facturas", filaId: d.factura_id, que: "La deuda pasó a Oficina",
      nota: `${enPlata(d.monto)} que faltaba pagar: los asume HCARQ, en «Cuentas por pagar»`, quien });
    // Los avisos de «Pagar…» de la obra ya no le tocan a nadie. Si no se cierran solos, lo pasado queda igual.
    await Promise.resolve(cerrarAutorizadosPagados(d.factura_id)).catch(() => {});
  }
  return null;
}

export async function devolverDeuda(deuda, quien) {
  const { error } = await supabase.rpc("oficina_devolver_deuda", { p_deuda: deuda.id, p_quien: quien?.id ?? null, p_nombre: quien?.name || null });
  if (error) return error.message;
  await anotarCambio({ facturaId: deuda.factura_id, tabla: "obra_facturas", filaId: deuda.factura_id, que: "La deuda volvió de Oficina",
    nota: `el proyecto vuelve a deber ${enPlata(deuda.traido)}`, quien });
  return null;
}

const ahora = () => new Date().toISOString();

/** Lo que cambia al pedir, aprobar o devolver: quién y cuándo. */
export const alPedir = quien => ({ estado: "pedido", pedido_por: quien?.id ?? null, pedido_nombre: quien?.name || null, pedido_at: ahora() });
export const alAprobar = quien => ({ estado: "aprobado", aprobado_por: quien?.id ?? null, aprobado_nombre: quien?.name || null, aprobado_at: ahora() });

/** Arma el rol de un mes con la gente activa y lo de su ficha. */
export async function armarRol(mes, empleados, quien) {
  const r = await guardarUno("oficina_roles", null, { mes }, quien);
  if (r.error) return /duplicate key/i.test(r.error) ? null : r.error;   // ya lo armó otra persona: se recarga y se ve
  return agregarAlRol(r.id, empleados);
}

export async function agregarAlRol(rolId, empleados) {
  if (!empleados.length) return null;
  const { error } = await supabase.from("oficina_rol_lineas").insert(empleados.map(e => lineaDelEmpleado(e, rolId)));
  return error ? error.message : null;
}

export async function guardarLinea(id, campos) {
  const { data, error } = await supabase.from("oficina_rol_lineas").update(campos).eq("id", id).select("id");
  if (error) return error.message;
  return data?.length ? null : "No se guardó: volvé a entrar a Oficina y probá de nuevo.";
}

export async function quitarLinea(id) {
  const { error } = await supabase.from("oficina_rol_lineas").delete().eq("id", id);
  return error ? error.message : null;
}

const FALTA_LA_229 = "Falta correr la migración 229 para dejar sueldos pendientes.";
const conLa229 = mal => (mal && /pendiente/i.test(mal) && /column|schema cache/i.test(mal) ? FALTA_LA_229 : mal);

/** Deja un sueldo pendiente hasta su segunda aprobación: no entra en la del rol ni se paga. */
export async function dejarPendiente(id, quien) {
  return conLa229(await guardarLinea(id, { pendiente: true, pendiente_nombre: quien?.name || null }));
}

/** Antes de aprobar el rol: vuelve con los demás, y se aprueba con ellos. */
export async function sacarDePendiente(id) {
  return conLa229(await guardarLinea(id, { pendiente: false, pendiente_nota: null, pendiente_at: null, pendiente_nombre: null }));
}

/** Con el rol ya aprobado: la segunda aprobación, del Director. La base comprueba de dónde se paga. */
export async function aprobarLaLinea(id, quien) {
  return conLa229(await guardarLinea(id, { pendiente: false, aprobado_nombre: quien?.name || null }));
}

/** Sube un papel a la carpeta de la oficina: solo la abre quien entra a Oficina. */
const FALTA_LA_231 = "Falta correr la migración 231 para el comprobante de cada sueldo.";
const conLa231 = mal => (mal && /comprobante/i.test(mal) && /column|schema cache/i.test(mal) ? FALTA_LA_231 : mal);

/** El comprobante de un sueldo ya pagado. Se le manda a esa persona aparte, con mandarComprobante. */
export async function subirComprobanteDelSueldo(id, archivo, quien) {
  const papel = await subirPapel("sueldos", archivo);
  if (papel.error) return papel.error;
  return guardarComprobanteDelSueldo(id, papel, quien);
}

/**
 * Anota en el sueldo un comprobante ya subido. La base lo acepta recién con el
 * sueldo pagado: al pagar uno solo, se sube antes y se anota después.
 */
export async function guardarComprobanteDelSueldo(id, papel, quien) {
  return conLa231(await guardarLinea(id, { comprobante_url: papel.ruta, comprobante_nombre: papel.nombre, comprobante_por: quien?.name || null }));
}

/**
 * Le manda a esa persona, al correo de su ficha, el comprobante de su sueldo. El
 * servidor lo manda una vez por comprobante y anota en qué quedó.
 * @returns lo que contestó: { ok, correo, sinCorreo, yaEnviado, vistaPrevia, error }
 */
export async function mandarComprobante(id) {
  try {
    const r = await fetch("/api/aviso?de=oficina", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ que: "comprobante", id }) });
    return await r.json().catch(() => ({ ok: false, error: "El servidor no contestó: no salió el correo." }));
  } catch {
    return { ok: false, error: "Sin señal: no salió el correo." };
  }
}

export async function subirPapel(carpeta, archivo) {
  const limpio = archivo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const { ruta, error } = await subirArchivo(`oficina/${carpeta}/${Date.now()}-${limpio}`, archivo);
  return error ? { error: `No se pudo subir el archivo: ${error.message}` } : { ruta, nombre: archivo.name };
}

/**
 * Registra un pago: de un gasto, o de uno o más sueldos de un mes. La base anota
 * todo junto —el gasto en cada caja, los préstamos y lo de la central— o nada.
 *
 * @param que       { gasto_id } | { rol_id, lineas: [id] }
 * @param partidas  [{ monto, dedicacion, origen }], lo que se está pagando
 * @param form      { concepto, fecha, forma_pago, documento, archivo_url, archivo_nombre }
 */
export async function pagar({ que, partidas, form, quien }) {
  const { total, fondos, prestamos, movimientos } = asientosDelPago(partidas);
  const { error } = await supabase.rpc("oficina_pagar", { p: {
    clase: que.gasto_id ? "gasto" : "sueldos", ...que, monto: total, fondos, prestamos, movimientos,
    concepto: form.concepto, fecha: form.fecha, forma_pago: form.forma_pago || null, documento: String(form.documento || "").trim() || null,
    archivo_url: form.archivo_url || null, archivo_nombre: form.archivo_nombre || null,
    quien_id: quien?.id ?? null, quien_nombre: quien?.name || null,
  } });
  return error ? error.message : null;
}

export async function anularPago(id, quien) {
  const { error } = await supabase.rpc("oficina_anular_pago", { p_pago: id, p_quien: quien?.id ?? null, p_nombre: quien?.name || null });
  return error ? error.message : null;
}

/**
 * Avisa por correo: al Director que hay algo para aprobar, a la administración
 * que hay algo para pagar, o a quien lo pidió que se lo devolvieron. Qué decir y
 * a quién lo resuelve el servidor. Si no sale, lo hecho queda igual.
 */
export async function avisar(que, id) {
  try {
    await fetch("/api/aviso?de=oficina", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ que, id }) });
  } catch { /* el aviso no puede frenar lo que ya se guardó */ }
}
