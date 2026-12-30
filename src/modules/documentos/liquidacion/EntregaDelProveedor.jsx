import { useState, useEffect, useCallback } from "react";
import { colors } from "../../../theme/colors";
import { entregaDe, devolverAlProveedor } from "./datosDeLaEntrega";
import { laEntregaDice } from "./reglasDeLlenar";

// LA PLANILLA QUE LLENÓ EL PROVEEDOR, EN LA PLANILLA DEL EQUIPO (CDE)
//
// Hernán, 29/12/2026: «Aceso de porveedores a la planilla para su llenado».
//
// Cuando un proveedor llena una planilla por su enlace, la planilla sigue en
// borrador: al equipo le toca revisarla y enviarla a aprobación con el botón de
// siempre. Esta franja le dice, arriba de la planilla, en qué está: si el
// proveedor la está llenando, si ya la envió a revisión, o si se la devolvieron.
// Y deja devolvérsela con una nota, que es lo único que se hace desde acá.
//
// Sale solo si un proveedor tocó ESA planilla. Si no, no se dibuja nada: quien
// no usa el enlace del Externo ve la planilla igual que siempre.

const TONO = {
  ok: { background: colors.successSoft, border: `1px solid ${colors.successBorder}`, titulo: colors.success },
  ambar: { background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, titulo: colors.warning },
};
const boton = { background: colors.surface, border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 13.5, fontWeight: 600, color: colors.inkSoft, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" };

export default function EntregaDelProveedor({ planillaId, onCambio }) {
  const [entrega, setEntrega] = useState(null);
  const [nota, setNota] = useState(null);   // lo que tiene que corregir, mientras se escribe; null: cerrado
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const cargar = useCallback(async () => { setEntrega(await entregaDe(planillaId)); }, [planillaId]);
  useEffect(() => { cargar(); }, [cargar]);

  const devolver = async () => {
    if (ocupado) return;
    if (!String(nota || "").trim()) { setAviso("Para devolverla hay que escribir qué tiene que corregir."); return; }
    setOcupado(true); setAviso("");
    const r = await devolverAlProveedor(planillaId, nota.trim());
    setOcupado(false);
    if (r.error) { setAviso(r.error); await cargar(); return; }
    setNota(null);
    if (r.entrega) setEntrega(r.entrega); else await cargar();
    onCambio?.();
  };

  const dice = laEntregaDice(entrega);
  if (!dice) return null;
  const tono = TONO[dice.tono] || TONO.ambar;

  return (
    <div className="entrega-del-proveedor" data-estado={entrega.estado} role="status"
      style={{ background: tono.background, border: tono.border, borderRadius: 10, padding: "10px 14px", fontSize: 14, marginBottom: 10, color: colors.ink, lineHeight: 1.5 }}>
      <div style={{ fontWeight: 700, color: tono.titulo }}>{dice.titulo}</div>
      {dice.texto && <div style={{ marginTop: 2, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{dice.texto}</div>}
      {aviso && <div role="alert" style={{ marginTop: 6, color: colors.danger, fontWeight: 600 }}>{aviso}</div>}
      {dice.devolver && nota == null && (
        <div style={{ marginTop: 8 }}>
          <button type="button" style={boton} onClick={() => { setAviso(""); setNota(""); }}>Devolver al proveedor…</button>
        </div>
      )}
      {dice.devolver && nota != null && (
        <div style={{ marginTop: 8 }}>
          <textarea value={nota} onChange={e => setNota(e.target.value)} autoFocus aria-label="Qué tiene que corregir el proveedor"
            placeholder="Qué tiene que corregir. Es obligatorio para devolverla, y es lo que va a leer el proveedor."
            style={{ width: "100%", minHeight: 64, boxSizing: "border-box", border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 14, fontFamily: colors.font, color: colors.ink, resize: "vertical" }} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
            <button type="button" disabled={ocupado} style={{ ...boton, background: colors.brand, color: "#fff", border: `1.5px solid ${colors.brand}`, opacity: ocupado ? 0.6 : 1 }} onClick={devolver}>{ocupado ? "Devolviendo…" : "Devolvérsela"}</button>
            <button type="button" disabled={ocupado} style={boton} onClick={() => { setNota(null); setAviso(""); }}>Cancelar</button>
          </div>
          <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 5 }}>La planilla sigue en borrador. El proveedor la vuelve a poder cambiar y la envía de nuevo cuando la corrija.</div>
        </div>
      )}
    </div>
  );
}
