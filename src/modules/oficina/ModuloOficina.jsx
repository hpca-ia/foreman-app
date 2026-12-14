import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { colors } from "../../theme/colors";
import { hoyEnObra } from "../manoDeObra/permisoDeDias";
import { cargarOficina } from "./oficina";
import { prestamosDeTodos } from "./prestamosInternos.js";
import { nombreDeLaCuenta } from "./cuentaCentral.js";
import { apruebaOficina, estadoDelRol } from "./gastosYSueldos.js";
import GastosDeOficina from "./GastosDeOficina";
import SueldosDeOficina from "./SueldosDeOficina";
import PrestamosDeOficina from "./PrestamosDeOficina";
import CuentasDeOficina from "./CuentasDeOficina";
import CuentasPorPagar from "./CuentasPorPagar";

// LA OFICINA: lo de HCARQ que no es de ninguna obra.
//
// Hernán, 12/12/2026: «Es otro módulo. No se mezcla con órdenes de compra de
// proyectos». El diseño está en docs/sueldos-y-prestamos.md: los gastos generales,
// los sueldos, lo que quedó debiéndose de proyectos cerrados, los préstamos y la
// cuenta central.

export default function ModuloOficina({ currentUser, onCambio }) {
  const [datos, setDatos] = useState(null);
  const [solapa, setSolapa] = useState("gastos");
  const hoy = hoyEnObra();
  const aprueba = apruebaOficina(currentUser);

  const alCambiar = useRef(onCambio);
  alCambiar.current = onCambio;
  const cargar = useCallback(async () => { setDatos(await cargarOficina()); alCambiar.current?.(); }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const nombreDe = useMemo(() => {
    const m = new Map([...(datos?.nombres || []), ...(datos?.proyectos || [])].map(p => [Number(p.id), p.nombre]));
    return id => m.get(Number(id));
  }, [datos]);
  const vistos = useMemo(() => prestamosDeTodos({ prestamos: datos?.prestamos, devoluciones: datos?.devoluciones, nombreDe, hoy }),
    [datos, nombreDe, hoy]);
  const cuentas = useMemo(() => (datos?.cuentas || []).map(c => ({ ...c, activa: c.activa !== false, texto: nombreDeLaCuenta(c) })), [datos]);
  // Lo que espera a quien mira: al Director, lo que aprueba; a la administración, lo que paga.
  // Un abono de una cuenta por pagar también es un gasto, pero se ve en su solapa.
  const generales = useMemo(() => (datos ? { ...datos, gastos: datos.gastos.filter(g => g.deuda_id == null) } : null), [datos]);
  const queEsperan = gastos => gastos.filter(g => (aprueba ? g.estado === "pedido" : ["aprobado", "devuelto"].includes(g.estado))).length;
  const esperan = {
    gastos: queEsperan(generales?.gastos || []),
    porPagar: queEsperan((datos?.gastos || []).filter(g => g.deuda_id != null)),
    sueldos: (datos?.roles || []).filter(r => {
      const estado = estadoDelRol(r, (datos?.lineas || []).filter(l => Number(l.rol_id) === Number(r.id)));
      return aprueba ? estado === "pedido" : estado === "aprobado" || (estado === "borrador" && r.nota);
    }).length,
    prestamos: vistos.filter(p => p.alerta).length,
  };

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
  const faltaLa224 = solapa === "porPagar" && (datos.sinGastos || datos.sinDeudas);
  const faltaLa223 = datos.sinGastos && ["gastos", "sueldos"].includes(solapa);
  return (
    <div className="modulo-oficina" style={{ fontFamily: colors.font }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink, marginBottom: 2 }}>Oficina</div>
      <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 12 }}>Lo de HCARQ que no es de una obra: sus gastos, sus sueldos, lo que quedó por pagar de proyectos cerrados, sus cuentas y los préstamos</div>
      <div style={{ display: "flex", gap: 4, marginBottom: 14, overflowX: "auto", borderBottom: `1px solid ${colors.border}` }}>
        {[["gastos", "Gastos"], ["sueldos", "Sueldos"], ["porPagar", "Cuentas por pagar"], ["prestamos", "Préstamos"], ["cuentas", "Cuentas"]].map(([id, label]) => (
          <button key={id} onClick={() => setSolapa(id)}
            style={{ padding: "9px 13px", border: "none", background: "transparent",
              borderBottom: solapa === id ? `2px solid ${colors.brand}` : "2px solid transparent",
              color: solapa === id ? colors.brand : colors.inkSoft,
              fontSize: 12.5, fontWeight: solapa === id ? 600 : 400, cursor: "pointer", whiteSpace: "nowrap", fontFamily: colors.font }}>
            {label}
            {esperan[id] > 0 && (
              <span style={{ marginLeft: 6, background: colors.warning, color: "#fff", borderRadius: 10, padding: "1px 6px", fontSize: 10, fontWeight: 700 }}>{esperan[id]}</span>
            )}
          </button>
        ))}
      </div>
      {faltaLa223 && (
        <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 14 }}>
          Falta correr la migración 223 para usar los gastos y los sueldos.
        </div>
      )}
      {faltaLa224 && (
        <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 14 }}>
          Falta correr la migración 224 para usar las cuentas por pagar.
        </div>
      )}
      {!faltaLa224 && solapa === "porPagar" && <CuentasPorPagar datos={datos} nombreDe={nombreDe} {...comun} />}
      {!faltaLa223 && solapa === "gastos" && <GastosDeOficina datos={generales} nombreDe={nombreDe} {...comun} />}
      {!faltaLa223 && solapa === "sueldos" && <SueldosDeOficina datos={datos} nombreDe={nombreDe} {...comun} />}
      {solapa === "prestamos" && <PrestamosDeOficina vistos={vistos} proyectos={datos.proyectos} personas={datos.personas} {...comun} />}
      {solapa === "cuentas" && <CuentasDeOficina datos={datos} nombreDe={nombreDe} {...comun} />}
    </div>
  );
}
