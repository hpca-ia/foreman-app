// LO QUE DIJO EL SRI DE UN PAPEL DE LA ORDEN, en la fila del papel.
//
// Hernán, 15/12/2026: «si es factura dice FACTURA y puedes revisar en el SRI
// qué es, ya que tiene un número». En verde, la factura que el SRI tiene
// autorizada; en rojo, la que no va a aceptar —no autorizada, a nombre de otro,
// de un proveedor fantasma, un negocio popular que cobra IVA—; en ámbar, lo que
// hay que reclamarle al proveedor o que el SRI no contestó.
//
// Acá no se pregunta nada: se muestra lo guardado (o lo que acaba de contestar)
// y, si no contestó, el botón para volver a preguntar.
import { colors } from "../../theme/colors";
import { queDijoElSri } from "./sriDelPapel.js";

/**
 * @param respuesta    lo que contestó el SRI (sriDelPapel o preguntarAlSri)
 * @param preguntando  se le está preguntando ahora
 * @param onPreguntar  volver a preguntar; sin esto no hay botón
 */
export default function LoQueDijoElSri({ respuesta, preguntando = false, onPreguntar = null }) {
  if (preguntando) {
    return <div className="sri-del-papel sri-preguntando" style={{ fontSize: 10.5, color: colors.muted, marginTop: 3 }}>Preguntándole al SRI por este papel…</div>;
  }
  const q = queDijoElSri(respuesta);
  if (q.tono === "nada" || !q.texto) return null;
  const color = { ok: colors.success, grave: colors.danger, aviso: colors.warning }[q.tono] || colors.muted;
  const puedeVolver = !!onPreguntar && (respuesta?.estado === "sin_respuesta" || respuesta?.estado === "solo_ruc");
  return (
    <div className={`sri-del-papel sri-${q.tono}`} style={{ fontSize: 10.5, color, marginTop: 3, lineHeight: 1.45, overflowWrap: "anywhere" }}>
      <strong>SRI · </strong>{q.texto}
      {q.detalle.length > 0 && (
        <span style={{ color: colors.inkSoft }}>{" "}{q.detalle.slice(0, 2).join(" ")}</span>
      )}
      {puedeVolver && (
        <button type="button" className="volver-a-preguntar-al-sri" onClick={onPreguntar}
          style={{ marginLeft: 6, background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 10.5,
            fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
          Volver a preguntar
        </button>
      )}
    </div>
  );
}
