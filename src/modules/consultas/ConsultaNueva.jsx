import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { Send, Paperclip, X } from "lucide-react";
import { loadFromStorage, saveToStorage } from "../../lib/storage";
import { pelado } from "../../lib/buscarRubros";
import { rolInfo } from "../../lib/roles";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso, siglaDe, siglaLimpia, porDisciplina } from "../documentos/reglas";
import { guardarSigla } from "../documentos/datos";
import { BORRADOR_VACIO, claveDelBorrador, borradorAlAbrir, hayBorrador, aQuienDe, porQueNoSePregunta, avisosAlPreguntar, fechaPropuesta, hoyEn, fechaCorta,
  DIAS_PARA_RESPONDER, porQueNoSube, TOPE_DE_ARCHIVO_MB } from "./reglas";
import { cargarParaPreguntar, nuevaConsulta, adjuntarVarios, avisarLaConsulta } from "./datos";

// El presupuesto al costado, el mismo de Órdenes de compra: se carga al abrirlo.
const Presupuesto = lazy(() => import("../controlObra/PanelPresupuesto"));

// UNA CONSULTA NUEVA.
//
// Lleva el asunto y la pregunta; puede ser sobre un documento, sobre un rubro
// de la obra, sobre los dos o sobre ninguno; se le hace a UNA persona —del
// equipo, un externo con enlace, u otra por su nombre— y tiene fecha, que se
// propone a 3 días hábiles.
//
// DESDE UNA OBSERVACIÓN («Consultar al diseñador», Hernán, 14/12/2026): nace
// unida a ella, con su título de asunto y, si está marcada en un plano, sobre
// ese plano. Sus fotos no se copian: se ven desde la consulta.
//
// ADENTRO DE UN PROYECTO (`pedida.fijo`) el proyecto no se elige: es ese.
//
// SE GUARDA SOLA MIENTRAS SE ESCRIBE (Hernán: lo que se escribe no se pierde
// por cerrar). Lo escrito queda en este aparato hasta que se envía; cerrar el
// formulario no lo borra. Los archivos elegidos no: se suben al enviar.
//
// EL RUBRO SE ELIGE EN EL PRESUPUESTO, AL COSTADO, y no en una lista
// desplegable (Hernán, 12/12/2026). Va sin precios: acá se elige de qué se
// trata la pregunta, no cuánto vale.
//
// Una vez enviada, la pregunta no se corrige: si salió mal, se anula y se hace
// otra; si le faltó algo, se agrega una aclaración.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };
const alCostado = { position: "sticky", top: 0, display: "flex", height: "calc(90vh - 40px)", flex: "0 0 320px", maxWidth: "100%" };

/** Lo que hay al abrir: lo que quedó escrito en el aparato, acomodado a lo que se pidió (reglas → borradorAlAbrir). */
function alAbrir(usuarioId, pedida, proyectos, hoy) {
  const { b, recuperado } = borradorAlAbrir(loadFromStorage(claveDelBorrador(usuarioId), null), pedida, { unicoProyecto: proyectos.length === 1 ? proyectos[0].id : "" });
  // La fecha propuesta se calcula hoy: la de un borrador de la semana pasada ya no sirve.
  if (!b.fechaTocada) b.fecha = fechaPropuesta(hoy);
  return { b, recuperado };
}

