// LA LIQUIDACIÓN DE UN PROVEEDOR, CONTRA EL PRESUPUESTO CON ÓRDENES.
//
// Hernán, 8/12/2026: «Quiero agregar acá una opción que es subir una
// liquidación de un proveedor y que se actualicen las cantidades de los rubros
// exactamente iguales. Las que tengan diferencias en precio o descripción se
// aumentan como nuevos rubros para que sean considerados. Los valores nuevos
// pueden ser variados en porcentaje para tener un beneficio.»
//
// Y de lo que no es igual: «ingresa como nuevo rubro, pero con otro color, de
// tal manera de poder tomar la alerta y decidir si se cambia o se anula,
// dependiendo de la decisión de negociación con el cliente. También para
// verificar errores.»
//
// El presupuesto con órdenes ya se ajustaba con las órdenes de cambio
// aprobadas y a mano. Eso no cambia: esto es una tercera entrada, y no pasa
// por una orden de cambio.
//
//   · IGUAL. El renglón va contra un rubro del contrato y el proveedor lo
//     liquida al mismo precio que tenía cargado como costo. Su cantidad pasa a
//     lo EJECUTADO del rubro, que es con lo que se arma la liquidación
//     (liquidacion.js).
//   · OTRO PRECIO. El rubro está, pero el proveedor lo liquida a otro precio.
//     Entra como rubro nuevo, en alerta. Si «se cambia», se cobra el nuevo y
//     el del contrato queda en cero, para no cobrarlo dos veces. Si «se
//     anula», vale el del contrato, por la cantidad que liquidó el proveedor.
//   · NUEVO. No está en el contrato. Entra como rubro nuevo, en alerta, y se
//     decide si se cobra o se anula.
//
// LO QUE SE LE COBRA AL CLIENTE POR UN RUBRO NUEVO es lo que cobra el
// proveedor más un porcentaje, redondeado al centavo en el unitario: así está
// armado el presupuesto (costo $25,38 más 20 % es $30,46).
//
// MIENTRAS ESTÁ POR DECIDIR, UN RUBRO NUEVO NO SE COBRA: su plata se dice
// aparte. Un número que todavía se está negociando no va sumado al lado de los
// que ya son firmes.
//
// Sin base ni pantalla: se puede probar (pruebas/liquidacionDeProveedor.test.mjs).

import { precioDelContrato, claseDePartida, rubroDeLaPartida } from "./clasesDePartida.js";
import { partidaDeCadaRubro } from "./medidosDelControl.js";
import { ordenCuenta } from "./cuentaOrdenCambio.js";
import { claveDe, seMide } from "./liquidacion.js";
import { unidadCompatible } from "./emparejarRubros.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const c4 = v => Math.round(n(v) * 10000) / 10000;

export const IGUAL = "igual";
export const OTRO_PRECIO = "otro_precio";
export const NUEVO = "nuevo";

export const APLICADA = "aplicada";
export const POR_DECIDIR = "por_decidir";
export const SE_COBRA = "se_cobra";
export const ANULADA = "anulada";

/** Un texto sin mayúsculas, tildes ni signos: para saber si dos dicen lo mismo. */
const pelado = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, " ").trim();
export const mismoTexto = (a, b) => !!pelado(a) && pelado(a) === pelado(b);

/** Lo escrito en una casilla de porcentaje: vacío es «sin uno propio». */
export function pctEscrito(v) {
  if (v === "" || v == null) return null;
  const x = Number(String(v).replace(",", "."));
  return Number.isFinite(x) && x >= 0 ? Math.round(x * 1000) / 1000 : null;
}

/** El precio al cliente de un rubro nuevo: lo del proveedor más su porcentaje, al centavo. */
export const precioAlCliente = (costo, pct) => c2(n(costo) * (1 + n(pct) / 100));

/**
 * Con qué porcentaje está armado un rubro: su precio sobre su costo.
 *
 * El precio del presupuesto está redondeado al centavo, así que $2,86 más 20 %
 * quedó en $3,43 y la división da 19,93 %. Se busca el número redondo que da
 * ese mismo precio: es el que se escribió.
 *
 * @returns el porcentaje, o null si el rubro no tiene costo o se vende bajo el costo
 */
