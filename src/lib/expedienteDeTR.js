import { supabase } from "./supabase";
import { enlacesArchivos } from "./archivos";
import { construirPDF } from "./exportar";
import { mostrarPdf } from "./abrirPdf";
import { armarExpediente } from "./armarExpediente";
import { armarTodasLasTR } from "./armarTodasLasTR";
import { cambiosDeTR } from "./cambiosDeTR";

// EL EXPEDIENTE DE UNA TR, EN PDF (Hernán, 28/11/2026): la historia completa de
// un gasto —la orden de compra y quién la aprobó, la factura, los pagos, la
// caja chica, los anexos— y detrás, los papeles.
//
// Acá se junta lo que hay en la base y se manda a dibujar; qué dice el
// documento se decide en `armarExpediente.js`, que no consulta nada.

const unicos = xs => [...new Set((xs || []).filter(Boolean).map(Number))];
const traer = async q => { const { data, error } = await q; return error ? [] : data || []; };
// Las agrupaciones a las que va algún renglón entero («act:7»): su nombre no está en lo asignado, que va a sus rubros.
const agrupacionesDe = renglones => (renglones || []).map(r => /^act:(\d+)$/.exec(String(r.destino || ""))?.[1]).filter(Boolean);
const deEstos = (tabla, columnas, campo, ids) => (ids.length ? traer(supabase.from(tabla).select(columnas).in(campo, ids)) : Promise.resolve([]));

/** Todo lo que FOREMAN sabe de una transacción. */
export async function historiaDeTR(tr) {
  const numero = Number(tr);
  if (!(numero > 0)) return { tr: null, ordenes: [], facturas: [], gastos: [] };
  const [ordenes, facturas, gastos] = await Promise.all([
    traer(supabase.from("compras_solicitudes").select("*").eq("tr", numero).order("id")),
    traer(supabase.from("obra_facturas").select("*").eq("tr", numero).order("id")),
    traer(supabase.from("cajas_gastos").select("*").eq("tr", numero).order("id")),
  ]);
  const idsOrden = unicos(ordenes.map(o => o.id));
  const idsFactura = unicos(facturas.map(f => f.id));
  const idsGasto = unicos(gastos.map(g => g.id));
  const idsObra = unicos(facturas.map(f => f.obra_id));

  const condAnexos = [
    idsGasto.length ? `caja_gasto_id.in.(${idsGasto.join(",")})` : "",
    idsFactura.length ? `obra_factura_id.in.(${idsFactura.join(",")})` : "",
    idsOrden.length ? `solicitud_id.in.(${idsOrden.join(",")})` : "",
  ].filter(Boolean);

  // LAS QUE PUEDEN SER EL MISMO PAPEL, en otra TR del proyecto: mismo número
  // o mismo archivo. Con eso el expediente dice «Repetida» igual que Alertas
  // (loQueNoCuadraDeLaTR.js, 26/12/2026).
  const numeros = [...new Set(facturas.map(f => String(f.numero_factura || "").trim()).filter(Boolean))];
  const hashes = [...new Set(facturas.map(f => f.archivo_hash).filter(Boolean))];
  const COMO_REPETIDA = "id,tr,obra_id,ruc,numero_factura,archivo_hash,razon_social,total,fecha,created_at,duplicado_de";
  const parecidasPor = (campo, valores) => (idsObra.length && valores.length
    ? traer(supabase.from("obra_facturas").select(COMO_REPETIDA).in("obra_id", idsObra).in(campo, valores).is("anulada_at", null))
    : Promise.resolve([]));
  const [historial, adjuntos, pendientes, asignaciones, pagos, planillas, obras, cajas, cierres, anexos, renglones, facturaItems, porNumero, porArchivo] = await Promise.all([
    idsOrden.length ? traer(supabase.from("compras_historial").select("*").in("solicitud_id", idsOrden).order("created_at")) : [],
    idsOrden.length ? traer(supabase.from("compras_adjuntos").select("*").in("solicitud_id", idsOrden).order("created_at")) : [],
    idsOrden.length ? traer(supabase.from("compras_pendientes").select("*").in("solicitud_id", idsOrden).order("created_at")) : [],
    deEstos("obra_asignaciones", "*", "factura_id", idsFactura),
    idsFactura.length ? traer(supabase.from("obra_pagos").select("*").in("factura_id", idsFactura).order("fecha")) : [],
    deEstos("planillas", "id,numero,nombre,estado", "id", unicos(facturas.map(f => f.planilla_id))),
    deEstos("obras", "id,lead_id,nombre", "id", idsObra),
    deEstos("cajas_chicas", "id,responsable_nombre,lead_id,proyecto_nombre", "id", unicos(gastos.map(g => g.caja_id))),
    deEstos("cajas_cierres", "id,numero,created_at,cerrado_nombre", "id", unicos(gastos.map(g => g.cierre_id))),
    condAnexos.length ? traer(supabase.from("anexos_de_gasto").select("*").or(condAnexos.join(",")).order("created_at")) : [],
    // Qué se compra con cada orden: los renglones de su cotización, con la cantidad que se pide.
    idsOrden.length ? traer(supabase.from("compras_items")
      .select("id,solicitud_id,adjunto_id,orden,item,descripcion,cantidad,unidad,unitario,monto,aprobado,obra_rubro_id,obra_actividad_id,capitulo")
      .in("solicitud_id", idsOrden).order("adjunto_id").order("orden")) : [],
    // Lo que dice el papel, renglón por renglón (lo leyó NOVA en el control).
    // Con «*»: el destino de cada renglón llega con la 239, y sin ella se lee igual.
    deEstos("obra_factura_items", "*", "factura_id", idsFactura),
    parecidasPor("numero_factura", numeros),
    parecidasPor("archivo_hash", hashes),
  ]);
  const parecidas = [...new Map([...porNumero, ...porArchivo].map(f => [Number(f.id), f])).values()];
  const [rubros, actividades, lineasOC] = await Promise.all([
    deEstos("obra_rubros", "id,numero,descripcion", "id", unicos([...asignaciones, ...renglones].map(a => a.obra_rubro_id))),
    deEstos("obra_actividades", "id,nombre", "id", unicos([...asignaciones, ...renglones].map(a => a.obra_actividad_id).concat(agrupacionesDe(facturaItems)))),
    deEstos("orden_cambio_lineas", "id,orden_id,descripcion", "id", unicos(asignaciones.map(a => a.orden_cambio_linea_id))),
  ]);
  const ordenesOC = await deEstos("ordenes_cambio", "id,codigo,numero", "id", unicos(lineasOC.map(l => l.orden_id)));

  // El proyecto: el de la obra de la factura, el de la orden o el de la caja.
  const leadId = obras[0]?.lead_id ?? ordenes[0]?.lead_id ?? cajas[0]?.lead_id ?? null;
  let proyecto = null;
  if (leadId) {
    const [lead] = await traer(supabase.from("leads").select("id,nombre").eq("id", leadId));
    proyecto = { id: leadId, nombre: lead?.nombre || obras[0]?.nombre || cajas[0]?.proyecto_nombre || "" };
  }
  // EL ROL DE PAGOS de donde salió, con su número y a quién se le pagó.
  const lineasDeRol = await deEstos("obra_rol_lineas", "*", "obra_factura_id", idsFactura);
  const rolesDePago = await deEstos("obra_roles", "id,numero,desde,hasta", "id", unicos(lineasDeRol.map(l => l.rol_id)));
  return { tr: numero, proyecto, ordenes, historial, adjuntos, pendientes, facturas, asignaciones, rubros, actividades,
    pagos, planillas, obras, gastos, cajas, cierres, anexos, renglones, lineasDeRol, rolesDePago, cambios: await cambiosDeTR(numero),
    facturaItems, comprasItems: renglones, lineasOC, ordenesOC, parecidas };
}

