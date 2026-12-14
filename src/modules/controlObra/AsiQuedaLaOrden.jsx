import { Fragment } from "react";
import { colors } from "../../theme/colors";
import { fmt } from "./calculos";
import { porQueEsaCantidad } from "./rubrosVigentes.js";

// LA ORDEN DE CAMBIO, ANTES DE CREARLA.
//
// El botón decía «3 diferencias · $904,14 de costo» y la orden salía sin que
// nadie hubiera visto qué iba a decir. Acá está renglón por renglón: lo aprobado
// hoy, lo que cambia y en cuánto queda, con cantidad y unitario de cada lado.
// Son las mismas partidas que se guardan (laProximaOrden).
//
// Y DESDE ACÁ SE CAMBIA: cada renglón tiene su «cambiar», que abre debajo la
// misma tarjeta donde se lo decidió. No hay otra lista con las mismas cosas.

// El dibujo de la tabla está en tokens.css (.asi-queda-la-orden): en el teléfono
// cada renglón se lee de arriba abajo, sin desplazar hacia el costado para ver
// la plata.

function Cantidades({ que, clase = "", cantidad, unidad, unitario, total, signo = false, color }) {
  const delante = signo ? (cantidad < 0 ? "−" : "+") : "";
  return (
    <td data-que={que} className={clase} style={{ color: color || colors.ink }}>
      <span className="cuenta" style={{ color: color || colors.inkSoft }}>{delante}{fmt(Math.abs(cantidad))} {unidad || ""} × ${fmt(unitario)}</span>
      <strong style={{ fontWeight: 600 }}>{delante}${fmt(Math.abs(total))}</strong>
    </td>
  );
}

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

/**
 * @param orden     lo que devuelve laProximaOrden()
 * @param abierta   el id del renglón que se está cambiando
 * @param onCambiar (id) => void; sin esto la tabla es solo de lectura
 * @param detalle   (id) => la tarjeta de ese renglón
 * @param avisoDe   (id) => algo que hay que mirar antes de mandarla, o null
 */
export default function AsiQuedaLaOrden({ orden, abierta = null, onCambiar = null, detalle = null, avisoDe = null }) {
  if (!orden?.filas.length) return null;
  return (
    <div className="asi-queda-la-orden">
      <table>
        <thead>
          <tr>
            <th>ASÍ QUEDA LA ORDEN</th><th>APROBADO HOY</th><th>EN ESTA ORDEN</th><th>QUEDA</th>
          </tr>
        </thead>
        <tbody>
          {comoSeLeen(orden.filas).map(({ partida: p, rubro, antes, cambio, queda, enLugarDe, loReemplaza, deLinea }, i) => {
            const suya = deLinea != null && !loReemplaza, estaAbierta = suya && abierta === deLinea, aviso = suya ? avisoDe?.(deLinea) : null;
            return (
            <Fragment key={i}>
            <tr>
              <td className={loReemplaza ? "que-es sale" : "que-es"}>
                <div style={{ color: colors.ink }}>{rubro ? `${rubro.numero ?? ""} ${rubro.descripcion || p.descripcion}`.trim() : p.descripcion}</div>
                <div style={{ fontSize: 10, color: colors.muted }}>
                  {enLugarDe ? `Reemplaza a ${enLugarDe}` : loReemplaza ? `Sale del contrato: lo reemplaza «${loReemplaza.slice(0, 60)}»`
                    : !rubro ? "Trabajo nuevo" : queda.cantidad <= 0 ? "Sale del contrato" : p.tipo === "quita" ? "Baja la cantidad" : "Sube la cantidad"}
                  {rubro?._movido && ` · ${porQueEsaCantidad(rubro, fmt)}`}
                  {suya && onCambiar && <>{" · "}
                    <button className="cambiar-renglon" aria-expanded={estaAbierta} onClick={() => onCambiar(estaAbierta ? null : deLinea)}
                      style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.brand, textDecoration: "underline" }}>
                      {estaAbierta ? "cerrar" : "cambiar"}</button></>}
                </div>
                {aviso && <div className="mirar-antes" style={{ fontSize: 10.5, color: colors.danger, lineHeight: 1.4 }}>{aviso}</div>}
              </td>
              {antes ? <Cantidades que="Aprobado hoy" {...antes} /> : <td className="vacia">—</td>}
              <Cantidades que="En esta orden" {...cambio} unidad={rubro?.unidad || p.unidad} signo color={cambio.total < 0 ? colors.success : colors.brand} />
              {queda && queda.cantidad <= 0 ? <td data-que="Queda" className="sale-del-contrato">sale</td>
                : queda ? <Cantidades que="Queda" {...queda} unidad={rubro.unidad} /> : <Cantidades clase="vacia" {...cambio} unidad={p.unidad} />}
            </tr>
            {estaAbierta && detalle && (
              <tr className="detalle"><td colSpan={4}>{detalle(deLinea)}</td></tr>
            )}
            </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>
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
