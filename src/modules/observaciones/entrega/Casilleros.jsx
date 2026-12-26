import { useCallback, useEffect, useRef, useState, useLayoutEffect } from "react";
import { colors } from "../../../theme/colors";
import { guardarObservacion, asignarResponsables } from "../observaciones";
import { acordar, ponerHorario, ponerRealizado } from "./datosDeDocumentos";
import { ponerCategoria } from "./datosDeCategorias";
import { ponerEnEspera } from "./datosDeEstados";
import { arreglanDe } from "./reglasDeDocumentos";
import { loQuePusoForemanDice } from "./realizacion";
import { horaCorta, horasParaElegir } from "./horario";
import { ESTADOS_DEL_PUNTO, estadoDelPunto, enElSello } from "./estadosDelPunto";
import ElegirExterno from "./ElegirExterno";

// LOS CASILLEROS DEL PUNCH LIST, y cómo se guarda lo que se escribe en ellos.
//
// Los usan la MATRIZ (TablaParaCompletar.jsx) y la FICHA de cada punto
// (FichaDelPunto.jsx): lo que se completa en una es lo mismo que se completa en
// la otra, y se guarda igual.
//
// SE GUARDA SOLO: al salir de cada casillero, al dejar de escribir un momento
// y, si se cierra con algo a medio escribir, también. Si no se pudo guardar,
// lo escrito queda en el casillero, marcado, y se dice.

