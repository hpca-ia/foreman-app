import { useState, useEffect, useMemo, useRef } from "react";
import { ArrowLeft, Search, X, FileText, ChevronRight, ChevronDown } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Traza from "../../components/Traza";
import { conTraza } from "../../lib/origenes";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { abrirArchivo } from "../../lib/archivos";
import { fmt } from "./calculos";
import { CLASES_DOC } from "./pagos";
import { proveedoresDeTodo, totalesDeTodo, buscar } from "./proveedoresGlobal";
import { ordenesPorPagarSinDocumento, conOrdenesPorPagar } from "./ordenesPorPagar.js";

// TODOS LOS PROVEEDORES, DE TODAS LAS OBRAS.
//
// Adentro de una obra, la pestaña Proveedores contesta "¿cuánto le debo acá?".
// Esta contesta la pregunta con la que se negocia: cuánto le compramos a este
// proveedor en total, en cuántos proyectos, y qué le compró cada uno. Repartido
// por obra no lo sabe nadie —y el proveedor sí lo sabe—.

const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "2-digit" }) : "");

export default function ProveedoresDeTodo({ obras = [], nombreDeObra, onVolver }) {
  const [facturas, setFacturas] = useState([]);
  const [pagos, setPagos] = useState([]);
  // Las órdenes compradas de esas obras: lo que se debe y todavía no tiene documento.
  const [compras, setCompras] = useState({ solicitudes: [], adjuntos: [] });
  const [cargando, setCargando] = useState(true);
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(null);       // clave del proveedor
  const [obraAbierta, setObraAbierta] = useState(null); // `${clave}-${obraId}`

  const ids = useMemo(() => obras.map(o => o.id), [obras]);
  const obrasRef = useRef(obras);
  obrasRef.current = obras;

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true);
      if (!ids.length) { setFacturas([]); setPagos([]); setCargando(false); return; }
      const [{ data: fs }, { data: ps }, { data: pls }] = await Promise.all([
        supabase.from("obra_facturas").select("*").in("obra_id", ids),
        supabase.from("obra_pagos").select("factura_id,monto,nota_credito_id").in("obra_id", ids),
        supabase.from("planillas").select("id,numero,nombre,estado").in("obra_id", ids),
      ]);
      if (!vivo) return;
      // Sin las anuladas: no son compras a nadie (migración 204).
      const cuentan = (fs || []).filter(x => !x.anulada_at);
      setFacturas(cuentan); setPagos(ps || []); setCargando(false);
      // Después de mostrar, como la traza: si falla, los totales quedan como estaban.
      const leads = obrasRef.current.map(o => o.lead_id).filter(x => x != null);
      if (leads.length) {
        (async () => {
          const { data: ss } = await supabase.from("compras_solicitudes").select("*")
            .in("lead_id", leads).in("estado", ["comprada", "recibida"]);
          const deEsas = (ss || []).map(x => x.id);
          const { data: ad } = deEsas.length
            ? await supabase.from("compras_adjuntos").select("id,solicitud_id,monto,proveedor,tipo").in("solicitud_id", deEsas)
            : { data: [] };
          if (vivo) setCompras({ solicitudes: ss || [], adjuntos: ad || [] });
        })().catch(() => {});
      } else setCompras({ solicitudes: [], adjuntos: [] });
      // Cada documento con su traza (TR, orden de compra o caja, planilla).
      // Después de mostrar: si falla, la lista queda como estaba.
      const leadPorObra = {};
      obrasRef.current.forEach(o => { leadPorObra[o.id] = o.lead_id; });
      conTraza(cuentan, null, pls || [], leadPorObra).then(con => { if (vivo) setFacturas(con); }, () => {});
    })();
    return () => { vivo = false; };
  }, [ids]);

  // Lo «por pagar» de una orden suma aunque le falte el documento (Hernán, 3/12/2026).
  const ordenesSinDocumento = useMemo(
    () => ordenesPorPagarSinDocumento({ ...compras, facturas, pagos }),
    [compras, facturas, pagos]);
  const sinDocumento = ordenesSinDocumento.reduce((t, o) => t + o.monto, 0);
  const cuentas = useMemo(
    () => conOrdenesPorPagar(proveedoresDeTodo(facturas, pagos, nombreDeObra), ordenesSinDocumento,
      (clave, o) => ({ clave, ruc: o.ruc || "", nombre: o.proveedor || "Sin proveedor", comprado: 0, pagado: 0, saldo: 0, credito: 0, aOficina: 0, documentos: 0, obras: [] })),
    [facturas, pagos, nombreDeObra, ordenesSinDocumento]);
  const obraDeLaOrden = o => nombreDeObra(o.obraId ?? obras.find(x => x.lead_id === o.leadId)?.id) || "Obra";
  const vistas = buscar(cuentas, texto);
  const totales = totalesDeTodo(cuentas);

  return (
    <div style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" onClick={onVolver}><ArrowLeft size={13} /> Obras</Button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>Proveedores</div>
          <div style={{ fontSize: 11, color: colors.muted }}>
            Todo lo comprado en {obras.length} {obras.length === 1 ? "obra" : "obras"}, junto por proveedor
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", background: colors.bg, borderRadius: colors.radiusMd, padding: "11px 14px", marginBottom: 12 }}>
        <Dato titulo="PROVEEDORES" valor={totales.proveedores} moneda={false} />
        <Dato titulo="COMPRADO" valor={totales.comprado} />
        <Dato titulo="PAGADO" valor={totales.pagado} color={colors.success} />
        <Dato titulo="POR PAGAR" valor={totales.saldo} color={totales.saldo > 0.005 ? colors.danger : colors.muted} />
        {totales.aOficina > 0.005 && <Dato titulo="PASÓ A OFICINA" valor={totales.aOficina} color={colors.inkSoft} />}
        {totales.credito > 0.005 && <Dato titulo="CRÉDITO A FAVOR" valor={totales.credito} color={colors.success} />}
      </div>
      {ordenesSinDocumento.length > 0 && (
        <div className="ordenes-sin-documento" style={{ fontSize: 11.5, color: colors.warning, marginTop: -6, marginBottom: 12, lineHeight: 1.5 }}>
          «POR PAGAR» incluye ${fmt(sinDocumento)} de {ordenesSinDocumento.length === 1 ? "1 orden de compra a la que" : `${ordenesSinDocumento.length} órdenes de compra a las que`} todavía le{ordenesSinDocumento.length === 1 ? "" : "s"} falta su documento en el control. Están en la cuenta de su proveedor.
        </div>
      )}

      <div style={{ ...inputStyle, display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
        <Search size={13} color={colors.muted} />
        <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Buscar por nombre o RUC…"
          style={{ border: "none", outline: "none", background: "transparent", fontSize: 12.5, fontFamily: colors.font, color: colors.ink, flex: 1, minWidth: 0 }} />
        {texto && <button onClick={() => setTexto("")} style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 0 }}><X size={13} /></button>}
      </div>

      {cargando ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Juntando las facturas de todas las obras…</div>
      ) : !vistas.length ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 20px", fontSize: 13, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          {cuentas.length ? "Ningún proveedor con ese nombre o RUC." : "Todavía no hay facturas cargadas."}
        </div>
      ) : vistas.map(c => {
        const esta = abierto === c.clave;
        return (
          <div key={c.clave} style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "11px 13px", marginBottom: 8 }}>
            <div onClick={() => setAbierto(esta ? null : c.clave)}
              style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", flexWrap: "wrap" }}>
              {esta ? <ChevronDown size={14} color={colors.muted} /> : <ChevronRight size={14} color={colors.muted} />}
              <div style={{ flex: 1, minWidth: 150 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere" }}>{c.nombre}</div>
                <div style={{ fontSize: 10.5, color: colors.muted }}>
                  {c.ruc || "sin RUC"} · {c.documentos} {c.documentos === 1 ? "documento" : "documentos"} ·{" "}
                  {c.obras.length} {c.obras.length === 1 ? "obra" : "obras"}
                  {c.ordenes.length > 0 && <span style={{ color: colors.warning }}> · {c.ordenes.length === 1 ? "1 orden de compra sin su documento" : `${c.ordenes.length} órdenes de compra sin su documento`}</span>}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: colors.ink }}>${fmt(c.comprado)}</div>
                <div style={{ fontSize: 10.5, color: c.saldo > 0.005 ? colors.danger : c.aOficina > 0.005 ? colors.inkSoft : colors.success }}>
                  {c.saldo > 0.005 ? `debemos $${fmt(c.saldo)}` : c.aOficina > 0.005 ? "" : "al día"}
                  {c.aOficina > 0.005 && <span style={{ color: colors.inkSoft }}>{c.saldo > 0.005 ? " · " : ""}${fmt(c.aOficina)} pasaron a Oficina</span>}
                  {c.credito > 0.005 && <span style={{ color: colors.success }}> · ${fmt(c.credito)} a favor</span>}
                </div>
              </div>
            </div>

            {esta && (
              <div style={{ marginTop: 9, paddingTop: 8, borderTop: `1px solid ${colors.neutralSoft}` }}>
                {c.obras.map(o => {
                  const clave = `${c.clave}-${o.obraId}`;
                  const abierta = obraAbierta === clave;
                  return (
                    <div key={clave}>
                      <div onClick={() => setObraAbierta(abierta ? null : clave)}
                        style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", cursor: "pointer", borderTop: `1px solid ${colors.neutralSoft}` }}>
                        {abierta ? <ChevronDown size={12} color={colors.muted} /> : <ChevronRight size={12} color={colors.muted} />}
                        <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: colors.ink, overflowWrap: "anywhere" }}>{o.nombre}</span>
                        <span style={{ fontSize: 10.5, color: colors.muted }}>
                          {o.documentos.length} {o.documentos.length === 1 ? "documento" : "documentos"}
                        </span>
                        <span style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>${fmt(o.comprado)}</span>
                      </div>

                      {abierta && o.documentos.map(d => (
                        <div key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0 4px 20px", fontSize: 11.5, flexWrap: "wrap" }}>
                          <span style={{ color: colors.muted, minWidth: 62 }}>{dia(d.fecha)}</span>
                          <span style={{ fontSize: 9.5, fontWeight: 700, color: d.esCredito ? colors.success : colors.muted, letterSpacing: 0.3 }}>
                            {(CLASES_DOC[d.clase] || CLASES_DOC.factura).label.toUpperCase()}
                          </span>
                          <span style={{ flex: 1, minWidth: 110, color: colors.inkSoft, overflowWrap: "anywhere" }}>
                            {d.numero_factura ? `${d.numero_factura} · ` : ""}{d.detalle || "sin detalle"}
                            {d._traza && <Traza t={d._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                          </span>
                          {d.archivo_url && (
                            <button onClick={() => abrirArchivo(d.archivo_url, { nombre: d.archivo_nombre })} title={d.archivo_nombre || "Ver el respaldo"}
                              style={{ background: "none", border: "none", color: colors.inkSoft, cursor: "pointer", display: "flex", padding: 0 }}>
                              <FileText size={13} />
                            </button>
                          )}
                          <span style={{ fontWeight: 600, color: d.esCredito ? colors.success : colors.ink }}>
                            {d.esCredito ? `a favor $${fmt(Math.abs(d.total))}` : `$${fmt(d.total)}`}
                          </span>
                          {!d.esCredito && d.saldo > 0.005 && (
                            <span style={{ fontSize: 10.5, color: colors.danger }}>falta ${fmt(d.saldo)}</span>
                          )}
                          {d.aOficina > 0.005 && <span style={{ fontSize: 10.5, color: colors.inkSoft }}>${fmt(d.aOficina)} pasaron a Oficina</span>}
                        </div>
                      ))}
                    </div>
                  );
                })}
                {c.ordenes.map(o => (
                  <div key={`orden-${o.id}`} className="orden-de-la-cuenta" style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "6px 0", borderTop: `1px solid ${colors.neutralSoft}`, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.warning, letterSpacing: 0.3 }}>ORDEN DE COMPRA</span>
                    <span style={{ flex: 1, minWidth: 120, fontSize: 12.5, color: colors.ink, overflowWrap: "anywhere" }}>
                      {o.numero} · {obraDeLaOrden(o)} · {o.descripcion} <span style={{ color: colors.warning, fontSize: 11.5 }}>· {o.falta}</span>
                    </span>
                    <span style={{ fontSize: 10.5, color: colors.danger, whiteSpace: "nowrap" }}>falta ${fmt(o.monto)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Dato({ titulo, valor, color, moneda = true }) {
  return (
    <div>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>{titulo}</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: color || colors.ink }}>{moneda ? `$${fmt(valor)}` : valor}</div>
    </div>
  );
}
