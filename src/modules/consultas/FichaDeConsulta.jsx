import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { ChevronLeft, FileDown, Paperclip, Check, RotateCcw, ExternalLink, X } from "lucide-react";
import { loadFromStorage, saveToStorage } from "../../lib/storage";
import { abrirArchivo } from "../../lib/archivos";
import { rolInfo } from "../../lib/roles";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso } from "../documentos/reglas";
import { estadoDice, hoyEn, fechaCorta, fechaYHora, plazoDe, comoLlegoLaRespuesta, laTieneDice, sobreQue, hiloDe, archivosDeLaPregunta, movimientoDice, quePuedeHacer,
  SI_NO, costoDice, plazoDice, hayImpactoAnotado, impactoDeConsulta, impactoParaGuardar, cambioElImpacto, MEDIOS, LO_ESCRITO_VACIO, claveDeLoEscrito, loEscritoLimpio,
  seAnotaDeOtro, alEmpezarADecir, porQueNoSeDice, paraDecir, aQuienDe, esFecha, porQueNoSube, esImagen } from "./reglas";
import { cargarConsulta, externosDe, aclarar, responder, volverAPreguntar, cerrar, reabrir, anular, cambiarFecha, cambiarResponsable, anotarImpacto, adjuntarVarios, enlacesDeArchivos } from "./datos";

// La observación de la que salió, con sus fotos: se carga solo si salió de una.
const DeLaObservacion = lazy(() => import("./DeLaObservacion"));

// UNA CONSULTA, ENTERA: la pregunta, lo que se dijo después, la respuesta
// oficial y lo que cambia con ella.
//
// SI SALIÓ DE UNA OBSERVACIÓN (Hernán, 14/12/2026, «La A»), la muestra: su
// estado de hoy y las fotos de cómo estaba, y lleva a ella. Eso lo ve quien ve
// Observaciones (`onVerObservacion`); a los demás les dice solo de cuál salió.
//
// LA RESPUESTA OFICIAL NO SE CORRIGE NI SE BORRA (Hernán, 12/12/2026): si
// cambia, se da otra, y la anterior queda a la vista como «Respuesta
// anterior». Lo mismo la pregunta: lo que falte se agrega como aclaración.
//
// QUIÉN RESPONDE. A quien se le preguntó, si es del equipo, escribe acá. Si la
// respuesta llegó por otro lado —WhatsApp, teléfono, en obra—, la anota
// cualquiera del proyecto, y queda quién la dio, por dónde y quién la anotó.
//
// EL IMPACTO LO ANOTA EL EQUIPO al leer la respuesta: ¿cambia el costo?,
// ¿cambia el plazo? Es una estimación escrita por una persona; acá no se
// calcula nada. SE GUARDA SOLO, al tocarlo.
//
// Lo que se está escribiendo —una respuesta, una aclaración— queda en este
// aparato hasta que se envía: cerrar la consulta no lo borra.

const titulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };
const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };
const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 10 };
const COLOR_DEL_ESTADO = { abierta: colors.warning, respondida: colors.brand, cerrada: colors.success, anulada: colors.muted };
const COLOR_DEL_MENSAJE = { pide_aclaracion: colors.warning, aclaracion: colors.inkSoft, respuesta: colors.success, repregunta: colors.brand };
const diaDe = (momento, hoy) => (momento ? fechaCorta(hoyEn(new Date(momento)), hoy) : "");

// Cómo se llama cada cosa que se puede decir, según si es propia o se anota lo que dijo otro.
const DECIR = {
  responder:  { propio: ["Tu respuesta", "Responder"], deOtro: ["La respuesta que llegó", "Registrar la respuesta"], nota: "La respuesta no se corrige: si cambia, se da otra y esta queda a la vista." },
  pedir:      { propio: ["¿Qué hay que aclarar antes de responder?", "Pedir la aclaración"], deOtro: ["El pedido de aclaración que llegó", "Registrar el pedido"], nota: "Mientras no se aclare, la consulta la tiene quien preguntó." },
  aclarar:    { propio: ["La aclaración", "Enviar la aclaración"], nota: "Se suma a la pregunta, que queda como se envió." },
  repregunta: { propio: ["¿Qué quedó sin responder?", "Volver a preguntar"], nota: "La consulta vuelve a quedar abierta, con fecha nueva. La respuesta de antes queda a la vista." },
};

