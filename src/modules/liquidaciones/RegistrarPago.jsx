import { useState, useEffect } from "react";
import { colors } from "../../theme/colors";
import * as datos from "./datos";
import { plata, leerNumero, cantidad, fechaLarga } from "./reglas";
import { Boton } from "./piezas";

// REGISTRAR EL PAGO DE UNA PLANILLA. Los anticipos ya no se registran acá:
// van en la lista «Anticipos entregados» del contrato (28/12/2026). Lo hace la
// oficina. El pago en sí, con sus retenciones del SRI, se sigue registrando en
// el control como hoy: acá se anota cuánto se pagó y con qué factura del
// proveedor (su TR), para que la planilla quede pagada y, si se pagó menos, el
// saldo pase a la siguiente.

const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function RegistrarPago({ contratoId, sugerido, antes = null, texto = "Registrar el pago", onRegistrar, onCancelar }) {
  const [monto, setMonto] = useState(antes?.monto != null ? cantidad(antes.monto) : sugerido != null ? cantidad(sugerido) : "");
  const [fecha, setFecha] = useState(antes?.fecha || hoy());
  const [referencia, setReferencia] = useState(antes?.referencia || "");
  const [factura, setFactura] = useState(antes?.facturaId || null);
  const [facturas, setFacturas] = useState(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    datos.facturasDelProveedor(contratoId).then(r => { if (vivo) { setFacturas(r.facturas); if (r.error) setError(r.error); } });
    return () => { vivo = false; };
  }, [contratoId]);

  const registrar = async () => {
    const v = leerNumero(monto);
    if (!v || v <= 0) { setError("Falta cuánto se pagó."); return; }
    if (!fecha) { setError("Falta la fecha del pago."); return; }
    setOcupado(true);
    const r = await onRegistrar({ monto: v, fecha, referencia: referencia.trim(), facturaId: factura });
    setOcupado(false);
    if (r?.error) setError(r.error);
  };

  const campo = { border: `1px solid ${colors.border}`, borderRadius: 6, padding: "5px 8px", fontSize: 12.5, fontFamily: colors.font, boxSizing: "border-box" };
  return (
    <div style={{ fontSize: 12.5 }}>
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 8px", alignItems: "center" }}>
        <span style={{ color: colors.inkSoft }}>Pagado</span>
        <input value={monto} inputMode="decimal" aria-label="Cuánto se pagó" onChange={e => { setMonto(e.target.value); setError(""); }}
          style={{ ...campo, textAlign: "right", fontWeight: 700 }} />
        <span style={{ color: colors.inkSoft }}>Fecha</span>
        <input type="date" value={fecha} aria-label="Fecha del pago" onChange={e => setFecha(e.target.value)} style={campo} />
        <span style={{ color: colors.inkSoft }}>Referencia</span>
        <input value={referencia} placeholder="N° de transferencia" aria-label="Referencia del pago" onChange={e => setReferencia(e.target.value)} style={campo} />
      </div>
      {sugerido != null && <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>A pagar: {plata(sugerido)}. Si se paga menos, el saldo pasa a la siguiente.</div>}
      <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, margin: "10px 0 4px" }}>LA FACTURA DEL PROVEEDOR, EN EL CONTROL</div>
      {facturas == null ? <div style={{ color: colors.muted }}>Buscando…</div>
        : !facturas.length ? <div style={{ color: colors.inkSoft, fontSize: 12 }}>No hay facturas de este proveedor en el control de la obra. Se puede registrar el pago igual y ligarla después.</div>
        : (
          <div style={{ maxHeight: 180, overflowY: "auto", border: `1px solid ${colors.border}`, borderRadius: 8 }}>
            {facturas.map(f => (
              <label key={f.id} style={{ display: "flex", gap: 7, alignItems: "flex-start", padding: "6px 8px", borderBottom: `1px solid ${colors.neutralSoft}`, cursor: "pointer",
                background: Number(factura) === Number(f.id) ? colors.brandSoft : "transparent" }}>
                <input type="radio" name={`factura-${contratoId}`} checked={Number(factura) === Number(f.id)} onChange={() => setFactura(f.id)} />
                <span style={{ flex: 1 }}>
                  <b>{f.tr ? `TR ${f.tr}` : "Sin TR"}</b> · {f.numero_factura || "sin número"} · {f.fecha ? fechaLarga(f.fecha) : "sin fecha"}
                  <div style={{ fontSize: 11, color: colors.inkSoft }}>Total {plata(f.total)} · pagado en el control {plata(f.pagado)}</div>
                </span>
              </label>
            ))}
            {factura && <button type="button" onClick={() => setFactura(null)} style={{ border: "none", background: "none", color: colors.brand, fontSize: 11.5, padding: "6px 8px", cursor: "pointer", fontFamily: colors.font }}>Sin factura</button>}
          </div>
        )}
      {error && <div style={{ color: colors.danger, fontSize: 12, fontWeight: 600, marginTop: 6 }}>{error}</div>}
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <Boton tono="ok" ocupado={ocupado} onClick={registrar} style={{ flex: 1 }}>{texto}</Boton>
        {onCancelar && <Boton tono="borde" onClick={onCancelar}>Cancelar</Boton>}
      </div>
    </div>
  );
}
