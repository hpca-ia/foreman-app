// LO QUE VE UN EXTERNO DE LIQUIDACIONES: SU CONTRATO Y SUS PLANILLAS (CDE)
//
// Hernán, 26/12/2026: «En Dodne está el módulo de liquidaciones ? Está pueden
// verla residente y también exterinos si compartimos un link.»
//
// Va por el mismo enlace de los Externos del CDE (…/?docs=LLAVE): _externo.js
// ya comprobó la llave, el vencimiento y si se cortó. Acá se decide qué sale.
//
// QUÉ CONTRATOS: solo los que el equipo le mostró a ESTE enlace, con el botón
// «Enlace del Externo» de la planilla (tabla `liq_contrato_accesos`, migración
// 527), y solo si son del proyecto del enlace. Un contrato anulado no sale.
//
// QUÉ PLANILLAS: las que ya se enviaron a revisión, con sus números. Una en
// borrador sale solo como «en preparación», sin ningún número. Una anulada no
// sale. Tampoco se cuela un borrador dentro de otra planilla: si una anterior
// volvió a borrador (la observaron), la planilla que se abre sale sin la
// columna de esa, y su acumulado se cuenta sin ella.
//
// QUÉ DATOS: los de la hoja de liquidación que baja el equipo, y nada más. La
// lista de abajo es una lista de lo que SÍ sale: lo que no está nombrado no
// viaja. No sale el presupuesto ni el rubro del presupuesto de cada renglón, ni
// la oferta, ni los respaldos, ni los anexos, ni el historial, ni con qué se
// observó una planilla, ni la factura o la TR del control con que se pagó.
//
// Acá no cambia nada: el Externo solo mira. Las cuentas las hace la base
// (`liq_contrato` y `liq_planilla`, migración 237). Acá se suma en un solo
// caso, el del borrador anterior: se junta lo que la base ya calculó para cada
// planilla que sí se muestra.
//
// SI ADEMÁS SE LE DEJÓ LLENAR (29/12/2026, migración 530), de cada contrato
// sale también qué planilla tiene para llenar y si puede empezar la que sigue.
// Lo que escribe no pasa por acá: va por _llenarLaPlanilla.js.
//
// En una base sin la 237 o sin la 527, la página del Externo sale igual, sin
// esta parte; sin la 530, sale como antes: solo para ver.

import { rest } from "./_supabase.js";

const filasDe = async r => { const d = r?.ok ? await r.json().catch(() => null) : null; return Array.isArray(d) ? d : []; };
const objetoDe = async r => { const d = r?.ok ? await r.json().catch(() => null) : null; return d && typeof d === "object" && !Array.isArray(d) ? d : null; };
const enteros = ids => [...new Set((ids || []).map(Number).filter(n => Number.isInteger(n) && n > 0))];
const num = v => (v == null || v === "" || Number.isNaN(Number(v)) ? 0 : Number(v));
const c2 = v => Math.round(num(v) * 100) / 100;
const c6 = v => Math.round(num(v) * 1e6) / 1e6;

/** Los pedidos de la página del Externo que son de Liquidaciones. */
export const ES_DE_LA_LIQUIDACION = que => ["liq-planilla"].includes(que);

/** Una planilla se le muestra, con sus números, desde que se envía a revisión. */
export const SE_VE = ["enviada", "aprobada_residente", "revisada_oficina", "aprobada_fiscalizador", "lista_para_pago", "pagada"];
export const seVe = estado => SE_VE.includes(estado);

/** Se deja pasar solo lo nombrado: lo que no está en la lista no viaja. */
export const solo = (fila, campos) => Object.fromEntries(campos.filter(c => fila && fila[c] !== undefined).map(c => [c, fila[c]]));

