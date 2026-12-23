import { useState, useEffect, useRef } from "react";
import { Camera } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";
import { PRIORIDADES_OBS, TIPOS_RECORRIDA, cargarRecorridas } from "../observaciones";
import ElegirExterno from "../entrega/ElegirExterno";
import { conSuNombre } from "../entrega/nombreDeLaLista";

// LA OBSERVACIÓN NUEVA, MARCADA EN EL PLANO.
//
// Lo mismo que se anota en la lista de Observaciones: qué se vio, una foto, qué
// tan urgente es, quiénes lo arreglan —del equipo, o un Externo, que se elige
// de una lista o se escribe (entrega/ElegirExterno.jsx)—, para cuándo y de qué
// recorrida. Dónde está no se escribe: lo dice el pin.
//
// O es GENERAL, sin pin (Hernán, 10/12/2026: «las observaciones escritas no
// necesariamente son referentes a un pin. Pueden ser referentes a algo general
// como limpieza»): queda en la lista del plano, con su número. Con el
// formulario abierto, tocar el plano le pone el pin, y «sin pin» se lo saca.
// La que no tiene pin se ve solo en la lista de su plano («que se vean en el
// listado lateral, no afuera»): no va a la lista de Observaciones del proyecto.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };

/**
 * @param general   no está en un punto del plano: se anota sin pin
 * @param onSinPin  pasa una observación con pin a general
 */
export default function ObservacionNueva({ lead, users = [], dice = "Observación nueva en este punto", general = false, onSinPin, onGuardar, onCancelar }) {
  const [titulo, setTitulo] = useState("");
  const [detalle, setDetalle] = useState("");
  const [prioridad, setPrioridad] = useState("media");
  const [limite, setLimite] = useState("");
  const [gente, setGente] = useState([]);
  const [externo, setExterno] = useState("");
  const [recorridas, setRecorridas] = useState([]);
  const [recorridaId, setRecorridaId] = useState("");
  const [foto, setFoto] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const fotoRef = useRef(null);

  const leadId = lead.id;
  useEffect(() => {
    let sigue = true;
    cargarRecorridas(leadId).then(r => { if (sigue) setRecorridas((r.recorridas || []).filter(x => !x.cerrada_at)); });
    return () => { sigue = false; };
  }, [leadId]);

  const equipo = users.filter(u => u && u.activo !== false);

  async function guardar() {
    if (!titulo.trim() || ocupado) return;
    setOcupado(true); setAviso("");
    const rec = recorridas.find(r => String(r.id) === String(recorridaId)) || null;
    const e = await onGuardar?.({
      datos: { titulo: titulo.trim(), detalle, prioridad, fecha_limite: limite || null, responsable_externo: externo, recorrida_id: rec?.id || null, tipo_recorrida: rec?.tipo },
      gente: equipo.filter(u => gente.includes(u.id)).map(u => ({ id: u.id, name: u.name })),
      foto,
    });
    setOcupado(false);
    if (e) setAviso(e);
  }

  return (
    <div className="observacion-nueva">
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink }}>{dice}</div>
        {!general && onSinPin && (
          <button type="button" onClick={onSinPin} style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
            Es general: sin pin
          </button>
        )}
      </div>
      {general && <div style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 8 }}>No está en un punto del plano: se ve en la lista de este plano. Si es de un lugar, tocalo en el plano y queda con su pin.</div>}
      <input aria-label="Qué se observó" value={titulo} autoFocus onChange={e => setTitulo(e.target.value)}
        placeholder={general ? "¿Qué se observó? «Falta limpieza», «No hay señalización»…" : "¿Qué se observó? «Fisura en la losa», «Falta el sello»…"}
        style={{ ...inputStyle, marginBottom: 8 }} />
      <textarea aria-label="Detalle" rows={2} value={detalle} onChange={e => setDetalle(e.target.value)} placeholder="Más detalle (opcional)" style={{ ...inputStyle, resize: "vertical", marginBottom: 8 }} />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <label style={{ width: 130 }}><span style={etiqueta}>Prioridad</span>
          <select aria-label="Prioridad" value={prioridad} onChange={e => setPrioridad(e.target.value)} style={inputStyle}>
            {Object.entries(PRIORIDADES_OBS).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
          </select></label>
        <label style={{ width: 160 }}><span style={etiqueta}>Para cuándo (opcional)</span>
          <input aria-label="Para cuándo" type="date" value={limite} onChange={e => setLimite(e.target.value)} style={inputStyle} /></label>
        {!!recorridas.length && (
          <label style={{ flex: 1, minWidth: 180 }}><span style={etiqueta}>De qué recorrida</span>
            <select aria-label="Recorrida" value={recorridaId} onChange={e => setRecorridaId(e.target.value)} style={inputStyle}>
              <option value="">Ninguna</option>
              {recorridas.map(r => <option key={r.id} value={r.id}>{conSuNombre(`${r.fecha} · ${TIPOS_RECORRIDA[r.tipo]?.label || r.tipo}`, r)}</option>)}
            </select></label>
        )}
      </div>

      {!!equipo.length && (
        <div style={{ marginBottom: 8 }}>
          <span style={etiqueta}>Quiénes lo arreglan</span>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {equipo.map(u => {
              const si = gente.includes(u.id);
              return (
                <button key={u.id} type="button" aria-pressed={si} onClick={() => setGente(g => (si ? g.filter(x => x !== u.id) : [...g, u.id]))}
                  style={{ border: `1px solid ${si ? colors.brand : colors.border}`, background: si ? colors.brandSoft : "#fff", color: si ? colors.brand : colors.inkSoft,
                    borderRadius: 16, padding: "4px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>{u.name}</button>
              );
            })}
          </div>
        </div>
      )}
      <div style={{ marginBottom: 8 }}>
        <ElegirExterno valor={externo} leadId={leadId} estilo={inputStyle} onEscribir={setExterno} placeholder="…o un Externo: elegilo de la lista o escribilo (opcional)" />
      </div>

      <button type="button" onClick={() => fotoRef.current?.click()}
        style={{ width: "100%", background: "#fff", border: `1px dashed ${colors.border}`, borderRadius: 8, padding: 10, color: colors.inkSoft, fontSize: 12.5, cursor: "pointer",
          fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 8 }}>
        <Camera size={14} /> {foto ? foto.name : "Foto del problema (opcional)"}
      </button>
      <input ref={fotoRef} aria-label="Foto del problema" type="file" accept="image/*" capture="environment" style={{ display: "none" }}
        onChange={e => { const f = e.target.files?.[0] || null; e.target.value = ""; if (f) setFoto(f); }} />

      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{aviso}</div>}
      <div style={{ display: "flex", gap: 6 }}>
        <Button variant="primary" size="md" disabled={!titulo.trim() || ocupado} onClick={guardar}>{ocupado ? "Guardando…" : "Guardar la observación"}</Button>
        <Button variant="secondary" size="md" disabled={ocupado} onClick={onCancelar}>Cancelar</Button>
      </div>
      <div className="donde-queda" style={{ fontSize: 10.5, color: colors.muted, marginTop: 7 }}>
        {general ? "Se ve en la lista de este plano. No va a la lista de Observaciones del proyecto." : "Queda también en la lista de Observaciones del proyecto, con el plano escrito."}
      </div>
    </div>
  );
}
