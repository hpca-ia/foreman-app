import { colors } from "../../theme/colors";
import { fmt } from "./calculos";
import { porQueEsaCantidad } from "./rubrosVigentes.js";

// LA ORDEN DE CAMBIO, ANTES DE CREARLA.
//
// El botón decía «3 diferencias · $904,14 de costo» y la orden salía sin que
// nadie hubiera visto qué iba a decir. Acá está renglón por renglón: lo aprobado
// hoy, lo que cambia y en cuánto queda, con cantidad y unitario de cada lado.
// Son las mismas partidas que se guardan (laProximaOrden).

const th = { textAlign: "right", fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, padding: "0 0 4px 12px", whiteSpace: "nowrap" };
const td = { textAlign: "right", verticalAlign: "top", padding: "6px 0 6px 12px", borderTop: `1px solid ${colors.neutralSoft}`,
  whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", lineHeight: 1.45 };

function Cantidades({ cantidad, unidad, unitario, total, signo = false, color }) {
  const delante = signo ? (cantidad < 0 ? "−" : "+") : "";
  return (
    <td style={{ ...td, color: color || colors.ink }}>
      <div style={{ fontSize: 10.5, color: color || colors.inkSoft }}>{delante}{fmt(Math.abs(cantidad))} {unidad || ""} × ${fmt(unitario)}</div>
      <strong style={{ fontWeight: 600 }}>{delante}${fmt(Math.abs(total))}</strong>
    </td>
  );
}

/** @param orden lo que devuelve laProximaOrden() */
export default function AsiQuedaLaOrden({ orden }) {
  if (!orden?.filas.length) return null;
  const nada = <td style={{ ...td, color: colors.muted }}>—</td>;
  return (
    <div className="asi-queda-la-orden" style={{ overflowX: "auto", margin: "8px 0 10px" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 11.5, width: "100%", minWidth: 560 }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: "left", paddingLeft: 0 }}>ASÍ QUEDA LA ORDEN</th>
            <th style={th}>APROBADO HOY</th><th style={th}>EN ESTA ORDEN</th><th style={th}>QUEDA</th>
          </tr>
        </thead>
        <tbody>
          {orden.filas.map(({ partida: p, rubro, antes, cambio, queda, enLugarDe, loReemplaza }, i) => (
            <tr key={i}>
              <td style={{ ...td, textAlign: "left", paddingLeft: 0, whiteSpace: "normal" }}>
                <div style={{ color: colors.ink }}>{rubro ? `${rubro.numero ?? ""} ${rubro.descripcion || p.descripcion}`.trim() : p.descripcion}</div>
                <div style={{ fontSize: 10, color: colors.muted }}>
                  {enLugarDe ? `Reemplaza a ${enLugarDe}` : loReemplaza ? `Sale del contrato: lo reemplaza «${loReemplaza.slice(0, 60)}»`
                    : !rubro ? "Trabajo nuevo" : queda.cantidad <= 0 ? "Sale del contrato" : p.tipo === "quita" ? "Baja la cantidad" : "Sube la cantidad"}
                  {rubro?._movido && ` · ${porQueEsaCantidad(rubro, fmt)}`}
                </div>
              </td>
              {antes ? <Cantidades {...antes} /> : nada}
              <Cantidades {...cambio} unidad={rubro?.unidad || p.unidad} signo color={cambio.total < 0 ? colors.success : colors.brand} />
              {queda ? <Cantidades {...queda} unidad={rubro.unidad} /> : <Cantidades {...cambio} unidad={p.unidad} />}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} style={{ ...td, borderTop: `2px solid ${colors.border}`, whiteSpace: "normal" }}>
              Suma ${fmt(orden.suma)} · resta ${fmt(orden.resta)} ·{" "}
              <strong>{Math.abs(orden.neto) < 0.005 ? "el cliente paga lo mismo"
                : `${orden.neto < 0 ? "al cliente se le descuentan" : "el cliente paga de más"} $${fmt(Math.abs(orden.neto))}`}</strong>
              <span style={{ color: colors.muted }}>, sin IVA ni honorarios</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
