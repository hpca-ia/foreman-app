import { Fragment } from "react";
import { colors } from "../../theme/colors";
import { plata, dichoDeLoQueSeCompra } from "./porRenglones.js";

// QUÉ SE COMPRA CON ESTA ORDEN: la lista, con sus cantidades.
//
// Hernán, 14/12/2026: «después que Diferencias realiza la ODC, esta debe
// especificar qué ítems comprar y enseñar las cantidades, tal cual como en su
// proforma analizada».
//
// Va arriba, antes del papel del proveedor: el papel trae TODO lo que cotizó y
// con sus cantidades; esto es lo que se le pide. Solo lo que entra —lo que
// quedó afuera va aparte y plegado—, con la cantidad que se pide, y abajo la
// misma cuenta que da el monto de la orden (porRenglones.loQueSeCompra).
//
// No se toca nada desde acá: se aprueba y se reparte más abajo, en la
// cotización, como siempre.

const cant = v => Number(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });
const cuanto = r => (r.cantidad ? `${cant(r.cantidad)}${r.unidad ? ` ${r.unidad}` : ""}` : "—");

const th = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, padding: "0 0 4px", textAlign: "right", whiteSpace: "nowrap" };
const td = { fontSize: 12, color: colors.ink, padding: "6px 0", verticalAlign: "top", textAlign: "right", whiteSpace: "nowrap" };

/**
 * @param compra     lo de porRenglones.loQueSeCompra
 * @param proveedor  a quién se le compra
 * @param pedido     true mientras espera el visto: todavía es lo que se pide
 */
export default function QueSeCompra({ compra, proveedor = "", pedido = false }) {
  if (!compra?.renglones?.length) return null;
  const { renglones, noVan, totales, nota } = compra;
  return (
    <div className="que-se-compra" style={{ background: colors.bg, borderRadius: 8, padding: "10px 11px" }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>
        {pedido ? "QUÉ SE PIDE COMPRAR" : "QUÉ SE COMPRA"}
      </div>
      <div className="a-quien-se-le-compra" style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.45, margin: "2px 0 8px" }}>
        {proveedor ? <>A <strong style={{ color: colors.ink }}>{proveedor}</strong>. </> : null}
        {dichoDeLoQueSeCompra(compra)} Sin IVA en cada renglón.
      </div>

      <div style={{ overflowX: "auto" }}>
        <table className="lista-de-lo-que-se-compra" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: "left", width: 22 }}>N°</th>
              <th style={{ ...th, textAlign: "left" }}>QUÉ</th>
              <th style={{ ...th, paddingLeft: 10 }}>CANTIDAD</th>
              <th style={{ ...th, paddingLeft: 10 }}>P. UNITARIO</th>
              <th style={{ ...th, paddingLeft: 10 }}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {renglones.map((r, k) => (
              <Fragment key={r.id ?? k}>
                <tr className="renglon-que-se-compra" style={{ borderTop: `1px solid ${colors.border}` }}>
                  <td style={{ ...td, textAlign: "left", color: colors.muted, paddingBottom: r.delPapel ? 1 : 6 }}>{k + 1}</td>
                  <td style={{ ...td, textAlign: "left", whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35,
                    paddingBottom: r.delPapel ? 1 : 6 }}>{r.descripcion}</td>
                  <td className="cantidad-que-se-compra" style={{ ...td, paddingLeft: 10, fontWeight: 700 }}>{cuanto(r)}</td>
                  <td style={{ ...td, paddingLeft: 10, color: colors.inkSoft }}>{r.unitario ? plata(r.unitario) : "—"}</td>
                  <td style={{ ...td, paddingLeft: 10, fontWeight: 600 }}>{plata(r.monto)}</td>
                </tr>
                {/* En su propia fila, a todo el ancho: en el teléfono, adentro de la columna del texto se partía en cuatro renglones. */}
                {r.delPapel && (
                  <tr className="cantidad-corregida">
                    <td />
                    <td colSpan={4} style={{ fontSize: 10.5, color: colors.warning, padding: "0 0 6px", lineHeight: 1.35 }}>
                      Cantidad corregida: su cotización dice {cant(r.delPapel.cantidad)}{r.unidad ? ` ${r.unidad}` : ""}, {plata(r.delPapel.monto)}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            {totales.map(([rotulo, monto], k) => {
              const ultimo = k === totales.length - 1;
              return (
                <tr key={rotulo} className={ultimo ? "total-de-lo-que-se-compra" : undefined}
                  style={{ borderTop: k === 0 ? `1px solid ${colors.ink}` : "none" }}>
                  <td colSpan={4} style={{ ...td, padding: k === 0 ? "6px 0 2px" : "2px 0", whiteSpace: "normal",
                    color: ultimo ? colors.ink : colors.inkSoft, fontWeight: ultimo ? 700 : 400 }}>{rotulo}</td>
                  <td style={{ ...td, padding: k === 0 ? "6px 0 2px" : "2px 0", paddingLeft: 10,
                    fontWeight: ultimo ? 700 : 400, fontSize: ultimo ? 13 : 12 }}>{plata(monto)}</td>
                </tr>
              );
            })}
          </tfoot>
        </table>
      </div>
      {nota && <div className="nota-de-lo-que-se-compra" style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45, marginTop: 4 }}>{nota}</div>}

      {noVan.length > 0 && (
        <details className="no-se-compra" style={{ marginTop: 8 }}>
          <summary style={{ fontSize: 11.5, color: colors.inkSoft, cursor: "pointer" }}>
            De su cotización no {noVan.length === 1 ? "se compra 1 renglón" : `se compran ${noVan.length} renglones`}
          </summary>
          <div style={{ marginTop: 4 }}>
            {noVan.map((r, k) => (
              <div key={r.id ?? k} className="renglon-que-no-se-compra" style={{ display: "flex", gap: 8, justifyContent: "space-between",
                fontSize: 11.5, color: colors.muted, padding: "3px 0", borderTop: k ? `1px solid ${colors.border}` : "none" }}>
                <span style={{ overflowWrap: "anywhere", minWidth: 0 }}>{r.descripcion}{r.cantidad ? ` · ${cuanto(r)}` : ""}</span>
                <span style={{ whiteSpace: "nowrap" }}>{plata(r.monto)}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
