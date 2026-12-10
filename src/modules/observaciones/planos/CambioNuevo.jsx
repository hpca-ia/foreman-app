import { useState } from "react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";

// EL CAMBIO NUEVO AL PLANO, DIBUJADO CON EL MARK-UP.
//
// Hernán, 9/12/2026: «Markup puede ser observaciones de un plano para generar
// cambios en plano o dibujo». No es una observación de obra: es lo que hay que
// cambiar en el dibujo, y quién lo cambia. Dónde no se escribe: lo dice el
// dibujo. Queda en la lista del plano, no en la de Observaciones de obra.
// El mismo formulario sirve para corregir uno que ya está (`inicial`).
//
// Si en el dibujo ya se escribió —un texto, un cuadro de texto—, eso viene
// propuesto (`sugerido`): quien ya lo dijo en el plano no lo escribe de nuevo.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };

/**
 * @param inicial    { texto, responsable_id, responsable_nombre } de uno que ya está, para corregirlo
 * @param sugerido   lo escrito en el dibujo de un cambio nuevo: viene puesto, y se puede corregir
 * @param cancelar   lo que dice el botón de salir: de un cambio nuevo se vuelve al dibujo, que no se pierde
 * @param onGuardar  ({ texto, responsable: { id, name } | null }) → null o el error
 */
export default function CambioNuevo({ users = [], inicial = null, sugerido = "", dice = "Cambio nuevo al plano", boton = "Guardar el cambio", cancelar = "Cancelar", onGuardar, onCancelar }) {
  const [texto, setTexto] = useState(inicial?.texto || sugerido || "");
  const [quienId, setQuienId] = useState(inicial?.responsable_id ?? null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const equipo = users.filter(u => u && u.activo !== false);

  async function guardar() {
    if (!texto.trim() || ocupado) return;
    setOcupado(true); setAviso("");
    const delEquipo = equipo.find(u => String(u.id) === String(quienId));
    // Si quien lo cambiaba ya no está en el equipo, se le deja.
    const elQueEstaba = inicial && quienId != null && String(inicial.responsable_id) === String(quienId) ? { id: inicial.responsable_id, name: inicial.responsable_nombre } : null;
    const responsable = delEquipo ? { id: delEquipo.id, name: delEquipo.name } : elQueEstaba;
    const e = await onGuardar?.({ texto: texto.trim(), responsable });
    setOcupado(false);
    if (e) setAviso(e);
  }

  return (
    <div className="cambio-nuevo">
      <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, marginBottom: 9 }}>{dice}</div>
      <textarea aria-label="Qué hay que cambiar" rows={2} value={texto} autoFocus onChange={e => setTexto(e.target.value)}
        placeholder="¿Qué hay que cambiar en el plano? «Mover la puerta 30 cm», «Falta la cota del vano»…" style={{ ...inputStyle, resize: "vertical", marginBottom: sugerido && !inicial ? 3 : 8 }} />
      {!!sugerido && !inicial && <div className="texto-sugerido" style={{ fontSize: 10.5, color: colors.muted, marginBottom: 8 }}>Es lo que escribiste en el dibujo. Corregilo si hace falta.</div>}
      {!!equipo.length && (
        <div style={{ marginBottom: 8 }}>
          <span style={etiqueta}>Quién lo cambia (opcional)</span>
          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
            {equipo.map(u => {
              const si = String(quienId) === String(u.id);
              return (
                <button key={u.id} type="button" aria-pressed={si} onClick={() => setQuienId(si ? null : u.id)}
                  style={{ border: `1px solid ${si ? colors.brand : colors.border}`, background: si ? colors.brandSoft : "#fff", color: si ? colors.brand : colors.inkSoft,
                    borderRadius: 16, padding: "4px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>{u.name}</button>
              );
            })}
          </div>
        </div>
      )}
      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{aviso}</div>}
      <div style={{ display: "flex", gap: 6 }}>
        <Button variant="primary" size="md" disabled={!texto.trim() || ocupado} onClick={guardar}>{ocupado ? "Guardando…" : boton}</Button>
        <Button variant="secondary" size="md" disabled={ocupado} onClick={onCancelar}>{cancelar}</Button>
      </div>
      {!inicial && <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 7 }}>Queda en la lista de este plano, con su número. No va a la lista de Observaciones de obra.</div>}
    </div>
  );
}
