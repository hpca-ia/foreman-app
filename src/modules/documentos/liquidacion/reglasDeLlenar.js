// EL PROVEEDOR LLENA SU PLANILLA POR SU ENLACE: CÓMO SE DICE CADA COSA (CDE)
//
// Hernán, 29/12/2026: «Aceso de porveedores a la planilla para su llenado, no
// pueden topar botones unicamente los delllenado de planilla.»
//
// Acá no se toca la base y no se hace ninguna cuenta de plata: los números los
// manda el servidor (api/_llenarLaPlanilla.js), que los toma de las cuentas de
// la base. Esto decide solo cómo se escribe cada cosa en la hoja que llena el
// proveedor. Lo único que se junta es lo que ya trae cada renglón: las
// cantidades de las planillas anteriores, para mostrarlas en una sola columna.
//
// Los estados se llaman igual que en FOREMAN y los números se escriben igual:
// salen de las reglas de Liquidaciones, y no de una copia.

import { plata, fechaLarga, estadoDe, leerNumero } from "../../liquidaciones/reglas.js";
import { diaDe } from "./reglasDelEnlace.js";

const n = v => (v == null || v === "" || Number.isNaN(Number(v)) ? 0 : Number(v));
const c6 = v => Math.round(n(v) * 1e6) / 1e6;

/** «Arq. Vera, el 17 de diciembre de 2026: «Revisá el mueble alto.»» */
export function devueltaDice(entrega) {
  const texto = String(entrega?.devuelta_texto || "").trim();
  if (!texto) return "";
  const dia = diaDe(entrega?.devuelta_at);
  const de = [String(entrega?.devuelta_nombre || "").trim(), dia ? `el ${fechaLarga(dia)}` : ""].filter(Boolean).join(", ");
  return `${de ? `${de}: ` : ""}«${texto}»`;
}

/**
 * En la lista de su contrato, una planilla que tiene para llenar: el sello, lo que dice debajo y, si se la devolvieron, la nota.
 * @param p  { numero, entrega }
 */
export function paraLlenarDice(p) {
  const e = p?.entrega;
  if (e?.estado === "entregada") {
    const dia = diaDe(e.entregada_at);
    return { sello: { texto: "En revisión", tono: "gris" }, dice: `La enviaste a revisión${dia ? ` el ${fechaLarga(dia)}` : ""}. Tocá para verla.`, nota: "" };
  }
  if (e?.estado === "devuelta") return { sello: { texto: "Te la devolvieron", tono: "mal" }, dice: "Tocá para corregirla y volver a enviarla.", nota: devueltaDice(e) };
  return { sello: { texto: "Para llenar", tono: "ambar" }, dice: e ? "Tocá para seguir llenándola." : "Tocá para llenarla.", nota: "" };
}

/** El título de la hoja: «Planilla de liquidación N° 2 · para llenar». */
export function tituloDeLaHoja(d) {
  const numero = d?.planilla?.numero ?? "";
  const cola = d?.editable ? (d.entrega?.estado === "devuelta" ? "para corregir" : "para llenar") : d?.entrega?.estado === "entregada" ? "en revisión" : "solo para ver";
  return `Planilla de liquidación N° ${numero}${d?.planilla?.es_final ? " · final" : ""} · ${cola}`;
}

// ── Los números de las casillas ──────────────────────────────────────────────

/** La cantidad o el precio más grande que se recibe: el mismo tope del servidor y de la base (530). */
export const NUMERO_MAS_GRANDE = 9999999;
const c4 = v => Math.round(n(v) * 1e4) / 1e4;

/** Un número en su casilla: «1.234,50», con hasta cuatro decimales si los tiene. El cero queda vacío: es lo que falta escribir. */
export const numeroDice = v => (c4(v) === 0 ? "" : c4(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 4 }));

/** El mismo número para corregirlo: «1234,5», sin el punto de los miles, que al escribir se confunde con los decimales. */
export const numeroParaCorregir = v => (c4(v) === 0 ? "" : String(c4(v)).replace(".", ","));

/**
 * Lo que se escribió en una casilla de número. Vacío vale cero.
 * @returns { v } o { error }
 */
export function numeroEscrito(texto) {
  const t = String(texto ?? "").trim();
  if (!t) return { v: 0 };
  const v = leerNumero(t);
  if (v == null) return { error: "Eso no es un número." };
  if (v < 0) return { error: "No puede ser negativo." };
  if (v > NUMERO_MAS_GRANDE) return { error: "Es demasiado grande: revisalo." };
  return { v: c4(v) };
}

/** ¿Ese error es de la conexión, y no de la planilla? Con uno así se sigue en la hoja: se prueba de nuevo. */
export const esDeConexion = mensaje => /No hay conexión|No se pudo (guardar|abrir)|no pudo preparar la subida|no terminó de subir/.test(String(mensaje || ""));

/**
 * El aviso de arriba de la hoja, según en qué está. Mientras la llena por primera vez no hay aviso.
 * @returns null o { tono, titulo, texto, pie }
 */
export function enQueEstaDice(d) {
  const e = d?.entrega;
  if (d?.editable) {
    if (e?.estado !== "devuelta") return null;
    return { tono: "mal", titulo: "Te la devolvieron para corregir", texto: devueltaDice(e), pie: "Corregí lo que te piden y volvé a enviarla a revisión." };
  }
  if (e?.estado === "entregada") {
    const dia = diaDe(e.entregada_at);
    return { tono: "ok", titulo: `La enviaste a revisión${dia ? ` el ${fechaLarga(dia)}` : ""}`, texto: "",
      pie: "Ya no se puede cambiar. El equipo de la obra revisa las cantidades; si hay algo que corregir, te la devuelve con una nota." };
  }
  return { tono: "gris", titulo: "Esta planilla es solo para ver", texto: "", pie: "" };
}

