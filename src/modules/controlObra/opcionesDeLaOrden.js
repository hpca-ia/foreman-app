// QUÉ SE PUEDE HACER CON UN RENGLÓN DE LA COTIZACIÓN, Y QUÉ LE CAMBIA AL CLIENTE.
//
// Hernán, 14/12/2026: «revisa todas las opciones: se puede mantener el rubro
// del contrato; un rubro nuevo reemplaza a otro, entonces se suma y la ODC
// resta el del contrato; puede ser un rubro completamente nuevo para ODC; solo
// actualizar cantidades».
//
// Son cuatro y SE ELIGEN UNA SOLA VEZ, al mirar lo que leyó NOVA. La pantalla
// que sigue es la orden ya armada, y para cambiar un renglón abre la misma
// tarjeta con las mismas cuatro. Antes volvía a preguntar lo mismo con otros
// nombres y siete botones: «primero sale un cuadro entendible y luego pasa a
// otro donde hay más opciones, que complica más» (Hernán, 14/12/2026).
//
// Cada una va con su plata, porque el mismo renglón —30 luces a $25 contra 10
// contratadas a $40— le cobra al cliente $800 más, $500 más o nada según cuál.
//
// Y ACÁ SE ARMA LA ORDEN. La tabla que se mira antes de apretar el botón y las
// partidas que se guardan salen de la misma función: no pueden decir distinto.

import { decisionesPara, vaALaOrden, recalcularContra } from "./cuentaDiferencias.js";
import { partidasParaOrden } from "./extraParaCobrar.js";
import { abrirReemplazos } from "./reemplazoEnLaOrden.js";
import { esBaja, abrirBaja } from "./bajasDelContrato.js";
import { unidadesDistintas, globalMultiplicado } from "./desconfiarDeNova.js";
import { loAprobado, precioFirmado } from "./rubrosVigentes.js";
import { rubrosDe } from "./variosRubros.js";

const n = v => Number(v) || 0;
const c2 = v => Math.round(n(v) * 100) / 100;
const c4 = v => Math.round(n(v) * 10000) / 10000;

export const OPCIONES = {
  mantiene: "Se mantiene el rubro del contrato",
  reemplaza: "Reemplaza al rubro del contrato",
  nuevo: "Es un rubro nuevo",
  cantidad: "Solo actualizar la cantidad",
};

/** ¿El papel y el rubro miden cosas distintas? Ahí la cantidad no se compara. */
export const midenDistinto = (papel, rubro) => !!rubro && (unidadesDistintas(papel, rubro) || globalMultiplicado(papel, rubro));

/** Lo que cuesta, con su porcentaje: el mismo redondeo con que sale en la orden. */
function aPrecioDeVenta(monto, cantidad, pct) {
  const unitario = c2(c4(n(monto) / cantidad) * (1 + n(pct) / 100));
  return { unitario, total: c2(unitario * cantidad) };
}

/**
 * Las opciones de un renglón, cada una con lo que le cambia al cliente.
 *
 * @param papel   { cantidad, unidad, monto, precio } de la cotización, sin IVA.
 *                `precio`: el unitario al cliente puesto a mano, si lo hay
 * @param rubros  contra los que se comparó, con lo vigente (contratoVigente)
 * @param pct     lo que se le suma al costo de lo que no tiene precio firmado
 * @returns [{ id, label, alCliente, ... }] — sin IVA. `alCliente` en positivo
 *   es lo que paga de más; en negativo, lo que se le descuenta; null si
 *   todavía no se sabe. Los demás números son para poder explicarlo.
 */
