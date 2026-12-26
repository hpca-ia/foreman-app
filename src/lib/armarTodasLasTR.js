// EL PDF DE TODAS LAS TR, con su reparto (Hernán, 25/12/2026: «verlas todas en
// listado, y que al abrir su PDF, o el de todas, ver también esa TR, cómo está
// atomizada según su documento y a dónde se asignó en el presupuesto; así se
// puede manualmente ver errores»).
//
// Lo que aprobó: un solo PDF con las TR que se están viendo en «Ver todas» (con
// su filtro y su buscador), cada una con su historia corta y su reparto, SIN
// los papeles detrás: en el Aeropuerto son más de 500 y serían cientos de
// hojas. El de cada TR sigue llevando sus papeles.
//
// Arriba van las que tienen algo que mirar, con qué; después cada TR por
// número; al final, las que todavía no tienen documento en el control.
//
// Acá no se consulta nada: lo junta lib/expedienteDeTR.js (abrirTodasLasTR).

import { codigoODC, codigoCC, codigoPL } from "./trazabilidad.js";
import { dia } from "./armarExpediente.js";
import { repartoDeLaTR, cuentaEnTexto, filasDeRenglones, plata, revisionDeLaTR, revisadaEnTexto } from "./repartoDeLaTR.js";

const n = v => Number(v) || 0;
const limpio = v => String(v ?? "").trim();
const corto = (s, max = 48) => (limpio(s).length > max ? `${limpio(s).slice(0, max - 1)}…` : limpio(s));
const CLASE = { factura: "Factura", nota_venta: "Nota de venta", recibo: "Recibo", pasaje: "Pasaje", anticipo: "Anticipo",
  nota_credito: "Nota de crédito", proforma: "Proforma" };
const de = (lista, campo, ids) => (lista || []).filter(x => ids.has(Number(x[campo])));

/**
 * @param d { lista: [{ tr, codigo }], facturas, ordenes, gastos, asignaciones, facturaItems,
 *            comprasItems, adjuntos, rubros, actividades, lineasOC, ordenesOC, planillas, pagos, proyecto }
 * @returns { vacio } o { titulo, nombreArchivo, subtitulo, resumen, bloques, pie, cuantas }
 */
