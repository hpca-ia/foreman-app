// ENVIARLE LA LIQUIDACIÓN AL CLIENTE, desde «Presupuesto con órdenes».
//
// Hernán, 9/12/2026: «Por FOREMAN podemos llevar tracking de si recibió, abrió
// y comentó o aprobó», y después: «agregá el botón enviar liquidación al
// cliente». El papel se bajaba en PDF y se mandaba a mano, por fuera: FOREMAN
// no se enteraba de a quién había ido ni de qué contestaba.
//
// NO ES UN CAMINO NUEVO. Usa el mismo de cualquier cosa que se le manda al
// cliente para aprobar (src/modules/leads/PedirAprobacion.jsx): el PDF queda
// como un punto del checklist del proyecto, el cliente lo ve en su enlace con
// «Lo apruebo» y «Tengo una observación», y lo que contesta entra al registro
// de aprobaciones, con el archivo que tenía a la vista. Lo único propio es lo
// que viene ya escrito: qué es, el PDF tal como está la pantalla, la copia al
// correo de quien lo manda y el PDF pegado en el correo.
//
// Acá están las palabras, sin base de datos, para poder probarlas.

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const soloDia = f => String(f || "").slice(0, 10);
const limpio = t => String(t ?? "").trim();

/** «9 de diciembre de 2026», de un AAAA-MM-DD. Vacío si no es una fecha. */
export function diaEnPalabras(f) {
  const d = soloDia(f);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return "";
  const mes = MESES[Number(d.slice(5, 7)) - 1];
  return mes ? `${Number(d.slice(8, 10))} de ${mes} de ${d.slice(0, 4)}` : "";
}

/** Por qué desde esta obra no se le puede mandar nada al cliente, o null. */
export function porQueNoSeEnvia(obra) {
  return obra?.lead_id == null
    ? "Esta obra no está ligada a ningún proyecto, y el cliente aprueba desde el enlace de su proyecto. Ligala a su proyecto para poder enviársela."
    : null;
}

/**
 * Qué es lo que se manda. Con algo medido —o con un adicional que ya se
 * cobra— el papel es una liquidación; sin eso es el presupuesto del contrato
 * con sus órdenes de cambio, y decirle «liquidación» sería ponerle un nombre
 * que el papel no tiene.
 */
export const queEs = conLiquidacion => (conLiquidacion ? "Liquidación" : "Presupuesto actualizado");

/** El título del punto: lo que el cliente lee que tiene que aprobar. Se puede cambiar antes de enviar. */
export function tituloDelEnvio({ conLiquidacion = false, hoy = "" } = {}) {
  const dia = diaEnPalabras(hoy);
  return `${queEs(conLiquidacion)}${dia ? ` al ${dia}` : ""}`;
}

