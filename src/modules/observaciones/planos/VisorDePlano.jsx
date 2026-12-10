import { useState, useEffect, useRef, useCallback } from "react";
import { X, MapPin, Plus, Minus, Maximize2, ChevronLeft, ChevronRight, PenLine, CalendarPlus, Trash2 } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { abrirPlano, abrirImagen } from "./dibujoDePlano";
import { cargarMarcasDelDocumento, cargarMarcasDeLaFoto, marcarObservacion, agregarMarcas, borrarMarca, moverPin, nuevaRonda, enlaceDeLaFoto } from "./datosDePlanos";
import {
  marcasQueSeVen, numerosDeObservaciones, insigniasDe, puntoEn, puntoDentro, esToque, zoomEntre, desplazamientoAl,
  trazoParaGuardar, anclaDe, marcaTocada, estadoQueSeVe, rondaAbiertaDe, rondaQueSeMira, hayVersionNueva, etiquetaDeRonda,
  pendientesEn, observacionesEn, pedazoVisible, puedeTocarMarca, altoDeLaCapa, fechaCorta, hoyLocal, COLOR_DEL_ESTADO, COLORES,
} from "./marcas";
import ObservacionNueva from "./ObservacionNueva";
import TarjetaDeObservacion from "./TarjetaDeObservacion";
import CapaDeMarcas from "./CapaDeMarcas";
import BarraDeDibujo from "./BarraDeDibujo";

// EL PLANO, LA FOTO O EL PDF, CON SUS OBSERVACIONES (Observaciones, CDE).
//
// Hernán, 9/12/2026: en Observaciones «se ponen pins o se hace mark up de
// planos y PDFs o fotos». Acá se abre una hoja a pantalla completa, con zoom
// —con los dedos en el iPad, o con los botones—, y cada observación se ve con
// su número y el color de su estado: rojo abierta, naranja en proceso, azul
// resuelta, verde verificada. Las anuladas no se ven.
//
// Se marca de dos formas: «Observación», tocando el punto (un pin); o
// «Dibujar», con nube, flecha, lápiz, rectángulo o texto. Con el Apple Pencil,
// el lápiz dibuja y el dedo mueve el plano. Lo dibujado se guarda como una
// observación nueva, o se le suma a la que está abierta.
//
// Cada documento tiene en Observaciones su revisión 1, 2… con su fecha («la A»
// de Hernán): se marca en la abierta; las cerradas se miran como estaban ese
// día. Sobre una foto no hay revisiones: se dibuja para su observación.

// Puede haber un visor encima de otro (la foto de una observación, abierta desde
// el plano): Escape cierra solo el de arriba.
const abiertos = [];
const CLAVE_DEL_DEDO = "foreman-dedo-dibuja";
const leerDedo = () => { try { return localStorage.getItem(CLAVE_DEL_DEDO) !== "no"; } catch { return true; } };
const guardarDedo = si => { try { localStorage.setItem(CLAVE_DEL_DEDO, si ? "si" : "no"); } catch { /* sin memoria del aparato */ } };

const chico = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", cursor: "pointer", display: "inline-flex", alignItems: "center", color: colors.inkSoft };
const panel = { position: "absolute", right: 10, bottom: 10, left: 10, maxWidth: 560, marginLeft: "auto", maxHeight: "52%", overflow: "auto",
  background: colors.surface, borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,.4)", padding: 14 };

/**
 * @param documento            el documento, con sus revisiones y sus archivos (cargarDocumentos); o
 * @param foto                 una foto de una observación, con `observacionDeLaFoto`
 * @param observacionInicial   la observación que se abre elegida («Ver en el plano»)
 * @param verAnteriores        si su cargo ve las versiones anteriores de un documento
 */
