import { useState, lazy, Suspense } from "react";
import { Copy, FileText, Link2, Lock, LockOpen, Send, Trash2 } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";
import CompartirPlano from "../planos/CompartirPlano";
import EnlaceDelCliente from "../EnlaceDelCliente";
import { abrirPlano } from "../planos/dibujoDePlano";
import { fechaCorta, hoyLocal } from "../planos/marcas";
import {
  avanceDe, fraseDelAvance, detalleDelAvance, loQueDijoElClienteDeLaLista, avancePorResponsable, numerosDeLaLista, estaCerrada, SIN_RESPONSABLE,
  alBorrarLaListaDice, seBorroLaListaDice, losDe, aCadaResponsableDice,
} from "./listaDeEntrega";
import { ESTADOS_DEL_PUNTO, ORDEN_DE_LOS_ESTADOS, tantosDice } from "./estadosDelPunto";
import { filasDeLaLista } from "./filasDeEntrega";
import { cerrarLaLista, abrirLaLista, loQueLlevaElPdf, loQueTieneLaLista, borrarLaLista, duplicarLaLista, nombrarLaLista } from "./datosDeEntrega";
import { LARGO_DEL_NOMBRE, nombreDeLaLista, nombresDeLasOtras, hayOtraLista, nombresParaDuplicar, porQueNoEsNombre, porQueNoSeDuplica, seDuplicoDice } from "./nombreDeLaLista";
import { armarPdfDeLaEntrega } from "./pdfDeEntrega";
import { VER_EL_PUNCH_LIST } from "./punchListDelCliente";

// A quién se le manda la lista, y por dónde: se carga recién al abrirlo.
const MandarALosResponsables = lazy(() => import("./MandarALosResponsables"));

// EL PANEL DE LA LISTA DE ENTREGA, O PUNCH LIST (Hernán, 16/12/2026: «Sí punch list»).
//
// Va arriba de cada lista, en «Punch list» —su entrada del menú—, y dice lo que
// la lista sola no dice: cuánto falta —«faltan 7 de 32 · 3 esperan visto bueno»—, a quién le falta, y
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
//
// DUPLICARLA, PARA PROPONER DOS OPCIONES (Hernán, 22/12/2026: «poder duplicar un
// punch list por si quieres proponer dos opciones de gestión»; y 23/12: «ver el
// cliente las dos op»). Arma otra lista igual —puntos, fotos, responsables y
// comentarios— y le pone un NOMBRE a cada una, para no confundirlas: las dos
// son del mismo día. Las dos son listas de verdad: las ven el equipo, el
// cliente y los Externos. La que no se elige se borra con «Borrar la lista».
// El nombre va arriba, al lado de la fecha, y se puede cambiar (migración 525;
// nombreDeLaLista.js).
//
// EL ENLACE DEL CLIENTE, TAMBIÉN ACÁ (Hernán, 23/12/2026: «cmo comparto el link
// de punch list al cliente, para que vean los avances y fotos grandes.. ahora
// solo puedo cpmpratir el pdf»). Al lado del PDF, «Enlace del cliente» abre el
// mismo cuadro de Observaciones → «Para aprobar»: es el enlace del proyecto, uno
// solo. El que se copia desde acá lleva una marca para que la página del cliente
// le abra en su punch list (punchListDelCliente.js). Lo ve quien edita el
// proyecto, igual que allá.

