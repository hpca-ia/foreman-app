import { useState } from "react";
import { X, PenLine, Trash2, Ban, RotateCcw, Pencil } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import Badge from "../../../components/ui/Badge";
import { descartarCambio, volverAPendiente, corregirCambio } from "./datosDePlanos";
import { ESTADOS_DEL_CAMBIO, etiquetaDeCambio, etiquetaDeRonda, accionesDelCambio, sinDecir } from "./marcas";
import TextoDelCambio from "./TextoDelCambio";

// EL CAMBIO AL PLANO, AL TOCAR SU NÚMERO (M3) O SU DIBUJO.
//
// Qué hay que cambiar, quién lo pidió, quién lo cambia y en qué quedó:
// pendiente, incorporado en una versión nueva del plano, o descartado con su
// motivo. Se marca incorporado al empezar la revisión sobre la versión nueva;
// acá se corrige, se edita su dibujo —se le suma, se mueven o se cambian sus
// formas, se borran— o se descarta. En una revisión cerrada se ve como estaba
// ese día, y no se toca.
//
// El mark-up se guarda solo, sin pedir nada antes (10/12/2026: «no se queda
// grabado el mark up»): el que se dibujó sin escribir nada dice que está
// marcado en el plano, y acá se le dice qué hay que cambiar y quién lo cambia.

const fecha = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short" }) : "");

/**
 * @param abierta          se mira la revisión abierta y se puede marcar en ella
 * @param cerrada          se mira una revisión cerrada: solo se lee
 * @param estadoEnLaRonda  en una revisión cerrada, el estado que tenía ese día
 * @param revisiones       las versiones del documento, para decir en cuál se incorporó
 * @param conDibujoAca     si tiene dibujos en la revisión abierta
 * @param dibujo           el dibujo tocado de este cambio, para borrarlo
 * @param soloUnDibujo     es su único dibujo en la revisión abierta: no se borra, se descarta el cambio
 */
export default function TarjetaDeCambio({ cambio, quien, users = [], editable = false, abierta = false, cerrada = false, estadoEnLaRonda = null, ronda = null,
  revisiones = [], conDibujoAca = false, dibujo = null, puedeBorrarDibujo = false, soloUnDibujo = false, onBorrarDibujo, onDibujar, onCambio, onCerrar }) {
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const estado = (cerrada && estadoEnLaRonda) || cambio.estado;
  const e = ESTADOS_DEL_CAMBIO[estado] || ESTADOS_DEL_CAMBIO.pendiente;
  const hoy = ESTADOS_DEL_CAMBIO[cambio.estado];
  const puede = cerrada ? {} : accionesDelCambio(cambio, { editable, quienId: quien?.id, abierta, conDibujoAca });
  const version = revisiones.find(r => r.id === cambio.incorporado_en);
  const dice = estado === "incorporado" && version ? `Incorporado en la rev. ${version.revision}` : e.label;

  async function hacer(tarea) {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const error = await tarea();
    setOcupado(false);
    if (error) { setAviso(error); return; }
    await onCambio?.();
  }

  function descartar() {
    const motivo = window.prompt("¿Por qué se descarta este cambio?", "");
    if (motivo === null) return;
    if (!motivo.trim()) { setAviso("Para descartarlo hay que decir por qué."); return; }
    hacer(() => descartarCambio(cambio, motivo, quien));
  }

  // Todavía no dice qué hay que cambiar: se dibujó sin escribir nada.
  const falta = sinDecir(cambio);

  if (corrigiendo) {
    return (
      <TextoDelCambio users={users} cambio={cambio} dice={falta ? `Cambio ${etiquetaDeCambio(cambio)}: qué hay que cambiar` : `Corregir el cambio ${etiquetaDeCambio(cambio)}`}
        onGuardar={async datos => { const error = await corregirCambio(cambio, datos); if (!error) { setCorrigiendo(false); await onCambio?.(); } return error; }}
        onCancelar={() => setCorrigiendo(false)} />
    );
  }

  return (
    <div className="tarjeta-de-cambio">
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 6 }}>
        <span style={{ minWidth: 30, height: 24, padding: "0 5px", boxSizing: "border-box", borderRadius: 6, background: e.color, color: "#fff", fontSize: 11, fontWeight: 700,
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{etiquetaDeCambio(cambio)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: falta ? colors.inkSoft : colors.ink, lineHeight: 1.3, whiteSpace: "pre-wrap" }}>{cambio.texto}</div>
          <div style={{ fontSize: 11, color: colors.muted, marginTop: 2 }}>
            Cambio al plano · pedido por {cambio.creado_nombre || "—"} el {fecha(cambio.created_at)}
          </div>
        </div>
        <button aria-label="Cerrar el cambio" onClick={onCerrar} style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, padding: 2, display: "flex" }}><X size={16} /></button>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 7 }}>
        <Badge color={e.color}>{dice}</Badge>
        {cerrada && ronda && <span style={{ fontSize: 11.5, color: colors.inkSoft }}>así estaba en la {etiquetaDeRonda(ronda).toLowerCase()}{hoy && hoy !== e ? ` · hoy: ${hoy.label.toLowerCase()}` : ""}</span>}
        <span style={{ fontSize: 11.5, color: colors.inkSoft }}>{cambio.responsable_nombre ? `· lo cambia ${cambio.responsable_nombre}` : "· sin quién lo cambie"}</span>
      </div>
      {estado === "descartado" && cambio.motivo && (
        <div style={{ fontSize: 12, color: colors.ink, marginBottom: 7 }}><b style={{ color: colors.inkSoft }}>Por qué se descartó:</b> {cambio.motivo}</div>
      )}

      {dibujo && (
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 7, fontSize: 11.5, color: colors.inkSoft }}>
          <span>Dibujo de <b>{dibujo.creado_nombre || "—"}</b>{dibujo.viene_de ? " (viene de la revisión anterior)" : ""}</span>
          {puedeBorrarDibujo && <Button variant="secondary" size="sm" disabled={ocupado} onClick={onBorrarDibujo}><Trash2 size={12} /> Borrar este dibujo</Button>}
          {!puedeBorrarDibujo && soloUnDibujo && puede.descartar && <span>Es su único dibujo: para sacarlo, descartá el cambio.</span>}
        </div>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 5 }}>
        {puede.dibujar && <Button variant="secondary" size="sm" disabled={ocupado} onClick={onDibujar} title="Sumarle dibujos, o mover, cambiar y borrar los que tiene"><PenLine size={12} /> Editar el dibujo</Button>}
        {puede.corregir && (
          <Button variant={falta ? "primary" : "secondary"} size="sm" disabled={ocupado} onClick={() => setCorrigiendo(true)}
            title={falta ? "El dibujo ya está guardado: esto es para escribir qué hay que cambiar y quién lo cambia" : undefined}>
            <Pencil size={12} /> {falta ? "Decir qué hay que cambiar" : "Corregir"}
          </Button>
        )}
        {puede.descartar && <Button variant="secondary" size="sm" disabled={ocupado} onClick={descartar}><Ban size={12} /> Descartar</Button>}
        {puede.volver && <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => hacer(() => volverAPendiente(cambio))}><RotateCcw size={12} /> Volver a pendiente</Button>}
      </div>
      {!cerrada && estado === "pendiente" && (
        <div style={{ fontSize: 10.5, color: colors.muted }}>Cuando llegue la versión nueva del plano, al empezar la revisión siguiente se dice si la trae.</div>
      )}
      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 7 }}>{aviso}</div>}
    </div>
  );
}
