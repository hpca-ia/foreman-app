import { useState, useEffect, useCallback } from "react";
import { Send, FileDown, Plus } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso, fechaEn, porDisciplina, ESTADOS } from "./reglas";
import { PROPOSITOS, propositoDice, porQueNoSeManda, loQueSePuedeMandar, seguimientoDe } from "./envios";
import { cargarEnvios, cargarAccesos, nuevoEnvio, avisarElEnvio } from "./datos";

// ENVÍOS: la constancia de qué se le mandó a quién, cuándo y para qué.
//
// Hernán, 9/12/2026. Un envío lleva número corrido por proyecto (RBG-ENV-001) y
// guarda, congelado, el código y la revisión de cada documento que llevó. No se
// corrige ni se borra: si salió mal, se hace otro.
//
// Va a un externo que ya tiene enlace —y entonces se sabe si lo abrió y qué
// descargó— o a cualquier otra persona, de la que queda el nombre. Lo que
// estaba «En curso» se libera al mandarlo.

const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const VACIO = { para: "", paraNombre: "", paraEmpresa: "", paraEmail: "", proposito: "revision", nota: "", elegidas: [], avisar: false };

export default function Envios({ lead, documentos = [], disciplinas = [], organizacion = null, quien, onCambio, onCerrar }) {
  const [envios, setEnvios] = useState([]);
  const [accesos, setAccesos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [nuevo, setNuevo] = useState(null);
  const [abierto, setAbierto] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const leadId = lead.id;
  const cargar = useCallback(async () => {
    const [e, a] = await Promise.all([cargarEnvios(leadId), cargarAccesos(leadId)]);
    setEnvios(e.envios); setAccesos(a.accesos);
    if (e.error) setAviso(e.sinTablas ? "Falta correr la migración 508 del CDE." : e.error);
    setCargando(false);
  }, [leadId]);
  useEffect(() => { cargar(); }, [cargar]);

  const hoy = fechaEn(0);
  const activos = accesos.filter(a => estadoDelAcceso(a, hoy).vale);
  const mandables = loQueSePuedeMandar(documentos);
  const grupos = porDisciplina(mandables.map(m => m.documento), disciplinas);

  // El destinatario: un externo con enlace, o «otra persona» escrita a mano.
  const elegirPara = valor => setNuevo(n => {
    const acceso = activos.find(a => String(a.id) === String(valor));
    return acceso ? { ...n, para: String(acceso.id), paraNombre: acceso.nombre, paraEmpresa: acceso.empresa || "", paraEmail: acceso.email || "" }
      : { ...n, para: valor, paraNombre: "", paraEmpresa: "", paraEmail: "" };
  });
  const tildar = (id, si) => setNuevo(n => ({ ...n, elegidas: si ? [...n.elegidas, id] : n.elegidas.filter(x => x !== id) }));

  const falta = nuevo ? porQueNoSeManda({ revisiones: nuevo.elegidas, proposito: nuevo.proposito, paraNombre: nuevo.paraNombre }) : "";
  const aLiberar = nuevo ? mandables.filter(m => nuevo.elegidas.includes(m.revision.id) && m.revision.estado === "en_curso").length : 0;

  async function mandar() {
    if (ocupado || falta) return;
    setOcupado(true); setAviso("");
    const r = await nuevoEnvio({ lead, revisiones: nuevo.elegidas, proposito: nuevo.proposito, paraNombre: nuevo.paraNombre, paraEmpresa: nuevo.paraEmpresa,
      paraEmail: nuevo.paraEmail, accesoId: nuevo.para && nuevo.para !== "otra" ? Number(nuevo.para) : null, nota: nuevo.nota, quien });
    if (r.error) { setOcupado(false); setAviso(r.error); return; }
    let nota = "";
    if (nuevo.avisar && nuevo.paraEmail.trim()) {
      const a = await avisarElEnvio(r.envio.id);
      if (!a.ok) nota = ` El envío quedó registrado, pero el correo no salió${a.motivo ? `: ${a.motivo}` : "."}`;
    }
    setOcupado(false); setNuevo(null);
    await cargar(); await onCambio?.();
    setAbierto(r.envio.id);
    setAviso(`Quedó registrado como ${r.envio.codigo}.${nota}`);
  }

  async function constancia(envio) {
    setAviso("");
    try {
      const { bajarConstancia } = await import("./constanciaPdf");
      await bajarConstancia({ envio, items: envio.items, proyecto: lead.nombre, organizacion: organizacion?.nombre || "" });
    } catch { setAviso("No se pudo armar la constancia. Probá de nuevo."); }
  }

  return (
    <div className="envios" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, flex: 1 }}>Envíos · {lead.nombre}</div>
        <Button variant="secondary" size="sm" onClick={onCerrar}>Cerrar</Button>
      </div>
      <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 11 }}>La constancia de qué se le mandó a quién, cuándo y para qué. Un envío no se corrige: si salió mal, se hace otro.</div>

      {nuevo ? (
        <div className="envio-nuevo" style={{ background: colors.bg, borderRadius: 8, padding: 11, marginBottom: 10 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <label style={{ flex: 1, minWidth: 200 }}><span style={etiqueta}>¿A quién?</span>
              <select aria-label="Destinatario" value={nuevo.para} onChange={e => elegirPara(e.target.value)} style={inputStyle}>
                <option value="">Elegí…</option>
                {activos.map(a => <option key={a.id} value={a.id}>{a.nombre}{a.empresa ? ` · ${a.empresa}` : ""} (externo con enlace)</option>)}
                <option value="otra">Otra persona…</option>
              </select></label>
            <label style={{ width: 200 }}><span style={etiqueta}>¿Para qué?</span>
              <select aria-label="Propósito" value={nuevo.proposito} onChange={e => setNuevo(n => ({ ...n, proposito: e.target.value }))} style={inputStyle}>
                {Object.entries(PROPOSITOS).map(([id, p]) => <option key={id} value={id}>{p.dice}</option>)}
              </select></label>
          </div>
          {nuevo.para === "otra" && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <input aria-label="Nombre del destinatario" value={nuevo.paraNombre} placeholder="Nombre" onChange={e => setNuevo(n => ({ ...n, paraNombre: e.target.value }))} style={{ ...inputStyle, flex: 1, minWidth: 150 }} />
              <input aria-label="Empresa del destinatario" value={nuevo.paraEmpresa} placeholder="Empresa (opcional)" onChange={e => setNuevo(n => ({ ...n, paraEmpresa: e.target.value }))} style={{ ...inputStyle, flex: 1, minWidth: 150 }} />
              <input aria-label="Correo del destinatario" type="email" value={nuevo.paraEmail} placeholder="Correo (opcional)" onChange={e => setNuevo(n => ({ ...n, paraEmail: e.target.value }))} style={{ ...inputStyle, flex: 1, minWidth: 170 }} />
            </div>
          )}
          {nuevo.para === "otra" && <div style={{ fontSize: 11, color: colors.muted, margin: "-3px 0 8px", lineHeight: 1.5 }}>Sin enlace queda la constancia, pero no se sabe si lo vio. Para que lo abra desde FOREMAN, dale un acceso en «Accesos» y elegilo acá.</div>}

          <span style={etiqueta}>¿Qué se manda? Va la revisión vigente de cada uno.</span>
          <div className="elegir-envio" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, maxHeight: 280, overflow: "auto", background: "#fff", marginBottom: 8 }}>
            {!mandables.length && <div style={{ padding: 10, fontSize: 12, color: colors.muted }}>Este proyecto todavía no tiene documentos para mandar.</div>}
            {!!mandables.length && (
              <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "7px 10px", borderBottom: `1px solid ${colors.neutralSoft}`, position: "sticky", top: 0, background: "#fff" }}>
                <span style={{ fontSize: 11.5, color: colors.inkSoft, flex: 1 }}>{nuevo.elegidas.length} de {mandables.length} elegidos</span>
                <button type="button" style={enlace} onClick={() => setNuevo(n => ({ ...n, elegidas: mandables.map(m => m.revision.id) }))}>Todos</button>
                <button type="button" style={enlace} onClick={() => setNuevo(n => ({ ...n, elegidas: [] }))}>Ninguno</button>
              </div>
            )}
            {grupos.map(g => (
              <div key={g.disciplina?.id || "sin"}>
                <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, padding: "6px 10px 2px", background: colors.bg }}>{g.disciplina ? `${g.disciplina.codigo} · ${g.disciplina.nombre.toUpperCase()}` : "SIN DISCIPLINA"}</div>
                {g.documentos.map(d => (
                  <label key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 10px", fontSize: 12.5, color: colors.ink, cursor: "pointer" }}>
                    <input type="checkbox" aria-label={`Mandar ${d.codigo}`} checked={nuevo.elegidas.includes(d.vigente.id)} onChange={e => tildar(d.vigente.id, e.target.checked)} />
                    <b style={{ color: colors.brand, fontSize: 11.5 }}>{d.codigo}</b>
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.titulo}</span>
                    <span style={{ fontSize: 11.5, fontWeight: 700 }}>Rev. {d.vigente.revision}</span>
                    <span style={{ fontSize: 10.5, color: colors.muted, width: 62 }}>{ESTADOS[d.vigente.estado]?.dice}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>

          <textarea aria-label="Nota del envío" rows={2} value={nuevo.nota} onChange={e => setNuevo(n => ({ ...n, nota: e.target.value }))} placeholder="Nota (opcional): va escrita en la constancia" style={{ ...inputStyle, resize: "vertical", marginBottom: 8 }} />
          {!!nuevo.paraEmail.trim() && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, marginBottom: 8, cursor: "pointer" }}>
              <input type="checkbox" aria-label="Avisarle por correo" checked={nuevo.avisar} onChange={e => setNuevo(n => ({ ...n, avisar: e.target.checked }))} />
              Avisarle por correo a {nuevo.paraEmail.trim()}{nuevo.para && nuevo.para !== "otra" ? ", con su enlace" : ""}
            </label>
          )}
          {!!aLiberar && <div style={{ fontSize: 11.5, color: colors.brand, marginBottom: 8 }}>{aLiberar === 1 ? "Uno de los elegidos está «En curso»: se libera al mandarlo." : `${aLiberar} de los elegidos están «En curso»: se liberan al mandarlos.`}</div>}
          {falta && nuevo.para && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{falta}</div>}
          <div style={{ display: "flex", gap: 6 }}>
            <Button variant="primary" size="md" disabled={ocupado || !!falta} onClick={mandar}><Send size={13} /> {ocupado ? "Registrando…" : "Registrar el envío"}</Button>
            <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setNuevo(null)}>Cancelar</Button>
          </div>
        </div>
      ) : (
        <div style={{ marginBottom: 10 }}><Button variant="outline" size="md" onClick={() => { setAviso(""); setNuevo({ ...VACIO }); }}><Plus size={13} /> Nuevo envío</Button></div>
      )}

      {aviso && <div role="status" style={{ fontSize: 12, color: colors.inkSoft, background: colors.bg, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}
      {cargando && <div style={{ fontSize: 12, color: colors.muted }}>Cargando…</div>}
      {!cargando && !envios.length && !nuevo && <div style={{ fontSize: 12, color: colors.muted }}>Todavía no se registró ningún envío.</div>}

      {envios.map(e => {
        const s = seguimientoDe(e, e.items, e.aperturas);
        return (
          <div key={e.id} className="fila-envio" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 11px", marginBottom: 7 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}><span style={{ color: colors.brand }}>{e.codigo}</span> · {e.para_nombre}{e.para_empresa ? <span style={{ fontWeight: 400, color: colors.inkSoft }}> · {e.para_empresa}</span> : null}</div>
                <div style={{ fontSize: 11, color: colors.muted, marginTop: 1 }}>
                  {propositoDice(e.proposito)} · {e.items.length === 1 ? "1 documento" : `${e.items.length} documentos`} · {e.enviado_nombre || "—"} · {fechaHora(e.created_at)}
                </div>
              </div>
              <Badge color={s.hay ? (Object.keys(s.descargados).length ? colors.success : s.abrio ? colors.brand : colors.warning) : colors.muted}>{s.dice}</Badge>
              <Button variant="outline" size="sm" onClick={() => constancia(e)}><FileDown size={12} /> Constancia</Button>
              <Button variant="outline" size="sm" onClick={() => setAbierto(v => (v === e.id ? null : e.id))}>{abierto === e.id ? "Cerrar" : "Ver"}</Button>
            </div>
            {abierto === e.id && (
              <div className="detalle-del-envio" style={{ marginTop: 9, borderTop: `1px solid ${colors.neutralSoft}`, paddingTop: 8 }}>
                {e.nota && <div style={{ fontSize: 12, color: colors.ink, marginBottom: 7, lineHeight: 1.5 }}>{e.nota}</div>}
                {[...e.items].sort((a, b) => a.codigo.localeCompare(b.codigo)).map(i => (
                  <div key={i.revision_id || i.codigo} style={{ display: "flex", gap: 8, fontSize: 12.5, padding: "3px 0", color: colors.ink }}>
                    <b style={{ color: colors.brand, fontSize: 11.5, width: 120 }}>{i.codigo}</b>
                    <span style={{ flex: 1, minWidth: 0 }}>{i.titulo}</span>
                    <b>Rev. {i.revision}</b>
                    {s.hay && <span style={{ fontSize: 11, color: s.descargados[i.documento_id] ? colors.success : colors.muted, width: 150, textAlign: "right" }}>{s.descargados[i.documento_id] ? `descargó el ${fechaHora(s.descargados[i.documento_id])}` : "sin descargar"}</span>}
                  </div>
                ))}
                {s.hay && s.abrio && <div style={{ fontSize: 11, color: colors.muted, marginTop: 6 }}>Abrió su enlace el {fechaHora(s.abrio)}.</div>}
                {e.items.length === 0 && <div style={{ fontSize: 12, color: colors.muted }}>Lo que llevó este envío está restringido a otros cargos.</div>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };
