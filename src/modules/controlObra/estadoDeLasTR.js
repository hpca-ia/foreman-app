// EL RESUMEN DE LAS TR DE UN PROYECTO: cuáles están completas y a cuáles les
// falta algo.
//
// Hernán, 28/11/2026: «de esta manera puedo sacar un resumen de TR y ver cuál
// tiene errores, ¿verdad?» y «toda TR debe tener su trazabilidad». Una TR está
// completa cuando el gasto se puede seguir de punta a punta: nació en una orden
// de compra o en un gasto de caja chica, tiene su factura en el control con
// papel y número, está en una planilla y está asignada a sus rubros.
//
// Acá no se inventa ninguna revisión: cada una ya existía suelta —en Alertas,
// en los pendientes de la compra, en la lectura de la bodega—. Esto las junta
// por transacción, que es como se busca un papel.

import { loQueDicenSusRenglones } from "../compras/repartoDeLaCompra.js";
import { codigoTR, codigoODC, traza as armarTraza } from "../../lib/trazabilidad.js";
import { estadoDelPapel } from "./papelDeLaTR.js";
import { fechaDudosaDelDocumento } from "./fechaDudosa.js";
import { esACuenta } from "../compras/anticipos.js";

const n = v => Number(v) || 0;

/** Lo que le puede faltar a una TR, de lo más grave a lo menos. */
export const ERRORES_TR = {
  factura_borrada: { corto: "Su factura se borró", grave: true,
    hacer: "La orden de compra dice que tiene factura, pero en el control ya no está: alguien la borró. Hay que volver a cargarla desde la orden." },
  repetida: { corto: "Repetida", grave: true,
    hacer: "El mismo documento (mismo RUC y número, o el mismo archivo) está cargado más de una vez: se cuenta doble." },
  de_mas: { corto: "Asignada de más", grave: true,
    hacer: "Lo asignado a rubros suma más que el documento: se abre y se deja una sola de las asignaciones que se repiten." },
  sri: { corto: "El SRI no la acepta", grave: true,
    hacer: "La revisión del SRI encontró algo que invalida el comprobante. Se ve al abrir la factura." },
  sin_factura: { corto: "Sin factura",
    hacer: "La orden está comprada y todavía no tiene su factura en el control." },
  // UNA SOLA PALABRA PARA LO MISMO (Hernán, 26/12/2026, la ODC 6: «dice que no
  // tiene factura, pero el expediente dice "cargada en el control"; este tipo
  // de incongruencias no puede pasar»). Un documento que entró como factura sin
  // número ni autorización del SRI, o la proforma pagada, es un pago a cuenta:
  // la orden y Proveedores ya lo cuentan sin factura (esACuenta, migración
  // 241). Acá dice lo mismo, y no «Sin número» y «Sin papel».
  a_cuenta: { corto: "Falta la factura",
    hacer: "Entró al control como pago a cuenta: no tiene número ni autorización del SRI, o es la proforma pagada. La orden y Proveedores ya la cuentan sin factura. Cuando llegue: en «Revisar la TR», «Subir un papel» → «Es la factura» (o «Llegó la factura» en su orden). Si el papel que ya tiene es la factura, se abre el documento y se le escribe el número. Si nunca va a llegar, se marca «no espera factura»." },
  anticipo: { corto: "Falta la factura del anticipo",
    hacer: "La plata salió y ya cuenta como gasto; falta el comprobante. Si nunca va a tener, se marca «no espera factura»." },
  // Lo que NOVA leyó en el papel de cada TR (Hernán, 15/12/2026: «NOVA en
  // control revise y vea qué TR tienen factura y cuáles no»). papelDeLaTR.js.
  pagada_sin_factura: { corto: "Pagada sin factura",
    hacer: "El papel de esta TR no es una factura y alguien lo confirmó. Está en Pendientes de factura hasta que el proveedor la mande. Cuando llegue: «Llegó la factura» en su orden de compra o, si no tiene orden, se abre el documento, se sube la factura y se completa el número." },
  no_es_factura: { corto: "¿Sin factura?",
    hacer: "NOVA leyó el papel y no es una factura: es una transferencia o una proforma. Si es así, tocá «Sí, no tiene factura» y pasa a Pendientes de factura con su proveedor. Si el papel sí es la factura, tocá «No, es factura»." },
  papel_distinto: { corto: "El papel no coincide",
    hacer: "El papel dice otra cosa que el documento: otro total, u otra clase de comprobante. Se abre el documento y se corrige." },
  // Hernán, 15/12/2026: «¿el llenado de fechas debería ser por mes, no por
  // número? Pon eso en Alertas para arreglo». fechaDudosa.js.
  fecha_dudosa: { corto: "Fecha dudosa",
    hacer: "La fecha del documento está lejos del día en que se cargó. En Ecuador el papel pone primero el día: 01/12 es el 1 de diciembre, no el 12 de enero. Si la fecha que se propone es la del papel, tocá «Sí, es el …»; si la fecha está bien, «No, está bien». Con la fecha mal, al cerrar la planilla el gasto queda en el período equivocado." },
  pendiente: { corto: "Pendiente abierto",
    hacer: "Alguien dejó un pendiente en la orden de compra (falta la factura, una devolución) y nadie lo cerró." },
  devuelto: { corto: "Gasto devuelto",
    hacer: "El gasto de caja chica se devolvió a quien lo subió y sigue sin corregir." },
  sin_control: { corto: "No llegó al control",
    hacer: "El gasto de caja chica está aprobado, pero no tiene su factura en el control de la obra." },
  sin_papel: { corto: "Sin papel",
    hacer: "No tiene la foto ni el PDF. Se abre el documento y se sube." },
  sin_numero: { corto: "Sin número",
    hacer: "Es una factura o nota de venta y no tiene el número del comprobante." },
  sin_planilla: { corto: "Sin planilla",
    hacer: "El documento está en el control pero no quedó en ninguna planilla." },
  // Hernán, 28/11/2026: «que alerte si estas TR no están ligadas a rubros del
  // control». La factura sin asignar ya se avisaba; la orden de compra que no
  // dice contra qué va, no.
  sin_asignar: { corto: "Sin rubro del control",
    hacer: "La transacción no está ligada a ningún rubro del control: el documento (todo o una parte) no descuenta de ningún rubro, o la orden de compra no dice contra qué va." },
};
export const ORDEN_DE_ERRORES = Object.keys(ERRORES_TR);

