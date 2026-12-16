import { colors } from "../theme/colors";
import { enLetras, fechaDudosa, diaDeEcuador } from "../modules/controlObra/fechaDudosa.js";

// LA FECHA CON EL MES EN LETRAS, debajo de donde se pone la fecha de un papel.
//
// Hernán, 15/12/2026: «¿el llenado de fechas debería ser por mes, no por
// número?». En Ecuador el papel pone primero el día: 01/12/2026 es el 1 de
// diciembre. Con el número solo, el 12 de enero pasaba sin que nadie lo
// viera; con el mes escrito, se ve. Y si parece al revés —lejos de hoy, y
// con el día y el mes cambiados cae justo—, lo dice y se cambia con un toque.
//
// @param fecha       AAAA-MM-DD
// @param desde       el día contra el que se mira (el de la carga); hoy si no se da
// @param onCambiar   (fecha) => void, para el botón que la pone al derecho

export default function FechaEnLetras({ fecha, desde = null, onCambiar = null }) {
  const letras = enLetras(fecha, { conDia: true });
  if (!letras) return null;
  const duda = fechaDudosa(fecha, desde || diaDeEcuador(new Date().toISOString()));
  return (
    <div className={duda ? "fecha-en-letras fecha-al-reves" : "fecha-en-letras"}
      style={{ fontSize: 11, marginTop: 3, lineHeight: 1.45, color: duda ? colors.warning : colors.muted, overflowWrap: "anywhere" }}>
      {letras}
      {duda?.seria && <> · ¿No será el <strong>{enLetras(duda.seria)}</strong>? En Ecuador el papel pone primero el día.</>}
      {duda && !duda.seria && <> · Es de después de {desde ? "cuando se cargó" : "hoy"}: un papel no puede ser del futuro.</>}
      {duda?.seria && onCambiar && (
        <button type="button" className="poner-la-fecha" onClick={() => onCambiar(duda.seria)}
          style={{ marginLeft: 6, border: `1px solid ${colors.warning}`, background: colors.surface, color: colors.warning,
            borderRadius: 11, padding: "1px 8px", fontSize: 10.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
          Poner {enLetras(duda.seria)}
        </button>
      )}
    </div>
  );
}
