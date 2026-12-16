import { Fragment, useEffect, useState } from "react";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { porQueEsaCantidad } from "./rubrosVigentes.js";
import { porLoQuePasa } from "./opcionesDeLaOrden.js";

// LA ORDEN DE CAMBIO, ANTES DE CREARLA.
//
// El botón decía «3 diferencias · $904,14 de costo» y la orden salía sin que
// nadie hubiera visto qué iba a decir. Son las mismas partidas que se guardan
// (laProximaOrden).
//
// SE LEE POR LO QUE PASA: lo que se agrega, lo que sube, lo que se reemplaza y
// lo que baja. Era una lista corrida con nueve números por renglón —cantidad,
// unitario y total de lo aprobado, de lo que cambia y de lo que queda— y Hernán
// no la entendió (14/12/2026: «no entiendo este resumen de la orden»). Quedan
// cuatro: cuánto hay hoy, cuánto queda, a qué precio, y cuánto es para el cliente.
//
// Y DESDE ACÁ SE CAMBIA: cada renglón tiene su «cambiar», que abre debajo la
// misma tarjeta donde se lo decidió. Lo que se eligió en el presupuesto porque
// no se va a instalar (bajasDelContrato.js) dice cuánto queda en un casillero.

// El dibujo de la tabla está en tokens.css (.asi-queda-la-orden).

const cant = v => (Number(v) || 0).toLocaleString("es-EC", { maximumFractionDigits: 2 });
const conUnidad = (v, unidad) => `${cant(v)} ${unidad || ""}`.trim();
const conSigno = v => `${v < 0 ? "−" : "+"}$${fmt(Math.abs(v))}`;
const colorDe = v => (v < 0 ? colors.success : colors.ink);

/** Lo que sale, debajo de lo que entra en su lugar: la orden los numera lejos uno del otro y así se leen juntos. */
function comoSeLeen(filas) {
  const salen = filas.filter(f => f.loReemplaza), puestas = new Set();
  const juntas = filas.filter(f => !f.loReemplaza).flatMap(f => {
    const suyas = f.enLugarDe ? salen.filter(s => s.deLinea === f.deLinea) : [];
    suyas.forEach(s => puestas.add(s));
    return [f, ...suyas];
  });
  return [...juntas, ...salen.filter(s => !puestas.has(s))];
}

/** Cuánto se instala igual de algo que se baja. Se guarda al salir del casillero. */
function CuantoQueda({ queda, unidad, que, ocupado, onQueda }) {
  const [texto, setTexto] = useState(String(queda));
  useEffect(() => { setTexto(String(queda)); }, [queda]);
  const guardar = async () => {
    if (String(texto).trim() === "" || Number(texto) === queda) { setTexto(String(queda)); return; }
    // Si no se puede —más de lo que hay—, vuelve el que estaba y arriba se lee por qué.
    if (!(await onQueda(texto))) setTexto(String(queda));
  };
  return (
    <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
      <input className="cuanto-queda" type="number" step="any" min="0" value={texto} disabled={ocupado} aria-label={`cuánto queda de ${que}`}
        onChange={e => setTexto(e.target.value)} onBlur={guardar} onKeyDown={e => e.key === "Enter" && e.currentTarget.blur()}
        style={{ ...inputStyle, padding: "3px 6px", fontSize: 12, width: 62, textAlign: "right" }} />
      {unidad}
    </span>
  );
}

/**
 * @param orden     lo que devuelve laProximaOrden()
 * @param abierta   el id del renglón que se está cambiando
 * @param onCambiar (id) => void; sin esto la tabla es solo de lectura
 * @param detalle   (id) => la tarjeta de ese renglón
 * @param avisoDe   (id) => algo que hay que mirar antes de mandarla, o null
 * @param marcaDe   (id) => de qué cotización salió («C2 · Proveedor»), cuando la comparación tiene varias, o null
 * @param onQueda   (id, cuánto) => true si se guardó: cuánto queda de lo que no se instala
 * @param onDejar   (id) => ese rubro se queda en el contrato como estaba
 */
