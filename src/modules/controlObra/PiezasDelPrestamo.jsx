import { Paperclip, X } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { abrirArchivo } from "../../lib/archivos";
import { FORMAS } from "./fondos";

// Lo que se repite en un préstamo, se lo mire desde la caja de un proyecto o
// desde la oficina: anotar una devolución, el papel que lo respalda y la
// pregunta antes de borrar. Es la misma fila en los dos lados, así que se
// llena igual en los dos.

const mini = { ...inputStyle, padding: "7px 9px", fontSize: 12.5 };
const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };

/**
 * Anotar o corregir una devolución.
 * `cuentas`: las de HCARQ, solo en la oficina. Sin ellas no se pregunta.
 */
export function FormularioDeDevolucion({ titulo, dev, pon, onGuardar, onCancelar, guardando, cuentas = null }) {
  return (
    <div className="caja-devolucion-form" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 10, marginTop: 8, display: "grid", gap: 8 }}>
      <div style={{ fontSize: 11.5, color: colors.inkSoft }}>{titulo}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
        <div>
          <label style={lbl}>FECHA</label>
          <input aria-label="Fecha de la devolución" type="date" value={dev.fecha} onChange={e => pon({ fecha: e.target.value })} style={mini} />
        </div>
        <div>
          <label style={lbl}>MONTO (US$)</label>
          <input aria-label="Monto de la devolución" type="number" step="0.01" min="0" value={dev.monto}
            onChange={e => pon({ monto: e.target.value })} style={mini} />
        </div>
        <div>
          <label style={lbl}>CÓMO</label>
          <select aria-label="Cómo se devolvió" value={dev.forma_pago} onChange={e => pon({ forma_pago: e.target.value })} style={mini}>
            {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        {cuentas && (
          <div>
            <label style={lbl}>CUENTA DE HCARQ (OPCIONAL)</label>
            <select aria-label="Cuenta de la devolución" value={dev.cuenta_id || ""} onChange={e => pon({ cuenta_id: e.target.value })} style={mini}>
              <option value="">Sin indicar</option>
              {cuentas.map(c => <option key={c.id} value={String(c.id)}>{c.texto}</option>)}
            </select>
          </div>
        )}
        <div>
          <label style={lbl}>COMPROBANTE</label>
          <input aria-label="Comprobante de la devolución" value={dev.documento} onChange={e => pon({ documento: e.target.value })}
            placeholder="N° de cheque o transferencia" style={mini} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="primary" size="sm" onClick={onGuardar} disabled={guardando}>Guardar</Button>
        <Button variant="outline" size="sm" onClick={onCancelar}>Cancelar</Button>
      </div>
    </div>
  );
}

/** El papel de respaldo, en el formulario: el ya guardado o uno por subir. */
export function ElegirRespaldo({ form, pon, archivo, onArchivo }) {
  const nombre = archivo?.name || form.archivo_nombre;
  const quitar = () => { if (archivo) onArchivo(null); else pon({ archivo_url: null, archivo_nombre: null }); };
  return (
    <div>
      <label style={lbl}>PAPEL DE RESPALDO (OPCIONAL)</label>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <label className="adjuntar-respaldo" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 11px", fontSize: 12,
          fontWeight: 600, color: colors.inkSoft, background: colors.surface, border: `1.5px solid ${colors.border}`,
          borderRadius: colors.radiusMd, cursor: "pointer" }}>
          <Paperclip size={13} /> {nombre ? "Cambiar" : "Adjuntar"}
          <input aria-label="Papel de respaldo" type="file" accept="image/*,.pdf" style={{ display: "none" }}
            onChange={e => { const f = e.target.files?.[0]; if (f) onArchivo(f); e.target.value = ""; }} />
        </label>
        {nombre && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: colors.inkSoft, minWidth: 0 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 220 }}>{nombre}</span>
            <button type="button" onClick={quitar} aria-label="Quitar el papel de respaldo" title="Quitar"
              style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 4 }}><X size={13} /></button>
          </span>
        )}
      </div>
    </div>
  );
}

/** El botón para abrir el papel de un préstamo ya guardado. */
export function VerRespaldo({ prestamo }) {
  if (!prestamo?.archivo_url) return null;
  return (
    <button type="button" className="ver-respaldo" onClick={() => abrirArchivo(prestamo.archivo_url, { nombre: prestamo.archivo_nombre || "" })}
      style={{ background: "none", border: "none", padding: "2px 0", color: colors.brand, cursor: "pointer", fontFamily: colors.font,
        fontSize: 11, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}>
      <Paperclip size={11} /> Ver respaldo
    </button>
  );
}

export function Confirmar({ texto, onSi, onNo, ocupado, si = "Sí, borrar" }) {
  return (
    <div className="caja-confirmar" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 12, color: colors.danger,
      background: colors.dangerSoft, borderRadius: colors.radiusMd, padding: "7px 10px", flexBasis: "100%" }}>
      <span style={{ flex: "1 1 200px" }}>{texto}</span>
      <Button variant="outline" size="sm" onClick={onSi} disabled={ocupado}>{si}</Button>
      <Button variant="outline" size="sm" onClick={onNo}>No</Button>
    </div>
  );
}
