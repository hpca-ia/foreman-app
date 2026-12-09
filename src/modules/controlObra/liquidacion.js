// LA LIQUIDACIÓN: EL PRESUPUESTO ACTUALIZADO, CON LO QUE DE VERDAD SE EJECUTÓ.
//
// «Las cantidades ejecutadas se ponen en presupuesto actualizado con órdenes
// de cambio… ese es a la final la liquidación» (Hernán, 11/11/2026).
//
// El presupuesto actualizado dice en cuánto está el contrato: lo firmado más
// lo que las órdenes aprobadas le hicieron. Eso es lo VIGENTE. La liquidación
// es lo que al final se cobra, y depende de cómo se contrató la obra:
//
//   · POR RUBROS. Se cobra lo ejecutado, al precio pactado. «Si me contrataron
//     por 100 y se ejecutaron 80, nos pagan 80». El honorario se mueve con
//     eso, igual que con una orden o con un ajuste: administrar menos obra es
//     menos honorario.
//   · LLAVE EN MANO. Se cobra lo contratado. «Si se contrató 100 y se
//     ejecutaron 120, nos pagan los 100». Lo ejecutado no mueve el cobro:
//     mueve el costo.
//
// Y LO QUE ESA DIFERENCIA LE HACE AL BENEFICIO, que es lo que se pregunta
// después, tampoco es lo mismo en las dos:
//
//   · Por rubros, la diferencia de cantidad sola no es beneficio: lo que no se
//     ejecutó tampoco se cobra. Se deja de ganar —o se gana de más— el margen
//     de esas unidades: (precio − costo) × la diferencia.
//   · Llave en mano, ejecutar menos es beneficio por el costo que no se gastó,
//     y ejecutar más es pérdida: −costo × la diferencia.
//
// Un renglón sin cantidad ejecutada cargada TODAVÍA NO SE MIDIÓ: se liquida
// por lo vigente y no cuenta como diferencia. Sin nada cargado, la liquidación
// es el contrato vigente, al centavo.
//
// Sin base ni pantalla: se puede probar (pruebas/liquidacion.test.mjs).

import { presupuestoActualizado } from "./presupuestoActualizado.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const c4 = v => Math.round(n(v) * 10000) / 10000;

export const MODALIDADES = {
  rubros: { label: "Por rubros", dice: "Se cobra lo ejecutado, al precio pactado." },
  llave_en_mano: { label: "Llave en mano", dice: "Se cobra lo contratado, se ejecute más o menos." },
};

/** Cómo se cobra esta obra. Sin el dato, por rubros: es como son las de hoy. */
export const modalidadDe = obra => (obra?.modalidad === "llave_en_mano" ? "llave_en_mano" : "rubros");

/** El renglón del presupuesto actualizado, como se guarda su cantidad ejecutada. */
export const claveDe = fila => String(fila?.id ?? "");