/** Unas palabras para él sobre qué es. Sin montos: los montos están en el papel. */
export function palabrasDelEnvio({ conLiquidacion = false } = {}) {
  return conLiquidacion
    ? "La liquidación del proyecto: el contrato con sus órdenes de cambio aprobadas y las cantidades ejecutadas."
    : "El presupuesto del proyecto al día: el contrato con sus órdenes de cambio aprobadas.";
}

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const plata = v => `$${num(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const tantos = (cuantos, uno, varios) => `${cuantos} ${cuantos === 1 ? uno : varios}`;

/**
 * LA DESCRIPCIÓN DE LO TRABAJADO, que va en el correo y queda en su enlace.
 *
 * Hernán, 9/12/2026: «en ese correo que va al cliente se puede poner una
 * descripción de lo trabajado en ese presupuesto, para que el cliente lo
 * considere». La escribe él; esto le deja un BORRADOR para no arrancar de una
 * hoja en blanco, armado solo con lo que el papel ya dice: cuántos rubros
 * tiene el contrato, qué órdenes de cambio aprobadas entran, en cuántos
 * rubros se midió lo ejecutado, cuántos adicionales se cobran y el total. No
 * estima ni redondea nada: cada número es uno que está en el PDF.
 *
 * @param matriz       la de presupuestoActualizado
 * @param liq          la de liquidacion (null si no se pudo leer lo ejecutado)
 * @param deProveedor  los rubros nuevos de proveedores, con su estado
 * @returns el texto, un renglón por cosa
 */
export function descripcionDeLoTrabajado({ matriz, liq = null, deProveedor = [], conLiquidacion = false } = {}) {
  const capitulos = (matriz?.capitulos || []).filter(c => (c?.filas || []).length);
  const rubros = capitulos.reduce((t, c) => t + c.filas.length, 0);
  const aprobadas = (matriz?.ordenes || []).filter(o => o?.columna === "aprobado");
  const medidos = conLiquidacion ? num(liq?.totales?.medidos) : 0;
  const adicionales = conLiquidacion ? (deProveedor || []).filter(x => x?.estado === "se_cobra").length : 0;
  const nombreDe = o => [limpio(o.codigo), limpio(o.titulo)].filter(Boolean).join(" ");
  const renglones = [
    `Qué incluye ${conLiquidacion ? "esta liquidación" : "este presupuesto actualizado"}:`,
    rubros > 0 && `- El contrato: ${tantos(rubros, "rubro", "rubros")} en ${tantos(capitulos.length, "capítulo", "capítulos")}.`,
    aprobadas.length > 0 && `- ${tantos(aprobadas.length, "orden de cambio aprobada", "órdenes de cambio aprobadas")}: `
      + `${(aprobadas.length > 8 ? aprobadas.map(o => limpio(o.codigo)).filter(Boolean).join(", ") : aprobadas.map(nombreDe).join("; "))}.`,
    medidos > 0 && `- Las cantidades ejecutadas, medidas en ${tantos(medidos, "rubro", "rubros")}. Lo que no se midió se liquida por lo contratado.`,
    adicionales > 0 && `- ${tantos(adicionales, "adicional", "adicionales")} (ADC): ${adicionales === 1 ? "un trabajo que se hizo y no estaba" : "trabajos que se hicieron y no estaban"} en el presupuesto.`,
    conLiquidacion && liq
      ? `Total de la liquidación: ${plata(liq.totales?.liquidacion)} sin IVA (${plata(liq.totales?.conIva)} con IVA).`
      : `Contrato vigente: ${plata(matriz?.totales?.vigente)} sin IVA (${plata(matriz?.totalesConIva?.vigente)} con IVA).`,
  ];
  return renglones.filter(Boolean).join("\n");
}

/** Cómo se llama el PDF que recibe: qué es, de qué proyecto y de qué día. */
export function nombreDelPdf({ proyecto = "", conLiquidacion = false, hoy = "" } = {}) {
  const de = limpio(proyecto).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return [queEs(conLiquidacion), de, soloDia(hoy)].filter(Boolean).join(" - ") + ".pdf";
}

/**
 * Lo que queda dicho en la pantalla después de enviar. Solo lo que pasó: si
 * el correo no salió, no se dice que se le avisó.
 * @param enviadoA  a qué correos salió el aviso
 */
export function loQuePaso({ titulo = "", enviadoA = [] } = {}) {
  const a = (Array.isArray(enviadoA) ? enviadoA : []).map(limpio).filter(Boolean);
  return `«${limpio(titulo)}» quedó en el enlace del cliente para que lo apruebe o lo comente`
    + `${a.length ? `, y se le avisó por correo a ${a.join(", ")}` : ". No se le avisó por correo"}. `
    + "Cuando conteste te llega un correo, y queda en su proyecto, en «Aprobaciones».";
}

/**
 * Lo que la ventana de enviar trae ya escrito y elegido.
 * @param archivo      el PDF, como archivo, tal como está la pantalla
 * @param descripcion  el borrador de lo trabajado (descripcionDeLoTrabajado)
 * @returns lo que recibe `PedirAprobacion` en `deEntrada`
 */
export function deEntradaDelEnvio({ archivo, conLiquidacion = false, hoy = "", descripcion = "" } = {}) {
  return {
    encabezado: `Enviarle ${conLiquidacion ? "la liquidación" : "el presupuesto actualizado"} al cliente`,
    titulo: tituloDelEnvio({ conLiquidacion, hoy }),
    // La descripción de lo trabajado: va en el correo y queda en su enlace. Sin borrador, una frase.
    palabras: limpio(descripcion) || palabrasDelEnvio({ conLiquidacion }),
    descripcionLarga: true,
    archivos: archivo ? [archivo] : [],
    // Con copia a quien la manda, y con el PDF pegado en el correo.
    copia: true, adjuntar: true,
  };
}
