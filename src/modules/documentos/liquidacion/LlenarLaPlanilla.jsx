import { useState, useEffect, useRef, useCallback } from "react";
import { flushSync } from "react-dom";
import { ChevronLeft, Paperclip, X, Plus } from "lucide-react";
import { colors } from "../../../theme/colors";
import { supabase } from "../../../lib/supabase";
import { comprimirImagen } from "../../../lib/imagenes";
import { plata, cantidad, pct, periodoLargo } from "../../liquidaciones/reglas";
import { porQueNoEntra } from "../reglas";
import { tituloDelContrato, adicionalesDe, loQueSePaga } from "./reglasDelEnlace";
import {
  tituloDeLaHoja, enQueEstaDice, renglonesParaLlenar, tituloDeLoAnterior, anterioresDicen, misArchivos, pasaDice,
  adicionalVacio, periodoMal, numeroDice, numeroParaCorregir, numeroEscrito, esDeConexion,
} from "./reglasDeLlenar";

// EL PROVEEDOR LLENA SU PLANILLA DE LIQUIDACIÓN, EN SU ENLACE (CDE)
//
// Hernán, 29/12/2026: «Aceso de porveedores a la planilla para su llenado, no
// pueden topar botones unicamente los delllenado de planilla.» Al dibujo
// («Planilla de liquidación N° 2 · para llenar») contestó «Si programalo....».
//
// QUÉ ESCRIBE, y nada más: el período, la cantidad de cada renglón en este
// período, los trabajos adicionales con su precio, las actividades y sus
// archivos. Son las casillas naranjas. Lo demás lo calcula la base y acá solo
// se muestra: en esta pantalla no se suma ni se multiplica nada.
//
// SE GUARDA SOLA: cada casilla se guarda cuando se deja de escribir un momento
// y al salir de ella. Lo que se guarda va en fila, de a uno: cada respuesta trae
// la planilla como quedó en la base, y eso es lo que se muestra.
//
// «ENVIAR A REVISIÓN» es una entrega: después ya no la cambia. El equipo de la
// obra la revisa y la envía a aprobación, o se la devuelve con una nota.
//
// Todo se le pide al servidor con la llave del enlace (api/_llenarLaPlanilla.js).
// Lo único que va directo al depósito es el archivo, con el permiso de un solo
// uso que da el servidor.

/** Cuánto se espera, sin que se escriba, para guardar lo escrito. */
const PAUSA = 900;
const NO_SE_PUDO = "No se pudo guardar. Probá de nuevo.";
const NO_SUBIO = "El archivo no terminó de subir. Revisá la conexión y probá de nuevo.";
// La hoja es una tabla ancha: en una pantalla grande sale de la columna de la página.
const ANCHO = "min(1180px, calc(100vw - 28px))";