export function pctEntre(costoUnitario, precioUnitario) {
  const costo = n(costoUnitario);
  const precio = n(precioUnitario);
  if (!(costo > 0) || !(precio > 0) || precio < costo - 0.005) return null;
  const crudo = (precio / costo - 1) * 100;
  for (const paso of [1, 0.5, 0.1]) {
    const p = Math.round(Math.round(crudo / paso) * paso * 100) / 100;
    if (Math.abs(precioAlCliente(costo, p) - c2(precio)) < 0.005) return p;
  }
  return Math.round(crudo * 100) / 100;
}

/** El porcentaje de un rubro del control: su precio sin IVA sobre su costo. */
export const pctDelRubro = r => pctEntre(r?.costo_unitario, precioDelContrato(r) ?? r?.precio_unitario);

/**
 * El porcentaje que más se repite en el presupuesto: con ese nacen los rubros
 * nuevos. null si ningún rubro tiene costo: no hay de dónde sacarlo, y no se
 * inventa uno.
 */
export function pctDelPresupuesto(rubros = []) {
  const veces = new Map();
  for (const r of rubros) {
    const p = pctDelRubro(r);
    if (p != null) veces.set(p, (veces.get(p) || 0) + 1);
  }
  let mejor = null, cuantas = 0;
  for (const [p, k] of veces) if (k > cuantas || (k === cuantas && p > mejor)) { mejor = p; cuantas = k; }
  return mejor;
}

/**
 * ¿El proveedor liquida al mismo precio que el rubro tenía como costo?
 *
 * Al centavo del unitario. Y también si el total del renglón da el mismo
 * centavo y el unitario difiere menos de medio por ciento: es el mismo precio
 * escrito con otro redondeo. Un centavo de diferencia en el unitario que
 * cambia el total es otro precio.
 *
 * @returns true, false, o null si el rubro no tiene costo cargado
 */
export function mismoPrecio({ costo, cantidad }, costoDelRubro) {
  const del = n(costoDelRubro);
  if (!(del > 0)) return null;
  if (Math.abs(c2(costo) - c2(del)) < 0.005) return true;
  return n(cantidad) > 0 && Math.abs(n(costo) - del) <= del * 0.005
    && Math.abs(c2(del * n(cantidad)) - c2(n(costo) * n(cantidad))) < 0.005;
}

/**
 * Un renglón como lo leyó NOVA, listo para revisar: con su unitario.
 *
 * La lectura trae la cantidad y el total del renglón, sin IVA. Lo que se
 * compara y lo que se cobra es el unitario. Un global sin cantidad es una
 * unidad por su total.
 */
export function renglonDelPapel(it = {}) {
  const cantidad = c4(it.cantidad) || 1;
  const monto = c2(it.monto);
  return {
    descripcion: String(it.descripcion || "").trim(),
    unidad: String(it.unidad || "").trim(),
    cantidad, costo: c4(monto / cantidad),
    // El renglón del presupuesto contra el que va (destinosDe), si NOVA le encontró uno.
    clave: it.clave != null && it.clave !== "" ? String(it.clave) : null,
    // Cómo se llegó a él: por el mismo texto, por parecido, o lo propuso NOVA.
    porTexto: !!it.porTexto, porParecido: !!it.porParecido,
  };
}

/**
 * CONTRA QUÉ SE PUEDE LIQUIDAR: los renglones del presupuesto con órdenes que
 * se miden. Son los rubros del contrato —con lo que las órdenes aprobadas les
 * sumaron— y lo que una orden aprobada agregó y no estaba en el contrato, que
 * tiene su propio renglón en el bloque de su orden.
 *
 * NOVA empareja contra los rubros del control, donde lo de una orden es un
 * rubro aparte. `claveDelRubro` dice a qué renglón de este presupuesto va
 * cada uno: el nuevo de una orden, al suyo; el «de más», al del rubro del
 * contrato que agranda.
 *
 * @param matriz  lo que devuelve presupuestoActualizado, sin ajustes a mano
 * @returns { destinos: [{ clave, numero, descripcion, unidad, cantidad, precio, costo, rubroId, deOrden }],
 *            claveDelRubro: { [rubro.id]: clave } }
 */
