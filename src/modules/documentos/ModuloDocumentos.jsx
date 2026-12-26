import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { Plus, FileText, FolderOpen, Settings, ExternalLink } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { ESTADOS, ORDEN_DE_ESTADOS, esquemaDe, topeDe, siglaDe, porDisciplina, filtrar, cuentaPorEstado, aprobacionDe, espacioDe, totalDeEspacio } from "./reglas";
import { cargarConfiguracion, cargarDocumentos, cargarAprobaciones, enlacesDeVistas, cuentaDeComentarios, recibidosEnEspera, cargarEspacio, SIN_CDE } from "./datos";
import FichaDocumento from "./FichaDocumento";
import FilaDocumento from "./FilaDocumento";
import FormularioRevision from "./FormularioRevision";

// Se cargan recién cuando se abren: son para de vez en cuando.
const CargaEnLote = lazy(() => import("./CargaEnLote"));
const AjustesDeDocumentos = lazy(() => import("./AjustesDeDocumentos"));
const AccesosExternos = lazy(() => import("./AccesosExternos"));
const Recibidos = lazy(() => import("./Recibidos"));
// Con su extensión: en esta carpeta también está envios.js (las reglas), y en una Mac «./Envios» a secas abre ese.
const Envios = lazy(() => import("./Envios.jsx"));
const ListaDeTodos = lazy(() => import("./ListaDeTodos"));

// DOCUMENTOS: lo publicado de cada proyecto, con sus revisiones.
//
// Hernán, 1/12/2026: «el trabajo en curso (CAD, borradores) sigue en Dropbox o
// Google Drive de la oficina. A FOREMAN entra lo PUBLICADO: la revisión que se
// comparte, se aprueba o se manda a obra o a terceros».
//
// Es el primer módulo del CDE. Contesta una sola pregunta, que hoy se contesta
// buscando en el correo: ¿cuál es la última versión de este plano, y en qué
// estado está? Por eso la lista muestra, de cada documento, su revisión
// vigente y su estado, y nada más; lo demás está adentro.
//
// ESTÁ ESCONDIDO DETRÁS DE UN PERMISO (`cde.ver`), apagado para todos los
// roles: se le prende a cada persona en Ajustes → Permisos.

// La vista con la que abre: los documentos de todos los proyectos (Hernán,
// 9/12/2026: «ver los archivos de todos los proyectos, no escogerlos
// individualmente»). Para subir o manejar externos se entra a un proyecto.
const TODOS = "todos";
const esAprobado = l => l.resultado === "ganado" || !!l.obra_id || l.es_lead === false;

