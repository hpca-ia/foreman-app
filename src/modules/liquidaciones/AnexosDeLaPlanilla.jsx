import { colors } from "../../theme/colors";
import { abrirArchivo } from "../../lib/archivos";
import { paraQueEs } from "./hoja";
import { Caja, CampoTexto, Boton, Chip } from "./piezas";

// LOS ANEXOS DE LA PLANILLA (Hernán, 28/12/2026: «también en las planillas
// incluir anexos, dibujos, facturas, etc. que justifiquen lo que se está
// cobrando o cualquier reducción»).
//
// Una sola lista con todos los archivos de la planilla: los que van para toda
// la planilla y los que respaldan un renglón (un rubro, un adicional o un
// descuento), cada uno con su nota, que dice para qué es. La nota se guarda
// sola al salir del casillero. Los archivos se suben, o se toman del control
// sin subirlos de nuevo. Salen listados en la hoja impresa, y «PDF con anexos»
// los lleva detrás, enteros.

export default function AnexosDeLaPlanilla({ archivos = [], editar, puedeControl, ocupado, onSubir, onDelControl, onNota, onQuitar, onPdfConAnexos }) {
  return (
    <Caja titulo="ANEXOS DE LA PLANILLA" extra="dibujos, fotos y facturas que justifican lo que se cobra o lo que se descuenta">
      {!archivos.length && (
        <div style={{ fontSize: 13.5, color: colors.muted, marginBottom: editar ? 10 : 0 }}>
          {editar ? "Todavía no hay ningún anexo." : "Sin anexos."}
        </div>
      )}
      {archivos.map((a, i) => (
        <div key={a.id} className="anexo-de-la-planilla"
          style={{ display: "flex", gap: "6px 14px", alignItems: "flex-start", flexWrap: "wrap", padding: "8px 0", borderTop: i ? `1px solid ${colors.neutralSoft}` : "none" }}>
          <div style={{ flex: "1 1 260px", minWidth: 0 }}>
            <button type="button" onClick={() => abrirArchivo(a.storage_path, { nombre: a.nombre })}
              style={{ border: "none", background: "none", padding: 0, color: colors.brand, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, textAlign: "left", overflowWrap: "anywhere" }}>
              {i + 1}. 📎 {a.nombre}
            </button>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 3 }}>
              <span style={{ fontSize: 12.5, color: colors.inkSoft, overflowWrap: "anywhere" }}>Respalda a: <b>{paraQueEs(a)}</b></span>
              {a.factura_id && <Chip tono="gris">del control{a.tr && !String(a.nombre || "").includes(`TR${a.tr}`) ? ` · TR${a.tr}` : ""}</Chip>}
            </div>
          </div>
          <div style={{ flex: "2 1 300px", minWidth: 0 }}>
            {editar
              ? <CampoTexto valor={a.nota} placeholder="Nota: para qué es este anexo" ariaLabel={`Nota del anexo ${a.nombre}`} onGuardar={v => onNota(a, v)} />
              : a.nota ? <div style={{ fontSize: 13.5, overflowWrap: "anywhere" }}>{a.nota}</div>
                : <span style={{ fontSize: 13, color: colors.muted }}>Sin nota.</span>}
          </div>
          {editar && (
            <button type="button" aria-label={`Quitar el anexo ${a.nombre}`} onClick={() => onQuitar(a)}
              style={{ border: "none", background: "none", color: colors.muted, cursor: "pointer", fontSize: 18, lineHeight: 1, padding: "6px 4px" }}>×</button>
          )}
        </div>
      ))}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: archivos.length ? 10 : 0 }}>
        {editar && <Boton tono="borde" ocupado={ocupado === "subir"} onClick={onSubir}>Subir un archivo</Boton>}
        {editar && puedeControl && <Boton tono="borde" onClick={onDelControl}>Tomar un papel del control</Boton>}
        {archivos.length > 0 && <Boton tono="borde" ocupado={ocupado === "pdf-anexos"} onClick={onPdfConAnexos}>PDF con anexos</Boton>}
        {editar && (
          <span style={{ fontSize: 12.5, color: colors.inkSoft, flex: "1 1 240px" }}>
            Estos van para toda la planilla. Para respaldar un renglón, usá «Subir» o «Del control» en su fila.
          </span>
        )}
      </div>
    </Caja>
  );
}
