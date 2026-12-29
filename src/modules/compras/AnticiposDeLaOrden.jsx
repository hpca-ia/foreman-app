import { useState } from "react";
import { Plus, Check, X } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { APROBADO, POR_APROBAR, NO_APROBADO, PROPUESTO, DIFERENCIA, ALCANCE, nombreDe, anticipoNuevo, alcanceNuevo } from "./anticipos.js";

// LOS ANTICIPOS DE LA ORDEN, DE A UNO (Hernán, 8/12/2026: «se debería manejar
// como segundo anticipo y debe volver a aprobación, para que [compras] lo
// pueda ver y realizar el pago»).
//
// Cada uno en su renglón, diciendo en qué está: espera el visto, falta
// pagarlo, pagado. Y el botón para pedir otro: si lo pide quien da el visto,
// pasa directo a compras; si lo pide otra persona, espera el visto.
//
// Las cuentas están en anticipos.js; acá solo se dibuja y se pregunta.

const plata = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dia = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short" }) : "");

function enQueEsta(a) {
  if (a.estado === POR_APROBAR) return { texto: "espera el visto", color: colors.warning };
  if (a.estado === NO_APROBADO) return { texto: "no se aprobó", color: colors.muted };
  if (a.estado === PROPUESTO) return { texto: "se aprueba con el visto", color: colors.muted };
  if (a.tipo === DIFERENCIA) return { texto: "aprobada", color: colors.success };
  if (a.falta == null) return { texto: "aprobado", color: colors.inkSoft };
  if (a.falta <= 0.005) return { texto: "pagado", color: colors.success };
  return { texto: a.pagado > 0.005 ? `faltan pagar ${plata(a.falta)}` : "aprobado · falta pagarlo", color: colors.warning };
}

/**
 * @param anticipos    lo de anticiposDeLaOrden
 * @param base         el monto de la compra, o null
 * @param puedePedir   esta persona puede pedir otro anticipo
 * @param apruebo      esta persona da el visto
 * @param ocupado      la ventana está guardando algo
 * @param onPedir      ({ monto, nota }) => pide otro anticipo
 * @param onResolver   (fila, { aprobar, motivo }) => da el visto, o no
 * @param mini         el estilo de los campos de la ventana
 * @param conFactura   la factura de la orden ya está en el control: lo que se
 *                     pide ahora es un abono a esa factura, no un anticipo
 *                     (Hernán, 11/12/2026: «Autorizar otro pago»)
 * @param dentro       va adentro de «La plata de esta compra»: sin su propio recuadro
 * @param cambiar      lo de «cuánto se paga al comprar», para quien todavía lo puede
 *                     cambiar; se abre al tocar «Cambiarlo». null si no se puede.
 * @param puedeAlcance a esta orden, ya pagada y sin factura, se le puede sumar un
 *                     alcance (Hernán, 29/12/2026), y esta persona lo puede pedir
 * @param onAlcance    ({ monto, nota }) => pide el alcance
 */
