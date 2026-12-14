import { supabase } from "../../lib/supabase";
import { subirArchivo } from "../../lib/archivos";

// Con qué plata se está haciendo la obra.
//
// El control de obra contesta cuánto se gastó y contra qué. No contesta la
// pregunta del lunes a la mañana: cuánto anticipó el cliente, cuánto queda en
// la caja del proyecto, y si lo que falta por gastar entra en lo que queda.
//
// LA REGLA QUE SOSTIENE TODO ESTO: los egresos no se escriben acá.
//
//   Ya están contados —son las facturas que entraron a control de obra— y el
//   saldo se calcula restándolas. Una segunda lista de gastos sería una
//   segunda verdad: alguien carga la factura en el control, otro la anota en
//   el libro, y a fin de mes no cuadra ni el banco ni la obra. Es exactamente
//   el descuadre que este módulo viene a evitar, así que no se lo puede
//   permitir a sí mismo.
//
//   `proyecto_fondos` guarda solo lo que no tiene otra casa: lo que ENTRA
//   —anticipos, aportes, planillas cobradas— y lo que SALE sin pasar por una
//   factura de obra, como una devolución al cliente o un traspaso.
//
//   Los préstamos tampoco van en `proyecto_fondos`: tienen su tabla
//   (`prestamos`, migración 211) porque uno entre dos proyectos es una sola
//   fila que aparece en las dos cajas. Las cuentas, en cuentasDePrestamos.js.

export const CLASES_FONDO = [
  { id: "anticipo",         label: "Anticipo del cliente", entra: true },
  { id: "planilla_cobrada", label: "Planilla cobrada",     entra: true },
  // Antes decía «Aporte o préstamo». Un préstamo ahora se anota como
  // préstamo, que deja la deuda a la vista; acá queda la plata que no se
  // devuelve.
  { id: "aporte",           label: "Aporte",               entra: true },
  { id: "devolucion",       label: "Devolución al cliente", entra: false },
  { id: "traspaso",         label: "Traspaso a otra cuenta", entra: false },
];

// Lo que anota solo un pago de Oficina: no se elige en el formulario.
const AUTOMATICAS = { personal_oficina: "Sueldos de oficina" };

/** Cómo se llama un movimiento de la caja, también el que se anota solo. */
export const nombreDeLaClase = id => AUTOMATICAS[id] || CLASES_FONDO.find(c => c.id === id)?.label || id;

export const FORMAS = ["transferencia", "cheque", "efectivo", "tarjeta"];

const n = v => Number(v) || 0;
const falta = e => /relation|column|does not exist|schema cache/i.test(e?.message || "");

/** @returns { fondos, sinTabla } */
export async function cargarFondos(leadId) {
  if (!leadId) return { fondos: [], sinTabla: false };
  const { data, error } = await supabase.from("proyecto_fondos")
    .select("*").eq("lead_id", leadId).order("fecha", { ascending: false }).order("id", { ascending: false });
  if (error) return { fondos: [], sinTabla: falta(error) };
  return { fondos: data || [], sinTabla: false };
}

export async function guardarFondo(fila, quien) {
  const clase = CLASES_FONDO.find(c => c.id === fila.clase) || CLASES_FONDO[0];
  // El signo lo decide la clase, no quien escribe: pedirle a alguien que
  // tipee un menos es pedirle que se olvide una vez de cada diez.
  const monto = Math.abs(Number(fila.monto) || 0) * (clase.entra ? 1 : -1);
  const campos = {
    lead_id: fila.lead_id, obra_id: fila.obra_id || null,
    fecha: fila.fecha || new Date().toISOString().slice(0, 10),
    clase: clase.id, concepto: fila.concepto?.trim() || clase.label, monto,
    forma_pago: fila.forma_pago || null, documento: fila.documento?.trim() || null,
  };
  if (fila.id) {
    const { error } = await supabase.from("proyecto_fondos").update(campos).eq("id", fila.id);
    return error ? error.message : null;
  }
  const { error } = await supabase.from("proyecto_fondos").insert({
    ...campos, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  });
  return error ? (falta(error) ? "Falta correr la migración 068." : error.message) : null;
}

export async function borrarFondo(id) {
  const { error } = await supabase.from("proyecto_fondos").delete().eq("id", id);
  return error ? error.message : null;
}

// ── LOS PRÉSTAMOS ───────────────────────────────────────────────────────────

/**
 * Los préstamos donde este proyecto presta o recibe, con sus devoluciones.
 * @returns { prestamos, devoluciones, sinTabla }
 */
