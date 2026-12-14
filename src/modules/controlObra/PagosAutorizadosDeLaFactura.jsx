import { useState } from "react";
import { Check, X, ShieldCheck } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { POR_APROBAR, NO_APROBADO, APROBADO, autorizacionNueva, enQueAnda, plata } from "./pagosAutorizados.js";

// AUTORIZAR UN PAGO DE UNA FACTURA QUE TIENE SALDO (Hernán, 10/12/2026:
// «quiero poder autorizar un anticipo a una cuenta por pagar facturada, de lo
// que se les debe a proveedores»).
//
// Cada pago autorizado en su renglón, diciendo en qué anda: espera el visto,
// falta pagarlo, pagado. Y el botón para autorizar otro: si lo toca quien da el
// visto, queda aprobado y le llega a compras; si lo toca otra persona, espera
// el visto.
//
// Las cuentas están en pagosAutorizados.js; acá solo se dibuja y se pregunta.

const dia = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short" }) : "");
const tonos = () => ({ warning: colors.warning, muted: colors.muted, success: colors.success });
const mini = { ...inputStyle, padding: "6px 8px", fontSize: 12 };

/**
 * @param res         lo de autorizadosDeLaFactura
 * @param saldo       lo que falta pagar de la factura
 * @param apruebo     esta persona da el visto
 * @param puedePedir  esta persona puede autorizar, o pedir que se autorice
 * @param ocupado     se está guardando algo
 * @param onPedir     ({ monto, nota }) => true si se guardó
 * @param onResolver  (fila, { aprobar, motivo }) => true si se guardó
 */
export default function PagosAutorizados({ res, saldo = 0, apruebo = false, puedePedir = false, ocupado = false, onPedir, onResolver }) {
  const [pidiendo, setPidiendo] = useState(false);
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const [aviso, setAviso] = useState("");
  const [negando, setNegando] = useState(null);
  const [motivo, setMotivo] = useState("");

  const lista = res?.lista || [];
  const libre = Math.round((Number(saldo) - (res?.comprometido || 0)) * 100) / 100;
  const sePuedePedir = puedePedir && libre > 0.005;
  if (!lista.length && !sePuedePedir) return null;

  const pedir = async () => {
    const r = autorizacionNueva({ escrito: monto, saldo, comprometido: res?.comprometido || 0 });
    if (r.error) { setAviso(r.error); return; }
    setAviso("");
    const hecho = await onPedir?.({ monto: r.monto, nota });
    if (hecho) { setPidiendo(false); setMonto(""); setNota(""); }
  };
  const decirQueNo = async a => {
    if (!motivo.trim()) { setAviso("Para no aprobarlo hay que decir por qué."); return; }
    setAviso("");
    const hecho = await onResolver?.(a, { aprobar: false, motivo });
    if (hecho) { setNegando(null); setMotivo(""); }
  };

  return (
    <div className="pagos-autorizados" style={{ display: "grid", gap: 4, marginTop: 5 }}>
      {lista.map(a => {
        const e = enQueAnda(a);
        return (
          <div key={a.id} className={`pago-autorizado pago-autorizado-${a.estado}`}
            style={{ background: colors.bg, borderRadius: 8, padding: "5px 9px", display: "grid", gap: 3 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", fontSize: 11.5 }}>
              <span style={{ fontWeight: 600, color: colors.ink }}>Pago autorizado</span>
              <span style={{ color: tonos()[e.tono], fontWeight: 600 }}>{e.texto}</span>
              <span style={{ marginLeft: "auto", whiteSpace: "nowrap", fontWeight: 700,
                textDecoration: a.estado === NO_APROBADO ? "line-through" : "none", color: a.estado === NO_APROBADO ? colors.muted : colors.ink }}>
                {plata(a.monto)}
              </span>
            </div>
            {(a.nota || a.pidio || a.quien) && (
              <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
                {[a.nota,
                  a.estado === POR_APROBAR && a.pidio ? `lo pidió ${a.pidio}` : "",
                  a.estado === APROBADO && a.quien ? `visto de ${a.quien}${a.cuando ? ` · ${dia(a.cuando)}` : ""}` : "",
                  a.estado === NO_APROBADO && a.motivo ? `por qué: ${a.motivo}` : "",
                  a.estado === NO_APROBADO && a.quien ? `lo decidió ${a.quien}` : "",
                ].filter(Boolean).join(" · ")}
              </div>
            )}
            {a.estado === POR_APROBAR && !a.enOficina && apruebo && (negando === a.id ? (
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <input value={motivo} onChange={ev => setMotivo(ev.target.value)} placeholder="¿Por qué no?" style={{ ...mini, flex: 1, minWidth: 150 }} />
                <Button variant="danger" size="sm" disabled={ocupado} onClick={() => decirQueNo(a)}>No aprobar</Button>
                <Button variant="outline" size="sm" disabled={ocupado} onClick={() => { setNegando(null); setMotivo(""); setAviso(""); }}>Volver</Button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Button className="aprobar-pago" variant="primary" size="sm" disabled={ocupado} onClick={() => onResolver?.(a, { aprobar: true })}>
                  <Check size={12} /> Aprobar y pasar a compras
                </Button>
                <Button variant="outline" size="sm" disabled={ocupado} onClick={() => { setNegando(a.id); setAviso(""); }}>
                  <X size={12} /> No aprobar
                </Button>
              </div>
            ))}
          </div>
        );
      })}

      {sePuedePedir && (pidiendo ? (
        <div className="autorizar-pago" style={{ display: "grid", gap: 6, background: colors.bg, borderRadius: 8, padding: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", gap: 6 }}>
            <input className="autorizar-monto" type="number" step="0.01" autoFocus value={monto} onChange={ev => setMonto(ev.target.value)}
              placeholder={`Hasta ${plata(libre)}`} style={mini} />
            <input value={nota} onChange={ev => setNota(ev.target.value)} placeholder="Para qué es (opcional)" style={mini} />
          </div>
          <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
            {apruebo
              ? "Lo autorizás vos: a compras le llega la tarea de pagarlo. Se cierra sola cuando se registra el pago."
              : "Le llega a quien da el visto. Cuando lo apruebe, a compras le llega la tarea de pagarlo."}
            {" "}No es una orden de compra nueva: queda en esta factura y en su TR.
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Button className="pedir-pago" variant="primary" size="sm" disabled={ocupado} onClick={pedir}>
              {apruebo ? "Autorizar y pasar a compras" : "Pedir el visto"}
            </Button>
            <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => { setPidiendo(false); setAviso(""); }}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <button className="mas-pago-autorizado" onClick={() => setPidiendo(true)} disabled={ocupado}
          style={{ justifySelf: "start", border: `1px solid ${colors.border}`, background: "#fff", color: colors.inkSoft, borderRadius: 12,
            padding: "3px 10px", fontSize: 10.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font,
            display: "inline-flex", alignItems: "center", gap: 4 }}>
          {/* Con uno ya autorizado, «otro»: el mismo nombre que dentro de una orden (Hernán, 11/12/2026). */}
          <ShieldCheck size={11} /> {(() => {
            const otro = lista.some(a => a.estado === "aprobado");
            return apruebo ? (otro ? "Autorizar otro pago" : "Autorizar un pago") : (otro ? "Pedir que se autorice otro pago" : "Pedir que se autorice un pago");
          })()}
        </button>
      ))}
      {aviso && <div role="alert" style={{ fontSize: 11, color: colors.danger, lineHeight: 1.45 }}>{aviso}</div>}
    </div>
  );
}
