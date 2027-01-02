// LA COTIZACIÓN SIMPLE DEL PROYECTO: sus cuentas y sus reglas, sin red.
//
// Hernán, 29/12/2026: «En presupuestos hay veces que se debe mandar
// cotizaciones muy simples. No es un presupuesto sino algo de pocas líneas.
// ¿Puede usarse algo más pequeño adentro de cada proyecto? Luego esa misma
// aprobada puede pasar a una orden de cambio».
//
// Es el paso de antes de la orden de cambio: pocas líneas con su precio y un
// PDF de una hoja. Tiene su propio número (COT-01…), así que un «no» del
// cliente no gasta un número de orden de cambio. Su aprobación se anota a
// mano; la firma formal sigue siendo la de la orden de cambio que sale de ella.
// Mientras no sea una orden de cambio aprobada, no toca el control.

const n = v => Number(v) || 0;
const c2 = v => Math.round((n(v) + Number.EPSILON) * 100) / 100;
const texto = v => String(v ?? "").trim();

export const plata = v => `${c2(v) < 0 ? "−" : ""}$${Math.abs(c2(v)).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const pct = v => `${n(v).toLocaleString("es-EC", { maximumFractionDigits: 2 })} %`;

export const ESTADOS = {
  borrador:    { texto: "Borrador",    tono: "gris",  pista: "Todavía se está armando" },
  enviada:     { texto: "Enviada",     tono: "ambar", pista: "Ya salió: espera la respuesta del cliente" },
  aprobada:    { texto: "Aprobada",    tono: "ok",    pista: "El cliente dijo que sí" },
  no_aprobada: { texto: "No aprobada", tono: "mal",   pista: "El cliente dijo que no" },
};
export const estadoDe = c => ESTADOS[c?.estado] || ESTADOS.borrador;

/** COT-03: su número propio, aparte del de las órdenes de cambio. */
export const codigoDe = c => `COT-${String(n(c?.numero)).padStart(2, "0")}`;

/** El número que sigue en este proyecto. Los borrados no se reusan si hay uno mayor. */
export const siguienteNumero = (existentes = []) => existentes.reduce((m, c) => Math.max(m, n(c.numero)), 0) + 1;

/** Hoy, como la fecha del calendario de quien mira (no la de Londres). */
export function hoy(ahora = new Date()) {
  const p = v => String(v).padStart(2, "0");
  return `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`;
}

export const totalDeLinea = l => c2(n(l?.cantidad) * n(l?.precio_unitario));

/** Una línea cuenta si dice qué es. Una fila a medio escribir no sale en el papel. */
export const lineasQueValen = (lineas = []) => lineas.filter(l => texto(l.descripcion));

/** Subtotal, IVA y total. El precio de cada línea va sin IVA. */
export function totales(lineas = [], ivaPct = 0) {
  const subtotal = c2(lineasQueValen(lineas).reduce((s, l) => s + totalDeLinea(l), 0));
  const iva = c2(subtotal * n(ivaPct) / 100);
  return { subtotal, iva, total: c2(subtotal + iva) };
}

// ─────────── El costo: de adentro de la oficina ───────────

/** ¿Se sabe lo que cuesta? Cero es un costo; vacío es no saberlo. */
export const tieneCosto = l => l?.costo_unitario !== null && l?.costo_unitario !== undefined && l?.costo_unitario !== "";
/** Lo que cuesta la línea, sin IVA como su precio, o null si no se sabe. */
export const costoDeLinea = l => (tieneCosto(l) ? c2(n(l.cantidad) * n(l.costo_unitario)) : null);

/**
 * LO QUE DEJA LA COTIZACIÓN, para la oficina (Hernán, 02/01/2027: «agregar el
 * costo para que en beneficios y pérdidas se registre esa ganancia»). Cobrado
 * contra costo, los dos sin IVA. No sale en el PDF ni en el correo.
 *
 * Solo se dice cuando TODAS las líneas tienen su costo: con una sin costo, la
 * ganancia no es más chica, es desconocida. Entonces se dice cuántas faltan.
 * El porcentaje va sobre lo cobrado, como en la orden de cambio.
 */
export function gananciaDe(lineas = []) {
  const valen = lineasQueValen(lineas);
  const sinCosto = valen.filter(l => !tieneCosto(l)).length;
  const cobrado = c2(valen.reduce((s, l) => s + totalDeLinea(l), 0));
  if (!valen.length || sinCosto) return { seSabe: false, lineas: valen.length, sinCosto, conCosto: valen.length - sinCosto, cobrado, costo: null, ganancia: null, pct: null };
  const costo = c2(valen.reduce((s, l) => s + costoDeLinea(l), 0));
  const ganancia = c2(cobrado - costo);
  return { seSabe: true, lineas: valen.length, sinCosto: 0, conCosto: valen.length, cobrado, costo, ganancia,
    pct: cobrado ? Math.round((ganancia / cobrado) * 1000) / 10 : null };
}

/** Hasta qué día vale: la fecha más los días de validez. "" si no tiene validez. */
export function valeHasta(c) {
  const dias = n(c?.validez_dias);
  if (!c?.fecha || dias <= 0) return "";
  const d = new Date(`${String(c.fecha).slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return hoy(d);
}
/** ¿Sigue esperando respuesta y ya pasó su validez? */
export const vencida = (c, dia = hoy()) => c?.estado === "enviada" && !!valeHasta(c) && valeHasta(c) < dia;

