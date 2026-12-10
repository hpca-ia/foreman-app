import { useState } from "react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";
import { LARGO_DEL_TEXTO } from "./marcas";

// LO QUE DICE UN TEXTO O UN CUADRO DE TEXTO DEL MARK-UP.
//
// El texto suelto es un renglón; el cuadro de texto, un párrafo que se acomoda
// al ancho del cuadro (Hernán, 10/12/2026: «cuadros de texto aparte del texto
// normal»). Sirve para escribir uno nuevo y para corregir uno que ya está.

/**
 * @param tipo       "texto" o "cuadro"
 * @param inicial    lo que ya decía, si se corrige
 * @param onListo    (texto) — vacío no cambia nada
 */
export default function TextoDeLaForma({ tipo = "texto", inicial = "", onListo, onCancelar }) {
  const [texto, setTexto] = useState(inicial);
  const esCuadro = tipo === "cuadro";
  const titulo = inicial ? "Cambiar el texto" : esCuadro ? "Cuadro de texto" : "Texto";
  const listo = () => onListo?.(texto);
  return (
    <div className="texto-de-la-forma" role="dialog" aria-label={titulo}
      style={{ position: "absolute", inset: 0, zIndex: 5, background: "rgba(0,0,0,.35)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "70px 12px 12px" }}
      onPointerDown={e => e.stopPropagation()}>
      <div style={{ width: "100%", maxWidth: 440, background: colors.surface, borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,.4)", padding: 14, fontFamily: colors.font }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, marginBottom: 8 }}>{titulo}</div>
        {esCuadro ? (
          <textarea aria-label="Qué dice" rows={4} autoFocus value={texto} maxLength={LARGO_DEL_TEXTO.cuadro} onChange={e => setTexto(e.target.value)}
            placeholder="Escribí el comentario. Se acomoda al ancho del cuadro." style={{ ...inputStyle, resize: "vertical", marginBottom: 8 }} />
        ) : (
          <input aria-label="Qué dice" autoFocus value={texto} maxLength={LARGO_DEL_TEXTO.texto} onChange={e => setTexto(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && texto.trim()) listo(); }}
            placeholder="¿Qué dice?" style={{ ...inputStyle, marginBottom: 8 }} />
        )}
        <div style={{ display: "flex", gap: 6 }}>
          <Button variant="primary" size="md" disabled={!texto.trim()} onClick={listo}>Listo</Button>
          <Button variant="secondary" size="md" onClick={onCancelar}>Cancelar</Button>
        </div>
      </div>
    </div>
  );
}
