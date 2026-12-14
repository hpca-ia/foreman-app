import { useState } from "react";
import { colors } from "../../theme/colors";
import { plata } from "./anticipo.js";
import { porcentajeDelPago, montoDelPorcentajeDelPago, enPorciento } from "./avisoDePago.js";

// CUÁNTO SE PAGA AHORA, EN % O EN PLATA (Hernán, 14/12/2026: «se perdió el % de
// pago o anticipo»). Son el mismo pago dicho de dos maneras: se escribe en
// cualquiera de los dos casilleros y el otro se llena solo. Lo que se guarda es
// la plata.

/**
 * @param total     el del documento
 * @param valor     cuánto se paga, como está escrito
 * @param anticipo  el aprobado (anticipo.js, `anticipoDe`), o null
 */
export default function CuantoSePaga({ total, valor, onValor, anticipo = null, forma, formas = [], onForma, lbl, mini }) {
  // Mientras se escribe el porcentaje vale lo escrito: «33» no se convierte en «33,01».
  const [escribe, setEscribe] = useState(null);
  const base = Number(total) || 0;
  const pct = porcentajeDelPago(valor, base);
  const aprobado = anticipo?.monto != null ? anticipo : null;
  const delAprobado = aprobado ? aprobado.pct ?? porcentajeDelPago(aprobado.monto, aprobado.base ?? base) : null;
  const poner = monto => { setEscribe(null); onValor(String(monto)); };
  const opcion = si => ({
    border: `1px solid ${si ? colors.brand : colors.border}`, background: si ? colors.brandSoft : "#fff", color: si ? colors.brand : colors.inkSoft,
    borderRadius: 999, padding: "5px 11px", fontSize: 11.5, fontWeight: si ? 700 : 500, cursor: "pointer", fontFamily: colors.font,
  });
  const es = monto => Math.abs((Number(valor) || 0) - monto) <= 0.005;

  return (
    <div className="cuanto-se-paga" style={{ display: "grid", gap: 6 }}>
      <label style={{ ...lbl, marginBottom: 0 }}>CUÁNTO SE PAGA AHORA</label>
      {base > 0 && (
        <div className="anticipo-para-compras" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {aprobado && (
            <button type="button" className="usar-el-anticipo" aria-pressed={es(aprobado.monto)} onClick={() => poner(aprobado.monto)} style={opcion(es(aprobado.monto))}>
              El anticipo aprobado: {delAprobado != null ? `${enPorciento(delAprobado)} · ` : ""}{plata(aprobado.monto)}
            </button>
          )}
          <button type="button" className="pagar-todo" aria-pressed={es(base)} onClick={() => poner(base)} style={opcion(es(base))}>Todo: {plata(base)}</button>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "84px minmax(0, 1fr) minmax(0, 130px)", gap: 8, alignItems: "center" }}>
        <span style={{ position: "relative", display: "block" }}>
          <input className="paga-en-porcentaje" type="number" step="0.01" min="0" max="100" aria-label="Cuánto se paga ahora, en porcentaje" placeholder="0" disabled={!(base > 0)}
            value={escribe ?? (pct != null ? String(pct) : "")}
            onChange={ev => { const v = ev.target.value; setEscribe(v); const m = montoDelPorcentajeDelPago(v, base); onValor(m != null ? String(m) : ""); }}
            onBlur={() => setEscribe(null)} style={{ ...mini, width: "100%", paddingRight: 22 }} />
          <span aria-hidden="true" style={{ position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)", fontSize: 12, color: colors.muted, pointerEvents: "none" }}>%</span>
        </span>
        <input className="paga-en-plata" type="number" step="0.01" value={valor} aria-label="Cuánto se paga ahora, en dólares" placeholder="Cuánto, en US$"
          onChange={ev => { setEscribe(null); onValor(ev.target.value); }} style={mini} />
        <select value={forma} onChange={ev => onForma(ev.target.value)} aria-label="Cómo se paga" style={mini}>
          {formas.map(x => <option key={x} value={x}>{x}</option>)}
        </select>
      </div>
      {aprobado && Number(valor) > aprobado.monto + 0.005 && (
        <div className="paga-mas-que-el-anticipo" style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45 }}>
          Es más que el anticipo aprobado ({delAprobado != null ? `${enPorciento(delAprobado)}, ` : ""}{plata(aprobado.monto)}).
        </div>
      )}
    </div>
  );
}
