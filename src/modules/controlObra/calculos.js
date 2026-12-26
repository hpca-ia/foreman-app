// Núcleo de cálculo del Control de Obra.
//
// Todo se deriva del libro de facturas — no se guardan acumulados.
// En el Excel el "acumulado anterior" se copia a mano en cada planilla,
// que es de donde salen los descuadres; acá siempre se recalcula.
//
//   A          = total_base del rubro (presupuesto)
//   anterior   = Σ asignaciones de planillas con numero < N
//   periodo    = Σ asignaciones de la planilla N
//   acumulado  = anterior + periodo
//   saldo      = A - acumulado
//   pct        = acumulado / A
//
// Capítulo y actividad son dos vistas paralelas de los mismos rubros: el
// capítulo es cómo se contrató, la actividad cómo se ejecuta, y una actividad
// puede cruzar capítulos. El total es idéntico, solo cambia el orden.
//
// Las planillas se cargan por actividad, así que la plata entra a un nivel
// más alto que el rubro. Para que la vista por capítulos siga cuadrando, lo
// asignado a una actividad se reparte entre sus rubros a prorrata del
// presupuesto de cada uno. Eso hace que el número por actividad sea exacto y
// el de rubro estimado — salvo que la factura se haya asignado al rubro
// directamente, que también se permite.

import { esNotaDeCredito, creditoDisponible } from "./cuentasProveedor.js";
import { esACuenta } from "../compras/anticipos.js";

const n = v => Number(v) || 0;

