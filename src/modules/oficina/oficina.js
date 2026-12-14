import { supabase } from "../../lib/supabase";
import { subirArchivo } from "../../lib/archivos";
import { cargarContrapartes } from "../controlObra/fondos";
import { asientosDelPago } from "./repartoDeOficina.js";
import { lineaDelEmpleado } from "./gastosYSueldos.js";

// Lo de la oficina, en la base (migraciones 219 y 223). Lo que se ve acá lo decide la
// base con el permiso «oficina.ver»: sin él, las cuentas, los movimientos y los
// préstamos entre la central y una persona vuelven vacíos.

const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");

/**
 * Todo lo que muestra el módulo.
 * @returns { prestamos, devoluciones, cuentas, movimientos, proyectos, sinObra, nombres, personas, gastos,
 *   empleados, roles, lineas, pagos, sinTabla, sinGastos, error }
 *   sinGastos: falta la 223. Los préstamos y las cuentas se ven igual.
 */
export async function cargarOficina() {
  const vacio = { prestamos: [], devoluciones: [], cuentas: [], movimientos: [], proyectos: [], sinObra: [], nombres: [], personas: [],
    gastos: [], empleados: [], roles: [], lineas: [], pagos: [], sinTabla: false, sinGastos: false, error: null };
  const nuevas = Promise.all([
    supabase.from("oficina_gastos").select("*").order("id", { ascending: false }),
    supabase.from("oficina_empleados").select("*").order("nombre"),
    supabase.from("oficina_roles").select("*").order("mes", { ascending: false }),
    supabase.from("oficina_rol_lineas").select("*").order("id"),
    supabase.from("oficina_pagos").select("*").order("fecha", { ascending: false }).order("id", { ascending: false }),
  ]);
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
  return { ...vacio, prestamos, devoluciones, cuentas, movimientos, proyectos, sinObra, nombres, personas, gastos, empleados, roles, lineas, pagos, sinGastos: !!mal2 };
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
    const { data } = await supabase.from("oficina_rol_lineas").select("rol_id,monto").in("rol_id", aprobados).is("pago_id", null).gt("monto", 0);
    porPagar = [...new Set((data || []).map(l => l.rol_id))];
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
  if (error) return { error: falta(error) ? "Falta correr la migración 223." : error.message };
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

/** Sube un papel a la carpeta de la oficina: solo la abre quien entra a Oficina. */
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
