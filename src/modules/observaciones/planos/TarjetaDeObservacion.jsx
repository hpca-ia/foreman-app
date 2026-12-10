import { useState, useEffect, useCallback, useRef } from "react";
import { Check, Eye, RotateCcw, Camera, Move, X, Wrench, PenLine, Trash2 } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import Badge from "../../../components/ui/Badge";
import { inputStyle } from "../../../components/ui/Input";
import { ESTADOS_OBS, PRIORIDADES_OBS, guardarObservacion, marcarResuelta, verificar, reabrir, subirFotoObs, enlacesDeFotosObs, responsablesDe, notasDe, anotar } from "../observaciones";
import { fotosDeLaObservacion } from "./datosDePlanos";
import { accionesDe, etiquetaDeRonda } from "./marcas";

// LA OBSERVACIÓN, AL TOCAR SU NÚMERO EN EL PLANO.
//
// Se trabaja igual que en la lista de Observaciones, con sus mismas funciones
// y sus mismas reglas (marcas.js → accionesDe): «La están arreglando», la foto
// de cómo quedó, «Resuelta»; y, para quien edita el proyecto, «La fui a ver:
// quedó bien» o «No quedó bien». Y se conversa.
//
// En una revisión cerrada se ve cómo estaba ese día, y no se toca: se trabaja
// en la abierta.

const fecha = f => (f ? new Date(String(f).length <= 10 ? `${f}T12:00:00` : f).toLocaleDateString("es-EC", { day: "numeric", month: "short" }) : "");

/**
 * @param cerrada          se mira una revisión cerrada: solo se lee
 * @param estadoEnLaRonda  en una revisión cerrada, el estado que tenía ese día
 * @param dibujo           el dibujo tocado de esta observación, para borrarlo
 * @param onVerFoto        abre una foto para mirarla y dibujar encima
 */
