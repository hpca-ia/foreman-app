import { useState, useEffect, useRef } from "react";
import { colors } from "../../theme/colors";
import { leerNumero, cantidad as fmtCantidad } from "./reglas";

// Las piezas que repiten las pantallas de liquidaciones.

const TONOS = {
  brand: { color: colors.brand, background: colors.brandSoft, borderColor: "#cfe3de" },
  ambar: { color: colors.warning, background: colors.warningSoft, borderColor: colors.warningBorder },
  mal: { color: colors.danger, background: colors.dangerSoft, borderColor: colors.dangerBorder },
  ok: { color: colors.success, background: colors.successSoft, borderColor: colors.successBorder },
  gris: { color: colors.inkSoft, background: colors.neutralSoft, borderColor: colors.border },
};

export function Chip({ tono = "gris", children, style, onClick, activo = false }) {
  const t = TONOS[tono] || TONOS.gris;
  const Tag = onClick ? "button" : "span";
  return (
    <Tag onClick={onClick} style={{ display: "inline-block", borderRadius: 14, padding: "2px 9px", fontSize: 11, fontWeight: 700,
      whiteSpace: "nowrap", border: `1px solid ${t.borderColor}`, color: t.color, background: t.background, fontFamily: colors.font,
      cursor: onClick ? "pointer" : "default", boxShadow: activo ? `0 0 0 2px ${t.color}` : "none", ...style }}>
      {children}
    </Tag>
  );
}

