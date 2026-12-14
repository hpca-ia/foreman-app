import { Fragment } from "react";
import { Check, Sparkles } from "lucide-react";
import { colors } from "../../theme/colors";
import { plata, dichoDeLoQueSeCompra } from "./porRenglones.js";
import DestinoEnElPresupuesto from "../../components/DestinoEnElPresupuesto";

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
// Y ES LA ÚNICA LISTA (Hernán, 14/12/2026: «se repite el que se compra con el
// detalle de la cotización donde envías al control de presupuesto, hay
// información redundante»). Los mismos renglones salían acá, debajo de la
// cotización con su rubro, y otra vez al pagar. Ahora el rubro de cada uno se
// elige acá, y quien da el visto marca acá lo que aprueba.

const cant = v => Number(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });
const cuanto = r => (r.cantidad ? `${cant(r.cantidad)}${r.unidad ? ` ${r.unidad}` : ""}` : "—");

const th = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, padding: "0 0 4px", textAlign: "right", whiteSpace: "nowrap" };
const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.brand, display: "inline-flex", alignItems: "center", gap: 4 };
const td = { fontSize: 12, color: colors.ink, padding: "6px 0", verticalAlign: "top", textAlign: "right", whiteSpace: "nowrap" };

/**
 * @param compra     lo de porRenglones.loQueSeCompra
 * @param proveedor  a quién se le compra
 * @param pedido     true mientras espera el visto: todavía es lo que se pide
 * @param asignar    a qué rubro va cada renglón (migración 217), o null:
 *                   { opciones, destinoDe(id), eligiendoId, onElegir(id), onQuitar(id), onProponer(), proponiendo, aviso }
 * @param marcar     quien da el visto decide por renglón, o null:
 *                   { fuera: Set, onMarcar(id), onTodos() }. Los que saca quedan en su lugar, tachados.
 */
export default function QueSeCompra({ compra, proveedor = "", pedido = false, asignar = null, marcar = null, ocupado = false }) {
  if (!compra?.renglones?.length && !(marcar && compra?.noVan?.length)) return null;
  const { renglones, noVan, totales, nota } = compra;
  const filas = marcar ? [...renglones, ...noVan].sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0)) : renglones;
  const conRubro = asignar ? renglones.filter(r => asignar.destinoDe(r.id)).length : 0;
  const faltanRubros = !!asignar && conRubro < renglones.length;
  return (
    <div className="que-se-compra" style={{ background: colors.bg, borderRadius: 8, padding: "10px 11px" }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>
        {pedido ? "QUÉ SE PIDE COMPRAR" : "QUÉ SE COMPRA"}
      </div>
      <div className="a-quien-se-le-compra" style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.45, margin: "2px 0 8px" }}>
        {proveedor ? <>A <strong style={{ color: colors.ink }}>{proveedor}</strong>. </> : null}
        {renglones.length ? `${dichoDeLoQueSeCompra(compra)} Sin IVA en cada renglón.` : "No queda ningún renglón marcado: así no hay nada para aprobar."}
        {marcar && renglones.length > 0 ? " Sacale la marca a lo que no aprobás." : ""}
      </div>
      {((faltanRubros && renglones.length > 0) || (marcar && marcar.fuera.size > 0)) && (
        <div className="reparto-de-la-cotizacion" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", fontSize: 11, color: colors.inkSoft, margin: "0 0 6px" }}>
          {faltanRubros && <span>{conRubro} de {renglones.length} con rubro del presupuesto.</span>}
          {faltanRubros && asignar.onProponer && (
            <button type="button" className="nova-propone-rubros" disabled={ocupado || !!asignar.proponiendo} onClick={() => asignar.onProponer()} style={enlace}>
              <Sparkles size={11} /> {asignar.proponiendo ? "NOVA está eligiendo…" : "Que NOVA proponga los rubros"}
            </button>
          )}
          {marcar && marcar.fuera.size > 0 && (
            <button type="button" className="marcar-todos" disabled={ocupado} onClick={() => marcar.onTodos()} style={enlace}><Check size={11} /> Marcar todos</button>
          )}
        </div>
      )}
      {asignar?.aviso && <div className="aviso-del-reparto" role="alert" style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45, margin: "0 0 6px" }}>{asignar.aviso}</div>}

      <div style={{ overflowX: "auto" }}>
        <table className="lista-de-lo-que-se-compra" style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: "left", width: marcar ? 28 : 22 }}>{marcar ? "" : "N°"}</th>
              <th style={{ ...th, textAlign: "left" }}>QUÉ</th>
              <th style={{ ...th, paddingLeft: 10 }}>CANTIDAD</th>
              <th style={{ ...th, paddingLeft: 10 }}>P. UNITARIO</th>
              <th style={{ ...th, paddingLeft: 10 }}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((r, k) => {
              const afuera = !!marcar && marcar.fuera.has(r.id);
              const pegado = r.delPapel || (asignar && !afuera);
              const apagado = afuera ? { color: colors.muted, textDecoration: "line-through" } : {};
              return (
              <Fragment key={r.id ?? k}>
                {/* Toda la fila la marca: en el iPad el dedo no acierta a un cuadrado de 18 px. */}
                <tr className={afuera ? "renglon-que-se-saca" : "renglon-que-se-compra"} style={{ borderTop: `1px solid ${colors.border}`, cursor: marcar ? "pointer" : undefined }}
                  onClick={marcar && !ocupado ? () => marcar.onMarcar(r.id) : undefined}>
                  <td style={{ ...td, textAlign: "left", color: colors.muted, paddingBottom: pegado ? 1 : 6 }}>
                    {marcar ? (
                      <input type="checkbox" checked={!afuera} disabled={ocupado} aria-label={`Aprobar: ${r.descripcion}`}
                        onClick={ev => ev.stopPropagation()} onChange={() => marcar.onMarcar(r.id)}
                        style={{ width: 18, height: 18, margin: 0, accentColor: colors.brand }} />
                    ) : k + 1}
                  </td>
                  <td style={{ ...td, textAlign: "left", whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35,
                    paddingBottom: pegado ? 1 : 6, ...apagado }}>{r.descripcion}</td>
                  <td className="cantidad-que-se-compra" style={{ ...td, paddingLeft: 10, fontWeight: 700, ...apagado }}>{cuanto(r)}</td>
                  <td style={{ ...td, paddingLeft: 10, color: colors.inkSoft, ...apagado }}>{r.unitario ? plata(r.unitario) : "—"}</td>
                  <td style={{ ...td, paddingLeft: 10, fontWeight: 600, ...apagado }}>{plata(r.monto)}</td>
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
                {/* A QUÉ RUBRO VA (Hernán, 11/12/2026): en el presupuesto al costado, y se guarda solo. */}
                {asignar && !afuera && (
                  <tr className="rubro-del-renglon">
                    <td />
                    <td colSpan={4} style={{ padding: "0 0 7px" }}>
                      {/* El ancho lo pone la tabla, no el nombre del rubro: si no, en el teléfono la lista se sale. */}
                      <div style={{ width: 0, minWidth: "100%" }}>
                        <div style={{ maxWidth: 420 }}>
                          <DestinoEnElPresupuesto destino={asignar.destinoDe(r.id)} opciones={asignar.opciones} disabled={ocupado}
                            eligiendo={asignar.eligiendoId === r.id} onElegir={() => asignar.onElegir(r.id)} onQuitar={() => asignar.onQuitar(r.id)} />
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            {renglones.length > 0 && totales.map(([rotulo, monto], k) => {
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

      {!marcar && noVan.length > 0 && (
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