export function fechaLarga(f) {
  if (!f) return "";
  return new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Qué le falta para poder salir. "" si ya se puede mandar.
 * Un botón dice qué falta en vez de apagarse callado.
 */
export function queFalta(c, lineas = []) {
  if (!texto(c?.titulo)) return "Falta el título: de qué es la cotización.";
  const valen = lineasQueValen(lineas);
  if (!valen.length) return "Falta al menos una línea con su descripción.";
  const sinPrecio = valen.findIndex(l => !(n(l.cantidad) > 0) || !(n(l.precio_unitario) > 0));
  if (sinPrecio >= 0) return `La línea ${sinPrecio + 1} no tiene cantidad o precio.`;
  return "";
}

const esCorreo = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto(v));
/** Qué falta para mandarla por correo: lo de siempre y, además, a dónde. */
export function queFaltaParaElCorreo(c, lineas = []) {
  return queFalta(c, lineas) || (esCorreo(c?.para_correo) ? "" : "Falta el correo del cliente: escribilo en «Correo» y volvé a tocar.");
}

/** Lo que se puede hacer con ella, según en qué está. */
export function quePuede(c, puedeEditar = true) {
  const e = c?.estado || "borrador", yaEsOrden = !!c?.orden_cambio_id;
  return {
    // Se corrige mientras el cliente no haya contestado.
    editar: puedeEditar && (e === "borrador" || e === "enviada"),
    mandar: puedeEditar && (e === "borrador" || e === "enviada"),
    responder: puedeEditar && (e === "borrador" || e === "enviada"),
    // Una respuesta mal anotada se deshace, mientras no haya salido la orden.
    deshacer: puedeEditar && (e === "aprobada" || e === "no_aprobada") && !yaEsOrden,
    pasar: puedeEditar && e === "aprobada" && !yaEsOrden,
    // Solo un borrador que nunca salió: lo que el cliente ya vio no se borra.
    borrar: puedeEditar && e === "borrador" && !c?.enviada_at,
  };
}

/**
 * La orden de cambio que sale de una cotización aprobada: su cabecera y sus
 * partidas, las mismas líneas y sin volver a escribirlas. Todas suman: lo que
 * se quita del contrato se arma en la orden, no acá. Cada partida se lleva el
 * costo de su línea, si lo tiene.
 */
export function paraLaOrdenDeCambio(c, lineas = []) {
  const cuando = c?.resuelta_at ? ` el ${fechaLarga(String(c.resuelta_at).slice(0, 10))}` : "";
  return {
    datos: {
      titulo: texto(c?.titulo) || `Cotización ${codigoDe(c)}`,
      tipo: "Requerimiento cliente",
      justificacion: `Sale de la cotización ${codigoDe(c)}, que el cliente aprobó${cuando}.`
        + (texto(c?.resuelta_nota) ? ` ${texto(c.resuelta_nota)}` : ""),
    },
    lineas: lineasQueValen(lineas).map((l, i) => ({
      tipo: "aumenta", clase: "nuevo", descripcion: texto(l.descripcion), unidad: texto(l.unidad) || null,
      cantidad: n(l.cantidad), precio_unitario: n(l.precio_unitario), orden: i + 1,
      // El costo va a la partida: ahí se mide lo que deja la orden. Sin costo, la partida nace sin él.
      ...(tieneCosto(l) ? { costo_unitario: n(l.costo_unitario) } : {}),
    })),
  };
}