export const DEL_CONTRATO = ["id", "codigo", "objeto", "fecha", "proveedor_nombre", "proveedor_ruc", "anticipo_pct", "garantia_pct", "iva_pct", "estado", "anticipo_pagado", "anticipo_fecha"];
const DE_LA_PLANILLA = ["id", "contrato_id", "numero", "desde", "hasta", "es_final", "devuelve_garantia", "estado", "actividades", "observaciones",
  "pagado", "pago_fecha", "residente_nombre", "residente_at", "oficina_nombre", "oficina_at"];
export const DE_LA_CUENTA = ["planilla_id", "numero", "estado", "es_final", "base", "iva", "valor", "garantia", "anticipo", "total",
  "adicionales", "adicionales_iva", "descuentos", "devolucion", "saldo_anterior", "total_a_pagar", "pagado"];
export const DEL_RUBRO = ["id", "orden", "es_titulo", "descripcion", "unidad", "contratado", "precio_unitario", "por_planilla", "acumulado", "saldo", "esta", "valor_esta", "valor_acumulado", "pasa"];
export const DE_LO_DEMAS = ["id", "tipo", "orden", "descripcion", "unidad", "cantidad", "precio_unitario", "valor", "valor_calculado", "iva", "precio_aprobado_nombre", "precio_aprobado_at"];
const DE_LA_LISTA = ["id", "numero", "desde", "hasta", "es_final", "estado", "pagado", "pago_fecha", "residente_at", "oficina_at"];
// En qué está una planilla que llena el proveedor (`liq_planilla_entregas`, 530): si la envió a revisión, o si se la devolvieron y con qué nota.
export const DE_LA_ENTREGA = ["estado", "entregada_at", "devuelta_at", "devuelta_texto", "devuelta_nombre"];

/**
 * El contrato como lo ve el Externo: sus totales y la lista de sus planillas.
 * @param detalle    lo que devuelve liq_contrato
 * @param planillas  las filas de liq_planillas de ese contrato
 * @returns null si no hay contrato o está anulado
 */
export function contratoQueVe(detalle, planillas = []) {
  const k = detalle?.contrato;
  if (!k || k.estado === "anulado") return null;
  const cuentas = new Map((detalle.planillas || []).map(c => [Number(c.planilla_id), c]));
  const total = c2(detalle.total), liquidado = c2(detalle.liquidado);
  const anticipoTotal = c2(detalle.anticipo_total), amortizado = c2(detalle.amortizado);
  const lista = [...(Array.isArray(planillas) ? planillas : [])].filter(p => p && p.estado !== "anulada").sort((a, b) => Number(b.numero) - Number(a.numero));
  return {
    contrato: solo(k, DEL_CONTRATO),
    contratado: total,
    liquidado,
    por_liquidar: c2(total - liquidado),
    // EL ANTICIPO ES LO QUE SE LE ENTREGÓ, no un % del contrato (242 de ADMIN, 28/12/2026):
    // `anticipo_total` es la suma de lo entregado. Se muestra cuando hay algo entregado o algo
    // amortizado, tenga o no un % el contrato: el que amortiza «todo en la planilla que sigue»
    // no tiene %, y descuenta igual.
    anticipo: anticipoTotal > 0 || amortizado > 0 ? {
      total: anticipoTotal,
      fecha: k.anticipo_fecha || null,
      amortizado,
      por_amortizar: c2(Math.max(anticipoTotal - amortizado, 0)),
    } : null,
    garantia_retenida: k.garantia_pct == null ? null : c2(detalle.garantia_retenida),
    planillas: lista.filter(p => seVe(p.estado)).map(p => ({
      ...solo(p, DE_LA_LISTA),
      total_a_pagar: c2(cuentas.get(Number(p.id))?.total_a_pagar),
    })),
    // Las que están en borrador: solo el número, para que sepa que viene una.
    en_preparacion: lista.filter(p => p.estado === "borrador").map(p => Number(p.numero)),
  };
}

/**
 * Una planilla como la ve el Externo: lo que va en la hoja de liquidación.
 * @param d  lo que devuelve liq_planilla
 * @returns null si la planilla no se le muestra
 */
