import { useState, lazy, Suspense } from "react";
import { FileText, Lock, LockOpen, Send } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import CompartirPlano from "../planos/CompartirPlano";
import { abrirPlano } from "../planos/dibujoDePlano";
import { fechaCorta, hoyLocal } from "../planos/marcas";
import {
  avanceDe, fraseDelAvance, detalleDelAvance, loQueDijoElClienteDeLaLista, avancePorResponsable, numerosDeLaLista, estaCerrada, SIN_RESPONSABLE,
} from "./listaDeEntrega";
import { filasDeLaLista } from "./filasDeEntrega";
import { cerrarLaLista, abrirLaLista, loQueLlevaElPdf } from "./datosDeEntrega";
import { armarPdfDeLaEntrega } from "./pdfDeEntrega";

// A quién se le manda la lista, y por dónde: se carga recién al abrirlo.
const MandarALosResponsables = lazy(() => import("./MandarALosResponsables"));

// EL PANEL DE LA LISTA DE ENTREGA, O PUNCH LIST (Hernán, 16/12/2026: «Sí punch list»).
//
// Va arriba de cada lista, en «Punch list» —su entrada del menú—, y dice lo que
// la lista sola no dice: cuánto falta —«faltan 7 de 32»—, a quién le falta, y
// deja sacarla en PDF, mandarla y cerrarla.
//
// FALTA lo que todavía no está verificado: «resuelta» es que dicen que está, y
// en una entrega lo que vale es que alguien fue a verlo.
//
// CERRARLA es terminar la visita: ya no recibe observaciones, y las que tiene
// se siguen resolviendo y verificando. La cierra y la vuelve a abrir quien
// edita el proyecto. No se pregunta con la ventana del navegador: en el iPad
// tapa la pantalla, y acá se ve qué pasa al cerrarla.
//
// MANDARLA A LOS RESPONSABLES (Hernán, 16/12/2026, la «A»): cada uno ve la lista
// entera, con lo suyo arriba. Los del equipo, en FOREMAN; los externos, por su
// enlace. La manda quien edita el proyecto (MandarALosResponsables.jsx).

const chico = { fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 };
const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };

/**
 * @param recorrido      el de la lista: { id, fecha, participantes, cerrada_at }
 * @param observaciones  las de esa lista, todas (también las verificadas y las anuladas)
 * @param fotos          { [observacion_id]: [foto] } y `responsables`, { [observacion_id]: [{ nombre }] }: los de la pantalla de Observaciones
 * @param editable       edita el proyecto: puede cerrarla, volver a abrirla y mandársela a los responsables
 * @param users          los del equipo, como los tiene la app: [{ id, name, email }]
 * @param conPlanos      esta persona tiene la pestaña «Planos» de Observaciones («Gestión técnica (CDE)»): a quien tiene
 *                       solo el punch list no se le nombra un lugar al que no entra
 */