const rotulo = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };
const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: 12, padding: "14px 14px 12px", marginBottom: 12 };
const chico = { fontSize: 11.5, color: colors.muted, lineHeight: 1.5 };
const boton = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 13px", fontSize: 13.5, fontWeight: 600, color: colors.ink, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 6 };
const botonChico = { ...boton, padding: "5px 10px", fontSize: 12.5 };
const numero = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const th = { fontSize: 10.5, color: colors.muted, fontWeight: 700, letterSpacing: 0.4, textAlign: "left", padding: "9px 7px", borderBottom: `1px solid ${colors.border}`, background: colors.bg, whiteSpace: "nowrap" };
const td = { padding: "6px 7px", borderBottom: `1px solid ${colors.neutralSoft}`, verticalAlign: "middle", fontSize: 13.5, color: colors.ink };
const derecha = { textAlign: "right", ...numero };
// Lo que se escribe va en naranja. Letra de 16: con una más chica el iPhone agranda la página al tocar la casilla.
const NARANJA = "#FFFBF4";
const casilla = { border: `1.5px solid ${colors.warningBorder}`, borderRadius: 8, padding: "7px 9px", fontSize: 16, fontFamily: colors.font, color: colors.ink, background: NARANJA, outline: "none", boxSizing: "border-box", minHeight: 38, width: "100%", minWidth: 0 };
const TONO = {
  ok: { color: colors.success, background: colors.successSoft, border: `1px solid ${colors.successBorder}` },
  mal: { color: colors.danger, background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}` },
  gris: { color: colors.inkSoft, background: colors.neutralSoft, border: `1px solid ${colors.border}` },
};

/** ¿La pantalla es ancha? En una ancha los renglones van en tabla, como en la hoja; en un teléfono, uno debajo del otro. */
const PANTALLA_ANCHA = "(min-width: 1000px)";
function useAncha() {
  const [ancha, setAncha] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(PANTALLA_ANCHA).matches);
  useEffect(() => {
    const m = window.matchMedia?.(PANTALLA_ANCHA);
    if (!m) return undefined;
    const alCambiar = () => setAncha(m.matches);
    alCambiar();
    m.addEventListener?.("change", alCambiar);
    return () => m.removeEventListener?.("change", alCambiar);
  }, []);
  return ancha;
}

/**
 * Una casilla que se guarda sola: al dejar de escribir un momento y al salir.
 * `alGuardar(valor)` devuelve una promesa con { error } si no se guardó.
 * `apuro`: donde la hoja encuentra lo que se está escribiendo, para guardarlo ya (al enviar, al volver o al salir de la página).
 */
function Casilla({ valor, alGuardar, esNumero = false, multilinea = false, ancho = "100%", etiqueta, lugar = null, placeholder = "", apuro, negrita = false }) {
  const mostrar = v => (esNumero ? numeroDice(v) : String(v ?? ""));
  const [texto, setTexto] = useState(() => mostrar(valor));
  const [error, setError] = useState("");
  const escrito = useRef(texto), elValor = useRef(valor), guardarCon = useRef(alGuardar);
  const enfocada = useRef(false), reloj = useRef(null), mandado = useRef(undefined);
  elValor.current = valor;
  guardarCon.current = alGuardar;
  const poner = t => { escrito.current = t; setTexto(t); };

  // Lo que contesta la base reemplaza lo escrito, salvo mientras se escribe o si quedó algo sin guardar.
  useEffect(() => {
    if (enfocada.current || mandado.current !== undefined) return;
    const t = esNumero ? numeroDice(valor) : String(valor ?? "");
    escrito.current = t; setTexto(t); setError("");
  }, [valor, esNumero]);
  useEffect(() => () => clearTimeout(reloj.current), []);

  const igual = (a, b) => (esNumero ? Math.abs(Number(a || 0) - Number(b || 0)) < 1e-9 : String(a ?? "").trim() === String(b ?? "").trim());

  /** Guarda lo escrito, si cambió. @returns true si quedó igual a lo guardado (no había nada que mandar) */
  const guardar = () => {
    clearTimeout(reloj.current); reloj.current = null;
    const leido = esNumero ? numeroEscrito(escrito.current) : { v: String(escrito.current || "").trim() };
    if (leido.error) { setError(leido.error); return false; }
    const v = leido.v;
    if (igual(v, mandado.current !== undefined ? mandado.current : elValor.current)) return mandado.current === undefined;
    mandado.current = v;
    Promise.resolve(guardarCon.current(v)).then(r => {
      if (mandado.current === v) mandado.current = undefined;
      if (r?.error) { setError("No se guardó."); return; }
      if (!enfocada.current && mandado.current === undefined) poner(mostrar(v));
    });
    return false;
  };

  const entrar = e => {
    enfocada.current = true;
    if (apuro) apuro.current = guardar;
    if (!esNumero) return;
    const el = e.target;
    // Para corregir un número se lo muestra sin el punto de los miles; lo que quedó sin guardar se deja como está.
    if (!error && mandado.current === undefined) flushSync(() => poner(numeroParaCorregir(elValor.current)));
    // Queda elegido entero, para escribir encima. Ya mismo si se llegó con «Enter»; y otra vez enseguida, porque con el
    // dedo o el ratón el toque pone el cursor después. Si ya se escribió algo, no se elige nada: se pisaría la primera tecla.
    const alEntrar = el.value;
    const elegirTodo = () => { try { if (document.activeElement === el && el.value === alEntrar) el.select(); } catch { /* no importa */ } };
    elegirTodo();
    setTimeout(elegirTodo, 0);
  };
  const salir = () => {
    enfocada.current = false;
    if (apuro && apuro.current === guardar) apuro.current = null;
    if (guardar()) poner(mostrar(elValor.current));
  };
  const alEscribir = e => {
    poner(e.target.value); setError("");
    clearTimeout(reloj.current);
    reloj.current = setTimeout(guardar, PAUSA);
  };
  // «Enter» guarda y baja a la misma casilla del renglón siguiente, como en la planilla del equipo.
  const alTeclear = e => {
    if (e.key !== "Enter") return;
    const el = e.currentTarget;
    el.blur();
    if (lugar) el.closest(".llenar-la-planilla")?.querySelector(`[data-fila="${lugar.fila + 1}"][data-col="${lugar.col}"]`)?.focus();
  };

  const comun = {
    value: texto, placeholder, "aria-label": etiqueta, "aria-invalid": error ? true : undefined,
    ...(lugar ? { "data-fila": lugar.fila, "data-col": lugar.col } : {}),
    onFocus: entrar, onChange: alEscribir, onBlur: salir,
    style: { ...casilla, textAlign: esNumero ? "right" : "left", fontWeight: negrita || esNumero ? 700 : 400,
      ...(error ? { border: `1.5px solid ${colors.danger}` } : {}), ...(multilinea ? { minHeight: 84, resize: "vertical", lineHeight: 1.45 } : {}) },
  };
  return (
    <span style={{ display: "block", width: ancho, maxWidth: "100%" }}>
      {multilinea ? <textarea {...comun} rows={3} /> : <input {...comun} inputMode={esNumero ? "decimal" : undefined} onKeyDown={alTeclear} />}
      {error && <span role="alert" style={{ display: "block", fontSize: 11.5, color: colors.danger, marginTop: 2, textAlign: "left", whiteSpace: "normal" }}>{error}</span>}
    </span>
  );
}

// En el iPad el casillero de fecha del sistema se sale de su lugar: va adentro de una caja que lo corta.
const Fecha = ({ etiqueta, valor, alCambiar }) => (
  <label style={{ display: "block" }}>
    <span style={{ ...rotulo, display: "block", marginBottom: 3 }}>{etiqueta}</span>
    <span style={{ display: "block", overflow: "hidden", maxWidth: 190 }}>
      <input type="date" value={valor || ""} aria-label={etiqueta} onChange={e => alCambiar(e.target.value || null)} style={casilla} />
    </span>
  </label>
);

const Renglon = ({ texto, valor, fuerte = false }) => (
  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", padding: "6px 0", borderTop: fuerte ? `1.5px solid ${colors.ink}` : `1px solid ${colors.neutralSoft}` }}>
    <span style={{ fontSize: fuerte ? 14.5 : 13.5, fontWeight: fuerte ? 700 : 400, color: colors.ink }}>{texto}</span>
    <span style={{ ...numero, fontSize: fuerte ? 16 : 13.5, fontWeight: fuerte ? 700 : 600, color: colors.ink }}>{valor}</span>
  </div>
);

export default function LlenarLaPlanilla({ planilla, topeMb = 50, pedir, onVolver }) {
  const [d, setD] = useState(planilla);
  const dAhora = useRef(planilla);          // lo último que contestó la base
  const cola = useRef(Promise.resolve());   // lo que se guarda va en fila, de a uno
  const pedirCon = useRef(pedir);
  const apuro = useRef(null);               // la casilla que se está escribiendo
  const afuera = useRef("");                // por qué la planilla dejó de ser suya para cambiar
  const sinGuardar = useRef("");            // por qué no se guardó lo último que se mandó
  const archivoRef = useRef(null), subirPara = useRef(null), pie = useRef(null);
  const [pendientes, setPendientes] = useState(0);
  const [fallo, setFallo] = useState("");
  const [guardo, setGuardo] = useState(false);
  const [periodo, setPeriodo] = useState(null);       // las dos fechas mientras no se pueden guardar juntas
  const [subiendo, setSubiendo] = useState("");
  const [quitando, setQuitando] = useState(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [faltaAlgo, setFaltaAlgo] = useState(false);
  const ancha = useAncha();
  pedirCon.current = pedir;

  /**
   * Pone en la fila algo para guardar. `armar(d)` recibe la planilla como está en la base EN ESE MOMENTO
   * —lo anterior de la fila ya se guardó— y devuelve el pedido, o null si ya no hay nada que mandar.
   */
  const encolar = useCallback(armar => {
    setPendientes(x => x + 1);
    const paso = cola.current.then(async () => {
      const ahora = dAhora.current;
      const cuerpo = armar(ahora);
      if (!cuerpo) return { ok: true };
      const id = ahora.planilla.id;
      const r = await pedirCon.current({ ...cuerpo, planillaId: id });
      if (r?.planilla) { dAhora.current = r.planilla; sinGuardar.current = ""; setD(r.planilla); setFallo(""); setGuardo(true); return { ok: true }; }
      const error = r?.error || NO_SE_PUDO;
      sinGuardar.current = error;
      setFallo(error);
      // Si no fue la conexión, puede que la planilla ya no sea suya para cambiar: se vuelve a leer.
      if (!esDeConexion(error)) {
        const v = await pedirCon.current({ que: "liq-llenar-ver", planillaId: id });
        if (v?.planilla) { dAhora.current = v.planilla; setD(v.planilla); }
        else if (v?.error && !esDeConexion(v.error)) afuera.current = v.error;
      }
      return { error };
    }).catch(() => { sinGuardar.current = NO_SE_PUDO; setFallo(NO_SE_PUDO); return { error: NO_SE_PUDO }; })
      .finally(() => setPendientes(x => x - 1));
    cola.current = paso;
    return paso;
  }, []);

  // Ya pasó a aprobación, o el enlace dejó de servir: se vuelve a la lista, con el motivo.
  useEffect(() => {
    if (pendientes === 0 && afuera.current) { const motivo = afuera.current; afuera.current = ""; onVolver(motivo); }
  }, [pendientes, onVolver]);

  // Al salir de la página o pasar a otra aplicación, lo que se estaba escribiendo se guarda ya.
  useEffect(() => {
    const apurar = () => { if (typeof document === "undefined" || document.visibilityState === "hidden") apuro.current?.(); };
    const alIrse = () => apuro.current?.();
    document.addEventListener("visibilitychange", apurar);
    window.addEventListener("pagehide", alIrse);
    return () => { document.removeEventListener("visibilitychange", apurar); window.removeEventListener("pagehide", alIrse); };
  }, []);

  const p = d.planilla, k = d.contrato;
  const editable = !!d.editable;
  const renglones = renglonesParaLlenar(d);
  const loAnterior = tituloDeLoAnterior(d);
  const adicionales = adicionalesDe(d);
  const suyos = misArchivos(d);
  const pago = loQueSePaga(d);
  const esta = (d.cuentas || []).find(c => Number(c.planilla_id) === Number(p.id)) || {};
  const pide = d.pide || [];
  const enQueEsta = enQueEstaDice(d);
  const arriba = typeof document !== "undefined" ? parseInt(document.body.style.paddingTop, 10) || 0 : 0;
  // Mientras se guarda, lo que calcula la base todavía es lo de antes: se lo muestra apagado.
  const calculado = { opacity: pendientes > 0 ? 0.5 : 1, transition: "opacity .15s" };

  const guardarCantidad = (rubroId, v) => encolar(() => ({ que: "liq-llenar-cantidad", rubroId, cantidad: v }));
  // Un adicional se guarda entero: lo demás del renglón se toma de como está en la base cuando le toca.
  const guardarAdicional = (lineaId, campo, v) => encolar(ahora => {
    const l = adicionalesDe(ahora).find(x => Number(x.id) === Number(lineaId));
    if (!l) return null;
    return { que: "liq-llenar-adicional", lineaId, descripcion: l.descripcion || "", unidad: l.unidad || "",
      cantidad: Number(l.cantidad) || 0, precio: Number(l.precio_unitario) || 0, [campo]: v };
  });
  const agregarAdicional = async () => {
    const antes = new Set(adicionalesDe(dAhora.current).map(l => Number(l.id)));
    const r = await encolar(() => ({ que: "liq-llenar-adicional", descripcion: "", unidad: "", cantidad: 0, precio: 0 }));
    if (r?.error) return;
    const nuevo = adicionalesDe(dAhora.current).find(l => !antes.has(Number(l.id)));
    if (nuevo) setTimeout(() => document.querySelector(`[data-adicional="${nuevo.id}"] input`)?.focus(), 60);
  };
  const quitarAdicional = l => { setQuitando(null); return encolar(() => ({ que: "liq-llenar-adicional-quitar", lineaId: l.id })); };

  const cambiarFecha = (campo, valor) => {
    const nuevo = { desde: (periodo || p).desde || null, hasta: (periodo || p).hasta || null, [campo]: valor };
    setPeriodo(nuevo);
    if (periodoMal(nuevo.desde, nuevo.hasta)) return;
    encolar(() => ({ que: "liq-llenar-periodo", desde: nuevo.desde, hasta: nuevo.hasta }))
      .then(r => { if (!r?.error) setPeriodo(actual => (actual === nuevo ? null : actual)); });
  };
  const fechas = periodo || p;
  const malElPeriodo = periodoMal(fechas.desde, fechas.hasta);

  // ── Sus archivos ──
  const elegir = (destino, clave) => { subirPara.current = { destino, clave }; archivoRef.current?.click(); };
  // El archivo va directo al depósito con un permiso de un solo uso que da el servidor; después se le avisa que terminó.
  const subir = async (archivo, { destino, clave }) => {
    if (!archivo || subiendo) return;
    setFallo("");
    setSubiendo(clave);
    try {
      // Lo que se estaba escribiendo se guarda antes.
      apuro.current?.();
      await cola.current;
      const listo = await comprimirImagen(archivo);
      const noEntra = porQueNoEntra(listo, topeMb);
      if (noEntra) { setFallo(noEntra); return; }
      const id = dAhora.current.planilla.id;
      const permiso = await pedirCon.current({ que: "liq-llenar-subir-permiso", planillaId: id, nombre: listo.name, tamano: listo.size });
      if (permiso?.error || !permiso?.ruta) { setFallo(permiso?.error || NO_SUBIO); return; }
      const { error } = await supabase.storage.from("task-files").uploadToSignedUrl(permiso.ruta, permiso.token, listo);
      if (error) { setFallo(NO_SUBIO); return; }
      await encolar(() => ({ que: "liq-llenar-subir-listo", ruta: permiso.ruta, nombre: listo.name, ...destino }));
    } catch {
      setFallo(NO_SUBIO);
    } finally {
      // Pase lo que pase, la hoja no se queda con los botones apagados.
      setSubiendo("");
    }
  };
  const quitarArchivo = a => encolar(() => ({ que: "liq-llenar-archivo-quitar", archivoId: a.id }));
  // La pestaña se abre YA, en el mismo toque: si se abre cuando llega la respuesta, el navegador la bloquea.
  const abrirArchivo = async a => {
    const pestana = window.open("", "_blank");
    const r = await pedirCon.current({ que: "liq-llenar-archivo", planillaId: p.id, archivoId: a.id });
    if (!r?.url) { if (pestana) pestana.close(); setFallo(r?.error || "No se pudo abrir el archivo. Probá de nuevo."); return; }
    if (pestana) { try { pestana.opener = null; } catch { /* no importa */ } pestana.location.href = r.url; }
    else window.location.href = r.url;
  };

  // El nombre de cada archivo va en un solo renglón, cortado con puntos si no entra: entero se lee al dejar el cursor encima.
  const respaldos = ({ lista = [], destino, clave, haceFalta = false, texto = "Subir", ancho = 260 }) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start", minWidth: 0 }}>
      {lista.map(a => (
        <span key={a.id} className="archivo-suyo" style={{ display: "inline-flex", gap: 4, alignItems: "center", maxWidth: "100%" }}>
          <button type="button" onClick={() => abrirArchivo(a)} title={`Abrir ${a.nombre}`}
            style={{ border: "none", background: "none", padding: 0, color: colors.brand, fontSize: 12.5, cursor: "pointer", fontFamily: colors.font, textAlign: "left", display: "inline-flex", gap: 4, alignItems: "center", minWidth: 0 }}>
            <Paperclip size={12} style={{ flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: ancho }}>{a.nombre}</span>
          </button>
          {editable && (
            <button type="button" aria-label={`Quitar ${a.nombre}`} onClick={() => quitarArchivo(a)}
              style={{ border: "none", background: "none", color: colors.muted, cursor: "pointer", padding: 2, display: "inline-flex" }}><X size={14} /></button>
          )}
        </span>
      ))}
      {editable && (
        <button type="button" disabled={!!subiendo} onClick={() => elegir(destino, clave)}
          style={{ ...botonChico, opacity: subiendo && subiendo !== clave ? 0.5 : 1, ...(haceFalta && !lista.length ? { border: `1px solid ${colors.danger}`, color: colors.danger } : {}) }}>
          {subiendo === clave ? "Subiendo…" : lista.length ? "Subir otro" : texto}
        </button>
      )}
      {!editable && !lista.length && <span style={{ color: colors.muted }}>—</span>}
    </div>
  );

  // ── Volver y enviar ──
  const volver = async () => {
    // Lo que se estaba escribiendo se guarda antes de salir; si no se pudo, se avisa en la lista.
    apuro.current?.();
    await cola.current;
    onVolver(sinGuardar.current ? `Lo último que escribiste en la planilla no se guardó. ${sinGuardar.current}` : "");
  };
  const enviar = async () => {
    if (enviando) return;
    setEnviando(true);
    apuro.current?.();
    await cola.current;
    // Si lo último no se guardó, no se envía: el motivo ya está a la vista, arriba.
    if (sinGuardar.current) { setEnviando(false); setConfirmando(false); return; }
    if ((dAhora.current.pide || []).length) { setEnviando(false); setConfirmando(false); setFaltaAlgo(true); return; }
    const r = await encolar(() => ({ que: "liq-llenar-enviar" }));
    setEnviando(false); setConfirmando(false);
    if (!r?.error && typeof window !== "undefined") window.scrollTo?.(0, 0);
  };
  const quiereEnviar = () => {
    if (pide.length) { setFaltaAlgo(true); pie.current?.scrollIntoView?.({ block: "center" }); return; }
    setFaltaAlgo(false); setConfirmando(true);
  };

  const comoVa = subiendo ? "Subiendo el archivo…" : pendientes > 0 ? "Guardando…" : fallo ? fallo
    : !editable ? "" : guardo ? "Guardado" : "Se guarda sola mientras escribís";
  const casillaDe = r => (editable
    ? <Casilla esNumero valor={r.esta} etiqueta={`Cantidad de «${r.descripcion}» en este período`} placeholder="0,00"
        lugar={{ fila: r.n, col: "esta" }} apuro={apuro} alGuardar={v => guardarCantidad(r.id, v)} />
    : <span style={{ ...numero, fontWeight: 700 }}>{cantidad(r.esta)}</span>);
  const respaldoDe = (r, texto, ancho) => respaldos({ lista: suyos.deRubro.get(Number(r.id)) || [], destino: { rubroId: r.id }, clave: `r${r.id}`, haceFalta: r.pasa && !r.conRespaldo, texto, ancho });
  // El renglón que pasa lo contratado: en rojo mientras le falta el respaldo; con el respaldo, en ámbar.
  const tonoDeLoQuePasa = r => (r.conRespaldo ? colors.warning : colors.danger);
  const loQuePasa = (r, margen) => r.pasa && (
    <div style={{ fontSize: 11.5, color: tonoDeLoQuePasa(r), fontWeight: 600, marginTop: margen }}>{pasaDice(r, cantidad, r.conRespaldo)}</div>
  );

  return (
    <div className="llenar-la-planilla" style={{ width: ANCHO, marginLeft: `calc((100% - ${ANCHO}) / 2)` }}>
      <input ref={archivoRef} type="file" aria-label="Archivo de respaldo" style={{ display: "none" }}
        onChange={e => { const archivo = e.target.files?.[0]; e.target.value = ""; if (archivo && subirPara.current) subir(archivo, subirPara.current); }} />

      <div className="barra-de-la-hoja" style={{ position: "sticky", top: arriba, zIndex: 5, background: colors.bg, padding: "6px 0 8px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button type="button" style={boton} onClick={volver}><ChevronLeft size={15} /> Volver a las planillas</button>
        <span role="status" className="como-va" style={{ fontSize: 12.5, fontWeight: 600, flex: 1, minWidth: 0, lineHeight: 1.4,
          color: fallo && !pendientes && !subiendo ? colors.danger : guardo && !pendientes && !subiendo ? colors.success : colors.muted }}>{comoVa}</span>
      </div>

      <div style={caja}>
        <div style={{ fontSize: 19, fontWeight: 700, color: colors.ink, lineHeight: 1.3 }}>{tituloDeLaHoja(d)}</div>
        <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 3, overflowWrap: "anywhere" }}>Contrato {tituloDelContrato(k)} · {k.proveedor_nombre}</div>
        {editable && <div style={{ ...chico, marginTop: 6 }}>Escribí solo en las casillas naranjas. Lo demás lo calcula FOREMAN.</div>}
      </div>

      {enQueEsta && (
        <div className="en-que-esta" role="status" style={{ ...(TONO[enQueEsta.tono] || TONO.gris), borderRadius: 12, padding: "11px 14px", marginBottom: 12, lineHeight: 1.5 }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{enQueEsta.titulo}</div>
          {enQueEsta.texto && <div style={{ fontSize: 13.5, color: colors.ink, marginTop: 3, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{enQueEsta.texto}</div>}
          {enQueEsta.pie && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 3 }}>{enQueEsta.pie}</div>}
        </div>
      )}

      <div style={caja}>
        <div style={{ ...rotulo, marginBottom: 6 }}>PERÍODO</div>
        {editable ? (
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }}>
            <Fecha etiqueta="DESDE" valor={fechas.desde} alCambiar={v => cambiarFecha("desde", v)} />
            <Fecha etiqueta="HASTA" valor={fechas.hasta} alCambiar={v => cambiarFecha("hasta", v)} />
          </div>
        ) : <div style={{ fontSize: 14, color: colors.ink }}>{periodoLargo(p.desde, p.hasta)}</div>}
        {editable && malElPeriodo && <div role="alert" style={{ fontSize: 12.5, color: colors.danger, marginTop: 6 }}>{malElPeriodo}</div>}
        {anterioresDicen(d).map(t => <div key={t} style={{ ...chico, marginTop: 6 }}>{t}</div>)}
      </div>

      <div style={{ ...caja, padding: 0 }}>
        <div style={{ ...rotulo, padding: "12px 14px 8px" }}>RENGLONES DEL CONTRATO</div>
        {ancha ? (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>
                <th style={{ ...th, width: 30 }}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={th}>UND</th>
                <th style={{ ...th, ...derecha }}>CONTRATADO</th><th style={{ ...th, ...derecha }}>P. UNIT.</th>
                {loAnterior && <th style={{ ...th, ...derecha }}>{loAnterior}</th>}
                <th style={{ ...th, ...derecha, background: colors.warningSoft, color: colors.warning }}>ESTE PERÍODO</th>
                <th style={{ ...th, ...derecha }}>ACUMULADO</th><th style={{ ...th, ...derecha }}>SALDO</th>
                <th style={{ ...th, ...derecha }}>VALOR</th><th style={th}>RESPALDO</th>
              </tr></thead>
              <tbody>
                {renglones.map(r => (r.titulo != null ? (
                  <tr key={`t${r.id}`}><td style={{ ...td, background: colors.bg }} /><td colSpan={loAnterior ? 10 : 9} style={{ ...td, background: colors.bg, fontWeight: 800, fontSize: 12.5, color: colors.inkSoft, letterSpacing: 0.5 }}>{r.titulo}</td></tr>
                ) : (
                  <tr key={r.id} className="renglon-para-llenar" style={{ boxShadow: r.pasa ? `inset 3px 0 0 ${tonoDeLoQuePasa(r)}` : "none" }}>
                    <td style={td}>{r.n}</td>
                    <td style={{ ...td, minWidth: 170 }}>{r.descripcion}
                      {loQuePasa(r, 2)}
                    </td>
                    <td style={td}>{r.unidad}</td>
                    <td style={{ ...td, ...derecha }}>{cantidad(r.contratado)}</td>
                    <td style={{ ...td, ...derecha }}>{plata(r.precio)}</td>
                    {loAnterior && <td style={{ ...td, ...derecha, color: colors.muted }}>{cantidad(r.antes)}</td>}
                    <td style={{ ...td, ...derecha, background: NARANJA, width: 122 }}>{casillaDe(r)}</td>
                    <td style={{ ...td, ...derecha, ...calculado, color: r.pasa ? colors.danger : colors.ink }}>{cantidad(r.acumulado)}</td>
                    <td style={{ ...td, ...derecha, ...calculado, color: r.pasa ? colors.danger : colors.ink }}>{cantidad(r.saldo)}</td>
                    <td style={{ ...td, ...derecha, ...calculado }}>{plata(r.valor)}</td>
                    <td style={td}>{respaldoDe(r, "Subir", 110)}</td>
                  </tr>
                )))}
                <tr>
                  <td style={{ ...td, background: colors.bg }} />
                  <td colSpan={loAnterior ? 8 : 7} style={{ ...td, background: colors.bg, fontWeight: 800 }}>Valor de este período, sin IVA</td>
                  <td style={{ ...td, ...derecha, ...calculado, background: colors.bg, fontWeight: 800, fontSize: 15 }}>{plata(esta.base)}</td>
                  <td style={{ ...td, background: colors.bg }} />
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: "0 14px 12px" }}>
            {renglones.map(r => (r.titulo != null ? (
              <div key={`t${r.id}`} style={{ fontSize: 12, fontWeight: 800, color: colors.inkSoft, letterSpacing: 0.5, padding: "11px 0 4px" }}>{r.titulo}</div>
            ) : (
              <div key={r.id} className="renglon-para-llenar" style={{ padding: "10px 0 11px", borderTop: `1px solid ${colors.neutralSoft}` }}>
                <div style={{ fontSize: 14, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere" }}><b>{r.n}.</b> {r.descripcion}</div>
                <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 2, lineHeight: 1.45 }}>
                  Contratado {cantidad(r.contratado)} {r.unidad} · {plata(r.precio)} c/u{loAnterior ? ` · ${loAnterior.toLowerCase()}: ${cantidad(r.antes)}` : ""}
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 10, marginTop: 7 }}>
                  <div style={{ flex: "0 0 138px" }}>
                    <div style={{ ...rotulo, color: colors.warning, marginBottom: 3 }}>ESTE PERÍODO</div>
                    {casillaDe(r)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0, textAlign: "right", ...calculado }}>
                    <div style={{ ...numero, fontSize: 15, fontWeight: 700, color: colors.ink }}>{plata(r.valor)}</div>
                    <div style={{ fontSize: 11.5, color: r.pasa ? colors.danger : colors.muted }}>acumulado {cantidad(r.acumulado)} · saldo {cantidad(r.saldo)}</div>
                  </div>
                </div>
                {loQuePasa(r, 4)}
                {(editable || (suyos.deRubro.get(Number(r.id)) || []).length > 0) && <div style={{ marginTop: 7 }}>{respaldoDe(r, "Subir un respaldo")}</div>}
              </div>
            )))}
            <Renglon fuerte texto="Valor de este período, sin IVA" valor={<span style={calculado}>{plata(esta.base)}</span>} />
          </div>
        )}
      </div>

      {(editable || adicionales.length > 0) && (
        <div style={caja}>
          <div style={rotulo}>TRABAJOS ADICIONALES</div>
          <div style={{ ...chico, margin: "2px 0 4px" }}>Lo que hiciste y no está en el contrato. Llevan IVA{k.iva_pct != null ? ` (${pct(k.iva_pct)})` : ""}. Tu precio queda «por aprobar» hasta que lo acepte la obra, y cada uno necesita su respaldo.</div>
          {adicionales.map((l, i) => {
            const susArchivos = suyos.deLinea.get(Number(l.id)) || [];
            return (
              <div key={l.id} className="adicional-para-llenar" data-adicional={l.id} style={{ display: "flex", flexWrap: "wrap", gap: "8px 10px", alignItems: "flex-start", padding: "10px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
                <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                  <div style={{ ...rotulo, marginBottom: 3 }}>{i + 1}. QUÉ SE HIZO</div>
                  {editable
                    ? <Casilla valor={l.descripcion} negrita etiqueta={`Descripción del trabajo adicional ${i + 1}`} placeholder="Qué se hizo" apuro={apuro} alGuardar={v => guardarAdicional(l.id, "descripcion", v)} />
                    : <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, overflowWrap: "anywhere" }}>{l.descripcion || "—"}</div>}
                </div>
                <div style={{ flex: "0 0 74px" }}>
                  <div style={{ ...rotulo, marginBottom: 3 }}>UND</div>
                  {editable ? <Casilla valor={l.unidad} etiqueta={`Unidad del trabajo adicional ${i + 1}`} placeholder="m²" apuro={apuro} alGuardar={v => guardarAdicional(l.id, "unidad", v)} />
                    : <div style={{ fontSize: 14, color: colors.ink }}>{l.unidad || "—"}</div>}
                </div>
                <div style={{ flex: "0 0 112px" }}>
                  <div style={{ ...rotulo, marginBottom: 3, textAlign: "right" }}>CANTIDAD</div>
                  {editable ? <Casilla esNumero valor={l.cantidad} etiqueta={`Cantidad del trabajo adicional ${i + 1}`} placeholder="0,00" apuro={apuro} alGuardar={v => guardarAdicional(l.id, "cantidad", v)} />
                    : <div style={{ ...derecha, fontSize: 14, color: colors.ink }}>{cantidad(l.cantidad)}</div>}
                </div>
                <div style={{ flex: "0 0 122px" }}>
                  <div style={{ ...rotulo, marginBottom: 3, textAlign: "right" }}>TU PRECIO, SIN IVA</div>
                  {editable ? <Casilla esNumero valor={l.precio_unitario} etiqueta={`Precio del trabajo adicional ${i + 1}`} placeholder="0,00" apuro={apuro} alGuardar={v => guardarAdicional(l.id, "precio", v)} />
                    : <div style={{ ...derecha, fontSize: 14, color: colors.ink }}>{plata(l.precio_unitario)}</div>}
                </div>
                <div style={{ flex: "0 0 112px", textAlign: "right", ...calculado }}>
                  <div style={{ ...rotulo, marginBottom: 3 }}>VALOR</div>
                  <div style={{ ...numero, fontSize: 14.5, fontWeight: 700, color: colors.ink, paddingTop: 8 }}>{plata(l.valor_calculado)}</div>
                  <div style={{ ...numero, fontSize: 11.5, color: colors.muted }}>+ IVA {plata(l.iva)}</div>
                </div>
                <div style={{ flex: "1 1 150px", minWidth: 0 }}>
                  <div style={{ ...rotulo, marginBottom: 3 }}>RESPALDO</div>
                  {respaldos({ lista: susArchivos, destino: { lineaId: l.id }, clave: `l${l.id}`, haceFalta: !l.con_respaldo, texto: "Subir el respaldo" })}
                  <div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 4, color: l.precio_aprobado_at ? colors.success : colors.warning }}>{l.precio_aprobado_at ? "precio aprobado" : "precio por aprobar"}</div>
                </div>
                {editable && (
                  <div style={{ flex: "0 0 auto", paddingTop: 18 }}>
                    {quitando === l.id ? (
                      <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 12.5, color: colors.ink }}>
                        ¿Lo quitás?
                        <button type="button" style={{ ...botonChico, border: `1px solid ${colors.danger}`, color: colors.danger }} onClick={() => quitarAdicional(l)}>Sí, quitar</button>
                        <button type="button" style={botonChico} onClick={() => setQuitando(null)}>No</button>
                      </span>
                    ) : (
                      <button type="button" aria-label={`Quitar el trabajo adicional ${i + 1}`} onClick={() => (adicionalVacio(l, susArchivos) ? quitarAdicional(l) : setQuitando(l.id))}
                        style={{ border: "none", background: "none", color: colors.muted, cursor: "pointer", padding: 4, display: "inline-flex" }}><X size={17} /></button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {editable && <button type="button" style={{ ...botonChico, marginTop: 8 }} onClick={agregarAdicional}><Plus size={14} /> Trabajo adicional</button>}
        </div>
      )}

      {(editable || suyos.anexos.length > 0) && (
        <div style={caja}>
          <div style={rotulo}>ANEXOS</div>
          <div style={{ ...chico, margin: "2px 0 7px" }}>Fotos, actas, guías o lo que quieras adjuntar a toda la planilla{editable ? `. Hasta ${topeMb} MB cada archivo` : ""}.</div>
          {respaldos({ lista: suyos.anexos, destino: {}, clave: "anexo", texto: "Subir un archivo" })}
        </div>
      )}

      {(editable || p.actividades) && (
        <div style={caja}>
          <div style={{ ...rotulo, marginBottom: 6 }}>ACTIVIDADES EJECUTADAS</div>
          {editable
            ? <Casilla multilinea valor={p.actividades} etiqueta="Actividades ejecutadas en el período" placeholder="Qué se hizo en el período. Sale en la hoja impresa." apuro={apuro}
                alGuardar={v => encolar(() => ({ que: "liq-llenar-actividades", texto: v }))} />
            : <div style={{ fontSize: 13.5, color: colors.ink, whiteSpace: "pre-wrap", lineHeight: 1.5, overflowWrap: "anywhere" }}>{p.actividades}</div>}
        </div>
      )}

      <div style={caja} className="lo-que-se-paga">
        <div style={{ ...rotulo, marginBottom: 4 }}>LO QUE SE PAGA <span style={{ fontWeight: 400, letterSpacing: 0 }}>· lo calcula FOREMAN, no se escribe</span></div>
        <div style={calculado}>
          {pago.renglones.map(r => <Renglon key={r.texto} texto={r.texto} valor={plata(r.valor)} />)}
          <Renglon fuerte texto="Total, antes de la revisión" valor={plata(pago.total)} />
        </div>
        <div style={{ ...chico, marginTop: 6 }}>Los descuentos del período los pone la obra al revisar. Las retenciones del SRI se descuentan al pagar, contra tu factura.</div>
      </div>

      {editable && (
        <div ref={pie} className="enviar-a-revision" style={{ ...caja, border: `1px solid ${faltaAlgo && pide.length ? colors.danger : colors.border}` }}>
          {pide.length > 0 && (
            <div className="lo-que-falta" style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: faltaAlgo ? colors.danger : colors.warning }}>Para enviarla a revisión falta:</div>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 13, color: colors.ink, lineHeight: 1.55 }}>{pide.map(t => <li key={t}>{t}</li>)}</ul>
            </div>
          )}
          {confirmando && !pide.length ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: colors.ink }}>¿La enviás a revisión? Después ya no podés cambiarla.</span>
              <button type="button" disabled={enviando} style={{ ...boton, background: colors.brand, color: "#fff", border: "none", opacity: enviando ? 0.6 : 1 }} onClick={enviar}>{enviando ? "Enviando…" : "Sí, enviar"}</button>
              <button type="button" disabled={enviando} style={boton} onClick={() => setConfirmando(false)}>Todavía no</button>
            </div>
          ) : (
            <button type="button" onClick={quiereEnviar}
              style={{ ...boton, ...(pide.length ? { background: colors.neutralSoft, color: colors.muted } : { background: colors.brand, color: "#fff", border: "none" }), padding: "11px 16px", fontSize: 14.5 }}>
              Enviar a revisión
            </button>
          )}
          <div style={{ ...chico, marginTop: 8 }}>Después de «Enviar a revisión» ya no podés cambiarla. El equipo de la obra revisa las cantidades y, si hay algo que corregir, te la devuelve con una nota.</div>
        </div>
      )}
    </div>
  );
}