export const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };
export const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font };
export const casillero = { border: `1px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5, fontFamily: colors.font, color: colors.ink, width: "100%", boxSizing: "border-box", background: "#fff" };
export const pastilla = puesta => ({
  border: `1px solid ${puesta ? colors.brand : colors.border}`, background: puesta ? colors.brand : "#fff", color: puesta ? "#fff" : colors.inkSoft,
  borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap",
});
export const sello = { display: "inline-block", fontSize: 10, fontWeight: 700, color: colors.brand, background: colors.brandSoft, border: "none", borderRadius: 5, padding: "1px 6px", fontFamily: colors.font, whiteSpace: "nowrap", cursor: "pointer" };

/** Cómo va un punto: abierta, en proceso, resuelta, verificada. */
/**
 * El sello del estado de un punto: uno de los seis (estadosDelPunto.js), con su color y, al pasar por encima, lo que
 * quiere decir. Se le pasa la observación y lo del punto: el estado se lee de ahí, no se guarda aparte.
 * El nombre largo, «En espera de confirmación», va en dos renglones (`enElSello`): en uno se sale de su columna.
 */
export function Estado({ observacion, punto = null }) {
  const cual = estadoDelPunto(observacion, punto || {});
  const e = ESTADOS_DEL_PUNTO[cual];
  return (
    <span className="estado-del-punto" data-estado={cual} title={e.pista}
      style={{ display: "inline-block", fontSize: 9.5, fontWeight: 700, color: "#fff", background: e.tinta, borderRadius: 10, padding: "2px 7px", whiteSpace: "pre", textAlign: "center" }}>
      {enElSello(e.label)}
    </span>
  );
}

/** Cuánto se espera sin escribir para guardar, sin haber salido del casillero. */
const PAUSA_MS = 1500;
/** Lo que contesta `onGuardar` cuando lo escrito no se guarda y el casillero tiene que volver a mostrar lo que tenía. */
export const DESHACER = "deshacer";
/** Hasta dónde crece solo un casillero de varios renglones; pasado eso, se corre adentro. */
const ALTO_TOPE = 220;

/**
 * Un casillero que se guarda solo: al salir, y al dejar de escribir un
 * momento. `onGuardar(valor)` devuelve si se pudo: si no, lo escrito queda,
 * marcado en rojo, y se vuelve a intentar al salir de nuevo. Si contesta
 * DESHACER, lo escrito no se guarda y el casillero vuelve a mostrar lo que tenía.
 *
 * @param tipo  "texto" (varios renglones), "renglon", "fecha" u "hora" (una lista de horas marcadas)
 * @param foco  el cursor arranca acá: es el primer casillero de un punto nuevo
 */
export function Casillero({ valor = "", onGuardar, tipo = "texto", placeholder = "", dice = "", largo = 2000, estilo = null, foco = false }) {
  const [texto, setTexto] = useState(valor || "");
  const [fallo, setFallo] = useState(false);
  const estado = useRef({ guardado: valor || "", enfocado: false });
  estado.current.actual = texto;
  estado.current.onGuardar = onGuardar;
  // Si cambió afuera y acá no hay nada a medio escribir, se muestra lo nuevo. Una fecha o una hora se muestra aunque
  // el casillero esté abierto: ahí no hay un cursor que se pueda correr, y lo que FOREMAN supone («culminó») tiene
  // que verse apenas cambia.
  const deTiempo = tipo === "fecha" || tipo === "hora";
  useEffect(() => {
    const e = estado.current;
    if ((e.enfocado && !deTiempo) || String(e.actual).trim() !== String(e.guardado).trim()) return;
    e.guardado = valor || "";
    setTexto(valor || "");
  }, [valor, deTiempo]);
  const guardar = useCallback(async () => {
    const e = estado.current;
    const antes = e.guardado, ahora = e.actual;
    if (String(ahora).trim() === String(antes).trim()) return;
    e.guardado = ahora;
    const pudo = await e.onGuardar(ahora);
    if (pudo === DESHACER) { if (e.guardado === ahora) { e.guardado = antes; if (e.actual === ahora) setTexto(antes); } setFallo(false); }
    else if (pudo === false) { if (e.guardado === ahora) e.guardado = antes; setFallo(true); } else setFallo(false);
  }, []);
  // Al dejar de escribir un momento se guarda, sin esperar a salir: en un iPad se puede cambiar de aplicación con el casillero abierto.
  // La hora se elige de una lista: elegida, ya está entera, y se guarda sin esperar.
  const espera = tipo === "hora" ? 0 : PAUSA_MS;
  const pausa = useRef(null);
  useEffect(() => {
    if (String(texto).trim() === String(estado.current.guardado).trim()) return undefined;
    pausa.current = setTimeout(guardar, espera);
    return () => clearTimeout(pausa.current);
  }, [texto, guardar, espera]);
  // Cerrar guarda.
  useEffect(() => () => { guardar(); }, [guardar]);
  // El de varios renglones crece con lo escrito, hasta un tope: en la matriz el comentario se lee entero, sin abrirlo.
  const caja = useRef(null);
  useLayoutEffect(() => {
    const t = caja.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight + 2, ALTO_TOPE)}px`;
  }, [texto]);
  const comun = {
    value: texto, "aria-label": dice, onChange: ev => setTexto(ev.target.value),
    onFocus: () => { estado.current.enfocado = true; },
    onBlur: () => { estado.current.enfocado = false; guardar(); },
    style: { ...casillero, ...(estilo || {}), ...(fallo ? { borderColor: colors.danger, background: colors.dangerSoft } : {}) },
    title: fallo ? "No se pudo guardar: salí del casillero otra vez para probar de nuevo" : undefined,
  };
  // LA FECHA Y LA HORA VAN ADENTRO DE UNA CAJA PROPIA (`casillero-de-tiempo`, en tokens.css). En el iPad, Safari les da
  // a estos dos un ancho suyo: en la matriz cada uno se salía de su columna y pisaba al de al lado (Hernán, 22/12/2026,
  // con una foto de su iPad: «la matriz se ve rara»). El borde y el ancho de la columna los tiene la caja, que corta lo
  // que se pase; el casillero de adentro no tiene borde ni ancho propio.
  //
  // LA HORA SE ELIGE DE UNA LISTA DE HORAS MARCADAS, de media en media hora (horario.js). Con el reloj del aparato había
  // que girar los minutos desde la hora del momento (Hernán, 22/12/2026: «arranca en minutos random… No tan exacto como
  // está»). Una hora ya guardada que no es de las marcadas sigue en la lista, en su lugar.
  if (deTiempo) {
    const { style, ...delCampo } = comun;
    return (
      <span className="casillero-de-tiempo" style={{ ...style, display: "block", padding: 0, overflow: "hidden" }}>
        {tipo === "fecha" ? <input type="date" {...delCampo} /> : (
          <select {...delCampo} value={horaCorta(texto)}>
            <option value="">—</option>
            {horasParaElegir(texto).map(h => <option key={h} value={h}>{h}</option>)}
          </select>
        )}
      </span>
    );
  }
  if (tipo === "renglon") return <input type="text" maxLength={largo} placeholder={placeholder} autoFocus={foco} {...comun} />;
  return <textarea ref={caja} rows={2} maxLength={largo} placeholder={placeholder} {...comun} style={{ ...comun.style, resize: "vertical", minHeight: 38 }} />;
}