export default function AsiQuedaLaOrden({ orden, abierta = null, onCambiar = null, detalle = null, avisoDe = null, marcaDe = null, onQueda = null, onDejar = null, ocupado = false }) {
  if (!orden?.filas.length) return null;
  const grupos = porLoQuePasa(orden.filas);
  const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.brand, textDecoration: "underline" };
  return (
    <div className="asi-queda-la-orden">
      <table>
        <thead>
          <tr>
            <th>ASÍ QUEDA LA ORDEN</th><th>HOY</th><th>QUEDA</th><th>PRECIO</th><th>AL CLIENTE</th>
          </tr>
        </thead>
        {grupos.map(g => (
          <tbody key={g.id} className={`grupo-${g.id}`}>
            <tr className="grupo">
              <td colSpan={4} className="que-es"><strong>{g.titulo}</strong> <span style={{ color: colors.muted }}>· {g.dice}</span></td>
              {/* Con un solo grupo, su total ya es el de abajo. */}
              <td className="al-cliente" style={{ color: colorDe(g.total), fontWeight: 700 }}>{grupos.length > 1 ? conSigno(g.total) : ""}</td>
            </tr>
            {comoSeLeen(g.filas).map((f, i) => {
              const { partida: p, rubro, antes, cambio, queda, loReemplaza, delPresupuesto, deLinea } = f;
              const suya = deLinea != null && !loReemplaza, estaAbierta = suya && abierta === deLinea;
              const aviso = suya && !delPresupuesto ? avisoDe?.(deLinea) : null;
              const marca = deLinea != null && !loReemplaza ? marcaDe?.(deLinea) : null;
              const unidad = rubro?.unidad || p.unidad || "", nada = queda && queda.cantidad <= 0;
              const nombre = rubro ? `${rubro.numero ?? ""} ${rubro.descripcion || p.descripcion}`.trim() : p.descripcion;
              return (
                <Fragment key={i}>
                  <tr>
                    <td className={loReemplaza ? "que-es sale" : "que-es"}>
                      <div style={{ color: colors.ink }}>
                        {g.id === "reemplaza" && <span style={{ color: colors.muted }}>{loReemplaza ? "Sale: " : "Entra: "}</span>}{nombre}
                      </div>
                      <div style={{ fontSize: 10.5, color: colors.muted }}>
                        {marca && <span className="marca-cotizacion" style={{ color: colors.brand, fontWeight: 700 }}>{marca} · </span>}
                        {rubro?._movido && <>{porQueEsaCantidad(rubro, cant)}{suya ? " · " : ""}</>}
                        {suya && delPresupuesto && onDejar ? (
                          <button className="dejar-en-el-contrato" disabled={ocupado} onClick={() => onDejar(deLinea)} style={enlace}>dejarlo como estaba</button>
                        ) : suya && !delPresupuesto && onCambiar ? (
                          <button className="cambiar-renglon" aria-expanded={estaAbierta} onClick={() => onCambiar(estaAbierta ? null : deLinea)} style={enlace}>
                            {estaAbierta ? "cerrar" : "cambiar"}</button>
                        ) : null}
                      </div>
                      {aviso && <div className="mirar-antes" style={{ fontSize: 10.5, color: colors.warning, lineHeight: 1.4 }}>{aviso}</div>}
                    </td>
                    <td data-que="Hoy">{antes ? conUnidad(antes.cantidad, unidad) : "—"}</td>
                    <td data-que="Queda" className="queda">
                      {delPresupuesto && onQueda ? (
                        <CuantoQueda queda={queda.cantidad} unidad={unidad} que={nombre} ocupado={ocupado} onQueda={v => onQueda(deLinea, v)} />
                      ) : nada ? "nada" : conUnidad(queda ? queda.cantidad : cambio.cantidad, unidad)}
                    </td>
                    <td data-que="Precio">${fmt(cambio.unitario)}</td>
                    <td className="al-cliente" style={{ color: colorDe(cambio.total) }}>{conSigno(cambio.total)}</td>
                  </tr>
                  {estaAbierta && detalle && (
                    <tr className="detalle"><td colSpan={5}>{detalle(deLinea)}</td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        ))}
        <tfoot>
          <tr>
            <td colSpan={5}>
              <strong>{Math.abs(orden.neto) < 0.005 ? "El cliente paga lo mismo"
                : `${orden.neto < 0 ? "Al cliente se le descuentan" : "El cliente paga de más"} $${fmt(Math.abs(orden.neto))}`}</strong>
              <span style={{ color: colors.muted }}>, sin IVA ni honorarios</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