export function Caja({ titulo, extra, children, style, sinRelleno = false }) {
  return (
    <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd,
      padding: sinRelleno ? 0 : "12px 14px", marginBottom: 12, ...style }}>
      {titulo && (
        <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.6, marginBottom: 8,
          padding: sinRelleno ? "12px 14px 0" : 0 }}>
          {titulo}{extra && <span style={{ fontWeight: 400 }}> · {extra}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

// Las letras y las casillas son grandes: se trabaja en el iPad, con el dedo
// (Hernán, 22/12/2026: «El espacio para trabajar… es muy pequeño»).
export const th = { fontSize: 10.5, color: colors.muted, fontWeight: 700, letterSpacing: 0.4, textAlign: "left", padding: "9px 8px",
  borderBottom: `1px solid ${colors.border}`, background: colors.bg, whiteSpace: "nowrap" };
export const td = { padding: "6px 8px", borderBottom: `1px solid ${colors.neutralSoft}`, verticalAlign: "middle", fontSize: 14 };
export const num = { textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };

const caja = { border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "7px 9px", fontSize: 14, fontFamily: colors.font,
  color: colors.ink, background: colors.surface, outline: "none", boxSizing: "border-box", minHeight: 36 };

/**
 * «Enter» baja a la misma columna del renglón siguiente, como en Excel. Cada
 * casilla de una tabla dice su lugar con `celda={{ fila, col }}`. Si el
 * renglón siguiente todavía no está (se está creando), se lo espera un poco.
 */
function bajar(el, celda) {
  const tabla = el?.closest("table");
  if (!tabla || !celda) return;
  const buscar = n => {
    const sig = tabla.querySelector(`[data-fila="${celda.fila + 1}"][data-col="${celda.col}"]`);
    if (sig) { sig.focus(); return; }
    if (n > 0) setTimeout(() => buscar(n - 1), 120);
  };
  setTimeout(() => buscar(15), 0);
}
const lugar = celda => (celda ? { "data-fila": celda.fila, "data-col": celda.col } : {});

const mostrarNumero = (v, decimales) => (v == null || v === "" ? "" : decimales === 2 ? fmtCantidad(v) : String(v));

/**
 * Un número que se guarda al salir de la casilla. Se escribe como se quiera
 * («1.234,5» o «1234.5»); vacío vale `vacio`.
 */
export function CampoNumero({ valor, onGuardar, deshabilitado = false, ancho = 96, decimales = 2, vacio = 0, permitirVacio = false,
  placeholder = "", resaltar = false, ariaLabel, celda = null }) {
  const mostrar = v => mostrarNumero(v, decimales);
  const [texto, setTexto] = useState(mostrar(valor));
  const [error, setError] = useState(false);
  const enfocado = useRef(false);
  useEffect(() => { if (!enfocado.current) setTexto(mostrarNumero(valor, decimales)); }, [valor, decimales]);
  if (deshabilitado) return <span style={{ fontVariantNumeric: "tabular-nums" }}>{mostrar(valor) || "—"}</span>;
  const salir = async () => {
    enfocado.current = false;
    const t = texto.trim();
    const v = t === "" ? (permitirVacio ? null : vacio) : leerNumero(t);
    if (t !== "" && v == null) { setError(true); return; }
    setError(false);
    const antes = valor == null || valor === "" ? (permitirVacio ? null : vacio) : Number(valor);
    if (v === antes || (v != null && antes != null && Math.abs(v - antes) < 1e-9)) { setTexto(mostrar(valor)); return; }
    const r = await onGuardar(v);
    if (r?.error) { setError(true); setTexto(mostrar(valor)); }
  };
  return (
    <input value={texto} inputMode="decimal" aria-label={ariaLabel} placeholder={placeholder} {...lugar(celda)}
      onFocus={e => { enfocado.current = true; e.target.select(); }}
      onChange={e => { setTexto(e.target.value); setError(false); }}
      onBlur={salir} onKeyDown={e => { if (e.key === "Enter") { const el = e.currentTarget; el.blur(); bajar(el, celda); } }}
      style={{ ...caja, width: ancho, textAlign: "right", fontWeight: 700,
        borderColor: error ? colors.danger : resaltar ? colors.brand : colors.border }} />
  );
}

/** Un texto que se guarda al salir de la casilla. */
export function CampoTexto({ valor, onGuardar, deshabilitado = false, placeholder = "", multilinea = false, ancho = "100%", ariaLabel, negrita = false, celda = null }) {
  const [texto, setTexto] = useState(valor || "");
  const enfocado = useRef(false);
  useEffect(() => { if (!enfocado.current) setTexto(valor || ""); }, [valor]);
  if (deshabilitado) return <span style={{ whiteSpace: multilinea ? "pre-wrap" : "normal", fontWeight: negrita ? 700 : 400 }}>{valor || <span style={{ color: colors.muted }}>—</span>}</span>;
  const salir = async () => {
    enfocado.current = false;
    if ((texto || "").trim() === (valor || "").trim()) return;
    await onGuardar(texto.trim());
  };
  const comun = {
    value: texto, placeholder, "aria-label": ariaLabel, ...lugar(celda),
    onFocus: () => { enfocado.current = true; },
    onChange: e => setTexto(e.target.value),
    onBlur: salir,
    style: { ...caja, width: ancho, fontWeight: negrita ? 700 : 400, ...(multilinea ? { minHeight: 54, resize: "vertical" } : {}) },
  };
  return multilinea ? <textarea {...comun} /> : <input {...comun} onKeyDown={e => { if (e.key === "Enter") { const el = e.currentTarget; el.blur(); bajar(el, celda); } }} />;
}

/** Una fecha que se guarda al elegirla. */
export function CampoFecha({ valor, onGuardar, deshabilitado = false, ariaLabel }) {
  if (deshabilitado) return <span>{valor || "—"}</span>;
  return (
    <input type="date" value={valor || ""} aria-label={ariaLabel}
      onChange={e => onGuardar(e.target.value || null)} style={{ ...caja, width: 160 }} />
  );
}

/** Un botón que se ve apagado pero igual se puede tocar: al tocarlo dice qué falta. */
export function Boton({ children, onClick, tono = "brand", apagado = false, ocupado = false, style, chico = false }) {
  const t = {
    brand: { background: colors.brand, color: "#fff", border: `1.5px solid ${colors.brand}` },
    ok: { background: colors.success, color: "#fff", border: `1.5px solid ${colors.success}` },
    ambar: { background: colors.warningSoft, color: colors.warning, border: `1.5px solid ${colors.warningBorder}` },
    borde: { background: colors.surface, color: colors.inkSoft, border: `1.5px solid ${colors.border}` },
    mal: { background: colors.dangerSoft, color: colors.danger, border: `1px solid ${colors.dangerBorder}` },
  }[tono];
  const gris = apagado || ocupado ? { background: colors.neutralSoft, color: colors.muted, border: `1.5px solid ${colors.border}` } : {};
  return (
    <button type="button" onClick={ocupado ? undefined : onClick}
      style={{ ...t, ...gris, borderRadius: 8, padding: chico ? "5px 10px" : "9px 14px", fontWeight: 600, fontSize: chico ? 12.5 : 13.5,
        fontFamily: colors.font, cursor: ocupado ? "wait" : "pointer", whiteSpace: "nowrap", ...style }}>
      {children}
    </button>
  );
}

/** Los pasos de la planilla, con el que va pintado. */
const PASOS = [
  { id: "borrador", texto: "Borrador" },
  { id: "enviada", texto: "Enviada" },
  { id: "aprobada_residente", texto: "Residente" },
  { id: "oficina", texto: "Oficina" },
  { id: "fiscalizador", texto: "Fiscalizador", salta: true },
  { id: "lista_para_pago", texto: "Lista para pago" },
  { id: "pagada", texto: "Pagada" },
];
const ORDEN = { borrador: 0, enviada: 1, aprobada_residente: 2, revisada_oficina: 3, aprobada_fiscalizador: 4, lista_para_pago: 5, pagada: 6 };
// En qué paso está cada estado: el que le toca a alguien.
const AHORA = { borrador: 0, enviada: 2, aprobada_residente: 3, revisada_oficina: 5, aprobada_fiscalizador: 5, lista_para_pago: 6, pagada: 7 };

export function Pasos({ estado }) {
  const ahora = AHORA[estado] ?? 0;
  return (
    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4, margin: "4px 0 14px" }}>
      {PASOS.map((p, i) => {
        const hecho = !p.salta && i < ahora;
        const esAhora = !p.salta && i === ahora;
        const color = p.salta ? "#C9C9C4" : hecho ? colors.success : esAhora ? colors.warning : colors.muted;
        return (
          <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {i > 0 && <div style={{ width: 22, height: 2, background: colors.border, margin: "0 2px" }} />}
            <span style={{ width: 20, height: 20, borderRadius: 10, border: `2px solid ${hecho ? colors.success : esAhora ? colors.warning : colors.border}`,
              background: hecho ? colors.success : colors.surface, color: hecho ? "#fff" : color, display: "inline-flex",
              alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700 }}>{p.salta ? "–" : hecho ? "✓" : i + 1 - (i > 4 ? 1 : 0)}</span>
            <span style={{ fontSize: 11.5, fontWeight: 600, color, textDecoration: p.salta ? "line-through" : "none" }}>
              {p.texto}{p.salta ? " (fase 5)" : ""}
            </span>
          </div>
        );
      })}
      {ORDEN[estado] == null && <span style={{ fontSize: 11.5, color: colors.muted }}>{estado}</span>}
    </div>
  );
}

