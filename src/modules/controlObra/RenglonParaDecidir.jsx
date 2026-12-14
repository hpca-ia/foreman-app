import { colors } from "../../theme/colors";
import ContratoContraCotizacion from "./ContratoContraCotizacion";

// LA TARJETA DONDE SE DECIDE UN RENGLÓN, Y ES UNA SOLA.
//
// Hernán, 14/12/2026: «primero sale un cuadro de diálogo entendible en donde se
// ven las diferencias, luego pasa a otro en donde hay más opciones que complica
// más». La segunda pantalla volvía a preguntar lo mismo con otros nombres. Ahora
// las dos usan esta: lo que dice el papel, contra qué rubro va, los números de
// los dos lados y las cuatro opciones.

const enlace = activo => ({ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11,
  color: activo ? colors.brand : colors.muted, fontWeight: activo ? 700 : 400, textDecoration: "underline" });

/**
 * @param papel        { descripcion, cantidad, unidad, monto, opcion, precio }
 * @param rubros       contra los que se compara: ninguno, uno o varios
 * @param comoCalzo    cómo se lo encontró: { texto, color }
 * @param duda         por qué ese rubro no parece ser, o null
 * @param buscando     null, "otro" o "sumar": qué se está eligiendo en el presupuesto
 * @param onSumarRubro / onSacarRubro  solo mientras se empareja
 * @param children     lo que va debajo de las opciones
 */
export default function RenglonParaDecidir({ papel, rubros = [], comoCalzo = null, duda = null, pct = 0, borde = null, buscando = null,
  onElegir, onBuscarRubro, onSumarRubro = null, onSacarRubro = null, children = null }) {
  const r = rubros[0] || null, varios = rubros.length > 1;
  return (
    <div className="renglon-del-papel" style={{ background: colors.surface, border: `1px solid ${colors.border}`,
      borderRadius: colors.radiusMd, marginBottom: 6, padding: "8px 10px", borderLeft: `3px solid ${duda ? colors.danger : borde || colors.border}` }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 12, color: colors.ink, lineHeight: 1.4 }}>{papel.descripcion}</div>
          {/* EL RUBRO, CON SU NOMBRE: es contra esto que se compara. */}
          {r ? (
            <div style={{ fontSize: 11, color: duda ? colors.danger : colors.inkSoft, marginTop: 3, lineHeight: 1.45 }}>
              <span style={{ color: comoCalzo?.color || colors.muted }}>{comoCalzo?.texto || "contra el rubro"} </span>
              <strong>{r.numero ?? ""} {String(r.descripcion || "").slice(0, 70)}</strong>
              {r.origen === "orden_cambio" && <span style={{ color: colors.muted }}> · vino de una orden de cambio</span>}
              {rubros.slice(1).map(otro => (
                <div key={otro.id} className="otro-rubro-del-renglon">
                  <span style={{ color: colors.muted }}>y el rubro </span>
                  <strong>{otro.numero ?? ""} {String(otro.descripcion || "").slice(0, 70)}</strong>{" "}
                  {onSacarRubro && (
                    <button title="Sacar este rubro del renglón" aria-label={`Sacar el rubro ${otro.numero ?? ""}`}
                      onClick={() => onSacarRubro(otro)} style={{ ...enlace(false), color: colors.danger, padding: "0 3px" }}>sacar</button>
                  )}
                </div>
              ))}
              {varios && <div style={{ color: colors.muted }}>se compara el total, no la cantidad</div>}
              {duda && <div className="no-parece-ese-rubro" style={{ fontWeight: 700 }}>{duda}</div>}
            </div>
          ) : (
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 3 }}>no está en el contrato</div>
          )}
          <ContratoContraCotizacion papel={papel} rubros={rubros} pct={pct} onElegir={onElegir} />
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button className="otro-rubro" onClick={onBuscarRubro} style={enlace(buscando === "otro")}>
            {buscando === "otro" ? "elegí el rubro →" : r ? "otro rubro" : "buscarle rubro"}
          </button>
          {/* SUMARLE OTRO RUBRO: la compra sirve a más de uno (Hernán, 18/11/2026). */}
          {r && onSumarRubro && (
            <button className="sumar-otro-rubro" onClick={onSumarRubro} style={enlace(buscando === "sumar")}>
              {buscando === "sumar" ? "elegí el que se suma →" : "+ sumar otro rubro"}
            </button>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