export default function PanelDeEntrega({ lead, recorrido, observaciones = [], fotos = {}, responsables = {}, puntos = {}, users = [], editable = false, quien = null, verAnteriores = true, conPlanos = true, onCambio }) {
  const [soloLoQueFalta, setSoloLoQueFalta] = useState(false);
  const [mandando, setMandando] = useState(null);
  const [aLosResponsables, setALosResponsables] = useState(false);
  const [preguntando, setPreguntando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  const avance = avanceDe(observaciones);
  const porQuien = avancePorResponsable(observaciones, responsables);
  const cerrada = estaCerrada(recorrido);
  const delCliente = loQueDijoElClienteDeLaLista(avance);
  const hecho = avance.total ? Math.round((avance.verificadas / avance.total) * 100) : 0;
  const lista = avance.total > 0 && !avance.faltan;

  // El PDF de la lista: toda, o solo lo que falta.
  async function armarElPdf() {
    if (mandando) return;
    setMandando({ armando: "Armando el PDF…" });
    try {
      const numeros = numerosDeLaLista(observaciones);
      const filas = filasDeLaLista(observaciones, { responsables, fotos, puntos, numeros, soloLoQueFalta });
      const { enlaces, hojas } = await loQueLlevaElPdf({ leadId: lead.id, filas, verAnteriores });
      const pdf = await armarPdfDeLaEntrega({
        proyecto: lead?.nombre || "", recorrido, observaciones, filas, numeros, responsables, enlaces, hojas, abrir: abrirPlano, soloLoQueFalta, quien,
        alAvanzar: armando => setMandando(m => (m && !m.pdf ? { armando } : m)),
      });
      // Si se cerró mientras se armaba, no se abre solo.
      setMandando(m => (m ? { pdf } : m));
    } catch {
      setMandando(m => (m ? { error: "No se pudo armar el PDF. Probá de nuevo." } : m));
    }
  }

  async function cambiar(fn) {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    const error = await fn(recorrido);
    setOcupado(false);
    setPreguntando(false);
    if (error) { setAviso(`No se pudo: ${error}`); return; }
    await onCambio?.();
  }

  return (
    <div className="panel-de-entrega" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 13, marginBottom: 12, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "2px 8px", flexWrap: "wrap", marginBottom: 3 }}>
        <span style={{ ...rotulo, color: colors.brand }}>LISTA DE ENTREGA · PUNCH LIST</span>
        <span style={{ fontSize: 11.5, color: colors.muted }}>
          {fechaCorta(recorrido.fecha)}{recorrido.participantes ? ` · con ${recorrido.participantes}` : ""}
        </span>
        {cerrada && (
          <span className="lista-cerrada" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: colors.inkSoft, whiteSpace: "nowrap" }}>
            <Lock size={11} /> Cerrada el {fechaCorta(hoyLocal(new Date(recorrido.cerrada_at)))}
          </span>
        )}
      </div>

      <div className="cuanto-falta" style={{ fontSize: 19, fontWeight: 700, color: lista ? colors.success : colors.ink, lineHeight: 1.25 }}>{fraseDelAvance(avance)}</div>
      {avance.total > 0 && (
        <>
          <div role="progressbar" aria-label="Avance de la lista" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hecho}
            style={{ height: 7, background: colors.neutralSoft, borderRadius: 4, overflow: "hidden", margin: "7px 0 5px" }}>
            <div style={{ width: `${hecho}%`, height: "100%", background: colors.success }} />
          </div>
          <div style={chico}>{detalleDelAvance(avance)}</div>
        </>
      )}
      {delCliente && <div style={chico}>{delCliente}.</div>}

      {porQuien.length > 0 && (
        <div className="por-responsable" style={{ marginTop: 10 }}>
          <div style={{ ...rotulo, marginBottom: 3 }}>POR RESPONSABLE</div>
          {porQuien.map(g => (
            <div key={g.nombre} style={{ display: "flex", alignItems: "baseline", gap: 8, fontSize: 12.5, padding: "4px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
              <span style={{ flex: 1, minWidth: 0, fontWeight: 600, overflowWrap: "anywhere", color: g.nombre === SIN_RESPONSABLE ? colors.warning : colors.ink }}>{g.nombre}</span>
              <span style={{ whiteSpace: "nowrap", color: g.faltan ? colors.inkSoft : colors.success }}>
                {g.faltan ? `${g.faltan === 1 ? "falta 1" : `faltan ${g.faltan}`} de ${g.total}` : g.total === 1 ? "la suya está verificada" : `sus ${g.total} están verificadas`}
              </span>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: "8px 10px", flexWrap: "wrap", alignItems: "center", marginTop: 11 }}>
        <Button variant="primary" size="sm" disabled={!observaciones.length || !!mandando} onClick={armarElPdf}><FileText size={13} /> PDF de la lista</Button>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: colors.inkSoft, cursor: "pointer" }}>
          <input type="checkbox" checked={soloLoQueFalta} onChange={e => setSoloLoQueFalta(e.target.checked)} /> Solo lo que falta
        </label>
        {editable && !aLosResponsables && (
          <Button variant="outline" size="sm" disabled={!observaciones.length} onClick={() => setALosResponsables(true)}><Send size={12} /> Mandar a los responsables</Button>
        )}
        {editable && !cerrada && !preguntando && (
          <Button variant="secondary" size="sm" style={{ marginLeft: "auto" }} disabled={ocupado} onClick={() => setPreguntando(true)}><Lock size={12} /> Cerrar la lista</Button>
        )}
        {editable && cerrada && (
          <Button variant="secondary" size="sm" style={{ marginLeft: "auto" }} disabled={ocupado} onClick={() => cambiar(abrirLaLista)}><LockOpen size={12} /> Volver a abrirla</Button>
        )}
      </div>

      {preguntando && (
        <div role="alertdialog" aria-label="Cerrar la lista de entrega"
          style={{ marginTop: 9, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "9px 11px" }}>
          <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.45, marginBottom: 7 }}>
            Al cerrarla, la lista ya no recibe observaciones. Las que tiene se siguen resolviendo y verificando. Se puede volver a abrir.
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <Button variant="primary" size="sm" disabled={ocupado} onClick={() => cambiar(cerrarLaLista)}>{ocupado ? "Cerrando…" : "Sí, cerrarla"}</Button>
            <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setPreguntando(false)}>No</Button>
          </div>
        </div>
      )}

      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.warning, marginTop: 8 }}>{aviso}</div>}

      {editable && aLosResponsables && (
        <Suspense fallback={<div style={{ ...chico, marginTop: 10 }}>Cargando…</div>}>
          <MandarALosResponsables lead={lead} recorrido={recorrido} observaciones={observaciones} responsables={responsables} users={users} quien={quien}
            onCambio={onCambio} onCerrar={() => setALosResponsables(false)} />
        </Suspense>
      )}

      <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 9, lineHeight: 1.5 }}>
        {cerrada
          ? "Está cerrada: ya no recibe observaciones. Las que tiene se siguen resolviendo y verificando."
          : `Cada cosa que se anote acá es un punto de la lista.${conPlanos ? " También se puede anotar desde un plano —en Observaciones, pestaña «Planos»—, eligiendo esta lista en «De qué recorrida»." : ""}`}
        {" "}Falta lo que todavía no está verificado. El cliente la ve por su enlace y da por bueno cada punto ya arreglado.
        {" "}Cada responsable la ve entera: el equipo, en FOREMAN; un externo, por su enlace.
      </div>

      {mandando && (
        <CompartirPlano fija dice="Mandar la lista de entrega" trae="Trae la lista con sus fotos y, de cada plano, la hoja con sus pines numerados."
          armando={mandando.armando} pdf={mandando.pdf} error={mandando.error} onCerrar={() => setMandando(null)} />
      )}
    </div>
  );
}
