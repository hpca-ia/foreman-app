import { useState } from "react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { espacioDe, totalDeEspacio, cupoEnBytes, pesoDice, GB } from "./reglas";
import { guardarOrganizacion } from "./datos";

// EL ESPACIO: cuánto ocupan los documentos, el tope, y las versiones viejas.
//
// Hernán, 9/12/2026. Va en los Ajustes de Documentos, que ve el Director.
// Avisa desde el 80 % del cupo y, lleno, no deja subir. Las versiones viejas
// —reemplazadas o anuladas hace más de tantos meses— solo se cuentan: nada se
// mueve ni se borra («solo marcarlas»).

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const COLOR = { bien: colors.brand, aviso: colors.warning, lleno: colors.danger };

export default function EspacioDeDocumentos({ organizacion, espacio = null, proyectos = [], onCambio }) {
  const [cupo, setCupo] = useState(organizacion?.cupo_bytes ? String(Number((organizacion.cupo_bytes / GB).toFixed(2))) : "");
  const [meses, setMeses] = useState(String(organizacion?.meses_para_archivar || 6));
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const total = totalDeEspacio(espacio || []);
  const e = espacioDe(total.bytes, organizacion?.cupo_bytes);
  const nuevoCupo = cupoEnBytes(cupo);
  const cambio = nuevoCupo !== undefined && ((nuevoCupo || null) !== (organizacion?.cupo_bytes ? Number(organizacion.cupo_bytes) : null) || Number(meses) !== Number(organizacion?.meses_para_archivar || 6));
  const nombre = id => proyectos.find(p => p.id === id)?.nombre || `Proyecto ${id}`;
  const porProyecto = [...(espacio || [])].filter(f => Number(f.bytes) > 0).sort((a, b) => Number(b.bytes) - Number(a.bytes));

  async function guardar() {
    if (ocupado || !cambio) return;
    setOcupado(true); setAviso("");
    const error = await guardarOrganizacion(organizacion.id, { cupo_bytes: nuevoCupo, meses_para_archivar: meses });
    setOcupado(false);
    if (error) { setAviso(/meses_para_archivar/.test(error) ? "Falta correr la migración 509 del CDE." : error); return; }
    await onCambio?.();
  }

  return (
    <div className="espacio-de-documentos">
      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, margin: "16px 0 6px" }}>ESPACIO</div>
      {espacio === null ? (
        <div style={{ fontSize: 12, color: colors.muted, marginBottom: 8 }}>No se pudo leer cuánto espacio se usa. Falta correr la migración 509 del CDE.</div>
      ) : (
        <>
          <div className="uso" style={{ fontSize: 13, fontWeight: 600, color: COLOR[e.nivel], marginBottom: 5 }}>{e.dice}</div>
          {e.hayCupo && (
            <div style={{ height: 8, background: colors.neutralSoft, borderRadius: 4, overflow: "hidden", marginBottom: 8 }}>
              <div style={{ width: `${Math.min(100, e.parte * 100)}%`, height: "100%", background: COLOR[e.nivel] }} />
            </div>
          )}
          <div className="versiones-viejas" style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 9, lineHeight: 1.5 }}>
            {total.viejas
              ? <>Versiones viejas: <b>{total.viejas} {total.viejas === 1 ? "archivo" : "archivos"}, {pesoDice(total.viejas_bytes)}</b>. Son revisiones reemplazadas o anuladas hace más de {organizacion?.meses_para_archivar || 6} meses. Siguen guardadas: por ahora solo se cuentan.</>
              : <>No hay versiones viejas (revisiones reemplazadas o anuladas hace más de {organizacion?.meses_para_archivar || 6} meses).</>}
            {total.recibidos_bytes > 0 && <> Lo que subieron los externos y espera en Recibidos ocupa {pesoDice(total.recibidos_bytes)}.</>}
          </div>
        </>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 6 }}>
        <label style={{ width: 170 }}><span style={etiqueta}>Tope de espacio (GB)</span>
          <input aria-label="Tope de espacio" inputMode="decimal" value={cupo} placeholder="sin tope" onChange={ev => setCupo(ev.target.value)} style={inputStyle} /></label>
        <label style={{ width: 210 }}><span style={etiqueta}>Una versión es vieja a los (meses)</span>
          <input aria-label="Meses para versión vieja" type="number" min="1" max="120" value={meses} onChange={ev => setMeses(ev.target.value)} style={inputStyle} /></label>
        <Button variant="primary" size="md" disabled={!cambio || ocupado} onClick={guardar}>Guardar</Button>
      </div>
      <div style={{ fontSize: 11, color: colors.muted, marginBottom: 8, lineHeight: 1.5 }}>
        Vacío es sin tope. Con tope, FOREMAN avisa al llegar al 80 % y no deja subir más al llenarse. Cuenta los archivos de Documentos, no el resto de FOREMAN.
      </div>
      {nuevoCupo === undefined && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>El tope tiene que ser un número de GB, por ejemplo 50.</div>}
      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{aviso}</div>}

      {!!porProyecto.length && (
        <div className="espacio-por-proyecto" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, overflow: "hidden" }}>
          {porProyecto.slice(0, 12).map(f => (
            <div key={f.lead_id} style={{ display: "flex", gap: 8, padding: "6px 10px", borderTop: `1px solid ${colors.neutralSoft}`, fontSize: 12.5, color: colors.ink }}>
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nombre(f.lead_id)}</span>
              {Number(f.viejas) > 0 && <span style={{ fontSize: 11, color: colors.muted }}>{pesoDice(f.viejas_bytes)} en versiones viejas</span>}
              <b style={{ width: 80, textAlign: "right" }}>{pesoDice(f.bytes)}</b>
            </div>
          ))}
          {porProyecto.length > 12 && <div style={{ padding: "6px 10px", fontSize: 11.5, color: colors.muted, borderTop: `1px solid ${colors.neutralSoft}` }}>y {porProyecto.length - 12} proyectos más.</div>}
        </div>
      )}
    </div>
  );
}