const sinRaros = s => texto(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 _-]+/g, " ").replace(/\s+/g, " ").trim();
/** «Cotizacion COT-03 - Proyecto.pdf»: un nombre que cualquier aparato acepta. */
export const nombreDelPdf = (c, proyecto = "") => `${["Cotizacion", codigoDe(c), sinRaros(proyecto).slice(0, 40)].filter(Boolean).join(" - ").replace(" - COT", " COT")}.pdf`;

/** El asunto del correo y el título del mensaje de WhatsApp. */
export const tituloDelEnvio = (c, proyecto = "") => [`Cotización ${codigoDe(c)}`, texto(proyecto), texto(c?.titulo)].filter(Boolean).join(" · ");

/** Lo que va escrito al mandarla: de qué es, cuánto suma y hasta cuándo vale. */
export function mensajeDelEnvio(c, lineas = [], proyecto = "") {
  const t = totales(lineas, c?.iva_pct), hasta = valeHasta(c);
  return [
    `${texto(c?.para_quien) ? `${texto(c.para_quien)}: le` : "Le"} enviamos la cotización ${codigoDe(c)}${texto(proyecto) ? ` del proyecto ${texto(proyecto)}` : ""}: ${texto(c?.titulo)}.`,
    `Total: ${plata(t.total)}${n(c?.iva_pct) > 0 ? ` (incluye IVA ${pct(c.iva_pct)})` : ""}.`,
    hasta ? `Vale hasta el ${fechaLarga(hasta)}.` : "",
  ].filter(Boolean).join("\n");
}

/** Las cotizaciones de un proyecto, la más nueva arriba, cada una con sus líneas. */
export function conSusLineas(cotizaciones = [], lineas = []) {
  const de = new Map();
  for (const l of lineas) { const k = Number(l.cotizacion_id); if (!de.has(k)) de.set(k, []); de.get(k).push(l); }
  for (const lista of de.values()) lista.sort((a, b) => n(a.orden) - n(b.orden) || n(a.id) - n(b.id));
  return [...cotizaciones].sort((a, b) => n(b.numero) - n(a.numero)).map(c => ({ ...c, lineas: de.get(Number(c.id)) || [] }));
}

/** De cuál cotización salió una orden de cambio, si salió de alguna. */
export const cotizacionDeLaOrden = (ordenId, cotizaciones = []) =>
  cotizaciones.find(c => c.orden_cambio_id != null && Number(c.orden_cambio_id) === Number(ordenId)) || null;

// ─────────── Los anexos: la foto referencial o el plano ───────────

/** Hasta cuánto pesa un anexo. Un plano en PDF pesa; una película, no va. */
export const TOPE_DEL_ANEXO = 20 * 1024 * 1024;
/** Lo que el casillero de archivos deja elegir. Sin HEIC a propósito: así el iPad entrega la foto en JPG, que abre cualquier aparato. */
export const ANEXOS_QUE_VAN = "image/jpeg,image/png,image/webp,application/pdf";

/** "foto", "pdf" o "" si no es ninguna de las dos. Por el tipo y, si el aparato no lo dice, por el nombre. */
export function claseDeAnexo(archivo) {
  const tipo = String(archivo?.type || "").toLowerCase(), nombre = String(archivo?.name || archivo?.nombre || "").toLowerCase();
  if (tipo === "application/pdf" || (!tipo && /\.pdf$/.test(nombre))) return "pdf";
  if (/^image\/(jpeg|png|webp)$/.test(tipo) || (!tipo && /\.(jpe?g|png|webp)$/.test(nombre))) return "foto";
  return "";
}
/** Un anexo ya guardado, ¿es un PDF? Por el nombre con que se guardó. */
export const esPdfGuardado = a => /\.pdf$/i.test(String(a?.nombre || a?.storage_path || ""));