export default function ConsultaNueva({ proyectos = [], pedida = null, usuarios = [], quien, onCancelar, onLista }) {
  const hoy = hoyEn();
  const [inicio] = useState(() => alAbrir(quien.id, pedida, proyectos, hoy));
  const [b, setB] = useState(inicio.b);
  const [recuperado, setRecuperado] = useState(inicio.recuperado);
  const [datos, setDatos] = useState(null);
  const [sigla, setSigla] = useState("");
  const [archivos, setArchivos] = useState([]);
  // null | "documento" | "rubro": lo que se está eligiendo al costado.
  const [costado, setCostado] = useState(null);
  const [buscaDocumento, setBuscaDocumento] = useState("");
  const [buscaRubro, setBuscaRubro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const enviada = useRef(false);
  const elegirArchivos = useRef(null);

  const poner = cambio => setB(x => ({ ...x, ...cambio }));

  // Lo escrito queda en el aparato en cada cambio.
  useEffect(() => {
    if (enviada.current) return;
    const clave = claveDelBorrador(quien.id);
    if (hayBorrador(b)) saveToStorage(clave, b);
    else try { localStorage.removeItem(clave); } catch { /* sin lugar donde guardar: se sigue igual */ }
  }, [b, quien.id]);

  // Lo del proyecto elegido: sus documentos, sus rubros, sus externos y su sigla.
  const leadId = b.leadId;
  useEffect(() => {
    let sigue = true;
    setDatos(null); setCostado(null);
    const lead = proyectos.find(p => String(p.id) === String(leadId));
    if (!lead) return undefined;
    cargarParaPreguntar(lead).then(d => {
      if (!sigue) return;
      setDatos(d);
      setSigla(d.sigla || siglaDe(lead.nombre));
      if (d.error) setAviso(d.error);
      // Lo elegido antes que no es de este proyecto se suelta.
      setB(x => ({
        ...x,
        documentoId: d.documentos.some(doc => String(doc.id) === x.documentoId) ? x.documentoId : "",
        rubroId: d.rubros.some(r => String(r.id) === x.rubroId) ? x.rubroId : "",
        para: x.para.startsWith("x:") && !d.accesos.some(a => `x:${a.id}` === x.para) ? "" : x.para,
      }));
    });
    return () => { sigue = false; };
  }, [leadId]);

  const lead = proyectos.find(p => String(p.id) === String(leadId)) || null;
  // Adentro de un proyecto no se elige otro.
  const fijo = !!pedida?.fijo && !!lead;
  const documentos = datos?.documentos || [];
  const rubros = datos?.rubros || [];
  const externos = (datos?.accesos || []).filter(a => estadoDelAcceso(a, hoy).vale);
  const equipo = usuarios.filter(u => String(u.id) !== String(quien.id));
  const documento = documentos.find(d => String(d.id) === b.documentoId) || null;
  const rubro = rubros.find(r => String(r.id) === b.rubroId) || null;
  const opciones = { usuarios: equipo, accesos: externos };
  const aQuien = aQuienDe(b, opciones);
  const faltaSigla = !!datos && !datos.sigla;
  const falta = porQueNoSePregunta(b, opciones) || (faltaSigla && siglaLimpia(sigla).length < 2 ? "Falta la sigla del proyecto (dos letras o más)." : "");
  const avisos = avisosAlPreguntar(b, { ...opciones, documento, hoy });
  const correo = aQuien.usuario?.email ? String(aQuien.usuario.email).trim() : "";
  const propuesta = fechaPropuesta(hoy);

  function sumarArchivos(lista) {
    const nuevos = [], rechazos = [];
    for (const f of lista) { const no = porQueNoSube(f); if (no) rechazos.push(no); else nuevos.push(f); }
    if (nuevos.length) setArchivos(a => [...a, ...nuevos]);
    setAviso(rechazos.join(" "));
  }

  function descartar() {
    if (!window.confirm("¿Descartar lo escrito? No se puede recuperar.")) return;
    setB({ ...BORRADOR_VACIO, leadId: b.leadId, fecha: propuesta });
    setArchivos([]); setRecuperado(false); setAviso("");
  }

  async function enviar() {
    if (ocupado || falta) return;
    setOcupado(true); setAviso("");
    if (faltaSigla) {
      const e = await guardarSigla(lead.id, sigla);
      if (e) { setOcupado(false); setAviso(e); return; }
    }
    const r = await nuevaConsulta({ leadId: lead.id, asunto: b.asunto, pregunta: b.pregunta, fecha: b.fecha, documentoId: b.documentoId, rubroId: b.rubroId, observacionId: b.observacionId, aQuien, quien });
    if (r.error) { setOcupado(false); setAviso(r.error); return; }
    // Ya está registrada: lo escrito deja de ser un borrador.
    enviada.current = true;
    try { localStorage.removeItem(claveDelBorrador(quien.id)); } catch { /* nada que borrar */ }
    let nota = "";
    if (archivos.length) {
      const s = await adjuntarVarios(r.consulta, archivos, { quien });
      if (s.fallas.length) nota += ` ${s.fallas.join(" ")} Se puede volver a subir desde la consulta.`;
    }
    if (b.avisar && correo) {
      const a = await avisarLaConsulta(r.consulta.id);
      if (!a.ok) nota += ` El correo de aviso no salió${a.motivo ? `: ${a.motivo}` : "."}`;
    }
    setOcupado(false);
    onLista?.(r.consulta, nota);
  }

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div className="consulta-nueva" style={{ flex: "1 1 420px", minWidth: 0, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, fontFamily: colors.font }}>
        <div style={{ display: "flex", alignItems: "center", marginBottom: 3 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, flex: 1 }}>Nueva consulta</div>
          <Button variant="secondary" size="sm" disabled={ocupado} onClick={onCancelar}>Cerrar</Button>
        </div>
        <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 11, lineHeight: 1.5 }}>
          Lo que escribís queda guardado en este aparato hasta que la envíes: cerrar no lo borra.
          {recuperado && <> <b style={{ color: colors.inkSoft }}>Recuperé lo que habías escrito.</b></>}
          {hayBorrador(b) && <> <button type="button" style={enlace} onClick={descartar}>Descartar lo escrito</button></>}
        </div>

        {(!fijo || faltaSigla) && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
            {!fijo && (
              <label style={{ flex: "1 1 240px", minWidth: 0 }}><span style={etiqueta}>Proyecto</span>
                {/* Con otro proyecto se suelta lo que era de aquel: el documento, el rubro, la observación y el externo. */}
                <select aria-label="Proyecto de la consulta" value={b.leadId}
                  onChange={e => poner({ leadId: e.target.value, documentoId: "", rubroId: "", observacionId: "", observacionTitulo: "", para: b.para.startsWith("x:") ? "" : b.para })} style={inputStyle}>
                  <option value="">Elegí…</option>
                  {proyectos.map(l => <option key={l.id} value={l.id}>{l.nombre}</option>)}
                </select></label>
            )}
            {/* La sigla se pide una sola vez por proyecto: con ella se numera (RBG-CON-001). */}
            {faltaSigla && (
              <label style={{ width: 150 }}><span style={etiqueta}>Sigla del proyecto</span>
                <input aria-label="Sigla del proyecto" value={sigla} onChange={e => setSigla(siglaLimpia(e.target.value))} style={inputStyle} /></label>
            )}
          </div>
        )}
        {faltaSigla && <div style={{ fontSize: 11, color: colors.muted, margin: "-4px 0 9px", lineHeight: 1.5 }}>Con la sigla se numera: {siglaLimpia(sigla) || "…"}-CON-001. Se pide una sola vez por proyecto y sirve también para sus documentos.</div>}

        <label style={{ display: "block", marginBottom: 9 }}><span style={etiqueta}>Asunto</span>
          <input aria-label="Asunto de la consulta" value={b.asunto} maxLength={200} onChange={e => poner({ asunto: e.target.value })} placeholder="De qué se trata, en pocas palabras" style={inputStyle} /></label>

        <label style={{ display: "block", marginBottom: 9 }}><span style={etiqueta}>La pregunta</span>
          <textarea aria-label="La pregunta" rows={5} value={b.pregunta} onChange={e => poner({ pregunta: e.target.value })}
            placeholder="Qué hace falta saber para seguir. Con el eje, el nivel o el ambiente, para que se entienda sin estar en la obra." style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }} /></label>

        <span style={etiqueta}>¿Sobre qué es? <span style={{ fontWeight: 400, color: colors.muted }}>(si aplica)</span></span>
        <div className="sobre-que" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, marginBottom: 9, background: colors.bg }}>
          {/* De qué observación sale. No se elige acá: viene de «Consultar al diseñador». */}
          {b.observacionId && (
            <>
              <Renglon titulo="Observación" articulo="la" elegido={b.observacionTitulo} onQuitar={() => poner({ observacionId: "", observacionTitulo: "" })} />
              <div style={{ borderTop: `1px solid ${colors.border}` }} />
            </>
          )}
          <Renglon titulo="Documento" vacio={!lead ? "Elegí primero el proyecto." : !datos ? "Cargando…" : documentos.length ? "" : "Este proyecto todavía no tiene documentos."}
            elegido={documento ? <><b style={{ color: colors.brand }}>{documento.codigo}</b> · {documento.titulo}{documento.revision ? <span style={{ color: colors.muted }}> · rev. {documento.revision}</span> : null}</> : null}
            pedir="Elegir un documento" abierto={costado === "documento"}
            onElegir={() => setCostado(c => (c === "documento" ? null : "documento"))} onQuitar={() => poner({ documentoId: "" })} />
          <div style={{ borderTop: `1px solid ${colors.border}` }} />
          <Renglon titulo="Rubro" vacio={!lead ? "Elegí primero el proyecto." : !datos ? "Cargando…" : rubros.length ? "" : "Este proyecto todavía no tiene presupuesto de obra."}
            elegido={rubro ? <><b style={{ color: colors.brand }}>{rubro.numero}</b> · {rubro.descripcion}</> : null}
            pedir="Elegir en el presupuesto" abierto={costado === "rubro"}
            onElegir={() => setCostado(c => (c === "rubro" ? null : "rubro"))} onQuitar={() => poner({ rubroId: "" })} />
        </div>
        {b.observacionId && <div className="sale-de-la-observacion" style={{ fontSize: 11, color: colors.muted, margin: "-4px 0 9px", lineHeight: 1.5 }}>Sale de esa observación: quien responde ve sus fotos desde la consulta, y la observación muestra la consulta.</div>}
        {documento?.revision && <div style={{ fontSize: 11, color: colors.muted, margin: "-4px 0 9px", lineHeight: 1.5 }}>Queda anotado que la pregunta es sobre la revisión {documento.revision}, la que está en vigencia hoy.</div>}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
          <label style={{ flex: "1 1 240px", minWidth: 0 }}><span style={etiqueta}>¿A quién se le pregunta?</span>
            <select aria-label="A quién se le pregunta" value={b.para} onChange={e => poner({ para: e.target.value, avisar: false })} style={inputStyle}>
              <option value="">Elegí…</option>
              {!!equipo.length && <optgroup label="Del equipo">{equipo.map(u => <option key={u.id} value={`u:${u.id}`}>{u.name} · {rolInfo(u.role).label}</option>)}</optgroup>}
              {!!externos.length && <optgroup label="Externos con enlace en este proyecto">{externos.map(a => <option key={a.id} value={`x:${a.id}`}>{a.nombre}{a.empresa ? ` · ${a.empresa}` : ""}</option>)}</optgroup>}
              <option value="otra">Otra persona, por su nombre…</option>
            </select></label>
          <label style={{ width: 170 }}><span style={etiqueta}>¿Para cuándo?</span>
            <input type="date" aria-label="Para cuándo se necesita la respuesta" value={b.fecha} onChange={e => poner({ fecha: e.target.value, fechaTocada: !!e.target.value && e.target.value !== propuesta })} style={inputStyle} /></label>
        </div>
        {b.para === "otra" && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 9 }}>
            <input aria-label="Nombre de a quién se le pregunta" value={b.paraNombre} maxLength={200} placeholder="Nombre" onChange={e => poner({ paraNombre: e.target.value })} style={{ ...inputStyle, flex: "1 1 160px" }} />
            <input aria-label="Empresa de a quién se le pregunta" value={b.paraEmpresa} maxLength={200} placeholder="Empresa (opcional)" onChange={e => poner({ paraEmpresa: e.target.value })} style={{ ...inputStyle, flex: "1 1 160px" }} />
          </div>
        )}
        <div style={{ fontSize: 11, color: colors.muted, margin: "-4px 0 9px", lineHeight: 1.5 }}>
          {b.para === "otra" || b.para.startsWith("x:")
            ? "A un externo se le pregunta por donde siempre —WhatsApp, correo, en obra—; acá queda la pregunta, y su respuesta la anota alguien del equipo cuando llega."
            : "Del equipo aparece quien tiene prendido el CDE: es quien puede entrar a responder."}
          {" "}{b.fecha === propuesta ? `La fecha propuesta es a ${DIAS_PARA_RESPONDER} días hábiles: ${fechaCorta(propuesta, hoy)}. Se puede cambiar.` : ""}
        </div>

        <span style={etiqueta}>Fotos o archivos <span style={{ fontWeight: 400, color: colors.muted }}>(si aplica; hasta {TOPE_DE_ARCHIVO_MB} MB cada uno)</span></span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 9 }}>
          <input ref={elegirArchivos} type="file" multiple aria-label="Fotos o archivos de la pregunta" style={{ display: "none" }}
            onChange={e => { sumarArchivos([...e.target.files]); e.target.value = ""; }} />
          <Button variant="outline" size="sm" disabled={ocupado} onClick={() => elegirArchivos.current?.click()}><Paperclip size={12} /> Agregar</Button>
          {archivos.map((f, i) => (
            <span key={`${f.name}-${i}`} className="archivo-elegido" style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, color: colors.inkSoft, background: colors.neutralSoft, borderRadius: 14, padding: "3px 6px 3px 10px", maxWidth: "100%" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 190 }}>{f.name}</span>
              <button type="button" aria-label={`Quitar ${f.name}`} disabled={ocupado} onClick={() => setArchivos(a => a.filter((_, j) => j !== i))}
                style={{ background: "none", border: "none", cursor: "pointer", padding: 2, display: "flex", color: colors.muted }}><X size={12} /></button>
            </span>
          ))}
          {!!archivos.length && <span style={{ fontSize: 11, color: colors.muted, flexBasis: "100%" }}>Se suben al enviar. Si cerrás antes, hay que elegirlos de nuevo.</span>}
        </div>

        {!!correo && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, marginBottom: 9, cursor: "pointer" }}>
            <input type="checkbox" aria-label="Avisarle por correo" checked={b.avisar} onChange={e => poner({ avisar: e.target.checked })} />
            Avisarle por correo a {aQuien.nombre}
          </label>
        )}

        {avisos.map(a => <div key={a} role="note" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 7, padding: "6px 9px", marginBottom: 7, lineHeight: 1.5 }}>{a}</div>)}
        {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.danger, marginBottom: 8, lineHeight: 1.5 }}>{aviso}</div>}
        {falta && hayBorrador(b) && <div role="status" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{falta}</div>}

        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="primary" size="md" disabled={ocupado || !!falta} onClick={enviar}><Send size={13} /> {ocupado ? "Enviando…" : "Enviar la consulta"}</Button>
          <span style={{ fontSize: 11, color: colors.muted, lineHeight: 1.4, flex: "1 1 220px" }}>Una vez enviada no se corrige: si salió mal, se anula y se hace otra.</span>
        </div>
      </div>

      {costado === "documento" && (
        <div className="presupuesto-al-costado" style={alCostado}>
          <PanelDeDocumentos documentos={documentos} disciplinas={datos?.disciplinas || []} busca={buscaDocumento} onBusca={setBuscaDocumento}
            elegido={b.documentoId} onElegir={d => { poner({ documentoId: String(d.id) }); setCostado(null); }} onCerrar={() => setCostado(null)} />
        </div>
      )}
      {costado === "rubro" && (
        <div className="presupuesto-al-costado" style={alCostado}>
          <Suspense fallback={<div style={{ fontSize: 12, color: colors.muted, padding: 12 }}>Cargando el presupuesto…</div>}>
            <Presupuesto rubros={rubros} busca={buscaRubro} onBusca={setBuscaRubro} sinPrecios
              eligiendo={{ texto: "Elegí el rubro sobre el que es la consulta" }} elegido={b.rubroId ? `rubro:${b.rubroId}` : null}
              onElegir={r => { poner({ rubroId: String(r.id) }); setCostado(null); }} onCerrar={() => setCostado(null)} />
          </Suspense>
        </div>
      )}
    </div>
  );
}

