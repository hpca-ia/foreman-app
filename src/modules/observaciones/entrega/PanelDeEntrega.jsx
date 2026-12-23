import { useState, lazy, Suspense } from "react";
import { FileText, Lock, LockOpen, Send, Trash2 } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import CompartirPlano from "../planos/CompartirPlano";
import { abrirPlano } from "../planos/dibujoDePlano";
import { fechaCorta, hoyLocal } from "../planos/marcas";
import {
  avanceDe, fraseDelAvance, detalleDelAvance, loQueDijoElClienteDeLaLista, avancePorResponsable, numerosDeLaLista, estaCerrada, SIN_RESPONSABLE,
  alBorrarLaListaDice, seBorroLaListaDice, losDe,
} from "./listaDeEntrega";
import { ESTADOS_DEL_PUNTO, ORDEN_DE_LOS_ESTADOS, tantosDice } from "./estadosDelPunto";
import { filasDeLaLista } from "./filasDeEntrega";
import { cerrarLaLista, abrirLaLista, loQueLlevaElPdf, loQueTieneLaLista, borrarLaLista } from "./datosDeEntrega";
import { armarPdfDeLaEntrega } from "./pdfDeEntrega";

// A quién se le manda la lista, y por dónde: se carga recién al abrirlo.
const MandarALosResponsables = lazy(() => import("./MandarALosResponsables"));

// EL PANEL DE LA LISTA DE ENTREGA, O PUNCH LIST (Hernán, 16/12/2026: «Sí punch list»).
//
// Va arriba de cada lista, en «Punch list» —su entrada del menú—, y dice lo que
// la lista sola no dice: cuánto falta —«faltan 7 de 32»—, a quién le falta, y
// deja sacarla en PDF, mandarla y cerrarla.
//
// FALTA lo que todavía no está CERRADO: «terminada» es que dicen que está, y en
// una entrega lo que vale es el visto bueno, el nuestro y el del cliente
// (estadosDelPunto.js). La barra y su leyenda van en los colores de los cinco
// estados.
//
// CERRAR LA LISTA es otra cosa: es terminar la visita. Ya no recibe
// observaciones, y las que tiene se siguen terminando y cerrando. La cierra y la vuelve a abrir quien
// edita el proyecto. No se pregunta con la ventana del navegador: en el iPad
// tapa la pantalla, y acá se ve qué pasa al cerrarla.
//
// MANDARLA A LOS RESPONSABLES (Hernán, 16/12/2026, la «A»): cada uno ve la lista
// entera, con lo suyo arriba. Los del equipo, en FOREMAN; los externos, por su
// enlace. La manda quien edita el proyecto (MandarALosResponsables.jsx).
//
// Y A CADA UNO, SOLO LO SUYO (Hernán, 23/12/2026: «la lista por responsables
// para poder enviar solo a cada quien sus responsabilidades»). En «Por
// responsable», cada persona tiene dos botones: «Ver lo suyo», que deja en la
// lista de abajo solo sus puntos, y «PDF de lo suyo», que arma el PDF con sus
// puntos y nada de los demás, para mandárselo por donde sea. Sirve para
// cualquiera: del equipo, un Externo con enlace o un nombre escrito a mano.
//
// BORRARLA ENTERA, PARA EMPEZAR DE NUEVO (Hernán, 22/12/2026: «quiero poder
// borrar la lista realizada, para empezar de nuevo»). Se lleva sus puntos, con
// todo lo suyo, y sus documentos: NO SE PUEDE DESHACER. Por eso se pregunta acá
// mismo, diciendo qué se va con los números que la lista tiene en la base en
// ese momento, y el botón no se prende hasta que quien la borra lo marca. La
// borra quien edita el proyecto, y solo si está abierta: una cerrada primero se
// vuelve a abrir (migración 522).

