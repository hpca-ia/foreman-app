import { useState, useEffect } from "react";
import { FileText, ChevronRight } from "lucide-react";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import { ESTADOS, ORDEN_DE_ESTADOS, filtrar, cuentaPorEstado, porProyecto } from "./reglas";
import { cargarTodosLosDocumentos, enlacesDeVistas, contarPendientes } from "./datos";
import FilaDocumento from "./FilaDocumento";

// TODOS LOS PROYECTOS: los documentos de todos los proyectos, en una lista.
//
// Hernán, 9/12/2026: «me gustaría una opción que podamos ver los archivos de
// todos los proyectos, no escogerlos individualmente». Es la vista con la que
// abre Documentos. Muestra lo de los proyectos en los que entra cada persona,
// agrupado por proyecto y con la misma regla de quién ve qué. Tocar un
// documento entra a su proyecto con él abierto; para subir o manejar los
// externos, «Abrir el proyecto».

const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 2 };

export default function ListaDeTodos({ proyectos = [], onAbrir, onElegirProyecto }) {
  const [documentos, setDocumentos] = useState(null);
  const [miniaturas, setMiniaturas] = useState({});
  const [enElPlano, setEnElPlano] = useState({});
  const [aviso, setAviso] = useState("");
  const [busca, setBusca] = useState("");
  const [estado, setEstado] = useState("");

  const ids = proyectos.map(p => p.id).join(",");
  useEffect(() => {
    let sigue = true;
    (async () => {
      const r = await cargarTodosLosDocumentos(ids ? ids.split(",").map(Number) : []);
      if (!sigue) return;
      if (r.error) setAviso(r.error);
      setDocumentos(r.documentos);
      const [minis, pendientes] = await Promise.all([enlacesDeVistas(r.documentos.map(d => d.vigente).filter(Boolean)), contarPendientes(r.documentos)]);
      if (sigue) { setMiniaturas(minis || {}); setEnElPlano(pendientes || {}); }
    })();
    return () => { sigue = false; };
  }, [ids]);

  if (documentos === null) return <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Cargando los documentos de todos los proyectos…</div>;

  const nombreDe = Object.fromEntries(proyectos.map(p => [p.id, p.nombre]));
  const todos = documentos.map(d => ({ ...d, proyecto: nombreDe[d.lead_id] || "" }));
  const cuenta = cuentaPorEstado(todos);
  const grupos = porProyecto(filtrar(todos, { texto: busca, estado }), proyectos);
  const chip = (id, dice, n) => (
    <button key={id || "todos"} onClick={() => setEstado(id)} aria-pressed={estado === id}
      style={{ border: `1px solid ${estado === id ? colors.brand : colors.border}`, background: estado === id ? colors.brand : "#fff",
        color: estado === id ? "#fff" : colors.inkSoft, borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
      {dice} · {n}
    </button>
  );

  return (
    <div className="lista-de-todos">
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
        {chip("", "Vigentes", cuenta.total - cuenta.archivado)}
        {ORDEN_DE_ESTADOS.map(e => chip(e, ESTADOS[e].dice, cuenta[e]))}
      </div>

      {!!todos.length && (
        <input aria-label="Buscar" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por código, título o proyecto"
          style={{ ...inputStyle, background: "#fff", marginBottom: 10 }} />
      )}

      {aviso && <div role="status" style={{ fontSize: 12, color: colors.warning, marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}

      {!todos.length && !aviso && (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 16px", fontSize: 12.5, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          <FileText size={24} style={{ marginBottom: 6 }} />
          <div>Todavía no hay documentos en ningún proyecto.</div>
          <div style={{ fontSize: 11.5 }}>Para subir el primero, elegí un proyecto arriba.</div>
        </div>
      )}

      {!!todos.length && !grupos.length && (
        <div style={{ textAlign: "center", color: colors.muted, padding: "26px 16px", fontSize: 12.5 }}>Nada con ese filtro.</div>
      )}

      {grupos.map(g => (
        <div key={g.proyecto.id} className="grupo-de-proyecto" style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, flex: 1 }}>{String(g.proyecto.nombre).toUpperCase()} · {g.documentos.length}</div>
            <button style={enlace} onClick={() => onElegirProyecto?.(g.proyecto.id)}>Abrir el proyecto <ChevronRight size={12} /></button>
          </div>
          <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
            {g.documentos.map(d => (
              <FilaDocumento key={d.id} documento={d} miniatura={d.vigente ? miniaturas[d.vigente.id] : null} observaciones={enElPlano[d.id] || 0} onAbrir={() => onAbrir?.(d)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