export default function FichaDeConsulta({ consultaId, proyectos = [], usuarios = [], quien, nivelDe = () => null, onVolver, onCambio, onVerDocumento,
  onVerObservacion, entraAObservaciones = () => true }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [enlaces, setEnlaces] = useState({});
  const [escrito, setEscrito] = useState(() => loEscritoLimpio(loadFromStorage(claveDeLoEscrito(consultaId, quien.id), null)));
  const [adjuntos, setAdjuntos] = useState([]);
  const [impacto, setImpacto] = useState(null);
  const [guardado, setGuardado] = useState("");
  // null | "anular" | "reabrir" | "fecha" | "responsable": lo que se está cambiando.
  const [panel, setPanel] = useState(null);
  const [motivo, setMotivo] = useState("");
  const [fechaNueva, setFechaNueva] = useState("");
  const [otro, setOtro] = useState({ para: "", paraNombre: "", paraEmpresa: "" });
  const [externos, setExternos] = useState([]);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const alDia = useRef(null);
  const reloj = useRef(null);
  const pendiente = useRef(null);
  const cola = useRef(Promise.resolve());
  const elegirArchivos = useRef(null);
  const elegirAdjuntos = useRef(null);
  const destino = useRef(null);

  const cargar = useCallback(async () => {
    const r = await cargarConsulta(consultaId);
    if (r.error) { setError(r.error); return null; }
    alDia.current = r.consulta;
    setDatos(r); setError("");
    setImpacto(i => i || impactoDeConsulta(r.consulta));
    // Las fotos se ven en chico. Las HEIC del iPhone no: fuera de Safari no se dibujan, y van por su nombre.
    enlacesDeArchivos(r.archivos.filter(a => esImagen(a) && !/\.hei[cf]$/i.test(a.nombre || ""))).then(setEnlaces).catch(() => {});
    return r;
  }, [consultaId]);
  useEffect(() => { cargar(); }, [cargar]);

  // Lo que se está escribiendo queda en el aparato en cada cambio.
  useEffect(() => {
    const clave = claveDeLoEscrito(consultaId, quien.id);
    if (escrito.modo && escrito.texto.trim()) saveToStorage(clave, escrito);
    else try { localStorage.removeItem(clave); } catch { /* sin lugar donde guardar: se sigue igual */ }
  }, [escrito, consultaId, quien.id]);

  // ── El impacto se guarda solo ──
  const guardarImpacto = useCallback(f => {
    pendiente.current = null;
    clearTimeout(reloj.current);
    cola.current = cola.current.then(async () => {
      const c = alDia.current;
      if (!c || !cambioElImpacto(c, f)) return;
      setGuardado("Guardando…");
      const r = await anotarImpacto(c, impactoParaGuardar(f), quien);
      if (r.error) { setGuardado(r.error); return; }
      alDia.current = r.consulta;
      setDatos(d => (d ? { ...d, consulta: r.consulta } : d));
      setGuardado("Guardado");
      const fresca = await cargarConsulta(c.id);
      if (!fresca.error) setDatos(d => (d ? { ...d, movimientos: fresca.movimientos } : d));
      onCambio?.();
    });
  }, [quien, onCambio]);
  // Al tocar un botón se guarda ya; al escribir, cuando se deja de escribir.
  const tocarImpacto = cambio => { const f = { ...impacto, ...cambio }; setImpacto(f); guardarImpacto(f); };
  const escribirImpacto = cambio => {
    const f = { ...impacto, ...cambio };
    setImpacto(f); setGuardado("");
    pendiente.current = f;
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => guardarImpacto(f), 900);
  };
  const soltarImpacto = () => { if (pendiente.current) guardarImpacto(pendiente.current); };
  // Al salir de la consulta, lo que quedó a medio escribir del impacto se guarda igual.
  useEffect(() => () => { if (pendiente.current) guardarImpacto(pendiente.current); }, [guardarImpacto]);

  if (error) {
    return (
      <div style={{ ...caja, fontFamily: colors.font }}>
        <button type="button" style={enlace} onClick={onVolver}><ChevronLeft size={13} style={{ verticalAlign: -2 }} /> Consultas</button>
        <div role="alert" style={{ fontSize: 13, color: colors.warning, marginTop: 10 }}>{error}</div>
      </div>
    );
  }
  if (!datos) return <div style={{ color: colors.muted, fontSize: 13, padding: "30px 0", textAlign: "center", fontFamily: colors.font }}>Cargando…</div>;

  const { consulta: c, mensajes, archivos, movimientos } = datos;
  const hoy = hoyEn();
  const proyecto = proyectos.find(p => String(p.id) === String(c.lead_id)) || null;
  const nivel = nivelDe(c.lead_id);
  const puede = quePuedeHacer(c, { usuarioId: quien.id, nivel });
  const plazo = plazoDe(c, hoy);
  const llego = comoLlegoLaRespuesta(c);
  const tiene = laTieneDice(c, quien.id);
  const de = sobreQue(c);
  const hilo = hiloDe(c, mensajes, archivos);
  const deLaPregunta = archivosDeLaPregunta(archivos);
  const deOtro = seAnotaDeOtro(escrito.modo, c, quien.id);
  const falta = escrito.modo ? porQueNoSeDice(escrito, { consulta: c, usuarioId: quien.id }) : "";
  const nombres = escrito.modo ? (deOtro && DECIR[escrito.modo].deOtro) || DECIR[escrito.modo].propio : ["", ""];
  // A quién se le puede pasar: del equipo y de los externos con enlace. Ni quien
  // preguntó (nadie se pregunta a sí mismo) ni quien ya la tiene. Quien edita el
  // proyecto sí puede quedársela: «la respondo yo».
  const equipo = usuarios.filter(u => String(u.id) !== String(c.creado_por) && String(u.id) !== String(c.responsable_id));
  const vigentes = externos.filter(a => estadoDelAcceso(a, hoy).vale && String(a.id) !== String(c.acceso_id));
  const aQuien = aQuienDe(otro, { usuarios: equipo, accesos: vigentes });
  const fechaDeAntes = String(c.fecha_limite).slice(0, 10);
  const aGuardar = impacto ? impactoParaGuardar(impacto) : null;

  const empezar = modo => { setAviso(""); setPanel(null); setEscrito(e => ({ ...alEmpezarADecir(modo, c, quien.id, hoy), texto: e.texto })); };
  const abrirPanel = cual => { setAviso(""); setMotivo(""); setPanel(p => (p === cual ? null : cual)); };

  async function hacer(accion) {
    if (ocupado) return null;
    setOcupado(true); setAviso("");
    const r = await accion();
    setOcupado(false);
    if (r?.error) { setAviso(r.error); return null; }
    setPanel(null); setMotivo("");
    await cargar(); onCambio?.();
    return r;
  }

  async function decir() {
    if (ocupado || falta) return;
    setOcupado(true); setAviso("");
    const d = paraDecir(escrito, { consulta: c, usuarioId: quien.id });
    const comun = { consulta: c, texto: d.texto, quien };
    const r = escrito.modo === "responder" ? await responder({ ...comun, deNombre: d.deNombre, deEmpresa: d.deEmpresa, porDonde: d.porDonde })
      : escrito.modo === "pedir" ? await aclarar({ ...comun, pide: true, deNombre: d.deNombre, deEmpresa: d.deEmpresa, porDonde: d.porDonde })
      : escrito.modo === "aclarar" ? await aclarar({ ...comun, pide: false })
      : await volverAPreguntar({ ...comun, fecha: d.fecha });
    if (r.error) { setOcupado(false); setAviso(r.error); return; }
    let nota = "";
    if (adjuntos.length) {
      const s = await adjuntarVarios(c, adjuntos, { mensajeId: r.mensaje.id, quien });
      if (s.fallas.length) nota = `${s.fallas.join(" ")} Se puede volver a subir desde el mensaje.`;
    }
    setEscrito({ ...LO_ESCRITO_VACIO }); setAdjuntos([]);
    setOcupado(false); setAviso(nota);
    await cargar(); onCambio?.();
  }

  function descartar() {
    if (escrito.texto.trim() && !window.confirm("¿Descartar lo escrito? No se puede recuperar.")) return;
    setEscrito({ ...LO_ESCRITO_VACIO }); setAdjuntos([]); setAviso("");
  }

  // Archivos que se suman a algo ya enviado: a la pregunta, o a un mensaje.
  const pedirArchivos = mensajeId => { destino.current = mensajeId; elegirArchivos.current?.click(); };
  async function subir(lista) {
    const buenos = [], rechazos = [];
    for (const f of lista) { const no = porQueNoSube(f); if (no) rechazos.push(no); else buenos.push(f); }
    if (!buenos.length) { setAviso(rechazos.join(" ")); return; }
    setOcupado(true); setAviso("");
    const s = await adjuntarVarios(c, buenos, { mensajeId: destino.current, quien });
    setOcupado(false);
    setAviso([...rechazos, ...s.fallas].join(" "));
    await cargar(); onCambio?.();
  }
  function sumarAdjuntos(lista) {
    const buenos = [], rechazos = [];
    for (const f of lista) { const no = porQueNoSube(f); if (no) rechazos.push(no); else buenos.push(f); }
    if (buenos.length) setAdjuntos(a => [...a, ...buenos]);
    setAviso(rechazos.join(" "));
  }

  async function constancia() {
    setAviso("");
    try {
      const { bajarConstanciaDeConsulta } = await import("./constanciaPdf");
      await bajarConstanciaDeConsulta({ consulta: c, mensajes, archivos, proyecto: proyecto?.nombre || "" });
    } catch { setAviso("No se pudo armar la constancia. Probá de nuevo."); }
  }

  async function abrirResponsable() {
    abrirPanel("responsable");
    setOtro({ para: "", paraNombre: "", paraEmpresa: "" });
    setExternos(await externosDe(c.lead_id));
  }

  const dato = (nombre, valor, abajo, extra) => (
    <div style={{ flex: "1 1 150px", minWidth: 0, background: colors.bg, borderRadius: 8, padding: "8px 10px" }}>
      <div style={titulo}>{nombre}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, marginTop: 2, lineHeight: 1.35 }}>{valor}</div>
      {abajo && <div style={{ fontSize: 11, marginTop: 1, lineHeight: 1.4, color: colors.muted }}>{abajo}</div>}
      {extra}
    </div>
  );

  return (
    <div className="ficha-de-consulta" style={{ fontFamily: colors.font }}>
      <input ref={elegirArchivos} type="file" multiple aria-label="Archivos para sumar" style={{ display: "none" }} onChange={e => { subir([...e.target.files]); e.target.value = ""; }} />

      <div style={caja}>
        <button type="button" style={enlace} onClick={onVolver}><ChevronLeft size={13} style={{ verticalAlign: -2 }} /> Consultas</button>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 9 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: colors.brand }}>{c.codigo}</span>
          <Badge color={COLOR_DEL_ESTADO[c.estado] || colors.muted}>{estadoDice(c.estado).toUpperCase()}</Badge>
          {proyecto && <span style={{ fontSize: 12, color: colors.muted }}>{proyecto.nombre}</span>}
        </div>
        <div style={{ fontSize: 18, fontWeight: 700, color: colors.ink, lineHeight: 1.3, margin: "4px 0 10px" }}>{c.asunto}</div>

        {tiene.nombre && (
          <div className="quien-la-tiene" role="status" style={{ fontSize: 12.5, lineHeight: 1.45, borderRadius: 8, padding: "7px 10px", marginBottom: 10,
            background: tiene.yo ? colors.brandSoft : colors.bg, color: tiene.yo ? colors.brand : colors.inkSoft }}>
            {tiene.yo ? <><b>Te toca a vos:</b> {tiene.nota}.</> : <>La tiene <b>{tiene.nombre}</b>{tiene.nota ? `: ${tiene.nota}` : ""}.</>}
          </div>
        )}
        {c.estado === "anulada" && (
          <div role="status" style={{ fontSize: 12.5, lineHeight: 1.45, borderRadius: 8, padding: "7px 10px", marginBottom: 10, background: colors.neutralSoft, color: colors.inkSoft }}>
            <b>Anulada</b> por {c.anulada_nombre || "—"} el {fechaYHora(c.anulada_at)}: {c.anulada_motivo}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {dato("PREGUNTÓ", c.creado_nombre || "—", diaDe(c.created_at, hoy))}
          {dato("A QUIÉN", c.responsable_nombre, c.responsable_id ? rolInfo(usuarios.find(u => String(u.id) === String(c.responsable_id))?.role).label : ["externo", c.responsable_empresa].filter(Boolean).join(" · "),
            puede.cambiarResponsable && <button type="button" style={{ ...enlace, fontSize: 11, marginTop: 3 }} onClick={abrirResponsable}>cambiar</button>)}
          {dato("PARA CUÁNDO", fechaCorta(c.fecha_limite, hoy),
            c.estado === "abierta" && plazo.tono ? <span style={{ color: plazo.tono === "vencida" ? colors.danger : colors.warning, fontWeight: 700 }}>{plazo.dice}</span> : c.estado === "abierta" && plazo.dias != null ? `en ${plazo.dias} días` : "",
            puede.cambiarFecha && <button type="button" style={{ ...enlace, fontSize: 11, marginTop: 3 }} onClick={() => { setFechaNueva(fechaDeAntes); abrirPanel("fecha"); }}>cambiar</button>)}
          {dato("RESPUESTA", llego ? diaDe(c.respondida_at, hoy) : c.estado === "abierta" ? "Todavía no" : "—",
            llego ? <span style={{ color: llego.tarde ? colors.warning : colors.success, fontWeight: 700 }}>{llego.dice}</span> : "")}
        </div>

        {panel === "fecha" && (
          <div className="cambiar-fecha" style={{ marginTop: 10, background: colors.bg, borderRadius: 8, padding: 10 }}>
            <span style={etiqueta}>¿Para cuándo se necesita la respuesta?</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <input type="date" aria-label="Fecha nueva" value={fechaNueva} disabled={ocupado} onChange={e => setFechaNueva(e.target.value)} style={{ ...inputStyle, width: 180, background: "#fff" }} />
              <Button variant="primary" size="md" disabled={ocupado || !esFecha(fechaNueva) || fechaNueva === fechaDeAntes} onClick={() => hacer(() => cambiarFecha(c, fechaNueva, quien))}>Cambiar la fecha</Button>
              <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>Dejarla como está</Button>
            </div>
          </div>
        )}
        {panel === "responsable" && (
          <div className="cambiar-responsable" style={{ marginTop: 10, background: colors.bg, borderRadius: 8, padding: 10 }}>
            <span style={etiqueta}>¿A quién se le pregunta ahora?</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <select aria-label="A quién se le pregunta ahora" value={otro.para} onChange={e => setOtro(o => ({ ...o, para: e.target.value }))} style={{ ...inputStyle, flex: "1 1 220px", background: "#fff" }}>
                <option value="">Elegí…</option>
                {!!equipo.length && <optgroup label="Del equipo">{equipo.map(u => <option key={u.id} value={`u:${u.id}`}>{u.name} · {rolInfo(u.role).label}</option>)}</optgroup>}
                {!!vigentes.length && <optgroup label="Externos con enlace en este proyecto">{vigentes.map(a => <option key={a.id} value={`x:${a.id}`}>{a.nombre}{a.empresa ? ` · ${a.empresa}` : ""}</option>)}</optgroup>}
                <option value="otra">Otra persona, por su nombre…</option>
              </select>
              {otro.para === "otra" && (
                <>
                  <input aria-label="Nombre" value={otro.paraNombre} maxLength={200} placeholder="Nombre" onChange={e => setOtro(o => ({ ...o, paraNombre: e.target.value }))} style={{ ...inputStyle, flex: "1 1 150px", background: "#fff" }} />
                  <input aria-label="Empresa" value={otro.paraEmpresa} maxLength={200} placeholder="Empresa (opcional)" onChange={e => setOtro(o => ({ ...o, paraEmpresa: e.target.value }))} style={{ ...inputStyle, flex: "1 1 150px", background: "#fff" }} />
                </>
              )}
              <Button variant="primary" size="md" disabled={ocupado || !aQuien.nombre} onClick={() => hacer(() => cambiarResponsable(c, aQuien, quien))}>Cambiar</Button>
              <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>No cambiar</Button>
            </div>
          </div>
        )}
      </div>

      {/* ── La pregunta ── */}
      <div style={caja}>
        <div style={titulo}>LA PREGUNTA</div>
        <div className="la-pregunta" style={{ fontSize: 13.5, color: colors.ink, lineHeight: 1.55, whiteSpace: "pre-wrap", margin: "5px 0 9px", overflowWrap: "anywhere" }}>{c.pregunta}</div>
        {(de.documento || de.rubro) && (
          <div style={{ background: colors.bg, borderRadius: 8, padding: "7px 10px", marginBottom: 9, fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
            {de.documento && (
              <div><span style={{ ...titulo, marginRight: 7 }}>SOBRE EL DOCUMENTO</span>{de.documento}
                {c.documento_id && nivel && onVerDocumento && <> <button type="button" style={enlace} onClick={() => onVerDocumento({ leadId: c.lead_id, documentoId: c.documento_id })}>Ver el documento <ExternalLink size={11} style={{ verticalAlign: -1 }} /></button></>}
              </div>
            )}
            {de.rubro && <div><span style={{ ...titulo, marginRight: 7 }}>RUBRO</span>{de.rubro}</div>}
          </div>
        )}
        {de.observacion && (c.observacion_id && onVerObservacion ? (
          <Suspense fallback={null}>
            <DeLaObservacion consulta={c} onVer={entraAObservaciones(c.lead_id) ? () => onVerObservacion({ leadId: c.lead_id, observacionId: c.observacion_id }) : undefined} />
          </Suspense>
        ) : (
          <div className="de-la-observacion" style={{ background: colors.bg, borderRadius: 8, padding: "7px 10px", marginBottom: 9, fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
            <span style={{ ...titulo, marginRight: 7 }}>SALIÓ DE LA OBSERVACIÓN</span>{de.observacion}
            {!c.observacion_id && <span style={{ color: colors.muted }}> · esa observación ya no está en la lista</span>}
          </div>
        ))}
        <Archivos lista={deLaPregunta} enlaces={enlaces} />
        {puede.adjuntarALaPregunta && <button type="button" style={{ ...enlace, marginTop: deLaPregunta.length ? 7 : 0 }} disabled={ocupado} onClick={() => pedirArchivos(null)}><Paperclip size={11} style={{ verticalAlign: -1 }} /> Agregar fotos o archivos a la pregunta</button>}
      </div>

      {/* ── Lo que se dijo después ── */}
      {hilo.map(m => (
        <div key={m.id} className={`mensaje mensaje-${m.tipo}${m.vigente ? " respuesta-oficial" : ""}`}
          style={{ ...caja, ...(m.vigente ? { border: `1.5px solid ${colors.successBorder}`, background: colors.successSoft } : {}), ...(m.tipo === "respuesta" && !m.vigente ? { opacity: 0.8 } : {}) }}>
          <div style={{ ...titulo, color: m.tipo === "respuesta" && !m.vigente ? colors.muted : COLOR_DEL_MENSAJE[m.tipo] || colors.muted }}>
            {m.titulo.toUpperCase()} · {fechaYHora(m.created_at)}{m.tipo === "respuesta" && !m.vigente ? " · YA NO ESTÁ EN VIGENCIA" : ""}
          </div>
          <div style={{ fontSize: 13.5, color: colors.ink, lineHeight: 1.55, whiteSpace: "pre-wrap", margin: "5px 0 7px", overflowWrap: "anywhere" }}>{m.texto}</div>
          <Archivos lista={m.archivos} enlaces={enlaces} />
          <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 6, lineHeight: 1.5 }}>
            <span className="firma" style={{ fontWeight: 600 }}>{m.firma}</span>
            {/* Lo anotado por uno mismo admite un archivo más (la captura que faltó), salvo una respuesta que ya no vale. */}
            {String(m.anotado_por) === String(quien.id) && (c.estado === "abierta" || c.estado === "respondida") && !(m.tipo === "respuesta" && !m.vigente) && (
              <> · <button type="button" style={enlace} disabled={ocupado} onClick={() => pedirArchivos(m.id)}><Paperclip size={11} style={{ verticalAlign: -1 }} /> Agregar un archivo</button></>
            )}
            {m.vigente && <div style={{ color: colors.muted }}>No se corrige: si cambia, se da otra y esta queda a la vista.</div>}
          </div>
        </div>
      ))}

      {/* ── Lo que cambia con la respuesta ── */}
      {(c.estado === "respondida" || c.estado === "cerrada") && impacto && (
        <div className="impacto" style={caja}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <span style={titulo}>CON ESTA RESPUESTA</span>
            <span style={{ fontSize: 11, color: colors.muted }}>lo anota el equipo; es una estimación</span>
            <span role="status" style={{ marginLeft: "auto", fontSize: 11, color: guardado && !/^Guard/.test(guardado) ? colors.danger : colors.muted }}>{guardado}</span>
          </div>
          {puede.impacto ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, width: 132 }}>¿Cambia el costo?</span>
                <Opciones nombre="¿Cambia el costo?" valor={impacto.costo} opciones={Object.entries(SI_NO)} onElegir={v => tocarImpacto({ costo: v })} />
                {impacto.costo === "si" && (
                  <>
                    <Opciones nombre="El costo sube o baja" valor={impacto.sube ? "sube" : "baja"} opciones={[["sube", "Sube"], ["baja", "Baja"]]} onElegir={v => tocarImpacto({ sube: v === "sube" })} />
                    <span style={{ fontSize: 12.5, color: colors.inkSoft }}>$</span>
                    <input aria-label="Monto estimado" inputMode="decimal" value={impacto.monto} placeholder="¿cuánto?" onChange={e => escribirImpacto({ monto: e.target.value })} onBlur={soltarImpacto}
                      style={{ ...inputStyle, width: 110, padding: "6px 9px" }} />
                    <span className="se-entendio" style={{ fontSize: 11.5, color: aGuardar.monto == null ? colors.warning : colors.inkSoft }}>{aGuardar.monto == null ? "falta estimar cuánto" : costoDice("si", aGuardar.monto)}</span>
                  </>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, width: 132 }}>¿Cambia el plazo?</span>
                <Opciones nombre="¿Cambia el plazo?" valor={impacto.plazo} opciones={Object.entries(SI_NO)} onElegir={v => tocarImpacto({ plazo: v })} />
                {impacto.plazo === "si" && (
                  <>
                    <Opciones nombre="El plazo suma o resta" valor={impacto.suma ? "suma" : "resta"} opciones={[["suma", "Suma"], ["resta", "Resta"]]} onElegir={v => tocarImpacto({ suma: v === "suma" })} />
                    <input aria-label="Días estimados" inputMode="numeric" value={impacto.dias} placeholder="¿cuántos?" onChange={e => escribirImpacto({ dias: e.target.value })} onBlur={soltarImpacto}
                      style={{ ...inputStyle, width: 90, padding: "6px 9px" }} />
                    <span className="se-entendio" style={{ fontSize: 11.5, color: aGuardar.dias == null ? colors.warning : colors.inkSoft }}>{aGuardar.dias == null ? "faltan los días" : plazoDice("si", aGuardar.dias)}</span>
                  </>
                )}
              </div>
              <input aria-label="Nota del impacto" value={impacto.nota} maxLength={1000} placeholder="Nota (si aplica): de dónde sale la estimación" onChange={e => escribirImpacto({ nota: e.target.value })} onBlur={soltarImpacto} style={inputStyle} />
            </>
          ) : (
            <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.6 }}>
              <div><b>¿Cambia el costo?</b> {costoDice(c.costo, c.costo_monto)}</div>
              <div><b>¿Cambia el plazo?</b> {plazoDice(c.plazo, c.plazo_dias)}</div>
              {c.impacto_nota && <div style={{ color: colors.inkSoft }}>{c.impacto_nota}</div>}
            </div>
          )}
          {hayImpactoAnotado(c) && c.impacto_nombre && <div style={{ fontSize: 11, color: colors.muted, marginTop: 7 }}>Lo anotó {c.impacto_nombre} · {fechaYHora(c.impacto_at)}</div>}
        </div>
      )}

      {/* ── Lo que se puede hacer ── */}
      <div className="acciones" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        {c.estado === "abierta" && puede.aclarar && c.aclaracion_pendiente && <Button variant="primary" size="md" disabled={ocupado} onClick={() => empezar("aclarar")}>Aclarar</Button>}
        {c.estado === "abierta" && puede.responder && (
          <Button variant={c.aclaracion_pendiente ? "outline" : "primary"} size="md" disabled={ocupado} onClick={() => empezar("responder")}>{puede.soyResponsable ? "Responder" : "Anotar la respuesta que llegó"}</Button>
        )}
        {c.estado === "abierta" && puede.pedirAclaracion && !c.aclaracion_pendiente && (
          <Button variant="outline" size="md" disabled={ocupado} onClick={() => empezar("pedir")}>{puede.soyResponsable ? "Pedir una aclaración" : "Anotar un pedido de aclaración"}</Button>
        )}
        {c.estado === "abierta" && puede.aclarar && !c.aclaracion_pendiente && <Button variant="outline" size="md" disabled={ocupado} onClick={() => empezar("aclarar")}>Agregar una aclaración</Button>}
        {puede.cerrar && <Button variant="primary" size="md" disabled={ocupado} onClick={() => hacer(() => cerrar(c, quien))}><Check size={13} /> Cerrar la consulta</Button>}
        {puede.volverAPreguntar && <Button variant="outline" size="md" disabled={ocupado} onClick={() => empezar("repregunta")}><RotateCcw size={13} /> Volver a preguntar</Button>}
        {c.estado === "respondida" && puede.responder && <Button variant="outline" size="md" disabled={ocupado} onClick={() => empezar("responder")}>{puede.soyResponsable ? "Dar otra respuesta" : "Anotar otra respuesta"}</Button>}
        {puede.reabrir && <Button variant="outline" size="md" disabled={ocupado} onClick={() => abrirPanel("reabrir")}>Reabrir</Button>}
        <Button variant="outline" size="md" onClick={constancia}><FileDown size={13} /> Constancia en PDF</Button>
        {puede.anular && <button type="button" style={{ ...enlace, color: colors.danger, marginLeft: "auto" }} disabled={ocupado} onClick={() => abrirPanel("anular")}>Anular la consulta</button>}
      </div>

      {(panel === "anular" || panel === "reabrir") && (
        <div className={`motivo-${panel}`} style={caja}>
          <label><span style={etiqueta}>{panel === "anular" ? "¿Por qué se anula? Queda escrito en la consulta, que no se borra." : "¿Por qué se reabre?"}</span>
            <textarea aria-label="Motivo" rows={2} value={motivo} onChange={e => setMotivo(e.target.value)} style={{ ...inputStyle, resize: "vertical" }} /></label>
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            {panel === "anular"
              ? <Button variant="danger" size="md" disabled={ocupado || !motivo.trim()} onClick={() => hacer(() => anular(c, motivo.trim(), quien))}>Anular la consulta</Button>
              : <Button variant="primary" size="md" disabled={ocupado || !motivo.trim()} onClick={() => hacer(() => reabrir(c, motivo.trim(), quien))}>Reabrir</Button>}
            <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>{panel === "anular" ? "No anular" : "No reabrir"}</Button>
          </div>
        </div>
      )}

      {/* ── Decir algo: responder, pedir una aclaración, aclarar, volver a preguntar ── */}
      {escrito.modo && (
        <div className={`decir decir-${escrito.modo}`} style={{ ...caja, border: `1.5px solid ${colors.brand}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
            <span style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, flex: 1 }}>{nombres[0]}</span>
            <button type="button" style={{ ...enlace, color: colors.muted }} disabled={ocupado} onClick={descartar}>Descartar</button>
          </div>
          {deOtro && (
            <div style={{ background: colors.bg, borderRadius: 8, padding: 10, marginBottom: 8 }}>
              <span style={etiqueta}>¿Por dónde llegó?</span>
              <Opciones nombre="Por dónde llegó" valor={escrito.porDonde} opciones={MEDIOS.map(m => [m.id, m.dice])} onElegir={v => setEscrito(e => ({ ...e, porDonde: v }))} />
              <span style={{ ...etiqueta, marginTop: 9 }}>¿Quién lo dijo?</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input aria-label="Quién lo dijo" value={escrito.deNombre} maxLength={200} placeholder="Nombre" onChange={e => setEscrito(x => ({ ...x, deNombre: e.target.value }))} style={{ ...inputStyle, flex: "1 1 160px", background: "#fff" }} />
                <input aria-label="Empresa de quien lo dijo" value={escrito.deEmpresa} maxLength={200} placeholder="Empresa (opcional)" onChange={e => setEscrito(x => ({ ...x, deEmpresa: e.target.value }))} style={{ ...inputStyle, flex: "1 1 160px", background: "#fff" }} />
              </div>
            </div>
          )}
          <textarea aria-label={nombres[0]} rows={4} autoFocus value={escrito.texto} onChange={e => setEscrito(x => ({ ...x, texto: e.target.value }))}
            placeholder={deOtro ? "Tal como lo dijo, sin resumir." : ""} style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5, marginBottom: 8 }} />
          {escrito.modo === "repregunta" && (
            <label style={{ display: "block", marginBottom: 8 }}><span style={etiqueta}>¿Para cuándo se necesita la respuesta?</span>
              <input type="date" aria-label="Fecha nueva de la consulta" value={escrito.fecha} onChange={e => setEscrito(x => ({ ...x, fecha: e.target.value }))} style={{ ...inputStyle, width: 180 }} /></label>
          )}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
            <input ref={elegirAdjuntos} type="file" multiple aria-label="Archivos de lo que se dice" style={{ display: "none" }} onChange={e => { sumarAdjuntos([...e.target.files]); e.target.value = ""; }} />
            <Button variant="outline" size="sm" disabled={ocupado} onClick={() => elegirAdjuntos.current?.click()}><Paperclip size={12} /> {deOtro ? "Agregar la captura o el archivo" : "Agregar un archivo"}</Button>
            {adjuntos.map((f, i) => (
              <span key={`${f.name}-${i}`} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, color: colors.inkSoft, background: colors.neutralSoft, borderRadius: 14, padding: "3px 6px 3px 10px" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 190 }}>{f.name}</span>
                <button type="button" aria-label={`Quitar ${f.name}`} disabled={ocupado} onClick={() => setAdjuntos(a => a.filter((_, j) => j !== i))} style={{ background: "none", border: "none", cursor: "pointer", padding: 2, display: "flex", color: colors.muted }}><X size={12} /></button>
              </span>
            ))}
          </div>
          <div style={{ fontSize: 11, color: colors.muted, marginBottom: 8, lineHeight: 1.5 }}>{DECIR[escrito.modo].nota}</div>
          {falta && !!escrito.texto.trim() && <div role="status" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{falta}</div>}
          <Button variant="primary" size="md" disabled={ocupado || !!falta} onClick={decir}>{ocupado ? "Guardando…" : nombres[1]}</Button>
        </div>
      )}

      {aviso && <div role="alert" style={{ fontSize: 12, color: colors.danger, background: colors.dangerSoft, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}

      {/* ── La historia ── */}
      <div className="historia" style={{ ...caja, background: "transparent" }}>
        <div style={{ ...titulo, marginBottom: 5 }}>HISTORIA</div>
        {movimientos.map(m => (
          <div key={m.id} style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.6 }}>
            <span style={{ color: colors.muted }}>{fechaYHora(m.created_at)}</span> · <b style={{ fontWeight: 600 }}>{m.autor_nombre || "—"}</b> {movimientoDice(m, hoy)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Botones de una sola elección: el elegido queda pintado. */
function Opciones({ nombre, valor, opciones, onElegir }) {
  return (
    <span role="radiogroup" aria-label={nombre} style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
      {opciones.map(([id, dice]) => {
        const elegida = valor === id;
        return (
          <button key={id} type="button" role="radio" aria-checked={elegida} onClick={() => onElegir(id)}
            style={{ border: `1px solid ${elegida ? colors.brand : colors.border}`, background: elegida ? colors.brand : "#fff", color: elegida ? "#fff" : colors.inkSoft,
              borderRadius: 16, padding: "4px 11px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
            {dice}
          </button>
        );
      })}
    </span>
  );
}

/** Los archivos de la pregunta o de un mensaje: las fotos, a la vista; lo demás, por su nombre. Tocar abre. */
function Archivos({ lista = [], enlaces = {} }) {
  if (!lista.length) return null;
  return (
    <div className="archivos" style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
      {lista.map(a => (enlaces[a.id] ? (
        <button key={a.id} type="button" title={a.nombre} aria-label={`Abrir ${a.nombre}`} onClick={() => abrirArchivo(a.storage_path, { nombre: a.nombre })}
          style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: 0, overflow: "hidden", cursor: "pointer", width: 72, height: 72, background: colors.bg, display: "block" }}>
          <img src={enlaces[a.id]} alt={a.nombre} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
        </button>
      ) : (
        <button key={a.id} type="button" aria-label={`Abrir ${a.nombre}`} onClick={() => abrirArchivo(a.storage_path, { nombre: a.nombre })}
          style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.brand, background: colors.brandSoft, border: "none", borderRadius: 14, padding: "4px 10px", cursor: "pointer", fontFamily: colors.font, maxWidth: "100%" }}>
          <Paperclip size={11} /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 220 }}>{a.nombre}</span>
        </button>
      )))}
    </div>
  );
}