export function destinosDe({ matriz, rubros = [], ordenes = [], lineasDeOrdenes = {} } = {}) {
  const porId = new Map((rubros || []).map(r => [String(r.id), r]));
  const partidas = partidaDeCadaRubro({ rubros, ordenes: (ordenes || []).filter(ordenCuenta), lineasDeOrdenes });
  // El rubro del control que corresponde a cada renglón que agregó una orden.
  const delBloque = new Map();
  const claveDelRubro = {};
  for (const [rubroId, { orden, linea }] of partidas) {
    if (claseDePartida(linea) === "nuevo") delBloque.set(`o${orden.id}-${linea.id}`, porId.get(String(rubroId)));
  }
  const filas = [
    ...(matriz?.capitulos || []).flatMap(c => c.filas.map(f => ({ f, deOrden: false, capitulo: c.nombre || "" }))),
    ...(matriz?.bloques || []).flatMap(b => b.filas.map(f => ({ f, deOrden: true,
      capitulo: [b.orden?.codigo, b.orden?.titulo].filter(Boolean).join(" · ") }))),
  ].filter(x => seMide(x.f));
  const destinos = filas.map(({ f, deOrden, capitulo }) => {
    const clave = claveDe(f);
    const r = deOrden ? delBloque.get(clave) || null : porId.get(clave) || null;
    if (r) claveDelRubro[String(r.id)] = clave;
    return {
      clave, numero: f.numero || "", descripcion: f.descripcion || "", unidad: f.unidad || "",
      cantidad: c4(f.vigente.cantidad), precio: n(f.precio),
      costo: n(r?.costo_unitario) > 0 ? n(r.costo_unitario) : null,
      rubroId: r?.id ?? null, deOrden, capitulo,
    };
  });
  const claves = new Set(destinos.map(d => d.clave));
  // Lo que una orden le sumó a un rubro del contrato va al renglón de ese rubro.
  for (const [rubroId, { linea }] of partidas) {
    if (claveDelRubro[String(rubroId)] != null || claseDePartida(linea) === "nuevo") continue;
    const delContrato = rubroDeLaPartida(linea, rubros);
    if (delContrato && claves.has(String(delContrato.id))) claveDelRubro[String(rubroId)] = String(delContrato.id);
  }
  return { destinos, claveDelRubro };
}

/**
 * Qué es cada renglón del papel, contra el presupuesto con órdenes.
 *
 * @param lineas    [{ descripcion, unidad, cantidad, costo, clave }]
 * @param destinos  los renglones que se miden (destinosDe)
 * @returns los mismos renglones con `destino`, `clase`, `monto` y lo que hay que mirar
 */
export function clasificar(lineas = [], destinos = []) {
  const porClave = new Map(destinos.map(d => [String(d.clave), d]));
  return lineas.map(l => {
    const cantidad = c4(l.cantidad), costo = c4(l.costo);
    const base = { ...l, cantidad, costo, monto: c2(cantidad * costo) };
    const d = l.clave != null ? porClave.get(String(l.clave)) || null : null;
    if (!d) return { ...base, clave: null, destino: null, clase: NUEVO };
    const igual = mismoPrecio({ costo, cantidad }, d.costo);
    return {
      ...base, destino: d,
      clase: igual === false ? OTRO_PRECIO : IGUAL,
      // Sin costo cargado no se pudo comparar el precio: se dice.
      sinCosto: d.costo == null,
      // El texto del papel no es el del rubro: conviene mirarlo antes de aplicar.
      textoDistinto: !mismoTexto(l.descripcion, d.descripcion),
    };
  });
}

// LO QUE EL PROVEEDOR COTIZÓ Y NO LIQUIDÓ, NO SE EJECUTÓ (Hernán, 8/12/2026).
//
// «Hay rubros que entraron a presupuesto desde una cotización del proveedor;
// en este caso hay rubros que no se ejecutaron, que deberían estar en 0 si
// comparás también con la cotización. En esta liquidación no se borran rubros
// no ejecutados.» Un rubro que nadie midió se liquida por lo vigente: los que
// el proveedor cotizó y no trae en su liquidación se seguían cobrando enteros.
//
// La liquidación sola no alcanza para saber cuáles son: un rubro que no viene
// puede no haberse hecho, o puede ser de otro proveedor. Lo dice la cotización
// de ese proveedor —lo que cotizó y no liquidó— o lo marca quien revisa. Cada
// uno queda guardado como un renglón más de la liquidación, igual al
// presupuesto y con cantidad cero: así anularla le devuelve al rubro lo que
// tenía, como a cualquier otro.
export const SIN_EJECUTAR = "sin_ejecutar";
export const esSinEjecutar = l => l?.clase === IGUAL && l?.nota === SIN_EJECUTAR;

/** Los renglones del presupuesto contra los que no va ningún renglón del papel. */
export function noVienen(clasificadas = [], destinos = []) {
  const usadas = new Set(clasificadas.filter(l => l.clave != null && l.clase !== NUEVO).map(l => String(l.clave)));
  return destinos.filter(d => !usadas.has(String(d.clave)));
}

