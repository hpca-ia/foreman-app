import { useState } from "react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { etiquetaDeCambio, fechaCorta } from "./marcas";

// LA REVISIÓN NUEVA (Hernán, 9/12/2026, «la A»): la abierta queda guardada tal
// como está y lo pendiente pasa a la nueva, con la fecha de hoy. Si el plano
// tiene una versión nueva, antes se dice qué cambios pedidos ya trae: esos
// quedan incorporados en ella y no pasan; los otros siguen pendientes.

const fila = { display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12.5, color: colors.ink, padding: "5px 2px", cursor: "pointer", lineHeight: 1.35 };

/**
 * @param anterior       la revisión abierta, que se cierra
 * @param versionNueva   la letra de la versión nueva del plano («C»), o null si es la misma
 * @param observaciones  cuántas observaciones pendientes pasan
 * @param cambios        los cambios pendientes [{ id, numero, texto }]
 * @param onEmpezar      ({ incorporados: [id] }) → null o el error
 */
export default function RevisionNueva({ siguiente, fecha, anterior, versionNueva = null, observaciones = 0, cambios = [], onEmpezar, onCancelar }) {
  const [incorporados, setIncorporados] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const conVersion = !!versionNueva;
  const traidos = conVersion ? incorporados.length : 0;
  const pasanCambios = cambios.length - traidos;
  const partes = [
    observaciones === 1 ? "1 observación pendiente" : observaciones > 1 ? `${observaciones} observaciones pendientes` : null,
    pasanCambios === 1 ? "1 cambio pendiente" : pasanCambios > 1 ? `${pasanCambios} cambios pendientes` : null,
  ].filter(Boolean);
  const pasan = partes.length
    ? `Pasa${observaciones + pasanCambios === 1 ? "" : "n"} ${partes.join(" y ")}${conVersion ? ` a la rev. ${versionNueva} del plano` : ", en el mismo lugar"}.`
    : "No queda nada pendiente para pasar.";
  const marcar = (id, si) => setIncorporados(l => (si ? [...new Set([...l, id])] : l.filter(x => x !== id)));

  async function empezar() {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const error = await onEmpezar?.({ incorporados: conVersion ? incorporados : [] });
    setOcupado(false);
    if (error) setAviso(error);
  }

  return (
    <div className="revision-nueva" role="dialog" aria-label={`Empezar la revisión ${siguiente}`}
      style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 5 }}>
      <div style={{ background: colors.surface, borderRadius: 12, boxShadow: "0 12px 36px rgba(0,0,0,.45)", padding: 16, width: "100%", maxWidth: 480, maxHeight: "90%", overflow: "auto", boxSizing: "border-box" }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: colors.ink, marginBottom: 4 }}>¿Empezar la revisión {siguiente}, con fecha {fechaCorta(fecha)}?</div>
        {conVersion && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginBottom: 8 }}>Va sobre la versión nueva del plano: la rev. {versionNueva}.</div>}

        {conVersion && !!cambios.length && (
          <div style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", margin: "8px 0 10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <div style={{ flex: 1, fontSize: 12.5, fontWeight: 700, color: colors.ink }}>¿Qué cambios pedidos trae la rev. {versionNueva}?</div>
              <button type="button" disabled={ocupado} onClick={() => setIncorporados(incorporados.length === cambios.length ? [] : cambios.map(c => c.id))}
                style={{ background: "none", border: "none", color: colors.brand, fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
                {incorporados.length === cambios.length ? "Ninguno" : "Todos"}
              </button>
            </div>
            {cambios.map(c => (
              <label key={c.id} style={fila}>
                <input type="checkbox" aria-label={`${etiquetaDeCambio(c)} lo trae la versión nueva`} disabled={ocupado} checked={incorporados.includes(c.id)}
                  onChange={e => marcar(c.id, e.target.checked)} style={{ marginTop: 2 }} />
                <span><b>{etiquetaDeCambio(c)}</b> {c.texto}</span>
              </label>
            ))}
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>
              Los que marques quedan incorporados en la rev. {versionNueva}. Los otros pasan a la revisión {siguiente} como pendientes.
            </div>
          </div>
        )}

        <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.5, marginBottom: 12 }}>
          {pasan}{traidos > 0 ? ` ${traidos === 1 ? "Un cambio queda incorporado" : `${traidos} cambios quedan incorporados`} en la rev. ${versionNueva}.` : ""}
          {anterior ? ` La revisión ${anterior.numero} queda guardada tal como está hoy.` : ""}
        </div>
        {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{aviso}</div>}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button variant="primary" size="md" disabled={ocupado} onClick={empezar}>{ocupado ? "Empezando…" : `Empezar la revisión ${siguiente}`}</Button>
          <Button variant="secondary" size="md" disabled={ocupado} onClick={onCancelar}>Cancelar</Button>
        </div>
      </div>
    </div>
  );
}
