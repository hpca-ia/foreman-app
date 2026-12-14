// SEGUIR LLENANDO UNA ORDEN DE CAMBIO EN LA MISMA VENTANA EN QUE SE EMPEZÓ.
//
// Hernán, 10/12/2026: «Una vez abierta y guardada una orden de cambio poder
// abrir el mismo cuadro de diálogo con el que se inició. Si no, lo que se abre
// es muy limitante para continuar con su llenado».
//
// Una orden se guarda a medias —el argumento el día del problema, las partidas
// cuando llega la cotización— y después se seguía en la fila desplegada, que
// sirve para corregir un número pero no para escribir. Ahora la orden en
// borrador se vuelve a abrir en la ventana de «Nueva orden de cambio», con todo
// lo que ya tiene, y al guardar se escribe solo lo que cambió.
//
// Acá van las cuentas, sin base y probadas: qué se le pone a la ventana al
// abrirla y qué hay que escribir al guardarla.

const texto = v => String(v ?? "").trim();
const numeroONulo = v => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const dia = v => String(v || "").slice(0, 10);
const igualesLasListas = (a = [], b = []) =>
  [...(a || [])].map(String).sort().join("|") === [...(b || [])].map(String).sort().join("|");

/**
 * Qué le falta a una adición o a una reducción para poder entrar, dicho en una
 * frase; "" si está completa. Con el botón apagado y sin una palabra, la adición
 * a la que solo se le puso el costo parecía un botón roto (Hernán, 14/12/2026:
 * «el botón de adición no funciona»).
 */
export function loQueFaltaEnLaPartida(l = {}) {
  // Solo cambiar la cantidad: `nueva` es en cuánto queda y `hoy`, en cuánto está.
  if (l.nueva !== undefined) {
    if (!l.obra_rubro_id) return "Elegí a qué rubro le cambia la cantidad.";
    if (texto(l.nueva) === "" || !(Number(l.nueva) >= 0)) return "Falta en cuánto queda.";
    if (Number(l.nueva) === Number(l.hoy)) return "Esa es la cantidad que ya tiene sin esta orden: no hay nada que cambiar.";
    return Number(l.precio_unitario) ? "" : "Ese rubro no tiene precio en el presupuesto: no se puede saber cuánto suma o resta.";
  }
  if (l.tipo === "quita") {
    if (!l.obra_rubro_id) return "Elegí qué rubro del presupuesto se reduce.";
    if (!(Number(l.cantidad) > 0)) return "Falta cuánto se reduce.";
    return Number(l.precio_unitario) ? "" : "Ese rubro no tiene precio en el presupuesto: no hay cuánto descontar.";
  }
  if (!texto(l.descripcion)) return "Falta qué se adiciona.";
  if (!(Number(l.cantidad) > 0)) return "Falta la cantidad.";
  if (!Number(l.precio_unitario)) {
    return Number(l.costo_unitario)
      ? "Falta el precio al cliente: el costo es lo que se le paga al proveedor y no sale en la orden."
      : "Falta el precio al cliente.";
  }
  return "";
}

/** Lo que la ventana muestra de una orden guardada: los mismos campos con los que se crea. */
export function formularioDeLaOrden(o = {}) {
  return {
    titulo: o.titulo || "",
    tipo: o.tipo || "",
    lugar: o.lugar || "",
    fecha: dia(o.fecha),
    emitido_por: o.emitido_por || "",
    justificacion: o.justificacion || "",
    soportes: o.soportes || "",
    impacto_cronograma: o.impacto_cronograma || "",
    dias_impacto: o.dias_impacto == null ? "" : String(o.dias_impacto),
    fecha_limite_aprobacion: dia(o.fecha_limite_aprobacion),
    afecta: Array.isArray(o.afecta) ? [...o.afecta] : [],
    // Vacío es «el del contrato»; el 0 puesto a propósito es «esta no lleva».
    honorarios_pct: o.honorarios_pct == null ? "" : String(o.honorarios_pct),
    reemplaza_a: o.reemplaza_a ? String(o.reemplaza_a) : "",
    impacta_crono: o.impacta_crono === true || o.impacta_crono === false ? o.impacta_crono : null,
  };
}

