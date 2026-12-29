import { useState, useEffect, useLayoutEffect, useCallback, useRef, lazy, Suspense } from "react";
import { Plus, ChevronLeft, ChevronRight, FileDown, PackageCheck, MapPin } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { loadFromStorage } from "../../lib/storage";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { FICHAS, cuentaDeFichas, cuentaPorProyecto, filtrarMateriales, enOrden, clienteDe, situacionDe, quienYCuandoDice, detalleDice, losQueMeEsperan, teEsperanDice,
  finalDice, aMediasDice, soloMarcadoDice, hoyEn, hayBorrador, borradorLimpio, claveDelBorrador } from "./reglas";
import { cargarMateriales, SIN_MATERIALES, SIN_REGISTRO } from "./datos";
import { titulo, enlace, TONO, Insignia } from "./partes";
import { marcasViejas } from "./plano/datosDelPlano";
import { versionViejaDice } from "./plano/medicion";

// Se cargan recién cuando se abren.
const MaterialNuevo = lazy(() => import("./MaterialNuevo"));
const FichaDeMaterial = lazy(() => import("./FichaDeMaterial"));
// El plano para marcar dónde va cada material (migración 528), con el lector de PDF.
const DondeVa = lazy(() => import("./plano/DondeVa"));

// MATERIALES: la lista de lo que hay que aprobar antes de comprarlo o
// instalarlo, y en qué está cada cosa (lo que en otros lados llaman submittals).
//
// Hernán, 17/12/2026: «siguiente tema de el prompt CDE?» —el módulo 4:
// «Aprobación de materiales (submittals): ficha técnica o muestra ligada a un
// rubro, ciclo técnico (aprobado, con observaciones, rechazado, reenviar) y
// luego, si corresponde, la aprobación del cliente con el mecanismo actual»—.
//
// Cada material tiene su número, su rubro, lo que se presentó, lo que contestó
// quien lo revisa y, si corresponde, lo que contestó el cliente. Y su cantidad
// final, la que se ejecuta, con la del presupuesto al lado como referencia.
//
// DÓNDE VA CADA MATERIAL (Hernán, 17/12/2026: «debería tener un pdf plano donde
// se pueda señalar en dónde va tal material?»): adentro de un proyecto, el
// botón «Dónde va» abre sus planos —los de Documentos— para marcar cada
// material y medirlo. La lista avisa si un material quedó marcado sobre una
// versión del plano que ya no es la vigente: nada cambia solo.
//
// DÓNDE VIVE: con su entrada en el menú, en Gestión técnica, debajo de «Punch
// list». Va detrás del permiso del CDE (`cde.ver`).
//
// LA PRIMERA PANTALLA son los proyectos, cada uno con cuántos esperan
// revisión, cuántos hay que reenviar y cuántos esperan al cliente; y arriba,
// los que esperan algo de quien mira, que son los que cuenta el número del menú.

const esAprobado = l => l.resultado === "ganado" || !!l.obra_id || l.es_lead === false;
const cargando = <div style={{ color: colors.muted, fontSize: 13, padding: "30px 0", textAlign: "center" }}>Cargando…</div>;

/**
 * ¿La lista da para columnas? Se mide el lugar que tiene y no la ventana: el
 * menú de la izquierda también ocupa. Con poco lugar —y en el teléfono— cada
 * material va en su tarjeta.
 * @returns [dondeMedir, ancha]
 */
function useLugarAncho(minimo) {
  const [lugar, setLugar] = useState(null);
  const [ancha, setAncha] = useState(false);
  useLayoutEffect(() => {
    if (!lugar) return undefined;
    const medir = () => setAncha(lugar.clientWidth >= minimo);
    medir();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", medir);
      return () => window.removeEventListener("resize", medir);
    }
    const ojo = new ResizeObserver(medir);
    ojo.observe(lugar);
    return () => ojo.disconnect();
  }, [lugar, minimo]);
  return [setLugar, ancha];
}

