import { useEffect, useRef, useState } from "react";
import { colors } from "../../theme/colors";
import { clientesQueCoinciden } from "./clienteDelPresupuesto.js";

// Elegir el cliente de un presupuesto ya creado: se escribe para buscar, se toca
// el que corresponde, y si de verdad es nuevo se crea desde el mismo casillero.
// Las reglas están en clienteDelPresupuesto.js.

export default function ElegirCliente({ clientes = [], value = null, ocupado = false, onElegir }) {
  const [texto, setTexto] = useState("");
  const campo = useRef(null);
  useEffect(() => { campo.current?.focus(); }, []);

  const { coinciden, nuevo } = clientesQueCoinciden(clientes, texto);
  const fila = { display: "block", width: "100%", textAlign: "left", padding: "8px 10px", fontSize: 12.5, cursor: ocupado ? "default" : "pointer",
    border: "none", borderTop: `1px solid ${colors.neutralSoft}`, background: "#fff", fontFamily: colors.font, color: colors.ink };

  return (
    <div className="elegir-cliente">
      <input ref={campo} value={texto} onChange={e => setTexto(e.target.value)}
        placeholder="Escribí para buscar el cliente, o el nombre de uno nuevo…"
        style={{ width: "100%", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 10px",
          fontSize: 13, fontFamily: colors.font, color: colors.ink, background: "#fff", boxSizing: "border-box" }} />
      <div style={{ marginTop: 3, background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, maxHeight: 230, overflowY: "auto" }}>
        {coinciden.map((c, k) => {
          const elDeAhora = String(c.id) === String(value ?? "");
          return (
            <button key={c.id} type="button" className="cliente-de-la-lista" disabled={ocupado}
              onClick={() => onElegir?.({ id: c.id, nombre: c.nombre, nuevo: false })}
              style={{ ...fila, ...(k === 0 ? { borderTop: "none" } : {}), background: elDeAhora ? colors.bg : "#fff" }}>
              {c.nombre}{elDeAhora && <span style={{ fontSize: 10.5, color: colors.muted }}> · el de ahora</span>}
            </button>
          );
        })}
        {!coinciden.length && !nuevo && (
          <div style={{ ...fila, borderTop: "none", color: colors.muted, cursor: "default" }}>Todavía no hay clientes.</div>
        )}
        {/* Crear, pero solo cuando de verdad no existe. */}
        {nuevo && (
          <button type="button" className="cliente-nuevo" disabled={ocupado}
            onClick={() => onElegir?.({ id: null, nombre: nuevo, nuevo: true })}
            style={{ ...fila, ...(coinciden.length ? {} : { borderTop: "none" }), color: colors.brand, fontWeight: 600 }}>
            {ocupado ? "Guardando…" : `Crear «${nuevo}» como cliente nuevo`}
          </button>
        )}
      </div>
    </div>
  );
}
