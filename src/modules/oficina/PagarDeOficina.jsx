import { useMemo, useState } from "react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "../controlObra/calculos";
import { FORMAS } from "../controlObra/fondos";
import { Confirmar } from "../controlObra/PiezasDelPrestamo";
import { pagar, subirPapel } from "./oficina";
import { asientosDelPago } from "./repartoDeOficina.js";
import { loQueSeAnota, esCorreo } from "./gastosYSueldos.js";
import { mini, lbl, columnas, enlace, tabla, BotonDeArchivo, VerPapel } from "./piezasDeOficina";

// REGISTRAR UN PAGO, de un gasto o de los sueldos de un mes.
//
// Antes de marcarlo se ve lo que se va a anotar: de dónde sale, a quién le
// corresponde y quién le queda debiendo a quién. Es la misma cuenta que se
// guarda, no otra.

// En los sueldos el comprobante va en cada uno, y le llega por correo a esa
// persona (migración 231): al pagar varios no se pide uno para todos. Al pagar
// uno solo (`deUnSueldo`, Hernán 16/12/2026) se sube ahí mismo: es el de esa
// persona, no el del pago, y `onListo` lo devuelve para anotarlo en su sueldo.
export default function PagarDeOficina({ que, partidas, concepto, hoy, quien, nombreDe, cuentas, onListo, onCancelar, sinComprobante = false, deUnSueldo = null }) {
  const [form, setForm] = useState({ fecha: hoy, forma_pago: "transferencia", documento: "" });
  const [archivo, setArchivo] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const asientos = useMemo(() => asientosDelPago(partidas), [partidas]);
  const nota = useMemo(() => loQueSeAnota(asientos, { nombreDe, nombreDeCuenta: id => cuentas.find(c => Number(c.id) === Number(id))?.texto }), [asientos, nombreDe, cuentas]);
  const pon = campos => { setError(""); setForm(f => ({ ...f, ...campos })); };

  async function marcar() {
    if (!form.fecha) { setError("Falta la fecha del pago."); return; }
    setGuardando(true); setError("");
    // Se sube antes de pagar: si no sube, no se paga nada.
    const papel = archivo ? await subirPapel(deUnSueldo ? "sueldos" : "pagos", archivo) : {};
    const enElPago = deUnSueldo ? {} : { archivo_url: papel.ruta, archivo_nombre: papel.nombre };
    const mal = papel.error || await pagar({ que, partidas, quien, form: { ...form, concepto, ...enElPago } });
    setGuardando(false);
    if (mal) { setError(mal); return; }
    onListo(deUnSueldo && papel.ruta ? papel : null);
  }

  return (
    <div className="oficina-pagar" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, display: "grid", gap: 10 }}>
      <LoQueSeAnota nota={nota} />
      <div style={columnas(130)}>
        <div>
          <label style={lbl}>FECHA DEL PAGO</label>
          <input aria-label="Fecha del pago" type="date" value={form.fecha} onChange={e => pon({ fecha: e.target.value })} style={mini} />
        </div>
        <div>
          <label style={lbl}>CÓMO</label>
          <select aria-label="Cómo se pagó" value={form.forma_pago} onChange={e => pon({ forma_pago: e.target.value })} style={mini}>
            {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
        <div>
          <label style={lbl}>N° DE COMPROBANTE</label>
          <input aria-label="Número de comprobante" value={form.documento} onChange={e => pon({ documento: e.target.value })} placeholder="Cheque o transferencia" style={mini} />
        </div>
      </div>
      {deUnSueldo ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <BotonDeArchivo texto={archivo ? "Cambiar" : "Subir su comprobante"} etiqueta={`Comprobante del sueldo de ${deUnSueldo.de}`} onArchivo={setArchivo} ocupado={guardando} />
          {archivo && <span style={{ fontSize: 11.5, color: colors.inkSoft }}>{archivo.name}</span>}
          <span className="a-quien-le-llega" style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.45 }}>
            {esCorreo(deUnSueldo.correo) ? `Le llega por correo a ${String(deUnSueldo.correo).trim()}.` : "Sin correo en su ficha: se guarda, pero no se le manda."}
          </span>
        </div>
      ) : sinComprobante ? (
        <div style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.45 }}>El comprobante de cada persona se sube después, en su sueldo, y le llega por correo.</div>
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <BotonDeArchivo texto={archivo ? "Cambiar" : "Subir el comprobante"} etiqueta="Comprobante del pago" onArchivo={setArchivo} ocupado={guardando} />
          {archivo && <span style={{ fontSize: 11.5, color: colors.inkSoft }}>{archivo.name}</span>}
        </div>
      )}
      {error && <div style={{ color: colors.danger, fontSize: 12 }}>{error}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Button variant="primary" size="sm" onClick={marcar} disabled={guardando}>{guardando ? "Guardando…" : `Marcar pagado $${fmt(asientos.total)}`}</Button>
        <Button variant="outline" size="sm" onClick={onCancelar} disabled={guardando}>Cancelar</Button>
      </div>
    </div>
  );
}

