import { useState, useEffect, useCallback } from "react";
import { Eye, Check, CornerUpLeft } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { inputStyle } from "../../components/ui/Input";
import { abrirArchivo } from "../../lib/archivos";
import { EMISIONES, siguienteRevision, emisionQueSigue, revisionRepetida, revisionLimpia, proponerCodigo, codigoRepetido, codigoLimpio, pesoDice } from "./reglas";
import { cargarRecibidos, aceptarRecibido, devolverRecibido, archivoDeRecibido, guardarSigla } from "./datos";
import { miniaturaDe } from "./vistaPrevia";

// RECIBIDOS: lo que subieron los externos con su enlace.
//
// Hernán, 1/12/2026: el externo «puede verlo, comentarlos y subir
// actualizaciones». Lo que sube NO reemplaza nada: espera acá hasta que alguien
// del equipo lo acepta —y entra como revisión nueva de su documento, o como
// documento nuevo si era una propuesta— o lo devuelve con un motivo, que el
// externo lee en su enlace.

const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const ESTADO = { recibido: { dice: "Esperando", color: colors.warning }, aceptado: { dice: "Aceptado", color: colors.success }, devuelto: { dice: "Devuelto", color: colors.muted } };
const etiqueta = { fontSize: 11, fontWeight: 600, color: colors.inkSoft, marginBottom: 4, display: "block" };

