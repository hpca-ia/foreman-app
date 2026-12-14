import { useState, useEffect } from "react";
import { MessageCircleQuestion } from "lucide-react";
import { colors } from "../../theme/colors";
import Badge from "../../components/ui/Badge";
import { estadoDice, plazoDe, hoyEn, fechaCorta, comoLlegoLaRespuesta } from "./reglas";
import { consultasDelDocumento } from "./datos";

// LAS CONSULTAS SOBRE UN DOCUMENTO, en su ficha.
//
// Quien abre un plano ve si hay algo preguntado sobre él —y si ya se
// respondió— antes de construir con ese plano. Desde acá también se pregunta:
// la consulta nace con el documento y su revisión vigente ya puestos.
//
// @param onConsulta  ({ abrir: id, leadId } | { nueva: { leadId, documentoId } }) => void: lleva a la
//                    pestaña «Consultas» de ese proyecto, en Observaciones.

const COLOR_DEL_ESTADO = { abierta: colors.warning, respondida: colors.brand, cerrada: colors.success, anulada: colors.muted };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };

export default function ConsultasDelDocumento({ documento, onConsulta }) {
  const [consultas, setConsultas] = useState(null);
  const documentoId = documento.id;
  useEffect(() => {
    let sigue = true;
    setConsultas(null);
    consultasDelDocumento(documentoId).then(lista => { if (sigue) setConsultas(lista); });
    return () => { sigue = false; };
  }, [documentoId]);

  const hoy = hoyEn();
  const lista = consultas || [];
  return (
    <div className="consultas-del-documento" style={{ marginBottom: 14, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5, flexWrap: "wrap" }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, display: "flex", alignItems: "center", gap: 5, flex: 1 }}>
          <MessageCircleQuestion size={11} /> CONSULTAS SOBRE ESTE DOCUMENTO{lista.length ? ` · ${lista.length}` : ""}
        </div>
        <button type="button" style={enlace} onClick={() => onConsulta({ nueva: { leadId: documento.lead_id, documentoId } })}>Consultar sobre este documento</button>
      </div>
      <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "2px 12px" }}>
        {consultas === null && <div style={{ padding: "9px 0", fontSize: 12, color: colors.muted }}>Cargando…</div>}
        {consultas !== null && !lista.length && <div style={{ padding: "9px 0", fontSize: 12, color: colors.muted }}>Nadie preguntó nada sobre este documento todavía.</div>}
        {lista.map((c, i) => {
          const plazo = plazoDe(c, hoy);
          const llego = comoLlegoLaRespuesta(c);
          return (
            <div key={c.id} className="consulta-del-documento" role="button" tabIndex={0} aria-label={`${c.codigo}: ${c.asunto}`}
              onClick={() => onConsulta({ abrir: c.id, leadId: c.lead_id })} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onConsulta({ abrir: c.id, leadId: c.lead_id }); } }}
              style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 0", borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", cursor: "pointer", flexWrap: "wrap" }}>
              <b style={{ fontSize: 11.5, color: c.estado === "anulada" ? colors.muted : colors.brand, whiteSpace: "nowrap" }}>{c.codigo}</b>
              <span style={{ flex: "1 1 200px", minWidth: 0, fontSize: 12.5, color: colors.ink, lineHeight: 1.4 }}>
                {c.asunto}
                <span style={{ color: colors.muted, fontSize: 11 }}> · a {c.responsable_nombre}{c.documento_revision ? ` · sobre la rev. ${c.documento_revision}` : ""}</span>
              </span>
              <span style={{ fontSize: 11.5, whiteSpace: "nowrap", color: plazo.tono === "vencida" ? colors.danger : plazo.tono === "pronto" ? colors.warning : colors.inkSoft, fontWeight: plazo.tono ? 700 : 400 }}>
                {c.estado === "abierta" ? plazo.dice : llego ? `Respondida el ${fechaCorta(llego.dia, hoy)}` : ""}
              </span>
              <Badge color={COLOR_DEL_ESTADO[c.estado] || colors.muted}>{estadoDice(c.estado).toUpperCase()}</Badge>
            </div>
          );
        })}
      </div>
    </div>
  );
}
