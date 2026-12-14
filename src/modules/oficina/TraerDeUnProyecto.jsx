import { useRef, useState } from "react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "../controlObra/calculos";
import { deudasDeUnProyecto, traerDeudas } from "./oficina";
import { sumaDeLosElegidos } from "./deudasDeOficina.js";
import { mini, lbl, tabla, enlace } from "./piezasDeOficina";

// LO QUE DEBE UN PROYECTO QUE ESTÁ CERRANDO, para pasarlo a Cuentas por pagar.
//
// Es la misma lista que su pestaña Proveedores: cada documento con lo que le falta.
// Lo que pasa deja de ser deuda del proyecto y queda como costo de la obra; no se
// anota ningún pago, porque de su caja no salió plata.

const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function TraerDeUnProyecto({ proyectos, currentUser, onListo, onCerrar }) {
  const [leadId, setLeadId] = useState("");
  const [debe, setDebe] = useState(null);             // { docs, ordenes }
  const [elegidos, setElegidos] = useState(new Set());
  const [ocupado, setOcupado] = useState("");
  const [falta, setFalta] = useState("");
  const pedido = useRef(0);
  const nombre = proyectos.find(p => String(p.id) === leadId)?.nombre || "";

  async function elegirProyecto(id) {
    const este = ++pedido.current;
    setLeadId(id); setDebe(null); setElegidos(new Set()); setFalta("");
    if (!id) return;
    setOcupado("Buscando lo que debe…");
    const r = await deudasDeUnProyecto(Number(id));
    // Se eligió otro mientras tanto.
    if (este !== pedido.current) return;
    setOcupado("");
    if (r.error) setFalta(r.error); else setDebe(r);
  }
  const marcar = id => setElegidos(e => { const otro = new Set(e); if (otro.has(id)) otro.delete(id); else otro.add(id); return otro; });
  async function pasar() {
    if (!elegidos.size) { setFalta("Elegí al menos una."); return; }
    setOcupado("Pasando…"); setFalta("");
    const mal = await traerDeudas(debe.docs.filter(d => elegidos.has(d.factura_id)), currentUser);
    setOcupado("");
    if (mal) { setFalta(mal); return; }
    onListo();
  }
  const docs = debe?.docs || [], ordenes = debe?.ordenes || [];
  const todas = docs.length > 0 && elegidos.size === docs.length;

  return (
    <div className="traer-de-un-proyecto" style={{ ...tabla, background: colors.bg, padding: 12, marginBottom: 16, display: "grid", gap: 10 }}>
      <div style={{ maxWidth: 420 }}>
        <label style={lbl}>DE QUÉ PROYECTO</label>
        <select aria-label="De qué proyecto se trae" value={leadId} onChange={e => elegirProyecto(e.target.value)} style={mini}>
          <option value="">Elegir…</option>
          {proyectos.map(p => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}
        </select>
      </div>
      {debe && !docs.length && !ordenes.length && <div style={{ fontSize: 12.5, color: colors.inkSoft }}>{nombre} no le debe nada a nadie.</div>}
      {docs.length > 0 && (
        <div>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 12, color: colors.inkSoft, marginBottom: 6 }}>
            <span>Elegí las que pasan a Oficina.</span>
            <button type="button" onClick={() => { setFalta(""); setElegidos(todas ? new Set() : new Set(docs.map(d => d.factura_id))); }} style={{ ...enlace, padding: 0 }}>{todas ? "Ninguna" : "Elegir todas"}</button>
          </div>
          <div style={tabla}>
            {docs.map((d, i) => (
              <label key={d.factura_id} className="deuda-para-traer" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 12px", borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", cursor: "pointer" }}>
                <input type="checkbox" aria-label={`Pasar ${d.acreedor} ${fmt(d.monto)}`} checked={elegidos.has(d.factura_id)} onChange={() => { setFalta(""); marcar(d.factura_id); }} style={{ width: 17, height: 17, marginTop: 1, flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere" }}>{d.acreedor}</span>
                  <span style={{ display: "block", fontSize: 11, color: colors.muted, lineHeight: 1.45, overflowWrap: "anywhere" }}>{[d.concepto, d.numero && `N° ${d.numero}`, dia(d.fecha)].filter(Boolean).join(" · ")}</span>
                  {d.autorizado > 0.005 && elegidos.has(d.factura_id) && (
                    <span style={{ display: "block", fontSize: 11, color: colors.warning, lineHeight: 1.45 }}>Tiene ${fmt(d.autorizado)} autorizados o pedidos en la obra, sin pagar: al pasar quedan sin efecto, y acá se aprueba de nuevo.</span>
                  )}
                </span>
                <span style={{ textAlign: "right", flexShrink: 0 }}>
                  <span style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: colors.ink }}>${fmt(d.monto)}</span>
                  {d.pagado > 0.005 && <span style={{ display: "block", fontSize: 10.5, color: colors.muted }}>de ${fmt(d.total)}</span>}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
      {ordenes.length > 0 && (
        <div className="ordenes-que-no-pasan" style={{ fontSize: 11.5, color: colors.warning, lineHeight: 1.5 }}>
          {ordenes.length === 1 ? "Esta orden de compra también se debe, pero le falta" : "Estas órdenes de compra también se deben, pero les falta"} la factura en el control de obra. Cargala ahí, y después pasala:
          {ordenes.map(o => <div key={o.id}>· Orden {o.numero} · {o.proveedor || "Sin proveedor"} · ${fmt(o.monto)}</div>)}
        </div>
      )}
      {elegidos.size > 0 && (
        <div style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.5 }}>
          {nombre} deja de deber estos <strong style={{ color: colors.ink }}>${fmt(sumaDeLosElegidos(docs, elegidos))}</strong>: los asume HCARQ. En el control siguen contando como costo de la obra.
        </div>
      )}
      {falta && <div style={{ fontSize: 12, color: colors.danger }}>{falta}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {docs.length > 0 && <Button size="sm" onClick={pasar} disabled={!!ocupado}>{ocupado === "Pasando…" ? ocupado : elegidos.size ? `Pasar a Oficina $${fmt(sumaDeLosElegidos(docs, elegidos))}` : "Pasar a Oficina"}</Button>}
        <Button variant="outline" size="sm" onClick={onCerrar} disabled={ocupado === "Pasando…"}>Cancelar</Button>
        {ocupado && ocupado !== "Pasando…" && <span style={{ fontSize: 12, color: colors.muted }}>{ocupado}</span>}
      </div>
    </div>
  );
}
