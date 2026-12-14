import { useState, useEffect, useLayoutEffect, useCallback, useRef, lazy, Suspense } from "react";
import { Plus, MessageCircleQuestion, Paperclip } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { loadFromStorage } from "../../lib/storage";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import { inputStyle } from "../../components/ui/Input";
import { FICHAS, cuentaDeFichas, filtrarConsultas, enOrden, plazoDe, comoLlegoLaRespuesta, laTieneDice, sobreQue, estadoDice, costoDice, plazoDice,
  hayImpactoAnotado, fechaCorta, hoyEn, hayBorrador, borradorLimpio, claveDelBorrador } from "./reglas";
import { cargarConsultas, SIN_CONSULTAS } from "./datos";

// Se cargan recién cuando se abren.
const ConsultaNueva = lazy(() => import("./ConsultaNueva"));
const FichaDeConsulta = lazy(() => import("./FichaDeConsulta"));

// CONSULTAS: las preguntas al diseñador que la obra necesita contestadas para
// seguir (lo que en otros lados llaman RFI).
//
// Hernán, 12/12/2026: «Consultas al diseñador (RFIs): pregunta, documento o
// rubro, responsable (puede ser externo), plazo, respuesta oficial e impacto
// estimado en costo y plazo». Es el módulo 3 del CDE.
//
// Hoy esas preguntas van por WhatsApp y después nadie sabe quién contestó qué,
// ni cuándo. Acá cada una queda con su número, a quién se le hizo, para cuándo
// y qué se respondió; y la que pasó su fecha sin respuesta se ve en rojo.
//
// DÓNDE VIVE (Hernán, 14/12/2026, «La A»): adentro de Observaciones, como una
// pestaña más de cada proyecto, y no en el menú. Ahí recibe `proyecto` y
// muestra solo las de ese proyecto, sin título ni lista de proyectos.
//
// Sin `proyecto` muestra las de todos: es lo que abre «Consultas de todos los
// proyectos» en Observaciones, y la entrada del menú de quien tiene el CDE
// pero no ve Observaciones. Va detrás del permiso del CDE (`cde.ver`).

const TODOS = "todos";
const esAprobado = l => l.resultado === "ganado" || !!l.obra_id || l.es_lead === false;
const COLOR_DEL_ESTADO = { abierta: colors.warning, respondida: colors.brand, cerrada: colors.success, anulada: colors.muted };
const titulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };

/**
 * ¿La lista da para columnas? Se mide el lugar que tiene y no la ventana: el
 * menú de la izquierda también ocupa, y en un iPad acostado la ventana mide
 * 1.024 pero a la lista le quedan 730. Ahí —y en el teléfono— cada consulta va
 * en su tarjeta.
 * @returns [dondeMedir, ancha]
 */
function useLugarAncho(minimo) {
  const [caja, setCaja] = useState(null);
  const [ancha, setAncha] = useState(false);
  useLayoutEffect(() => {
    if (!caja) return undefined;
    const medir = () => setAncha(caja.clientWidth >= minimo);
    medir();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", medir);
      return () => window.removeEventListener("resize", medir);
    }
    const ojo = new ResizeObserver(medir);
    ojo.observe(caja);
    return () => ojo.disconnect();
  }, [caja, minimo]);
  return [setCaja, ancha];
}

/**
 * @param proyecto             el proyecto en el que se está (dentro de Observaciones); sin él, las de todos
 * @param pedido               { abrir: id } | { nueva: { … } }: lo que se pidió desde otro lado
 * @param onVerObservacion     ({ leadId, observacionId }) => void: lleva a la observación de la que salió una
 *                             consulta. Lo pasa Observaciones: sin él, la consulta dice solo de cuál salió.
 * @param entraAObservaciones  leadId => ¿esta persona entra a las observaciones de ese proyecto?
 */