export async function cargarPrestamos(leadId) {
  if (!leadId) return { prestamos: [], devoluciones: [], sinTabla: false };
  const id = Number(leadId);
  const { data, error } = await supabase.from("prestamos").select("*")
    .or(`presta_lead_id.eq.${id},recibe_lead_id.eq.${id}`);
  if (error) return { prestamos: [], devoluciones: [], sinTabla: falta(error), error: falta(error) ? null : error.message };
  const ids = (data || []).map(p => p.id);
  if (!ids.length) return { prestamos: [], devoluciones: [], sinTabla: false };
  const { data: devs, error: e2 } = await supabase.from("prestamo_devoluciones").select("*").in("prestamo_id", ids);
  if (e2) return { prestamos: data || [], devoluciones: [], sinTabla: false, error: e2.message };
  return { prestamos: data || [], devoluciones: devs || [], sinTabla: false };
}

/**
 * Los proyectos que pueden ser la otra punta de un préstamo —los que tienen
 * caja, o sea obra en Control— más los que ya aparecen en un préstamo, para
 * poder nombrarlos. Y los nombres de personas ya usados.
 * @returns { proyectos: [{id, nombre}], personas: string[] }
 */
export async function cargarContrapartes(idsDeLosPrestamos = []) {
  const { data: obras } = await supabase.from("obras").select("lead_id");
  const ids = [...new Set([...(obras || []).map(o => o.lead_id), ...idsDeLosPrestamos].filter(Boolean).map(Number))];
  const [{ data: leads }, { data: conPersona }] = await Promise.all([
    ids.length ? supabase.from("leads").select("id,nombre").in("id", ids) : Promise.resolve({ data: [] }),
    supabase.from("prestamos").select("persona").not("persona", "is", null),
  ]);
  const proyectos = (leads || []).map(l => ({ id: Number(l.id), nombre: l.nombre || `Proyecto ${l.id}` }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
  return { proyectos, personas: conPersona || [] };
}

/**
 * Sube el papel de respaldo de un préstamo, si se eligió uno nuevo.
 * Si no sube, se dice: guardar el préstamo callado, sin su papel, deja creer
 * que está.
 * @returns { campos: { archivo_url, archivo_nombre }, error }
 */
export async function subirRespaldo(archivo, form = {}) {
  if (!archivo) return { campos: { archivo_url: form.archivo_url || null, archivo_nombre: form.archivo_nombre || null }, error: null };
  const limpio = archivo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const { ruta, error } = await subirArchivo(`prestamos/${Date.now()}-${limpio}`, archivo);
  if (error) return { campos: {}, error: `No se pudo subir el papel de respaldo: ${error.message}` };
  return { campos: { archivo_url: ruta, archivo_nombre: archivo.name }, error: null };
}

export async function guardarPrestamo(fila, id, quien) {
  if (id) {
    const { error } = await supabase.from("prestamos").update(fila).eq("id", id);
    return error ? error.message : null;
  }
  const { error } = await supabase.from("prestamos").insert({
    ...fila, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  });
  return error ? (falta(error) ? "Falta correr la migración de los préstamos (211 y 219)." : error.message) : null;
}

/** Borra el préstamo con sus devoluciones (la base las borra en cascada). */
export async function borrarPrestamo(id) {
  const { error } = await supabase.from("prestamos").delete().eq("id", id);
  return error ? error.message : null;
}

export async function guardarDevolucion(form, quien) {
  const campos = {
    prestamo_id: form.prestamo_id,
    fecha: form.fecha || new Date().toISOString().slice(0, 10),
    monto: Math.round(Math.abs(Number(form.monto) || 0) * 100) / 100,
    forma_pago: form.forma_pago || null,
    documento: form.documento?.trim() || null,
    // La cuenta se elige solo en la oficina. Desde la caja no se nombra, y
    // corregir ahí una devolución no le borra la que tenía.
    ...("cuenta_id" in form ? { cuenta_id: Number(form.cuenta_id) || null } : {}),
  };
  if (form.id) {
    const { error } = await supabase.from("prestamo_devoluciones").update(campos).eq("id", form.id);
    return error ? error.message : null;
  }
  const { error } = await supabase.from("prestamo_devoluciones").insert({
    ...campos, creado_por: quien?.id ?? null, creado_nombre: quien?.name || null,
  });
  return error ? error.message : null;
}

export async function borrarDevolucion(id) {
  const { error } = await supabase.from("prestamo_devoluciones").delete().eq("id", id);
  return error ? error.message : null;
}

export { estadoDeCaja, porPlanilla } from "./cajaDelProyecto";
