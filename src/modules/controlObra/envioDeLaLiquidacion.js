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
 * @param archivo  el PDF, como archivo, tal como está la pantalla
 * @returns lo que recibe `PedirAprobacion` en `deEntrada`
 */
export function deEntradaDelEnvio({ archivo, conLiquidacion = false, hoy = "" } = {}) {
  return {
    encabezado: `Enviarle ${conLiquidacion ? "la liquidación" : "el presupuesto actualizado"} al cliente`,
    titulo: tituloDelEnvio({ conLiquidacion, hoy }),
    palabras: palabrasDelEnvio({ conLiquidacion }),
    archivos: archivo ? [archivo] : [],
    // Con copia a quien la manda, y con el PDF pegado en el correo.
    copia: true, adjuntar: true,
  };
}