export function opcionesPara(papel, rubros = [], { pct = 0 } = {}) {
  const cantidad = n(papel?.cantidad) || 1, cuesta = c2(papel?.monto);
  const venta = n(papel?.precio) > 0 ? { unitario: n(papel.precio), total: c2(n(papel.precio) * cantidad) }
    : aPrecioDeVenta(cuesta, cantidad, pct);
  const suyos = (rubros || []).filter(Boolean);
  const aprobados = suyos.map(loAprobado);
  const opcion = (id, resto) => ({ id, label: OPCIONES[id], cuesta, ...resto });
  const nuevo = opcion("nuevo", { alCliente: venta.total, cantidad, unitario: venta.unitario });

  if (!suyos.length) {
    return [
      { ...opcion("mantiene", { alCliente: 0 }), label: "Lo pagamos nosotros" },
      // Falta decir a cuál: se elige en el presupuesto, al costado.
      { ...opcion("reemplaza", { alCliente: null, faltaElRubro: true }), label: "Reemplaza a un rubro del contrato" },
      nuevo,
    ];
  }

  const sePuedeRestar = aprobados.every(a => a && a.cantidad > 0);
  const vendido = c2(aprobados.reduce((t, a) => t + n(a?.total), 0));
  const uno = suyos.length === 1 ? aprobados[0] : null;
  const comparables = !!uno && uno.cantidad > 0 && !midenDistinto(papel, suyos[0]);
  const distinta = comparables && Math.abs(cantidad - uno.cantidad) > uno.cantidad * 0.001;
  const cambio = distinta ? c2(cantidad - uno.cantidad) : 0;

  // SE MANTIENE: si la cotización trae menos, cubre una parte y el resto se le
  // compra a otro; medirla contra el rubro entero inventaría una ganancia.
  const cubre = cambio < 0 ? c2(uno.unitario * cantidad) : vendido;
  return [
    opcion("mantiene", { alCliente: 0, vendido: cubre, queda: c2(cubre - cuesta),
      ...(cambio < 0 ? { faltan: -cambio, cantidad, contratadas: uno.cantidad } : {}) }),
    ...(sePuedeRestar ? [opcion("reemplaza", { alCliente: c2(venta.total - vendido), entra: venta.total, sale: vendido })] : []),
    nuevo,
    ...(distinta ? [opcion("cantidad", { alCliente: c2(cambio * uno.unitario), cambio, unitario: uno.unitario,
      // Lo de más se cobra al precio firmado: si cuesta más que eso, se pierde.
      pierde: cambio > 0 && cuesta / cantidad > uno.unitario + 0.01 ? c2((cuesta / cantidad - uno.unitario) * cambio) : 0 })] : []),
  ];
}

/** Misma cantidad y mismo precio que lo aprobado: ahí no hay nada que decidir. */
export function noHayDiferencia(papel, rubros = []) {
  const suyos = (rubros || []).filter(Boolean);
  if (!suyos.length) return false;
  if (suyos.length > 1) return Math.abs(n(papel?.monto) - suyos.reduce((t, r) => t + n(loAprobado(r)?.total), 0)) <= 0.01;
  return !midenDistinto(papel, suyos[0])
    && !recalcularContra({ cantidad_papel: papel?.cantidad, monto_papel: papel?.monto }, suyos[0], precioFirmado(suyos[0]));
}

/** El renglón del papel de una diferencia guardada, como lo espera la tarjeta. null si no se guardó. */
export function papelDeLaLinea(l) {
  if (!l || (l.monto_papel == null && l.hallazgo !== "nuevo")) return null;
  return {
    descripcion: String(l.texto_papel || l.descripcion || "").trim(), unidad: String(l.unidad_papel || "").trim() || l.unidad || "",
    cantidad: n(l.cantidad_papel ?? l.cantidad) || 1, monto: c2(l.monto_papel ?? l.monto),
    precio: n(l.precio_unitario) > 0 ? n(l.precio_unitario) : null, opcion: opcionDeLaLinea(l),
  };
}

/** Cuál de las cuatro es lo que quedó guardado. null: sin decidir, o una respuesta al proveedor. */
export function opcionDeLaLinea(l) {
  if (l?.decision === "reemplaza") return "reemplaza";
  if (l?.decision === "nuestro" || l?.decision === "eficiencia") return "mantiene";
  if (l?.decision !== "cobrar") return null;
  return l.hallazgo === "nuevo" ? "nuevo" : l.hallazgo === "mas_cantidad" || l.hallazgo === "menos_cantidad" ? "cantidad" : null;
}

