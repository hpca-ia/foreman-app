// La cuenta central de HCARQ: qué entra, qué sale y sus cuentas bancarias.
// Sin pantalla ni base.
//
// Es como la caja de un proyecto —lo que entra en positivo, lo que sale en
// negativo, y los préstamos aparte—, así que la cuenta es la misma
// (cajaDelProyecto.js). Lo que entra se anota a mano: es lo único de acá que
// FOREMAN no puede saber por otro lado.

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const limpio = t => String(t || "").trim().replace(/\s+/g, " ");

export const CLASES_CENTRAL = [
  { id: "saldo_inicial", label: "Saldo con el que arranca", entra: true },
  { id: "honorarios",    label: "Honorarios o cobro",       entra: true },
  { id: "aporte",        label: "Aporte",                   entra: true },
  { id: "otro_ingreso",  label: "Otro ingreso",             entra: true },
  { id: "salida",        label: "Salida",                   entra: false },
];

export const claseCentral = id => CLASES_CENTRAL.find(c => c.id === id) || CLASES_CENTRAL[0];

export const MOVIMIENTO_VACIO = { clase: "honorarios", concepto: "", monto: "", fecha: "", cuenta_id: "", forma_pago: "transferencia", documento: "" };

/** Lo que está mal en un movimiento, o null. */
export function problemaDelMovimiento(form) {
  if (!(n(form?.monto) > 0)) return "Falta el monto.";
  return null;
}

/** La fila para la base. El signo lo pone la clase, no quien escribe. */
export function filaDelMovimiento(form) {
  const clase = claseCentral(form.clase);
  return {
    fecha: form.fecha, clase: clase.id, concepto: limpio(form.concepto) || clase.label,
    monto: r2(Math.abs(n(form.monto)) * (clase.entra ? 1 : -1)),
    cuenta_id: n(form.cuenta_id) || null, forma_pago: form.forma_pago || null, documento: limpio(form.documento) || null,
  };
}

/** Cómo se nombra una cuenta: «Banco · corriente ··1234». */
export function nombreDeLaCuenta(c) {
  if (!c) return "";
  return [c.banco, limpio(c.nombre)].filter(Boolean).join(" · ") + (c.ultimos4 ? ` ··${c.ultimos4}` : "");
}

/**
 * Lo que está mal en una cuenta, o null. El número entero no se guarda: si lo
 * pegan completo se dice, en vez de recortarlo sin avisar.
 */
export function problemaDeLaCuenta(form) {
  if (!limpio(form?.banco)) return "Falta el banco.";
  const d = String(form?.ultimos4 || "").trim();
  if (d && !/^\d{4}$/.test(d)) return "Van solo los últimos 4 números de la cuenta.";
  return null;
}

export const filaDeLaCuenta = form => ({
  banco: limpio(form.banco), nombre: limpio(form.nombre) || null, ultimos4: String(form.ultimos4 || "").trim() || null,
});