export default function VisorDePlano({ lead, documento = null, foto = null, observacionDeLaFoto = null, users = [], quien, entra = false, editable = false,
  verAnteriores = true, observacionInicial = null, rondaInicial = null, onCerrar, onCambio }) {
  const esFoto = !!foto;
  const [listo, setListo] = useState(esFoto);
  const [plano, setPlano] = useState(null);
  const [dibujo, setDibujo] = useState(null);
  const [proporcion, setProporcion] = useState(0);
  const [hoja, setHoja] = useState(1);
  const [aviso, setAviso] = useState("");
  // Por qué no se ve la hoja: no se pudo abrir, o es una versión que su cargo no ve.
  const [sinHoja, setSinHoja] = useState("");
  const [zoom, setZoom] = useState(1);
  const [marcas, setMarcas] = useState([]);
  const [rondas, setRondas] = useState([]);
  const [rondaId, setRondaId] = useState(rondaInicial);
  const [soloPendientes, setSoloPendientes] = useState(false);
  // null | "marcar" | "dibujar" | { mover: marca }
  const [modo, setModo] = useState(null);
  const [herramienta, setHerramienta] = useState("nube");
  const [color, setColor] = useState(COLORES[0].id);
  const [dedoDibuja, setDedoDibuja] = useState(leerDedo);
  const [borrador, setBorrador] = useState([]);
  const [trazando, setTrazando] = useState(null);
  // A qué observación se le suman los dibujos; null es una observación nueva.
  const [destino, setDestino] = useState(null);
  // La observación que se está por crear: { marcas }.
  const [nueva, setNueva] = useState(null);
  const [elegida, setElegida] = useState(observacionInicial);
  const [marcaElegida, setMarcaElegida] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [nitida, setNitida] = useState(null);
  const [fotoAbierta, setFotoAbierta] = useState(null);
  const [noPreguntar, setNoPreguntar] = useState(false);
  const marco = useRef(null);
  const lienzo = useRef(null);
  const lienzoNitido = useRef(null);
  const zoomRef = useRef(1);
  const hojaRef = useRef(1);
  const modoRef = useRef(null);
  const punteros = useRef(new Map());
  const gesto = useRef({ pellizco: null, huboPellizco: false });
  const trazo = useRef(null);
  const programado = useRef(null);
  // Adónde va el desplazamiento en el próximo cuadro: con los dedos llegan
  // varios movimientos antes de que se pinte, y ninguno se pierde.
  const scrollPendiente = useRef(null);
  const yo = useRef(Symbol("visor"));
  hojaRef.current = hoja;
  modoRef.current = modo;

  // ── Qué se mira ──
  const rondaAbierta = rondaAbiertaDe(rondas);
  const ronda = esFoto ? null : rondaQueSeMira(rondas, rondaId);
  const cerrada = !!ronda?.cerrada_at;
  const revision = esFoto ? null : ((ronda ? (documento.revisiones || []).find(r => r.id === ronda.revision_id) : documento.vigente) || null);
  const esLaVigente = !esFoto && !!revision && revision.id === documento.revision_vigente_id;
  const noLaVe = !esFoto && !!revision && !esLaVigente && !verAnteriores;
  const puedeMarcar = !esFoto && entra && !cerrada && !noLaVe && (!!ronda || esLaVigente);
  const puedeDibujar = entra && (esFoto || puedeMarcar);

  // ── Las marcas y las revisiones ──
  const documentoId = documento?.id ?? null;
  const fotoId = foto?.id ?? null;
  const cargar = useCallback(async () => {
    const r = esFoto ? await cargarMarcasDeLaFoto(fotoId) : await cargarMarcasDelDocumento(documentoId);
    if (r.error) setAviso(r.error);
    setMarcas(r.marcas || []);
    if (!esFoto) setRondas(r.rondas || []);
    setListo(true);
  }, [esFoto, fotoId, documentoId]);
  useEffect(() => { cargar(); }, [cargar]);

  // ── La hoja: se abre una vez por versión (o por foto), y se dibuja al cambiar de hoja ──
  const revisionRef = useRef(revision);
  revisionRef.current = revision;
  const revisionId = revision?.id ?? null;
  useEffect(() => {
    if (!listo) return undefined;
    let sigue = true;
    let abierto = null;
    setPlano(null); setDibujo(null); setProporcion(0); setNitida(null); setHoja(1); setSinHoja("");
    if (noLaVe) { setSinHoja(`Esta revisión se hizo sobre la rev. ${revisionRef.current?.revision}, una versión anterior que tu cargo no ve.`); return undefined; }
    (async () => {
      const p = esFoto ? abrirImagen(await enlaceDeLaFoto(foto))
        : revisionRef.current ? await abrirPlano(revisionRef.current) : { error: "Este documento no tiene una versión para mostrar." };
      if (!sigue) { p.cerrar?.(); return; }
      if (p.error) { setSinHoja(p.error); return; }
      abierto = p; setPlano(p);
    })();
    return () => { sigue = false; abierto?.cerrar?.(); };
    // La versión se lee de revisionRef: abrir el plano de nuevo solo si cambia cuál es.
    // eslint-disable-next-line
  }, [listo, revisionId, fotoId, noLaVe]);

  useEffect(() => {
    if (!plano) return undefined;
    let sigue = true;
    setDibujo(null); setNitida(null);
    plano.hoja(hoja).then(d => { if (sigue) setDibujo(d); }).catch(() => { if (sigue) setSinHoja("No se pudo dibujar esta hoja."); });
    return () => { sigue = false; };
  }, [plano, hoja]);

  // «Ver en el plano»: se abre en la hoja de esa observación.
  const yaFue = useRef(false);
  useEffect(() => {
    if (yaFue.current || !observacionInicial || !marcas.length || esFoto) return;
    const suya = marcas.find(m => m.observacion_id === observacionInicial && !m.borrada_at && m.ronda_id === ronda?.id);
    if (!suya) return;
    yaFue.current = true;
    if (suya.hoja > 1) setHoja(suya.hoja);
  }, [marcas, ronda, observacionInicial, esFoto]);

  // Mientras el visor está abierto, la página de atrás no se mueve.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    abiertos.push(yo.current);
    const mio = yo.current;
    return () => {
      document.body.style.overflow = antes;
      const i = abiertos.indexOf(mio);
      if (i >= 0) abiertos.splice(i, 1);
    };
  }, []);

  // Con el Apple Pencil, el lápiz no arrastra el plano: dibuja. El dedo sigue moviéndolo.
  useEffect(() => {
    const m = marco.current;
    if (!m) return undefined;
    const alTocar = ev => {
      if (modoRef.current !== "dibujar") return;
      if ([...(ev.touches || [])].some(t => t.touchType === "stylus")) ev.preventDefault();
    };
    m.addEventListener("touchstart", alTocar, { passive: false });
    m.addEventListener("touchmove", alTocar, { passive: false });
    return () => { m.removeEventListener("touchstart", alTocar); m.removeEventListener("touchmove", alTocar); };
  }, []);

  const hojas = plano?.hojas || 1;
  const visibles = esFoto ? marcasQueSeVen(marcas, { fotoId, hoja: 1 }) : marcasQueSeVen(marcas, { ronda, hoja, soloPendientes });
  const numero = esFoto ? {} : numerosDeObservaciones(marcas);
  const insignias = esFoto ? [] : insigniasDe(visibles);
  const enLaRonda = esFoto ? 0 : observacionesEn(marcas, ronda);
  const pendientes = esFoto ? 0 : pendientesEn(marcas, ronda);
  const marcaDeLaElegida = elegida == null ? null
    : visibles.find(m => m.observacion_id === elegida) || marcas.find(m => m.observacion_id === elegida && !m.borrada_at && m.ronda_id === ronda?.id) || null;
  const obsElegida = marcaDeLaElegida?.observacion || null;
  const pinDeLaElegida = visibles.find(m => m.observacion_id === elegida && m.tipo === "pin") || null;
  const dibujoTocado = marcas.find(m => m.id === marcaElegida) || null;
  const siguiente = (rondas.reduce((mx, r) => Math.max(mx, r.numero), 0) || 0) + 1;
  const versionNueva = !esFoto && hayVersionNueva(rondaAbierta, documento) && ronda?.id === rondaAbierta?.id && !noPreguntar;

  // ── Nítido con zoom: se vuelve a dibujar el pedazo que se ve ──
  const afinarAhora = useCallback(async () => {
    const m = marco.current, l = lienzo.current;
    if (!m || !l || !plano || plano.esImagen || !dibujo?.ancho) return;
    const lw = l.clientWidth, lh = l.clientHeight;
    const izq = Math.max(0, m.scrollLeft - l.offsetLeft), arr = Math.max(0, m.scrollTop - l.offsetTop);
    const vista = { izq, arr, ancho: Math.min(lw, m.scrollLeft - l.offsetLeft + m.clientWidth) - izq, alto: Math.min(lh, m.scrollTop - l.offsetTop + m.clientHeight) - arr };
    const pedazo = pedazoVisible({ lienzo: { ancho: lw, alto: lh }, vista, densidad: window.devicePixelRatio || 1, anchoDibujado: dibujo.ancho });
    if (!pedazo) { plano.cancelar?.(); setNitida(null); return; }
    const deLaHoja = hojaRef.current;
    const r = await plano.afinar(deLaHoja, pedazo);
    if (!r) return;
    const c = lienzoNitido.current;
    if (!c || hojaRef.current !== deLaHoja) { r.lienzo.width = 0; r.lienzo.height = 0; return; }
    c.width = r.lienzo.width; c.height = r.lienzo.height;
    c.getContext("2d").drawImage(r.lienzo, 0, 0);
    r.lienzo.width = 0; r.lienzo.height = 0;
    setNitida({ x: r.x, y: r.y, w: r.w, h: r.h });
  }, [plano, dibujo]);
  const pedirAfinar = useCallback(() => { clearTimeout(programado.current); programado.current = setTimeout(afinarAhora, 300); }, [afinarAhora]);
  useEffect(() => { pedirAfinar(); }, [zoom, pedirAfinar]);
  useEffect(() => () => clearTimeout(programado.current), []);

  // ── El zoom ──
  function acercar(valor, centro, corrido = null) {
    const m = marco.current;
    const viejo = zoomRef.current;
    const z = zoomEntre(valor);
    if (z === viejo && !corrido) return;
    zoomRef.current = z;
    setZoom(z);
    if (!m) return;
    const r = m.getBoundingClientRect();
    const cx = centro ? centro.x - r.left : m.clientWidth / 2;
    const cy = centro ? centro.y - r.top : m.clientHeight / 2;
    const desde = scrollPendiente.current || { left: m.scrollLeft, top: m.scrollTop };
    scrollPendiente.current = desplazamientoAl({ viejo, nuevo: z, scrollLeft: desde.left, scrollTop: desde.top, cx, cy,
      ax: corrido ? corrido.x - r.left : cx, ay: corrido ? corrido.y - r.top : cy });
    requestAnimationFrame(() => {
      const d = scrollPendiente.current;
      scrollPendiente.current = null;
      if (d) { m.scrollLeft = d.left; m.scrollTop = d.top; }
    });
  }
  const ajustar = () => { zoomRef.current = 1; setZoom(1); if (marco.current) { marco.current.scrollLeft = 0; marco.current.scrollTop = 0; } };

  // ── Dibujar ──
  const dibujando = modo === "dibujar";
  const dedoQueDibuja = dibujando && dedoDibuja;
  const esTrazo = e => dibujando && (e.pointerType === "pen" || e.pointerType === "mouse" || (e.pointerType === "touch" && dedoDibuja));

  function empezarTrazo(e) {
    const p = puntoDentro(lienzo.current?.getBoundingClientRect(), e.clientX, e.clientY);
    if (!p) return false;
    try { e.currentTarget?.setPointerCapture?.(e.pointerId); } catch { /* el navegador no lo deja: sigue igual */ }
    trazo.current = { pointerId: e.pointerId, deDedo: e.pointerType === "touch", puntos: [p] };
    if (herramienta !== "texto") setTrazando({ tipo: herramienta, color, trazo: [[p.x, p.y], [p.x, p.y]] });
    return true;
  }
  function seguirTrazo(e) {
    const t = trazo.current;
    const p = puntoDentro(lienzo.current?.getBoundingClientRect(), e.clientX, e.clientY);
    if (!t || !p) return;
    t.puntos = herramienta === "lapiz" ? [...t.puntos, p] : [t.puntos[0], p];
    if (herramienta !== "texto") setTrazando({ tipo: herramienta, color, trazo: t.puntos.map(q => [q.x, q.y]) });
  }
  function terminarTrazo() {
    const t = trazo.current;
    trazo.current = null;
    setTrazando(null);
    if (!t) return;
    if (herramienta === "texto") {
      const escrito = window.prompt("¿Qué dice?", "");
      const tr = trazoParaGuardar("texto", t.puntos);
      if (escrito && escrito.trim() && tr) setBorrador(b => [...b, { tipo: "texto", trazo: tr, color, texto: escrito.trim().slice(0, 500) }]);
      return;
    }
    const tr = trazoParaGuardar(herramienta, t.puntos);
    if (tr) setBorrador(b => [...b, { tipo: herramienta, trazo: tr, color }]);
  }
  const cancelarTrazo = () => { trazo.current = null; setTrazando(null); };
  function salirDeDibujar() { setModo(null); setBorrador([]); setDestino(null); cancelarTrazo(); }

  // ── Los dedos: un toque marca o elige; dos dedos acercan. Dibujando, el lápiz (o el dedo) traza. ──
  function alApoyar(e) {
    // Mientras dibuja el lápiz, la mano apoyada no mueve ni acerca el plano.
    if (trazo.current && !trazo.current.deDedo && e.pointerType === "touch") return;
    if (e.pointerType === "pen" && dedoDibuja) { setDedoDibuja(false); guardarDedo(false); }
    if (!punteros.current.size) gesto.current = { pellizco: null, huboPellizco: false };
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: Date.now(), tipo: e.pointerType });
    if (punteros.current.size === 1 && esTrazo(e) && !e.target?.closest?.(".pin")) { empezarTrazo(e); return; }
    if (punteros.current.size === 2) {
      // Un segundo dedo mientras se dibujaba con el dedo: era para mover el plano.
      if (trazo.current?.deDedo) cancelarTrazo();
      const [a, b] = [...punteros.current.values()];
      gesto.current = { pellizco: { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: zoomRef.current, medio: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }, huboPellizco: true };
    }
  }
  function alMover(e) {
    const p = punteros.current.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (trazo.current && trazo.current.pointerId === e.pointerId) { seguirTrazo(e); return; }
    const g = gesto.current.pellizco;
    if (g && punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      // Con el dedo que dibuja el navegador no mueve el plano: lo mueven los dos dedos.
      acercar(g.z0 * Math.hypot(a.x - b.x, a.y - b.y) / g.d0, dedoQueDibuja ? g.medio : medio, dedoQueDibuja ? medio : null);
      if (dedoQueDibuja) { g.z0 = zoomRef.current; g.d0 = Math.hypot(a.x - b.x, a.y - b.y) || 1; g.medio = medio; }
    }
  }
  function alSoltar(e) {
    const p = punteros.current.get(e.pointerId);
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) gesto.current.pellizco = null;
    if (trazo.current && trazo.current.pointerId === e.pointerId) { terminarTrazo(); return; }
    if (!p || gesto.current.huboPellizco || punteros.current.size || dibujando) return;
    if (e.target?.closest?.(".pin")) return;
    if (!esToque({ x: p.x0, y: p.y0, t: p.t0 }, { x: e.clientX, y: e.clientY, t: Date.now() })) return;
    tocarHoja(e.clientX, e.clientY);
  }
  const alCancelar = e => {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) gesto.current.pellizco = null;
    if (trazo.current?.pointerId === e.pointerId) cancelarTrazo();
  };

  async function tocarHoja(cx, cy) {
    const punto = puntoEn(lienzo.current?.getBoundingClientRect(), cx, cy);
    if (!punto) return;
    if (modo === "marcar") { setNueva({ marcas: [{ tipo: "pin", x: punto.x, y: punto.y }] }); setModo(null); setElegida(null); setMarcaElegida(null); return; }
    if (modo?.mover) {
      const pin = modo.mover;
      const e = await moverPin(pin, { hoja, ...punto });
      setModo(null);
      if (e) { setAviso(e); return; }
      await cargar();
      setElegida(pin.observacion_id);
      return;
    }
    // Con la observación nueva a medio llenar, tocar el plano no la descarta (se perdería lo
    // escrito): si es un pin, lo corre al punto tocado.
    if (nueva) {
      if (nueva.marcas.length === 1 && nueva.marcas[0].tipo === "pin") setNueva(n => ({ ...n, marcas: [{ tipo: "pin", x: punto.x, y: punto.y }] }));
      return;
    }
    const tocado = marcaTocada(visibles, punto, altoDeLaCapa(proporcion || 1), 14 / zoomRef.current);
    if (tocado) { setElegida(esFoto ? null : tocado.observacion_id); setMarcaElegida(tocado.id); setNueva(null); return; }
    setElegida(null); setMarcaElegida(null);
  }

  // ── Guardar ──
  async function terminarDibujo() {
    if (!borrador.length) { salirDeDibujar(); return; }
    const conAncla = borrador.map(b => ({ ...b, ...anclaDe(b.tipo, b.trazo) }));
    const para = esFoto ? observacionDeLaFoto : destino;
    if (para) {
      setOcupado(true);
      const e = await agregarMarcas({ observacion: para, base: esFoto ? { foto } : { documento, revision, hoja }, marcas: conAncla, quien });
      setOcupado(false);
      if (e) { setAviso(e); return; }
      salirDeDibujar();
      await cargar();
      if (!esFoto) setElegida(para.id);
      onCambio?.();
      return;
    }
    setNueva({ marcas: conAncla });
    setModo(null); setBorrador([]); cancelarTrazo();
  }

  async function guardarNueva({ datos, gente, foto: fotoDelProblema }) {
    const r = await marcarObservacion({ lead, documento, revision, hoja, hojas, marcas: nueva.marcas, datos, gente, foto: fotoDelProblema, quien });
    if (r.error) return r.error;
    setNueva(null);
    if (r.ronda?.id) setRondaId(r.ronda.id);
    await cargar();
    setElegida(r.observacion.id);
    if (r.aviso) setAviso(r.aviso);
    onCambio?.();
    return null;
  }

  async function empezarRevisionNueva() {
    const anterior = rondaAbierta;
    const cuantas = anterior ? pendientesEn(marcas, anterior) : 0;
    const otraVersion = anterior && anterior.revision_id !== documento.revision_vigente_id;
    const pregunta = anterior
      ? `¿Empezar la revisión ${siguiente}, con fecha ${fechaCorta(hoyLocal())}?\n\n`
        + `${cuantas === 0 ? "No queda ninguna observación pendiente para copiar." : cuantas === 1 ? "Se copia la observación pendiente" : `Se copian las ${cuantas} observaciones pendientes`}`
        + `${cuantas && otraVersion ? ` a la rev. ${documento.vigente?.revision} del plano` : cuantas ? ", en el mismo lugar" : ""}${cuantas ? "." : ""} `
        + `La revisión ${anterior.numero} queda guardada tal como está hoy.`
      : `¿Empezar la revisión ${siguiente}?`;
    if (!window.confirm(pregunta)) return;
    setOcupado(true);
    const r = await nuevaRonda(documento, { quien, anterior });
    setOcupado(false);
    if (r.error) { setAviso(r.error); return; }
    setRondaId(r.ronda.id); setElegida(null); setMarcaElegida(null); setNoPreguntar(false);
    await cargar();
    onCambio?.();
  }

  async function borrarElDibujo(m) {
    if (!window.confirm("¿Borrar este dibujo?")) return;
    const e = await borrarMarca(m, quien);
    if (e) { setAviso(e); return; }
    setMarcaElegida(null);
    await cargar();
    onCambio?.();
  }

  // Escape: primero cierra lo que está abierto adentro; después, el visor. Solo el de arriba.
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    const alTeclear = ev => {
      if (ev.key !== "Escape" || abiertos[abiertos.length - 1] !== yo.current) return;
      if (nueva) setNueva(null);
      else if (modo === "dibujar") { setModo(null); setBorrador([]); setDestino(null); trazo.current = null; setTrazando(null); }
      else if (modo) setModo(null);
      else if (elegida != null || marcaElegida != null) { setElegida(null); setMarcaElegida(null); }
      else cerrarRef.current?.();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [nueva, modo, elegida, marcaElegida]);

  const chip = (activo, dice, alTocar) => (
    <button onClick={alTocar} aria-pressed={activo}
      style={{ border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brand : "#fff", color: activo ? "#fff" : colors.inkSoft,
        borderRadius: 16, padding: "4px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>{dice}</button>
  );
  const titulo = esFoto ? `Foto de «${observacionDeLaFoto?.titulo || "la observación"}»` : documento.titulo;
  const arriba = esFoto ? "Dibujar sobre la foto" : `${documento.codigo} · rev. ${revision?.revision || "—"}${esLaVigente ? "" : " · no es la vigente"}`;
  const queDice = modo === "marcar" ? "Tocá el punto donde está lo que observaste."
    : modo?.mover ? `Tocá el lugar nuevo del pin ${numero[modo.mover.observacion_id] || ""}.`
    : aviso || (cerrada ? `${etiquetaDeRonda(ronda)}, cerrada: así estaba ese día.${rondaAbierta ? ` Para marcar, elegí la revisión ${rondaAbierta.numero}.` : ""}` : "");
  const borradorQueSeVe = nueva ? nueva.marcas.filter(m => m.tipo !== "pin") : borrador;
  const pinNuevo = nueva?.marcas.length === 1 && nueva.marcas[0].tipo === "pin" ? nueva.marcas[0] : null;

  return (
    <div className="visor-de-plano" role="dialog" aria-label={esFoto ? titulo : `${documento.codigo} rev. ${revision?.revision || ""}`}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#2b302d", display: "flex", flexDirection: "column", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" onClick={onCerrar}><X size={13} /> Cerrar</Button>
        <div style={{ flex: 1, minWidth: 150 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: colors.brand }}>{arriba}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{titulo}</div>
        </div>
        {!esFoto && rondas.length > 0 && (
          <select aria-label="Revisión de Observaciones" value={ronda?.id || ""} disabled={dibujando || !!nueva}
            onChange={e => { setRondaId(Number(e.target.value)); setElegida(null); setMarcaElegida(null); setModo(null); }}
            style={{ border: `1px solid ${cerrada ? colors.border : colors.brand}`, borderRadius: 8, padding: "5px 7px", fontSize: 12, fontWeight: 600, color: cerrada ? colors.inkSoft : colors.brand, background: "#fff", fontFamily: colors.font }}>
            {rondas.slice().sort((a, b) => b.numero - a.numero).map(r => (
              <option key={r.id} value={r.id}>{etiquetaDeRonda(r)}{r.cerrada_at ? " · cerrada" : ""}</option>
            ))}
          </select>
        )}
        {!esFoto && editable && entra && rondaAbierta && !cerrada && !dibujando && (
          <Button variant="outline" size="sm" disabled={ocupado || !!nueva} onClick={empezarRevisionNueva}><CalendarPlus size={13} /> Nueva revisión</Button>
        )}
        {!esFoto && chip(!soloPendientes, `Todas · ${enLaRonda}`, () => setSoloPendientes(false))}
        {!esFoto && chip(soloPendientes, `Pendientes · ${pendientes}`, () => setSoloPendientes(true))}
        {hojas > 1 && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {/* Lo dibujado y lo que se está por guardar son de esta hoja: hasta terminar, no se cambia. */}
            <button aria-label="Hoja anterior" style={chico} disabled={hoja <= 1 || dibujando || !!nueva} onClick={() => setHoja(h => Math.max(1, h - 1))}><ChevronLeft size={14} /></button>
            <span style={{ fontSize: 12, color: colors.inkSoft, whiteSpace: "nowrap" }}>Hoja {hoja} de {hojas}</span>
            <button aria-label="Hoja siguiente" style={chico} disabled={hoja >= hojas || dibujando || !!nueva} onClick={() => setHoja(h => Math.min(hojas, h + 1))}><ChevronRight size={14} /></button>
          </span>
        )}
        <span style={{ display: "inline-flex", gap: 4 }}>
          <button aria-label="Alejar" style={chico} onClick={() => acercar(zoomRef.current / 1.4)}><Minus size={14} /></button>
          <button aria-label="Acercar" style={chico} onClick={() => acercar(zoomRef.current * 1.4)}><Plus size={14} /></button>
          <button aria-label="Ver la hoja entera" style={chico} onClick={ajustar}><Maximize2 size={14} /></button>
        </span>
        {puedeMarcar && !dibujando && (
          <Button variant={modo === "marcar" ? "primary" : "outline"} size="sm" aria-pressed={modo === "marcar"} disabled={!dibujo || !!nueva}
            onClick={() => { setModo(m => (m === "marcar" ? null : "marcar")); setElegida(null); setMarcaElegida(null); }}>
            <MapPin size={13} /> {modo === "marcar" ? "Tocá el plano…" : "Observación"}
          </Button>
        )}
        {puedeDibujar && !dibujando && (
          <Button variant="primary" size="sm" disabled={!dibujo || !!nueva}
            onClick={() => { setModo("dibujar"); setDestino(null); setElegida(null); setMarcaElegida(null); }}>
            <PenLine size={13} /> Dibujar
          </Button>
        )}
      </div>

      {dibujando && (
        <BarraDeDibujo herramienta={herramienta} color={color} dedoDibuja={dedoDibuja} cuantos={borrador.length} ocupado={ocupado}
          paraQue={esFoto ? "" : destino ? `Para la observación ${numero[destino.id] || ""}` : "Para una observación nueva"}
          onHerramienta={setHerramienta} onColor={setColor}
          onDedo={() => { const si = !dedoDibuja; setDedoDibuja(si); guardarDedo(si); }}
          onDeshacer={() => setBorrador(b => b.slice(0, -1))} onListo={terminarDibujo} onCancelar={salirDeDibujar} />
      )}

      {versionNueva && !dibujando && (
        <div className="version-nueva" role="status" style={{ background: colors.brandSoft, color: colors.ink, fontSize: 12.5, padding: "8px 12px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", borderBottom: `1px solid ${colors.border}` }}>
          <span style={{ flex: 1, minWidth: 220 }}>
            <b>Este plano tiene una versión más nueva: la rev. {documento.vigente?.revision}.</b> La revisión {rondaAbierta.numero} se hizo sobre la rev. {revision?.revision}.
            {editable ? ` ¿Empezar la revisión ${siguiente} sobre la versión nueva? Se copian las pendientes.` : " Quien edita el proyecto puede empezar una revisión nueva sobre ella."}
          </span>
          {editable && entra && <Button variant="primary" size="sm" disabled={ocupado || !!nueva} onClick={empezarRevisionNueva}>Empezar la revisión {siguiente}</Button>}
          <button onClick={() => setNoPreguntar(true)} style={{ background: "none", border: "none", color: colors.inkSoft, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, fontSize: 12 }}>Ahora no</button>
        </div>
      )}

      {queDice && (
        <div role="status" style={{ background: modo ? colors.brandSoft : aviso ? colors.warningSoft : colors.neutralSoft, color: modo ? colors.brand : aviso ? colors.warning : colors.inkSoft, fontSize: 12.5, padding: "7px 12px", display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{queDice}</span>
          {modo && !dibujando && <button onClick={() => setModo(null)} style={{ background: "none", border: "none", color: "inherit", fontWeight: 700, cursor: "pointer", fontFamily: colors.font }}>Cancelar</button>}
          {!modo && aviso && <button aria-label="Cerrar el aviso" onClick={() => setAviso("")} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", display: "flex" }}><X size={13} /></button>}
        </div>
      )}

      <div ref={marco} className="marco-del-plano" onPointerDown={alApoyar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alCancelar} onScroll={pedirAfinar}
        style={{ flex: 1, overflow: "auto", touchAction: dedoQueDibuja ? "none" : "pan-x pan-y", position: "relative", cursor: modo ? "crosshair" : "default" }}>
        {!dibujo && <div style={{ color: "#e5e7e3", padding: "60px 20px", textAlign: "center", fontSize: 13, maxWidth: 520, margin: "0 auto", lineHeight: 1.5 }}>{sinHoja || "Dibujando…"}</div>}
        {dibujo && (
          <div ref={lienzo} className="lienzo-del-plano" style={{ position: "relative", width: `${zoom * 100}%`, margin: "0 auto", userSelect: "none", WebkitUserSelect: "none" }}>
            <img src={dibujo.src} alt={esFoto ? titulo : `${documento.codigo}, hoja ${hoja}`} draggable={false}
              onLoad={e => { const im = e.currentTarget; if (im.naturalWidth > 0) setProporcion(im.naturalHeight / im.naturalWidth); }}
              style={{ width: "100%", display: "block", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }} />
            <canvas ref={lienzoNitido} aria-hidden="true"
              style={{ position: "absolute", pointerEvents: "none", display: nitida ? "block" : "none",
                left: `${(nitida?.x || 0) * 100}%`, top: `${(nitida?.y || 0) * 100}%`, width: `${(nitida?.w || 0) * 100}%`, height: `${(nitida?.h || 0) * 100}%` }} />
            {proporcion > 0 && (
              <CapaDeMarcas marcas={visibles} borrador={borradorQueSeVe} trazando={trazando} proporcion={proporcion} elegida={esFoto ? null : elegida} marcaElegida={marcaElegida} />
            )}
            {insignias.map(({ observacion_id: id, marca, x, y }) => {
              const esPin = marca.tipo === "pin";
              const grande = elegida === id;
              return (
                <button key={id} className="pin" aria-label={`Observación ${numero[id]}: ${marca.observacion?.titulo || ""}`}
                  onClick={ev => { ev.stopPropagation(); if (!modo && !nueva) { setElegida(id); setMarcaElegida(null); } }}
                  style={{ position: "absolute", left: `${x * 100}%`, top: `${y * 100}%`, transform: esPin ? "translate(-50%, -50%)" : "translate(-70%, -70%)",
                    width: grande ? 32 : esPin ? 26 : 22, height: grande ? 32 : esPin ? 26 : 22, borderRadius: esPin ? "50%" : 7,
                    background: COLOR_DEL_ESTADO[estadoQueSeVe(marca, ronda)] || "#666", color: "#fff", border: `${grande ? 3 : 2}px solid #fff`,
                    boxShadow: "0 1px 5px rgba(0,0,0,.5)", fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0, fontFamily: colors.font }}>
                  {numero[id]}
                </button>
              );
            })}
            {pinNuevo && <div className="pin-nuevo" style={{ position: "absolute", left: `${pinNuevo.x * 100}%`, top: `${pinNuevo.y * 100}%`, transform: "translate(-50%, -50%)", width: 28, height: 28, borderRadius: "50%", border: "3px dashed #fff", background: "rgba(192,57,43,.65)", pointerEvents: "none" }} />}
          </div>
        )}
      </div>

      {!dibujando && (nueva || obsElegida || (esFoto && dibujoTocado)) && (
        <div className="panel-del-plano" style={panel}>
          {nueva && (
            <ObservacionNueva lead={lead} users={users} dice={pinNuevo ? "Observación nueva en este punto" : "Observación nueva con este dibujo"}
              onGuardar={guardarNueva} onCancelar={() => setNueva(null)} />
          )}
          {!nueva && obsElegida && (
            <TarjetaDeObservacion key={obsElegida.id} observacion={obsElegida} numero={numero[obsElegida.id] || "·"} quien={quien} entra={entra} editable={editable}
              cerrada={cerrada} estadoEnLaRonda={cerrada ? estadoQueSeVe(marcaDeLaElegida, ronda) : null} ronda={ronda}
              puedeMover={!!pinDeLaElegida && puedeTocarMarca(pinDeLaElegida, { editable, quienId: quien?.id, abierta: puedeMarcar })}
              onMover={() => { setModo({ mover: pinDeLaElegida }); setElegida(null); }}
              puedeDibujar={puedeMarcar} onDibujar={() => { setDestino(obsElegida); setModo("dibujar"); setMarcaElegida(null); }}
              dibujo={dibujoTocado && dibujoTocado.observacion_id === obsElegida.id ? dibujoTocado : null}
              puedeBorrarDibujo={!!dibujoTocado && puedeTocarMarca(dibujoTocado, { editable, quienId: quien?.id, abierta: puedeMarcar })}
              onBorrarDibujo={() => borrarElDibujo(dibujoTocado)}
              onVerFoto={f => setFotoAbierta({ foto: f, observacion: obsElegida })}
              onCambio={async () => { await cargar(); onCambio?.(); }} onCerrar={() => { setElegida(null); setMarcaElegida(null); }} />
          )}
          {!nueva && esFoto && dibujoTocado && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: 1, fontSize: 12.5, color: colors.ink }}>Dibujo de <b>{dibujoTocado.creado_nombre || "—"}</b></span>
              {puedeTocarMarca(dibujoTocado, { editable, quienId: quien?.id, abierta: entra }) && (
                <Button variant="secondary" size="sm" onClick={() => borrarElDibujo(dibujoTocado)}><Trash2 size={12} /> Borrar este dibujo</Button>
              )}
              <button aria-label="Cerrar" onClick={() => setMarcaElegida(null)} style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, display: "flex" }}><X size={16} /></button>
            </div>
          )}
        </div>
      )}

      {fotoAbierta && (
        <VisorDePlano lead={lead} foto={fotoAbierta.foto} observacionDeLaFoto={fotoAbierta.observacion} users={users} quien={quien} entra={entra} editable={editable}
          onCerrar={() => setFotoAbierta(null)} onCambio={onCambio} />
      )}
    </div>
  );
}