const chico = { fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 };
const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };
const enlaceChico = { background: "none", border: "none", padding: "2px 0", color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" };

/**
 * @param recorrido      el de la lista: { id, fecha, participantes, cerrada_at }
 * @param observaciones  las de esa lista, todas (también las verificadas y las anuladas)
 * @param fotos          { [observacion_id]: [foto] } y `responsables`, { [observacion_id]: [{ nombre }] }: los de la pantalla de Observaciones
 * @param editable       edita el proyecto: puede cerrarla, volver a abrirla, mandársela a los responsables y borrarla entera
 * @param onBorrada      (frase) cuando la lista se borró: la dice la pantalla, porque este panel se va con la lista
 * @param listas         las listas de entrega del proyecto, para que dos no se llamen igual
 * @param onDuplicada    ({ recorrida, frase }) cuando se duplicó: la pantalla pasa a la copia y dice la frase
 * @param users          los del equipo, como los tiene la app: [{ id, name, email }]
 * @param conPlanos      esta persona tiene la pestaña «Planos» de Observaciones («Gestión técnica (CDE)»): a quien tiene
 *                       solo el punch list no se le nombra un lugar al que no entra
 * @param deQuien        de quién se está viendo la lista de abajo (el nombre de «Por responsable»), o nada si se ve toda
 * @param onDeQuien      (nombre | null) elegir de quién se ve
 */
export default function PanelDeEntrega({ lead, recorrido, observaciones = [], fotos = {}, responsables = {}, puntos = {}, users = [], editable = false, quien = null, verAnteriores = true, conPlanos = true,
  deQuien = null, onDeQuien = null, onCambio, onBorrada, listas = [], onDuplicada }) {
  const [soloLoQueFalta, setSoloLoQueFalta] = useState(false);
  const [mandando, setMandando] = useState(null);
  const [aLosResponsables, setALosResponsables] = useState(false);
  const [preguntando, setPreguntando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  // Borrarla: nada, { leyendo } mientras se mira qué tiene, o { puntos, documentos, sinPasar }.
  const [porBorrar, setPorBorrar] = useState(null);
  const [entendido, setEntendido] = useState(false);
  // Duplicarla: nada, o los dos nombres que se están escribiendo { nombre, copia }. Y cambiarle el nombre: nada, o el texto.
  const [duplicando, setDuplicando] = useState(null);
  const [nombrando, setNombrando] = useState(null);
  // El cuadro del enlace del cliente, abierto o no.
  const [conElEnlace, setConElEnlace] = useState(false);
  const comoSeLlama = nombreDeLaLista(recorrido);
  const lasOtras = nombresDeLasOtras(listas, recorrido);

  const avance = avanceDe(observaciones, puntos);
  const porQuien = avancePorResponsable(observaciones, responsables);
  const cerrada = estaCerrada(recorrido);
  const delCliente = loQueDijoElClienteDeLaLista(avance);
  const hecho = avance.total ? Math.round((avance.cerradas / avance.total) * 100) : 0;
  // Cuántos hay en cada uno de los seis estados, para la barra y su leyenda.
  const porEstado = { abierta: avance.abiertas, confirmar: avance.porConfirmar, ejecutando: avance.ejecutando, terminada: avance.terminadas, cerrada: avance.cerradas, cancelada: avance.canceladas };
  // COMPLETA, en verde: recién cuando no queda nada sin cerrar. Con todo terminado todavía esperan el visto bueno.
  const lista = avance.total > 0 && !avance.sinCerrar;

  // El PDF de la lista: toda, o solo lo que está sin cerrar. Con un nombre, el de esa persona: solo sus puntos, con los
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
    setAviso(""); setPreguntando(false); setDuplicando(null); setEntendido(false); setPorBorrar({ leyendo: true });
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
    onBorrada?.(seBorroLaListaDice(fechaCorta(recorrido.fecha), r, comoSeLlama));
    // La lista ya no está: al volver a leer, la pantalla pasa a otra lista o a empezar una. Hasta entonces, nada se toca.
    await onCambio?.();
    setOcupado(false); setPorBorrar(null);
  }

  async function duplicarla() {
    if (ocupado || !duplicando) return;
    const noSePuede = porQueNoSeDuplica({ ...duplicando, puntos: observaciones.length }, lasOtras);
    if (noSePuede) { setAviso(noSePuede); return; }
    setOcupado(true); setAviso("");
    const r = await duplicarLaLista(recorrido, { ...duplicando, quien });
    if (r.error) { setOcupado(false); setAviso(`No se duplicó: ${r.error}`); return; }
    // La pantalla pasa a la copia: este panel se queda con la original solo hasta que se vuelva a leer.
    await onDuplicada?.({ recorrida: r.recorrida, frase: seDuplicoDice(r) });
    setOcupado(false); setDuplicando(null);
  }

  async function ponerleNombre() {
    if (ocupado || nombrando == null) return;
    const noSirve = porQueNoEsNombre(nombrando, lasOtras);
    if (noSirve) { setAviso(noSirve); return; }
    setOcupado(true); setAviso("");
    const error = await nombrarLaLista(recorrido, nombrando);
    setOcupado(false);
    if (error) { setAviso(`No se pudo cambiar el nombre: ${error}`); return; }
    setNombrando(null);
    await onCambio?.();
  }

  return (
    <div className="panel-de-entrega" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 13, marginBottom: 12, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "2px 8px", flexWrap: "wrap", marginBottom: 3 }}>
        <span style={{ ...rotulo, color: colors.brand }}>LISTA DE ENTREGA · PUNCH LIST</span>
        <span style={{ fontSize: 11.5, color: colors.muted }}>
          {fechaCorta(recorrido.fecha)}{recorrido.participantes ? ` · con ${recorrido.participantes}` : ""}
        </span>
        {/* CÓMO SE LLAMA ESTA LISTA. Hace falta cuando hay dos del mismo día: una y su copia. */}
        {comoSeLlama && nombrando == null && <strong className="nombre-de-la-lista" style={{ fontSize: 12.5, color: colors.ink, overflowWrap: "anywhere" }}>«{comoSeLlama}»</strong>}
        {editable && nombrando == null && (comoSeLlama || hayOtraLista(listas, recorrido)) && (
          <button type="button" className="cambiar-el-nombre" disabled={ocupado} onClick={() => { setAviso(""); setNombrando(comoSeLlama); }} style={{ ...enlaceChico, fontWeight: 500 }}>
            {comoSeLlama ? "cambiar el nombre" : "ponerle un nombre"}
          </button>
        )}
        {nombrando != null && (
          <span className="nombrando-la-lista" style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <input autoFocus aria-label="Nombre de la lista" value={nombrando} maxLength={LARGO_DEL_NOMBRE} placeholder="Opción A"
              onChange={e => setNombrando(e.target.value)} onKeyDown={e => { if (e.key === "Enter") ponerleNombre(); if (e.key === "Escape") { e.stopPropagation(); setNombrando(null); } }}
              style={{ ...inputStyle, width: 170, padding: "4px 8px", fontSize: 12.5 }} />
            <Button variant="primary" size="sm" disabled={ocupado} onClick={ponerleNombre}>{ocupado ? "Guardando…" : "Guardar"}</Button>
            <button type="button" disabled={ocupado} onClick={() => setNombrando(null)} style={{ ...enlaceChico, fontWeight: 500 }}>No</button>
          </span>
        )}
        {cerrada && (
          <span className="lista-cerrada" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: colors.inkSoft, whiteSpace: "nowrap" }}>
            <Lock size={11} /> Cerrada el {fechaCorta(hoyLocal(new Date(recorrido.cerrada_at)))}
          </span>
        )}
      </div>

      <div className="cuanto-falta" style={{ fontSize: 19, fontWeight: 700, color: lista ? colors.success : colors.ink, lineHeight: 1.25 }}>{fraseDelAvance(avance)}</div>
      {avance.total > 0 && (
        <>
          {/* La barra, en los colores de los estados: primero lo cerrado, después lo terminado, lo que se está ejecutando, lo que espera una confirmación y lo abierto. */}
          <div role="progressbar" aria-label="Avance de la lista" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hecho}
            style={{ display: "flex", height: 7, background: colors.neutralSoft, borderRadius: 4, overflow: "hidden", margin: "7px 0 5px" }}>
            {["cerrada", "terminada", "ejecutando", "confirmar", "abierta"].map(e => (porEstado[e] > 0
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
                {/* Le FALTA lo que no terminó; lo que terminó y no está cerrado ESPERA EL VISTO BUENO (Hernán, 25/12/2026). */}
                <span className="cuanto-le-falta-a-cada-uno" style={{ color: g.sinCerrar ? colors.inkSoft : colors.success }}>
                  {aCadaResponsableDice(g)}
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
          <input type="checkbox" checked={soloLoQueFalta} onChange={e => setSoloLoQueFalta(e.target.checked)} /> Solo sin cerrar
        </label>
        {/* EL ENLACE DEL CLIENTE: lo otro que se le manda, además del PDF. */}
        {editable && (
          <Button variant="outline" size="sm" className="enlace-del-cliente-boton" aria-expanded={conElEnlace} onClick={() => setConElEnlace(v => !v)}><Link2 size={12} /> Enlace del cliente</Button>
        )}
        {editable && !aLosResponsables && (
          <Button variant="outline" size="sm" disabled={!observaciones.length} onClick={() => setALosResponsables(true)}><Send size={12} /> Mandar a los responsables</Button>
        )}
        {/* DUPLICARLA: otra lista igual, para proponer dos opciones. También una cerrada: la copia nace abierta. */}
        {editable && !duplicando && (
          <Button variant="outline" size="sm" className="duplicar-la-lista" disabled={!observaciones.length || ocupado}
            onClick={() => { setAviso(""); setPreguntando(false); setPorBorrar(null); setDuplicando(nombresParaDuplicar(recorrido, listas)); }}><Copy size={12} /> Duplicar</Button>
        )}
        {editable && !cerrada && !preguntando && (
          <Button variant="secondary" size="sm" style={{ marginLeft: "auto" }} disabled={ocupado} onClick={() => { setPorBorrar(null); setDuplicando(null); setPreguntando(true); }}><Lock size={12} /> Cerrar la lista</Button>
        )}
        {editable && cerrada && (
          <Button variant="secondary" size="sm" style={{ marginLeft: "auto" }} disabled={ocupado} onClick={() => cambiar(abrirLaLista)}><LockOpen size={12} /> Volver a abrirla</Button>
        )}
        {/* Una lista cerrada no se borra: cerrarla es decir que esa visita terminó. Primero se vuelve a abrir. */}
        {editable && !cerrada && !porBorrar && (
          <Button variant="danger" size="sm" className="borrar-la-lista" style={preguntando ? { marginLeft: "auto" } : undefined} disabled={ocupado} onClick={preguntarSiSeBorra}><Trash2 size={12} /> Borrar la lista</Button>
        )}
      </div>

      {editable && conElEnlace && (
        <div className="enlace-del-cliente-en-punch-list" style={{ marginTop: 9 }}>
          <EnlaceDelCliente lead={lead} ver={VER_EL_PUNCH_LIST} />
          <div style={{ ...chico, marginTop: -5 }}>
            Copiado desde acá, al cliente le abre en su punch list: ve cada punto con su estado y sus fotos —cómo estaba y cómo quedó—, y da su visto bueno.
            Es el enlace del proyecto: con él ve también lo demás que se le muestra, como las fotos de avance y lo que tiene para aprobar.
            Un punto con «La ve el cliente» apagado no le aparece.
          </div>
        </div>
      )}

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

      {duplicando && (
        <div role="group" aria-label="Duplicar la lista" className="duplicar-la-lista-pregunta"
          style={{ marginTop: 9, background: colors.brandSoft, border: `1px solid ${colors.border}`, borderRadius: 8, padding: "10px 12px" }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, marginBottom: 4 }}>Duplicar esta lista, para proponer dos opciones</div>
          <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
            Se arma otra lista igual: {observaciones.length === 1 ? "su punto" : `sus ${observaciones.length} puntos`}, con las fotos, los responsables, las fechas y los comentarios.
            Desde ahí, cada una se cambia por su lado. Las dos las ven el equipo, el cliente y los Externos. La que no se elija se borra con «Borrar la lista».
          </div>
          <div style={{ display: "flex", gap: "8px 12px", flexWrap: "wrap", margin: "9px 0 4px" }}>
            <label style={{ display: "grid", gap: 3, flex: "1 1 170px", minWidth: 0 }}><span style={rotulo}>ESTA SE LLAMA</span>
              <input aria-label="Nombre de esta lista" value={duplicando.nombre} maxLength={LARGO_DEL_NOMBRE} disabled={ocupado}
                onChange={e => setDuplicando(d => ({ ...d, nombre: e.target.value }))} style={{ ...inputStyle, padding: "6px 9px", fontSize: 13 }} /></label>
            <label style={{ display: "grid", gap: 3, flex: "1 1 170px", minWidth: 0 }}><span style={rotulo}>LA COPIA SE LLAMA</span>
              <input aria-label="Nombre de la copia" value={duplicando.copia} maxLength={LARGO_DEL_NOMBRE} disabled={ocupado}
                onChange={e => setDuplicando(d => ({ ...d, copia: e.target.value }))} onKeyDown={e => { if (e.key === "Enter") duplicarla(); }}
                style={{ ...inputStyle, padding: "6px 9px", fontSize: 13 }} /></label>
          </div>
          <div style={{ ...chico, marginBottom: 8 }}>
            La copia no lleva los documentos que leyó NOVA ni los pines de los planos, y no se le mandó a nadie. Cada responsable va a ver sus puntos en las dos.
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Button variant="primary" size="sm" disabled={ocupado} onClick={duplicarla}><Copy size={12} /> {ocupado ? "Duplicando…" : "Duplicar"}</Button>
            <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => { setDuplicando(null); setAviso(""); }}>No</Button>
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
        {" "}Falta lo que nadie marcó terminado. Lo terminado espera el visto bueno: un punto se cierra con el nuestro y el del cliente, que lo da en su enlace cuando el punto ya está terminado.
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