/**
 * UN MOMENTO de lo que pasó con el punto —la realización, o cuándo culminó—: su fecha y su hora, en dos casilleros.
 *
 * En «culminó», lo que supuso FOREMAN (el momento en que el punto se marcó terminado) se ve en los mismos casilleros
 * y se dice abajo. Cada casillero se guarda por separado: corregir la hora deja la fecha como estaba. Vaciar uno que
 * puso FOREMAN no cambia nada, y vuelve a mostrarlo.
 *
 * @param momento    { fecha, hora, loPusoForeman?: { fecha, hora } } (realizacion.js)
 * @param onGuardar  ({ fecha } o { hora }) → si se pudo
 * @param de         de qué es, para quien no ve la pantalla: «realización del punto 3»
 * @param rotulos    { fecha, hora }: en la ficha, los dos casilleros van uno al lado del otro, cada uno con su nombre
 */
export function Momento({ momento, onGuardar, de = "", rotulos = null }) {
  const supuso = momento?.loPusoForeman || {};
  const guardar = cual => valor => (supuso[cual] && !String(valor ?? "").trim() ? DESHACER : onGuardar({ [cual]: valor }));
  const fecha = <Casillero tipo="fecha" valor={momento?.fecha || ""} onGuardar={guardar("fecha")} dice={`Fecha de ${de}`} />;
  const hora = <Casillero tipo="hora" valor={momento?.hora || ""} onGuardar={guardar("hora")} dice={`Hora de ${de}`} />;
  if (rotulos) {
    const campo = (nombre, hijo, ancho) => <label style={{ display: "grid", gap: 3, flex: `1 1 ${ancho}px`, minWidth: 0 }}><span style={rotulo}>{nombre}</span>{hijo}</label>;
    return <div className="momento" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>{campo(rotulos.fecha, fecha, 150)}{campo(rotulos.hora, hora, 110)}</div>;
  }
  const nota = loQuePusoForemanDice(momento);
  return (
    <div className="momento" style={{ display: "grid", gap: 4 }}>
      {fecha}
      {hora}
      {nota && <span className="lo-puso-foreman" title="Es el momento en que el punto se marcó terminado. Si no fue entonces, corregilo acá." style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.3 }}>{nota}</span>}
    </div>
  );
}

/**
 * Quién lo arregla: los del equipo, de a un toque, y un Externo, que se elige de una lista —los de este proyecto y
 * los proveedores de FOREMAN— o se escribe; lo que se escribe nuevo queda guardado para la próxima (Hernán,
 * 23/12/2026: «se vayan grabando y estén en un dropdown»; ElegirExterno.jsx).
 */
export function EligiendoQuien({ observacion, responsables, users, onGente, onExterno, onListo, titulo = "¿QUIÉN LO ARREGLA?" }) {
  const { delEquipo, externo } = arreglanDe(observacion, responsables);
  return (
    <div className="eligiendo-quien" style={{ background: colors.bg, borderRadius: 8, padding: "8px 10px", display: "grid", gap: 6 }}>
      {titulo && <div style={rotulo}>{titulo}</div>}
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
        {users.map(u => {
          const puesto = delEquipo.some(r => String(r.id) === String(u.id));
          return (
            <button key={u.id} aria-pressed={puesto} style={pastilla(puesto)}
              onClick={() => onGente(puesto ? delEquipo.filter(r => String(r.id) !== String(u.id)) : [...delEquipo, { id: u.id, name: u.name }])}>
              {u.name}
            </button>
          );
        })}
      </div>
      <div style={{ maxWidth: 420 }}>
        <ElegirExterno valor={externo} leadId={observacion?.lead_id ?? null} onGuardar={onExterno} />
      </div>
      {onListo && <div><button onClick={onListo} style={enlace}>Listo</button></div>}
    </div>
  );
}

