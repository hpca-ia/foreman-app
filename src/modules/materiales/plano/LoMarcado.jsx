import { Ruler } from "lucide-react";
import { colors } from "../../../theme/colors";
import { fechaYHora } from "../reglas";
import { TIPOS, colorDe, medidaDice, faltaDice, escalaQueQuedo } from "./medicion";

// LO MARCADO EN LA HOJA QUE SE ESTÁ VIENDO, al costado del plano.
//
// Por material: lo que suma en esta hoja y, debajo, cada marca con su cuenta
// —«8,80 m × 2,40 m de alto = 21,12 m²»—, sus descuentos —«menos la puerta,
// 0,70 × 2,10 = 1,47 m²»— y lo que queda. Los puntos de un material van
// juntos. Tocar un renglón elige esa marca en el plano.
//
// Arriba, la escala de la hoja: sin ella lo marcado queda donde va, pero sin
// medida. No se estima nada.

const chico = { fontSize: 11, color: colors.muted, lineHeight: 1.45 };
const insignia = { display: "inline-block", fontSize: 9.5, fontWeight: 700, letterSpacing: 0.4, borderRadius: 4, padding: "1px 5px", color: "#fff", flexShrink: 0, marginTop: 1 };
const renglon = { display: "flex", gap: 7, alignItems: "flex-start", width: "100%", textAlign: "left", border: "none", cursor: "pointer", fontFamily: colors.font, padding: "6px 12px 6px 30px" };

/**
 * @param grupos      lo que devuelve medicion.loMarcadoEn, ya en el orden en que se muestra
 * @param materiales  { [id]: material }, con lo que suma en todas sus hojas (`medido`)
 * @param escala      la de esta hoja, o null
 * @param elegida     el id de la marca elegida
 * @param puede       si esta persona puede marcar
 * @param sinContar   lo que se ve es lo pasado a una versión nueva del plano: todavía no cuenta (migración 529)
 */
export default function LoMarcado({ grupos = [], materiales = {}, escala = null, elegida = null, puede = false, hojas = 1, sinContar = false, onElegir, onEscala }) {
  const quedo = escalaQueQuedo(escala);
  return (
    <div className="lo-marcado" style={{ display: "flex", flexDirection: "column", height: "100%", background: colors.surface, fontFamily: colors.font }}>
      <div className="escala-de-la-hoja" style={{ padding: "10px 12px", borderBottom: `1px solid ${colors.border}`, background: escala ? colors.successSoft : colors.warningSoft }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: escala ? colors.success : colors.warning }}>
          <Ruler size={13} />
          <span style={{ flex: 1 }}>{escala ? (quedo ? `Esta hoja está a escala ${quedo.dice}` : "Esta hoja ya tiene escala") : "Esta hoja no tiene escala"}</span>
          {puede && <button onClick={onEscala} style={{ background: "none", border: "none", padding: 0, color: "inherit", fontWeight: 700, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, textDecoration: "underline" }}>{escala ? "Probarla o cambiarla" : "Dar la escala"}</button>}
        </div>
        <div style={{ ...chico, color: colors.inkSoft, marginTop: 2 }}>
          {escala
            ? [escala.puesta_nombre && `La puso ${escala.puesta_nombre}`, escala.puesta_at && fechaYHora(escala.puesta_at)].filter(Boolean).join(" · ")
            : "Igual se puede marcar dónde va cada material. Lo que no hay es cantidad medida."}
        </div>
      </div>

      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, padding: "10px 12px 4px" }}>{sinContar ? "LO PASADO A ESTA HOJA" : "LO MARCADO EN ESTA HOJA"}</div>
      <div style={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        {!grupos.length && (
          <div className="nada-marcado" style={{ padding: "8px 12px 16px", fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.55 }}>
            Todavía no hay nada marcado{hojas > 1 ? " en esta hoja" : ""}.
            {puede && <><br />Elegí una herramienta arriba —Zona, Pared, Línea o Punto—, decí qué material es y tocá el plano.</>}
          </div>
        )}
        {grupos.map(g => {
          const material = materiales[g.material_id] || {};
          const color = colorDe(material);
          const enTodas = !sinContar && material.medido != null && Number(material.medido) !== g.total;
          return (
            <div key={g.material_id} className="material-marcado" style={{ borderBottom: `1px solid ${colors.neutralSoft}`, paddingBottom: 6 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "8px 12px 2px" }}>
                <span style={{ width: 11, height: 11, borderRadius: "50%", background: color, flexShrink: 0, marginTop: 3 }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 10.5, fontWeight: 700, color: colors.brand }}>{material.codigo || "Material"}</span>
                  <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere" }}>{material.nombre || ""}</span>
                </span>
                <span className="suma-de-la-hoja" style={{ fontSize: 13, fontWeight: 700, color: g.total == null ? colors.muted : colors.ink, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                  {g.total == null ? "sin medir" : medidaDice(g.total, g.unidad)}
                </span>
              </div>

              {g.renglones.map(r => {
                const esLaElegida = elegida === r.marca.id;
                return (
                  <div key={r.marca.id}>
                    <button className="marca-en-la-lista" aria-pressed={esLaElegida} onClick={() => onElegir(r.marca)} style={{ ...renglon, background: esLaElegida ? colors.brandSoft : "transparent" }}>
                      <span style={{ ...insignia, background: color }}>{TIPOS[r.marca.tipo]?.dice.toUpperCase()}</span>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: r.falta ? colors.warning : colors.inkSoft, lineHeight: 1.45 }}>
                        {[r.cuenta, faltaDice(r.falta)].filter(Boolean).join(" · ") || (r.marca.tipo === "linea" ? "a lo largo" : "")}
                      </span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: r.neto == null ? colors.muted : colors.ink, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{r.neto == null ? "—" : medidaDice(r.neto, r.unidad)}</span>
                    </button>
                    {r.descuentos.map(d => (
                      <button key={d.id} className="descuento-en-la-lista" aria-pressed={elegida === d.id} onClick={() => onElegir({ id: d.id })}
                        style={{ ...renglon, padding: "2px 12px 4px 30px", background: elegida === d.id ? colors.brandSoft : "transparent" }}>
                        <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: d.falta ? colors.warning : "#C2410C", lineHeight: 1.45 }}>{d.dice}</span>
                      </button>
                    ))}
                  </div>
                );
              })}

              {!!g.puntos.length && (
                <button className="puntos-en-la-lista" onClick={() => onElegir(g.puntos.find(p => p.id !== elegida) || g.puntos[0])} style={{ ...renglon, background: g.puntos.some(p => p.id === elegida) ? colors.brandSoft : "transparent" }}>
                  <span style={{ ...insignia, background: color }}>PUNTO</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45 }}>{g.puntos.length === 1 ? "1 punto" : `${g.puntos.length} puntos`}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: colors.ink, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{medidaDice(g.puntos.length, "u")}</span>
                </button>
              )}

              {enTodas && (
                <div className="en-todas-las-hojas" style={{ ...chico, padding: "2px 12px 0 30px" }}>
                  En todas sus hojas suma <b style={{ color: colors.inkSoft }}>{medidaDice(material.medido, material.medido_unidad)}</b>.
                </div>
              )}
              {sinContar && material.medido != null && (
                <div className="hoy-cuenta" style={{ ...chico, padding: "2px 12px 0 30px" }}>
                  Hoy el material cuenta <b style={{ color: colors.inkSoft }}>{medidaDice(material.medido, material.medido_unidad)}</b>: lo de esta versión, todavía no.
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