export default function ModuloDocumentos({ currentUser, nivelProyecto = () => null, puede = () => false, abrir = null, onAbierto, onConsulta = null }) {
  const [todos, setTodos] = useState([]);
  const [leadId, setLeadId] = useState(TODOS);
  // Se abrió un documento desde «Todos los proyectos»: al volver, se vuelve ahí.
  const [vengoDeTodos, setVengoDeTodos] = useState(false);
  // El documento que hay que abrir apenas cargue su proyecto.
  const abrirLuego = useRef(null);
  // Mientras llega la lista de un proyecto recién elegido.
  const [trayendo, setTrayendo] = useState(false);
  const pedido = useRef(0);
  const cargadoDe = useRef(null);
  const [config, setConfig] = useState({ organizacion: null, disciplinas: [], sinTablas: false });
  const [documentos, setDocumentos] = useState([]);
  const [sigla, setSigla] = useState("");
  const [aprobaciones, setAprobaciones] = useState([]);
  const [miniaturas, setMiniaturas] = useState({});
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState("");
  const [abierto, setAbierto] = useState(null);
  // UN SOLO PANEL ABIERTO A LA VEZ, y mientras está abierto no se ve la lista
  // (Hernán, 1/12/2026: «con las actualizaciones se está haciendo confusa y
  // redundante»). null | "nuevo" | "varios" | "accesos" | "envios" | "recibidos" | "ajustes"
  const [panel, setPanel] = useState(null);
  const [comentados, setComentados] = useState({});
  const [enEspera, setEnEspera] = useState(0);
  // Cuánto espacio ocupan los documentos de toda la empresa (null: no se sabe).
  const [espacio, setEspacio] = useState(null);
  const [busca, setBusca] = useState("");
  const [estado, setEstado] = useState("");

  useEffect(() => {
    (async () => {
      const [c, l] = await Promise.all([
        cargarConfiguracion(),
        supabase.from("leads").select("id,nombre,resultado,obra_id,es_lead,created_by").order("nombre"),
      ]);
      setConfig(c);
      setTodos((l.data || []).filter(x => x.resultado !== "perdido"));
      setCargando(false);
    })();
  }, []);

  // Los proyectos a los que esta persona entra; los aprobados primero.
  const proyectos = todos.filter(l => !!nivelProyecto(l.id)).sort((a, b) => Number(esAprobado(b)) - Number(esAprobado(a)) || a.nombre.localeCompare(b.nombre));
  const lead = proyectos.find(l => String(l.id) === String(leadId)) || null;
  const editable = !!lead && nivelProyecto(lead.id) === "editar";

  const cargar = useCallback(async () => {
    // Solo vale la última respuesta: si se cambió de proyecto mientras cargaba,
    // la de antes se descarta y no pisa a la nueva.
    const este = ++pedido.current;
    if (cargadoDe.current !== leadId) { setDocumentos([]); setTrayendo(true); }
    if (!leadId || leadId === TODOS) {
      const lugar = await cargarEspacio();
      if (este !== pedido.current) return;
      setEspacio(lugar); cargadoDe.current = leadId; setTrayendo(false);
      return;
    }
    const [d, a] = await Promise.all([cargarDocumentos(leadId), cargarAprobaciones(leadId)]);
    if (este !== pedido.current) return;
    if (d.error) setAviso(d.sinTablas ? SIN_CDE : d.error);
    setDocumentos(d.documentos);
    setSigla(d.sigla);
    setAprobaciones(a);
    cargadoDe.current = leadId;
    setTrayendo(false);
    const [minis, cuenta, esperan, lugar] = await Promise.all([enlacesDeVistas(d.documentos.map(x => x.vigente).filter(Boolean)), cuentaDeComentarios(d.documentos.map(x => x.id)), recibidosEnEspera(leadId), cargarEspacio()]);
    if (este !== pedido.current) return;
    setMiniaturas(minis);
    setComentados(cuenta);
    setEnEspera(esperan);
    setEspacio(lugar);
  }, [leadId]);
  useEffect(() => {
    // Si se llegó tocando un documento en «Todos los proyectos», se abre ese.
    setAbierto(abrirLuego.current);
    abrirLuego.current = null;
    setPanel(p => (p === "ajustes" ? p : null)); setAviso(""); cargar();
  }, [cargar]);

  // Lo que pide Consultas («Ver el documento»): entra al proyecto con ese documento abierto.
  // Va después del efecto de arriba, que al cambiar de proyecto abre lo que quedó anotado.
  useEffect(() => {
    if (!abrir) return;
    const documentoId = Number(abrir.documentoId);
    setVengoDeTodos(false);
    if (String(leadId) === String(abrir.leadId)) setAbierto(documentoId);
    else { abrirLuego.current = documentoId; setLeadId(String(abrir.leadId)); }
    onAbierto?.();
  }, [abrir]);

  // Desde «Todos los proyectos»: entra al proyecto del documento, con él abierto.
  const abrirDesdeTodos = d => { abrirLuego.current = d.id; setVengoDeTodos(true); setLeadId(String(d.lead_id)); };
  const elegirProyecto = id => { setVengoDeTodos(false); setLeadId(String(id)); };

  // Los ajustes valen para toda la oficina: los cambia solo el Director.
  const esDirector = currentUser?.role === "owner";
  const verAnteriores = esDirector || puede("cde.anteriores");
  const puedeAprobar = esDirector || puede("cde.aprobar");
  const enPanel = !!panel && panel !== "ajustes";
  // El cupo: avisa desde el 80 % y, lleno, no deja subir. Sin el dato, ni avisa ni frena.
  const lugar = espacio && config.organizacion ? espacioDe(totalDeEspacio(espacio).bytes, config.organizacion.cupo_bytes) : null;
  const lleno = lugar?.nivel === "lleno";
  const esquema = esquemaDe(config.organizacion);
  const topeMb = topeDe(config.organizacion);
  const elAbierto = documentos.find(d => d.id === abierto) || null;
  const cuenta = cuentaPorEstado(documentos);
  const grupos = porDisciplina(filtrar(documentos, { texto: busca, estado }), config.disciplinas);

  if (cargando) return <div style={{ textAlign: "center", color: colors.muted, padding: "60px 0", fontSize: 13 }}>Cargando…</div>;

  if (config.sinTablas) {
    return <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 13, fontFamily: colors.font }}>{SIN_CDE}</div>;
  }

  const chip = (id, dice, n) => (
    <button key={id || "todos"} onClick={() => setEstado(id)} aria-pressed={estado === id}
      style={{ border: `1px solid ${estado === id ? colors.brand : colors.border}`, background: estado === id ? colors.brand : "#fff",
        color: estado === id ? "#fff" : colors.inkSoft, borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
      {dice} · {n}
    </button>
  );

  return (
    <div className="modulo-documentos" style={{ fontFamily: colors.font, maxWidth: 920 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: colors.ink }}>Documentos</div>
          
        </div>
        <select aria-label="Proyecto" value={leadId} onChange={e => elegirProyecto(e.target.value)} style={{ ...inputStyle, width: "auto", minWidth: 240, background: "#fff" }}>
          <option value={TODOS}>Todos los proyectos</option>
          {proyectos.map(l => <option key={l.id} value={l.id}>{l.nombre}{esAprobado(l) ? "" : " (lead)"}</option>)}
        </select>
        {esDirector && config.organizacion && (
          <button aria-label="Ajustes de Documentos" title="Ajustes de Documentos" onClick={() => setPanel(p => (p === "ajustes" ? null : "ajustes"))}
            style={{ background: panel === "ajustes" ? colors.brandSoft : "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: 8, cursor: "pointer", display: "flex", color: colors.inkSoft }}>
            <Settings size={16} />
          </button>
        )}
      </div>

      {panel === "ajustes" && esDirector && (
        <Suspense fallback={null}>
          <AjustesDeDocumentos organizacion={config.organizacion} disciplinas={config.disciplinas}
            espacio={espacio} proyectos={todos}
            onCambio={async () => { setConfig(await cargarConfiguracion()); setEspacio(await cargarEspacio()); }} onCerrar={() => setPanel(null)} />
        </Suspense>
      )}

      {aviso && <div role="status" style={{ fontSize: 12, color: colors.warning, marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}

      {lugar && lugar.nivel !== "bien" && (
        <div className="aviso-de-espacio" role="status" style={{ fontSize: 12.5, color: lugar.nivel === "lleno" ? colors.danger : colors.warning, background: lugar.nivel === "lleno" ? colors.dangerSoft : colors.warningSoft,
          borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>
          <b>{lugar.dice}.</b> {lleno ? "No se pueden subir más documentos hasta liberar espacio o subir el tope." : "Conviene liberar espacio o subir el tope."}{esDirector ? " Está en el engranaje, arriba." : " Avisale al Director."}
        </div>
      )}

      {leadId === TODOS && !!proyectos.length && panel !== "ajustes" && (
        <Suspense fallback={<div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Cargando…</div>}>
          <ListaDeTodos proyectos={proyectos} onAbrir={abrirDesdeTodos} onElegirProyecto={elegirProyecto} />
        </Suspense>
      )}

      {!lead && (leadId !== TODOS || !proyectos.length) && (
        <div style={{ textAlign: "center", color: colors.muted, padding: "50px 16px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          <FolderOpen size={26} style={{ marginBottom: 6 }} />
          <div>{proyectos.length ? "Elegí un proyecto para ver sus documentos." : "No tenés ningún proyecto asignado todavía."}</div>
        </div>
      )}

      {lead && elAbierto && (
        <FichaDocumento lead={lead} documento={elAbierto} documentos={documentos} disciplinas={config.disciplinas} aprobaciones={aprobaciones}
          miniaturas={miniaturas} esquema={esquema} topeMb={topeMb} sigla={sigla} editable={editable} quien={currentUser} verAnteriores={verAnteriores} puedeAprobar={puedeAprobar} mesesParaVieja={config.organizacion?.meses_para_archivar || 6}
          volverDice={vengoDeTodos ? "Todos los proyectos" : "Todos los documentos"}
          onVolver={() => { setAbierto(null); if (vengoDeTodos) { setVengoDeTodos(false); setLeadId(TODOS); } }} onCambio={cargar} onConsulta={onConsulta} />
      )}

      {/* Un panel: subir, o los externos. Dos pestañas arriba para pasar de una cosa a la otra. */}
      {lead && !elAbierto && enPanel && (
        <>
          <div role="tablist" style={{ display: "flex", gap: 6, marginBottom: 10 }}>
            {(panel === "nuevo" || panel === "varios" ? [["nuevo", "Un documento"], ["varios", "Varios a la vez"]]
              : [["accesos", "Accesos"], ["envios", "Envíos"], ["recibidos", `Recibidos${enEspera ? ` · ${enEspera}` : ""}`]]).map(([id, dice]) => (
              <button key={id} role="tab" aria-selected={panel === id} onClick={() => setPanel(id)}
                style={{ border: `1px solid ${panel === id ? colors.brand : colors.border}`, background: panel === id ? colors.brand : "#fff", color: panel === id ? "#fff" : colors.inkSoft,
                  borderRadius: 20, padding: "5px 13px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>{dice}</button>
            ))}
          </div>

          {panel === "nuevo" && (
            <FormularioRevision lead={lead} documentos={documentos} disciplinas={config.disciplinas} sigla={sigla} siglaPropuesta={siglaDe(lead.nombre)}
              esquema={esquema} topeMb={topeMb} quien={currentUser} onCancelar={() => setPanel(null)}
              onListo={async id => { setPanel(null); await cargar(); setAbierto(id); }} />
          )}
          <Suspense fallback={null}>
            {panel === "varios" && (
              <CargaEnLote lead={lead} documentos={documentos} disciplinas={config.disciplinas} sigla={sigla} siglaPropuesta={siglaDe(lead.nombre)}
                esquema={esquema} topeMb={topeMb} quien={currentUser} onCancelar={() => setPanel(null)}
                onListo={async (subidos, { seguir }) => { await cargar(); if (!seguir) setPanel(null); }} />
            )}
            {panel === "accesos" && (
              <AccesosExternos lead={lead} documentos={documentos} disciplinas={config.disciplinas} quien={currentUser} onCambio={cargar} onCerrar={() => setPanel(null)} />
            )}
            {panel === "envios" && (
              <Envios lead={lead} documentos={documentos} disciplinas={config.disciplinas} organizacion={config.organizacion} quien={currentUser} onCambio={cargar} onCerrar={() => setPanel(null)} />
            )}
            {panel === "recibidos" && (
              <Recibidos lead={lead} documentos={documentos} disciplinas={config.disciplinas} sigla={sigla} siglaPropuesta={siglaDe(lead.nombre)}
                esquema={esquema} quien={currentUser} onCambio={cargar} onCerrar={() => setPanel(null)} />
            )}
          </Suspense>
        </>
      )}

      {lead && !elAbierto && !enPanel && trayendo && (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Cargando…</div>
      )}

      {lead && !elAbierto && !enPanel && !trayendo && (
        <>
          <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
            {chip("", "Vigentes", cuenta.total - cuenta.archivado)}
            {ORDEN_DE_ESTADOS.map(e => chip(e, ESTADOS[e].dice, cuenta[e]))}
            {editable && (
              <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                <Button variant="outline" size="md" onClick={() => setPanel(enEspera ? "recibidos" : "accesos")} style={enEspera ? { borderColor: colors.warning, color: colors.warning } : undefined}>
                  <ExternalLink size={14} /> Externos{enEspera ? ` · ${enEspera} ${enEspera === 1 ? "recibido" : "recibidos"}` : ""}
                </Button>
                <Button variant="primary" size="md" disabled={lleno} title={lleno ? "El espacio está lleno" : undefined} onClick={() => setPanel("nuevo")}><Plus size={14} /> Subir</Button>
              </span>
            )}
          </div>

          {documentos.length > 6 && (
            <input aria-label="Buscar" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por código o título"
              style={{ ...inputStyle, background: "#fff", marginBottom: 10 }} />
          )}

          {!documentos.length && (
            <div style={{ textAlign: "center", color: colors.muted, padding: "40px 16px", fontSize: 12.5, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
              <FileText size={24} style={{ marginBottom: 6 }} />
              <div>Este proyecto todavía no tiene documentos.</div>
              <div style={{ fontSize: 11.5 }}>Acá va lo que se comparte, se aprueba o se manda a obra. Los borradores siguen en Dropbox.</div>
            </div>
          )}

          {!!documentos.length && !grupos.length && (
            <div style={{ textAlign: "center", color: colors.muted, padding: "26px 16px", fontSize: 12.5 }}>Nada con ese filtro.</div>
          )}

          {grupos.map(g => (
            <div key={g.disciplina?.id || "sin"} style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 5 }}>
                {g.disciplina ? `${g.disciplina.codigo} · ${g.disciplina.nombre.toUpperCase()}` : "SIN DISCIPLINA"} · {g.documentos.length}
              </div>
              <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
                {g.documentos.map(d => (
                  <FilaDocumento key={d.id} documento={d} miniatura={d.vigente ? miniaturas[d.vigente.id] : null}
                    delCliente={d.vigente ? aprobacionDe(aprobaciones, d.vigente) : null} comentarios={comentados[d.id] || 0} onAbrir={() => setAbierto(d.id)} />
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
