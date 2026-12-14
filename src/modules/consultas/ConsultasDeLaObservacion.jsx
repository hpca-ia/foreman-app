import { MessageCircleQuestion } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { estadoDice, plazoDe, hoyEn, fechaCorta, comoLlegoLaRespuesta } from "./reglas";

// EN UNA OBSERVACIÓN ABIERTA: «Consultar al diseñador», y las consultas que ya
// salieron de ella.
//
// Hernán, 13/12/2026: «Consultas y observaciones son distintos?? Podrían se
// rio mismo no?»; y el 14/12, de tres maneras dibujadas, «La A». No son lo
// mismo —la observación es algo que hay que arreglar en obra; la consulta,
// una pregunta al diseñador con su respuesta oficial—, pero una sale de la
// otra: se ve la fisura, y antes de arreglarla hay que preguntar cómo.
//
// El botón arma la consulta con la observación ya puesta (y su plano, si está
// marcada en uno). Después, cada una muestra a la otra.
//
// @param consultas    las que salieron de esta observación, la más nueva primero
// @param onAbrir      (id) => void: abre esa consulta, en la pestaña «Consultas»
// @param onConsultar  () => void: arma una nueva desde esta observación; sin él no hay botón

const COLOR_DEL_ESTADO = { abierta: colors.warning, respondida: colors.brand, cerrada: colors.success, anulada: colors.muted };

export default function ConsultasDeLaObservacion({ consultas = [], onAbrir, onConsultar, ocupado = false }) {
  const hoy = hoyEn();
  if (!consultas.length && !onConsultar) return null;
  return (
    <div className="consultas-de-la-observacion" style={{ marginBottom: 8, fontFamily: colors.font }}>
      {!!consultas.length && (
        <>
          <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4, display: "flex", alignItems: "center", gap: 5 }}>
            <MessageCircleQuestion size={11} /> {consultas.length === 1 ? "CONSULTA AL DISEÑADOR" : `CONSULTAS AL DISEÑADOR · ${consultas.length}`}
          </div>
          <div style={{ border: `1px solid ${colors.border}`, borderRadius: 8, padding: "1px 10px", marginBottom: 6, background: colors.bg }}>
            {consultas.map((c, i) => {
              const plazo = plazoDe(c, hoy);
              const llego = comoLlegoLaRespuesta(c);
              return (
                <div key={c.id} className="consulta-de-la-observacion" role="button" tabIndex={0} aria-label={`${c.codigo}: ${c.asunto}`}
                  onClick={() => onAbrir?.(c.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAbrir?.(c.id); } }}
                  style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", cursor: "pointer", flexWrap: "wrap" }}>
                  <b style={{ fontSize: 11.5, color: c.estado === "anulada" ? colors.muted : colors.brand, whiteSpace: "nowrap" }}>{c.codigo}</b>
                  <span style={{ flex: "1 1 160px", minWidth: 0, fontSize: 12, color: colors.ink, lineHeight: 1.4, overflowWrap: "anywhere" }}>
                    {c.asunto}
                    {c.responsable_nombre && <span style={{ color: colors.muted, fontSize: 11 }}> · a {c.responsable_nombre}</span>}
                  </span>
                  <span style={{ fontSize: 11.5, whiteSpace: "nowrap", color: plazo.tono === "vencida" ? colors.danger : plazo.tono === "pronto" ? colors.warning : colors.inkSoft, fontWeight: plazo.tono ? 700 : 400 }}>
                    {c.estado === "abierta" ? plazo.dice : llego ? `Respondida el ${fechaCorta(llego.dia, hoy)}` : ""}
                  </span>
                  <Badge color={COLOR_DEL_ESTADO[c.estado] || colors.muted}>{estadoDice(c.estado).toUpperCase()}</Badge>
                </div>
              );
            })}
          </div>
        </>
      )}
      {onConsultar && (
        <Button variant="outline" size="sm" disabled={ocupado} onClick={onConsultar}>
          <MessageCircleQuestion size={12} /> {consultas.length ? "Hacer otra consulta al diseñador" : "Consultar al diseñador"}
        </Button>
      )}
    </div>
  );
}