/** La decisión que se guarda al elegir una opción, o null si con ese hallazgo no tiene sentido. */
export function decisionDe(opcion, hallazgo) {
  const d = opcion === "mantiene" ? (hallazgo === "bajo_precio" ? "eficiencia" : "nuestro")
    : opcion === "reemplaza" ? "reemplaza" : opcion === "nuevo" || opcion === "cantidad" ? "cobrar" : null;
  if (opcion === "nuevo" && hallazgo !== "nuevo") return null;
  return d && decisionesPara(hallazgo).includes(d) ? d : null;
}

/** El renglón como se va a comparar: «es un rubro nuevo» no va contra ninguno. */
export const segunLaOpcion = item => (item?.opcion === "nuevo" ? { ...item, rubro_id: null, rubros: null } : item);

/**
 * OTRA ORDEN MOVIÓ ESE RUBRO DESPUÉS DE LEER LA COTIZACIÓN.
 *
 * La diferencia guardada se midió contra lo que había ese día. No se cambia
 * sola: la cotización puede ser más vieja que la orden, y entonces la que vale
 * es la orden. Se dicen los dos números y lo decide una persona.
 *
 * @returns null si sigue igual, o { hoy } — `hoy` es lo que daría contra lo
 *   vigente (null: ya no hay diferencia)
 */
export function cambioDesdeQueSeLeyo(linea, rubro) {
  if (!linea || linea.orden_cambio_id || linea.hallazgo === "nuevo" || linea.monto_papel == null || esBaja(linea)) return null;
  if (!rubro?._movido || rubrosDe(linea).length > 1) return null;
  const hoy = recalcularContra(linea, rubro, precioFirmado(rubro));
  if (hoy && hoy.hallazgo === linea.hallazgo && Math.abs(n(hoy.cantidad) - n(linea.cantidad)) <= 0.01) return null;
  return { hoy };
}

/** Una línea guardada, como la espera el armador de partidas. */
function comoPartida(l, rubros) {
  const rubro = rubros.find(r => Number(r.id) === Number(l.obra_rubro_id)) || null;
  const cant = n(l.cantidad) || 1;
  // EL PRECIO, EN ORDEN: el que firmó el cliente si el rubro está contratado;
  // si no, el que se eligió a mano o se tomó de un rubro parecido; y recién si
  // no hay ninguno, costo más el porcentaje. El del contrato solo vale para la
  // cantidad: una diferencia de precio no se cobra al precio que no alcanzó.
  const dePrecio = l.hallazgo === "subio_precio" || l.hallazgo === "bajo_precio";
  const aMano = n(l.precio_unitario) > 0 ? n(l.precio_unitario) : null;
  return {
    descripcion: l.descripcion, unidad: l.unidad || "u", cantidad: cant,
    costo: n(l.monto),
    // Sin monto no se sabe cuánto cuesta —el rubro que sale sin costo—, y no es cero.
    costoUnitario: l.monto == null ? null : c4(n(l.monto) / cant),
    precioUnitario: dePrecio ? null : (rubro ? precioFirmado(rubro) : null) ?? aMano,
    rubro_id: l.obra_rubro_id || null,
    hallazgo: l.hallazgo,
    rubro_codigo: rubro ? String(rubro.numero ?? rubro.codigo ?? "") : "",
    ...(l.hallazgo === "menos_cantidad" ? { quita: true } : {}),
  };
}

/**
 * LA PRÓXIMA ORDEN, ANTES DE CREARLA: sus partidas, y cada una al lado de lo
 * que está aprobado hoy.
 *
 * @returns { elegidas, van, sinArmar, partidas, filas, suma, resta, neto }
 *   `filas`: una por partida, en el mismo orden: { partida, antes, cambio,
 *   queda } con { cantidad, unitario, total }. Lo nuevo no tiene `antes`. En
 *   un reemplazo, la que entra dice `enLugarDe` qué y la que sale `loReemplaza`.
 *   `delPresupuesto`: la eligió una persona, la cotización no la trae.
 *   `deLinea` es el renglón del análisis del que salió: ahí se cambia.
 */