export default function TarjetaDeObservacion({ observacion: obs, numero, quien, entra = false, editable = false, cerrada = false, estadoEnLaRonda = null, ronda = null,
  puedeMover = false, onMover, puedeDibujar = false, onDibujar, dibujo = null, puedeBorrarDibujo = false, onBorrarDibujo, onVerFoto, onCambio, onCerrar }) {
  const [fotos, setFotos] = useState([]);
  const [enlaces, setEnlaces] = useState({});
  const [responsables, setResponsables] = useState([]);
  const [notas, setNotas] = useState([]);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const fotoRef = useRef(null);

  const obsId = obs.id;
  const cargar = useCallback(async () => {
    const [f, r, n] = await Promise.all([fotosDeLaObservacion(obsId), responsablesDe([obsId]), notasDe(obsId)]);
    setFotos(f); setResponsables(r[obsId] || []); setNotas(n);
    setEnlaces(await enlacesDeFotosObs(f));
  }, [obsId]);
  useEffect(() => { cargar(); }, [cargar]);

  const esMia = String(obs.responsable_id) === String(quien?.id) || responsables.some(r => String(r.usuario_id) === String(quien?.id));
  const puede = cerrada ? {} : accionesDe(obs, { editable, esMia, entra });
  const estado = ESTADOS_OBS[estadoEnLaRonda || obs.estado] || ESTADOS_OBS.abierta;
  const hoy = ESTADOS_OBS[obs.estado];
  const deLaSolucion = fotos.filter(f => f.momento === "solucion");

  async function hacer(tarea) {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const e = await tarea();
    setOcupado(false);
    if (e) { setAviso(typeof e === "string" ? e : e.error || "No se pudo."); return; }
    await cargar();
    await onCambio?.();
  }

  const foto = momento => (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {fotos.filter(f => f.momento === momento).map(f => (
        enlaces[f.id] ? (
          <button key={f.id} type="button" aria-label="Abrir la foto" onClick={() => onVerFoto?.(f)} title={entra ? "Abrir la foto para mirarla o dibujar encima" : "Abrir la foto"}
            style={{ padding: 0, border: "none", background: "none", cursor: "pointer" }}>
            <img src={enlaces[f.id]} alt="" style={{ width: 74, height: 74, objectFit: "cover", borderRadius: 6, border: `1px solid ${colors.border}`, display: "block" }} />
          </button>
        ) : null
      ))}
    </div>
  );

  return (
    <div className="tarjeta-de-observacion">
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6 }}>
        <span style={{ width: 24, height: 24, borderRadius: "50%", background: colors[estado.color] || colors.muted, color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{numero}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, lineHeight: 1.3 }}>{obs.titulo}</div>
          <div style={{ fontSize: 11, color: colors.muted, marginTop: 2 }}>
            Anotada por {obs.created_nombre || "—"} el {fecha(obs.fecha_visto || obs.created_at)}{obs.fecha_limite ? ` · para el ${fecha(obs.fecha_limite)}` : ""}
          </div>
        </div>
        <button aria-label="Cerrar la observación" onClick={onCerrar} style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, padding: 2, display: "flex" }}><X size={16} /></button>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 7 }}>
        <Badge color={colors[estado.color] || colors.muted}>{estado.label}</Badge>
        {cerrada && ronda && <span style={{ fontSize: 11.5, color: colors.inkSoft }}>así estaba en la {etiquetaDeRonda(ronda).toLowerCase()}{hoy && hoy !== estado ? ` · hoy: ${hoy.label.toLowerCase()}` : ""}</span>}
        {!cerrada && <span style={{ fontSize: 11.5, color: colors[PRIORIDADES_OBS[obs.prioridad]?.color] || colors.inkSoft, fontWeight: 600 }}>{PRIORIDADES_OBS[obs.prioridad]?.label || ""}</span>}
        {(responsables.length || obs.responsable_externo) && (
          <span style={{ fontSize: 11.5, color: colors.inkSoft }}>· {[...responsables.map(r => r.nombre), obs.responsable_externo].filter(Boolean).join(", ")}</span>
        )}
      </div>
      {obs.detalle && <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.5, marginBottom: 7, whiteSpace: "pre-wrap" }}>{obs.detalle}</div>}
      {fotos.some(f => f.momento === "problema") && <div style={{ marginBottom: 7 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, marginBottom: 3 }}>EL PROBLEMA</div>{foto("problema")}</div>}
      {!!deLaSolucion.length && <div style={{ marginBottom: 7 }}><div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, marginBottom: 3 }}>CÓMO QUEDÓ</div>{foto("solucion")}</div>}

      {dibujo && (
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 7, fontSize: 11.5, color: colors.inkSoft }}>
          <span>Dibujo de <b>{dibujo.creado_nombre || "—"}</b>{dibujo.viene_de ? " (viene de la revisión anterior)" : ""}</span>
          {puedeBorrarDibujo && <Button variant="secondary" size="sm" disabled={ocupado} onClick={onBorrarDibujo}><Trash2 size={12} /> Borrar este dibujo</Button>}
        </div>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 7 }}>
        {puede.enProceso && <Button variant="outline" size="sm" disabled={ocupado} onClick={() => hacer(() => guardarObservacion(obs.id, { estado: "en_proceso" }))}><Wrench size={12} /> La están arreglando</Button>}
        {puede.fotoDeComoQuedo && <Button variant="outline" size="sm" disabled={ocupado} onClick={() => fotoRef.current?.click()}><Camera size={12} /> Foto de cómo quedó</Button>}
        {puede.resuelta && (
          <Button variant="primary" size="sm" disabled={ocupado} onClick={() => {
            if (!deLaSolucion.length && !window.confirm("No hay foto de cómo quedó. ¿Marcarla resuelta igual?")) return;
            hacer(() => marcarResuelta(obs, quien));
          }}><Check size={12} /> Resuelta</Button>
        )}
        {puede.verificar && <Button variant="primary" size="sm" disabled={ocupado} onClick={() => hacer(() => verificar(obs, quien))}><Eye size={12} /> La fui a ver: quedó bien</Button>}
        {puede.reabrir && (
          <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => { const m = window.prompt("¿Qué sigue mal?", ""); if (m === null) return; hacer(() => reabrir(obs, quien, m)); }}>
            <RotateCcw size={12} /> No quedó bien
          </Button>
        )}
        {!cerrada && puedeDibujar && <Button variant="secondary" size="sm" disabled={ocupado} onClick={onDibujar}><PenLine size={12} /> Dibujar en esta</Button>}
        {!cerrada && puedeMover && <Button variant="secondary" size="sm" disabled={ocupado} onClick={onMover}><Move size={12} /> Correr el pin</Button>}
      </div>
      <input ref={fotoRef} aria-label="Foto de cómo quedó" type="file" accept="image/*" capture="environment" style={{ display: "none" }}
        onChange={e => { const f = e.target.files?.[0] || null; e.target.value = ""; if (f) hacer(async () => (await subirFotoObs(obs, f, { momento: "solucion", quien })).error || null); }} />

      {(!!notas.length || puede.anotar) && (
        <div className="notas-de-la-observacion" style={{ borderTop: `1px solid ${colors.neutralSoft}`, paddingTop: 7 }}>
          {notas.map(n => (
            <div key={n.id} style={{ fontSize: 12, color: colors.ink, padding: "3px 0", lineHeight: 1.45 }}>
              <b style={{ color: colors.inkSoft }}>{n.autor_nombre || "—"}{n.de_cliente ? " (cliente)" : ""}:</b> {n.texto}
            </div>
          ))}
          {puede.anotar && (
            <div style={{ display: "flex", gap: 6, marginTop: 5 }}>
              <input aria-label="Anotar algo" value={texto} onChange={e => setTexto(e.target.value)} placeholder="Anotar algo…" style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "6px 9px", fontSize: 12 }}
                onKeyDown={e => { if (e.key === "Enter" && texto.trim()) hacer(async () => { const r = await anotar(obs.id, texto, quien); if (!r) setTexto(""); return r; }); }} />
              <Button variant="outline" size="sm" disabled={!texto.trim() || ocupado} onClick={() => hacer(async () => { const r = await anotar(obs.id, texto, quien); if (!r) setTexto(""); return r; })}>Anotar</Button>
            </div>
          )}
        </div>
      )}
      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 7 }}>{aviso}</div>}
    </div>
  );
}