const COMPRADA = ["comprada", "recibida"];
const CERRADA_SIN_GASTO = ["anulada", "rechazada"];
const CON_NUMERO = ["factura", "nota_venta"];
const PAPEL_DE_FACTURA = ["factura", "factura_electronica", "factura_fisica"];

/**
 * Qué es el pago a cuenta, en palabras: para la línea de «Falta la factura».
 * @param orden  la orden de compra que lo tiene como su documento, si hay
 */
export function dichoDelPagoACuenta(f, orden = null) {
  if (!f) return "";
  const de = orden ? `${codigoODC(orden.id)}: ` : "";
  if ((f.clase || "factura") === "proforma") return `${de}es la proforma pagada${f.archivo_url ? "" : ", sin papel"}`;
  const como = `${de}entró como factura, sin número ni autorización del SRI`;
  if (!f.archivo_url) return `${como} y sin papel`;
  if (PAPEL_DE_FACTURA.includes(f.papel_es) || f.papel_lectura?.en_el_sri) return `${como} · NOVA dice que el papel es la factura: falta escribirle el número`;
  return `${como} · tiene un papel: si es la factura, falta escribirle el número`;
}

/**
 * @param leadId        el proyecto (para el código PR)
 * @param facturas      las del control de la obra, con `_traza` si la tienen
 * @param solicitudes   las órdenes de compra del proyecto
 * @param gastos        los gastos de las cajas chicas de la obra
 * @param cajas         esas cajas: { id, responsable_nombre }
 * @param alertas       lo que devuelve `alertasDeLaObra` (repetidas, sobreasignadas, sinAsignar)
 * @param pendientes    { solicitudId: [pendientes abiertos] }
 * @param renglones     los de las cotizaciones de esas órdenes, con su rubro (migración 217)
 *
 * @returns { trs, cuenta } — `trs` ordenadas: primero las que tienen algo
 *   grave, después las demás con error, por número de TR.
 */
