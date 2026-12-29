import { useState, useEffect, useMemo } from "react";
import { colors } from "../../theme/colors";
import { abrirArchivo } from "../../lib/archivos";
import * as datos from "./datos";
import { plata, fechaCorta, papelResponde } from "./reglas";
import { Boton } from "./piezas";

// TOMAR UN PAPEL DEL CONTROL (Hernán, 28/12/2026: «en las planillas incluir
// anexos, dibujos, facturas, etc. que justifiquen lo que se está cobrando o
// cualquier reducción»). La factura que ya está cargada en el control de la
// obra se anexa sin subirla de nuevo: se elige su TR acá, al costado, con el
// buscador. La planilla guarda de qué TR salió y abre el papel que el control
// tiene hoy.

export default function PapelesDelControl({ obraId, para, tomados = [], onElegir, onCerrar }) {
  const [papeles, setPapeles] = useState(null);
  const [error, setError] = useState("");
  const [busca, setBusca] = useState("");
  const [ocupado, setOcupado] = useState(null);

  useEffect(() => {
    let vivo = true;
    datos.papelesDelControl(obraId).then(r => { if (vivo) { setPapeles(r.papeles); setError(r.error || ""); } });
    return () => { vivo = false; };
  }, [obraId]);

  const ya = useMemo(() => new Set(tomados.map(Number)), [tomados]);
  const lista = useMemo(() => (papeles || []).filter(f => papelResponde(f, busca)), [papeles, busca]);
  const MAX = 80;

  const elegir = async f => {
    setOcupado(f.id);
    try { await onElegir(f); } finally { setOcupado(null); }
  };

  return (
    <div className="presupuesto-flotante papeles-del-control" role="dialog" aria-label="Tomar un papel del control" style={{ width: 430 }}>
      <div style={{ display: "flex", flexDirection: "column", minHeight: 0, fontFamily: colors.font, color: colors.ink }}>
        <div style={{ padding: "12px 14px 10px", borderBottom: `1px solid ${colors.border}` }}>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 800 }}>Tomar un papel del control</div>
              <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 2, overflowWrap: "anywhere" }}>Va como anexo de: <b>{para}</b></div>
            </div>
            <button type="button" aria-label="Cerrar" onClick={onCerrar}
              style={{ border: "none", background: "none", color: colors.muted, cursor: "pointer", fontSize: 20, lineHeight: 1, padding: "2px 4px" }}>×</button>
          </div>
          <input autoFocus value={busca} onChange={e => setBusca(e.target.value)} aria-label="Buscar un papel del control"
            placeholder="TR, proveedor, número o monto"
            style={{ width: "100%", boxSizing: "border-box", marginTop: 10, border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 14, fontFamily: colors.font, outline: "none" }} />
        </div>
        <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "4px 14px 12px" }}>
          {error && <div style={{ color: colors.danger, fontSize: 13, padding: "10px 0" }}>{error}</div>}
          {papeles == null && <div style={{ color: colors.muted, fontSize: 13.5, padding: "14px 0" }}>Buscando los papeles del control…</div>}
          {papeles != null && !papeles.length && !error && (
            <div style={{ color: colors.muted, fontSize: 13.5, padding: "14px 0" }}>En el control de esta obra todavía no hay ninguna TR con su papel cargado.</div>
          )}
          {papeles != null && papeles.length > 0 && !lista.length && (
            <div style={{ color: colors.muted, fontSize: 13.5, padding: "14px 0" }}>Ninguna TR con papel responde a «{busca}».</div>
          )}
          {lista.slice(0, MAX).map(f => (
            <div key={f.id} className="papel-del-control" style={{ padding: "9px 0", borderBottom: `1px solid ${colors.neutralSoft}` }}>
              <div style={{ fontSize: 13.5, overflowWrap: "anywhere" }}>
                <b>{f.tr ? `TR${f.tr}` : "Sin TR"}</b> · {f.razon_social || "sin nombre"}
              </div>
              <div style={{ fontSize: 12.5, color: colors.inkSoft, overflowWrap: "anywhere" }}>
                {[f.numero_factura ? `N° ${f.numero_factura}` : null, fechaCorta(f.fecha) || null, f.total != null ? plata(f.total) : null, f.detalle].filter(Boolean).join(" · ")}
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                <Boton tono="brand" chico ocupado={ocupado === f.id} onClick={() => elegir(f)}>Anexar</Boton>
                <Boton tono="borde" chico onClick={() => abrirArchivo(f.archivo_url, { nombre: f.archivo_nombre || datos.nombreDelPapel(f) })}>Ver el papel</Boton>
                {ya.has(Number(f.id)) && <span style={{ fontSize: 12, color: colors.success, fontWeight: 600 }}>✓ Ya está anexado ahí</span>}
              </div>
            </div>
          ))}
          {lista.length > MAX && <div style={{ fontSize: 12.5, color: colors.inkSoft, padding: "10px 0" }}>Se muestran {MAX} de {lista.length}: escribí algo más para afinar.</div>}
        </div>
      </div>
    </div>
  );
}