/** Lo escrito en la casilla: vacío es «todavía no se midió»; un número, también el cero, es lo ejecutado. */
export function cantidadEscrita(v) {
  if (v === "" || v == null) return null;
  const x = Number(String(v).replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? c4(x) : null;
}

/** ¿A este renglón se le puede cargar lo ejecutado? Los de honorarios y los que no están vigentes, no. */
export const seMide = fila => !!fila && !fila.honorario && !fila.proyectada
  && (n(fila.vigente?.cantidad) !== 0 || n(fila.vigente?.total) !== 0);

/**
 * @param matriz     lo que devuelve presupuestoActualizado
 * @param ejecutado  { [clave]: cantidad }: solo lo que ya se midió
 * @param modalidad  "rubros" | "llave_en_mano"
 * @param costos     { [clave]: costo unitario sin IVA }, de los rubros que lo tienen
 * @param deProveedor  los rubros nuevos que dejó la liquidación de un proveedor
 *                   (liquidacionDeProveedor.js): [{ estado, total }]. El que «se
 *                   cobra» suma a la liquidación; el que está por decidir se
 *                   dice aparte y no suma.
 * @param cambiados  los rubros del contrato que un rubro nuevo reemplaza
 *                   (rubrosCambiados): { [clave]: { conCantidad } }. No se
 *                   cobran por lo vigente: solo por la parte que el papel del
 *                   proveedor trajo al precio del contrato, si trajo alguna.
 * @returns {{
 *   modalidad, porFila, honorarios, diferencias, deltas, totales }}
 *   `porFila`     { [clave]: { vigente, medida, ejecutada, deltaCantidad, deltaCobro, cobra, efecto } }
 *   `diferencias` los renglones medidos cuya cantidad no es la vigente
 *   `deltas`      { [clave]: ± cantidad } de esos renglones: lo usa Beneficios
 */
export function liquidacion({ matriz, ejecutado = {}, modalidad = "rubros", costos = {}, deProveedor = [], cambiados = {} } = {}) {
  const porRubros = modalidad !== "llave_en_mano";
  const filas = [
    ...(matriz?.capitulos || []).flatMap(c => c.filas),
    ...(matriz?.bloques || []).flatMap(b => b.filas),
  ];
  const porFila = {};
  const diferencias = [];
  const deltas = {};
  let movido = 0, medidos = 0, sinMedir = 0, efecto = 0, sinCosto = 0, reemplazado = 0;

  for (const f of filas) {
    if (!seMide(f)) continue;
    const clave = claveDe(f);
    const vigente = { cantidad: c4(f.vigente.cantidad), total: c2(f.vigente.total) };
    // EL RUBRO QUE SE CAMBIÓ POR UNO NUEVO de la liquidación de un proveedor
    // nunca está «sin medir»: cobrarlo por lo vigente sería cobrar dos veces
    // el mismo trabajo. Vale la cantidad que el papel trajo al precio del
    // contrato; sin ninguna, cero —y lo que hubiera escrito a mano no cuenta
    // mientras el rubro nuevo lo reemplace—.
    const cambiado = cambiados?.[clave] || null;
    const escrita = cambiado ? (cambiado.conCantidad ? cantidadEscrita(ejecutado[clave]) ?? 0 : 0) : cantidadEscrita(ejecutado[clave]);
    const medida = escrita != null;
    if (medida) medidos++; else sinMedir++;
    const ejecutada = medida ? escrita : vigente.cantidad;
    const deltaCantidad = c4(ejecutada - vigente.cantidad);
    // AL PRECIO PACTADO, sobre la diferencia: así lo que no cambió queda en el
    // mismo centavo que el contrato. Con cero ejecutado no se cobra nada,
    // aunque cantidad por precio no dé exacto el total del renglón.
    // El reemplazado entero no se cobra en ninguna de las dos modalidades.
    const loReemplazan = !!cambiado && ejecutada === 0;
    const deltaCobro = loReemplazan ? c2(-vigente.total)
      : !porRubros || !medida ? 0 : ejecutada === 0 ? c2(-vigente.total) : c2(deltaCantidad * n(f.precio));
    const costo = costos[clave] != null && n(costos[clave]) > 0 ? n(costos[clave]) : null;
    const loQueHace = !deltaCantidad ? 0 : costo == null ? null
      : porRubros ? c2((n(f.precio) - costo) * deltaCantidad) : c2(-costo * deltaCantidad);
    porFila[clave] = { vigente, medida, ejecutada, deltaCantidad, deltaCobro, cobra: c2(vigente.total + deltaCobro), efecto: loQueHace };
    // Lo que las órdenes aprobadas le sumaron a este rubro del contrato: en el
    // control vive en los rubros de esas órdenes, no en el del contrato.
    if (f.sumadoPorOrdenes) porFila[clave].sumado = f.sumadoPorOrdenes;
    if (cambiado) porFila[clave].cambiado = true;
    // Lo reemplazado no es una diferencia de cantidad: se cuenta con lo nuevo
    // del proveedor, que es lo que lo explica.
    if (loReemplazan) { porFila[clave].reemplazado = true; reemplazado += vigente.total; continue; }
    movido += deltaCobro;
    if (medida && deltaCantidad) {
      deltas[clave] = deltaCantidad;
      if (loQueHace == null) sinCosto++; else efecto += loQueHace;
      diferencias.push({
        clave, numero: f.numero, descripcion: f.descripcion, unidad: f.unidad, precio: n(f.precio), costo,
        contratada: vigente.cantidad, ejecutada, deltaCantidad, deltaCobro, efecto: loQueHace,
      });
    }
  }
  movido = c2(movido);
  reemplazado = c2(reemplazado);

  // EL HONORARIO SE MUEVE CON LO EJECUTADO, con el porcentaje del contrato,
  // como se mueve con cada orden y con cada ajuste. Solo por rubros: llave en
  // mano no cambia lo que se cobra.
  const pct = n(matriz?.honorariosPct);
  const deHonorarios = filas.filter(f => f.honorario);
  const honorariosVigente = c2(deHonorarios.reduce((t, f) => t + n(f.vigente?.total), 0));
  // Si el contrato vigente no tiene un renglón de honorarios, no hay honorario
  // que mover; y si lo tiene, no puede quedar en menos que cero.
  const honorariosDelta = porRubros && pct > 0 && deHonorarios.length
    ? Math.max(-honorariosVigente, c2(movido * pct / 100)) : 0;
  // LOS RUBROS NUEVOS DE LA LIQUIDACIÓN DE UN PROVEEDOR. No son del contrato
  // ni de ninguna orden de cambio: entran a lo que se cobra cuando se decide
  // cobrarlos, en las dos modalidades —es trabajo que el contrato no tenía—.
  // Arrastran honorario como cualquier otro trabajo. Los que esperan una
  // decisión no suman: van aparte. Y el que reemplaza a un rubro del contrato
  // suma lo suyo y saca lo de ese rubro: cuenta la diferencia.
  const sumaDe = estado => c2((deProveedor || []).filter(x => x?.estado === estado).reduce((t, x) => t + n(x.total), 0));
  const nuevos = sumaDe("se_cobra");
  const porDecidir = sumaDe("por_decidir");
  const netoDeNuevos = c2(nuevos - reemplazado);
  const honorariosDeNuevos = pct > 0 && deHonorarios.length
    ? Math.max(-c2(honorariosVigente + honorariosDelta), c2(netoDeNuevos * pct / 100)) : 0;
  deHonorarios.forEach((f, i) => {
    const total = c2(f.vigente.total);
    // Todo el movimiento va al primer renglón de honorarios, que es donde el cliente lo busca.
    const delta = i === 0 ? c2(honorariosDelta + honorariosDeNuevos) : 0;
    porFila[claveDe(f)] = { vigente: { cantidad: c4(f.vigente.cantidad), total }, medida: false, ejecutada: null,
      deltaCantidad: 0, deltaCobro: delta, cobra: c2(total + delta), efecto: 0, honorario: true };
  });

  const iva = n(matriz?.iva);
  const diferencia = c2(movido + honorariosDelta);
  const vigente = c2(matriz?.totales?.vigente);
  const ivaVigente = c2(matriz?.ivas?.vigente);
  // Lo que se cobra de más o de menos contra el vigente: la diferencia de
  // cantidades y, aparte, lo nuevo del proveedor —menos lo del contrato que
  // reemplaza—. `diferencia` sigue siendo solo la de cantidades, que es lo
  // que explican las diferencias de abajo.
  const deNuevos = c2(netoDeNuevos + honorariosDeNuevos);
  const ivaDeLaDiferencia = iva > 0 ? c2((diferencia + deNuevos) * iva / 100) : 0;
  return {
    modalidad: porRubros ? "rubros" : "llave_en_mano",
    porFila, diferencias, deltas,
    honorarios: { vigente: honorariosVigente, delta: honorariosDelta, pct },
    totales: {
      vigente, enRubros: movido, honorarios: honorariosDelta, diferencia,
      liquidacion: c2(vigente + diferencia + deNuevos),
      iva: c2(ivaVigente + ivaDeLaDiferencia),
      conIva: c2(n(matriz?.totalesConIva?.vigente) + diferencia + deNuevos + ivaDeLaDiferencia),
      // Lo nuevo del proveedor: lo que ya se cobra, lo del contrato que eso
      // reemplaza, el honorario de la diferencia, y lo que espera una
      // decisión, que no está en ningún total de arriba.
      nuevos, reemplazado, honorariosDeNuevos, deNuevos,
      contraElVigente: c2(diferencia + deNuevos),
      porDecidir, porDecidirConIva: iva > 0 ? c2(porDecidir * (1 + iva / 100)) : porDecidir,
      medidos, sinMedir,
      // Lo que las diferencias le hacen al beneficio, de los renglones con costo.
      efecto: c2(efecto), sinCosto,
    },
  };
}

/**
 * El subtotal de liquidación de cada capítulo y de cada bloque de la tabla.
 *
 * SALE DEL SUBTOTAL VIGENTE MÁS LO QUE SE MOVIÓ, igual que el total: así el
 * capítulo en el que no se midió nada queda en el mismo centavo que el
 * contrato. Sumando lo que cobra cada fila, ya redondeado, un capítulo sin
 * tocar podía quedar un centavo abajo del contrato que tiene al lado —y en el
 * papel del cliente un centavo es una pregunta—.
 *
 * @param renglones  los de renglonesDeLaMatriz, en el orden en que se dibujan
 * @param desde      de qué subtotal se parte: "vigente" para la liquidación;
 *                   "proyectado" para el proyectado con las cantidades reales
 *                   (con la liquidación de proyectadoReal)
 * @returns { [índice del renglón de capítulo o bloque]: subtotal }
 */
export function subtotalesDeLiquidacion(renglones = [], liq, desde = "vigente") {
  const out = {};
  let abierto = null, desdeElVigente = false;
  renglones.forEach((r, i) => {
    if (r.tipo === "capitulo" || r.tipo === "bloque") {
      abierto = i;
      desdeElVigente = r.sub?.[desde] != null;
      out[i] = desdeElVigente ? c2(r.sub[desde]) : 0;
      return;
    }
    if (r.tipo !== "fila" || abierto == null) { if (r.tipo === "pie") abierto = null; return; }
    const l = liq?.porFila?.[claveDe(r)];
    out[abierto] = c2(out[abierto] + n(desdeElVigente ? l?.deltaCobro : l?.cobra));
  });
  return out;
}

// ── EL PROYECTADO, CON LAS CANTIDADES REALES ─────────────────────────────
//
// Hernán, 9/12/2026: «cantidades reales». El proyectado es en cuánto termina
// la obra si el cliente aprueba lo que está pendiente. Era el contrato vigente
// más lo por aprobar más el ajuste a mano, sin mirar lo medido: en una obra
// con rubros ya medidos en menos, prometía plata que se sabía que no se iba a
// cobrar.
//
// ES LA LIQUIDACIÓN QUE SALDRÍA SI LO PENDIENTE YA FUERA CONTRATO: la misma
// cuenta de la liquidación, con las órdenes por aprobar y el ajuste a mano
// puestos dentro del vigente. Así:
//   · el rubro sin medir vale lo contratado más lo pendiente, como antes;
//   · en el rubro que ya se midió MANDA LO MEDIDO. Una orden por aprobar que
//     le cambia la cantidad no lo cuenta dos veces: ese trabajo ya está en lo
//     ejecutado, y aprobar la orden no cambia lo que se cobra por él;
//   · los rubros nuevos de proveedores que ya se cobran, entran; los que
//     esperan una decisión, no.
// Sin nada medido es el proyectado de siempre, al centavo. Y en casi todas las
// obras es, renglón por renglón, lo que se liquida más lo por aprobar más el
// ajuste: solo se aparta en el rubro medido que además tiene algo pendiente.

/** La matriz como si lo pendiente ya fuera contrato: lo por aprobar y el ajuste, dentro del vigente. */
export function comoSiSeAprobara(matriz) {
  if (!matriz) return matriz;
  const pasar = f => ({ ...f, vigente: {
    cantidad: c4(n(f.vigente?.cantidad) + n(f.porAprobar?.cantidad) + n(f.manual?.cantidad)),
    total: c2(n(f.vigente?.total) + n(f.porAprobar?.total) + n(f.manual?.total)),
  } });
  const sub = x => ({ ...x, vigente: n(x?.proyectado) });
  return {
    ...matriz,
    capitulos: (matriz.capitulos || []).map(c => ({ ...c, sub: sub(c.sub), filas: (c.filas || []).map(pasar) })),
    bloques: (matriz.bloques || []).map(b => ({ ...b, sub: sub(b.sub), filas: (b.filas || []).map(pasar) })),
    totales: { ...matriz.totales, vigente: n(matriz.totales?.proyectado) },
    ivas: { ...matriz.ivas, vigente: n(matriz.ivas?.proyectado) },
    totalesConIva: { ...matriz.totalesConIva, vigente: n(matriz.totalesConIva?.proyectado) },
  };
}

/**
 * El proyectado con las cantidades reales. Recibe lo mismo que `liquidacion`.
 *
 * @returns {{
 *   porFila: { [clave]: { cantidad, total, mandaLoMedido } },
 *   totales: { sinIva, iva, conIva },
 *   liq }}  `liq` es la liquidación de la matriz «como si se aprobara»: sirve
 *           para los subtotales (subtotalesDeLiquidacion(renglones, liq, "proyectado"))
 */
export function proyectadoReal({ matriz, ejecutado = {}, modalidad = "rubros", costos = {}, deProveedor = [], cambiados = {} } = {}) {
  const porRubros = modalidad !== "llave_en_mano";
  const liq = liquidacion({ matriz: comoSiSeAprobara(matriz), ejecutado, modalidad, costos, deProveedor, cambiados });
  const porFila = {};
  const delContrato = [
    ...(matriz?.capitulos || []).flatMap(c => c.filas || []),
    ...(matriz?.bloques || []).flatMap(b => b.filas || []),
  ];
  for (const f of delContrato) {
    const x = liq.porFila[claveDe(f)];
    // Lo que quedó en cero —lo que el ajuste sacó entero— no se liquida: vale lo de la matriz, que es cero.
    if (!x) { porFila[claveDe(f)] = { cantidad: c4(f.proyectado?.cantidad), total: c2(f.proyectado?.total), mandaLoMedido: false }; continue; }
    const medido = porRubros && x.medida && !x.honorario;
    const pendiente = n(f.porAprobar?.cantidad) !== 0 || n(f.porAprobar?.total) !== 0
      || n(f.manual?.cantidad) !== 0 || n(f.manual?.total) !== 0;
    porFila[claveDe(f)] = {
      cantidad: c4(medido ? x.ejecutada : x.vigente.cantidad),
      total: c2(x.cobra),
      // Medido y con algo pendiente encima: lo pendiente no le mueve el proyectado.
      mandaLoMedido: medido && pendiente,
    };
  }
  // Los rubros escritos a mano no son de nadie todavía: no se miden.
  for (const f of matriz?.proyectados?.filas || []) {
    porFila[claveDe(f)] = { cantidad: c4(f.proyectado?.cantidad), total: c2(f.proyectado?.total), mandaLoMedido: false };
  }
  return {
    porFila, liq,
    totales: { sinIva: liq.totales.liquidacion, iva: liq.totales.iva, conIva: liq.totales.conIva },
  };
}

/** Los costos por renglón, de los rubros del contrato que tienen uno cargado. */
export function costosDe(rubros = []) {
  const out = {};
  for (const r of rubros) if (r && n(r.costo_unitario) > 0) out[String(r.id)] = n(r.costo_unitario);
  return out;
}

/**
 * La liquidación de una obra, desde sus rubros y sus órdenes: arma el
 * presupuesto actualizado —sin ajustes a mano, que son una proyección— y le
 * pone lo ejecutado. Es la misma cuenta para la pantalla del presupuesto, para
 * Diferencias y para Beneficios.
 */
export function liquidacionDeLaObra({ obra = null, rubros = [], ordenes = [], lineasDeOrdenes = {}, ejecutado = {} } = {}) {
  const matriz = presupuestoActualizado({ rubros, ordenes, lineasDeOrdenes, obra });
  return liquidacion({ matriz, ejecutado, modalidad: modalidadDe(obra), costos: costosDe(rubros) });
}

/** Cómo se dice una diferencia de cantidad, en una línea. */
export function comoSeDice(d, modalidad, fmt = String) {
  const menos = d.deltaCantidad < 0;
  const cuanto = `${fmt(Math.abs(d.deltaCantidad))} ${d.unidad || ""}`.trim();
  const cobro = modalidad === "llave_en_mano"
    ? "se cobra igual lo contratado"
    : `se cobran $${fmt(Math.abs(d.deltaCobro))} ${menos ? "menos" : "más"}`;
  const beneficio = d.efecto == null ? "sin costo cargado no se sabe qué le hace al beneficio"
    : d.efecto === 0 ? "no mueve el beneficio"
    : `${d.efecto > 0 ? "suma" : "resta"} $${fmt(Math.abs(d.efecto))} al beneficio`;
  return `Se ejecutaron ${cuanto} ${menos ? "menos" : "más"}: ${cobro}; ${beneficio}.`;
}