const chico = { fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 };
const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };
const enlaceChico = { background: "none", border: "none", padding: "2px 0", color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" };

/**
 * @param recorrido      el de la lista: { id, fecha, participantes, cerrada_at }
 * @param observaciones  las de esa lista, todas (también las verificadas y las anuladas)
 * @param fotos          { [observacion_id]: [foto] } y `responsables`, { [observacion_id]: [{ nombre }] }: los de la pantalla de Observaciones
 * @param editable       edita el proyecto: puede cerrarla, volver a abrirla, mandársela a los responsables y borrarla entera
 * @param onBorrada      (frase) cuando la lista se borró: la dice la pantalla, porque este panel se va con la lista
 * @param users          los del equipo, como los tiene la app: [{ id, name, email }]
 * @param conPlanos      esta persona tiene la pestaña «Planos» de Observaciones («Gestión técnica (CDE)»): a quien tiene
 *                       solo el punch list no se le nombra un lugar al que no entra
 * @param deQuien        de quién se está viendo la lista de abajo (el nombre de «Por responsable»), o nada si se ve toda
 * @param onDeQuien      (nombre | null) elegir de quién se ve
 */
export default function PanelDeEntrega({ lead, recorrido, observaciones = [], fotos = {}, responsables = {}, puntos = {}, users = [], editable = false, quien = null, verAnteriores = true, conPlanos = true,
  deQuien = null, onDeQuien = null, onCambio, onBorrada }) {
  const [soloLoQueFalta, setSoloLoQueFalta] = useState(false);
  const [mandando, setMandando] = useState(null);
  const [aLosResponsables, setALosResponsables] = useState(false);
  const [preguntando, setPreguntando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  // Borrarla: nada, { leyendo } mientras se mira qué tiene, o { puntos, documentos, sinPasar }.
  const [porBorrar, setPorBorrar] = useState(null);
  const [entendido, setEntendido] = useState(false);

  const avance = avanceDe(observaciones, puntos);
  const porQuien = avancePorResponsable(observaciones, responsables);
  const cerrada = estaCerrada(recorrido);
  const delCliente = loQueDijoElClienteDeLaLista(avance);
  const hecho = avance.total ? Math.round((avance.cerradas / avance.total) * 100) : 0;
  // Cuántos hay en cada uno de los cinco estados, para la barra y su leyenda.
  const porEstado = { abierta: avance.abiertas, ejecutando: avance.ejecutando, terminada: avance.terminadas, cerrada: avance.cerradas, cancelada: avance.canceladas };
  const lista = avance.total > 0 && !avance.faltan;

  // El PDF de la lista: toda, o solo lo que falta. Con un nombre, el de esa persona: solo sus puntos, con los
  // números de la lista entera.
  async function armarElPdf(deEl = "") {
    if (mandando) return;
    setMandando({ armando: "Armando el PDF…", deEl });
    try {
      const numeros = numerosDeLaLista(observaciones);
      const suyas = losDe(observaciones, responsables, deEl);
      const filas = filasDeLaLista(suyas, { responsables, fotos, puntos, numeros, soloLoQueFalta });
      const { enlaces, hojas } = await loQueLlevaElPdf({ leadId: lead.id, filas, verAnteriores });
      const pdf = await armarPdfDeLaEntrega({
        proyecto: lead?.nombre || "", recorrido, observaciones: suyas, puntos, filas, numeros, responsables, enlaces, hojas, abrir: abrirPlano, soloLoQueFalta, deQuien: deEl, quien,
        alAvanzar: armando => setMandando(m => (m && !m.pdf ? { armando, deEl } : m)),
      });
      // Si se cerró mientras se armaba, no se abre solo.
      setMandando(m => (m ? { pdf, deEl } : m));
    } catch {
      setMandando(m => (m ? { error: "No se pudo armar el PDF. Probá de nuevo.", deEl } : m));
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

  // Antes de preguntar se lee de la base qué tiene la lista: el número que se dice es el que se va a borrar.
  async function preguntarSiSeBorra() {
    if (ocupado || porBorrar) return;
    setAviso(""); setPreguntando(false); setEntendido(false); setPorBorrar({ leyendo: true });
    const tiene = await loQueTieneLaLista(recorrido);
    if (tiene.error) { setPorBorrar(null); setAviso(`No se pudo: ${tiene.error}`); return; }
    setPorBorrar(tiene);
  }

  async function borrarla() {
    if (ocupado || !porBorrar || porBorrar.leyendo || !entendido) return;
    setOcupado(true); setAviso("");
    const r = await borrarLaLista(recorrido, { puntos: porBorrar.puntos, quien });
    if (r.error) {
      // No se borró nada. Si fue porque la lista cambió, se vuelve a leer para que se vea como está.
      setOcupado(false); setPorBorrar(null); setEntendido(false); setAviso(`No se borró: ${r.error}`);
      await onCambio?.();
      return;
    }
    onBorrada?.(seBorroLaListaDice(fechaCorta(recorrido.fecha), r));
    // La lista ya no está: al volver a leer, la pantalla pasa a otra lista o a empezar una. Hasta entonces, nada se toca.
    await onCambio?.();
    setOcupado(false); setPorBorrar(null);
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
          {/* La barra, en los colores de los estados: primero lo cerrado, después lo terminado, lo que se está ejecutando y lo abierto. */}
          <div role="progressbar" aria-label="Avance de la lista" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hecho}
            style={{ display: "flex", height: 7, background: colors.neutralSoft, borderRadius: 4, overflow: "hidden", margin: "7px 0 5px" }}>
            {["cerrada", "terminada", "ejecutando", "abierta"].map(e => (porEstado[e] > 0
              ? <div key={e} data-estado={e} style={{ width: `${(porEstado[e] / avance.total) * 100}%`, height: "100%", background: ESTADOS_DEL_PUNTO[e].tinta }} />
              : null))}
          </div>
          <div className="por-estado" aria-label={detalleDelAvance(avance)} style={{ ...chico, display: "flex", gap: "3px 12px", flexWrap: "wrap" }}>
            {ORDEN_DE_LOS_ESTADOS.map(e => (porEstado[e] > 0 ? (
              <span key={e} data-estado={e} title={ESTADOS_DEL_PUNTO[e].pista} style={{ display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
                <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: ESTADOS_DEL_PUNTO[e].tinta, flexShrink: 0 }} />
                {tantosDice(e, porEstado[e])}
              </span>
            ) : null))}
          </div>
        </>
      )}
      {delCliente && <div style={chico}>{delCliente}.</div>}

      {porQuien.length > 0 && (
        <div className="por-responsable" style={{ marginTop: 10 }}>
          <div style={{ ...rotulo, marginBottom: 3 }}>POR RESPONSABLE</div>
          {porQuien.map(g => {
            const viendolo = deQuien === g.nombre;
            const sinNadie = g.nombre === SIN_RESPONSABLE;
            return (
              <div key={g.nombre} className="un-responsable" data-viendolo={viendolo ? "si" : undefined}
                style={{ display: "flex", alignItems: "center", gap: "3px 10px", flexWrap: "wrap", fontSize: 12.5, padding: "5px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
                <span style={{ flex: "1 1 150px", minWidth: 0, fontWeight: 600, overflowWrap: "anywhere", color: sinNadie ? colors.warning : colors.ink }}>{g.nombre}</span>
                <span style={{ whiteSpace: "nowrap", color: g.faltan ? colors.inkSoft : colors.success }}>
                  {g.faltan ? `${g.faltan === 1 ? "falta 1" : `faltan ${g.faltan}`} de ${g.total}` : g.total === 1 ? "la suya está cerrada" : `sus ${g.total} están cerradas`}
                </span>
                {/* SOLO LO DE ESTA PERSONA: verlo abajo, o sacarlo en un PDF para mandárselo. */}
                <span style={{ display: "inline-flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  {onDeQuien && (
                    <button type="button" className="ver-lo-suyo" aria-pressed={viendolo} onClick={() => onDeQuien(viendolo ? null : g.nombre)}
                      style={{ ...enlaceChico, ...(viendolo ? { color: "#fff", background: colors.brand, borderRadius: 12, padding: "2px 9px" } : {}) }}>
                      {viendolo ? "Viendo lo suyo ✕" : sinNadie ? "Verlos" : "Ver lo suyo"}
                    </button>
                  )}
                  <button type="button" className="pdf-de-lo-suyo" disabled={!!mandando} onClick={() => armarElPdf(g.nombre)} style={enlaceChico}>
                    <FileText size={11} /> {sinNadie ? "PDF de esos" : "PDF de lo suyo"}
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: "flex", gap: "8px 10px", flexWrap: "wrap", alignItems: "center", marginTop: 11 }}>
        <Button variant="primary" size="sm" disabled={!observaciones.length || !!mandando} onClick={() => armarElPdf()}><FileText size={13} /> PDF de la lista</Button>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, color: colors.inkSoft, cursor: "pointer" }}>
          <input type="checkbox" checked={soloLoQueFalta} onChange={e => setSoloLoQueFalta(e.target.checked)} /> Solo lo que falta
        </label>
        {editable && !aLosResponsables && (
          <Button variant="outline" size="sm" disabled={!observaciones.length} onClick={() => setALosResponsables(true)}><Send size={12} /> Mandar a los responsables</Button>
        )}
        {editable && !cerrada && !preguntando && (
          <Button variant="secondary" size="sm" style={{ marginLeft: "auto" }} disabled={ocupado} onClick={() => { setPorBorrar(null); setPreguntando(true); }}><Lock size={12} /> Cerrar la lista</Button>
        )}
        {editable && cerrada && (
          <Button variant="secondary" size="sm" style={{ marginLeft: "auto" }} disabled={ocupado} onClick={() => cambiar(abrirLaLista)}><LockOpen size={12} /> Volver a abrirla</Button>
        )}
        {/* Una lista cerrada no se borra: cerrarla es decir que esa visita terminó. Primero se vuelve a abrir. */}
        {editable && !cerrada && !porBorrar && (
          <Button variant="danger" size="sm" className="borrar-la-lista" style={preguntando ? { marginLeft: "auto" } : undefined} disabled={ocupado} onClick={preguntarSiSeBorra}><Trash2 size={12} /> Borrar la lista</Button>
        )}
      </div>

      {preguntando && (
        <div role="alertdialog" aria-label="Cerrar la lista de entrega"
          style={{ marginTop: 9, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "9px 11px" }}>
          <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.45, marginBottom: 7 }}>
            Al cerrarla, la lista ya no recibe puntos nuevos. Los que tiene se siguen terminando, y cerrando con sus vistos buenos. Se puede volver a abrir.
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <Button variant="primary" size="sm" disabled={ocupado} onClick={() => cambiar(cerrarLaLista)}>{ocupado ? "Cerrando…" : "Sí, cerrarla"}</Button>
            <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setPreguntando(false)}>No</Button>
          </div>
        </div>
      )}

      {porBorrar && (
        <div role="alertdialog" aria-label="Borrar la lista entera" className="borrar-la-lista-pregunta"
          style={{ marginTop: 9, background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 8, padding: "10px 12px" }}>
          {porBorrar.leyendo ? <div style={chico}>Mirando qué tiene la lista…</div> : (
            <>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: colors.danger, marginBottom: 4 }}>¿Borrar esta lista entera?</div>
              {alBorrarLaListaDice(porBorrar, avance).map(frase => (
                <div key={frase} style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>{frase}</div>
              ))}
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 600, color: colors.ink, margin: "10px 0 9px", cursor: "pointer" }}>
                <input type="checkbox" checked={entendido} disabled={ocupado} onChange={e => setEntendido(e.target.checked)} style={{ width: 18, height: 18, margin: 0, flexShrink: 0 }} />
                Sí, quiero borrarla. Sé que no se puede deshacer.
              </label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Button variant="danger" size="sm" disabled={!entendido || ocupado} onClick={borrarla}><Trash2 size={12} /> {ocupado ? "Borrando…" : "Borrar la lista"}</Button>
                <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => { setPorBorrar(null); setEntendido(false); }}>No, dejarla</Button>
              </div>
            </>
          )}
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
          ? "La lista está cerrada: ya no recibe observaciones. Las que tiene se siguen terminando y cerrando."
          : `Cada cosa que se anote acá es un punto de la lista.${conPlanos ? " También se puede anotar desde un plano —en Observaciones, pestaña «Planos»—, eligiendo esta lista en «De qué recorrida»." : ""}`}
        {" "}Falta lo que todavía no está cerrado: un punto se cierra con nuestro visto bueno y el del cliente, que lo da en su enlace cuando el punto ya está terminado.
        {" "}Cada responsable la ve entera: el equipo, en FOREMAN; un externo, por su enlace.
        {porQuien.length > 0 && " Para mandarle a alguien solo lo suyo: «PDF de lo suyo», en «Por responsable»."}
      </div>

      {mandando && (
        <CompartirPlano fija
          dice={mandando.deEl ? (mandando.deEl === SIN_RESPONSABLE ? "Mandar los puntos sin responsable" : `Mandar lo de ${mandando.deEl}`) : "Mandar la lista de entrega"}
          trae={mandando.deEl
            ? "Trae solo esos puntos, con sus fotos y, de cada plano, la hoja con sus pines numerados. Los números son los de la lista entera."
            : "Trae la lista con sus fotos y, de cada plano, la hoja con sus pines numerados."}
          armando={mandando.armando} pdf={mandando.pdf} error={mandando.error} onCerrar={() => setMandando(null)} />
      )}
    </div>
  );
}