export function fmt(v) {
  return n(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * ¿Este rubro puede recibir gasto?
 *
 * LO QUE UNA ORDEN DE CAMBIO QUITA, NO. Una orden borra algo del presupuesto y
 * agrega otra cosa: lo que borra entra a su agrupación como un renglón en
 * NEGATIVO —«(–) PISO DE MICROCEMENTO»— para que el total de la orden cuadre.
 * Ese renglón no es obra por hacer: es obra que ya no se hace. El gasto va al
 * rubro que sigue en el presupuesto original y a los rubros nuevos de la
 * orden; nunca al negativo.
 *
 * Pasaba al repartir el gasto de una agrupación a prorrata de lo que pesa cada
 * rubro: el negativo pesaba en negativo, se llevaba una parte en negativo, y
 * los demás recibían de más para compensar. En la agrupación de la OC-01 del
 * Aeropuerto, cada dólar asignado a la agrupación le cargaba $3,25 a los rubros
 * nuevos y le restaba $2,25 al quitado: el picado de masillado salía al 148%.
 *
 * Tampoco el rubro que una orden tachó entero (`anulado_por_oc`), ni —en el
 * control del gasto— el original que una orden quitó entero ni el negativo que
 * se cancela con él (presupuestoParaGastar.js).
 */
export const recibeGasto = r => !!r && !r.anulado_por_oc && !(n(r.total_base) < 0) && !r._cancela && !r._anuladoPor;

/** Reparte un monto entre rubros a prorrata de su presupuesto, exacto al
 *  centavo: el sobrante de redondeo va a los rubros más grandes, uno a uno. */
export function repartirProporcional(monto, rubros) {
  if (!rubros.length) return [];
  const centavos = Math.round(n(monto) * 100);
  const base = rubros.reduce((s, r) => s + n(r.total_base), 0);
  const partes = base > 0
    ? rubros.map(r => Math.floor(centavos * n(r.total_base) / base))
    : rubros.map(() => Math.floor(centavos / rubros.length));
  let resto = centavos - partes.reduce((a, b) => a + b, 0);
  const mayoresPrimero = rubros.map((_, i) => i).sort((a, b) => n(rubros[b].total_base) - n(rubros[a].total_base));
  for (let k = 0; k < resto; k++) partes[mayoresPrimero[k % mayoresPrimero.length]] += 1;
  return partes.map(c => c / 100);
}

/**
 * @param rubros        filas de obra_rubros
 * @param facturas      filas de obra_facturas (de toda la obra)
 * @param asignaciones  filas de obra_asignaciones; cada una apunta a un rubro
 *                      (monto exacto) o a una actividad (se reparte)
 * @param planillaNumero número de la planilla en curso; null = acumulado total
 */
export function calcularControl({ rubros = [], facturas = [], asignaciones = [], pagos = [], planillaNumero = null }) {
  const planillaDeFactura = {};
  facturas.forEach(f => { planillaDeFactura[f.id] = f._planillaNumero ?? null; });

  // UN ANTICIPO A PROVEEDOR NO ES OBRA HECHA.
  //
  // Cuando se le paga a un proveedor para que arranque una fabricación o una
  // importación, esa plata sale de la caja —y la caja lo cuenta bien— pero el
  // material no llegó y nadie lo instaló. Contarlo como invertido deja la obra
  // más adelantada de lo que está y el saldo contra el presupuesto más chico
  // de lo que es: en una obra con ventanería o equipos importados, decenas de
  // miles de diferencia, justo en el renglón que uno mira para decidir si
  // puede comprometer algo más.
  //
  // EL ANTICIPO ES GASTO: LA PLATA SALIÓ DE LA CAJA.
  //
  // Se le entregaron $5.000 al proveedor. Ese dinero no está más, y el rubro al
  // que se lo asignó tiene que mostrarlo: es lo que de verdad se lleva gastado
  // de ese rubro, y es el número con el que se decide si queda plata para
  // comprometer algo más.
  //
  // Antes se contaba aparte, con el argumento de que el material anticipado
  // todavía no llegó y contarlo dejaba la obra más adelantada de lo que está.
  // Eso mira el avance de OBRA; el control de presupuesto mira la PLATA, y la
  // plata salió. Las dos preguntas existen —cuánta obra hay hecha y cuánto se
  // lleva gastado— y el avance de obra tiene su propia columna, que sale de lo
  // que cada rubro dice que tiene ejecutado y no de las facturas.
  //
  // CUANDO LLEGA LA FACTURA, MANDA LA FACTURA. El anticipo se liquida contra
  // ella —`facturada_con_id`— y deja de contar por su cuenta: si contaran los
  // dos, el gasto estaría dos veces. El documento se planilla en el período en
  // que se ejecutó, que es cuando el papel existe.
  const liquidado = new Set(facturas
    .filter(f => f.clase === "anticipo" && f.facturada_con_id)
    .map(f => f.id));
  let anticipado = 0;
  const sinLiquidar = new Set(facturas
    .filter(f => f.clase === "anticipo" && !f.facturada_con_id)
    .map(f => f.id));

  // INVERTIDO ES LA PLATA QUE SE PUSO, NO EL PAPEL QUE SE EMITIÓ.
  //
  // Una factura de diez mil de la que se anticiparon dos mil puso DOS MIL en
  // la obra. Los ocho mil que faltan son un saldo por pagar: son deuda con el
  // proveedor, y van a ser obra cuando se paguen, pero hoy no lo son.
  // Contarlos como invertido infla el acumulado de la planilla, achica el
  // saldo contra el presupuesto y sube el avance económico, los tres en el
  // mismo sentido y los tres de más.
  //
  // Cada asignación se cuenta en la MISMA proporción en que su factura está
  // pagada: si de los diez mil se pagaron dos, cada rubro de esa factura entra
  // al 20%. Es la única forma que reparte bien cuando una factura se repartió
  // entre varios rubros.
  //
  // SI LA OBRA NO LLEVA PAGOS —ninguno cargado— se cuenta por facturas, como
  // antes. Decir que no se invirtió nada sería mentir al revés y dejaría el
  // control en cero el día que más se lo mira.
  const pagadoDe = new Map();
  pagos.forEach(p => pagadoDe.set(Number(p.factura_id), (pagadoDe.get(Number(p.factura_id)) || 0) + n(p.monto)));
  const seLlevanPagos = pagos.length > 0;
  const proporcion = new Map();
  facturas.forEach(f => {
    const total = n(f.total);
    // UNA NOTA DE CRÉDITO NO ESPERA NINGÚN PAGO: YA PASÓ.
    //
    // Devolvimos el material. No hay plata por salir —al revés, tenemos un
    // vale a favor— y el rubro deja de cargar ese gasto en el momento, no el
    // día que alguien le registre un pago que nunca va a existir.
    //
    // Midiéndola como a una factura, su proporción pagada daba cero: la baja
    // del gasto no llegaba nunca al rubro, y encima los $105,06 aparecían en
    // el aviso de "asignados a rubros que todavía no se pagaron", que es
    // exactamente al revés de lo que son.
    if (esNotaDeCredito(f.clase) || total < 0) { proporcion.set(f.id, 1); return; }
    if (!seLlevanPagos || !total) { proporcion.set(f.id, 1); return; }
    proporcion.set(f.id, Math.min(1, (pagadoDe.get(Number(f.id)) || 0) / total));
  });
  const puesto = a => n(a.monto) * (proporcion.has(a.factura_id) ? proporcion.get(a.factura_id) : 1);
  // Lo asignado que todavía no se pagó: deuda con proveedores repartida por
  // rubro. Es lo que va a entrar al control cuando se pague.
  let porPagar = 0;

  const porRubro = {};
  rubros.forEach(r => {
    porRubro[r.id] = { anterior: 0, periodo: 0, acumulado: 0, saldo: n(r.total_base), pct: 0, estimado: false };
  });

  // Entre quiénes se reparte lo asignado a una agrupación: sus rubros que
  // pueden recibir gasto. Lo que una orden quitó no entra al reparto.
  const rubrosDe = new Map();
  rubros.forEach(r => {
    if (r.actividad_id == null || !recibeGasto(r)) return;
    if (!rubrosDe.has(r.actividad_id)) rubrosDe.set(r.actividad_id, []);
    rubrosDe.get(r.actividad_id).push(r);
  });

  // Plata asignada a una agrupación sin rubros. Antes se perdía en un total
  // suelto; ahora se guarda por agrupación, porque las agrupaciones extras
  // —salarios, oficina, logística— no tienen rubros NUNCA y es justamente
  // donde vive ese gasto.
  let sinRepartir = 0;
  const porActividad = {};
  // Lo cargado a un capítulo entero. No cuelga de ningún rubro a propósito.
  const porCapitulo = {};
  // Lo gastado en partidas de órdenes de cambio que esperan su aprobación (236).
  const porLinea = {};

  // LA PLATA QUE NO ENTRA A NINGÚN TOTAL.
  //
  // Una factura sin planilla se saltea —no hay corte al cual sumarla— y hasta
  // acá eso pasaba en silencio: el gasto existía, se veía en el libro de
  // facturas, y en el control valía cero. Un control que pierde plata sin
  // avisar es peor que no tener control, porque igual se decide con él.
  // Se cuenta aparte y la tabla lo grita.
  let fueraDePlanilla = 0, facturasFueraDePlanilla = new Set();

  asignaciones.forEach(a => {
    // Un anticipo YA LIQUIDADO no cuenta por su cuenta: cuenta su factura.
    if (liquidado.has(a.factura_id)) return;
    if (sinLiquidar.has(a.factura_id)) anticipado += n(a.monto);
    const num = planillaDeFactura[a.factura_id];
    if (num == null) {
      fueraDePlanilla += n(a.monto);
      facturasFueraDePlanilla.add(a.factura_id);
      return;
    }
    const campo = planillaNumero == null || num < planillaNumero ? "anterior"
      : num === planillaNumero ? "periodo"
      : null;                                      // planillas posteriores no cuentan
    if (!campo) return;

    // Lo que esta asignación puso de verdad en la obra, y lo que todavía debe.
    const monto = puesto(a);
    porPagar += n(a.monto) - monto;

    // EN UNA ORDEN DE CAMBIO QUE TODAVÍA NO SE APROBÓ (migración 236): tiene
    // su partida y no tiene rubro. Va aparte, al bloque ámbar del control, y no
    // suma a ningún rubro, ni al total, ni a la utilidad hasta que se apruebe.
    // Ese día la base le pone su rubro y entra por el camino de siempre.
    if (a.obra_rubro_id == null && a.obra_actividad_id == null && a.orden_cambio_linea_id != null) {
      const k = Number(a.orden_cambio_linea_id);
      if (!porLinea[k]) porLinea[k] = { anterior: 0, periodo: 0 };
      porLinea[k][campo] += monto;
      return;
    }

    if (a.obra_rubro_id != null) {
      const acc = porRubro[a.obra_rubro_id];
      if (acc) acc[campo] += monto;
      return;
    }

    // AL CAPÍTULO ENTERO, sin repartir.
    //
    // La factura de $4.000 del maestro albañil no es "$180 de mampostería,
    // $310 de enlucido y $94 de mochetas": es $4.000 de albañilería.
    // Prorratearla inventa una precisión que no existe, y después alguien mira
    // el avance de un rubro y ese número no significa nada.
    //
    // Acá la plata suma al capítulo y los rubros quedan en cero, que es la
    // verdad: no se sabe cuánto fue de cada uno. Un cero honesto vale más que
    // un reparto inventado.
    if (a.capitulo) {
      if (!porCapitulo[a.capitulo]) porCapitulo[a.capitulo] = { anterior: 0, periodo: 0 };
      porCapitulo[a.capitulo][campo] += monto;
      return;
    }
    const destino = rubrosDe.get(a.obra_actividad_id) || [];
    if (!destino.length) {
      const id = a.obra_actividad_id;
      if (id != null) {
        if (!porActividad[id]) porActividad[id] = { anterior: 0, periodo: 0 };
        porActividad[id][campo] += monto;
      }
      sinRepartir += monto;
      return;
    }
    // Con un solo rubro no hay nada que repartir: el monto es exacto.
    const reparte = destino.length > 1;
    repartirProporcional(monto, destino).forEach((parte, i) => {
      const acc = porRubro[destino[i].id];
      acc[campo] += parte;
      if (reparte) acc.estimado = true;
    });
  });

  rubros.forEach(r => {
    const acc = porRubro[r.id];
    const base = n(r.total_base);
    acc.acumulado = acc.anterior + acc.periodo;
    acc.saldo = base - acc.acumulado;
    acc.pct = base > 0 ? acc.acumulado / base : 0;
  });

  porRubro._porCapitulo = porCapitulo;
  porRubro._sinRepartir = sinRepartir;
  porRubro._porActividad = porActividad;
  porRubro._porLineaDeOrden = porLinea;
  porRubro._fueraDePlanilla = fueraDePlanilla;
  porRubro._facturasFueraDePlanilla = facturasFueraDePlanilla.size;
  // Lo anticipado a proveedores que todavía espera su factura. Ya está contado
  // como gasto —la plata salió de la caja— y se dice aparte por otra razón: es
  // lo que falta documentar. Un anticipo sin su comprobante es un gasto que no
  // se puede justificar, y eso hay que verlo antes de que pasen tres meses.
  porRubro._anticipado = Math.round(anticipado * 100) / 100;
  // Lo asignado a rubros que todavía no se pagó: deuda con proveedores que va
  // a entrar al control cuando se pague. No es saldo de presupuesto.
  porRubro._porPagar = Math.round(porPagar * 100) / 100;
  porRubro._seLlevanPagos = seLlevanPagos;
  return porRubro;
}

/**
 * Agrupa los rubros para una de las dos vistas. Son paralelas, no anidadas:
 * los mismos rubros ordenados de otra forma, con el mismo total.
 *
 * @param modo        "capitulo" | "actividad"
 * @param actividades filas de obra_actividades (solo para modo actividad)
 */
const SIN_CAPITULO = "SIN CAPÍTULO";
const FUERA_DE_PRESUPUESTO = "GASTOS SIN PRESUPUESTO";
const SIN_ACTIVIDAD = "SIN AGRUPAR";

/**
 * Lo COMPROMETIDO: lo que pidieron gastar y todavía no es gasto.
 *
 * Una solicitud de compra aprobada —o esperando aprobación— ya es plata
 * hablada contra un capítulo, aunque no haya factura. Verla recién cuando la
 * factura entra es enterarse un mes tarde de que el capítulo se pasó.
 *
 * Se cuenta mientras la solicitud está viva y sin factura. Cuando se compra y
 * la factura entra a Control de Obra, ese monto deja de estar comprometido
 * porque ya está invertido: contarlo dos veces inflaría el capítulo.
 */
// LOS TRES CAJONES, Y NO SE PISAN NUNCA.
//
// La misma plata no puede estar en dos columnas: si está comprometida y además
// planillada, el control la cuenta dos veces y el avance miente. Hasta acá eso
// se evitaba enganchando el pedido a su factura —`factura_id`—, y dependía de
// que quien carga la factura se acordara de elegir el pedido. Una regla que
// depende de que alguien se acuerde no es una regla.
//
// Ahora los separa el ESTADO, que es excluyente por construcción:
//
//   COMPROMETIDO   lo pedido y lo aprobado — todavía no se compró.
//   COMPRADO       ya se compró y la factura no llegó al control. No es
//                  comprometido: la plata ya salió. No es planillado: no hay
//                  documento. Es su propio cajón, y tiene que verse, porque es
//                  gasto real que no está en ningún total.
//   PLANILLADO     tiene factura en el control. Vive en las columnas de
//                  invertido, por su asignación.
//
// En el momento en que Johanna marca una compra como comprada, sale del
// comprometido sola. No hace falta que nadie enganche nada para que el número
// deje de estar duplicado: engancharlo mejora el dato —trae el rubro y la
// factura—, pero ya no es lo que evita contar dos veces.
const VIVAS = ["pendiente_aprobacion", "aprobada"];

// Comprado y sin factura en el control: el hueco entre que sale la plata y
// llega el papel. Dura días o semanas, y es donde se pierde el gasto si nadie
// lo mira.
const COMPRADAS = ["comprada", "recibida"];

// Lo pedido y todavía sin aprobar es más blando que lo aprobado: se muestra
// aparte para que el número grande no mezcle dos cosas distintas.
const BLANDAS = ["pendiente_aprobacion"];

// LO DEVUELTO no es plata de la obra: es una tarea de quien lo pidió. Vive en
// Compras y no en el control. Se cuenta solo para poder decir que existe.
const DEVUELTAS = ["requiere_info"];

export function comprometidoPorGrupo(solicitudes = [], rubros = [], adjuntos = [], facturas = []) {
  // Los documentos del control, para ver si el de una orden comprada es «a
  // cuenta» (un anticipo o la proforma pagada): lo que le falta a esa orden no
  // está en ningún documento todavía (Hernán, 26/12/2026).
  const docDe = new Map((facturas || []).map(f => [Number(f.id), f]));
  const capituloDeRubro = new Map(rubros.map(r => [r.id, r.capitulo || SIN_CAPITULO]));
  const actividadDeRubro = new Map(rubros.map(r => [r.id, r.actividad_id ?? null]));
  const porCapitulo = {}, porActividad = {}, porRubro = {};
  // De dónde sale cada peso. Sin esto, un comprometido que no cae en ninguna
  // fila aparece solo en el total y no hay manera de averiguar de qué pedido
  // vino: el número queda ahí, sin explicación y sin forma de bajarlo.
  const detalle = [];
  let total = 0;
  const rubroDe = new Map(rubros.map(r => [r.id, r]));
  let devuelto = 0, devueltas = 0;
  let comprado = 0, compradas = 0;
  const detalleDevueltas = [], detalleComprado = [];
  solicitudes.forEach(s => {
    if (DEVUELTAS.includes(s.estado) && !s.factura_id) {
      const m = montoDeSolicitud(s, adjuntos).monto;
      devuelto += m;
      devueltas += 1;
      detalleDevueltas.push({ id: s.id, monto: m, descripcion: s.descripcion || "", estado: s.estado });
    }
    // Comprado y sin factura: su propio cajón. Con factura ya es planillado y
    // no se cuenta acá, que es lo que evita el doble conteo.
    if (COMPRADAS.includes(s.estado)) {
      const m = loQueFaltaDeLaComprada(s, adjuntos, docDe);
      if (m > 0 || !s.factura_id) {
        comprado += m;
        compradas += 1;
        detalleComprado.push({ id: s.id, monto: m, descripcion: s.descripcion || "", estado: s.estado,
          ...(s.factura_id ? { faltaDeLaOrden: true, documento: n(docDe.get(Number(s.factura_id))?.total) } : {}) });
      }
    }
    if (!VIVAS.includes(s.estado) || s.factura_id) return;
    // UNA ORDEN CONTRA UNA ORDEN DE CAMBIO POR APROBAR (Hernán, 23/12/2026;
    // migración 238) no compromete ningún rubro todavía: como sus gastos, no
    // suma al control hasta que se apruebe. Ese día la base le pone el rubro y
    // desde ahí cuenta como cualquier otra.
    // (Y lo que no tiene rubro de una orden partida por renglones, si la orden va ahí.)
    if (!s.obra_rubro_id && !s.obra_actividad_id && s.orden_cambio_linea_id) return;
    // EL DOCUMENTO LE GANA AL ESTIMADO. Si hay una proforma subida, la plata
    // es la del papel y no la que alguien calculó al pedir.
    // UNA PARTE DE UNA ORDEN (compras/repartoDeLaCompra.js, ordenesPorRenglones):
    // la orden partida por los rubros de sus renglones trae su plata dicha.
    const { monto, de } = s._parte ? { monto: Number(s._parte.monto) || 0, de: s._parte.de } : montoDeSolicitud(s, adjuntos);
    if (!monto) return;
    // DÓNDE CAE EN LA VISTA POR CAPÍTULOS.
    //
    // Si apunta a un rubro, al capítulo de ese rubro. Si apunta a una
    // AGRUPACIÓN —vivienda, logística, gastos de oficina— no tiene capítulo del
    // contrato, porque no está contratado: es gasto fuera del presupuesto, y
    // ese bloque ya existe en la tabla. Antes caía en "SIN CAPÍTULO", que no
    // tiene fila, y entonces una compra asignada a VIVIENDA sumaba en el total
    // y no aparecía en ningún renglón: estaba asignada y seguía invisible.
    const capitulo = s.obra_rubro_id ? capituloDeRubro.get(s.obra_rubro_id)
      : s.obra_actividad_id ? FUERA_DE_PRESUPUESTO
      : (s.capitulo || SIN_CAPITULO);
    porCapitulo[capitulo || SIN_CAPITULO] = (porCapitulo[capitulo || SIN_CAPITULO] || 0) + monto;
    // La misma plata leída por la otra vista. Se pide por agrupación; si el
    // pedido apunta a un rubro, la agrupación es la de ese rubro. La clave es
    // la misma que arma `agrupar`, para que la tabla la encuentre sin traducir.
    const actId = s.obra_rubro_id ? actividadDeRubro.get(s.obra_rubro_id) : (s.obra_actividad_id ?? null);
    const claveAct = actId ? `a${actId}` : SIN_ACTIVIDAD;
    porActividad[claveAct] = (porActividad[claveAct] || 0) + monto;
    if (s.obra_rubro_id) porRubro[s.obra_rubro_id] = (porRubro[s.obra_rubro_id] || 0) + monto;
    detalle.push({
      id: s.id, monto, estado: s.estado, firme: !BLANDAS.includes(s.estado),
      // Qué parte de la orden es, si se partió por renglones: la misma orden
      // aparece una vez por rubro, y la pantalla la cuenta una sola vez.
      parte: s._parte ? s._parte.k : null,
      // Contra qué rubro va, por id: el texto de `destino` es para leer, no
      // para filtrar. Sin esto, mostrar el desglose de un rubro obligaba a
      // comparar descripciones, que es como se pierde un pedido.
      rubroId: s.obra_rubro_id ?? null,
      descripcion: s.descripcion || "",
      capitulo: capitulo || SIN_CAPITULO, claveAct,
      // A qué apunta, dicho como se lee. Sin esto no hay manera de contrastar
      // el número contra la pantalla de Compras.
      destino: s.obra_rubro_id
        ? `rubro ${rubroDe.get(s.obra_rubro_id)?.numero ?? s.obra_rubro_id}: ${rubroDe.get(s.obra_rubro_id)?.descripcion || ""}`
        : s.obra_actividad_id ? "una agrupación"
        : s.capitulo ? `capítulo ${s.capitulo}`
        : "SIN ASIGNAR",
      // De dónde salió el monto, dicho en palabras: acordado, proforma
      // elegida, su única proforma, la más barata, o el estimado. Si el
      // número no cuadra con Compras, acá se ve por qué.
      deDonde: de,
      deProforma: de !== "estimado" && de !== "sin monto",
      // Un pedido que no apunta a ningún rubro ni a ninguna agrupación es el
      // que después aparece en el total y en ninguna fila.
      suelto: !s.obra_rubro_id && !s.obra_actividad_id,
    });
    total += monto;
  });
  // El desglose por estado, para poder decir de qué está hecho el número.
  // "Comprometido: $1.830" sin decir de qué es un número que no se puede
  // discutir ni bajar.
  const porEstado = {};
  detalle.forEach(d => { porEstado[d.estado] = (porEstado[d.estado] || 0) + d.monto; });
  const firme = detalle.filter(d => d.firme).reduce((t, d) => t + d.monto, 0);
  return { porCapitulo, porActividad, porRubro, detalle, porEstado, firme, total,
    devuelto, devueltas, detalleDevueltas, comprado, compradas, detalleComprado };
}

/**
 * Lo que una orden de cambio le hace al contrato.
 *
 * Suma lo que agrega, resta lo que quita, y la diferencia es lo que hay que
 * conversar con el cliente. No se guarda: se calcula de las líneas, porque un
 * total tecleado se despega de ellas en la primera corrección.
 */
export function totalOrden(lineas = []) {
  return lineas.reduce((t, l) => {
    const monto = n(l.cantidad) * n(l.precio_unitario);
    return t + (l.tipo === "quita" ? -monto : monto);
  }, 0);
}

/** Lo aprobado en órdenes de cambio: el otro contrato, el de después. */
export function totalAdicionales(ordenes = [], lineasPorOrden = {}) {
  return ordenes
    .filter(o => o.estado === "aprobada")
    .reduce((t, o) => t + totalOrden(lineasPorOrden[o.id] || []), 0);
}

export function agrupar(rubros = [], porRubro = {}, modo = "capitulo", actividades = [], comprometido = null) {
  const porActividad = modo === "actividad";
  const dic = new Map(actividades.map(a => [a.id, a]));

  // Un rubro que una orden de cambio sacó del contrato no suma: sigue en la
  // lista —tachado, con el número de la orden— porque es historia del
  // presupuesto, pero su plata ya no es parte de lo que hay que hacer.
  const mapa = new Map();
  rubros.slice()
    // Lo escondido no se dibuja. Solo se puede esconder lo que está en $0 y
    // sin plata movida, así que esto no cambia ningún total: lo único que
    // cambia es cuánto ruido hay que leer todos los días.
    .filter(r => !r.oculto)
    .sort((a, b) => ((a.capitulo_orden ?? 9999) - (b.capitulo_orden ?? 9999)) || (a.orden - b.orden) || (a.numero - b.numero))
    .forEach(r => {
      const act = porActividad ? dic.get(r.actividad_id) : null;
      const clave = porActividad ? (act ? `a${act.id}` : SIN_ACTIVIDAD) : (r.capitulo || SIN_CAPITULO);
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          clave,
          capitulo: porActividad ? (act ? act.nombre : SIN_ACTIVIDAD) : (r.capitulo || SIN_CAPITULO),
          codigo: porActividad ? (act?.codigo || "") : "",
          capitulo_orden: porActividad ? (act?.orden ?? 9999) : (r.capitulo_orden ?? 9999),
          capitulos: new Set(),
          rubros: [], base: 0, anterior: 0, periodo: 0, acumulado: 0, saldo: 0, pct: 0, estimado: false,
        });
      }
      const g = mapa.get(clave);
      const acc = porRubro[r.id] || { anterior: 0, periodo: 0, acumulado: 0, saldo: n(r.total_base) };
      g.rubros.push(r);
      g.capitulos.add(r.capitulo || SIN_CAPITULO);
      if (r.anulado_por_oc) return;      // tachado: se muestra y no cuenta
      g.base += n(r.total_base);
      g.anterior += acc.anterior;
      g.periodo += acc.periodo;
      g.acumulado += acc.acumulado;
      g.saldo += acc.saldo;
      if (acc.estimado) g.estimado = true;
    });

  // Una agrupación sin rubros no salía de ningún lado —los grupos se armaban
  // leyendo rubros—, así que las extras eran invisibles justo cuando tenían
  // gasto. Se agregan con presupuesto cero: el saldo arranca en negativo
  // apenas entra el primer gasto, y eso no es un descuadre, es el dato.
  const sueltos = porRubro._porActividad || {};
  if (porActividad) {
    actividades.forEach(a => {
      const clave = `a${a.id}`;
      if (mapa.has(clave)) return;
      const acc = sueltos[a.id] || { anterior: 0, periodo: 0 };
      // SU PRESUPUESTO, si alguien se lo puso. Vivienda, oficina y logística
      // no están en el contrato pero sí están presupuestadas: hay un número
      // que dice cuánto se puede gastar ahí antes de que la obra deje de ser
      // rentable. Sin ese número el saldo arranca en cero y todo gasto sale
      // como sobregiro, que es ruido y no información.
      const base = n(a.presupuesto);
      const gastado = acc.anterior + acc.periodo;
      mapa.set(clave, {
        clave, capitulo: a.nombre, codigo: a.codigo || "", capitulo_orden: a.orden ?? 9999,
        capitulos: new Set(), rubros: [],
        base, anterior: acc.anterior, periodo: acc.periodo,
        acumulado: gastado, saldo: base - gastado,
        pct: 0, estimado: false, extra: !!a.extra,
      });
    });
  } else {
    // En la vista por capítulos ese gasto tampoco tiene dónde caer —no es de
    // ningún capítulo del contrato—, y si no se muestra, los totales de arriba
    // cambian según qué vista esté puesta. Va en un bloque aparte, que además
    // es la lectura honesta: esto se gastó sin estar contratado.
    const fuera = Object.values(sueltos).reduce(
      (t, x) => ({ anterior: t.anterior + x.anterior, periodo: t.periodo + x.periodo }),
      { anterior: 0, periodo: 0 });
    // También cuando lo único que hay es comprometido. Una compra aprobada
    // contra "vivienda" todavía no tiene factura, así que no mueve invertido —y
    // sin esto el bloque no se dibujaba y la plata no aparecía en ningún lado.
    const pedido = n(comprometido?.porCapitulo?.[FUERA_DE_PRESUPUESTO]);
    if (fuera.anterior || fuera.periodo || pedido) {
      mapa.set(FUERA_DE_PRESUPUESTO, {
        clave: FUERA_DE_PRESUPUESTO, capitulo: FUERA_DE_PRESUPUESTO, codigo: "", capitulo_orden: 9998,
        capitulos: new Set(), rubros: [],
        base: 0, anterior: fuera.anterior, periodo: fuera.periodo,
        acumulado: fuera.anterior + fuera.periodo, saldo: -(fuera.anterior + fuera.periodo),
        pct: 0, estimado: false, extra: true,
      });
    }
  }

  // LO CARGADO AL CAPÍTULO ENTERO entra acá, en la vista por capítulos: no
  // cuelga de ningún rubro, así que ninguna fila de rubro lo muestra —y eso es
  // correcto, no se sabe de cuál fue— pero el capítulo sí tiene que sumarlo.
  //
  // En la vista por agrupaciones no se puede ubicar: un capítulo del contrato
  // puede tocar varias agrupaciones, y repartirlo entre ellas sería inventar
  // otra vez la precisión que justamente se evitó. Se cuenta aparte y la tabla
  // lo dice, igual que el resto de la plata que no cae en una fila.
  const deCapitulo = porRubro._porCapitulo || {};
  if (!porActividad) {
    Object.entries(deCapitulo).forEach(([cap, acc]) => {
      const g = mapa.get(cap);
      if (!g) return;
      const suma = n(acc.anterior) + n(acc.periodo);
      g.anterior += n(acc.anterior);
      g.periodo += n(acc.periodo);
      // El acumulado y el saldo del grupo se arman sumando rubro por rubro, no
      // se recalculan al final: esta plata no tiene rubro, así que hay que
      // sumarla acá o no aparecería en ninguna columna.
      g.acumulado += suma;
      g.saldo -= suma;
    });
  }

  const grupos = [...mapa.values()];
  grupos.forEach(g => {
    g.pct = g.base > 0 ? g.acumulado / g.base : 0;
    // Una actividad que cruza capítulos es la única que vuelve estimado el
    // número contractual del capítulo: se marca para poder partirla.
    g.cruzaCapitulos = porActividad && g.capitulos.size > 1;
    // Sin presupuesto no hay porcentaje de avance: el avance es contra algo.
    g.sinPresupuesto = g.base === 0 && g.acumulado !== 0;
    if (porActividad && g.extra === undefined) {
      g.extra = !!dic.get(Number(String(g.clave).slice(1)))?.extra;
    }
    g.capitulos = [...g.capitulos];
  });
  const sinAsignar = porActividad ? SIN_ACTIVIDAD : SIN_CAPITULO;
  // Lo no clasificado va al final, no estorbando arriba.
  return grupos.sort((a, b) =>
    (a.capitulo === sinAsignar ? 1 : 0) - (b.capitulo === sinAsignar ? 1 : 0) ||
    a.capitulo_orden - b.capitulo_orden ||
    a.capitulo.localeCompare(b.capitulo));
}

