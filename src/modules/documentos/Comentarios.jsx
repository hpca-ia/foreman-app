import { useState, useEffect, useCallback } from "react";
import { MessageSquare, Lock, ExternalLink } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso, fechaEn } from "./reglas";
import { cargarComentarios, comentar } from "./datos";

// LOS COMENTARIOS DE UN DOCUMENTO, en su ficha.
//
// Los escribe el equipo y los de afuera que tienen ese documento a la vista
// (por su enlace). Quien ve el plano ve sus comentarios; el que se marca «solo
// para el equipo» no sale por ningún enlace.
//
// Arriba dice quiénes de afuera lo están viendo, para saber quién va a leer
// lo que se escriba.

// Lo escribió un externo: tiene su enlace, o lo tuvo y se borró (queda sin autor del equipo).
const esExterno = c => !!c.acceso_id || !c.autor_id;
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

export default function Comentarios({ documento, quien, onCambio }) {
  const [comentarios, setComentarios] = useState([]);
  const [externos, setExternos] = useState([]);
  const [texto, setTexto] = useState("");
  const [interno, setInterno] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const documentoId = documento.id;
  const cargar = useCallback(async () => {
    const d = await cargarComentarios(documentoId);
    setComentarios(d.comentarios); setExternos(d.externos);
  }, [documentoId]);
  useEffect(() => { setTexto(""); setAviso(""); cargar(); }, [cargar]);

  async function enviar() {
    if (!texto.trim() || ocupado) return;
    setOcupado(true); setAviso("");
    const r = await comentar({ documento, texto, interno, quien });
    setOcupado(false);
    if (r.error) { setAviso(r.error); return; }
    setTexto("");
    await cargar();
    onCambio?.();
  }

  const hoy = fechaEn(0);
  const activos = externos.filter(e => estadoDelAcceso(e, hoy).vale);

  return (
    <div className="comentarios-del-documento" style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 5, display: "flex", alignItems: "center", gap: 5 }}>
        <MessageSquare size={11} /> COMENTARIOS{comentarios.length ? ` · ${comentarios.length}` : ""}
      </div>
      <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 12 }}>
        {!!activos.length && (
          <div className="lo-ven-de-afuera" style={{ fontSize: 11.5, color: colors.inkSoft, marginBottom: 9, display: "flex", alignItems: "flex-start", gap: 5, lineHeight: 1.5 }}>
            <ExternalLink size={12} style={{ flexShrink: 0, marginTop: 3 }} />
            <span>Lo ven externos: {activos.map(e => [e.nombre, e.empresa].filter(Boolean).join(" · ")).join("; ")}. Leen estos comentarios, salvo los marcados «solo para el equipo».</span>
          </div>
        )}
        {comentarios.map(c => (
          <div key={c.id} className="comentario" style={{ background: c.interno ? colors.warningSoft : esExterno(c) ? colors.brandSoft : colors.bg, borderRadius: 8, padding: "7px 10px", marginBottom: 6 }}>
            <div style={{ fontSize: 11, color: colors.inkSoft, marginBottom: 2, display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
              <b>{c.autor_nombre || (esExterno(c) ? "Externo" : "Equipo")}</b>
              {esExterno(c) ? <span>· externo</span> : null}
              {c.interno ? <span style={{ color: colors.warning, display: "inline-flex", alignItems: "center", gap: 3 }}><Lock size={10} /> solo para el equipo</span> : null}
              {c.revision ? <span>· sobre la rev. {c.revision}</span> : null}
              <span>· {fechaHora(c.created_at)}</span>
            </div>
            <div style={{ fontSize: 13, color: colors.ink, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{c.texto}</div>
          </div>
        ))}
        {!comentarios.length && <div style={{ fontSize: 12, color: colors.muted, marginBottom: 8 }}>Sin comentarios todavía.</div>}

        <textarea aria-label="Comentario" rows={2} value={texto} onChange={e => setTexto(e.target.value)} maxLength={4000}
          placeholder="Escribí un comentario o una observación…" style={{ ...inputStyle, resize: "vertical", marginBottom: 7 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Button variant="primary" size="sm" disabled={!texto.trim() || ocupado} onClick={enviar}>{ocupado ? "Enviando…" : "Comentar"}</Button>
          <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.inkSoft, cursor: "pointer" }}>
            <input type="checkbox" aria-label="Solo para el equipo" checked={interno} onChange={e => setInterno(e.target.checked)} />
            Solo para el equipo (no lo ve ningún externo)
          </label>
        </div>
        {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 7 }}>{aviso}</div>}
      </div>
    </div>
  );
}