/** Por qué ese archivo no puede ser un anexo. "" si puede. */
export function porQueNoVa(archivo) {
  if (!archivo) return "No llegó ningún archivo.";
  if (!claseDeAnexo(archivo)) return `«${texto(archivo.name) || "Ese archivo"}» no es una foto (JPG o PNG) ni un PDF: el anexo sale dentro del PDF de la cotización.`;
  if (!(Number(archivo.size) > 0)) return `«${texto(archivo.name)}» está vacío.`;
  if (Number(archivo.size) > TOPE_DEL_ANEXO) return `«${texto(archivo.name)}» pesa ${enMegas(archivo.size)}: el tope de un anexo es ${enMegas(TOPE_DEL_ANEXO)}.`;
  return "";
}

export const enMegas = bytes => `${((Number(bytes) || 0) / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

/** El nombre del archivo en el depósito: sin signos que un aparato no acepte. */
export const nombreLimpio = nombre => sinRaros(String(nombre || "").replace(/\.[^.]*$/, "")).replace(/ /g, "_").slice(0, 50)
  + (String(nombre || "").match(/\.[A-Za-z0-9]{1,5}$/)?.[0] || "").toLowerCase();

/** Dónde se guarda un anexo de la cotización. */
export const rutaDelAnexo = (c, archivo, ahora = Date.now()) =>
  `cotizaciones/${Number(c.obra_id)}/${Number(c.id)}/anexos/${ahora}-${nombreLimpio(archivo?.name) || "anexo"}`;

/**
 * El título de la hoja de cada anexo en el PDF: «Anexo 1 de 2 · Plano de la
 * cocina». Con la descripción que se le escribió o, si no tiene, con el nombre
 * del archivo sin su extensión.
 */
export function anexosParaElPdf(anexos = [], enlaces = {}) {
  const lista = [...anexos].sort((a, b) => n(a.orden) - n(b.orden) || n(a.id) - n(b.id));
  return lista.map((a, i) => {
    const que = texto(a.descripcion) || texto(a.nombre).replace(/\.[^.]*$/, "") || "sin nombre";
    return {
      id: a.id, que,
      titulo: `Anexo ${i + 1}${lista.length > 1 ? ` de ${lista.length}` : ""} · ${que}`,
      url: enlaces[a.id] || null,
      siFalta: "Este anexo no se pudo incluir: no se pudo abrir el archivo.",
    };
  });
}

/**
 * EL PDF QUE PESA VA POR EL DEPÓSITO. Con un plano adentro, el PDF no entra en
 * el pedido al servidor: se sube y el servidor lo toma de ahí. Como el
 * servidor manda por correo lo que el pedido le diga, la ruta se revisa: tiene
 * que ser el PDF de ESA cotización. La misma regla está en
 * api/_aviso-cotizacion.js; una prueba las compara.
 */
export const TOPE_EN_EL_PEDIDO = 3 * 1024 * 1024;   // en base64
export const rutaDelPdf = (c, ahora = Date.now()) => `cotizaciones/${Number(c.obra_id)}/${Number(c.id)}-${ahora}.pdf`;
export function esRutaDelPdf(ruta, c) {
  const obra = Number(c?.obra_id), id = Number(c?.id);
  if (!Number.isInteger(obra) || obra <= 0 || !Number.isInteger(id) || id <= 0) return false;
  return new RegExp(`^cotizaciones/${obra}/${id}-[0-9]{10,16}\\.pdf$`).test(String(ruta || ""));
}

// ─────────── El diseño del PDF: el de los presupuestos de la oficina ───────────

/**
 * La cotización sale como salen los presupuestos (Hernán, 29/12/2026): con el
 * logo, el texto junto al logo y la firma que la oficina guardó en
 * Presupuestos → Exportar. Acá no se vuelve a preguntar nada de eso.
 *
 * @param pred     lo guardado por la oficina (o null si nunca guardó: sale lo de fábrica)
 * @param logos    los logos que hay, el de la empresa primero
 * @param empresa  los datos de Ajustes, por la ciudad
 */
export function estiloDelPdf(pred, logos = [], empresa = {}) {
  const e = pred || {};
  const sinLogo = e.logo === "ninguno";
  const elegido = sinLogo ? null : (logos || []).find(l => l.id === e.logo) || (logos || [])[0] || null;
  return {
    sinLogo,
    logoUrl: elegido?.url || null,
    membrete: (Array.isArray(e.membrete) ? e.membrete : []).map(x => texto(x)).filter(Boolean),
    firma: { nombre: texto(e.firma?.nombre), cargo: texto(e.firma?.cargo) },
    aceptacion: e.aceptacion !== false,
    ciudad: texto(empresa?.ciudad),
  };
}