/**
 * Los renglones del contrato, todos, para llenar: cada título de capítulo y cada renglón con su número.
 * `antes` es lo de las planillas anteriores, junto; lo demás es lo que calculó la base.
 */
export function renglonesParaLlenar(d) {
  const esta = Number(d?.planilla?.numero);
  let orden = 0;
  return (d?.rubros || []).map(r => {
    if (r.es_titulo) return { id: r.id, titulo: r.descripcion || "" };
    orden += 1;
    const antes = (r.por_planilla || []).filter(x => Number(x.numero) < esta).reduce((suma, x) => suma + n(x.cantidad), 0);
    return {
      id: r.id, n: orden, descripcion: r.descripcion || "", unidad: r.unidad || "", contratado: n(r.contratado), precio: n(r.precio_unitario),
      antes: c6(antes), esta: n(r.esta), acumulado: n(r.acumulado), saldo: n(r.saldo), valor: n(r.valor_esta), pasa: !!r.pasa,
      // Si ya tiene algún respaldo, suyo o del equipo: lo dice el servidor, con lo mismo que mira la base para dejar enviar.
      conRespaldo: !!r.con_respaldo,
    };
  });
}

/** El título de la columna de lo anterior: «PLANILLA 1», «PLANILLAS 1 A 3», o "" si esta es la primera. */
export function tituloDeLoAnterior(d) {
  const numeros = (d?.cuentas || []).map(c => Number(c.numero)).filter(x => x < Number(d?.planilla?.numero)).sort((a, b) => a - b);
  if (!numeros.length) return "";
  return numeros.length === 1 ? `PLANILLA ${numeros[0]}` : `PLANILLAS ${numeros[0]} A ${numeros[numeros.length - 1]}`;
}

/** Las planillas anteriores, cada una en un renglón: «Planilla 1 · Pagada · $759,00». */
export function anterioresDicen(d) {
  return (d?.cuentas || []).filter(c => Number(c.numero) < Number(d?.planilla?.numero))
    .map(c => `Planilla ${c.numero} · ${estadoDe(c).texto} · ${plata(c.estado === "pagada" && c.pagado != null ? c.pagado : c.total_a_pagar)}`);
}

/**
 * Los archivos que subió él, repartidos: los que respaldan un renglón del contrato, los de un trabajo adicional y los anexos de la planilla.
 * @returns { deRubro: Map, deLinea: Map, anexos: [] }
 */
export function misArchivos(d) {
  const deRubro = new Map(), deLinea = new Map(), anexos = [];
  const sumar = (mapa, clave, a) => mapa.set(Number(clave), [...(mapa.get(Number(clave)) || []), a]);
  for (const a of d?.mios || []) {
    if (a.rubro_id != null) sumar(deRubro, a.rubro_id, a);
    else if (a.linea_id != null) sumar(deLinea, a.linea_id, a);
    else anexos.push(a);
  }
  return { deRubro, deLinea, anexos };
}

/** «pasa lo contratado: +1,50 ml». */
export const pasaDice = (r, escribir, conRespaldo = false) =>
  `pasa lo contratado: +${escribir(n(r.acumulado) - n(r.contratado))}${r.unidad ? ` ${r.unidad}` : ""} · ${conRespaldo ? "con respaldo" : "necesita respaldo"}`;

/** Un trabajo adicional que todavía no tiene nada escrito: se quita sin preguntar. */
export const adicionalVacio = (l, susArchivos = []) =>
  !String(l?.descripcion || "").trim() && !(n(l?.cantidad) > 0) && !(n(l?.precio_unitario) > 0) && !susArchivos.length;

/** Por qué no se manda ese período, o "" si se puede mandar. Las dos fechas vacías se mandan: lo borran. */
export function periodoMal(desde, hasta) {
  return desde && hasta && String(desde) > String(hasta) ? "El período termina antes de empezar: revisá las dos fechas." : "";
}

// ── La planilla del equipo ───────────────────────────────────────────────────

/**
 * La franja que ve el equipo en una planilla en borrador que un proveedor tocó por su enlace.
 * @param e  la fila de liq_planilla_entregas (530)
 * @returns null o { tono, titulo, texto, devolver }
 */
export function laEntregaDice(e) {
  if (!e) return null;
  // El nombre viene firmado «Nombre · Empresa (por su enlace)»: acá el enlace ya se dice en la frase.
  const quien = String(e.externo_nombre || "").replace(/\s*\(por su enlace\)\s*$/, "").trim() || "El proveedor";
  if (e.estado === "entregada") {
    const dia = diaDe(e.entregada_at);
    return { tono: "ok", devolver: true,
      titulo: `${quien} la llenó por su enlace y la envió a revisión${dia ? ` el ${fechaLarga(dia)}` : ""}`,
      texto: "Revisá las cantidades y completá lo que pone la obra: el rubro de cada adicional y los descuentos. Después enviala a aprobación, como siempre. Si hay algo que corregir, devolvésela con una nota." };
  }
  if (e.estado === "devuelta") return { tono: "ambar", devolver: false, titulo: `Se la devolvieron a ${quien} para que la corrija`, texto: devueltaDice(e) };
  return { tono: "ambar", devolver: false, titulo: `${quien} la está llenando por su enlace`, texto: "Todavía no la envió a revisión. Lo que se cambie acá también lo ve." };
}

/** Lo que dice el panel «Enlace del Externo» de quien puede llenar. */
export const puedeLlenarDice = acceso => (acceso?.llena
  ? `Llena las planillas por su enlace${acceso.llenaPor ? ` · se lo permitió ${acceso.llenaPor}` : ""}`
  : "");
