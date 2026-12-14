import { useState } from "react";
import { colors } from "../../theme/colors";
import { fmt } from "./calculos";
import { opcionesPara, noHayDiferencia } from "./opcionesDeLaOrden.js";
import { loAprobado, porQueEsaCantidad } from "./rubrosVigentes.js";

// UN RENGLÓN DE LA COTIZACIÓN, AL LADO DE LO APROBADO, Y QUÉ SE HACE CON ÉL.
//
// Hernán, 14/12/2026: «no se ve el valor unitario y cantidad de lo aprobado vs
// el presupuesto, eso confunde. Revisa todas las opciones».
//
// Arriba, cantidad × unitario = total de los dos lados, en columnas. Abajo, las
// opciones con su nombre y con lo que le cambia al cliente cada una. Elegir acá
// es decidir: el análisis se guarda con esa decisión puesta. Lo que no se elige
// se compara igual y queda por decidir.
//
// Es la única tarjeta para decidir: la usan la lectura y, después, el «cambiar»
// de cada renglón de la orden (RenglonParaDecidir).

const num = { textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", padding: "1px 0 1px 10px", verticalAlign: "top" };

function Fila({ que, pista, cantidad, unidad, unitario, total, color, fuerte }) {
  return (
    <tr style={{ color: color || colors.ink, fontWeight: fuerte ? 700 : 400 }}>
      <td style={{ padding: "1px 0", verticalAlign: "top", lineHeight: 1.35 }}>
        {que}
        {pista && <div style={{ fontSize: 10, color: colors.muted, fontWeight: 400 }}>{pista}</div>}
      </td>
      <td style={num}>{cantidad == null ? "" : `${cantidad} ${unidad || ""}`.trim()}</td>
      <td style={num}>{unitario == null ? "" : `$${fmt(unitario)}`}</td>
      <td style={num}>{total == null ? "" : `$${fmt(total)}`}</td>
    </tr>
  );
}

/** Por qué da ese número, en una línea. */
export function porQue(o, { rubros, unidad }) {
  const u = unidad ? ` ${unidad}` : "";
  const cual = rubros.length > 1 ? "Los rubros quedan" : `El rubro ${rubros[0]?.numero ?? ""} queda`;
  if (o.id === "nuevo") {
    return `Entra ${fmt(o.cantidad)}${u} × $${fmt(o.unitario)}. ${rubros.length ? `${cual} como está${rubros.length > 1 ? "n" : ""}.` : ""}`.trim();
  }
  if (o.id === "reemplaza") {
    return o.faltaElRubro ? "Elegí cuál sale, en el presupuesto del costado." : `Entra $${fmt(o.entra)} y sale −$${fmt(o.sale)} del contrato.`;
  }
  if (o.id === "cantidad") {
    return `${o.cambio > 0 ? "+" : "−"}${fmt(Math.abs(o.cambio))}${u} × $${fmt(o.unitario)}, el precio que firmó el cliente.`
      + (o.pierde ? ` Ojo: cada una cuesta más de lo que se cobra, son $${fmt(o.pierde)} en contra.` : "");
  }
  if (!rubros.length) return `No va a la orden. Cuesta $${fmt(o.cuesta)}.`;
  return (o.faltan ? `Esta cotización cubre ${fmt(o.cantidad)} de ${fmt(o.contratadas)}${u}: falta comprar ${fmt(o.faltan)}. ` : "")
    + `Se cobra $${fmt(o.vendido)} y cuesta $${fmt(o.cuesta)}: `
    + (o.queda < 0 ? `$${fmt(-o.queda)} en contra nuestro.` : `quedan $${fmt(o.queda)}.`);
}

/** «+$800,00», «−$200,00», o que no cambia. */
function alCliente(v) {
  if (v == null) return "elegir →";
  if (Math.abs(v) < 0.005) return "paga lo mismo";
  return v > 0 ? `+$${fmt(v)}` : `−$${fmt(-v)}`;
}

/**
 * @param papel    el renglón leído: { cantidad, unidad, monto, opcion, precio }
 * @param rubros   contra los que se compara, con lo vigente
 * @param pct      lo que se le suma al costo de lo nuevo
 * @param onElegir (id de la opción, o null para dejarlo por decidir) => void
 */
export default function ContratoContraCotizacion({ papel, rubros = [], pct = 0, onElegir }) {
  const [abierto, setAbierto] = useState(false);
  const suyos = rubros.filter(Boolean);
  const uno = suyos.length === 1 ? suyos[0] : null;
  const cantidad = Number(papel.cantidad) || 0;
  const opciones = opcionesPara(papel, suyos, { pct });
  const cambio = opciones.find(o => o.id === "cantidad")?.cambio || 0;
  // Misma cantidad y mismo precio: no hay nada que decidir, salvo que sea otro trabajo.
  const calza = !papel.opcion && noHayDiferencia(papel, suyos);
  return (
    <div className="contrato-contra-cotizacion" style={{ marginTop: 6 }}>
      <table style={{ borderCollapse: "collapse", fontSize: 11.5, width: "100%", maxWidth: 560 }}>
        <thead>
          <tr style={{ fontSize: 9.5, color: colors.muted, letterSpacing: 0.3 }}>
            <th />
            {["CANTIDAD", "UNITARIO", "TOTAL"].map(t => <th key={t} style={{ ...num, fontWeight: 700 }}>{t}</th>)}
          </tr>
        </thead>
        <tbody>
          {suyos.map((r, i) => {
            const a = loAprobado(r);
            return (
              <Fila key={r.id} que={suyos.length > 1 ? `Aprobado, rubro ${r.numero ?? i + 1}` : "Aprobado en el contrato"}
                pista={porQueEsaCantidad(r, fmt) || (i === 0 ? "precio al cliente, sin IVA" : "")}
                cantidad={fmt(a?.cantidad ?? r.cantidad)} unidad={r.unidad} unitario={a?.unitario} total={a?.total} />
            );
          })}
          {suyos.length > 1 && <Fila fuerte que={`Los ${suyos.length} rubros suman`} total={suyos.reduce((t, r) => t + (loAprobado(r)?.total || 0), 0)} />}
          {!suyos.length && <Fila que={<span style={{ color: colors.muted }}>No está en el contrato</span>} />}
          <Fila que="En la cotización" pista="lo que nos cuesta" cantidad={fmt(cantidad)} unidad={papel.unidad}
            unitario={cantidad ? Number(papel.monto) / cantidad : null} total={papel.monto} />
          {cambio !== 0 && (
            <Fila fuerte color={cambio > 0 ? colors.brand : colors.warning} que={cambio > 0 ? "Vienen de más" : "Vienen de menos"}
              cantidad={fmt(Math.abs(cambio))} unidad={uno.unidad} />
          )}
        </tbody>
      </table>
      {calza && !abierto ? (
        <div className="calza" style={{ fontSize: 11, color: colors.success, marginTop: 4 }}>
          {uno ? "Misma cantidad y mismo precio: no es una diferencia." : "Cuesta lo mismo que lo que suman: no es una diferencia."}{" "}
          <button onClick={() => setAbierto(true)} style={{ background: "none", border: "none", padding: 0, cursor: "pointer",
            fontFamily: colors.font, fontSize: 11, color: colors.muted, textDecoration: "underline" }}>es otro trabajo</button>
        </div>
      ) : (
        <div className="opciones-del-renglon" role="group" aria-label="Qué se hace con este renglón" style={{ marginTop: 6, maxWidth: 560 }}>
          {opciones.filter(o => !calza || o.id === "reemplaza" || o.id === "nuevo").map(o => {
            const elegida = papel.opcion === o.id;
            return (
              <button key={o.id} className="opcion-del-renglon" data-opcion={o.id} aria-pressed={elegida}
                onClick={() => onElegir(elegida ? null : o.id)}
                style={{ display: "flex", gap: 8, width: "100%", textAlign: "left", alignItems: "flex-start", cursor: "pointer",
                  fontFamily: colors.font, fontSize: 11.5, color: colors.ink, padding: "6px 8px", marginBottom: 4, lineHeight: 1.4,
                  borderRadius: colors.radiusSm, border: `1px solid ${elegida ? colors.brand : colors.border}`,
                  background: elegida ? colors.brandSoft : "#fff" }}>
                <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 6, flexShrink: 0, marginTop: 2, boxSizing: "border-box",
                  border: elegida ? `4px solid ${colors.brand}` : `1.5px solid ${colors.muted}` }} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ fontWeight: 600 }}>{o.label}</strong>
                  <span style={{ display: "block", fontSize: 10.5, color: colors.inkSoft }}>{porQue(o, { rubros: suyos, unidad: uno?.unidad && o.id !== "nuevo" ? uno.unidad : papel.unidad })}</span>
                </span>
                <span style={{ whiteSpace: "nowrap", fontWeight: 600, fontVariantNumeric: "tabular-nums",
                  color: o.alCliente ? (o.alCliente > 0 ? colors.brand : colors.success) : colors.muted }}>{alCliente(o.alCliente)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
