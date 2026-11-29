import { useEffect, useMemo, useState } from "react";
import { Users } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "./calculos";
import { codigoROL } from "../../lib/trazabilidad";
import { anotarCambio } from "../../lib/cambiosDeTR";
import { pagosDelRolSinRubro, destinoDeSiempre, destinosPosibles, nombreDelDestino, filasParaAsignar } from "./rolPorCargo.js";

// ASIGNAR EL ROL ENTERO, CADA CARGO A SU RUBRO (Hernán, 28/11/2026). Los pagos
// del rol entran al control sin rubro y había que abrirlos de a uno. Acá se
// elige a qué va cada cargo —los albañiles a un rubro, los peones a otro— y
// todos los pagos de ese rol quedan asignados de una vez. Lo que ya se hizo
// con ese cargo en un rol anterior viene propuesto.

const dia = f => { const m = String(f || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}` : ""; };
const campo = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "7px 9px", fontSize: 12,
  fontFamily: colors.font, color: colors.ink, width: "100%", boxSizing: "border-box", minWidth: 0 };

export default function AsignarElRol({ facturas = [], asignaciones = [], sinAsignar = [], rubros = [], actividades = [], currentUser, onHecho }) {
  const [lineas, setLineas] = useState([]);
  const [abierto, setAbierto] = useState(null);     // la clave del rol que se está asignando
  const [eleccion, setEleccion] = useState({});     // { rol: { cargo: destino } }
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  // De qué persona y de qué cargo es cada pago: está en las líneas del rol.
  const idsDelRol = facturas.filter(f => f.origen === "rol").map(f => f.id).join(",");
  useEffect(() => {
    if (!idsDelRol) { setLineas([]); return undefined; }
    let vivo = true;
    supabase.from("obra_rol_lineas").select("id,rol_id,obra_factura_id,nombre,cargo,a_pagar").in("obra_factura_id", idsDelRol.split(",").map(Number))
      .then(({ data }) => { if (vivo) setLineas(data || []); }, () => {});
    return () => { vivo = false; };
  }, [idsDelRol]);

  const grupos = useMemo(() => pagosDelRolSinRubro({ sinAsignar, lineas }), [sinAsignar, lineas]);
  const propuesta = useMemo(() => destinoDeSiempre({ facturas, lineas, asignaciones }), [facturas, lineas, asignaciones]);
  const destinos = useMemo(() => destinosPosibles(rubros, actividades), [rubros, actividades]);
  const valen = useMemo(() => new Set(destinos.flatMap(g => g.opciones.map(o => o.valor))), [destinos]);

  if (!grupos.length || !lineas.length) return null;

  const elegidoDe = g => {
    const suya = eleccion[g.clave] || {};
    const out = {};
    g.cargos.forEach(c => {
      // Lo que se tocó manda; si no, lo de la última vez —si ese rubro todavía recibe gasto—.
      const v = c.clave in suya ? suya[c.clave] : propuesta[c.clave];
      out[c.clave] = v && valen.has(v) ? v : "";
    });
    return out;
  };

  async function asignar(g) {
    const elegido = elegidoDe(g);
    const r = filasParaAsignar(g, elegido);
    if (!r.filas.length) { setError("Elegí a qué rubro va por lo menos un cargo."); return; }
    const detalle = g.cargos.filter(c => elegido[c.clave])
      .map(c => `· ${c.nombre} (${c.pagos} ${c.pagos === 1 ? "pago" : "pagos"}, $${fmt(c.monto)}) → ${nombreDelDestino(elegido[c.clave], rubros, actividades)}`).join("\n");
    if (!window.confirm(`Asignar ${r.filas.length} ${r.filas.length === 1 ? "pago" : "pagos"} del ${g.rol ? codigoROL(g.rol.numero) : "rol"} por $${fmt(r.total)}:\n\n${detalle}\n\n`
      + "Cada pago se puede abrir después y cambiar.")) return;
    setGuardando(true); setError("");
    const { data, error: e } = await supabase.from("obra_asignaciones").insert(r.filas).select("id");
    if (e || (data || []).length !== r.filas.length) {
      setGuardando(false);
      setError(e ? "No se pudo asignar: " + e.message : "La base no dejó grabar todas las asignaciones: revisá cuáles quedaron sin rubro.");
      onHecho?.();
      return;
    }
    // En la historia de cada TR: a qué rubro fue, que salió de asignar el rol, y quién.
    await Promise.all(r.pagos.map(p => anotarCambio({ tr: p.factura.tr, facturaId: p.factura.id, tabla: "obra_asignaciones", filaId: p.factura.id,
      que: "Se asignó a rubros desde el rol", nota: `de sin asignar a ${nombreDelDestino(p.destino, rubros, actividades)} $${fmt(Math.abs(p.monto))}`, quien: currentUser })));
    setGuardando(false); setAbierto(null);
    onHecho?.();
  }

  return (
    <div className="asignar-el-rol" style={{ marginBottom: 10 }}>
      {grupos.map(g => {
        const elegido = elegidoDe(g);
        const r = filasParaAsignar(g, elegido);
        const titulo = g.rol ? `${codigoROL(g.rol.numero)}${g.rol.desde ? ` · del ${dia(g.rol.desde)} al ${dia(g.rol.hasta)}` : ""}` : "Pagos del rol";
        return (
          <div key={g.clave} style={{ background: colors.surface, border: `1.5px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 12, marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <Users size={14} color={colors.warning} />
              <div style={{ flex: 1, minWidth: 180, fontSize: 12.5, color: colors.ink }}>
                <strong>{titulo}</strong> · {g.cuantos} {g.cuantos === 1 ? "pago" : "pagos"} sin rubro · <strong>${fmt(g.total)}</strong>
              </div>
              {g.pagos.length > 0 && (
                <Button variant={abierto === g.clave ? "secondary" : "primary"} size="sm" onClick={() => { setAbierto(abierto === g.clave ? null : g.clave); setError(""); }}>
                  {abierto === g.clave ? "Cerrar" : "Asignar el rol"}
                </Button>
              )}
            </div>

            {abierto === g.clave && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 11, color: colors.inkSoft, marginBottom: 8 }}>
                  Elegí a qué rubro va cada cargo. Todos los pagos de ese cargo en este rol quedan asignados enteros a ese rubro.
                </div>
                {g.cargos.map(c => (
                  <div key={c.clave} className="cargo-del-rol" style={{ display: "grid", gridTemplateColumns: "minmax(150px, 1fr) minmax(170px, 1.4fr)", gap: 10, alignItems: "center",
                    padding: "8px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>{c.nombre} · ${fmt(c.monto)}</div>
                      <div style={{ fontSize: 10.5, color: colors.muted, overflowWrap: "anywhere" }}>
                        {c.pagos} {c.pagos === 1 ? "pago" : "pagos"}: {c.trabajadores.join(" · ")}
                      </div>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <select value={elegido[c.clave]} style={campo}
                        onChange={e => setEleccion(x => ({ ...x, [g.clave]: { ...(x[g.clave] || {}), [c.clave]: e.target.value } }))}>
                        <option value="">Todavía no: queda sin asignar</option>
                        {destinos.map(d => (
                          <optgroup key={d.grupo} label={d.grupo}>
                            {d.opciones.map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
                          </optgroup>
                        ))}
                      </select>
                      {propuesta[c.clave] && elegido[c.clave] === propuesta[c.clave] && !(c.clave in (eleccion[g.clave] || {})) && (
                        <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 2 }}>Como la última vez que se asignó este cargo.</div>
                      )}
                    </div>
                  </div>
                ))}
                {g.aMano.length > 0 && (
                  <div style={{ fontSize: 11, color: colors.inkSoft, marginTop: 6, lineHeight: 1.5 }}>
                    {g.aMano.length === 1 ? "Un pago queda" : `${g.aMano.length} pagos quedan`} para abrir a mano, abajo:{" "}
                    {g.aMano.map(x => `${x.factura.razon_social || "sin nombre"} ($${fmt(x.falta)}) — ${x.porQue}`).join("; ")}.
                  </div>
                )}
                {error && <div style={{ fontSize: 12, color: colors.danger, marginTop: 8 }}>{error}</div>}
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
                  <Button variant="primary" size="sm" disabled={guardando || !r.filas.length} onClick={() => asignar(g)}>
                    {guardando ? "Asignando…" : r.filas.length ? `Asignar ${r.filas.length} ${r.filas.length === 1 ? "pago" : "pagos"} · $${fmt(r.total)}` : "Elegí por lo menos un rubro"}
                  </Button>
                  {r.filas.length > 0 && r.quedan > 0 && (
                    <span style={{ fontSize: 11, color: colors.muted }}>{r.quedan === 1 ? "Queda 1 pago" : `Quedan ${r.quedan} pagos`} sin asignar.</span>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
