import { useState, useEffect, useCallback, useRef } from "react";
import { Search, FileText, MapPin, PenLine } from "lucide-react";
import { colors } from "../../../theme/colors";
import { inputStyle } from "../../../components/ui/Input";
import { cargarPlanosDelProyecto } from "./datosDePlanos";
import { archivoParaDibujar } from "./dibujoDePlano";
import { etiquetaDeRonda, COLOR_DEL_CAMBIO } from "./marcas";
import VisorDePlano from "./VisorDePlano";

// LA PESTAÑA «PLANOS» DE OBSERVACIONES (CDE).
//
// Hernán, 9/12/2026: Documentos es donde están los planos en su versión más
// actual; Observaciones, donde «se ponen pins o se hace mark up». Acá están
// los documentos del proyecto que se pueden marcar —los que tienen un PDF o
// una imagen—, con su revisión de Observaciones, cuántas observaciones siguen
// pendientes (el pin rojo) y cuántos cambios pedidos al plano (el lápiz
// violeta, migración 513). Se toca uno y se abre para marcar.

const sinTildes = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const porCodigo = (a, b) => String(a.codigo || "").localeCompare(String(b.codigo || ""), "es", { numeric: true });
const nota = { fontSize: 12, color: colors.inkSoft, lineHeight: 1.5 };
const vacio = { textAlign: "center", color: colors.muted, padding: "34px 20px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd };

export default function PlanosDelProyecto({ lead, users = [], quien, entra = false, editable = false, verAnteriores = true, onCambio }) {
  const [datos, setDatos] = useState(null);
  const [buscar, setBuscar] = useState("");
  const [abierto, setAbierto] = useState(null);
  const huboCambio = useRef(false);

  const leadId = lead.id;
  const cargar = useCallback(async () => { setDatos(await cargarPlanosDelProyecto(leadId)); }, [leadId]);
  useEffect(() => { setDatos(null); setAbierto(null); cargar(); }, [cargar]);

  function cerrar() {
    setAbierto(null);
    cargar();
    if (huboCambio.current) { huboCambio.current = false; onCambio?.(); }
  }

  const porDisciplina = Object.fromEntries((datos?.disciplinas || []).map(d => [d.id, d]));
  const conVersion = (datos?.documentos || []).filter(d => d.vigente);
  const dibujables = conVersion.filter(d => archivoParaDibujar(d.vigente));
  const q = sinTildes(buscar.trim());
  const vistos = dibujables.filter(d => !q || sinTildes(`${d.codigo} ${d.titulo}`).includes(q));
  const grupos = new Map();
  for (const d of vistos) {
    const k = porDisciplina[d.disciplina_id] ? d.disciplina_id : "sin";
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(d);
  }
  const orden = [...grupos.keys()].sort((a, b) => (a === "sin") - (b === "sin")
    || (porDisciplina[a]?.orden ?? 999) - (porDisciplina[b]?.orden ?? 999)
    || String(porDisciplina[a]?.nombre || "").localeCompare(String(porDisciplina[b]?.nombre || ""), "es"));
  const sinPdf = conVersion.length - dibujables.length;

  return (
    <div className="planos-del-proyecto">
      <div style={{ ...nota, marginBottom: 9 }}>
        Los planos del proyecto, en su versión más actual. Tocá uno para marcar una observación de obra con un pin, o para pedir un cambio al plano dibujando encima (mark-up).
      </div>

      {datos?.error && !datos.sinTablas && (
        <div role="alert" style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, borderRadius: 8, padding: "7px 10px", marginBottom: 9 }}>{datos.error}</div>
      )}

      {!datos && <div style={{ ...nota, padding: 12 }}>Cargando…</div>}
      {datos?.sinTablas && <div style={vacio}>Falta correr las migraciones del CDE en esta base.</div>}
      {datos && !datos.sinTablas && !conVersion.length && (
        <div style={vacio}>Este proyecto todavía no tiene planos.<br />Se suben en Documentos; acá se marcan.</div>
      )}
      {datos && !datos.sinTablas && !!conVersion.length && !dibujables.length && (
        <div style={vacio}>Ningún documento de este proyecto tiene un PDF o una imagen para marcar.<br />Un CAD se marca con su PDF al lado.</div>
      )}

      {!!dibujables.length && (
        <div style={{ position: "relative", marginBottom: 10 }}>
          <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: colors.muted }} />
          <input aria-label="Buscar un plano" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar por código o nombre…"
            style={{ ...inputStyle, paddingLeft: 30 }} />
        </div>
      )}
      {!!dibujables.length && !vistos.length && <div style={{ ...nota, padding: "6px 2px" }}>Ningún plano dice «{buscar.trim()}».</div>}

      {orden.map(k => (
        <div key={k} style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 5 }}>
            {k === "sin" ? "SIN DISCIPLINA" : `${porDisciplina[k].codigo ? `${porDisciplina[k].codigo} · ` : ""}${porDisciplina[k].nombre}`.toUpperCase()}
          </div>
          {grupos.get(k).slice().sort(porCodigo).map(d => {
            const r = datos.resumen?.[d.id];
            const mini = datos.miniaturas?.[d.vigente.id];
            const otraVersion = r && r.ronda.revision_id !== d.revision_vigente_id;
            return (
              <button key={d.id} className="plano-del-proyecto" onClick={() => setAbierto(d)}
                style={{ display: "flex", gap: 10, alignItems: "center", width: "100%", textAlign: "left", background: colors.surface, border: `1px solid ${colors.border}`,
                  borderRadius: colors.radiusMd, padding: 8, cursor: "pointer", fontFamily: colors.font, marginBottom: 6 }}>
                {mini
                  ? <img src={mini} alt="" style={{ width: 56, height: 42, objectFit: "cover", objectPosition: "top", borderRadius: 5, border: `1px solid ${colors.border}`, flexShrink: 0, background: "#fff" }} />
                  : <span style={{ width: 56, height: 42, borderRadius: 5, background: colors.neutralSoft, color: colors.muted, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><FileText size={18} /></span>}
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: colors.brand }}>{d.codigo} · rev. {d.vigente.revision}</span>
                  <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.titulo}</span>
                  <span style={{ display: "block", fontSize: 10.5, color: otraVersion ? colors.warning : colors.muted, marginTop: 1 }}>
                    {r ? `${etiquetaDeRonda(r.ronda)}${otraVersion ? " · sobre una versión anterior" : ""}` : "Sin observaciones todavía"}
                  </span>
                </span>
                {r?.pendientes > 0 && (
                  <span title={`${r.pendientes} ${r.pendientes === 1 ? "observación pendiente" : "observaciones pendientes"}`}
                    style={{ display: "inline-flex", alignItems: "center", gap: 3, background: colors.danger, color: "#fff", borderRadius: 12, padding: "3px 8px", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                    <MapPin size={11} /> {r.pendientes}
                  </span>
                )}
                {r?.cambios > 0 && (
                  <span title={`${r.cambios} ${r.cambios === 1 ? "cambio pendiente" : "cambios pendientes"} al plano`}
                    style={{ display: "inline-flex", alignItems: "center", gap: 3, background: COLOR_DEL_CAMBIO.pendiente, color: "#fff", borderRadius: 12, padding: "3px 8px", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                    <PenLine size={11} /> {r.cambios}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}

      {sinPdf > 0 && !!dibujables.length && (
        <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>
          {sinPdf === 1 ? "Un documento no aparece porque no tiene" : `${sinPdf} documentos no aparecen porque no tienen`} un PDF ni una imagen para marcar.
        </div>
      )}

      {abierto && (
        <VisorDePlano lead={lead} documento={abierto} users={users} quien={quien} entra={entra} editable={editable} verAnteriores={verAnteriores}
          onCerrar={cerrar} onCambio={() => { huboCambio.current = true; }} />
      )}
    </div>
  );
}