export default function ModuloMateriales({ currentUser, users = [], nivelProyecto = () => null, puede, onCambio }) {
  const [deLaBase, setDeLaBase] = useState(null);
  const [materiales, setMateriales] = useState([]);
  const [presentaciones, setPresentaciones] = useState({});
  const [rubros, setRubros] = useState({});
  const [aprobaciones, setAprobaciones] = useState([]);
  const [leyendo, setLeyendo] = useState(true);
  const [sinTablas, setSinTablas] = useState(false);
  const [sinRegistro, setSinRegistro] = useState(false);
  const [aviso, setAviso] = useState("");
  // "" es la primera pantalla: los proyectos.
  const [elegido, setElegido] = useState("");
  const [ficha, setFicha] = useState("todos");
  const [soloMios, setSoloMios] = useState(false);
  const [busca, setBusca] = useState("");
  // Una sola cosa abierta a la vez, y mientras está abierta no se ve la lista.
  const [abierto, setAbierto] = useState(null);
  const [nuevo, setNuevo] = useState(null);
  // null, o { leadId, volverA, pedido }: los planos de un proyecto para marcar dónde va cada material.
  const [dondeVa, setDondeVa] = useState(null);
  // { [material_id]: [{ codigo, marcada, vigente, es_nueva }] }: los marcados sobre una versión del plano que ya no es la vigente.
  const [viejas, setViejas] = useState({});
  const [dondeMedir, ancha] = useLugarAncho(760);

  useEffect(() => {
    supabase.from("leads").select("id,nombre,resultado,obra_id,es_lead,created_by").order("nombre")
      .then(({ data }) => setDeLaBase((data || []).filter(x => x.resultado !== "perdido")));
  }, []);

  // Los proyectos a los que esta persona entra; los aprobados primero.
  const proyectos = (deLaBase || []).filter(l => !!nivelProyecto(l.id)).sort((a, b) => Number(esAprobado(b)) - Number(esAprobado(a)) || a.nombre.localeCompare(b.nombre));
  const ids = proyectos.map(p => p.id).join(",");
  const listo = deLaBase !== null;
  const usuarioId = currentUser.id;

  const vuelta = useRef(0);
  const cargar = useCallback(async () => {
    // Solo vale la última respuesta: una que llega tarde no pisa a la nueva.
    const esta = ++vuelta.current;
    const losIds = ids ? ids.split(",").map(Number) : [];
    const r = await cargarMateriales(losIds, usuarioId);
    if (esta !== vuelta.current) return;
    // Es un aviso en la lista: llega después, y si no se puede leer no frena nada.
    if (!r.sinTablas) marcasViejas(losIds).then(v => { if (esta === vuelta.current) setViejas(v); });
    setSinTablas(!!r.sinTablas);
    if (r.error && !r.sinTablas) setAviso(r.error);
    setMateriales(r.materiales);
    setPresentaciones(r.presentaciones || {});
    setRubros(r.rubros || {});
    setAprobaciones(r.aprobaciones || []);
    setSinRegistro(!!r.sinRegistro);
    setLeyendo(false);
  }, [ids, usuarioId]);
  useEffect(() => { if (listo) cargar(); }, [cargar, listo]);

  const alCambiar = useCallback(async () => { await cargar(); onCambio?.(); }, [cargar, onCambio]);

  if (!listo || leyendo) return <div style={{ fontFamily: colors.font }}>{cargando}</div>;
  if (sinTablas) {
    return <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 13, fontFamily: colors.font }}>{SIN_MATERIALES}</div>;
  }

  const hoy = hoyEn();
  // De todos, no solo de los que entra: un material propio puede ser de un proyecto al que no entra.
  const nombres = Object.fromEntries((deLaBase || []).map(p => [p.id, p.nombre]));
  const clientes = Object.fromEntries(materiales.map(m => [m.id, clienteDe(m, aprobaciones)]));
  const elProyecto = elegido ? (deLaBase || []).find(p => String(p.id) === String(elegido)) || null : null;
  const delProyecto = elegido ? materiales.filter(m => String(m.lead_id) === String(elegido)) : [];
  // Las fichas cuentan sobre lo que ya pasó por «solo los míos» y por lo que se busca.
  const base = filtrarMateriales(delProyecto, { soloMios, usuarioId, busca, clientes, presentaciones, rubros });
  const cuenta = cuentaDeFichas(base, clientes, hoy);
  const lista = enOrden(filtrarMateriales(base, { ficha, clientes }), clientes);
  const cuentas = cuentaPorProyecto(materiales, clientes, hoy);
  const conMateriales = proyectos.filter(p => cuentas[p.id]);
  const sinMateriales = proyectos.filter(p => !cuentas[p.id]);
  const meEsperan = enOrden(losQueMeEsperan(materiales, usuarioId), clientes);
  const elAbierto = abierto != null ? materiales.find(m => String(m.id) === String(abierto)) || { id: abierto } : null;
  const aMedias = !nuevo && hayBorrador(borradorLimpio(loadFromStorage(claveDelBorrador(usuarioId), null)));
  const puedeAnotar = elegido ? !!nivelProyecto(elegido) : !!proyectos.length;

  // Quién ve las versiones anteriores de un documento: lo mismo que en Documentos y en Observaciones.
  const verAnteriores = currentUser?.role === "owner" || !!puede?.("cde.anteriores");
  const empezar = () => { setAviso(""); setAbierto(null); setNuevo(elegido ? { leadId: String(elegido), fijo: true } : { leadId: "" }); };
  // Desde la lista, los planos del proyecto; desde la ficha de un material, su plano (o la lista, si todavía no está marcado).
  const abrirDondeVa = (leadId, volverA, pedido = null) => { setAviso(""); setNuevo(null); setDondeVa({ leadId, volverA, pedido }); };
  const cerrarDondeVa = hubo => { setDondeVa(null); if (hubo) alCambiar(); };
  const abrir = m => { setAviso(""); setNuevo(null); setAbierto(m.id); };
  const entrar = id => { setAviso(""); setFicha("todos"); setBusca(""); setSoloMios(false); setElegido(String(id)); };

  async function bajarLaLista() {
    setAviso("");
    try {
      const { bajarListaDeMateriales } = await import("./constanciaPdf");
      await bajarListaDeMateriales({ materiales: delProyecto, clientes, presentaciones, rubros, proyecto: elProyecto?.nombre || "" });
    } catch { setAviso("No se pudo armar el PDF. Probá de nuevo."); }
  }

  const chip = f => {
    const elegida = ficha === f.id;
    return (
      <button key={f.id} onClick={() => setFicha(f.id)} aria-pressed={elegida}
        style={{ border: `1px solid ${elegida ? colors.brand : colors.border}`, background: elegida ? colors.brand : "#fff", color: elegida ? "#fff" : colors.inkSoft,
          borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: 6 }}>
        {f.dice} · {cuenta[f.id]}
        {f.id === "en_revision" && cuenta.vencidos > 0 && (
          <span className="vencidos" style={{ background: elegida ? "#fff" : colors.dangerSoft, color: colors.danger, borderRadius: 10, padding: "0 6px", fontSize: 10.5, fontWeight: 700 }}>
            {cuenta.vencidos === 1 ? "1 vencido" : `${cuenta.vencidos} vencidos`}
          </span>
        )}
      </button>
    );
  };

  const fila = (m, conProyecto) => (
    <Fila key={m.id} material={m} hoy={hoy} usuarioId={usuarioId} cliente={clientes[m.id] ?? null} presentacion={presentaciones[m.id] || null} rubros={rubros[m.id] || []}
      proyecto={conProyecto ? nombres[m.lead_id] || "" : ""} viejas={viejas[m.id] || null} ancha={ancha} onAbrir={() => abrir(m)} />
  );
  const botonNuevo = (variante = "primary") => (
    <Button variant={variante} size="md" onClick={empezar}><Plus size={14} /> {aMedias ? "Seguir el material a medio escribir" : "Material"}</Button>
  );
  const enUnaVentana = !nuevo && !elAbierto && !dondeVa;

  return (
    <div ref={dondeMedir} className="modulo-materiales" style={{ fontFamily: colors.font, maxWidth: 1040 }}>
      {enUnaVentana && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            {elegido && <button type="button" style={{ ...enlace, marginBottom: 3 }} onClick={() => { setElegido(""); setAviso(""); }}><ChevronLeft size={13} style={{ verticalAlign: -2 }} /> Materiales</button>}
            <div style={{ fontSize: 20, fontWeight: 700, color: colors.ink }}>{elegido ? elProyecto?.nombre || "Proyecto" : "Materiales"}</div>
            {!elegido && <div style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>Lo que hay que aprobar antes de comprarlo o instalarlo, y en qué está cada cosa.</div>}
          </div>
          {elegido && !!delProyecto.length && <Button variant="outline" size="md" onClick={() => abrirDondeVa(elegido, elProyecto?.nombre || "")}><MapPin size={14} /> Dónde va</Button>}
          {elegido && !!delProyecto.length && <Button variant="outline" size="md" onClick={bajarLaLista}><FileDown size={14} /> PDF de la lista</Button>}
          {puedeAnotar && botonNuevo()}
        </div>
      )}

      {aviso && <div role="status" style={{ fontSize: 12, color: colors.inkSoft, background: colors.bg, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}
      {sinRegistro && !abierto && !nuevo && <div role="status" className="sin-registro" style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{SIN_REGISTRO}</div>}

      {nuevo && (
        <Suspense fallback={cargando}>
          <MaterialNuevo proyectos={proyectos} pedida={nuevo} usuarios={users} quien={currentUser}
            onCancelar={() => setNuevo(null)}
            onLista={async (material, nota) => {
              setNuevo(null);
              setAviso(`Quedó anotado como ${material.codigo}.${nota || ""}`);
              setElegido(String(material.lead_id)); setAbierto(material.id);
              await alCambiar();
            }} />
        </Suspense>
      )}

      {/* Mientras está abierto el plano, la ficha no está: al volver se lee de nuevo, con lo recién medido. */}
      {elAbierto && !nuevo && !dondeVa && (
        <Suspense fallback={cargando}>
          <FichaDeMaterial key={elAbierto.id} materialId={elAbierto.id} proyectos={deLaBase || []} usuarios={users} quien={currentUser} nivelDe={id => nivelProyecto(id)}
            onVolver={() => { setAbierto(null); setAviso(""); }} onCambio={() => { setAviso(""); return alCambiar(); }}
            onDondeVa={(m, pedido = {}) => abrirDondeVa(m.lead_id, m.codigo, { ...pedido, materialId: m.id })} />
        </Suspense>
      )}

      {dondeVa && (
        <Suspense fallback={cargando}>
          <DondeVa key={`${dondeVa.leadId}-${dondeVa.pedido?.documentoId ?? ""}`} leadId={dondeVa.leadId} volverA={dondeVa.volverA} quien={currentUser}
            puede={!!nivelProyecto(dondeVa.leadId)} verAnteriores={verAnteriores} pedido={dondeVa.pedido} onCerrar={cerrarDondeVa} />
        </Suspense>
      )}

      {/* ── La primera pantalla: los que me esperan, y los proyectos ── */}
      {enUnaVentana && !elegido && (
        <>
          {!proyectos.length && !materiales.length && (
            <div style={{ textAlign: "center", color: colors.muted, padding: "50px 16px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
              No tenés ningún proyecto asignado todavía.
            </div>
          )}

          {!!meEsperan.length && (
            <div className="me-esperan" style={{ marginBottom: 14 }}>
              <div style={{ ...titulo, color: colors.brand, marginBottom: 5 }}>{teEsperanDice(meEsperan.length).toUpperCase()}</div>
              <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
                {meEsperan.map(m => fila(m, true))}
              </div>
            </div>
          )}

          {!!proyectos.length && !conMateriales.length && (
            <div className="sin-materiales" style={{ textAlign: "center", color: colors.muted, padding: "44px 18px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, marginBottom: 12 }}>
              <PackageCheck size={26} style={{ marginBottom: 6 }} />
              <div style={{ color: colors.inkSoft, fontWeight: 600 }}>Todavía no hay ningún material anotado.</div>
              <div style={{ maxWidth: 480, margin: "4px auto 12px" }}>Un material se anota con el nombre, se presenta con su ficha o su muestra, y queda quién lo revisó, qué contestó y, si corresponde, qué contestó el cliente.</div>
              {botonNuevo("outline")}
            </div>
          )}

          {!!conMateriales.length && (
            <>
              <div style={{ ...titulo, marginBottom: 5 }}>POR PROYECTO</div>
              <div className="proyectos-con-materiales" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden", marginBottom: 12 }}>
                {conMateriales.map(p => <Proyecto key={p.id} proyecto={p} cuenta={cuentas[p.id]} lead={!esAprobado(p)} onEntrar={() => entrar(p.id)} />)}
              </div>
            </>
          )}

          {!!sinMateriales.length && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12, color: colors.inkSoft }}>
              {conMateriales.length ? "Abrir otro proyecto, que todavía no tiene materiales:" : "Abrir un proyecto:"}
              <select aria-label="Abrir otro proyecto" value="" onChange={e => { if (e.target.value) entrar(e.target.value); }} style={{ ...inputStyle, width: "auto", minWidth: 220, maxWidth: "100%", background: "#fff" }}>
                <option value="">Elegí…</option>
                {sinMateriales.map(l => <option key={l.id} value={l.id}>{l.nombre}{esAprobado(l) ? "" : " (lead)"}</option>)}
              </select>
            </label>
          )}
        </>
      )}

      {/* ── Adentro de un proyecto ── */}
      {enUnaVentana && elegido && !delProyecto.length && (
        <div className="sin-materiales" style={{ textAlign: "center", color: colors.muted, padding: "44px 18px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          <PackageCheck size={26} style={{ marginBottom: 6 }} />
          <div style={{ color: colors.inkSoft, fontWeight: 600 }}>Este proyecto todavía no tiene materiales anotados.</div>
          <div style={{ maxWidth: 480, margin: "4px auto 12px" }}>Con el nombre solo ya se puede anotar uno: queda «por presentar», y sirve para armar la lista de lo que habrá que aprobar.</div>
          {puedeAnotar && botonNuevo("outline")}
        </div>
      )}

      {enUnaVentana && elegido && !!delProyecto.length && (
        <>
          <div className="cuentas-del-proyecto" style={{ display: "flex", gap: 22, flexWrap: "wrap", marginBottom: 12 }}>
            {[["en_revision", "EN REVISIÓN", TONO.en_revision], ["para_reenviar", "PARA REENVIAR", TONO.para_reenviar], ["cliente", "ESPERAN AL CLIENTE", TONO.espera_al_cliente],
              ["aprobados", "APROBADOS", TONO.aprobado], ["por_presentar", "POR PRESENTAR", { color: colors.ink }]].map(([id, dice, t]) => (
              <div key={id}>
                <div style={titulo}>{dice}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: cuenta[id] ? t.color : colors.muted, lineHeight: 1.2 }}>{cuenta[id]}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
            {FICHAS.map(chip)}
            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: colors.inkSoft, cursor: "pointer", marginLeft: 6 }}>
              <input type="checkbox" aria-label="Solo los míos" checked={soloMios} onChange={e => setSoloMios(e.target.checked)} /> Solo los míos
            </label>
            <input aria-label="Buscar en los materiales" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar…"
              style={{ ...inputStyle, width: 170, marginLeft: "auto", padding: "6px 10px", fontSize: 12, background: "#fff" }} />
          </div>

          <div className="lista-de-materiales" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
            {!lista.length && <div style={{ padding: "22px 14px", fontSize: 12.5, color: colors.muted, textAlign: "center" }}>Ningún material con ese filtro.</div>}
            {lista.map(m => fila(m, false))}
          </div>
          {(!!cuenta.rechazados || !!cuenta.anulados) && ficha === "todos" && (
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 7, lineHeight: 1.5 }}>
              {[cuenta.rechazados && (cuenta.rechazados === 1 ? "1 rechazado" : `${cuenta.rechazados} rechazados`),
                cuenta.anulados && (cuenta.anulados === 1 ? "1 anulado, que queda en la lista para que no parezca que falta un número" : `${cuenta.anulados} anulados, que quedan en la lista para que no parezca que falta un número`)].filter(Boolean).join(" · ")}.
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Un proyecto en la primera pantalla, con sus cuentas. */
function Proyecto({ proyecto, cuenta, lead, onEntrar }) {
  const partes = [
    [cuenta.en_revision, "en revisión", TONO.en_revision.color],
    [cuenta.vencidos, cuenta.vencidos === 1 ? "vencido" : "vencidos", colors.danger],
    [cuenta.para_reenviar, "para reenviar", TONO.para_reenviar.color],
    [cuenta.cliente, cuenta.cliente === 1 ? "espera al cliente" : "esperan al cliente", TONO.espera_al_cliente.color],
    [cuenta.aprobados, cuenta.aprobados === 1 ? "aprobado" : "aprobados", TONO.aprobado.color],
    [cuenta.por_presentar, "por presentar", colors.inkSoft],
    [cuenta.rechazados, cuenta.rechazados === 1 ? "rechazado" : "rechazados", colors.danger],
  ].filter(([n]) => n > 0);
  const alTeclear = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onEntrar(); } };
  return (
    <div className="proyecto-con-materiales" role="button" tabIndex={0} aria-label={`Materiales de ${proyecto.nombre}`} onClick={onEntrar} onKeyDown={alTeclear}
      style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", cursor: "pointer", borderBottom: `1px solid ${colors.neutralSoft}` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, lineHeight: 1.35 }}>{proyecto.nombre}{lead && <span style={{ fontWeight: 400, color: colors.muted }}> (lead)</span>}</div>
        <div style={{ fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 1.5 }}>
          {partes.length
            ? partes.map(([n, dice, color], i) => <span key={dice}>{i ? " · " : ""}<b style={{ color }}>{n}</b> {dice}</span>)
            : (cuenta.anulados === 1 ? "1 anulado" : `${cuenta.anulados} anulados`)}
        </div>
      </div>
      {cuenta.todos > 0 && <span style={{ fontSize: 12, color: colors.muted, whiteSpace: "nowrap" }}>{cuenta.todos === 1 ? "1 material" : `${cuenta.todos} materiales`}</span>}
      <ChevronRight size={16} color={colors.muted} style={{ flexShrink: 0 }} />
    </div>
  );
}

/** Un material en la lista. En pantalla ancha, en columnas; con poco lugar, una tarjeta. */
function Fila({ material: m, hoy, usuarioId, cliente, presentacion, rubros, proyecto, viejas, ancha, onAbrir }) {
  const situacion = situacionDe(m, cliente, hoy);
  const tono = TONO[situacion.id] || TONO.otro;
  const quien = quienYCuandoDice(m, { cliente, usuarioId, hoy });
  const detalle = detalleDice(m, { presentacion, rubros, cliente });
  const anulado = m.estado === "anulado";
  const chico = { fontSize: 11.5, color: colors.muted, marginTop: 2, lineHeight: 1.45 };

  const elMaterial = (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: anulado ? colors.muted : colors.brand }}>{m.codigo}{proyecto && <span style={{ fontWeight: 500, color: colors.muted }}> · {proyecto}</span>}</div>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: anulado ? colors.muted : colors.ink, lineHeight: 1.35, textDecoration: anulado ? "line-through" : "none", overflowWrap: "anywhere" }}>{m.nombre}</div>
      <div className="detalle" style={{ ...chico, overflowWrap: "anywhere" }}>
        {detalle.join(" · ")}
        {finalDice(m) && <> · <b style={{ color: colors.inkSoft }}>{finalDice(m)}</b></>}
        {/* Una suma del plano a la que le faltan marcas por medir no se muestra como si estuviera completa. */}
        {!anulado && (aMediasDice(m) || soloMarcadoDice(m)) && <span className="falta-medir" style={{ color: colors.warning, fontWeight: 600 }}> · {aMediasDice(m) || soloMarcadoDice(m)}</span>}
      </div>
      {!anulado && (viejas || []).map(v => (
        <div key={v.documento_id} className="version-vieja" style={{ ...chico, color: colors.warning, fontWeight: 600 }}>{v.codigo}: {versionViejaDice(v.marcada, v.vigente, v.es_nueva)}</div>
      ))}
    </div>
  );
  const quienLoTiene = (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: quien.yo ? colors.brand : colors.ink, overflowWrap: "anywhere" }}>{quien.nombre}</div>
      <div style={{ ...chico, marginTop: 1, color: quien.tono === "vencida" ? colors.danger : quien.tono === "pronto" ? colors.warning : colors.muted, fontWeight: quien.tono ? 700 : 400 }}>{quien.nota}</div>
    </div>
  );
  const estado = <Insignia tono={tono}>{situacion.dice.toUpperCase()}</Insignia>;
  const alTeclear = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAbrir(); } };
  const comun = { cursor: "pointer", borderBottom: `1px solid ${colors.neutralSoft}`, background: quien.yo ? colors.brandSoft : "transparent" };

  if (ancha) {
    return (
      <div className="fila-material" role="button" tabIndex={0} aria-label={`${m.codigo}: ${m.nombre}`} onClick={onAbrir} onKeyDown={alTeclear}
        style={{ ...comun, display: "grid", gridTemplateColumns: "minmax(0, 1fr) 190px 150px", gap: 14, padding: "11px 14px", alignItems: "center" }}>
        {elMaterial}{quienLoTiene}<div style={{ textAlign: "right" }}>{estado}</div>
      </div>
    );
  }
  return (
    <div className="fila-material" role="button" tabIndex={0} aria-label={`${m.codigo}: ${m.nombre}`} onClick={onAbrir} onKeyDown={alTeclear} style={{ ...comun, padding: "11px 13px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>{elMaterial}</div>{estado}
      </div>
      <div style={{ marginTop: 7 }}>{quienLoTiene}</div>
    </div>
  );
}
