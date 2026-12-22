import { useCallback, useEffect, useRef, useState } from "react";
import { colors } from "../../../theme/colors";
import { guardarObservacion, asignarResponsables } from "../observaciones";
import { acordar } from "./datosDeDocumentos";
import { FALTAS, leFaltaCompletar, loQueFaltaCompletar, arreglanDe, deDondeSalio, etiquetasDe } from "./reglasDeDocumentos";
import { quienesLaArreglan } from "./listaDeEntrega";
import { fechaCorta } from "../planos/marcas";

// LA TABLA PARA COMPLETAR (Hernán, 22/12/2026: «que NOVA los organice y de ahí
// fechas y acuerdos las organizo manualmente»).
//
// Los puntos de la lista, uno por renglón, con los tres casilleros que se
// llenan a mano: el ACUERDO —lo que se quedó con el cliente sobre ese punto—,
// PARA CUÁNDO y QUIÉN LO ARREGLA. «Para cuándo» y «quién lo arregla» son los
// que la observación ya tenía; el acuerdo es nuevo (migración 520), y lo ve el
// cliente en su enlace.
//
// SE GUARDA SOLO: al salir de cada casillero, al dejar de escribir un momento
// y, si se cierra con algo a medio escribir, también. Si no se pudo guardar,
// lo escrito queda en el casillero, marcado, y se dice.
//
// Los filtros —«Sin acuerdo», «Sin fecha», «Sin responsable»— muestran lo que
// faltaba AL ELEGIRLOS: un renglón no se va de la vista mientras se lo está
// completando.
//
// La completa quien edita el proyecto; los demás la ven.