export function planillaQueVe(d) {
  const p = d?.planilla, k = d?.contrato;
  if (!p || !k || !seVe(p.estado) || k.estado === "anulado") return null;
  // De las planillas hasta esta, las que se le muestran: esta y las anteriores ya enviadas.
  const seMuestran = new Set([Number(p.numero), ...(d.cuentas || []).filter(c => seVe(c.estado)).map(c => Number(c.numero))]);
  const sale = fila => seMuestran.has(Number(fila?.numero));
  return {
    planilla: solo(p, DE_LA_PLANILLA),
    contrato: solo(k, DEL_CONTRATO),
    cuentas: (d.cuentas || []).filter(sale).map(c => solo(c, DE_LA_CUENTA)),
    rubros: (d.rubros || []).map(r => {
      const todas = r.por_planilla || [];
      const por = todas.filter(sale).map(x => solo(x, ["numero", "cantidad", "valor"]));
      const fila = { ...solo(r, DEL_RUBRO), por_planilla: por };
      if (por.length === todas.length || r.es_titulo) return fila;
      // Hay una anterior en borrador: el acumulado que hizo la base la cuenta. Acá va sin ella,
      // con lo mismo que la base ya calculó para cada planilla que sí se muestra.
      const acumulado = c6(por.reduce((suma, x) => suma + num(x.cantidad), 0));
      return {
        ...fila, acumulado, saldo: c6(num(r.contratado) - acumulado),
        valor_acumulado: c2(por.reduce((suma, x) => suma + num(x.valor), 0)),
        pasa: acumulado > num(r.contratado),
      };
    }),
    otras: (d.otras || []).map(l => solo(l, DE_LO_DEMAS)),
    anticipo_total: c2(d.anticipo_total),
    contrato_total: c2(d.contrato_total),
  };
}

/**
 * Lo que este enlace tiene para LLENAR de un contrato que además se le dejó llenar (530).
 * @param detalle    lo que devuelve liq_contrato
 * @param planillas  las filas de liq_planillas de ese contrato
 * @param entregas   las filas de liq_planilla_entregas de sus borradores
 * @returns { llena, para_llenar: [{ id, numero, entrega }], puede_empezar, siguiente }
 */
export function loQueLlenaDelContrato(detalle, planillas = [], entregas = []) {
  // Un contrato terminado ya no se llena: queda como el de un enlace que solo mira.
  if (detalle?.contrato?.estado !== "vigente") return { llena: false, para_llenar: [], puede_empezar: false, siguiente: null };
  const todas = (Array.isArray(planillas) ? planillas : []).filter(Boolean);
  const vivas = todas.filter(p => p.estado !== "anulada");
  const borradores = vivas.filter(p => p.estado === "borrador").sort((a, b) => Number(a.numero) - Number(b.numero));
  const enQueEsta = new Map((Array.isArray(entregas) ? entregas : []).map(e => [Number(e.planilla_id), e]));
  return {
    llena: true,
    para_llenar: borradores.map(p => ({ id: p.id, numero: Number(p.numero), entrega: enQueEsta.has(Number(p.id)) ? solo(enQueEsta.get(Number(p.id)), DE_LA_ENTREGA) : null })),
    // Las mismas reglas con que la base deja empezar una (liq_externo_empezar): ninguna abierta, ninguna final, y renglones cargados.
    puede_empezar: !borradores.length && !vivas.some(p => p.es_final) && (detalle.rubros || []).some(r => r && !r.es_titulo),
    siguiente: Math.max(0, ...todas.map(p => Number(p.numero) || 0)) + 1,
  };
}

/**
 * Los contratos que le mostraron a este enlace, de SU proyecto y sin anular, y de cada uno si además lo puede llenar.
 * @returns [{ id, llena }]
 */