export default function AnticiposDeLaOrden({ anticipos, base = null, puedePedir = false, apruebo = false, ocupado = false, onPedir, onResolver, mini = {}, conFactura = false, dentro = false, cambiar = null,
  puedeAlcance = false, onAlcance }) {
  const [cambiando, setCambiando] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const [aviso, setAviso] = useState("");
  // De cuál se está escribiendo por qué no: el id de la fila.
  const [negando, setNegando] = useState(null);
  const [motivo, setMotivo] = useState("");
  // El alcance que se está escribiendo.
  const [alcanzando, setAlcanzando] = useState(false);
  const [cuanto, setCuanto] = useState("");
  const [paraQue, setParaQue] = useState("");

  const lista = anticipos?.lista || [];
  if (!lista.length && !puedePedir && !puedeAlcance) return null;
  // Solo alcances (la orden se pagó entera): el cuadro no habla de anticipos.
  const soloAlcance = !puedePedir && !lista.some(a => a.tipo !== ALCANCE);
  const elAlcance = cuanto === "" ? null : alcanceNuevo({ escrito: cuanto, base });
  const pedirElAlcance = async () => {
    const r = alcanceNuevo({ escrito: cuanto, base });
    if (r.error) { setAviso(r.error); return; }
    setAviso("");
    const hecho = await onAlcance?.({ monto: r.monto, nota: paraQue });
    if (hecho) { setAlcanzando(false); setCuanto(""); setParaQue(""); }
  };

  const esperan = (anticipos?.esperan || []).reduce((t, a) => t + (Number(a.monto) || 0), 0);
  const pedir = async () => {
    const r = anticipoNuevo({ escrito: monto, base, aprobado: anticipos?.aprobado || 0, esperan, conFactura });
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
    <div className="anticipos-de-la-orden" style={dentro ? { display: "grid", gap: 5, borderTop: `1px solid ${colors.neutralSoft}`, paddingTop: 7, marginTop: 3 }
      : { border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 11px", display: "grid", gap: 5 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>{soloAlcance ? "ALCANCE DE LA ORDEN" : conFactura ? "ANTICIPOS Y ABONOS" : "ANTICIPOS"}</div>
      {lista.map(a => {
        const e = enQueEsta(a);
        return (
          <div key={a.id ?? `n${a.numero}`} className={`anticipo anticipo-${a.estado}${a.tipo === ALCANCE ? " es-alcance" : ""}`} style={{ display: "grid", gap: 3 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", fontSize: 12.5, color: colors.ink }}>
              <span style={{ fontWeight: 600 }}>{nombreDe(a, { conFactura })}</span>
              <span style={{ color: e.color, fontSize: 11.5, fontWeight: 600 }}>{e.texto}</span>
              <span style={{ marginLeft: "auto", whiteSpace: "nowrap", fontWeight: 600,
                textDecoration: a.estado === NO_APROBADO ? "line-through" : "none", color: a.estado === NO_APROBADO ? colors.muted : colors.ink }}>
                {a.monto != null ? `${a.pct != null ? `${Number(a.pct).toLocaleString("es-EC", { maximumFractionDigits: 2 })} % · ` : ""}${plata(a.monto)}` : a.pct != null ? `${a.pct} %` : ""}
              </span>
            </div>
            {(a.nota || a.pidio || (a.quien && a.estado !== PROPUESTO)) && (
              <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
                {[a.nota,
                  a.estado === POR_APROBAR && a.pidio ? `lo pidió ${a.pidio}` : "",
                  a.estado === APROBADO && a.quien ? `visto de ${a.quien}${a.cuando ? ` · ${dia(a.cuando)}` : ""}` : "",
                  a.estado === NO_APROBADO && a.motivo ? `por qué: ${a.motivo}` : "",
                  a.estado === NO_APROBADO && a.quien ? `lo decidió ${a.quien}` : "",
                ].filter(Boolean).join(" · ")}
              </div>
            )}
            {a.estado === POR_APROBAR && apruebo && a.id != null && (negando === a.id ? (
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <input value={motivo} onChange={ev => setMotivo(ev.target.value)} placeholder="¿Por qué no?" style={{ ...mini, flex: 1, minWidth: 150 }} />
                <Button variant="danger" size="sm" disabled={ocupado} onClick={() => decirQueNo(a)}>No aprobar</Button>
                <Button variant="outline" size="sm" disabled={ocupado} onClick={() => { setNegando(null); setMotivo(""); setAviso(""); }}>Volver</Button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Button className="aprobar-anticipo" variant="primary" size="sm" disabled={ocupado} onClick={() => onResolver?.(a, { aprobar: true })}>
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
      {anticipos?.hay && anticipos.despues != null && anticipos.despues > 0.005 && (
        <div className="saldo-para-despues" style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12, color: colors.inkSoft,
          borderTop: `1px solid ${colors.neutralSoft}`, paddingTop: 5 }}>
          <span>Saldo, se paga después</span><span style={{ whiteSpace: "nowrap" }}>{plata(anticipos.despues)}</span>
        </div>
      )}

      {/* También sin anticipo todavía (Hernán, 16/12/2026): aprobada para pagar
          todo, quien aprueba la vuelve a abrir para poner un anticipo antes de
          que se compre. Lo de cambiar llega solo mientras se puede. */}
      {cambiar && !pidiendo && (cambiando ? cambiar : (
        <button type="button" className="cambiar-el-anticipo" onClick={() => setCambiando(true)} disabled={ocupado}
          style={{ justifySelf: "start", background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11, cursor: "pointer", fontFamily: colors.font }}>
          Cambiar cuánto se paga al comprar
        </button>
      ))}

      {puedePedir && !alcanzando && (pidiendo ? (
        <div className="otro-anticipo" style={{ display: "grid", gap: 6, background: colors.bg, borderRadius: 8, padding: "8px 9px", marginTop: 2 }}>
          <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", gap: 6 }}>
            <input type="number" step="0.01" value={monto} onChange={ev => setMonto(ev.target.value)} placeholder="¿Cuánto?" style={mini} />
            <input value={nota} onChange={ev => setNota(ev.target.value)} placeholder="Para qué es (opcional)" style={mini} />
          </div>
          <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
            {/* Una orden aprobada para pagar todo, que ahora pide un anticipo
                (Hernán, 10/12/2026): no hace falta ningún papel. */}
            {!lista.length && "No hace falta subir ningún papel: cuánto y para qué. "}
            {conFactura && "Es un abono a la factura, que ya está en el control. "}
            {apruebo
              ? "Lo aprobás vos al pedirlo: le llega a compras como una tarea para pagar."
              : "Vuelve a quien da el visto. Cuando lo apruebe, le llega a compras para pagar."}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Button className="pedir-anticipo" variant="primary" size="sm" disabled={ocupado} onClick={pedir}>
              {apruebo ? `Aprobar el ${conFactura ? "abono" : "anticipo"} N° ${anticipos?.siguiente ?? ""} y pasarlo a compras`
                : `Pedir el visto del ${conFactura ? "abono" : "anticipo"} N° ${anticipos?.siguiente ?? ""}`}
            </Button>
            <Button variant="outline" size="sm" disabled={ocupado} onClick={() => { setPidiendo(false); setAviso(""); }}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <button className={conFactura ? "mas-anticipo otro-pago-de-la-factura" : "mas-anticipo"} onClick={() => setPidiendo(true)} disabled={ocupado}
          style={{ justifySelf: "start", background: "none", border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "5px 10px",
            color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}>
          <Plus size={12} /> {conFactura ? "Autorizar otro pago" : lista.length ? "Otro anticipo" : "Pedir un anticipo"}
        </button>
      ))}
      {/* EL ALCANCE (Hernán, 29/12/2026): la orden ya se pagó y todavía no
          tiene factura. No se edita: se le suma plata, con su visto. */}
      {puedeAlcance && !pidiendo && (alcanzando ? (
        <div className="pedir-alcance" style={{ display: "grid", gap: 6, background: colors.bg, borderRadius: 8, padding: "8px 9px", marginTop: 2 }}>
          <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", gap: 6 }}>
            <input type="number" step="0.01" value={cuanto} onChange={ev => { setCuanto(ev.target.value); setAviso(""); }} placeholder="¿Cuánto más?" style={mini} />
            <input value={paraQue} onChange={ev => setParaQue(ev.target.value)} placeholder="Para qué es (opcional)" style={mini} />
          </div>
          <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
            {elAlcance?.despues != null && <span className="como-queda" style={{ color: colors.ink, fontWeight: 600 }}>La orden pasa de {plata(elAlcance.antes)} a {plata(elAlcance.despues)}. </span>}
            Lo que ya se pagó no se toca. No hace falta subir ningún papel: cuando llegue la factura, tiene que ser por esa suma.{" "}
            {apruebo
              ? "Lo aprobás vos al pedirlo: le llega a compras como una tarea para pagar."
              : "Va a quien da el visto. Cuando lo apruebe, le llega a compras para pagar."}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Button className="boton-pedir-alcance" variant="primary" size="sm" disabled={ocupado} onClick={pedirElAlcance}>
              {apruebo ? "Aprobar el alcance y pasarlo a compras" : "Pedir el visto del alcance"}
            </Button>
            <Button variant="outline" size="sm" disabled={ocupado} onClick={() => { setAlcanzando(false); setAviso(""); }}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 3, marginTop: 2 }}>
          <button className="mas-alcance" onClick={() => setAlcanzando(true)} disabled={ocupado}
            style={{ justifySelf: "start", background: "none", border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "5px 10px",
              color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", gap: 5 }}>
            <Plus size={12} /> Alcance: sumarle plata a esta orden
          </button>
          {!lista.length && (
            <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
              La orden ya está comprada y todavía no tiene su factura. Si hay que pagarle más al proveedor, se pide acá, con su visto.
            </div>
          )}
        </div>
      ))}
      {aviso && <div role="alert" style={{ fontSize: 11, color: colors.danger, lineHeight: 1.45 }}>{aviso}</div>}
    </div>
  );
}