/** Un renglón de totales: texto a la izquierda, plata a la derecha. */
export function Renglon({ texto, valor, nota, fuerte = false, raya = false, color }) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: fuerte ? "8px 0 2px" : "3px 0",
        borderTop: fuerte ? `1.5px solid ${colors.ink}` : raya ? `1px solid ${colors.border}` : "none",
        fontWeight: fuerte ? 800 : raya ? 700 : 400, fontSize: fuerte ? 15 : 13.5, color: color || colors.ink }}>
        <span>{texto}</span><span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{valor}</span>
      </div>
      {nota && <div style={{ fontSize: 11.5, color: colors.muted, marginTop: -2 }}>{nota}</div>}
    </>
  );
}

/**
 * LA HOJA A PANTALLA COMPLETA (Hernán, 22/12/2026: «El espacio para trabajar
 * planilla por planilla y la final es muy pequeño»). Tapa el menú de FOREMAN;
 * arriba queda fija una barra con el volver, el título y lo que importa a la
 * derecha (el total y el botón del paso). La franja de PRUEBAS sigue a la vista.
 */
export function PantallaCompleta({ volver, onVolver, titulo, sub, derecha, children }) {
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, []);
  const arriba = typeof document !== "undefined" ? parseInt(document.body.style.paddingTop, 10) || 0 : 0;
  return (
    <div role="dialog" aria-modal="true" aria-label={typeof titulo === "string" ? titulo : "Liquidaciones"} className="liq-pantalla"
      style={{ position: "fixed", top: arriba, left: 0, right: 0, bottom: 0, zIndex: 900, background: colors.bg,
        display: "flex", flexDirection: "column", fontFamily: colors.font, color: colors.ink }}>
      <div style={{ background: colors.brand, color: "#fff", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap",
        padding: "10px 18px", paddingTop: arriba ? 10 : "max(10px, env(safe-area-inset-top))", flexShrink: 0 }}>
        <button type="button" onClick={onVolver}
          style={{ border: "none", background: "none", padding: "6px 4px", color: "#cfe3e1", cursor: "pointer", fontFamily: colors.font, fontSize: 14, whiteSpace: "nowrap" }}>
          ← {volver}
        </button>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>{titulo}</div>
          {sub && <div style={{ fontSize: 12.5, color: "#cfe3e1", marginTop: 1 }}>{sub}</div>}
        </div>
        {derecha}
      </div>
      <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain" }}>
        <div style={{ padding: "12px 18px calc(40px + env(safe-area-inset-bottom, 0px))", maxWidth: 1600, margin: "0 auto" }}>{children}</div>
      </div>
    </div>
  );
}

/** Una cifra grande en la barra de arriba: «TOTAL A PAGAR $643,93». */
export function CifraDeArriba({ texto, valor }) {
  return (
    <div style={{ textAlign: "right", lineHeight: 1.15 }}>
      <div style={{ fontSize: 11, color: "#cfe3e1", letterSpacing: 0.4 }}>{texto}</div>
      <div style={{ fontSize: 21, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{valor}</div>
    </div>
  );
}
