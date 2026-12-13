import { useCallback, useEffect, useMemo, useState } from "react";
import { colors } from "../../theme/colors";
import { hoyEnObra } from "../manoDeObra/permisoDeDias";
import { cargarOficina } from "./oficina";
import { prestamosDeTodos } from "./prestamosInternos.js";
import { nombreDeLaCuenta } from "./cuentaCentral.js";
import PrestamosDeOficina from "./PrestamosDeOficina";
import CuentasDeOficina from "./CuentasDeOficina";

// LA OFICINA: lo de HCARQ que no es de ninguna obra.
//
// Hernán, 12/12/2026: «Es otro módulo. No se mezcla con órdenes de compra de
// proyectos». El diseño está en docs/sueldos-y-prestamos.md. Esta es la primera
// tanda: los préstamos y la cuenta central. Los gastos generales y los sueldos
// son las que siguen; su solapa aparece cuando existan.

export default function ModuloOficina({ currentUser }) {
  const [datos, setDatos] = useState(null);
  const [solapa, setSolapa] = useState("prestamos");
  const hoy = hoyEnObra();

  const cargar = useCallback(async () => { setDatos(await cargarOficina()); }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const nombreDe = useMemo(() => {
    const m = new Map((datos?.proyectos || []).map(p => [Number(p.id), p.nombre]));
    return id => m.get(Number(id));
  }, [datos]);
  const vistos = useMemo(() => prestamosDeTodos({ prestamos: datos?.prestamos, devoluciones: datos?.devoluciones, nombreDe, hoy }),
    [datos, nombreDe, hoy]);
  const cuentas = useMemo(() => (datos?.cuentas || []).map(c => ({ ...c, activa: c.activa !== false, texto: nombreDeLaCuenta(c) })), [datos]);
  const enAlerta = vistos.filter(p => p.alerta).length;

  if (!datos) return <div style={{ textAlign: "center", color: colors.muted, padding: "60px 0", fontSize: 13 }}>Cargando…</div>;
  if (datos.sinTabla || datos.error) {
    return (
      <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`,
        borderRadius: colors.radiusMd, padding: 14, fontFamily: colors.font }}>
        {datos.sinTabla ? "Falta correr la migración 219 para usar Oficina." : `No se pudo leer la oficina: ${datos.error}`}
      </div>
    );
  }

  const comun = { currentUser, onCambio: cargar, cuentas, hoy };
  return (
    <div className="modulo-oficina" style={{ fontFamily: colors.font }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink, marginBottom: 2 }}>Oficina</div>
      <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 12 }}>La cuenta central de HCARQ y los préstamos entre ella, los proyectos y las personas</div>
      <div style={{ display: "flex", gap: 4, marginBottom: 14, borderBottom: `1px solid ${colors.border}` }}>
        {[["prestamos", "Préstamos"], ["cuentas", "Cuentas"]].map(([id, label]) => (
          <button key={id} onClick={() => setSolapa(id)}
            style={{ padding: "9px 13px", border: "none", background: "transparent",
              borderBottom: solapa === id ? `2px solid ${colors.brand}` : "2px solid transparent",
              color: solapa === id ? colors.brand : colors.inkSoft,
              fontSize: 12.5, fontWeight: solapa === id ? 600 : 400, cursor: "pointer", fontFamily: colors.font }}>
            {label}
            {id === "prestamos" && enAlerta > 0 && (
              <span style={{ marginLeft: 6, background: colors.warning, color: "#fff", borderRadius: 10, padding: "1px 6px", fontSize: 10, fontWeight: 700 }}>{enAlerta}</span>
            )}
          </button>
        ))}
      </div>
      {solapa === "prestamos"
        ? <PrestamosDeOficina vistos={vistos} proyectos={datos.proyectos} personas={datos.personas} {...comun} />
        : <CuentasDeOficina datos={datos} nombreDe={nombreDe} {...comun} />}
    </div>
  );
}
