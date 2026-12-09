import { useState } from "react";
import { Plus, Lock, Users } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { esquemaDe, topeDe, siglaLimpia, siguienteRevision, cargosLimpios, quienLoVeDice } from "./reglas";
import QuienLoVe, { ETIQUETAS } from "./QuienLoVe";
import EspacioDeDocumentos from "./EspacioDeDocumentos";
import { guardarOrganizacion, agregarDisciplina, corregirDisciplina } from "./datos";

// LOS AJUSTES DE DOCUMENTOS: cómo numera la oficina sus revisiones, cuánto
// puede pesar un archivo y qué disciplinas usa.
//
// Hernán, 1/12/2026: las revisiones, «que sea configurable por organización».
// Valen para todos los proyectos. Lo ya subido no cambia: una revisión B sigue
// siendo B aunque después se pase a números.
//
// Una disciplina no se borra, se apaga: su código está adentro del código de
// los documentos que ya la usan.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const MODOS = { letras: "Letras (A, B, C…)", numeros: "Números (0, 1, 2…)" };
const ejemplo = modo => { const e = { revision: modo, construccion: modo }; const a = siguienteRevision([], "revision", e); const b = siguienteRevision([{ revision: a, emision: "revision" }], "revision", e); return `${a}, ${b}…`; };