// Nombre viejo, para no romper lo que todavía lo importa.
export const agruparPorCapitulo = agrupar;

export function totalesObra(grupos = []) {
  const t = grupos.reduce((acc, g) => ({
    base: acc.base + g.base,
    anterior: acc.anterior + g.anterior,
    periodo: acc.periodo + g.periodo,
    acumulado: acc.acumulado + g.acumulado,
    saldo: acc.saldo + g.saldo,
  }), { base: 0, anterior: 0, periodo: 0, acumulado: 0, saldo: 0 });
  t.pct = t.base > 0 ? t.acumulado / t.base : 0;
  return t;
}

/**
 * Resumen de una planilla: cuánto entró, cuánto quedó sin asignar,
 * desglose de IVA por tasa y por tipo de gasto (como la hoja RESUMEN GASTO).
 *
 * TRES MONTONES, NO UNO. En el período entran tres cosas distintas y sumarlas
 * en un solo "total" es lo que hace que la planilla no cuadre con el control:
 *
 *   · gasto      — las facturas: plata que salió y está facturada. Es lo único
 *                  que el control cuenta como invertido.
 *   · anticipos  — plata que salió y TODAVÍA NO ESTÁ FACTURADA. Existe, pesa
 *                  en la caja y no es obra hecha: se cierra sola el día que
 *                  llega la factura, que puede ser en otra planilla.
 *   · credito    — notas de crédito: plata nuestra que quedó a favor en la
 *                  casa del proveedor. No es gasto ni es deuda, y se usa en
 *                  una compra que también puede caer en otra planilla.
 *
 * Y `total` sigue siendo la suma de los documentos, que es lo que cuadra
 * contra el libro: gasto + anticipos − credito.
 */
