// Los préstamos en la caja del proyecto: las cuentas, sin pantalla ni base.
//
// Hernán, 4/12/2026: «a veces hay proyectos que se prestan dinero, es decir es
// un egreso y una cuenta por pagar del otro a otro proyecto... o a algún socio
// de la empresa o el mismo director». Y sus definiciones del mismo día: el
// socio o el director se escribe a mano; lo que el proyecto debe se resta de
// lo libre; el interés va solo cuando se acordó.
//
// Un préstamo entre dos proyectos es UNA fila (migración 211) y cada caja lo
// lee desde su lado: el que presta ve una salida y una plata por cobrar; el
// que recibe, una entrada y una deuda. Las dos cajas leen la misma fila, así
// que no pueden decir cosas distintas.
//
// LA CUENTA CENTRAL es una punta más (Hernán, 12/12/2026: «Director o externos
// pueden hacer préstamos a HCARQ. o los mismos proyectos a la cuenta central»;
// migración 219). Se lee igual que un proyecto: desde su lado.

/** Cómo se nombra la cuenta central cuando es la otra punta de un préstamo. */
export const LA_CENTRAL = "la cuenta central de HCARQ";

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const CENTAVO = 0.005;

const porFecha = (a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")) || n(a.id) - n(b.id);

/** Las devoluciones de cada préstamo, de la más vieja a la más nueva. */
function devolucionesPorPrestamo(devoluciones) {
  const devDe = new Map();
  (devoluciones || []).forEach(d => {
    const k = Number(d.prestamo_id);
    if (!devDe.has(k)) devDe.set(k, []);
    devDe.get(k).push(d);
  });
  devDe.forEach(lista => lista.sort(porFecha));
  return devDe;
}

/** Lo que se lleva devuelto de un préstamo y lo que falta: igual desde los dos lados. */
function conSuCuenta(p, devoluciones = []) {
  const devuelto = r2(devoluciones.reduce((t, d) => t + n(d.monto), 0));
  const total = r2(n(p.monto) + n(p.interes));
  const falta = r2(Math.max(0, total - devuelto));
  return { ...p, devoluciones, devuelto, total, falta, saldado: falta < CENTAVO };
}

/** Todos los préstamos con su cuenta, sin mirarlos desde ningún lado. */
export function prestamosConSuCuenta({ prestamos = [], devoluciones = [] } = {}) {
  const devDe = devolucionesPorPrestamo(devoluciones);
  return (prestamos || []).map(p => conSuCuenta(p, devDe.get(Number(p.id))));
}

/** Los de una punta, vistos desde ella. `presto(p)` y `recibio(p)` dicen de qué lado está. */
function vistosDesde(presto, recibio, { prestamos, devoluciones, nombreDe }) {
  return prestamosConSuCuenta({ prestamos: (prestamos || []).filter(p => presto(p) || recibio(p)), devoluciones })
    .map(p => {
      const presta = presto(p);
      const otroLead = presta ? p.recibe_lead_id : p.presta_lead_id;
      const conCentral = !!(presta ? p.recibe_central : p.presta_central);
      const conProyecto = otroLead != null;
      const contraparte = conCentral ? LA_CENTRAL
        : conProyecto ? (nombreDe(Number(otroLead)) || "otro proyecto") : String(p.persona || "").trim();
      return { ...p, presta, otroLead: conProyecto ? Number(otroLead) : null, conProyecto, conCentral, contraparte };
    })
    .sort((a, b) => (a.saldado - b.saldado) || -porFecha(a, b));
}

/**
 * Cada préstamo de un proyecto, visto desde ese proyecto.
 *
 * @param nombreDe  (leadId) => nombre del proyecto, para la contraparte
 * @returns los préstamos con: presta (este proyecto prestó), contraparte,
 *   conProyecto, conCentral, otroLead, devoluciones (de la más vieja a la más
 *   nueva), devuelto, total (monto + interés), falta y saldado. Primero los que
 *   tienen algo por devolver; dentro de cada grupo, el más nuevo arriba.
 */
export function prestamosDelProyecto({ leadId, prestamos = [], devoluciones = [], nombreDe = () => "" } = {}) {
  const id = Number(leadId);
  return vistosDesde(p => Number(p.presta_lead_id) === id, p => Number(p.recibe_lead_id) === id,
    { prestamos, devoluciones, nombreDe });
}

/** Lo mismo, visto desde la cuenta central. */
export function prestamosDeLaCentral({ prestamos = [], devoluciones = [], nombreDe = () => "" } = {}) {
  return vistosDesde(p => !!p.presta_central, p => !!p.recibe_central, { prestamos, devoluciones, nombreDe });
}

/**
 * Lo que los préstamos le hacen a la caja de un proyecto.
 *
 *   · entra — la plata que entró: los préstamos recibidos y lo que le
 *     devolvieron de los que dio.
 *   · sale — la que salió: los préstamos que dio y lo que devolvió de los
 *     que recibió.
 *   · debe — lo que el proyecto tiene por devolver. Se resta de lo libre:
 *     esa plata ya tiene dueño.
 *   · leDeben — lo que le tienen que devolver. No se suma a nada hasta que
 *     vuelva.
 */
export function cuentaDePrestamos(vistos = []) {
  let entra = 0, sale = 0, debe = 0, leDeben = 0;
  (vistos || []).forEach(p => {
    if (p.presta) { sale += n(p.monto); entra += p.devuelto; leDeben += p.falta; }
    else { entra += n(p.monto); sale += p.devuelto; debe += p.falta; }
  });
  return { entra: r2(entra), sale: r2(sale), debe: r2(debe), leDeben: r2(leDeben) };
}

/**
 * Los movimientos de plata de los préstamos como filas de la caja —fecha y
 * monto con signo—, para el corte por planilla: lo que entró hasta cada corte
 * incluye lo prestado.
 */
export function movimientosDePrestamos(vistos = []) {
  const filas = [];
  (vistos || []).forEach(p => {
    const signo = p.presta ? -1 : 1;
    filas.push({ fecha: p.fecha, monto: signo * n(p.monto) });
    p.devoluciones.forEach(d => filas.push({ fecha: d.fecha, monto: -signo * n(d.monto) }));
  });
  return filas;
}

/** El título de un préstamo, desde este proyecto. */
export const tituloDelPrestamo = p => (p.presta ? `Préstamo a ${p.contraparte}` : `Préstamo de ${p.contraparte}`);

/** Lo que falta, en palabras. */
export function estadoDelPrestamo(p) {
  if (p.saldado) return "Devuelto";
  return p.presta ? `Falta que devuelva $${fmt2(p.falta)}` : `Falta devolver $${fmt2(p.falta)}`;
}

const fmt2 = v => n(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** El formulario vacío de un préstamo. */
export const PRESTAMO_VACIO = {
  lado: "recibe", con: "proyecto", otro_lead_id: "", persona: "",
  fecha: "", monto: "", interes: "", forma_pago: "transferencia", documento: "", concepto: "",
  archivo_url: null, archivo_nombre: null,
};

/** Un préstamo guardado, de vuelta al formulario, desde este proyecto. */
export function alFormulario(p) {
  return {
    id: p.id, lado: p.presta ? "presta" : "recibe", con: p.conCentral ? "central" : p.conProyecto ? "proyecto" : "persona",
    otro_lead_id: p.conProyecto ? String(p.otroLead) : "", persona: p.conProyecto || p.conCentral ? "" : (p.persona || ""),
    fecha: p.fecha || "", monto: n(p.monto) ? String(n(p.monto)) : "", interes: n(p.interes) ? String(n(p.interes)) : "",
    forma_pago: p.forma_pago || "transferencia", documento: p.documento || "", concepto: p.concepto || "",
    archivo_url: p.archivo_url || null, archivo_nombre: p.archivo_nombre || null,
  };
}

/**
 * Lo que está mal en el formulario, en palabras, o null si se puede guardar.
 * `devuelto` es lo ya devuelto de ese préstamo, al corregirlo.
 */
export function problemaDelPrestamo(form, leadId, devuelto = 0) {
  const monto = n(form?.monto), interes = n(form?.interes);
  if (!(monto > 0)) return "Falta el monto.";
  if (interes < 0) return "El interés no puede ser negativo.";
  if (form.con === "proyecto") {
    if (!form.otro_lead_id) return form.lado === "presta" ? "Falta a qué proyecto se le prestó." : "Falta de qué proyecto vino.";
    if (Number(form.otro_lead_id) === Number(leadId)) return "Un proyecto no se puede prestar a sí mismo.";
  } else if (form.con !== "central" && !String(form?.persona || "").trim()) {
    return form.lado === "presta" ? "Falta a quién se le prestó." : "Falta quién prestó.";
  }
  if (devuelto > 0 && monto + interes + CENTAVO < devuelto) {
    return `Ya se devolvieron $${fmt2(devuelto)}: el préstamo no puede quedar en menos.`;
  }
  return null;
}

/** La fila para la base, desde el formulario de este proyecto. */
export function filaDelPrestamo(form, leadId) {
  const yo = Number(leadId);
  const otro = form.con === "proyecto" ? Number(form.otro_lead_id) : null;
  const central = form.con === "central";
  return {
    fecha: form.fecha || new Date().toISOString().slice(0, 10),
    monto: r2(Math.abs(n(form.monto))),
    interes: r2(Math.abs(n(form.interes))),
    presta_lead_id: form.lado === "presta" ? yo : otro,
    recibe_lead_id: form.lado === "presta" ? otro : yo,
    // Siempre se dice si la otra punta es la central: al corregir un préstamo
    // que era con ella y pasa a otro proyecto, tiene que dejar de serlo.
    presta_central: central && form.lado !== "presta",
    recibe_central: central && form.lado === "presta",
    persona: otro == null && !central ? String(form.persona || "").trim() : null,
    concepto: String(form.concepto || "").trim() || null,
    forma_pago: form.forma_pago || null,
    documento: String(form.documento || "").trim() || null,
    archivo_url: form.archivo_url || null,
    archivo_nombre: form.archivo_nombre || null,
  };
}

/**
 * Lo que está mal en una devolución, o null. No se puede devolver más de lo
 * que falta: al corregir una, lo suyo vuelve a contar como disponible.
 */
export function problemaDeLaDevolucion(prestamo, form) {
  const monto = n(form?.monto);
  if (!(monto > 0)) return "Falta el monto.";
  const propia = form?.id ? n((prestamo?.devoluciones || []).find(d => d.id === form.id)?.monto) : 0;
  const tope = r2(n(prestamo?.falta) + propia);
  if (monto > tope + CENTAVO) return `Falta devolver $${fmt2(tope)}: no se puede anotar más que eso.`;
  return null;
}

/** Los nombres ya usados para personas, para no escribir dos veces el mismo de dos maneras. */
export function personasConocidas(filas = []) {
  const vistos = new Map();
  (filas || []).forEach(f => {
    const nombre = String(f?.persona || "").trim().replace(/\s+/g, " ");
    if (nombre && !vistos.has(nombre.toLowerCase())) vistos.set(nombre.toLowerCase(), nombre);
  });
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
}