/**
 * Los campos de la cabecera tal como se guardan, con las mismas reglas con que
 * se guardan al crearla y al corregirlos en la fila.
 */
function cabeceraGuardable(f = {}) {
  const impacta = f.impacta_crono === true || f.impacta_crono === false ? f.impacta_crono : null;
  const pct = numeroONulo(f.honorarios_pct);
  return {
    titulo: texto(f.titulo),
    tipo: texto(f.tipo) || null,
    lugar: texto(f.lugar) || null,
    fecha: dia(f.fecha) || null,
    justificacion: texto(f.justificacion) || null,
    soportes: texto(f.soportes) || null,
    afecta: Array.isArray(f.afecta) ? [...f.afecta] : [],
    honorarios_pct: pct == null ? null : pct > 0 ? pct : pct === 0 ? 0 : null,
    reemplaza_a: numeroONulo(f.reemplaza_a) || null,
    fecha_limite_aprobacion: dia(f.fecha_limite_aprobacion) || null,
    impacta_crono: impacta,
    dias_impacto: impacta === false ? null : (numeroONulo(f.dias_impacto) || null),
    impacto_cronograma: texto(f.impacto_cronograma) || null,
  };
}

/**
 * Lo que cambió en la cabecera: solo eso se escribe. Lo que no se tocó queda
 * como estaba, aunque la ventana lo haya mostrado.
 */
export function cambiosDeLaCabecera(orden = {}, f = {}) {
  const antes = cabeceraGuardable(formularioDeLaOrden(orden));
  const ahora = cabeceraGuardable(f);
  const cambios = {};
  for (const k of Object.keys(ahora)) {
    const distinto = k === "afecta" ? !igualesLasListas(antes[k], ahora[k]) : antes[k] !== ahora[k];
    if (distinto) cambios[k] = ahora[k];
  }
  // Un título no se borra: es lo que se cita en las actas.
  if ("titulo" in cambios && !cambios.titulo) delete cambios.titulo;
  return cambios;
}

/** Las partidas guardadas, como las muestra la ventana. Cada una recuerda de cuál fila viene. */
export function partidasDeLaOrden(lineas = []) {
  return [...(lineas || [])]
    .sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0) || (Number(a.id) || 0) - (Number(b.id) || 0))
    .map(l => ({
      id: l.id,
      tipo: l.tipo === "quita" ? "quita" : "aumenta",
      descripcion: l.descripcion || "",
      unidad: l.unidad || "",
      cantidad: l.cantidad ?? "",
      precio_unitario: l.precio_unitario ?? "",
      costo_unitario: l.costo_unitario ?? "",
      obra_rubro_id: l.obra_rubro_id ? String(l.obra_rubro_id) : "",
      rubro_codigo: l.rubro_codigo || "",
    }));
}

const apuntaAUnRubro = l => !!numeroONulo(l.obra_rubro_id) || !!texto(l.rubro_codigo);
const costoDe = l => (l.tipo === "quita" || l.costo_unitario === "" || l.costo_unitario == null
  ? null : Number(l.costo_unitario) || 0);

/** Una partida de la ventana, con los valores con que se guarda. */
function partidaGuardable(l) {
  return {
    tipo: l.tipo === "quita" ? "quita" : "aumenta",
    descripcion: texto(l.descripcion),
    unidad: texto(l.unidad) || null,
    cantidad: Number(l.cantidad) || 0,
    precio_unitario: Number(l.precio_unitario) || 0,
    costo_unitario: costoDe(l),
    obra_rubro_id: numeroONulo(l.obra_rubro_id) || null,
    rubro_codigo: texto(l.rubro_codigo) || null,
  };
}