/**
 * Los renglones del presupuesto que trae la cotización del proveedor, según
 * los rubros que NOVA le encontró a cada renglón al leerla.
 *
 * @param items          lo leído de la cotización: { rubro_id } o { rubros: [id] }
 * @param claveDelRubro  { [rubro.id]: clave } (destinosDe)
 * @returns Set de claves
 */
export function clavesDeLaCotizacion(items = [], claveDelRubro = {}) {
  const out = new Set();
  for (const it of items || []) {
    const ids = Array.isArray(it?.rubros) && it.rubros.length ? it.rubros : [it?.rubro_id];
    for (const id of ids) {
      const clave = id != null ? claveDelRubro[String(id)] : null;
      if (clave != null) out.add(String(clave));
    }
  }
  return out;
}

/**
 * QUÉ QUEDA MARCADO PARA IR A CERO: lo que quien revisa marcó a mano, y lo que
 * la cotización del proveedor trae y él no sacó. Se calcula cada vez, no se
 * guarda: si se cambia contra qué rubro va un renglón del papel, lo marcado se
 * acomoda solo, y lo que se sacó a mano no vuelve a marcarse.
 *
 * @param faltan          los que no vienen en la liquidación (noVienen)
 * @param aMano           { [clave]: true | false }: lo que se marcó o se sacó a mano
 * @param deLaCotizacion  Set de las claves que trae la cotización, si se la comparó
 * @returns { [clave]: true }
 */
export function marcadosPara(faltan = [], aMano = {}, deLaCotizacion = null) {
  const out = {};
  for (const d of faltan) {
    const k = String(d.clave);
    if (aMano[k] === true || (aMano[k] == null && !!deLaCotizacion?.has(k))) out[k] = true;
  }
  return out;
}

/**
 * Los renglones con que se guarda lo que no se ejecutó.
 *
 * @param marcados  { [clave]: true }
 * @param faltan    los que no vienen en la liquidación (noVienen)
 */
export function renglonesSinEjecutar(marcados = {}, faltan = []) {
  return faltan.filter(d => marcados[String(d.clave)]).map(d => ({
    descripcion: d.descripcion, unidad: d.unidad, cantidad: 0, costo: d.costo ?? 0, monto: 0,
    clave: String(d.clave), destino: d, clase: IGUAL, nota: SIN_EJECUTAR, sinCosto: d.costo == null, textoDistinto: false,
  }));
}

/**
 * El rubro del presupuesto que tiene el mismo precio que un renglón sin
 * emparejar, si es uno solo y todavía nadie va contra él: una pista para quien
 * revisa, no un emparejamiento. «Desmontaje de tomacorrientes» y «desmontar
 * tomas de corriente» no comparten una palabra, pero cuestan lo mismo.
 */
export function delMismoPrecio(linea, destinos = [], clasificadas = []) {
  if (!linea || linea.clase !== NUEVO || !(n(linea.costo) > 0)) return null;
  const usadas = new Set(clasificadas.filter(l => l.clave != null && l.clase !== NUEVO).map(l => String(l.clave)));
  const son = destinos.filter(d => !usadas.has(String(d.clave)) && unidadCompatible(linea.unidad, d.unidad)
    && mismoPrecio({ costo: linea.costo, cantidad: linea.cantidad }, d.costo) === true);
  return son.length === 1 ? son[0] : null;
}

/** Los rubros que una liquidación dejó en cero por no venir en ella. @returns { [clave]: proveedor } */
export function rubrosSinEjecutar(liquidaciones = []) {
  const out = {};
  for (const q of liquidaciones) {
    if (q.anulada) continue;
    for (const l of q.lineas || []) {
      if (esSinEjecutar(l) && l.estado === APLICADA && l.clave != null) out[String(l.clave)] = q.proveedor || "el proveedor";
    }
  }
  return out;
}

/**
 * Con qué porcentaje nace un renglón que entra como rubro nuevo: el de su
 * propio rubro, si es uno del contrato a otro precio (una puerta que se vendió
 * al costo no pasa a tener 20 %), o el de la liquidación.
 */
export const pctInicial = (linea, pctGeneral) => (linea?.clase === OTRO_PRECIO ? pctEntre(linea.destino?.costo, linea.destino?.precio) : null) ?? pctGeneral ?? null;

/** El porcentaje que vale para un renglón: el suyo o, sin él, el de la liquidación. */
export const pctDe = (linea, liquidacion) => (linea?.pct != null && linea.pct !== "" ? n(linea.pct) : n(liquidacion?.pct));