export function resumenDeTR({ leadId = null, facturas = [], solicitudes = [], gastos = [], cajas = [], alertas = {}, pendientes = {}, anuladas = [], renglones = [] } = {}) {
  const porRenglones = loQueDicenSusRenglones(solicitudes, renglones);
  const grupos = new Map();
  const de = (tr, suelta) => {
    const k = Number(tr) > 0 ? `tr${Number(tr)}` : suelta;
    if (!grupos.has(k)) grupos.set(k, { clave: k, tr: Number(tr) > 0 ? Number(tr) : null, facturas: [], ordenes: [], gastos: [] });
    return grupos.get(k);
  };
  // Sin la 202 nadie tiene TR: cada papel se agrupa con los que tiene enganchados.
  const trDeFactura = {}; facturas.forEach(f => { trDeFactura[f.id] = f.tr; });
  const sueltaDeFactura = f => (f.caja_gasto_id ? `g${f.caja_gasto_id}` : `f${f.id}`);
  facturas.forEach(f => de(f.tr, sueltaDeFactura(f)).facturas.push(f));
  const facturaPorId = new Map(facturas.map(f => [Number(f.id), f]));
  solicitudes.forEach(s => {
    const f = s.factura_id ? facturaPorId.get(Number(s.factura_id)) : null;
    de(s.tr ?? (f ? trDeFactura[f.id] : null), f ? sueltaDeFactura(f) : `c${s.id}`).ordenes.push(s);
  });
  gastos.forEach(g => de(g.tr, `g${g.id}`).gastos.push(g));

  const cajaDe = {}; cajas.forEach(c => { cajaDe[c.id] = c; });
  const repetidas = new Set();
  (alertas.repetidas || []).filter(g => g.tipo === "exacto" && !g.justificado)
    .forEach(g => g.facturas.forEach(f => repetidas.add(Number(f.id))));
  const deMas = new Set((alertas.sobreasignadas || []).map(x => Number(x.factura?.id)));
  const sinAsignar = new Map((alertas.sinAsignar || []).map(x => [Number(x.factura?.id), n(x.falta)]));

  const trs = [...grupos.values()].map(g => {
    const errores = [];
    const pone = (clave, dice = "") => { if (!errores.some(e => e.clave === clave)) errores.push({ clave, dice }); };

    g.ordenes.forEach(s => {
      if (CERRADA_SIN_GASTO.includes(s.estado)) return;
      if (s.factura_id && !facturaPorId.has(Number(s.factura_id))) pone("factura_borrada", codigoODC(s.id));
      else if (!s.factura_id && COMPRADA.includes(s.estado)) pone("sin_factura", codigoODC(s.id));
      // Sin factura todavía, lo que la liga al control es el destino de la
      // orden. Con factura, manda lo asignado en el documento.
      // Una orden contra una adición de una orden de cambio por aprobar (238) sí dice contra qué va.
      if (!g.facturas.length && !s.obra_rubro_id && !s.obra_actividad_id && !s.orden_cambio_linea_id && !String(s.capitulo || "").trim() && porRenglones[s.id] !== "todos") {
        pone("sin_asignar", `${codigoODC(s.id)} ${porRenglones[s.id] ? "tiene renglones sin su rubro" : "no dice contra qué rubro va"}`);
      }
      (pendientes[s.id] || []).forEach(p => pone("pendiente", [p.texto, p.para_nombre ? `lo resuelve ${p.para_nombre}` : ""].filter(Boolean).join(" · ")));
    });

    g.facturas.forEach(f => {
      if (repetidas.has(Number(f.id))) pone("repetida");
      if (deMas.has(Number(f.id))) pone("de_mas");
      if (f.sri_estado === "grave") pone("sri", (f.sri_hallazgos || []).filter(h => h.nivel === "grave").map(h => h.dice).join(" · "));
      // Lo que NOVA dijo del papel: el texto va en la línea del papel, no se repite acá.
      const papel = estadoDelPapel(f);
      if (papel?.clave) pone(papel.clave);
      if (fechaDudosaDelDocumento(f)) pone("fecha_dudosa");
      const clase = f.clase || "factura";
      if (clase === "anticipo") { if (!f.facturada_con_id) pone("anticipo"); }
      // Confirmado sin factura ya es «Pagada sin factura» (estadoDelPapel).
      else if (esACuenta(f) && !f.sin_factura_at) {
        pone("a_cuenta", dichoDelPagoACuenta(f, g.ordenes.find(s => Number(s.factura_id) === Number(f.id))));
        // El papel de la proforma es otro que el de la factura que falta.
        if (clase === "proforma" && !f.archivo_url) pone("sin_papel");
      } else {
        if (!f.archivo_url) pone("sin_papel");
        // Confirmada sin factura, que no tenga número es lo esperable.
        if (CON_NUMERO.includes(clase) && !String(f.numero_factura || "").trim() && !f.sin_factura_at) pone("sin_numero");
      }
      if (!f.planilla_id) pone("sin_planilla");
      if (sinAsignar.has(Number(f.id))) pone("sin_asignar", `$${sinAsignar.get(Number(f.id)).toFixed(2)} sin rubro`);
    });

    g.gastos.forEach(x => {
      if (x.estado === "devuelto") pone("devuelto", x.devuelto_motivo || "");
      else if (x.estado === "aprobado" && !x.obra_factura_id) pone("sin_control");
    });

    errores.sort((a, b) => ORDEN_DE_ERRORES.indexOf(a.clave) - ORDEN_DE_ERRORES.indexOf(b.clave));

    const f = g.facturas[0] || null;
    const s = g.ordenes[0] || null;
    const x = g.gastos[0] || null;
    const anulada = !f && !x && g.ordenes.length > 0 && g.ordenes.every(o => CERRADA_SIN_GASTO.includes(o.estado));
    // En curso: todavía no le toca tener factura. Una orden sin comprar, o un
    // gasto de caja chica que nadie aprobó todavía.
    const enCurso = (!f && g.ordenes.some(o => !COMPRADA.includes(o.estado) && !CERRADA_SIN_GASTO.includes(o.estado)))
      || g.gastos.some(y => y.estado === "pendiente" || !y.estado);
    const estado = errores.length ? "con_error" : anulada ? "anulada" : enCurso ? "en_curso" : "completa";

    const caja = x && cajaDe[x.caja_id] ? { id: x.caja_id, nombre: cajaDe[x.caja_id].responsable_nombre } : null;
    const traza = f?._traza
      || armarTraza({ tr: g.tr, leadId, odc: g.ordenes.map(o => o.id), caja, puerta: g.ordenes.length ? "odc" : caja ? "cc" : null });
    return {
      clave: g.clave, tr: g.tr, codigo: codigoTR(g.tr, leadId), traza, estado, errores,
      grave: errores.some(e => ERRORES_TR[e.clave]?.grave),
      // De qué es, con las palabras del papel que haya.
      que: [f?.razon_social, f?.detalle || s?.descripcion || x?.descripcion].filter(Boolean).join(" · ")
        || s?.descripcion || x?.proveedor || "",
      monto: f ? n(f.total) : x ? n(x.monto) : s ? n(s.monto) || n(s.monto_estimado) : 0,
      // El monto de una orden sin factura es el pedido, no un gasto hecho.
      montoEsEstimado: !f && !x,
      facturaId: f?.id ?? null, solicitudId: s?.id ?? null, gastoId: x?.id ?? null,
      // Qué es el papel de cada documento de la TR, si NOVA ya lo revisó.
      papeles: g.facturas.map(d => ({ facturaId: d.id, ...estadoDelPapel(d) })).filter(p => p.texto),
      // Sus documentos, para decir cuál está en el SRI.
      facturaIds: g.facturas.map(d => d.id),
      // La fecha dudosa de cada documento, con la que probablemente dice el papel.
      fechas: g.facturas.map(d => { const x = fechaDudosaDelDocumento(d); return x && { facturaId: d.id, ...x }; }).filter(Boolean),
    };
  });

  // LOS DOCUMENTOS ANULADOS (migración 204) no llegan en `facturas`: no suman.
  // Pero la TR no desaparece: si no le queda ningún otro papel vivo, figura
  // como anulada, con su motivo. Si le queda la orden de compra, la que figura
  // es la orden, que vuelve a esperar su factura.
  const yaEstan = new Set(trs.map(t => t.clave));
  (anuladas || []).forEach(f => {
    const k = Number(f.tr) > 0 ? `tr${Number(f.tr)}` : `f${f.id}`;
    if (yaEstan.has(k)) return;
    yaEstan.add(k);
    const tr = Number(f.tr) > 0 ? Number(f.tr) : null;
    trs.push({
      clave: k, tr, codigo: codigoTR(tr, leadId), traza: f._traza || armarTraza({ tr, leadId }),
      estado: "anulada", anulada: true, errores: [], grave: false,
      que: `${[f.razon_social, f.detalle].filter(Boolean).join(" · ")} — anulada${f.anulada_motivo ? `: ${f.anulada_motivo}` : ""}`,
      monto: n(f.total), montoEsEstimado: false, facturaId: f.id, solicitudId: null, gastoId: null,
    });
  });

  trs.sort((a, b) => (Number(b.grave) - Number(a.grave)) || (a.tr ?? 1e12) - (b.tr ?? 1e12));

  const cuenta = { total: trs.length, completas: 0, enCurso: 0, conError: 0, anuladas: 0, porError: {} };
  trs.forEach(t => {
    if (t.estado === "completa") cuenta.completas += 1;
    else if (t.estado === "en_curso") cuenta.enCurso += 1;
    else if (t.estado === "anulada") cuenta.anuladas += 1;
    else cuenta.conError += 1;
    t.errores.forEach(e => { cuenta.porError[e.clave] = (cuenta.porError[e.clave] || 0) + 1; });
  });
  return { trs, cuenta };
}