/**
 * Arma el expediente de una TR y lo muestra.
 *
 * @returns { error } o { ok, papeles, sinPapel } — `sinPapel` son los archivos
 *   que figuran en la historia y no se pudieron traer del depósito.
 */
export async function abrirExpediente(tr, { onProgreso } = {}) {
  onProgreso?.("Juntando la historia…");
  const historia = await historiaDeTR(tr);
  const e = armarExpediente(historia);
  if (e.vacio) return { error: `No encontré ningún papel de la TR${tr}.` };

  onProgreso?.(e.papeles.length ? `Trayendo ${e.papeles.length} ${e.papeles.length === 1 ? "papel" : "papeles"}…` : "Armando el PDF…");
  const urls = await enlacesArchivos(e.papeles.map(p => p.ruta));
  const adjuntos = e.papeles.map((p, i) => ({ titulo: p.titulo, url: urls[i] })).filter(a => a.url);
  const doc = await construirPDF({
    titulo: e.titulo, subtitulo: e.subtitulo, resumen: e.resumen, bloques: e.bloques,
    adjuntos, indiceAdjuntos: adjuntos.length > 1, pie: e.pie,
    onProgreso: (i, cuantos) => onProgreso?.(`Papel ${i} de ${cuantos}…`),
  });
  mostrarPdf(doc, `${e.nombreArchivo}.pdf`);
  return { ok: true, papeles: adjuntos.length, sinPapel: e.papeles.length - adjuntos.length };
}

/**
 * EL EXPEDIENTE A LA VISTA, en «Revisar la TR» (Hernán, 26/12/2026: «es el
 * expediente, a ver en qué se asignó en control, y poder editar»). Las hojas
 * de la historia sin los papeles detrás, que se vuelven a armar cada vez que se
 * cambia algo; los papeles se muestran aparte y se traen una sola vez.
 *
 * @returns { vacio } o { doc, papeles: [{ titulo, ruta }], nombreArchivo, noCuadra }
 *   — `noCuadra`: lo que falta o no cuadra, la misma lista que Alertas.
 */
export async function resumenDelExpediente(tr) {
  const e = armarExpediente(await historiaDeTR(tr));
  if (e.vacio) return { vacio: true };
  const doc = await construirPDF({ titulo: e.titulo, subtitulo: e.subtitulo, resumen: e.resumen, bloques: e.bloques, pie: e.pie });
  return { doc, papeles: e.papeles, nombreArchivo: e.nombreArchivo, noCuadra: e.noCuadra || [] };
}

