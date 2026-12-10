import { useEffect, useRef, useState } from "react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";
import { sinDecir } from "./marcas";

// QUÉ HAY QUE CAMBIAR EN EL PLANO, Y QUIÉN LO CAMBIA.
//
// Hernán, 9/12/2026: «Markup puede ser observaciones de un plano para generar
// cambios en plano o dibujo». Un cambio al plano no es una observación de
// obra: es lo que hay que cambiar en el dibujo, y quién lo cambia. Dónde no se
// escribe: lo dice el dibujo.
//
// El cambio ya está guardado cuando se llega acá (10/12/2026: «no se queda
// grabado el mark up»): el mark-up se guarda solo, con su número, sin pedir
// nada antes. Esto es para decirlo mejor o corregirlo después, desde su
// tarjeta. A uno que todavía no dice nada —se dibujó sin escribir— se le puede
// anotar solo quién lo cambia.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };

/**
 * @param cambio     { texto, responsable_id, responsable_nombre }: el cambio que se corrige
 * @param onGuardar  ({ texto, responsable: { id, name } | null }) → null o el error
 */
export default function TextoDelCambio({ cambio, users = [], dice = "Corregir el cambio", onGuardar, onCancelar }) {
  const falta = sinDecir(cambio);
  const [texto, setTexto] = useState(falta ? "" : cambio?.texto || "");
  const [quienId, setQuienId] = useState(cambio?.responsable_id ?? null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const equipo = users.filter(u => u && u.activo !== false);
  const sePuede = !!texto.trim() || falta;
  // Se abre dentro de la tarjeta del cambio, que puede estar al final de la lista: queda entero a la vista, con sus botones.
  const caja = useRef(null);
  useEffect(() => { caja.current?.scrollIntoView?.({ block: "nearest" }); }, []);

  async function guardar() {
    if (!sePuede || ocupado) return;
    setOcupado(true); setAviso("");
    const delEquipo = equipo.find(u => String(u.id) === String(quienId));
    // Si quien lo cambiaba ya no está en el equipo, se le deja.
    const elQueEstaba = quienId != null && String(cambio?.responsable_id) === String(quienId) ? { id: cambio.responsable_id, name: cambio.responsable_nombre } : null;
    const responsable = delEquipo ? { id: delEquipo.id, name: delEquipo.name } : elQueEstaba;
    let e = null;
    try { e = await onGuardar?.({ texto: texto.trim(), responsable }); } catch (error) { e = error?.message || "No se pudo guardar."; }
    setOcupado(false);
    if (e) setAviso(e);
  }

  return (
    <div className="texto-del-cambio" ref={caja}>
      <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, marginBottom: 9 }}>{dice}</div>
      <textarea aria-label="Qué hay que cambiar" rows={2} value={texto} autoFocus onChange={e => setTexto(e.target.value)}
        placeholder="¿Qué hay que cambiar en el plano? «Mover la puerta 30 cm», «Falta la cota del vano»…" style={{ ...inputStyle, resize: "vertical", marginBottom: falta ? 3 : 8 }} />
      {falta && <div style={{ fontSize: 10.5, color: colors.muted, marginBottom: 8 }}>El dibujo ya está guardado. Esto es para decir qué hay que cambiar; si no hace falta, dejalo vacío.</div>}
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
        <Button variant="primary" size="md" disabled={!sePuede || ocupado} onClick={guardar}>{ocupado ? "Guardando…" : "Guardar"}</Button>
        <Button variant="secondary" size="md" disabled={ocupado} onClick={onCancelar}>Cancelar</Button>
      </div>
    </div>
  );
}