const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font };
const casillero = { border: `1px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5, fontFamily: colors.font, color: colors.ink, width: "100%", boxSizing: "border-box", background: "#fff" };
const ficha = puesta => ({
  border: `1px solid ${puesta ? colors.brand : colors.border}`, background: puesta ? colors.brand : "#fff", color: puesta ? "#fff" : colors.inkSoft,
  borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap",
});
const sello = { display: "inline-block", fontSize: 10, fontWeight: 700, color: colors.brand, background: colors.brandSoft, border: "none", borderRadius: 5, padding: "1px 6px", fontFamily: colors.font, whiteSpace: "nowrap", cursor: "pointer" };

/** Cuánto se espera sin escribir para guardar, sin haber salido del casillero. */
const PAUSA_MS = 1500;

/**
 * Un casillero que se guarda solo: al salir, y al dejar de escribir un
 * momento. `onGuardar(valor)` devuelve si se pudo: si no, lo escrito queda,
 * marcado en rojo, y se vuelve a intentar al salir de nuevo.
 */
function Casillero({ valor = "", onGuardar, fecha = false, placeholder = "", dice = "" }) {
  const [texto, setTexto] = useState(valor || "");
  const [fallo, setFallo] = useState(false);
  const estado = useRef({ guardado: valor || "", enfocado: false });
  estado.current.actual = texto;
  estado.current.onGuardar = onGuardar;
  // Si cambió afuera y acá no hay nada a medio escribir, se muestra lo nuevo.
  useEffect(() => {
    const e = estado.current;
    if (e.enfocado || String(e.actual).trim() !== String(e.guardado).trim()) return;
    e.guardado = valor || "";
    setTexto(valor || "");
  }, [valor]);
  const guardar = useCallback(async () => {
    const e = estado.current;
    const antes = e.guardado, ahora = e.actual;
    if (String(ahora).trim() === String(antes).trim()) return;
    e.guardado = ahora;
    const pudo = await e.onGuardar(ahora);
    if (pudo === false) { if (e.guardado === ahora) e.guardado = antes; setFallo(true); } else setFallo(false);
  }, []);
  // Al dejar de escribir un momento se guarda, sin esperar a salir: en un iPad se puede cambiar de aplicación con el casillero abierto.
  const pausa = useRef(null);
  useEffect(() => {
    if (String(texto).trim() === String(estado.current.guardado).trim()) return undefined;
    pausa.current = setTimeout(guardar, PAUSA_MS);
    return () => clearTimeout(pausa.current);
  }, [texto, guardar]);
  // Cerrar guarda.
  useEffect(() => () => { guardar(); }, [guardar]);
  const comun = {
    value: texto, "aria-label": dice, onChange: ev => setTexto(ev.target.value),
    onFocus: () => { estado.current.enfocado = true; },
    onBlur: () => { estado.current.enfocado = false; guardar(); },
    style: { ...casillero, ...(fallo ? { borderColor: colors.danger, background: colors.dangerSoft } : {}) },
    title: fallo ? "No se pudo guardar: salí del casillero otra vez para probar de nuevo" : undefined,
  };
  return fecha
    ? <input type="date" {...comun} />
    : <textarea rows={2} maxLength={2000} placeholder={placeholder} {...comun} style={{ ...comun.style, resize: "vertical", minHeight: 38 }} />;
}

/** Quién lo arregla: los del equipo, de a un toque, y un contratista por su nombre. */
function EligiendoQuien({ observacion, responsables, users, onGente, onExterno, onListo }) {
  const { delEquipo, externo } = arreglanDe(observacion, responsables);
  return (
    <div className="eligiendo-quien" style={{ gridColumn: "1 / -1", background: colors.bg, borderRadius: 8, padding: "8px 10px", display: "grid", gap: 6 }}>
      <div style={rotulo}>¿QUIÉN LO ARREGLA?</div>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
        {users.map(u => {
          const puesto = delEquipo.some(r => String(r.id) === String(u.id));
          return (
            <button key={u.id} aria-pressed={puesto} style={ficha(puesto)}
              onClick={() => onGente(puesto ? delEquipo.filter(r => String(r.id) !== String(u.id)) : [...delEquipo, { id: u.id, name: u.name }])}>
              {u.name}
            </button>
          );
        })}
      </div>
      <div style={{ maxWidth: 340 }}>
        <Casillero valor={externo} onGuardar={onExterno} placeholder="O un contratista, por su nombre" dice="Contratista" />
      </div>
      <div><button onClick={onListo} style={enlace}>Listo</button></div>
    </div>
  );
}

/**
 * @param observaciones  los puntos de la lista que se están viendo
 * @param numeros        { [id]: número en la lista }
 * @param puntos         { [observacion_id]: { acuerdo, fuentes } } (datosDePuntos)
 * @param responsables   { [observacion_id]: [{ usuario_id, nombre }] }
 * @param documentos     los de la lista, para decir de dónde salió cada punto
 * @param editable       edita el proyecto: completa la tabla
 * @param onCambio       cambió una observación (la fecha, quién la arregla): hay que volver a cargarlas
 * @param onPunto        (punto) el acuerdo que se acaba de guardar
 * @param onVer          (documentoId, pagina) abrir la página de donde salió
 */
export default function TablaParaCompletar({ observaciones = [], numeros = {}, puntos = {}, responsables = {}, documentos = [], users = [], editable = false, quien = null, onCambio, onPunto, onVer }) {
  const [falta, setFalta] = useState("todos");
  const [fijos, setFijos] = useState(null);     // los que faltaban al elegir el filtro
  const [eligiendo, setEligiendo] = useState(null);
  const [aviso, setAviso] = useState("");
  const datos = { puntos, responsables };
  const cuentas = loQueFaltaCompletar(observaciones, datos);
  const etiquetas = etiquetasDe(documentos);

  const elegir = id => {
    setFalta(id);
    setFijos(id === "todos" ? null : new Set(observaciones.filter(o => leFaltaCompletar(o, id, datos)).map(o => String(o.id))));
  };
  const filas = observaciones.filter(o => !fijos || fijos.has(String(o.id))).sort((a, b) => (numeros[a.id] ?? 1e9) - (numeros[b.id] ?? 1e9));

  const guardarAcuerdo = async (o, texto) => {
    const r = await acordar(o.id, texto, quien);
    if (r.error) { setAviso(`No se pudo guardar el acuerdo del punto ${numeros[o.id] ?? ""}: ${r.error}`); return false; }
    setAviso("");
    onPunto?.(r.punto || { ...(puntos[o.id] || { fuentes: [] }), observacion_id: o.id, acuerdo: null });
    return true;
  };
  const guardarEnLaObservacion = async (o, campos, que) => {
    const error = await guardarObservacion(o.id, campos);
    if (error) { setAviso(`No se pudo guardar ${que} del punto ${numeros[o.id] ?? ""}: ${error}`); return false; }
    setAviso("");
    await onCambio?.();
    return true;
  };
  const guardarGente = async (o, gente) => {
    const error = await asignarResponsables(o.id, gente);
    if (error) setAviso(`No se pudo guardar quién arregla el punto ${numeros[o.id] ?? ""}: ${error}`); else setAviso("");
    await onCambio?.();
  };

  return (
    <div className="tabla-para-completar" style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 8 }}>
        {FALTAS.map(f => (
          <button key={f.id} onClick={() => elegir(f.id)} aria-pressed={falta === f.id} style={ficha(falta === f.id)}>
            {f.dice} <span style={{ opacity: 0.75, fontWeight: 400 }}>{cuentas[f.id]}</span>
          </button>
        ))}
      </div>
      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.danger, marginBottom: 8, lineHeight: 1.5 }}>{aviso}</div>}

      <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "4px 10px" }}>
        <div className="fila encabezado" style={rotulo}>
          <div>N°</div><div>PUNTO</div><div>ACUERDO</div><div>PARA CUÁNDO</div><div>QUIÉN LO ARREGLA</div>
        </div>
        {filas.map(o => {
          const quienes = quienesLaArreglan(o, responsables);
          const fuentes = deDondeSalio(puntos[o.id]?.fuentes, etiquetas);
          const acuerdo = puntos[o.id]?.acuerdo || "";
          return (
            <div key={o.id} className="fila" data-punto={o.id}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.muted, paddingTop: 6 }}>{numeros[o.id] ?? "–"}</div>
              <div className="celda" style={{ minWidth: 0, paddingTop: 5 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere", lineHeight: 1.4 }}>{o.titulo}</div>
                {o.ubicacion && <div style={{ fontSize: 11, color: colors.muted }}>{o.ubicacion}</div>}
                {fuentes.length > 0 && (
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 3 }}>
                    {fuentes.map((x, i) => <button key={i} onClick={() => onVer?.(x.documentoId, x.pagina)} title="Abrir esa página del documento" style={sello}>{x.dice}</button>)}
                  </div>
                )}
              </div>
              <div className="celda" data-rotulo="ACUERDO" style={{ minWidth: 0 }}>
                {editable
                  ? <Casillero valor={acuerdo} onGuardar={t => guardarAcuerdo(o, t)} placeholder="Lo que se quedó con el cliente" dice={`Acuerdo del punto ${numeros[o.id] ?? ""}`} />
                  : <div style={{ fontSize: 12.5, color: acuerdo ? colors.ink : colors.muted, whiteSpace: "pre-wrap", overflowWrap: "anywhere", paddingTop: 5 }}>{acuerdo || "—"}</div>}
              </div>
              <div className="celda" data-rotulo="PARA CUÁNDO">
                {editable
                  ? <Casillero fecha valor={o.fecha_limite || ""} onGuardar={v => guardarEnLaObservacion(o, { fecha_limite: v || null }, "la fecha")} dice={`Para cuándo, punto ${numeros[o.id] ?? ""}`} />
                  : <div style={{ fontSize: 12.5, color: o.fecha_limite ? colors.ink : colors.muted, paddingTop: 5 }}>{o.fecha_limite ? fechaCorta(o.fecha_limite) : "—"}</div>}
              </div>
              <div className="celda" data-rotulo="QUIÉN LO ARREGLA" style={{ minWidth: 0, paddingTop: 5 }}>
                <span style={{ fontSize: 12.5, color: quienes.length ? colors.ink : colors.muted, overflowWrap: "anywhere" }}>{quienes.join(", ") || "—"}</span>
                {editable && eligiendo !== o.id && <> <button onClick={() => setEligiendo(o.id)} style={{ ...enlace, fontWeight: 500 }}>{quienes.length ? "cambiar" : "elegir"}</button></>}
              </div>
              {editable && eligiendo === o.id && (
                <EligiendoQuien observacion={o} responsables={responsables} users={users}
                  onGente={gente => guardarGente(o, gente)}
                  onExterno={t => guardarEnLaObservacion(o, { responsable_externo: String(t).trim() || null }, "el contratista")}
                  onListo={() => setEligiendo(null)} />
              )}
            </div>
          );
        })}
        {!filas.length && <div style={{ fontSize: 12, color: colors.muted, padding: "14px 4px", textAlign: "center" }}>{falta === "todos" ? "No hay puntos para completar." : "A ninguno le falta eso."}</div>}
      </div>
      <div style={{ fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
        {editable
          ? "Se guarda solo al salir de cada casillero. El acuerdo y la fecha los ve el cliente en su enlace."
          : "La completa quien edita el proyecto. El acuerdo y la fecha los ve el cliente en su enlace."}
      </div>
    </div>
  );
}
