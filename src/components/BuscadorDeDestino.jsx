import { useEffect, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { colors } from "../theme/colors";
import { filtrarOpciones, textoDelDestino } from "../modules/compras/destinoDelRenglon.js";

// EL BUSCADOR DE A DÓNDE VA UN RENGLÓN (Hernán, 11/12/2026: «que se pueda
// abrir todos los rubros y con un buscador asignar el rubro… a cada uno de los
// rubros o capítulos o prorrata del control»).
//
// Una lista desplegable con cien rubros no se lee en el iPad: hay que bajar y
// bajar buscando el que es. Acá se toca, se escribe parte del nombre —«puer»,
// «closet», «carpint»— y quedan los que son, agrupados por capítulo, con
// «Todo el capítulo, a prorrata» arriba de cada uno.
//
// Lo usan la orden de compra (los renglones de la cotización y de la factura)
// y el control de obra (los de la factura que se carga ahí directo).

/**
 * @param value        el destino elegido («rubro:12», «cap:NOMBRE», «act:7») o null
 * @param opciones     las de opcionesDeDestino
 * @param onChange     (destino | null) => void
 * @param sinDestino   qué pasa si no se elige nada, para el botón de quitarlo
 */
export default function BuscadorDeDestino({ value = null, opciones = [], onChange, disabled = false, mini = {},
  placeholder = "¿a qué rubro va?", sinDestino = "Sin rubro: va al destino de la orden", className = "" }) {
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState("");
  const caja = useRef(null);
  const elegido = value ? textoDelDestino(value, opciones) : "";
  const quedan = filtrarOpciones(opciones, consulta);

  // Tocar afuera lo cierra, como cualquier lista.
  useEffect(() => {
    if (!abierto) return;
    const afuera = e => { if (caja.current && !caja.current.contains(e.target)) setAbierto(false); };
    document.addEventListener("mousedown", afuera);
    document.addEventListener("touchstart", afuera);
    return () => { document.removeEventListener("mousedown", afuera); document.removeEventListener("touchstart", afuera); };
  }, [abierto]);

  const elegir = v => { onChange?.(v); setAbierto(false); setConsulta(""); };
  const tecla = e => {
    if (e.key === "Escape") { e.preventDefault(); setAbierto(false); }
    if (e.key === "Enter") { e.preventDefault(); if (quedan[0]) elegir(quedan[0].value); }
  };

  let grupoAnterior = null;
  return (
    <div ref={caja} className={`buscador-de-destino ${className}`.trim()} data-destino={value || ""} style={{ position: "relative", minWidth: 0 }}>
      <button type="button" className="destino-elegido" disabled={disabled} onClick={() => setAbierto(a => !a)}
        title={elegido || placeholder}
        style={{ ...mini, width: "100%", display: "flex", alignItems: "center", gap: 5, padding: "5px 7px", fontSize: 11,
          textAlign: "left", cursor: disabled ? "default" : "pointer", background: "#fff",
          color: value ? colors.ink : colors.warning, fontFamily: colors.font }}>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {elegido || placeholder}
        </span>
        <ChevronDown size={12} style={{ flexShrink: 0, color: colors.muted }} />
      </button>

      {abierto && (
        <div className="destinos" role="listbox"
          style={{ position: "absolute", right: 0, top: "calc(100% + 4px)", zIndex: 60, width: 360, maxWidth: "calc(100vw - 40px)",
            background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.14)",
            padding: 8, display: "grid", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Search size={13} color={colors.muted} style={{ flexShrink: 0 }} />
            <input className="buscar-destino" autoFocus value={consulta} onChange={e => setConsulta(e.target.value)} onKeyDown={tecla}
              placeholder="Buscá el rubro o el capítulo…"
              style={{ ...mini, flex: 1, minWidth: 0, padding: "6px 8px", fontSize: 12.5 }} />
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar"
              style={{ background: "none", border: "none", padding: 2, cursor: "pointer", color: colors.muted, display: "flex" }}>
              <X size={14} />
            </button>
          </div>
          <div style={{ maxHeight: 260, overflowY: "auto", display: "grid", gap: 1 }}>
            {value && (
              <button type="button" className="quitar-destino" onClick={() => elegir(null)}
                style={{ textAlign: "left", background: "none", border: "none", padding: "6px 8px", borderRadius: 6, cursor: "pointer",
                  fontSize: 11.5, color: colors.muted, fontFamily: colors.font }}>
                {sinDestino}
              </button>
            )}
            {!quedan.length && (
              <div style={{ fontSize: 11.5, color: colors.muted, padding: "6px 8px" }}>Ningún rubro ni capítulo dice «{consulta}».</div>
            )}
            {quedan.map(o => {
              const cabeza = o.grupo !== grupoAnterior;
              grupoAnterior = o.grupo;
              const esEste = o.value === value;
              return (
                <div key={o.value}>
                  {cabeza && (
                    <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 0.4, color: colors.muted, padding: "6px 8px 2px" }}>
                      {String(o.grupo).toUpperCase()}
                    </div>
                  )}
                  <button type="button" role="option" aria-selected={esEste} className={o.todo ? "destino destino-todo" : "destino"}
                    onClick={() => elegir(o.value)}
                    style={{ width: "100%", textAlign: "left", display: "flex", gap: 8, alignItems: "baseline",
                      background: esEste ? colors.brandSoft : "none", border: "none", borderRadius: 6, padding: "6px 8px",
                      cursor: "pointer", fontFamily: colors.font, fontSize: 12,
                      color: o.todo ? colors.brand : colors.ink, fontWeight: o.todo ? 600 : 400 }}>
                    <span style={{ flex: 1, minWidth: 0 }}>{o.texto}</span>
                    {o.detalle && <span style={{ fontSize: 10.5, color: colors.muted, whiteSpace: "nowrap" }}>{o.detalle}</span>}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