/**
 * QUÉ HAY QUE ESCRIBIR AL GUARDAR LAS PARTIDAS.
 *
 * Las que se sacaron de la ventana se borran; las que siguen, se corrigen solo
 * en lo que cambió; las nuevas se agregan. El orden y el ITEM —ADIC-01, RED-01—
 * salen de cómo quedaron en la ventana, igual que al crearla: es una etiqueta
 * de posición, y un cuadro que va 01, 03, 02 se lee como si faltara algo.
 *
 * Lo que la ventana no muestra —la especificación, el capítulo, la clase que
 * puso Diferencias— no se toca. La clase se vuelve a deducir solo si cambió el
 * rubro del contrato al que apunta la partida: es justo lo que la define.
 *
 * @param guardadas   las filas de la base
 * @param enLaVentana las partidas de la ventana; las que vienen de la base traen su `id`
 * @param cotizacionDe (partida) => id de la cotización guardada de la que salió, o null
 * @returns { borrar: [id], cambiar: [{ id, campos }], agregar: [partida], final: [partida], sinDescripcion: [posición] }
 *   `final`: cómo queda el cuadro entero, en orden —para el PDF del visto—.
 */
export function planDePartidas(guardadas = [], enLaVentana = [], cotizacionDe = () => null) {
  const porId = new Map((guardadas || []).map(l => [String(l.id), l]));
  // UNA PARTIDA GUARDADA QUE QUEDÓ SIN DESCRIPCIÓN NO SE BORRA SOLA: se avisa.
  // Para sacarla está el tacho; borrar el texto no es decir «no va».
  const sinDescripcion = [];
  (enLaVentana || []).forEach((l, i) => {
    if (l.id != null && porId.has(String(l.id)) && !texto(l.descripcion)) sinDescripcion.push(i + 1);
  });
  const quedan = (enLaVentana || []).filter(l => texto(l.descripcion));
  const enPantalla = new Set((enLaVentana || []).filter(l => l.id != null).map(l => String(l.id)));
  const borrar = (guardadas || []).filter(l => !enPantalla.has(String(l.id))).map(l => l.id);

  const cuantas = { aumenta: 0, quita: 0 };
  const cambiar = [], agregar = [], final = [];
  quedan.forEach((l, posicion) => {
    const g = partidaGuardable(l);
    const item = `${g.tipo === "quita" ? "RED" : "ADIC"}-${String(++cuantas[g.tipo]).padStart(2, "0")}`;
    const antes = l.id != null ? porId.get(String(l.id)) : null;
    if (!antes) {
      const nueva = { ...g, orden: posicion, item, cotizacion_id: g.tipo !== "quita" && g.costo_unitario != null
        ? (cotizacionDe(l) ?? null) : null };
      agregar.push(nueva);
      final.push(nueva);
      return;
    }
    const viejo = partidaGuardable(partidasDeLaOrden([antes])[0]);
    const campos = {};
    for (const k of Object.keys(g)) if (g[k] !== viejo[k]) campos[k] = g[k];
    if ((Number(antes.orden) || 0) !== posicion) campos.orden = posicion;
    if ((antes.item || "") !== item) campos.item = item;
    if (("obra_rubro_id" in campos || "rubro_codigo" in campos || "tipo" in campos) && g.tipo !== "quita"
      && apuntaAUnRubro(g) !== apuntaAUnRubro(viejo)) {
      campos.clase = apuntaAUnRubro(g) ? "mas" : "nuevo";
    }
    if (Object.keys(campos).length) cambiar.push({ id: antes.id, campos });
    final.push({ ...antes, ...campos });
  });
  return { borrar, cambiar, agregar, final, sinDescripcion };
}

/** ¿Hay algo distinto de como se abrió? Para no preguntar al cancelar si no se tocó nada. */
export function seTocoAlgo(inicial, ahora) {
  return JSON.stringify(inicial) !== JSON.stringify(ahora);
}