/**
 * DE QUÉ ESTÁ HECHO "GASTOS SIN PRESUPUESTO".
 *
 * Ese bloque junta lo que se cargó contra una agrupación que no tiene rubros
 * —viáticos, logística, oficina, honorarios—: plata real, fuera del contrato.
 * Como no cuelga de ningún rubro, la tabla no tenía ninguna fila que abrir y
 * el número se quedaba ahí, sin forma de averiguar de dónde venía. Un número
 * del que no se puede preguntar nada no se puede discutir ni corregir.
 *
 * @returns los mismos renglones que `gastosDe`, con el nombre de su agrupación.
 */
/**
 * PEDIDOS VIVOS QUE A LO MEJOR YA SE COMPRARON.
 *
 * Un pedido deja de estar comprometido cuando se lo marca comprado o cuando se
 * engancha su factura. Si nadie hace ninguna de las dos cosas, la factura entra
 * al control y el pedido sigue pesando: la misma plata contada dos veces, y no
 * hay forma de notarlo mirando un total.
 *
 * Se busca por monto: una factura cargada, sin pedido enganchado, por lo mismo
 * que dice el pedido. No se arregla solo —cerrar el pedido de otro es decidir
 * por él— pero se avisa dónde mirar.
 *
 * @param detalle  los pedidos vivos de `comprometidoPorGrupo`
 * @param facturas las facturas de la obra
 */