export function laProximaOrden(lineas = [], { rubros = [], pct = 0 } = {}) {
  const elegidas = lineas.filter(l => vaALaOrden(l) && !l.orden_cambio_id);
  // Lo que no se va a instalar (bajasDelContrato.js): sale de lo que queda hoy.
  const bajas = new Map(elegidas.filter(esBaja).map(l => [l.id, abrirBaja(l, rubros)]));
  const { lineas: van, sinArmar: sinAbrir } = abrirReemplazos(elegidas.filter(l => !bajas.has(l.id) || bajas.get(l.id))
    .map(l => bajas.get(l.id) || l), { rubros });
  const sinArmar = [...sinAbrir, ...elegidas.filter(l => bajas.has(l.id) && !bajas.get(l.id))];
  // Primero lo que suma y después lo que resta, como las numera la orden.
  const suman = van.filter(l => l.hallazgo !== "menos_cantidad"), restan = van.filter(l => l.hallazgo === "menos_cantidad");
  const partidas = partidasParaOrden({
    todo: suman.map(l => comoPartida(l, rubros)), menos: restan.map(l => comoPartida(l, rubros)),
  }, pct);
  const deDonde = [...suman, ...restan];
  const reemplazo = i => {
    const l = deDonde.length === partidas.length ? deDonde[i] : null;
    return { deLinea: l?.deLinea ?? l?.id ?? null, ...(l?.enLugarDe ? { enLugarDe: l.enLugarDe } : {}), ...(l?.loReemplaza ? { loReemplaza: l.loReemplaza } : {}),
      ...(l?.delPresupuesto ? { delPresupuesto: true } : {}) };
  };
  // Dos partidas sobre el mismo rubro parten una de donde lo dejó la otra.
  const quedo = new Map();
  const filas = partidas.map((partida, i) => {
    const signo = partida.tipo === "quita" ? -1 : 1;
    const unitario = n(partida.precio_unitario);
    const cambio = { cantidad: c4(signo * n(partida.cantidad)), unitario, total: c2(signo * n(partida.cantidad) * unitario) };
    const id = partida.clase === "nuevo" ? null : Number(partida.obra_rubro_id) || null;
    const rubro = id ? rubros.find(r => Number(r.id) === id) : null;
    const hoy = rubro ? loAprobado(rubro) : null;
    if (!hoy) return { partida, rubro: null, antes: null, cambio, queda: null, ...reemplazo(i) };
    const antes = { ...hoy, cantidad: quedo.get(id) ?? hoy.cantidad };
    antes.total = c2(antes.cantidad * antes.unitario);
    const cantidad = c4(antes.cantidad + cambio.cantidad);
    quedo.set(id, cantidad);
    return { partida, rubro, antes, cambio, queda: { cantidad, unitario, total: c2(antes.total + cambio.total) }, ...reemplazo(i) };
  });
  const de = signo => c2(filas.filter(f => f.cambio.total * signo > 0).reduce((t, f) => t + Math.abs(f.cambio.total), 0));
  const suma = de(1), resta = de(-1);
  return { elegidas, van, sinArmar, partidas, filas, suma, resta, neto: c2(suma - resta) };
}

/** Los cuatro grupos en que se lee la orden antes de crearla. */
export const GRUPOS_DE_LA_ORDEN = [
  ["nuevo", "Se agrega", "no está en el contrato"],
  ["sube", "Sube la cantidad", "al precio del contrato"],
  ["reemplaza", "Se reemplaza", "entra uno y sale el otro"],
  ["baja", "Baja o sale del contrato", "se le descuenta al cliente"],
];

/**
 * Las filas de la próxima orden, por lo que pasa con cada una y con su plata.
 *
 * @returns [{ id, titulo, dice, filas, total }] — solo los que tienen algo
 */
export function porLoQuePasa(filas = []) {
  const de = f => (f.enLugarDe || f.loReemplaza ? "reemplaza" : !f.rubro ? "nuevo" : f.cambio.cantidad > 0 ? "sube" : "baja");
  return GRUPOS_DE_LA_ORDEN.map(([id, titulo, dice]) => {
    const suyas = filas.filter(f => de(f) === id);
    return { id, titulo, dice, filas: suyas, total: c2(suyas.reduce((t, f) => t + f.cambio.total, 0)) };
  }).filter(g => g.filas.length);
}
