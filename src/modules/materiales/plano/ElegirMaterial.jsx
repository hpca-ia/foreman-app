import { useState } from "react";
import { Search, X } from "lucide-react";
import { colors } from "../../../theme/colors";
import { inputStyle } from "../../../components/ui/Input";
import { pelado } from "../../../lib/buscarRubros";
import { colorDe, medidaDice, porQueNoSeMarca, TIPOS } from "./medicion";

// QUÉ MATERIAL SE ESTÁ MARCANDO.
//
// Se elige al costado, con buscador (Hernán, 12/12/2026: lo que se elige de
// una lista larga va en un panel con buscador, nunca en una lista
// desplegable). Están los materiales del proyecto que no están anulados, cada
// uno con su color —el mismo con que se ve en el plano— y con lo que ya suma
// en todas sus hojas.
//
// Un material se mide en una sola unidad: si ya está marcado en metros, no se
// le puede sumar una zona en m². Esos se ven, apagados, con el porqué.

/**
 * @param tipo     la herramienta puesta: "zona" | "pared" | "linea" | "punto"
 * @param marcas   las de este plano: para saber en qué está marcado uno que todavía no tiene nada medido
 */
export default function ElegirMaterial({ materiales = [], tipo = null, elegido = null, marcas = [], onElegir, onCerrar }) {
  const [busca, setBusca] = useState("");
  const vivos = materiales.filter(m => m.estado !== "anulado");
  const q = pelado(busca.trim());
  const vistos = vivos.filter(m => !q || pelado(`${m.codigo} ${m.nombre}`).includes(q));

  return (
    <div className="elegir-material" role="dialog" aria-label="Elegir el material que se marca"
      style={{ display: "flex", flexDirection: "column", height: "100%", background: colors.surface, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px 6px" }}>
        <div style={{ flex: 1, fontSize: 13, fontWeight: 700, color: colors.ink }}>¿Qué material vas a marcar?</div>
        <button aria-label="Cerrar la lista de materiales" onClick={onCerrar} style={{ background: "none", border: "none", cursor: "pointer", color: colors.inkSoft, display: "flex", padding: 4 }}><X size={16} /></button>
      </div>
      {tipo && TIPOS[tipo] && <div style={{ fontSize: 11.5, color: colors.muted, padding: "0 12px 8px", lineHeight: 1.45 }}>Con {TIPOS[tipo].dice} sale en {TIPOS[tipo].unidad}.</div>}
      {!!vivos.length && (
        <div style={{ position: "relative", margin: "0 12px 8px" }}>
          <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: colors.muted }} />
          {/* eslint-disable-next-line */}
          <input aria-label="Buscar un material" autoFocus value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nombre o número…" style={{ ...inputStyle, paddingLeft: 30 }} />
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0, overflow: "auto", borderTop: `1px solid ${colors.neutralSoft}` }}>
        {!vivos.length && (
          <div className="sin-materiales" style={{ padding: "22px 14px", fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.55 }}>
            Este proyecto todavía no tiene materiales anotados.<br />Cerrá el plano, anotá uno con el botón «Material» y volvé: con el nombre solo alcanza.
          </div>
        )}
        {!!vivos.length && !vistos.length && <div style={{ padding: "14px", fontSize: 12.5, color: colors.muted }}>Ningún material dice «{busca.trim()}».</div>}
        {vistos.map(m => {
          const porQueNo = tipo ? porQueNoSeMarca(m, tipo, marcas.filter(x => String(x.material_id) === String(m.id))) : "";
          const esElElegido = elegido != null && String(elegido) === String(m.id);
          return (
            <button key={m.id} className="material-para-marcar" disabled={!!porQueNo} aria-pressed={esElElegido} onClick={() => onElegir(m)}
              style={{ display: "flex", gap: 9, alignItems: "flex-start", width: "100%", textAlign: "left", background: esElElegido ? colors.brandSoft : "transparent", border: "none",
                borderBottom: `1px solid ${colors.neutralSoft}`, padding: "9px 12px", cursor: porQueNo ? "default" : "pointer", fontFamily: colors.font, opacity: porQueNo ? 0.55 : 1 }}>
              <span style={{ width: 12, height: 12, borderRadius: "50%", background: colorDe(m), flexShrink: 0, marginTop: 3 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: colors.brand }}>{m.codigo}</span>
                <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere" }}>{m.nombre}</span>
                {porQueNo && <span style={{ display: "block", fontSize: 11, color: colors.warning, marginTop: 2, lineHeight: 1.4 }}>{porQueNo}</span>}
              </span>
              <span style={{ fontSize: 11.5, color: m.medido != null ? colors.ink : colors.muted, fontWeight: m.medido != null ? 700 : 400, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                {m.medido != null ? medidaDice(m.medido, m.medido_unidad) : "sin marcar"}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
