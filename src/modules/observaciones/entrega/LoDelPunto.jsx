import { colors } from "../../../theme/colors";
import { deDondeSalio, etiquetasDe } from "./reglasDeDocumentos";

// LO QUE UN PUNTO DEL PUNCH LIST TIENE ADEMÁS DE LA OBSERVACIÓN, a la vista en
// su tarjeta: el acuerdo con el cliente y de qué documento y página salió
// (migración 520). El acuerdo se escribe en la «Tabla para completar».

const sello = { display: "inline-block", fontSize: 10.5, fontWeight: 700, color: colors.brand, background: colors.brandSoft, border: "none", borderRadius: 5, padding: "2px 7px", fontFamily: colors.font, whiteSpace: "nowrap", cursor: "pointer" };

/**
 * @param punto       { acuerdo, acuerdo_nombre, fuentes } o nada
 * @param documentos  los de la lista
 * @param onVer       (documentoId, pagina) abrir la página de donde salió
 */
export default function LoDelPunto({ punto = null, documentos = [], onVer }) {
  const acuerdo = String(punto?.acuerdo || "").trim();
  const fuentes = deDondeSalio(punto?.fuentes, etiquetasDe(documentos));
  if (!acuerdo && !fuentes.length) return null;
  return (
    <div className="lo-del-punto" style={{ marginBottom: 8, display: "grid", gap: 5 }}>
      {acuerdo && (
        <div className="acuerdo-del-punto" style={{ fontSize: 12.5, color: colors.ink, background: colors.brandSoft, borderRadius: 8, padding: "7px 10px", lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.brand, letterSpacing: 0.4 }}>ACUERDO</span>
          <div>{acuerdo}</div>
        </div>
      )}
      {fuentes.length > 0 && (
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", fontSize: 11, color: colors.muted }}>
          Salió de
          {fuentes.map((x, i) => (
            <button key={i} onClick={() => onVer?.(x.documentoId, x.pagina)} title="Abrir esa página del documento" style={sello}>{x.dice}</button>
          ))}
        </div>
      )}
    </div>
  );
}
