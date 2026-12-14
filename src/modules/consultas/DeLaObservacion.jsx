import { useState, useEffect } from "react";
import { ClipboardList } from "lucide-react";
import { colors } from "../../theme/colors";
import Badge from "../../components/ui/Badge";
import VisorFotos from "../../components/VisorFotos";
import { ESTADOS_OBS } from "../observaciones/observaciones";
import { observacionDeLaConsulta } from "./datos";

// LA OBSERVACIÓN DE LA QUE SALIÓ UNA CONSULTA, en la ficha de la consulta.
//
// Hernán, 14/12/2026 («La A»): desde una observación se le consulta al
// diseñador, y después cada una muestra a la otra. Acá la consulta muestra la
// observación como está HOY —su estado y las fotos de cómo estaba—: la foto
// es lo que el diseñador necesita ver para responder.
//
// Las fotos no se copian a la consulta: son las de la observación. Si la
// observación se borra, la consulta sigue diciendo de dónde vino, por el
// título que guardó al nacer.
//
// @param consulta  con observacion_id y observacion_titulo
// @param onVer     () => void: lleva a la observación. Sin él no hay enlace.

const titulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font };
const COLOR = { danger: colors.danger, warning: colors.warning, success: colors.success, brand: colors.brand, muted: colors.muted };

export default function DeLaObservacion({ consulta, onVer }) {
  // undefined: cargando · null: ya no está · { observacion, fotos }
  const [datos, setDatos] = useState(undefined);
  const [mirando, setMirando] = useState(null);
  const observacionId = consulta.observacion_id;
  useEffect(() => {
    let sigue = true;
    setDatos(undefined);
    observacionDeLaConsulta(observacionId).then(d => { if (sigue) setDatos(d); }).catch(() => { if (sigue) setDatos(null); });
    return () => { sigue = false; };
  }, [observacionId]);

  const o = datos?.observacion || null;
  const fotos = datos?.fotos || [];
  const estado = o ? ESTADOS_OBS[o.estado] : null;
  const nombre = (o?.titulo || consulta.observacion_titulo || "").trim();
  const tira = fotos.map(f => ({ ...f, titulo: "Cómo estaba" }));

  return (
    <div className="de-la-observacion" style={{ background: colors.bg, borderRadius: 8, padding: "8px 10px", marginBottom: 9, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
        <span style={{ ...titulo, display: "inline-flex", alignItems: "center", gap: 5 }}><ClipboardList size={11} /> SALIÓ DE LA OBSERVACIÓN</span>
        {estado && <Badge color={COLOR[estado.color] || colors.muted}>{estado.label.toUpperCase()}</Badge>}
        {o && onVer && <button type="button" style={{ ...enlace, marginLeft: "auto" }} onClick={onVer}>Ver la observación</button>}
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, lineHeight: 1.45, marginTop: 3, overflowWrap: "anywhere" }}>{nombre}</div>
      {o && (o.ubicacion || o.detalle) && (
        <div style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.5, marginTop: 2, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {[o.ubicacion, o.detalle].filter(Boolean).join(" · ")}
        </div>
      )}
      {datos === null && <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>Esa observación ya no está en la lista.</div>}
      {!!fotos.length && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))", gap: 5, marginTop: 7 }}>
          {fotos.map((f, i) => (
            <button key={f.id} type="button" aria-label={`Ver la foto ${i + 1} de la observación`} onClick={() => setMirando(i)}
              style={{ padding: 0, border: "none", background: "none", cursor: "zoom-in", display: "block" }}>
              <img src={f.url} alt={f.descripcion || "Cómo estaba"} style={{ width: "100%", height: 72, objectFit: "cover", borderRadius: 6, border: `1px solid ${colors.border}`, display: "block" }} />
            </button>
          ))}
        </div>
      )}
      {o && !fotos.length && <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 3 }}>La observación no tiene fotos de cómo estaba.</div>}
      {mirando != null && <VisorFotos fotos={tira} indice={mirando} onIndice={setMirando} onCerrar={() => setMirando(null)} />}
    </div>
  );
}