export default function AjustesDeDocumentos({ organizacion, disciplinas = [], espacio = null, proyectos = [], onCambio, onCerrar }) {
  const [esquema, setEsquema] = useState(esquemaDe(organizacion));
  const [tope, setTope] = useState(String(topeDe(organizacion)));
  const [nueva, setNueva] = useState({ codigo: "", nombre: "" });
  const [nombres, setNombres] = useState({});
  // La disciplina a la que se le está eligiendo quién la ve.
  const [abierta, setAbierta] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  async function hacer(tarea) {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const e = await tarea();
    setOcupado(false);
    if (e) { setAviso(e); return false; }
    await onCambio?.();
    return true;
  }

  const guardarGeneral = () => hacer(() => guardarOrganizacion(organizacion.id, { revisiones: esquema, tope_archivo_mb: tope }));
  const agregar = async () => { if (await hacer(() => agregarDisciplina({ ...nueva, orden: Math.max(0, ...disciplinas.map(d => d.orden || 0)) + 10 }))) setNueva({ codigo: "", nombre: "" }); };
  const renombrar = async d => { const n = nombres[d.id]; if (n == null || n.trim() === d.nombre) return; if (await hacer(() => corregirDisciplina(d.id, { nombre: n }))) setNombres(v => { const { [d.id]: _, ...resto } = v; return resto; }); };

  const cambioGeneral = JSON.stringify(esquema) !== JSON.stringify(esquemaDe(organizacion)) || Number(tope) !== topeDe(organizacion);
  const elegir = (cual, dice) => (
    <label style={{ flex: 1, minWidth: 200 }}>
      <span style={etiqueta}>{dice}</span>
      <select aria-label={dice} value={esquema[cual]} onChange={e => setEsquema(v => ({ ...v, [cual]: e.target.value }))} style={inputStyle}>
        {Object.entries(MODOS).map(([id, t]) => <option key={id} value={id}>{t}</option>)}
      </select>
    </label>
  );

  return (
    <div className="ajustes-de-documentos" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, flex: 1 }}>Ajustes de Documentos</div>
        <Button variant="secondary" size="sm" onClick={onCerrar}>Cerrar</Button>
      </div>

      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 6 }}>CÓMO SE NUMERAN LAS REVISIONES</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        {elegir("revision", "Mientras está en revisión")}
        {elegir("construccion", "Emitida para construcción")}
        <label style={{ width: 150 }}>
          <span style={etiqueta}>Tope por archivo (MB)</span>
          <input aria-label="Tope por archivo" type="number" min="1" value={tope} onChange={e => setTope(e.target.value)} style={inputStyle} />
        </label>
      </div>
      <div style={{ fontSize: 11, color: colors.muted, marginBottom: 9, lineHeight: 1.5 }}>
        En revisión: {ejemplo(esquema.revision)} · Para construcción: {ejemplo(esquema.construccion)} · Vale para lo que se suba desde ahora.
      </div>
      <Button variant="primary" size="sm" disabled={!cambioGeneral || ocupado} onClick={guardarGeneral}>Guardar</Button>

      <EspacioDeDocumentos organizacion={organizacion} espacio={espacio} proyectos={proyectos} onCambio={onCambio} />

      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, margin: "16px 0 6px" }}>DISCIPLINAS</div>
      <div style={{ border: `1px solid ${colors.border}`, borderRadius: 8, overflow: "hidden", marginBottom: 8 }}>
        {disciplinas.map(d => (
          <div key={d.id} style={{ borderTop: `1px solid ${colors.neutralSoft}`, opacity: d.activa === false ? 0.55 : 1 }}>
          <div className="fila-disciplina" style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px" }}>
            <span style={{ width: 54, fontSize: 12.5, fontWeight: 700, color: colors.ink }}>{d.codigo}</span>
            <input aria-label={`Nombre de ${d.codigo}`} value={nombres[d.id] ?? d.nombre} onChange={e => setNombres(v => ({ ...v, [d.id]: e.target.value }))}
              onBlur={() => renombrar(d)} style={{ ...inputStyle, flex: 1, padding: "5px 8px", fontSize: 12.5 }} />
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11.5, color: colors.inkSoft, cursor: "pointer", whiteSpace: "nowrap" }}>
              <input type="checkbox" aria-label={`${d.codigo} en uso`} checked={d.activa !== false} disabled={ocupado} onChange={e => hacer(() => corregirDisciplina(d.id, { activa: e.target.checked }))} />
              En uso
            </label>
            <button aria-label={`Quién ve ${d.codigo}`} aria-expanded={abierta === d.id} onClick={() => setAbierta(v => (v === d.id ? null : d.id))}
              title={quienLoVeDice(d.cargos, ETIQUETAS)}
              style={{ background: "none", border: `1px solid ${colors.border}`, borderRadius: 6, padding: "4px 7px", cursor: "pointer", fontFamily: colors.font, fontSize: 11,
                color: cargosLimpios(d.cargos).length ? colors.warning : colors.inkSoft, display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
              {cargosLimpios(d.cargos).length ? <><Lock size={11} /> Restringida</> : <><Users size={11} /> Todos</>}
            </button>
          </div>
          {abierta === d.id && (
            <div style={{ padding: "4px 10px 10px 72px" }}>
              <QuienLoVe cargos={d.cargos} disabled={ocupado} nombre={`todo lo de ${d.codigo}`} onChange={cargos => hacer(() => corregirDisciplina(d.id, { cargos }))} />
              <div style={{ fontSize: 11, color: colors.muted, marginTop: 5, lineHeight: 1.5 }}>Vale para todos los documentos de {d.codigo}: los que ya están y los que se suban. Si a alguno le marcaste otra cosa en su ficha, ese se queda como lo dejaste.</div>
            </div>
          )}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <input aria-label="Código de la disciplina nueva" value={nueva.codigo} placeholder="GAS" onChange={e => setNueva(v => ({ ...v, codigo: siglaLimpia(e.target.value).slice(0, 6) }))} style={{ ...inputStyle, width: 84 }} />
        <input aria-label="Nombre de la disciplina nueva" value={nueva.nombre} placeholder="Gas centralizado" onChange={e => setNueva(v => ({ ...v, nombre: e.target.value }))} style={{ ...inputStyle, flex: 1, minWidth: 160 }} />
        <Button variant="outline" size="md" disabled={ocupado || nueva.codigo.length < 2 || !nueva.nombre.trim()} onClick={agregar}><Plus size={13} /> Agregar</Button>
      </div>
      <div style={{ fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
        Una disciplina que ya no se usa se apaga, no se borra: su código está adentro del código de los documentos que la tienen.
      </div>

      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 9, lineHeight: 1.5 }}>{aviso}</div>}
    </div>
  );
}