export function armarTodasLasTR(d = {}) {
  const lista = (d.lista || []).filter(t => Number(t.tr) > 0);
  if (!lista.length) return { vacio: true };
  const nombres = { rubros: d.rubros || [], actividades: d.actividades || [], lineasOC: d.lineasOC || [], ordenesOC: d.ordenesOC || [] };
  const plDe = new Map((d.planillas || []).map(p => [Number(p.id), p]));

  const conAlgo = [], sinDocumento = [], porTR = [];
  let revisadas = 0;
  [...lista].sort((a, b) => n(a.tr) - n(b.tr)).forEach(t => {
    const tr = Number(t.tr);
    const facturas = (d.facturas || []).filter(f => Number(f.tr) === tr);
    const ordenes = (d.ordenes || []).filter(o => Number(o.tr) === tr);
    const gastos = (d.gastos || []).filter(g => Number(g.tr) === tr);
    const idsF = new Set(facturas.map(f => Number(f.id)));
    const idsO = new Set(ordenes.map(o => Number(o.id)));
    const codigo = limpio(t.codigo) || `TR${tr}`;
    const entro = [...ordenes.map(o => codigoODC(o.id)), ...[...new Set(gastos.map(g => g.caja_id))].map(id => codigoCC(id)),
      ...(facturas.some(f => f.origen === "rol") ? ["ROL"] : [])].join(" · ") || "Directo en el control";
    const r = repartoDeLaTR({
      ...nombres, facturas, ordenes,
      asignaciones: de(d.asignaciones, "factura_id", idsF), facturaItems: de(d.facturaItems, "factura_id", idsF),
      comprasItems: de(d.comprasItems, "solicitud_id", idsO), adjuntos: de(d.adjuntos, "solicitud_id", idsO),
    });
    const vivas = facturas.filter(f => !f.anulada_at);
    const proveedor = limpio(vivas[0]?.razon_social) || limpio(ordenes[0]?.proveedor) || limpio(gastos[0]?.proveedor) || "sin proveedor";
    if (!r) {
      const anulada = facturas.length > 0;
      sinDocumento.push([codigo, entro, corto(proveedor, 34),
        anulada ? "Su documento está anulado" : corto(limpio(ordenes[0]?.descripcion) || limpio(gastos[0]?.descripcion) || "—", 60),
        plata(ordenes.reduce((s, o) => s + n(o.monto || o.monto_estimado), 0) + gastos.reduce((s, g) => s + n(g.monto), 0))]);
      return;
    }
    // Con el ✓ de «Revisada» vigente, no está entre las para mirar: él dijo que está bien así.
    const rev = revisionDeLaTR({ facturas, asignaciones: de(d.asignaciones, "factura_id", idsF), renglones: de(d.facturaItems, "factura_id", idsF) });
    if (rev) revisadas += 1;
    if (r.avisos.length && !rev) conAlgo.push([codigo, corto(proveedor, 34), r.avisos.join(" ")]);
    const pagado = (d.pagos || []).filter(p => idsF.has(Number(p.factura_id))).reduce((s, p) => s + n(p.monto), 0);
    const historia = vivas.map(f => {
      const pl = f.planilla_id ? plDe.get(Number(f.planilla_id)) : null;
      return `${CLASE[f.clase || "factura"] || "Documento"} ${limpio(f.numero_factura) ? `N° ${limpio(f.numero_factura)}` : "sin número"}`
        + `${f.fecha ? ` del ${dia(f.fecha)}` : ""} · ${pl ? codigoPL(pl.numero) : "sin planilla"}`;
    }).join(" · ");
    const varios = r.reparto.length > 1 || !r.renglones.length;
    porTR.push({
      titulo: `${codigo} · ${entro} · ${corto(proveedor)}${rev ? " · REVISADA" : ""}`,
      columnas: ["Cant.", "Renglón", "Sin IVA", "Asignado a"],
      filas: r.renglones.length ? filasDeRenglones(r)
        : [["—", "Sin renglones leídos", plata(r.cuenta.base || r.cuenta.total), r.reparto.map(x => x.destino).join(" · ") || "SIN ASIGNAR"]],
      anchos: { 0: { cellWidth: 52 }, 2: { cellWidth: 62, halign: "right" }, 3: { cellWidth: 160 } },
      nota: [
        rev ? `${revisadaEnTexto(rev)}: está bien así.` : "",
        `${historia} · pagado ${plata(pagado)}.`,
        varios && r.reparto.length ? `Asignada a: ${r.reparto.map(x => `${x.destino} ${plata(x.monto)}`).join(" · ")}.` : "",
        cuentaEnTexto(r),
      ].filter(Boolean).join(" "),
    });
  });

  const bloques = [];
  if (conAlgo.length) {
    bloques.push({
      titulo: "Para mirar: las que no cuadran",
      columnas: ["TR", "Proveedor", "Qué mirar"],
      filas: conAlgo,
      anchos: { 0: { cellWidth: 70 }, 1: { cellWidth: 130 } },
    });
  }
  bloques.push(...porTR);
  if (sinDocumento.length) {
    bloques.push({
      titulo: "Todavía sin documento en el control",
      columnas: ["TR", "Entró", "Proveedor", "Qué", "Monto"],
      filas: sinDocumento,
      anchos: { 0: { cellWidth: 70 }, 4: { cellWidth: 64, halign: "right" } },
    });
  }
  const proyecto = limpio(d.proyecto);
  const titulo = "Las TR y su reparto";
  return {
    titulo, nombreArchivo: `${titulo}${proyecto ? ` — ${proyecto}` : ""}`, cuantas: lista.length,
    subtitulo: [proyecto, "cada documento renglón por renglón y a dónde se asignó en el presupuesto"].filter(Boolean).join(" · "),
    resumen: [
      { label: "Transacciones", valor: String(lista.length) },
      { label: "Para mirar", valor: String(conAlgo.length) },
      { label: "Revisadas", valor: String(revisadas) },
      { label: "Sin documento todavía", valor: String(sinDocumento.length) },
    ],
    bloques, pie: { elemento: titulo, proyecto },
  };
}