export default function ModuloConsultas({ currentUser, users = [], nivelProyecto = () => null, pedido = null, onPedidoTomado, onCambio, onVerDocumento,
  proyecto = null, onVerObservacion, entraAObservaciones }) {
  const [deLaBase, setDeLaBase] = useState(null);
  const [consultas, setConsultas] = useState([]);
  const [archivos, setArchivos] = useState({});
  const [cargando, setCargando] = useState(true);
  const [sinTablas, setSinTablas] = useState(false);
  const [aviso, setAviso] = useState("");
  const [elegido, setElegido] = useState(TODOS);
  const [ficha, setFicha] = useState("todas");
  const [soloMias, setSoloMias] = useState(false);
  const [busca, setBusca] = useState("");
  // Una sola cosa abierta a la vez, y mientras está abierta no se ve la lista.
  const [abierta, setAbierta] = useState(null);
  const [nueva, setNueva] = useState(null);
  // Con 840 de lugar, a la pregunta le quedan unos 250: menos que eso, se lee mal.
  const [dondeMedir, ancha] = useLugarAncho(840);

  // Adentro de un proyecto no hace falta la lista de proyectos: es ese.
  const fijo = proyecto ? String(proyecto.id) : "";
  useEffect(() => {
    if (fijo) return;
    supabase.from("leads").select("id,nombre,resultado,obra_id,es_lead,created_by").order("nombre")
      .then(({ data }) => setDeLaBase((data || []).filter(x => x.resultado !== "perdido")));
  }, [fijo]);

  const todos = fijo ? [proyecto] : deLaBase;
  const leadId = fijo || elegido;
  // Los proyectos a los que esta persona entra; los aprobados primero. Adentro de uno, ese: ya entró.
  const proyectos = fijo ? [proyecto]
    : (todos || []).filter(l => !!nivelProyecto(l.id)).sort((a, b) => Number(esAprobado(b)) - Number(esAprobado(a)) || a.nombre.localeCompare(b.nombre));
  const ids = proyectos.map(p => p.id).join(",");
  const listo = todos !== null;
  const usuarioId = currentUser.id;

  const vuelta = useRef(0);
  const cargar = useCallback(async () => {
    // Solo vale la última respuesta: una que llega tarde no pisa a la nueva.
    const esta = ++vuelta.current;
    // Adentro de un proyecto, solo las suyas: las propias de otro proyecto están en la lista de todos.
    const r = await cargarConsultas(ids ? ids.split(",").map(Number) : [], fijo ? null : usuarioId);
    if (esta !== vuelta.current) return;
    setSinTablas(!!r.sinTablas);
    if (r.error && !r.sinTablas) setAviso(r.error);
    setConsultas(r.consultas);
    setArchivos(r.archivos || {});
    setCargando(false);
  }, [ids, usuarioId, fijo]);
  useEffect(() => { if (listo) cargar(); }, [cargar, listo]);

  // Lo que se pidió desde otro lado: abrir una consulta, o preguntar sobre un documento o por una observación.
  useEffect(() => {
    if (!pedido) return;
    if (pedido.abrir) { setNueva(null); setAbierta(pedido.abrir); }
    // Adentro de un proyecto, la nueva es de ese proyecto.
    else if (pedido.nueva) { setAbierta(null); setNueva(fijo ? { ...pedido.nueva, leadId: fijo, fijo: true } : pedido.nueva); }
    onPedidoTomado?.();
  }, [pedido]);

  const alCambiar = useCallback(async () => { await cargar(); onCambio?.(); }, [cargar, onCambio]);

  if (!listo || cargando) return <div style={{ textAlign: "center", color: colors.muted, padding: "60px 0", fontSize: 13, fontFamily: colors.font }}>Cargando…</div>;
  if (sinTablas) {
    return <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 13, fontFamily: colors.font }}>{SIN_CONSULTAS}</div>;
  }

  const hoy = hoyEn();
  // De todos, no solo de los que entra: una consulta propia puede ser de un proyecto al que no entra.
  const nombres = Object.fromEntries((todos || []).map(p => [p.id, p.nombre]));
  const nivelDe = id => nivelProyecto(id);
  const delProyecto = leadId === TODOS ? consultas : consultas.filter(c => String(c.lead_id) === String(leadId));
  // Las fichas cuentan sobre lo que ya pasó por «solo las mías» y por lo que se busca.
  const base = filtrarConsultas(delProyecto, { soloMias, usuarioId, busca, nombres });
  const cuenta = cuentaDeFichas(base, hoy);
  const lista = enOrden(filtrarConsultas(base, { ficha }), ficha);
  const laAbierta = abierta != null ? consultas.find(c => String(c.id) === String(abierta)) || { id: abierta } : null;
  const aMedias = !nueva && hayBorrador(borradorLimpio(loadFromStorage(claveDelBorrador(usuarioId), null)));

  const empezar = (pedida = {}) => { setAviso(""); setAbierta(null); setNueva({ leadId: leadId === TODOS ? "" : String(leadId), ...(fijo ? { fijo: true } : {}), ...pedida }); };

  const chip = f => {
    const elegida = ficha === f.id;
    const n = cuenta[f.id];
    return (
      <button key={f.id} onClick={() => setFicha(f.id)} aria-pressed={elegida}
        style={{ border: `1px solid ${elegida ? colors.brand : colors.border}`, background: elegida ? colors.brand : "#fff", color: elegida ? "#fff" : colors.inkSoft,
          borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 6 }}>
        {f.dice} · {n}
        {f.id === "esperan" && cuenta.vencidas > 0 && (
          <span className="vencidas" style={{ background: elegida ? "#fff" : colors.dangerSoft, color: colors.danger, borderRadius: 10, padding: "0 6px", fontSize: 10.5, fontWeight: 700 }}>
            {cuenta.vencidas === 1 ? "1 vencida" : `${cuenta.vencidas} vencidas`}
          </span>
        )}
      </button>
    );
  };

  const columnas = "116px minmax(0, 1fr) 156px 148px 94px";

  return (
    <div ref={dondeMedir} className="modulo-consultas" style={{ fontFamily: colors.font, maxWidth: 1040 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          {/* Adentro de un proyecto el nombre lo dice la pestaña. */}
          {!fijo && <div style={{ fontSize: 20, fontWeight: 700, color: colors.ink }}>Consultas</div>}
          <div style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>Las preguntas al diseñador: a quién se le hizo, para cuándo y qué contestó.</div>
        </div>
        {!nueva && !laAbierta && (
          <>
            {!fijo && (
              <select aria-label="Proyecto" value={leadId} onChange={e => setElegido(e.target.value)} style={{ ...inputStyle, width: "auto", minWidth: 220, maxWidth: "100%", background: "#fff" }}>
                <option value={TODOS}>Todos los proyectos</option>
                {proyectos.map(l => <option key={l.id} value={l.id}>{l.nombre}{esAprobado(l) ? "" : " (lead)"}</option>)}
              </select>
            )}
            {!!proyectos.length && (
              <Button variant="primary" size="md" onClick={() => empezar()}><Plus size={14} /> {aMedias ? "Seguir la consulta a medio escribir" : "Nueva consulta"}</Button>
            )}
          </>
        )}
      </div>

      {aviso && <div role="status" style={{ fontSize: 12, color: colors.inkSoft, background: colors.bg, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}

      {nueva && (
        <Suspense fallback={<div style={{ color: colors.muted, fontSize: 13, padding: "30px 0", textAlign: "center" }}>Cargando…</div>}>
          <ConsultaNueva proyectos={proyectos} pedida={nueva} usuarios={users} quien={currentUser}
            onCancelar={() => setNueva(null)}
            onLista={async (consulta, nota) => { setNueva(null); setAviso(`Quedó registrada como ${consulta.codigo}.${nota || ""}`); setAbierta(consulta.id); await alCambiar(); }} />
        </Suspense>
      )}

      {laAbierta && !nueva && (
        <Suspense fallback={<div style={{ color: colors.muted, fontSize: 13, padding: "30px 0", textAlign: "center" }}>Cargando…</div>}>
          <FichaDeConsulta key={laAbierta.id} consultaId={laAbierta.id} proyectos={todos} usuarios={users} quien={currentUser} nivelDe={nivelDe}
            onVolver={() => { setAbierta(null); setAviso(""); }} onCambio={alCambiar} onVerDocumento={onVerDocumento}
            onVerObservacion={onVerObservacion} entraAObservaciones={entraAObservaciones} />
        </Suspense>
      )}

      {!nueva && !laAbierta && !proyectos.length && !consultas.length && (
        <div style={{ textAlign: "center", color: colors.muted, padding: "50px 16px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          No tenés ningún proyecto asignado todavía.
        </div>
      )}

      {!nueva && !laAbierta && !!proyectos.length && !delProyecto.length && (
        <div className="sin-consultas" style={{ textAlign: "center", color: colors.muted, padding: "44px 18px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          <MessageCircleQuestion size={26} style={{ marginBottom: 6 }} />
          <div style={{ color: colors.inkSoft, fontWeight: 600 }}>{leadId === TODOS ? "Todavía no hay ninguna consulta." : "Este proyecto todavía no tiene consultas."}</div>
          <div style={{ maxWidth: 460, margin: "4px auto 12px" }}>Una consulta es una pregunta al diseñador que la obra necesita contestada para seguir. Queda a quién se le hizo, para cuándo y qué respondió.</div>
          <Button variant="outline" size="md" onClick={() => empezar()}><Plus size={13} /> {aMedias ? "Seguir la consulta a medio escribir" : "Nueva consulta"}</Button>
        </div>
      )}

      {!nueva && !laAbierta && !!delProyecto.length && (
        <>
          <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
            {FICHAS.map(chip)}
            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.inkSoft, cursor: "pointer", marginLeft: 6 }}>
              <input type="checkbox" aria-label="Solo las mías" checked={soloMias} onChange={e => setSoloMias(e.target.checked)} /> Solo las mías
            </label>
            <input aria-label="Buscar en las consultas" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar…"
              style={{ ...inputStyle, width: 170, marginLeft: "auto", padding: "6px 10px", fontSize: 12, background: "#fff" }} />
          </div>

          <div className="lista-de-consultas" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
            {ancha && (
              <div style={{ display: "grid", gridTemplateColumns: columnas, gap: 12, padding: "8px 14px", background: colors.bg, borderBottom: `1px solid ${colors.border}`, ...titulo }}>
                <span>N°</span><span>LA PREGUNTA</span><span>LA TIENE</span><span>PLAZO</span><span>ESTADO</span>
              </div>
            )}
            {!lista.length && <div style={{ padding: "22px 14px", fontSize: 12.5, color: colors.muted, textAlign: "center" }}>Ninguna consulta con ese filtro.</div>}
            {lista.map(c => (
              <Fila key={c.id} consulta={c} hoy={hoy} usuarioId={usuarioId} proyecto={leadId === TODOS ? nombres[c.lead_id] || "" : ""}
                archivos={archivos[c.id] || 0} ancha={ancha} columnas={columnas} onAbrir={() => { setAviso(""); setAbierta(c.id); }} />
            ))}
          </div>
          {!!cuenta.anuladas && ficha === "todas" && (
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 7 }}>
              {cuenta.anuladas === 1 ? "Una está anulada: queda en la lista para que no parezca que falta un número." : `${cuenta.anuladas} están anuladas: quedan en la lista para que no parezca que falta un número.`}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Una consulta en la lista. En pantalla ancha, en columnas; en el teléfono, una tarjeta. */
function Fila({ consulta: c, hoy, usuarioId, proyecto, archivos, ancha, columnas, onAbrir }) {
  const plazo = plazoDe(c, hoy);
  const tiene = laTieneDice(c, usuarioId);
  const de = sobreQue(c);
  const llego = comoLlegoLaRespuesta(c);
  const sobre = [de.documento && `Sobre ${de.documento}`, de.rubro && `Rubro ${de.rubro}`, de.observacion && `De la observación «${de.observacion}»`].filter(Boolean).join(" · ");
  const anulada = c.estado === "anulada";
  const chico = { fontSize: 10.5, color: colors.muted, marginTop: 1, lineHeight: 1.4 };

  const numero = (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: anulada ? colors.muted : colors.brand, whiteSpace: "nowrap" }}>{c.codigo}</div>
      {proyecto && <div style={{ ...chico, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{proyecto}</div>}
    </div>
  );
  const pregunta = (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: anulada ? colors.muted : colors.ink, lineHeight: 1.35, textDecoration: anulada ? "line-through" : "none" }}>{c.asunto}</div>
      {(sobre || archivos > 0) && (
        <div style={chico}>
          {sobre}{sobre && archivos > 0 ? " · " : ""}
          {archivos > 0 && <span style={{ whiteSpace: "nowrap" }}><Paperclip size={10} style={{ verticalAlign: -1 }} /> {archivos === 1 ? "1 archivo" : `${archivos} archivos`}</span>}
        </div>
      )}
    </div>
  );
  // Quién la tiene; en una cerrada, lo que cambió con la respuesta.
  const laTiene = c.estado === "cerrada" ? (
    <div style={{ minWidth: 0, fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45 }}>
      {hayImpactoAnotado(c)
        ? <><div>Costo: {costoDice(c.costo, c.costo_monto).toLowerCase()}</div><div>Plazo: {plazoDice(c.plazo, c.plazo_dias).toLowerCase()}</div></>
        : <span style={{ color: colors.muted }}>Impacto sin anotar</span>}
    </div>
  ) : (
    <div style={{ minWidth: 0 }}>
      {tiene.nombre
        ? <><div style={{ fontSize: 12.5, fontWeight: 600, color: tiene.yo ? colors.brand : colors.ink }}>{tiene.nombre}</div><div style={chico}>{tiene.nota}</div></>
        : <span style={{ fontSize: 12, color: colors.muted }}>—</span>}
    </div>
  );
  const elPlazo = (
    <div style={{ minWidth: 0 }}>
      {c.estado === "abierta" && (
        <>
          <div style={{ fontSize: 12.5, fontWeight: plazo.tono ? 700 : 500, color: plazo.tono === "vencida" ? colors.danger : plazo.tono === "pronto" ? colors.warning : colors.ink }}>{plazo.dice}</div>
          {plazo.tono && <div style={chico}>{plazo.vencida ? "era para el " : ""}{fechaCorta(c.fecha_limite, hoy)}</div>}
        </>
      )}
      {c.estado === "respondida" && llego && (
        <>
          <div style={{ fontSize: 12.5, color: colors.ink }}>Respondida el {fechaCorta(llego.dia, hoy)}</div>
          <div style={{ ...chico, color: llego.tarde ? colors.warning : colors.success, fontWeight: 600 }}>{llego.dice}</div>
        </>
      )}
      {c.estado === "cerrada" && <div style={{ fontSize: 12.5, color: colors.inkSoft }}>Cerrada el {fechaCorta(hoyEn(new Date(c.cerrada_at)), hoy)}</div>}
      {anulada && <div style={{ fontSize: 12.5, color: colors.muted }}>Anulada el {fechaCorta(hoyEn(new Date(c.anulada_at)), hoy)}</div>}
    </div>
  );
  const estado = <div><Badge color={COLOR_DEL_ESTADO[c.estado] || colors.muted}>{estadoDice(c.estado).toUpperCase()}</Badge></div>;
  const alTeclear = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAbrir(); } };
  const comun = { cursor: "pointer", borderBottom: `1px solid ${colors.neutralSoft}`, background: tiene.yo ? colors.brandSoft : "transparent" };

  if (ancha) {
    return (
      <div className="fila-consulta" role="button" tabIndex={0} aria-label={`${c.codigo}: ${c.asunto}`} onClick={onAbrir} onKeyDown={alTeclear}
        style={{ ...comun, display: "grid", gridTemplateColumns: columnas, gap: 12, padding: "10px 14px", alignItems: "start" }}>
        {numero}{pregunta}{laTiene}{elPlazo}{estado}
      </div>
    );
  }
  return (
    <div className="fila-consulta" role="button" tabIndex={0} aria-label={`${c.codigo}: ${c.asunto}`} onClick={onAbrir} onKeyDown={alTeclear} style={{ ...comun, padding: "11px 13px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 5 }}>
        <div style={{ flex: 1, minWidth: 0 }}>{numero}</div>{estado}
      </div>
      {pregunta}
      <div style={{ display: "flex", gap: 14, marginTop: 8, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 130px", minWidth: 0 }}><div style={{ ...titulo, marginBottom: 2 }}>{c.estado === "cerrada" ? "CON LA RESPUESTA" : "LA TIENE"}</div>{laTiene}</div>
        <div style={{ flex: "1 1 130px", minWidth: 0 }}><div style={{ ...titulo, marginBottom: 2 }}>PLAZO</div>{elPlazo}</div>
      </div>
    </div>
  );
}