/**
 * Lo ejecutado que una liquidación le deja a cada rubro del contrato.
 *
 * Cuenta la cantidad de los renglones iguales ya aplicados y la de los de otro
 * precio que se anularon: ahí vale el rubro del contrato, por lo que liquidó
 * el proveedor. Sin ninguno de esos, el rubro queda como estaba antes de la
 * liquidación.
 *
 * EL RENGLÓN DE OTRO PRECIO QUE «SE CAMBIA» NO ESCRIBE NADA ACÁ. El rubro del
 * contrato deja de cobrarse, pero eso lo sabe la liquidación (rubrosCambiados)
 * y no una cantidad en cero: lo ejecutado lo leen también Diferencias y
 * Beneficios, y un cero ahí diría que el trabajo no se hizo —todo lo gastado
 * en ese rubro saldría como pérdida—.
 *
 * @param lineas   las de UNA liquidación, como están guardadas
 * @param anulada  la liquidación entera se anuló: todo vuelve a como estaba
 * @returns { [clave]: { cantidad: número, o null si queda sin medir; antes } }
 */
export function ejecutadoQueDeja(lineas = [], { anulada = false } = {}) {
  const porRubro = new Map();
  for (const l of lineas) {
    if (l.clave == null || l.clave === "" || l.clase === NUEVO) continue;
    const k = String(l.clave);
    if (!porRubro.has(k)) porRubro.set(k, []);
    porRubro.get(k).push(l);
  }
  const out = {};
  for (const [k, grupo] of porRubro) {
    const conAntes = grupo.find(l => l.ejecutado_antes != null);
    const antes = conAntes ? c4(conAntes.ejecutado_antes) : null;
    const suman = grupo.filter(l => (l.clase === IGUAL && l.estado === APLICADA) || (l.clase === OTRO_PRECIO && l.estado === ANULADA));
    if (anulada || !suman.length) { out[k] = { cantidad: antes, antes }; continue; }
    const delPapel = suman.reduce((t, l) => t + n(l.cantidad), 0);
    const seSuma = grupo.some(l => l.se_suma);
    out[k] = { cantidad: c4((seSuma ? n(antes) : 0) + delPapel), antes };
  }
  return out;
}

/**
 * Los rubros nuevos que dejaron las liquidaciones, como van en la matriz.
 *
 * @param liquidaciones  [{ id, proveedor, pct, anulada, lineas: [...] }]
 * @returns [{ id, numero, descripcion, unidad, cantidad, costo, pct, precio, total, estado, clase, ... }]
 */
/**
 * CÓMO SE NUMERAN LOS ADICIONALES: ADC.01, ADC.02… (Hernán, 9/12/2026: «los
 * adicionales que no diga L1, L2: deberían decir A1 o ADC.01»). No es ADIC-01
 * porque así se numeran los ítems de las órdenes de cambio, y en la misma
 * tabla serían dos cosas distintas con el mismo código.
 */
export const PREFIJO_DE_ADICIONAL = "ADC.";

export function rubrosDeLasLiquidaciones(liquidaciones = []) {
  const out = [];
  for (const q of liquidaciones) {
    if (q.anulada) continue;
    for (const l of q.lineas || []) {
      if (l.clase === IGUAL) continue;
      const pct = pctDe(l, q);
      const precio = precioAlCliente(l.costo_unitario, pct);
      out.push({
        id: l.id, liquidacionId: q.id, proveedor: q.proveedor || "", numero: `${PREFIJO_DE_ADICIONAL}${String(out.length + 1).padStart(2, "0")}`,
        descripcion: l.descripcion || "", unidad: l.unidad || "", cantidad: c4(l.cantidad),
        costo: c4(l.costo_unitario), pct, pctPropio: l.pct != null, precio, total: c2(c4(l.cantidad) * precio),
        estado: l.estado, clase: l.clase, clave: l.clave ?? null,
        decididoNombre: l.decidido_nombre || "", linea: l,
      });
    }
  }
  return out;
}

/** Cuánto suman los rubros nuevos: lo que ya se cobra y lo que espera una decisión. */
export function sumaDeNuevos(nuevos = []) {
  const de = estado => c2(nuevos.filter(x => x.estado === estado).reduce((t, x) => t + n(x.total), 0));
  return {
    seCobra: de(SE_COBRA), porDecidir: de(POR_DECIDIR),
    cuantosSeCobran: nuevos.filter(x => x.estado === SE_COBRA).length,
    cuantosPorDecidir: nuevos.filter(x => x.estado === POR_DECIDIR).length,
    cuantosAnulados: nuevos.filter(x => x.estado === ANULADA).length,
  };
}