export async function losDelAcceso(acceso, leer = rest) {
  if (!acceso?.id || !acceso?.lead_id) return [];
  // Con la 530, cada fila dice además si ese enlace puede llenar. En una base sin la 530 la columna no está: se lee sin ella.
  let pedido = await leer(`liq_contrato_accesos?acceso_id=eq.${Number(acceso.id)}&select=contrato_id,llena`);
  if (!pedido?.ok) pedido = await leer(`liq_contrato_accesos?acceso_id=eq.${Number(acceso.id)}&select=contrato_id`);
  const filas = await filasDe(pedido);
  const atados = enteros(filas.map(f => f.contrato_id));
  if (!atados.length) return [];
  const [proyecto] = await filasDe(await leer(`leads?id=eq.${Number(acceso.lead_id)}&select=id,obra_id`));
  if (!proyecto?.obra_id) return [];
  const contratos = await filasDe(await leer(`liq_contratos?id=in.(${atados.join(",")})&obra_id=eq.${Number(proyecto.obra_id)}&estado=neq.anulado&select=id&order=id`));
  const llenan = new Set(filas.filter(f => f.llena === true).map(f => Number(f.contrato_id)));
  return enteros(contratos.map(c => c.id)).map(id => ({ id, llena: llenan.has(id) }));
}

/** Los contratos que este enlace puede ver: los que le mostraron, de SU proyecto y sin anular. */
export async function contratosDelAcceso(acceso, leer = rest) {
  return (await losDelAcceso(acceso, leer)).map(c => c.id);
}

const llamar = (leer, funcion, cuerpo) => leer(`rpc/${funcion}`, { method: "POST", body: JSON.stringify(cuerpo) });

/** Lo que va en la página del Externo: sus contratos, cada uno con sus planillas. Si algo falla, no sale nada de esto. */
export async function liquidacionesDelExterno(acceso, leer = rest) {
  try {
    const suyos = await losDelAcceso(acceso, leer);
    const salida = [];
    for (const { id, llena } of suyos) {
      const [detalle, planillas] = await Promise.all([
        llamar(leer, "liq_contrato", { p_contrato: id }).then(objetoDe),
        leer(`liq_planillas?contrato_id=eq.${id}&select=${DE_LA_LISTA.join(",")}&order=numero`).then(filasDe),
      ]);
      const ve = contratoQueVe(detalle, planillas);
      if (!ve) continue;
      if (!llena) { salida.push(ve); continue; }
      // Además lo puede llenar: sus borradores dejan de ser «en preparación» y pasan a ser los que tiene para llenar.
      const borradores = enteros(planillas.filter(p => p.estado === "borrador").map(p => p.id));
      const entregas = borradores.length
        ? await filasDe(await leer(`liq_planilla_entregas?planilla_id=in.(${borradores.join(",")})&select=planilla_id,${DE_LA_ENTREGA.join(",")}`))
        : [];
      const paraLlenar = loQueLlenaDelContrato(detalle, planillas, entregas);
      salida.push(paraLlenar.llena ? { ...ve, en_preparacion: [], ...paraLlenar } : ve);
    }
    return salida;
  } catch {
    return [];
  }
}

/** Una planilla abierta. Tiene que ser de un contrato que este enlace ve, y estar ya enviada. */
export default async function liquidacionDelExterno(req, res, acceso, leer = rest) {
  const id = Number(req.body?.planillaId);
  const noEsta = () => res.status(404).json({ error: "Esa planilla no está entre las tuyas." });
  if (!Number.isInteger(id) || id <= 0) return noEsta();
  const [fila] = await filasDe(await leer(`liq_planillas?id=eq.${id}&select=id,contrato_id,estado`));
  if (!fila) return noEsta();
  const contratos = await contratosDelAcceso(acceso, leer);
  if (!contratos.includes(Number(fila.contrato_id))) return noEsta();
  if (fila.estado === "borrador") return res.status(409).json({ error: "Esa planilla todavía está en preparación: se va a ver cuando se envíe a revisión." });
  if (!seVe(fila.estado)) return noEsta();
  const ve = planillaQueVe(await objetoDe(await llamar(leer, "liq_planilla", { p_planilla: id })));
  if (!ve) return noEsta();
  return res.status(200).json({ planilla: ve });
}
