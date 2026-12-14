import { colors } from "../../theme/colors";
import { fmt } from "./calculos";
import { textoDelMes } from "../oficina/gastosYSueldos.js";

// PERSONAL: LO QUE COSTÓ A ESTE PROYECTO CONTRA LO QUE SALIÓ DE SU CAJA.
//
// Los sueldos de la oficina se reparten por dónde trabajó cada uno, y se pagan de
// donde haya plata. Cuando no coinciden, la diferencia queda anotada como
// préstamo (Oficina → Sueldos). Acá se ven las dos cosas juntas, por mes, sin
// nombres: cuánto gana cada uno se ve solo en Oficina.

/** @param meses  lo que devuelve personalDelProyecto() */
export default function PersonalDelProyecto({ meses = [] }) {
  if (!meses.length) return null;
  const num = { textAlign: "right", whiteSpace: "nowrap" };
  const renglon = { display: "grid", gridTemplateColumns: "minmax(100px,1.3fr) 1fr 1fr", gap: 8, padding: "8px 10px" };
  return (
    <div className="caja-personal" style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink, marginBottom: 8 }}>Sueldos de oficina</div>
      <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
        <div style={{ ...renglon, background: colors.bg, fontSize: 9, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>
          <span>MES</span><span style={num}>LE CORRESPONDE</span><span style={num}>PAGÓ ESTA CAJA</span>
        </div>
        {meses.map(m => (
          <div key={m.mes} style={{ borderTop: `1px solid ${colors.neutralSoft}` }}>
            <div style={{ ...renglon, fontSize: 12.5 }}>
              <span style={{ color: colors.ink, textTransform: "capitalize" }}>{textoDelMes(m.mes)}</span>
              <span style={num}>${fmt(m.costo)}</span>
              <span style={{ ...num, fontWeight: 600 }}>${fmt(m.pagado)}</span>
            </div>
            {Math.abs(m.dif) > 0.005 && (
              <div style={{ fontSize: 11, color: m.dif > 0 ? colors.success : colors.warning, padding: "0 10px 8px" }}>
                {m.dif > 0 ? `Puso $${fmt(m.dif)} por otros: quedó en «Préstamos»` : `Otros pusieron $${fmt(-m.dif)} por este proyecto: quedó en «Préstamos»`}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