/**
 * LOS RUBROS DEL CONTRATO QUE SE CAMBIARON POR UNO NUEVO.
 *
 * El proveedor liquidó ese trabajo a otro precio y se decidió cobrar el rubro
 * nuevo: el del contrato deja de cobrarse, para no cobrar dos veces lo mismo.
 * Si el mismo papel trae además una parte al precio del contrato (un renglón
 * igual, o uno de otro precio que se anuló), esa parte sí se cobra por el
 * rubro del contrato: `conCantidad`.
 *
 * @returns { [clave]: { numeros: ["ADC.01"], proveedor, conCantidad } }
 */
export function rubrosCambiados(liquidaciones = []) {
  const out = {};
  for (const x of rubrosDeLasLiquidaciones(liquidaciones)) {
    if (x.clase !== OTRO_PRECIO || x.estado !== SE_COBRA || x.clave == null) continue;
    const k = String(x.clave);
    if (!out[k]) out[k] = { numeros: [], proveedor: x.proveedor || "", conCantidad: false };
    out[k].numeros.push(x.numero);
  }
  for (const q of liquidaciones) {
    if (q.anulada) continue;
    for (const l of q.lineas || []) {
      const alContrato = (l.clase === IGUAL && l.estado === APLICADA) || (l.clase === OTRO_PRECIO && l.estado === ANULADA);
      if (alContrato && l.clave != null && out[String(l.clave)]) out[String(l.clave)].conCantidad = true;
    }
  }
  return out;
}

/** Los renglones del presupuesto que tienen uno de otro precio esperando decisión. @returns { [clave]: proveedor } */
export function rubrosEnDiscusion(liquidaciones = []) {
  const out = {};
  for (const q of liquidaciones) {
    if (q.anulada) continue;
    for (const l of q.lineas || []) {
      if (l.clase === OTRO_PRECIO && l.estado === POR_DECIDIR && l.clave != null) out[String(l.clave)] = q.proveedor || "el proveedor";
    }
  }
  return out;
}

/** Cómo quedó una liquidación, en números: para decirlo en una línea. */
export function resumenDe(liquidacion) {
  const l = liquidacion?.lineas || [];
  const cuenta = f => l.filter(f).length;
  return {
    // Los del papel; los rubros que quedaron en cero por no venir se cuentan aparte.
    renglones: cuenta(x => !esSinEjecutar(x)),
    aplicadas: cuenta(x => x.clase === IGUAL && x.estado === APLICADA && !esSinEjecutar(x)),
    sinEjecutar: cuenta(x => esSinEjecutar(x) && x.estado === APLICADA),
    porDecidir: cuenta(x => x.estado === POR_DECIDIR),
    seCobran: cuenta(x => x.estado === SE_COBRA),
    anuladas: cuenta(x => x.estado === ANULADA),
  };
}

/**
 * Lo que va a hacer la liquidación, antes de aplicarla: para mostrarlo.
 *
 * @param clasificadas  lo que devuelve clasificar
 * @param ejecutado     { [clave]: cantidad }: lo que ya está medido hoy
 * @param seSuma        { [clave]: true } donde la cantidad se suma a lo que había
 * @returns { porRubro: { [clave]: { antes, delPapel, queda, seSuma } }, iguales, otroPrecio, nuevos, totalDelPapel }
 */
export function loQueVaAHacer(clasificadas = [], ejecutado = {}, seSuma = {}) {
  const porRubro = {};
  for (const l of clasificadas) {
    if (l.clase !== IGUAL) continue;
    const k = String(l.clave);
    const antes = ejecutado[k] != null ? c4(ejecutado[k]) : null;
    const p = porRubro[k] || { antes, delPapel: 0, seSuma: !!seSuma[k] && antes != null };
    p.delPapel = c4(p.delPapel + n(l.cantidad));
    p.queda = c4((p.seSuma ? n(antes) : 0) + p.delPapel);
    porRubro[k] = p;
  }
  const de = clase => clasificadas.filter(l => l.clase === clase);
  return {
    porRubro,
    iguales: de(IGUAL).length, otroPrecio: de(OTRO_PRECIO).length, nuevos: de(NUEVO).length,
    totalDelPapel: c2(clasificadas.reduce((t, l) => t + n(l.monto), 0)),
  };
}
