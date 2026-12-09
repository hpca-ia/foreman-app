import { Lock, Users } from "lucide-react";
import { colors } from "../../theme/colors";
import { ROLES } from "../../lib/roles";
import { cargosLimpios } from "./reglas";

// «¿QUIÉN LO VE?»: todo el equipo, o solo ciertos cargos.
//
// Hernán, 1/12/2026: «el residente no tiene que ver un presupuesto que sí puede
// ver un PM»; se marca por cargo. El Director no está en la lista: ve siempre.
// El cargo de quien lo está marcando queda tildado y no se puede sacar: nadie
// se deja afuera de lo que está restringiendo.

/** Los cargos que se pueden marcar, con su nombre: todos menos el Director. */
export const CARGOS = Object.entries(ROLES).filter(([id]) => id !== "owner").map(([id, r]) => ({ id, dice: r.label }));
export const ETIQUETAS = Object.fromEntries(CARGOS.map(c => [c.id, c.dice]));

export default function QuienLoVe({ cargos = [], onChange, miCargo = "", disabled = false, nombre = "" }) {
  const lista = cargosLimpios(cargos);
  const restringido = lista.length > 0;
  const poner = nueva => onChange?.(cargosLimpios(nueva));
  const opcion = (activo, Icono, dice, alTocar) => (
    <button type="button" disabled={disabled} aria-pressed={activo} onClick={alTocar}
      style={{ flex: 1, border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brandSoft : "#fff", color: activo ? colors.brand : colors.inkSoft,
        borderRadius: 8, padding: "7px 8px", fontSize: 12, fontWeight: 600, cursor: disabled ? "default" : "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
      <Icono size={13} /> {dice}
    </button>
  );
  return (
    <div className="quien-lo-ve" style={{ fontFamily: colors.font }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4 }}>¿Quién lo ve?{nombre ? ` · ${nombre}` : ""}</div>
      <div style={{ display: "flex", gap: 6, marginBottom: restringido ? 7 : 0 }}>
        {opcion(!restringido, Users, "Todo el equipo", () => poner([]))}
        {opcion(restringido, Lock, "Solo ciertos cargos", () => { if (!restringido) poner(miCargo && miCargo !== "owner" ? [miCargo] : [CARGOS[0].id]); })}
      </div>
      {restringido && (
        <div style={{ display: "flex", gap: "5px 14px", flexWrap: "wrap" }}>
          {CARGOS.map(c => {
            const propio = c.id === miCargo;
            return (
              <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.ink, cursor: disabled || propio ? "default" : "pointer" }}>
                <input type="checkbox" aria-label={`Lo ve ${c.dice}`} checked={lista.includes(c.id) || propio} disabled={disabled || propio}
                  onChange={e => poner(e.target.checked ? [...lista, c.id] : lista.filter(x => x !== c.id))} />
                {c.dice}{propio ? " (vos)" : ""}
              </label>
            );
          })}
          <span style={{ fontSize: 11, color: colors.muted, width: "100%" }}>El Director lo ve siempre.</span>
        </div>
      )}
    </div>
  );
}