export function quizaYaSeCompro(detalle = [], facturas = []) {
  const candidatas = facturas.filter(f => f.clase !== "proforma" && n(f.total) > 0);
  const aviso = {};
  detalle.forEach(d => {
    const igual = candidatas.find(f => Math.abs(n(f.total) - n(d.monto)) < 0.01);
    if (igual) aviso[d.id] = igual;
  });
  return aviso;
}

export function gastosSueltos({ facturas = [], asignaciones = [], rubros = [], actividades = [] }) {
  const porFactura = new Map(facturas.map(f => [f.id, f]));
  // La misma regla que usa el control para repartir: una agrupación con
  // rubros reparte entre ellos; una sin rubros no tiene dónde caer. Si acá se
  // filtrara distinto —por ejemplo salteando los rubros anulados por una orden
  // de cambio—, la lista mostraría gastos que el número de arriba no cuenta.
  const conRubros = new Set(rubros.filter(r => r.actividad_id != null)
    .map(r => Number(r.actividad_id)));
  const nombreDe = new Map(actividades.map(a => [Number(a.id), a.nombre]));

  return asignaciones
    .filter(a => a.obra_rubro_id == null && !a.capitulo && a.obra_actividad_id != null
      && !conRubros.has(Number(a.obra_actividad_id)))
    .map(a => {
      const f = porFactura.get(a.factura_id);
      if (!f) return null;
      return {
        factura: f, fecha: f.fecha, proveedor: f.razon_social || "—",
        numero: f.numero_factura || "", detalle: f.detalle || "",
        planilla: f._planillaNumero ?? null,
        anticipo: f.clase === "anticipo" && !f.facturada_con_id,
        agrupacion: nombreDe.get(Number(a.obra_actividad_id)) || "",
        monto: n(a.monto), exacto: true,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.monto - a.monto);
}

export function resumenPlanilla({ facturas = [], asignaciones = [], pagos = [] }) {
  const porFactura = {};
  asignaciones.forEach(a => {
    porFactura[a.factura_id] = (porFactura[a.factura_id] || 0) + n(a.monto);
  });

  const r = {
    cantidad: facturas.length,
    total: 0, asignado: 0, sinAsignar: 0,
    gasto: 0, anticipos: 0, credito: 0, creditoUsado: 0,
    cuantosAnticipos: 0, cuantasNotas: 0, cuantasNotasUsadas: 0,
    subtotal_0: 0, subtotal_5: 0, subtotal_15: 0, iva: 0,
    porTipo: {},
  };

  facturas.forEach(f => {
    const total = n(f.total);
    const asignado = Math.min(porFactura[f.id] || 0, total);
    r.total += total;
    if (f.clase === "anticipo" && !f.facturada_con_id) { r.anticipos += total; r.cuantosAnticipos += 1; }
    else if (esNotaDeCredito(f.clase) || total < 0) {
      // LO QUE QUEDA DE LA NOTA, NO LO QUE DECÍA EL PAPEL.
      //
      // Una nota de crédito que ya se usó para pagar una factura no es plata
      // disponible: se gastó. Acá se sumaba su monto entero siempre, así que
      // las dos de KYWI —$105,06, aplicadas ayer a dos compras— seguían
      // figurando como crédito a favor. Un crédito que no existe se lee como
      // plata que se puede usar, y se usa dos veces.
      const queda = creditoDisponible(f, pagos);
      r.credito += queda;
      r.creditoUsado += Math.abs(total) - queda;
      if (queda > 0.004) r.cuantasNotas += 1;
      r.cuantasNotasUsadas += queda > 0.004 ? 0 : 1;
    }
    else r.gasto += total;
    r.asignado += asignado;
    r.sinAsignar += total - asignado;
    r.subtotal_0 += n(f.subtotal_0);
    r.subtotal_5 += n(f.subtotal_5);
    r.subtotal_15 += n(f.subtotal_15);
    r.iva += n(f.iva);
    const tipo = f.tipo || "otro";
    r.porTipo[tipo] = (r.porTipo[tipo] || 0) + total;
  });

  ["total", "asignado", "sinAsignar", "gasto", "anticipos", "credito", "creditoUsado"].forEach(k => {
    r[k] = Math.round(r[k] * 100) / 100;
  });
  return r;
}

export const TIPOS_GASTO = [
  { id: "material", label: "Material" },
  { id: "mano_obra", label: "Mano de obra" },
  { id: "maquinaria", label: "Maquinaria / herramienta" },
  { id: "contrato", label: "Contrato" },
  { id: "honorarios", label: "Honorarios" },
  { id: "otro", label: "Otro" },
];

/**
 * Qué pedidos de compra son de esta obra.
 *
 * Tiene su propia función porque la regla NO es "los que tienen esta obra".
 * Una compra se pide contra el PROYECTO —muchas veces antes de que la obra
 * exista en Control de Obra, que es un paso posterior— y recién al facturarla
 * se le escribe el `obra_id`. Así que un pedido es de esta obra si:
 *
 *   · apunta a esta obra, o
 *   · no apunta a ninguna y es del proyecto de esta obra.
 *
 * Y NO ES de esta obra si apunta a otra: ahí ya tiene dueño.
 *
 * Antes se pedían las dos cosas pero en cadena, con un `return` en el medio:
 * si había aunque fuera UN pedido con `obra_id`, los del proyecto no se
 * buscaban nunca. Con eso el control mostraba 1 pedido comprometido de $330
 * donde Compras tenía 3 aprobados: los otros dos se habían pedido antes de que
 * la obra existiera y desaparecían sin dejar rastro.
 */
export function solicitudesDeLaObra(filas = [], obra = {}) {
  return repartirSolicitudes(filas, obra).dentro;
}

/**
 * Lo mismo, pero diciendo también QUÉ QUEDÓ AFUERA Y POR QUÉ.
 *
 * Un pedido que no entra al control no puede desaparecer en silencio: es plata
 * que alguien pidió y que no está en ningún número. Hasta acá, cuando la regla
 * lo dejaba afuera no quedaba rastro, y desde la pantalla era imposible saber
 * si faltaba porque no correspondía o porque algo estaba mal configurado.
 *
 * Los ids se comparan como NÚMEROS. PostgREST puede devolver un bigint como
 * texto, y `"7" === 7` es falso: bastaba eso para que un pedido no se
 * reconociera como de su obra.
 */
export function repartirSolicitudes(filas = [], obra = {}) {
  const mismo = (a, b) => a != null && b != null && Number(a) === Number(b);
  const vistas = new Set();
  const dentro = [], fuera = [];
  (filas || []).forEach(s => {
    if (!s || vistas.has(s.id)) return;
    vistas.add(s.id);
    if (mismo(s.obra_id, obra.id)) { dentro.push(s); return; }
    const delProyecto = s.obra_id == null && mismo(s.lead_id, obra.lead_id);
    if (delProyecto) { dentro.push(s); return; }
    // Por qué no entró. Cada motivo se arregla de una manera distinta, así que
    // vale la pena distinguirlos en vez de decir solo "no es de acá".
    const porque = s.obra_id != null ? "apunta a otra obra"
      : obra.lead_id == null ? "esta obra no está ligada a ningún proyecto"
      : "es de otro proyecto";
    fuera.push({ ...s, porque });
  });
  return { dentro, fuera };
}

/**
 * Cuánta plata es un pedido de compra.
 *
 * No es `monto`. Ese campo solo se escribe cuando alguien ELIGE una proforma
 * —`elegirProforma` lo copia—, y en la práctica se suben dos o tres proformas y
 * nadie llega a elegir: el pedido queda con `monto` nulo y, si además no se
 * tecleó un estimado, valiendo CERO. Así, un control con tres compras aprobadas
 * mostraba $330 comprometidos: era el único pedido que tenía un número escrito,
 * mientras los otros dos tenían su plata en las proformas y nadie la miraba.
 *
 * El orden es del dato más firme al más blando, y cada escalón dice de dónde
 * salió para poder mostrarlo:
 *
 *   1. `monto`            — lo acordado; ya se decidió.
 *   2. la proforma ELEGIDA — el documento que se eligió.
 *   3. la ÚNICA proforma   — si hay una sola con monto, es esa y no hay duda.
 *   4. la más barata       — con varias sin elegir, es la cota baja honesta.
 *   5. `monto_estimado`    — lo que alguien calculó al pedir.
 *
 * Nunca se suman las proformas: son alternativas entre sí, no partes de un
 * total. Sumarlas inventaría plata que nadie va a gastar.
 */
export function montoDeSolicitud(s = {}, adjuntos = []) {
  // SOLO LAS COTIZACIONES. Un comprobante de pago o un respaldo también tienen
  // monto, y tomados como proforma la orden valía lo del anticipo pagado: una
  // de $787,75 con un comprobante de $500 valía «la más barata de 2
  // proformas», $500 (revisión del 26/12/2026: cuatro órdenes así). Es la regla
  // de la cuenta de Proveedores (migración 227/241: sin tipo, es cotización).
  const mios = (adjuntos || [])
    .filter(a => Number(a.solicitud_id) === Number(s.id) && n(a.monto) > 0 && esCotizacion(a));

  if (s.monto != null && n(s.monto) !== 0) return { monto: n(s.monto), de: "acordado" };

  const elegida = s.proforma_id != null
    ? mios.find(a => Number(a.id) === Number(s.proforma_id)) : null;
  if (elegida) return { monto: n(elegida.monto), de: "proforma elegida" };

  if (mios.length === 1) return { monto: n(mios[0].monto), de: "su única proforma" };

  if (mios.length > 1) {
    const barata = mios.reduce((m, a) => (n(a.monto) < n(m.monto) ? a : m));
    return { monto: n(barata.monto), de: `la más barata de ${mios.length} proformas` };
  }

  if (s.monto_estimado != null && n(s.monto_estimado) !== 0) {
    return { monto: n(s.monto_estimado), de: "estimado" };
  }
  // SIN NINGÚN NÚMERO. No es cero: es que nadie puso cuánto. Decirlo es la
  // diferencia entre "esta compra no cuesta nada" y "esta compra no se sabe
  // cuánto cuesta", que para un control son cosas opuestas.
  return { monto: 0, de: "sin monto" };
}

/**
 * LO QUE FALTA EN EL CONTROL DE UNA ORDEN COMPRADA: «Comprado, falta la factura».
 *
 *   · sin documento en el control → la orden entera (como siempre);
 *   · con un documento «a cuenta» (el anticipo o la proforma pagada) → lo que
 *     la orden vale de más que ese documento. Antes no estaba en ninguna
 *     columna: ni comprometido —ya se compró—, ni acá —tiene documento—, ni por
 *     pagar —el anticipo está pagado—, y Proveedores sí lo debía. Hernán,
 *     26/12/2026: va acá, y baja lo disponible del rubro;
 *   · con su factura → nada: lo que vale está en el control.
 *
 * @param docDe  Map id → documento del control (obra_facturas)
 */
export function loQueFaltaDeLaComprada(s = {}, adjuntos = [], docDe = null) {
  if (!COMPRADAS.includes(s.estado)) return 0;
  if (!s.factura_id) return montoDeSolicitud(s, adjuntos).monto;
  const doc = docDe ? docDe.get(Number(s.factura_id)) : null;
  if (!doc || doc.anulada_at || !esACuenta(doc)) return 0;
  const falta = Math.round((montoDeSolicitud(s, adjuntos).monto - n(doc.total)) * 100) / 100;
  return falta > 0.005 ? falta : 0;
}

/** Un papel de la orden que es una cotización: lo dice su tipo, y sin tipo lo es (los de antes). */
export const esCotizacion = a => !!a && (a.tipo || "cotizacion") === "cotizacion";

/**
 * Qué gastos cayeron en un rubro, en un capítulo o en una agrupación.
 *
 * El control dice CUÁNTO lleva gastado cada renglón; esto dice DE QUÉ está
 * hecho ese número. Es la pregunta que uno se hace apenas ve algo raro —"¿qué
 * es este $4.200 en mampostería?"— y hasta ahora había que ir al libro de
 * facturas y buscar a mano cuál apuntaba ahí.
 *
 * Incluye lo que llegó por prorrateo desde una agrupación, diciendo que es
 * prorrateado: un monto repartido no es lo mismo que uno que la factura dice,
 * y quien revisa tiene que poder distinguirlos sin abrir la factura.
 */
export function gastosDe({ rubroId = null, capitulo = null, actividadId = null },
  { facturas = [], asignaciones = [], rubros = [] } = {}) {
  const porFactura = new Map(facturas.map(f => [f.id, f]));
  const rubroDe = new Map(rubros.map(r => [Number(r.id), r]));

  // Los rubros de una agrupación, para poder repartir lo que se le asignó a
  // ella: es la misma cuenta que hace el control, dicha acá para poder
  // mostrarla renglón por renglón.
  // Los mismos del reparto del control: si no, el detalle de un rubro diría
  // otra plata que su fila.
  const hermanos = id => rubros.filter(r => Number(r.actividad_id) === Number(id) && recibeGasto(r));

  const salida = [];
  asignaciones.forEach(a => {
    const f = porFactura.get(a.factura_id);
    if (!f) return;
    const base = {
      factura: f, fecha: f.fecha, proveedor: f.razon_social || "—",
      numero: f.numero_factura || "", detalle: f.detalle || "",
      planilla: f._planillaNumero ?? null,
      // Un anticipo está en la lista y NO está en la columna: es plata que
      // salió por algo que no llegó. Sin decirlo, la suma de los renglones no
      // da el número de arriba y parece un error del sistema.
      anticipo: f.clase === "anticipo" && !f.facturada_con_id,
    };

    if (a.obra_rubro_id != null) {
      if (rubroId != null && Number(a.obra_rubro_id) === Number(rubroId)) {
        salida.push({ ...base, monto: n(a.monto), exacto: true });
      } else if (capitulo && rubroDe.get(Number(a.obra_rubro_id))?.capitulo === capitulo) {
        salida.push({ ...base, monto: n(a.monto), exacto: true,
          rubro: rubroDe.get(Number(a.obra_rubro_id)) });
      } else if (actividadId != null
          && Number(rubroDe.get(Number(a.obra_rubro_id))?.actividad_id) === Number(actividadId)) {
        salida.push({ ...base, monto: n(a.monto), exacto: true,
          rubro: rubroDe.get(Number(a.obra_rubro_id)) });
      }
      return;
    }

    if (a.capitulo) {
      if (capitulo && a.capitulo === capitulo) {
        salida.push({ ...base, monto: n(a.monto), exacto: true, alCapitulo: true });
      }
      return;
    }

    if (a.obra_actividad_id != null) {
      if (actividadId != null && Number(a.obra_actividad_id) === Number(actividadId)) {
        salida.push({ ...base, monto: n(a.monto), exacto: true });
        return;
      }
      // Lo que le tocó a UN rubro por el prorrateo de su agrupación.
      const destino = hermanos(a.obra_actividad_id);
      if (!destino.length) return;
      const partes = repartirProporcional(a.monto, destino);
      destino.forEach((r, i) => {
        const cae = rubroId != null ? Number(r.id) === Number(rubroId)
          : capitulo ? r.capitulo === capitulo : false;
        if (cae && partes[i]) {
          salida.push({ ...base, monto: partes[i], exacto: false, rubro: r });
        }
      });
    }
  });

  return salida.sort((a, b) => String(b.fecha || "").localeCompare(String(a.fecha || "")));
}
