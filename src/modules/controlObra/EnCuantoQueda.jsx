import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { cambioDeCantidad } from "./elegirParaLaOrden.js";

// EN CUÁNTO QUEDA EL RUBRO, y la cuenta a la vista.
//
// Se escribe la cantidad final —28, no «20 más»— y al lado se lee qué hace la
// orden para llegar ahí: cuánto suma o quita, a qué precio y cuánta plata es.
//
// @param partida { hoy, nueva, unidad, precio_unitario }
export default function EnCuantoQueda({ partida, onCambio, compacto = false }) {
  const c = cambioDeCantidad(partida.hoy, partida.nueva);
  const unidad = partida.unidad || "", precio = Number(partida.precio_unitario) || 0;
  const quita = c?.tipo === "quita";
  return (
    <div className="en-cuanto-queda" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap",
      fontSize: compacto ? 11 : 12, color: colors.inkSoft }}>
      <span>De <strong>{fmt(partida.hoy)} {unidad}</strong> a</span>
      <input type="number" step="0.01" min="0" inputMode="decimal" aria-label="En cuánto queda" value={partida.nueva}
        onChange={e => onCambio(e.target.value)} placeholder="cantidad nueva"
        style={{ ...inputStyle, width: compacto ? 104 : 130, padding: compacto ? "3px 6px" : "7px 9px", fontSize: compacto ? 11 : 12.5, textAlign: "right" }} />
      <span>{unidad}</span>
      {c && c.cantidad > 0 && (
        <span style={{ fontWeight: 600, color: quita ? colors.danger : colors.brand }}>
          {quita ? "quita" : "suma"} {fmt(c.cantidad)} {unidad} × ${fmt(precio)} = {quita ? "−" : "+"}${fmt(c.cantidad * precio)}
        </span>
      )}
    </div>
  );
}
