import { PanelRight } from "lucide-react";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";

// LA CASILLA QUE SE LLENA TOCANDO EL PRESUPUESTO AL COSTADO.
//
// Ocupa el lugar que tenía la lista desplegable y dice qué hay elegido. Al
// tocarla se abre el presupuesto a la derecha; abierta, queda pintada, para que
// se vea a cuál de las casillas le va a caer lo que se toque.
export default function BotonDelPresupuesto({ nombre, elegido, vacio, abierto, onClick, className = "", style = {} }) {
  return (
    <button type="button" aria-label={nombre} aria-pressed={!!abierto} onClick={onClick}
      className={`boton-del-presupuesto ${className}`.trim()}
      style={{ ...inputStyle, padding: "7px 9px", fontSize: 12, display: "flex", alignItems: "center", gap: 8,
        textAlign: "left", cursor: "pointer", lineHeight: 1.4,
        ...(abierto ? { borderColor: colors.brand, background: colors.brandSoft } : {}), ...style }}>
      <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", color: elegido ? colors.ink : colors.muted }}>
        {elegido || vacio}
      </span>
      <PanelRight size={14} color={colors.brand} style={{ flexShrink: 0 }} />
    </button>
  );
}