// De a tantas, para que la dirección de cada consulta no sea demasiado larga.
const TANDA = 150;
async function enTandas(tabla, columnas, campo, ids) {
  const salida = [];
  for (let i = 0; i < ids.length; i += TANDA) salida.push(...await traer(supabase.from(tabla).select(columnas).in(campo, ids.slice(i, i + TANDA))));
  return salida;
}
// Con columnas que pueden no estar todavía en la base (la 239, la 240): se
// prueba con todas y, si falla, con las de antes, hasta sin ninguna.
async function enTandasConLasNuevas(tabla, columnas, nuevas, campo, ids) {
  const [estas, ...antes] = nuevas;
  if (!estas) return enTandas(tabla, columnas, campo, ids);
  const salida = [];
  for (let i = 0; i < ids.length; i += TANDA) {
    const { data, error } = await supabase.from(tabla).select(`${columnas},${estas}`).in(campo, ids.slice(i, i + TANDA));
    if (error) return enTandasConLasNuevas(tabla, columnas, antes, campo, ids);
    salida.push(...(data || []));
  }
  return salida;
}

/**
 * EL PDF DE TODAS, con su reparto y sin papeles detrás (Hernán, 25/12/2026).
 * Ver lib/armarTodasLasTR.js.
 *
 * @param lista  las TR que se están viendo: [{ tr, codigo }]
 * @returns { error } o { ok, cuantas }
 */
export async function abrirTodasLasTR(lista = [], { proyecto = "", onProgreso } = {}) {
  const numeros = unicos((lista || []).map(t => t.tr));
  if (!numeros.length) return { error: "En la lista no hay ninguna TR con número." };
  onProgreso?.(`Juntando ${numeros.length} TR…`);
  const [facturas, ordenes, gastos] = await Promise.all([
    enTandasConLasNuevas("obra_facturas", "id,tr,obra_id,clase,numero_factura,razon_social,detalle,fecha,total,subtotal_0,subtotal_5,subtotal_15,anulada_at,planilla_id,origen",
      ["renglones_asignados,revisada_at,revisada_por,revisada_huella", "renglones_asignados"], "tr", numeros),
    enTandas("compras_solicitudes", "id,tr,lead_id,proveedor,descripcion,factura_id,estado,monto,monto_estimado", "tr", numeros),
    enTandas("cajas_gastos", "id,tr,caja_id,proveedor,descripcion,monto", "tr", numeros),
  ]);
  const idsFactura = unicos(facturas.map(f => f.id));
  const idsOrden = unicos(ordenes.map(o => o.id));
  onProgreso?.("Trayendo los renglones y lo asignado…");
  const [asignaciones, facturaItems, comprasItems, adjuntos, pagos, planillas] = await Promise.all([
    enTandas("obra_asignaciones", "id,factura_id,obra_rubro_id,obra_actividad_id,capitulo,orden_cambio_linea_id,monto", "factura_id", idsFactura),
    enTandas("obra_factura_items", "*", "factura_id", idsFactura),
    enTandas("compras_items", "id,solicitud_id,adjunto_id,orden,item,descripcion,cantidad,unidad,monto,obra_rubro_id,obra_actividad_id,capitulo", "solicitud_id", idsOrden),
    enTandas("compras_adjuntos", "id,solicitud_id,tipo,es_factura,papel_es", "solicitud_id", idsOrden),
    enTandas("obra_pagos", "id,factura_id,monto", "factura_id", idsFactura),
    enTandas("planillas", "id,numero", "id", unicos(facturas.map(f => f.planilla_id))),
  ]);
  const [rubros, actividades, lineasOC] = await Promise.all([
    enTandas("obra_rubros", "id,numero,descripcion", "id", unicos([...asignaciones, ...comprasItems].map(a => a.obra_rubro_id))),
    enTandas("obra_actividades", "id,nombre", "id", unicos([...asignaciones, ...comprasItems].map(a => a.obra_actividad_id).concat(agrupacionesDe(facturaItems)))),
    enTandas("orden_cambio_lineas", "id,orden_id,descripcion", "id", unicos(asignaciones.map(a => a.orden_cambio_linea_id))),
  ]);
  const ordenesOC = await enTandas("ordenes_cambio", "id,codigo,numero", "id", unicos(lineasOC.map(l => l.orden_id)));
  const e = armarTodasLasTR({ lista, facturas, ordenes, gastos, asignaciones, facturaItems, comprasItems, adjuntos,
    rubros, actividades, lineasOC, ordenesOC, planillas, pagos, proyecto });
  if (e.vacio) return { error: "En la lista no hay ninguna TR con número." };
  onProgreso?.(`Armando el PDF de ${e.cuantas} TR…`);
  const doc = await construirPDF({ titulo: e.titulo, subtitulo: e.subtitulo, resumen: e.resumen, bloques: e.bloques, pie: e.pie });
  mostrarPdf(doc, `${e.nombreArchivo}.pdf`);
  return { ok: true, cuantas: e.cuantas };
}
