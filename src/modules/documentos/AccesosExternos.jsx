import { useState, useEffect, useCallback } from "react";
import { Plus, Copy, Check, Ban } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso, fechaEn, porDisciplina, porCompartir, yaSalio } from "./reglas";
import { cargarAccesos, crearAcceso, elegirDocumentos, cortarAcceso, cambiarVencimiento, cambiarPuedeSubir, enlaceDelExterno, cambiarEstado } from "./datos";

// LOS DE AFUERA: a quién se le dio un enlace en este proyecto, y qué ve.
//
// Hernán, 1/12/2026: «externos solo por enlace con caducidad» y «los externos
// solo ven archivos elegidos». Cada persona tiene su enlace —así queda anotado
// quién abrió y quién comentó—, con fecha de vencimiento, y se le eligen los
// documentos uno por uno. Ve la revisión vigente de cada uno, y recién cuando
// está compartida o aprobada.
//
// El enlace se corta, no se borra: queda quién tuvo acceso a qué.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const TONO = { success: colors.success, warning: colors.warning, muted: colors.muted };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export default function AccesosExternos({ lead, documentos = [], disciplinas = [], quien, onCambio, onCerrar }) {
  const [accesos, setAccesos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [nuevo, setNuevo] = useState(null);
  const [abierto, setAbierto] = useState(null);
  const [marcados, setMarcados] = useState([]);
  const [copiado, setCopiado] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const leadId = lead.id;
  const cargar = useCallback(async () => {
    const d = await cargarAccesos(leadId);
    setAccesos(d.accesos);
    if (d.error) setAviso(d.sinTablas ? "Falta correr la migración 503 del CDE." : d.error);
    setCargando(false);
  }, [leadId]);
  useEffect(() => { cargar(); }, [cargar]);

  const hoy = fechaEn(0);
  const grupos = porDisciplina(documentos, disciplinas);

  async function hacer(tarea) {
    if (ocupado) return false;
    setOcupado(true); setAviso("");
    const e = await tarea();
    setOcupado(false);
    if (e) { setAviso(e); return false; }
    await cargar();
    return true;
  }

  // Elegirle un documento a un externo es compartírselo: las revisiones que
  // estaban «En curso» pasan a «Compartido», y queda en la historia de cada una.
  async function compartirLoElegido(ids) {
    const pendientes = porCompartir(documentos, ids);
    for (const r of pendientes) await cambiarEstado(r, "compartido", quien);
    if (pendientes.length) await onCambio?.();
  }

  async function crear() {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const r = await crearAcceso({ lead, ...nuevo, quien });
    if (r.acceso) await compartirLoElegido(nuevo.documentoIds);
    setOcupado(false);
    if (r.error) setAviso(r.error);
    if (r.acceso) { setNuevo(null); await cargar(); abrir({ ...r.acceso, elegidos: r.acceso.elegidos || [] }); }
  }

  const abrir = a => { setAbierto(a.id); setMarcados(a.elegidos); };
  const guardarElegidos = async a => {
    if (await hacer(async () => { const e = await elegirDocumentos(a.id, a.elegidos, marcados); if (!e) await compartirLoElegido(marcados); return e; })) setAbierto(null);
  };

  async function copiar(a) {
    const enlace = enlaceDelExterno(a);
    try { await navigator.clipboard.writeText(enlace); setCopiado(a.id); setTimeout(() => setCopiado(null), 2500); }
    catch { window.prompt("Copiá el enlace:", enlace); }
  }

  const cortar = a => { if (window.confirm(`¿Cortar el enlace de ${a.nombre}? Deja de abrir en el acto. Para volver a darle acceso hay que crearle uno nuevo.`)) hacer(() => cortarAcceso(a.id)); };

  const elegir = (lista, poner) => (
    <div className="elegir-documentos" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, maxHeight: 300, overflow: "auto", background: "#fff" }}>
      {!documentos.length && <div style={{ padding: 10, fontSize: 12, color: colors.muted }}>Este proyecto todavía no tiene documentos.</div>}
      {!!documentos.length && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "7px 10px", borderBottom: `1px solid ${colors.neutralSoft}`, position: "sticky", top: 0, background: "#fff", zIndex: 1 }}>
          <span style={{ fontSize: 11.5, color: colors.inkSoft, flex: 1 }}>{lista.length} de {documentos.length} elegidos</span>
          <button type="button" style={enlace} disabled={lista.length === documentos.length} onClick={() => poner(documentos.map(d => d.id))}>Seleccionar todo</button>
          <button type="button" style={enlace} disabled={!lista.length} onClick={() => poner([])}>Ninguno</button>
        </div>
      )}
      {grupos.map(g => {
        const suyos = g.documentos.map(d => d.id);
        const todos = suyos.every(id => lista.includes(id));
        return (
        <div key={g.disciplina?.id || "sin"}>
          <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, padding: "6px 10px 2px", background: colors.bg, display: "flex", alignItems: "center" }}>
            <span style={{ flex: 1 }}>{g.disciplina ? `${g.disciplina.codigo} · ${g.disciplina.nombre.toUpperCase()}` : "SIN DISCIPLINA"}</span>
            <button type="button" aria-label={`${todos ? "Quitar" : "Elegir"} todo ${g.disciplina?.codigo || "sin disciplina"}`} style={{ ...enlace, fontSize: 10.5, letterSpacing: 0 }}
              onClick={() => poner(todos ? lista.filter(id => !suyos.includes(id)) : [...new Set([...lista, ...suyos])])}>{todos ? "Quitar estos" : "Elegir estos"}</button>
          </div>
          {g.documentos.map(d => {
            const sale = (d.revisiones || []).some(yaSalio);
            const sinArchivo = !d.vigente;
            return (
              <label key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 10px", fontSize: 12.5, color: colors.ink, cursor: "pointer" }}>
                <input type="checkbox" aria-label={`Ve ${d.codigo}`} checked={lista.includes(d.id)} onChange={e => poner(e.target.checked ? [...lista, d.id] : lista.filter(x => x !== d.id))} />
                <b style={{ color: colors.brand, fontSize: 11.5 }}>{d.codigo}</b>
                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.titulo}</span>
                {!sale && !sinArchivo && lista.includes(d.id) && <span style={{ fontSize: 10.5, color: colors.brand, whiteSpace: "nowrap" }}>pasa a Compartido al guardar</span>}
                {!sale && !sinArchivo && !lista.includes(d.id) && <span style={{ fontSize: 10.5, color: colors.muted, whiteSpace: "nowrap" }}>En curso</span>}
              </label>
            );
          })}
        </div>
        );
      })}
    </div>
  );

  return (
    <div className="accesos-externos" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, flex: 1 }}>Externos · {lead.nombre}</div>
        <Button variant="secondary" size="sm" onClick={onCerrar}>Cerrar</Button>
      </div>
      <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 11, lineHeight: 1.5 }}>
        Consultores y contratistas entran con un enlace propio, sin cuenta. Ven solo los documentos que les elijas, los descargan y los comentan. Al elegirle uno que está «En curso», pasa a «Compartido». Ven siempre la última revisión compartida. Si los dejás, también suben archivos, que llegan a Recibidos.
      </div>

      {cargando && <div style={{ fontSize: 12, color: colors.muted, padding: "8px 0" }}>Cargando…</div>}

      {accesos.map(a => {
        const estado = estadoDelAcceso(a, hoy);
        return (
          <div key={a.id} className="fila-acceso" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 11px", marginBottom: 7, opacity: estado.vale ? 1 : 0.6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 180 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>{a.nombre}{a.empresa ? <span style={{ fontWeight: 400, color: colors.inkSoft }}> · {a.empresa}</span> : null}</div>
                <div style={{ fontSize: 11, color: colors.muted, marginTop: 1 }}>
                  {a.elegidos.length === 1 ? "Ve 1 documento" : `Ve ${a.elegidos.length} documentos`}
                  {a.ultima_apertura_at ? ` · lo abrió por última vez el ${fechaHora(a.ultima_apertura_at)}` : " · todavía no lo abrió"}
                  {a.descargas ? ` · ${a.descargas} ${a.descargas === 1 ? "descarga" : "descargas"}` : ""}
                  {a.puede_subir ? " · puede subir archivos" : ""}
                </div>
              </div>
              <Badge color={TONO[estado.tono]}>{estado.dice}</Badge>
              {estado.vale && <Button variant="outline" size="sm" onClick={() => copiar(a)}>{copiado === a.id ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar el enlace</>}</Button>}
              {!a.cortado_at && <Button variant="outline" size="sm" onClick={() => (abierto === a.id ? setAbierto(null) : abrir(a))}>{abierto === a.id ? "Cerrar" : "Qué ve"}</Button>}
            </div>
            {abierto === a.id && (
              <div style={{ marginTop: 9 }}>
                {elegir(marcados, setMarcados)}
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end", marginTop: 8, flexWrap: "wrap" }}>
                  <Button variant="primary" size="sm" disabled={ocupado} onClick={() => guardarElegidos(a)}>Guardar lo que ve</Button>
                  <label style={{ fontSize: 11, color: colors.inkSoft }}>Vale hasta
                    <input aria-label={`Vencimiento de ${a.nombre}`} type="date" defaultValue={a.vence_el || ""} disabled={ocupado}
                      onChange={e => hacer(() => cambiarVencimiento(a.id, e.target.value))} style={{ ...inputStyle, width: 150, display: "block", marginTop: 3, padding: "5px 8px" }} />
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.ink, cursor: "pointer", paddingBottom: 6 }}>
                    <input type="checkbox" aria-label={`${a.nombre} puede subir`} checked={!!a.puede_subir} disabled={ocupado} onChange={e => hacer(() => cambiarPuedeSubir(a.id, e.target.checked))} />
                    Puede subir archivos
                  </label>
                  <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => cortar(a)} style={{ marginLeft: "auto" }}><Ban size={12} /> Cortar el enlace</Button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {!cargando && !accesos.length && !nuevo && <div style={{ fontSize: 12, color: colors.muted, padding: "4px 0 10px" }}>Ningún externo tiene acceso a este proyecto.</div>}

      {nuevo ? (
        <div className="acceso-nuevo" style={{ background: colors.bg, borderRadius: 8, padding: 11, marginTop: 6 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <label style={{ flex: 1, minWidth: 160 }}><span style={etiqueta}>Nombre</span>
              <input aria-label="Nombre del externo" value={nuevo.nombre} placeholder="Ing. Pérez" onChange={e => setNuevo(v => ({ ...v, nombre: e.target.value }))} style={inputStyle} /></label>
            <label style={{ flex: 1, minWidth: 160 }}><span style={etiqueta}>Empresa (opcional)</span>
              <input aria-label="Empresa del externo" value={nuevo.empresa} placeholder="Estructuras S.A." onChange={e => setNuevo(v => ({ ...v, empresa: e.target.value }))} style={inputStyle} /></label>
            <label style={{ width: 160 }}><span style={etiqueta}>Vale hasta</span>
              <input aria-label="Vencimiento" type="date" value={nuevo.venceEl} onChange={e => setNuevo(v => ({ ...v, venceEl: e.target.value }))} style={inputStyle} /></label>
          </div>
          <span style={etiqueta}>¿Qué documentos ve? (puede ser ninguno, si el enlace es solo para que entregue)</span>
          {elegir(nuevo.documentoIds, ids => setNuevo(v => ({ ...v, documentoIds: ids })))}
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: colors.ink, cursor: "pointer", marginTop: 9 }}>
            <input type="checkbox" aria-label="Puede subir archivos" checked={!!nuevo.puedeSubir} onChange={e => setNuevo(v => ({ ...v, puedeSubir: e.target.checked }))} />
            Puede subir archivos: actualizaciones de lo que ve, o documentos nuevos. Llegan a Recibidos y no reemplazan nada hasta que alguien los acepte.
          </label>
          <div style={{ display: "flex", gap: 6, marginTop: 9 }}>
            <Button variant="primary" size="md" disabled={ocupado || !nuevo.nombre.trim()} onClick={crear}>{ocupado ? "Creando…" : "Crear el enlace"}</Button>
            <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setNuevo(null)}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="md" onClick={() => { setAviso(""); setNuevo({ nombre: "", empresa: "", email: "", venceEl: fechaEn(30), documentoIds: [], puedeSubir: false }); }}><Plus size={13} /> Darle acceso a un externo</Button>
      )}

      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 9, lineHeight: 1.5 }}>{aviso}</div>}
    </div>
  );
}