/**
 * Cómo se guarda cada cosa de un punto, igual en la matriz y en la ficha. Cada
 * función devuelve si se pudo; si no, `aviso` dice qué pasó.
 *
 * El comentario —lo que se quedó con el cliente sobre ese punto—, el horario,
 * la realización, cuándo culminó, la categoría y si está en espera de
 * confirmación van por sus funciones de la base (migraciones 520, 521, 523,
 * 524 y 526). La fecha y quién lo arregla son los de la observación, los de
 * siempre.
 *
 * @param numeros   { [id]: número en la lista }, para decir de qué punto es lo que no se guardó
 * @param puntos    { [observacion_id]: { acuerdo, hora_ingreso, hora_salida, fuentes } }
 * @param onCambio  cambió una observación: hay que volver a cargarlas
 * @param onPunto   (punto) lo del punto que se acaba de guardar
 */
export function useGuardarDelPunto({ quien = null, numeros = {}, puntos = {}, onCambio, onPunto } = {}) {
  const [aviso, setAviso] = useState("");
  const de = o => `del punto ${numeros[o.id] ?? ""}`.trim();
  const comentario = async (o, texto) => {
    const r = await acordar(o.id, texto, quien);
    if (r.error) { setAviso(`No se pudo guardar el comentario ${de(o)}: ${r.error}`); return false; }
    setAviso("");
    onPunto?.(r.punto?.observacion_id != null ? r.punto : { ...(puntos[o.id] || { fuentes: [] }), observacion_id: o.id, acuerdo: null });
    return true;
  };
  /** @param cual  "ingreso" o "salida" */
  const horario = async (o, cual, valor) => {
    const r = await ponerHorario(o.id, { [cual]: valor }, quien);
    if (r.error) { setAviso(`No se pudo guardar la hora de ${cual} ${de(o)}: ${r.error}`); return false; }
    setAviso("");
    if (r.punto?.observacion_id != null) onPunto?.(r.punto);
    return true;
  };
  /** @param cual  "realizacion" o "culmino"; @param campos  { fecha } o { hora }, o los dos */
  const realizado = async (o, cual, campos) => {
    const r = await ponerRealizado(o.id, cual, campos, quien);
    if (r.error) { setAviso(`No se pudo guardar ${cual === "culmino" ? "la terminación" : "la realización"} ${de(o)}: ${r.error}`); return false; }
    setAviso("");
    if (r.punto?.observacion_id != null) onPunto?.(r.punto);
    return true;
  };
  const enLaObservacion = async (o, campos, que) => {
    const error = await guardarObservacion(o.id, campos);
    if (error) { setAviso(`No se pudo guardar ${que} ${de(o)}: ${error}`); return false; }
    setAviso("");
    await onCambio?.();
    return true;
  };
  /** La categoría del punto (migración 524); vacía, se la saca. Una nueva queda guardada en la lista. */
  const categoria = async (o, nombre) => {
    const r = await ponerCategoria(o.id, nombre, quien);
    if (r.error) { setAviso(`No se pudo guardar la categoría ${de(o)}: ${r.error}`); return false; }
    setAviso("");
    onPunto?.(r.punto || { ...(puntos[o.id] || { fuentes: [] }), observacion_id: o.id, categoria: null });
    return true;
  };
  const gente = async (o, quienes) => {
    const error = await asignarResponsables(o.id, quienes);
    if (error) setAviso(`No se pudo guardar quién arregla el punto ${numeros[o.id] ?? ""}: ${error}`); else setAviso("");
    await onCambio?.();
  };
  /** En espera de confirmación (migración 526): `pone` la pone en espera; si no, la saca («Ya se confirmó»). */
  const espera = async (o, pone) => {
    const r = await ponerEnEspera(o.id, pone, quien);
    if (r.error) { setAviso(`No se pudo ${pone ? "poner en espera de confirmación el punto" : "sacar de la espera el punto"} ${numeros[o.id] ?? ""}: ${r.error}`); return false; }
    setAviso("");
    onPunto?.(r.punto || { ...(puntos[o.id] || { fuentes: [] }), observacion_id: o.id, espera_confirmacion: false });
    return true;
  };
  return { aviso, setAviso, comentario, horario, realizado, categoria, espera, enLaObservacion, gente };
}