/**
 * Un renglón de «¿sobre qué es?»: lo elegido, con «cambiar» y «quitar», o el
 * botón para elegir. Sin `onElegir` no se cambia desde acá: solo se quita.
 */
function Renglon({ titulo, articulo = "el", vacio, elegido, pedir, abierto, onElegir, onQuitar }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 10px", flexWrap: "wrap" }}>
      <span style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, width: 78 }}>{titulo.toUpperCase()}</span>
      {elegido ? (
        <>
          <span style={{ flex: "1 1 200px", minWidth: 0, fontSize: 12.5, color: colors.ink, lineHeight: 1.4, overflowWrap: "anywhere" }}>{elegido}</span>
          {onElegir && <button type="button" style={enlace} aria-label={`Cambiar ${articulo} ${titulo.toLowerCase()}`} onClick={onElegir}>{abierto ? "cerrar" : "cambiar"}</button>}
          <button type="button" style={{ ...enlace, color: colors.muted }} aria-label={`Quitar ${articulo} ${titulo.toLowerCase()}`} onClick={onQuitar}>quitar</button>
        </>
      ) : vacio ? (
        <span style={{ flex: 1, fontSize: 12, color: colors.muted }}>{vacio}</span>
      ) : (
        <button type="button" style={enlace} onClick={onElegir}>{abierto ? "Cerrar la lista" : pedir}</button>
      )}
    </div>
  );
}