export default function Recibidos({ lead, documentos = [], disciplinas = [], sigla = "", siglaPropuesta = "", esquema, quien, onCambio, onCerrar }) {
  const activas = disciplinas.filter(d => d.activa !== false);
  const [recibidos, setRecibidos] = useState([]);
  const [cargando, setCargando] = useState(true);
  // { id, modo: "aceptar" | "devolver", … lo que se está llenando }
  const [abierto, setAbierto] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const leadId = lead.id;
  const cargar = useCallback(async () => {
    const d = await cargarRecibidos(leadId);
    setRecibidos(d.recibidos);
    if (d.error) setAviso(d.sinTablas ? "Falta correr la migración 504 del CDE." : d.error);
    setCargando(false);
  }, [leadId]);
  useEffect(() => { cargar(); }, [cargar]);

  const documentoDe = r => documentos.find(d => d.id === r.documento_id) || null;
  const laSigla = sigla || siglaPropuesta;

  function empezarAAceptar(r) {
    const doc = documentoDe(r);
    const emision = doc ? emisionQueSigue(doc.revisiones) : "revision";
    const disciplina = activas[0] || null;
    setAviso("");
    setAbierto({ id: r.id, modo: "aceptar", emision, revision: siguienteRevision(doc?.revisiones || [], emision, esquema),
      disciplinaId: disciplina?.id ?? "", titulo: r.titulo || "", codigo: doc ? doc.codigo : proponerCodigo({ sigla: laSigla, disciplina: disciplina?.codigo, codigos: documentos.map(d => d.codigo) }) });
  }

  // Al cambiar la emisión o la disciplina, se vuelve a proponer lo que depende de eso.
  const cambiar = (r, cambio) => setAbierto(a => {
    const n = { ...a, ...cambio };
    const doc = documentoDe(r);
    if ("emision" in cambio) n.revision = siguienteRevision(doc?.revisiones || [], n.emision, esquema);
    if ("disciplinaId" in cambio && !doc) n.codigo = proponerCodigo({ sigla: laSigla, disciplina: activas.find(d => String(d.id) === String(n.disciplinaId))?.codigo, codigos: documentos.map(d => d.codigo) });
    return n;
  });

  function porQueNo(r) {
    const doc = documentoDe(r);
    if (!revisionLimpia(abierto.revision)) return "Falta la revisión.";
    if (doc) return revisionRepetida(doc.revisiones, abierto.revision) ? `${doc.codigo} ya tiene una revisión ${revisionLimpia(abierto.revision)}.` : "";
    if (r.documento_id) return "No ves el documento que actualiza: lo tiene que aceptar alguien que lo vea.";
    if (!codigoLimpio(abierto.codigo)) return "Falta el código.";
    if (codigoRepetido(documentos, abierto.codigo)) return `Ya hay un documento con el código ${codigoLimpio(abierto.codigo)}.`;
    if (!abierto.titulo.trim()) return "Falta el título.";
    return "";
  }

  async function aceptar(r) {
    if (ocupado || porQueNo(r)) return;
    setOcupado(true); setAviso("");
    const doc = documentoDe(r);
    if (!doc && !sigla && laSigla) await guardarSigla(lead.id, laSigla);
    const miniatura = await miniaturaDe(archivoDeRecibido(r));
    const res = await aceptarRecibido({ recibido: r, lead, documento: doc, revision: abierto.revision, emision: abierto.emision,
      codigo: abierto.codigo, titulo: abierto.titulo, disciplinaId: abierto.disciplinaId || null, miniatura, quien });
    setOcupado(false);
    if (res.error) setAviso(res.error);
    if (res.documentoId) { setAbierto(null); await cargar(); await onCambio?.(); }
  }

  async function devolver(r) {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const e = await devolverRecibido(r, abierto.motivo, quien);
    setOcupado(false);
    if (e) { setAviso(e); return; }
    setAbierto(null); await cargar(); await onCambio?.();
  }

  const enEspera = recibidos.filter(r => r.estado === "recibido");
  const resueltos = recibidos.filter(r => r.estado !== "recibido").slice(0, 20);

  const fila = r => {
    const doc = documentoDe(r);
    const esta = abierto?.id === r.id ? abierto : null;
    const e = ESTADO[r.estado] || ESTADO.recibido;
    const falta = esta?.modo === "aceptar" ? porQueNo(r) : "";
    return (
      <div key={r.id} className="fila-recibido" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 11px", marginBottom: 7, opacity: r.estado === "recibido" ? 1 : 0.7 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>
              {doc ? <>Actualización de <span style={{ color: colors.brand }}>{doc.codigo}</span> · {doc.titulo}</> : r.documento_id ? "Actualización de un documento" : <>Documento nuevo: {r.titulo}</>}
            </div>
            <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 1 }}>
              {r.nombre}{r.tamano ? ` · ${pesoDice(r.tamano)}` : ""} · de <b>{r.de_nombre || "un externo"}</b> · {fechaHora(r.created_at)}
            </div>
            {r.nota && <div style={{ fontSize: 12, color: colors.ink, marginTop: 4, lineHeight: 1.5 }}>{r.nota}</div>}
            {r.estado === "devuelto" && <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 3 }}>Devuelto por {r.resuelto_nombre || "—"}: {r.motivo}</div>}
            {r.estado === "aceptado" && <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 3 }}>Aceptado por {r.resuelto_nombre || "—"} el {fechaHora(r.resuelto_at)}</div>}
          </div>
          <Badge color={e.color}>{e.dice}</Badge>
          <Button variant="outline" size="sm" onClick={() => abrirArchivo(r.storage_path, { nombre: r.nombre })}><Eye size={12} /> Ver</Button>
          {r.estado === "recibido" && !esta && (
            <>
              <Button variant="primary" size="sm" onClick={() => empezarAAceptar(r)}><Check size={12} /> Aceptar</Button>
              <Button variant="secondary" size="sm" onClick={() => { setAviso(""); setAbierto({ id: r.id, modo: "devolver", motivo: "" }); }}><CornerUpLeft size={12} /> Devolver</Button>
            </>
          )}
        </div>

        {esta?.modo === "aceptar" && (
          <div className="aceptar-recibido" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 9 }}>
            {!doc && !r.documento_id && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                <label style={{ width: 170 }}><span style={etiqueta}>Disciplina</span>
                  <select aria-label="Disciplina del recibido" value={esta.disciplinaId} onChange={ev => cambiar(r, { disciplinaId: ev.target.value ? Number(ev.target.value) : "" })} style={inputStyle}>
                    {activas.map(d => <option key={d.id} value={d.id}>{d.codigo} · {d.nombre}</option>)}
                  </select></label>
                <label style={{ width: 160 }}><span style={etiqueta}>Código</span>
                  <input aria-label="Código del recibido" value={esta.codigo} onChange={ev => cambiar(r, { codigo: ev.target.value.toUpperCase() })} style={inputStyle} /></label>
                <label style={{ flex: 1, minWidth: 170 }}><span style={etiqueta}>Título</span>
                  <input aria-label="Título del recibido" value={esta.titulo} onChange={ev => cambiar(r, { titulo: ev.target.value })} style={inputStyle} /></label>
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ flex: 1, minWidth: 220 }}>
                <span style={etiqueta}>¿Para qué se emite?</span>
                <div style={{ display: "flex", gap: 6 }}>
                  {Object.entries(EMISIONES).map(([id, em]) => (
                    <button key={id} onClick={() => cambiar(r, { emision: id })} aria-pressed={esta.emision === id}
                      style={{ flex: 1, border: `1px solid ${esta.emision === id ? colors.brand : colors.border}`, background: esta.emision === id ? colors.brandSoft : "#fff",
                        color: esta.emision === id ? colors.brand : colors.inkSoft, borderRadius: 8, padding: "8px 6px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>{em.dice}</button>
                  ))}
                </div>
              </div>
              <label style={{ width: 100 }}><span style={etiqueta}>Revisión</span>
                <input aria-label="Revisión del recibido" value={esta.revision} onChange={ev => cambiar(r, { revision: ev.target.value.toUpperCase() })} style={{ ...inputStyle, fontWeight: 700 }} /></label>
            </div>
            <div style={{ fontSize: 11, color: colors.muted, margin: "7px 0", lineHeight: 1.5 }}>
              {doc ? `Entra como la revisión ${revisionLimpia(esta.revision) || "…"} de ${doc.codigo}, «En curso», y pasa a ser la vigente. La anterior queda en la historia.` : "Entra como documento nuevo, «En curso»."}
            </div>
            {falta && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 7 }}>{falta}</div>}
            <div style={{ display: "flex", gap: 6 }}>
              <Button variant="primary" size="sm" disabled={ocupado || !!falta} onClick={() => aceptar(r)}>{ocupado ? "Aceptando…" : doc ? `Aceptar como rev. ${revisionLimpia(esta.revision)}` : "Aceptar como documento nuevo"}</Button>
              <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setAbierto(null)}>Cancelar</Button>
            </div>
          </div>
        )}

        {esta?.modo === "devolver" && (
          <div className="devolver-recibido" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 9 }}>
            <span style={etiqueta}>¿Por qué se devuelve? Lo lee {r.de_nombre || "quien lo subió"} en su enlace.</span>
            <textarea aria-label="Motivo" rows={2} value={esta.motivo} onChange={ev => setAbierto(a => ({ ...a, motivo: ev.target.value }))} placeholder="Falta la firma, no es la última versión…" style={{ ...inputStyle, resize: "vertical", marginBottom: 7 }} />
            <div style={{ display: "flex", gap: 6 }}>
              <Button variant="primary" size="sm" disabled={ocupado || !esta.motivo.trim()} onClick={() => devolver(r)}>{ocupado ? "Devolviendo…" : "Devolver"}</Button>
              <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setAbierto(null)}>Cancelar</Button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="recibidos" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 4 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, flex: 1 }}>Recibidos · {lead.nombre}</div>
        <Button variant="secondary" size="sm" onClick={onCerrar}>Cerrar</Button>
      </div>
      <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 11, lineHeight: 1.5 }}>
        Lo que subieron los externos con su enlace. No reemplaza nada hasta que alguien lo acepta.
      </div>
      {cargando && <div style={{ fontSize: 12, color: colors.muted }}>Cargando…</div>}
      {!cargando && !recibidos.length && <div style={{ fontSize: 12, color: colors.muted }}>Todavía no llegó nada.</div>}
      {enEspera.map(fila)}
      {!!resueltos.length && <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, margin: "12px 0 6px" }}>YA RESUELTOS</div>}
      {resueltos.map(fila)}
      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 8, lineHeight: 1.5 }}>{aviso}</div>}
    </div>
  );
}