function LoQueSeAnota({ nota }) {
  const lista = filas => filas.map(f => `${f.quien} $${fmt(f.monto)}`).join(" · ");
  const renglon = { display: "flex", gap: 8, fontSize: 12.5, color: colors.ink, lineHeight: 1.5, flexWrap: "wrap" };
  const rotulo = { color: colors.muted, flex: "0 0 112px", fontSize: 11.5 };
  return (
    <div className="lo-que-se-anota" style={{ display: "grid", gap: 4 }}>
      <div style={renglon}><span style={rotulo}>Sale de</span><span style={{ flex: "1 1 180px" }}>{lista(nota.sale)}</span></div>
      {nota.costo.length > 0 && <div style={renglon}><span style={rotulo}>Le corresponde a</span><span style={{ flex: "1 1 180px" }}>{lista(nota.costo)}</span></div>}
      {nota.afuera?.length > 0 && (
        <div className="fuera-de-foreman" style={renglon}>
          <span style={rotulo}>Fuera de FOREMAN</span>
          <span style={{ flex: "1 1 180px" }}>{lista(nota.afuera)}: no baja ninguna caja ni arma préstamo.</span>
        </div>
      )}
      {nota.debe.map(d => (
        <div key={`${d.deudor}|${d.acreedor}`} style={renglon}>
          <span style={rotulo}>Queda debiendo</span>
          <span style={{ flex: "1 1 180px" }}><strong>{mayuscula(d.deudor)}</strong> le debe <strong>${fmt(d.monto)}</strong> a <strong>{d.acreedor}</strong></span>
        </div>
      ))}
    </div>
  );
}

const mayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);

/** Los pagos hechos, con su comprobante y la forma de anularlos. */
export function PagosHechos({ pagos = [], detalle = () => "", onAnular, guardando }) {
  const [preguntando, setPreguntando] = useState(null);
  if (!pagos.length) return null;
  return (
    <div className="oficina-pagos" style={tabla}>
      {pagos.map((p, i) => (
        <div key={p.id} style={{ padding: "9px 12px", borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center",
          opacity: p.anulado_at ? 0.6 : 1 }}>
          <div style={{ flex: "1 1 200px", minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, textDecoration: p.anulado_at ? "line-through" : "none" }}>{detalle(p)}</div>
            <div style={{ fontSize: 10.5, color: colors.muted }}>{[p.fecha, p.forma_pago, p.documento, p.creado_nombre].filter(Boolean).join(" · ")}</div>
            {p.anulado_at && <div style={{ fontSize: 10.5, color: colors.muted }}>Anulado{p.anulado_nombre ? ` por ${p.anulado_nombre}` : ""}</div>}
            <VerPapel ruta={p.archivo_url} nombre={p.archivo_nombre} texto="Ver el comprobante" />
          </div>
          <span style={{ fontWeight: 700, fontSize: 12.5, color: colors.ink }}>${fmt(p.monto)}</span>
          {!p.anulado_at && <button type="button" onClick={() => setPreguntando(p.id)} style={{ ...enlace, fontSize: 11.5, color: colors.muted }}>Anular el pago</button>}
          {preguntando === p.id && (
            <Confirmar ocupado={guardando} si="Sí, anular" onNo={() => setPreguntando(null)} onSi={async () => { await onAnular(p.id); setPreguntando(null); }}
              texto="¿Anular este pago? Salen también el gasto y los préstamos que anotó solo, y vuelve a quedar por pagar." />
          )}
        </div>
      ))}
    </div>
  );
}