/**
 * Los documentos del proyecto, al costado, para elegir sobre cuál es la
 * consulta. Hecho como el panel del presupuesto: con buscador y agrupado, y
 * no una lista desplegable de doscientos planos.
 */
function PanelDeDocumentos({ documentos, disciplinas, busca, onBusca, elegido, onElegir, onCerrar }) {
  const palabras = pelado(busca).split(" ").filter(Boolean);
  const dicen = palabras.length ? documentos.filter(d => { const donde = pelado(`${d.codigo} ${d.titulo}`); return palabras.every(p => donde.includes(p)); }) : documentos;
  const grupos = porDisciplina(dicen, disciplinas);
  return (
    <div className="panel-de-documentos" style={{ width: 320, maxWidth: "100%", flexShrink: 0, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, background: colors.surface,
      alignSelf: "stretch", display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 0, fontFamily: colors.font }}>
      <div style={{ padding: "9px 11px", borderBottom: `1px solid ${colors.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, flex: 1 }}>LOS DOCUMENTOS · {documentos.length}</span>
          <button type="button" onClick={onCerrar} style={{ ...enlace, fontSize: 11, fontWeight: 400 }}>ocultar</button>
        </div>
        <div style={{ fontSize: 11, color: colors.brand, fontWeight: 600, marginTop: 4, lineHeight: 1.4 }}>Elegí el documento sobre el que es la consulta</div>
        <input aria-label="Buscar un documento" value={busca} onChange={e => onBusca(e.target.value)} placeholder="Buscar por código o título…"
          style={{ width: "100%", marginTop: 5, padding: "5px 8px", fontSize: 11.5, fontFamily: colors.font, border: `1px solid ${colors.border}`, borderRadius: colors.radiusSm, outline: "none" }} />
      </div>
      <div style={{ overflowY: "auto", padding: "4px 0" }}>
        {!dicen.length && <div style={{ padding: "10px 11px", fontSize: 11, color: colors.muted }}>Ningún documento dice eso.</div>}
        {grupos.map(g => (
          <div key={g.disciplina?.id || "sin"}>
            <div style={{ padding: "5px 11px 2px", fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, background: colors.bg }}>
              {g.disciplina ? `${g.disciplina.codigo} · ${String(g.disciplina.nombre || "").toUpperCase()}` : "SIN DISCIPLINA"}
            </div>
            {g.documentos.map(d => (
              <div key={d.id} className="documento-del-panel" role="button" tabIndex={0} onClick={() => onElegir(d)}
                onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onElegir(d); } }}
                style={{ padding: "5px 11px", fontSize: 11.5, lineHeight: 1.45, color: colors.inkSoft, cursor: "pointer", borderBottom: `1px solid ${colors.neutralSoft}`,
                  ...(String(d.id) === String(elegido) ? { background: colors.brandSoft, boxShadow: `inset 3px 0 0 ${colors.brand}` } : {}) }}>
                <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
                  <b style={{ color: colors.brand, fontSize: 11, whiteSpace: "nowrap" }}>{d.codigo}</b>
                  <span style={{ flex: 1, minWidth: 0 }}>{d.titulo}</span>
                  {d.revision && <span style={{ fontSize: 10.5, color: colors.muted, whiteSpace: "nowrap" }}>rev. {d.revision}</span>}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
