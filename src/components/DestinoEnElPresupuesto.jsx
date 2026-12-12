import { X, PanelRight } from "lucide-react";
import { colors } from "../theme/colors";
import { textoDelDestino } from "../modules/compras/destinoDelRenglon.js";

// A QUÉ RUBRO VA, ELEGIDO EN EL PRESUPUESTO AL COSTADO.
//
// Hernán, 12/12/2026: «siempre que se debe escoger algo del presupuesto que
// aparezca de esa manera, es mejor que un drop-down». Esto reemplaza al
// buscador desplegable: dice lo elegido y, al tocarlo, el presupuesto entero se
// abre al costado con su buscador, la plata de cada rubro y lo que le restaría.
// Se toca el rubro allá y vuelve acá.

/**
 * @param destino    «rubro:12», «cap:NOMBRE», «act:7» o null
 * @param opciones   las de opcionesDeDestino, para decir el nombre
 * @param eligiendo  si es este el que se está eligiendo ahora en el panel
 * @param onElegir   abre el panel para este
 * @param onQuitar   lo deja sin rubro (opcional)
 */
export default function DestinoEnElPresupuesto({ destino = null, opciones = [], eligiendo = false, onElegir, onQuitar = null,
  disabled = false, mini = {}, placeholder = "¿a qué rubro va? Elegilo en el presupuesto" }) {
  const elegido = destino ? textoDelDestino(destino, opciones) : "";
  return (
    <div className="destino-en-el-presupuesto" data-destino={destino || ""} style={{ display: "flex", gap: 4, alignItems: "center", minWidth: 0 }}>
      <button type="button" className="elegir-en-el-presupuesto" disabled={disabled} onClick={() => onElegir?.()}
        aria-pressed={eligiendo} title={elegido || placeholder}
        style={{ ...mini, flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 5, padding: "5px 7px", fontSize: 11,
          textAlign: "left", cursor: disabled ? "default" : "pointer", fontFamily: colors.font,
          background: eligiendo ? colors.brandSoft : "#fff",
          border: `1px solid ${eligiendo ? colors.brand : colors.border}`,
          color: eligiendo ? colors.brand : destino ? colors.ink : colors.warning, fontWeight: eligiendo ? 600 : 400 }}>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {eligiendo ? "Tocá el rubro en el presupuesto →" : elegido || placeholder}
        </span>
        <PanelRight size={12} style={{ flexShrink: 0, color: eligiendo ? colors.brand : colors.muted }} />
      </button>
      {destino && onQuitar && !disabled && (
        <button type="button" className="quitar-destino" onClick={() => onQuitar()} aria-label="Dejarlo sin rubro" title="Dejarlo sin rubro"
          style={{ background: "none", border: "none", padding: 2, cursor: "pointer", color: colors.muted, display: "flex" }}>
          <X size={12} />
        </button>
      )}
    </div>
  );
}
