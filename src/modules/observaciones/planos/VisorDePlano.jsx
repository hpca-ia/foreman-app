import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { X, MapPin, Plus, Minus, Maximize2, ChevronLeft, ChevronRight, PenLine, CalendarPlus, Trash2, List } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { abrirPlano, abrirImagen } from "./dibujoDePlano";
import { cargarMarcasDelDocumento, cargarMarcasDeLaFoto, marcarObservacion, agregarMarcas, pedirCambio, borrarMarca, moverPin, nuevaRonda, enlaceDeLaFoto } from "./datosDePlanos";
import {
  marcasQueSeVen, numerosDeObservaciones, insigniasDe, puntoEn, puntoDentro, esToque, zoomEntre, desplazamientoAl,
  trazoParaGuardar, anclaDe, marcaTocada, estadoQueSeVe, colorDeLaMarca, esDeCambio, etiquetaDeCambio, rondaAbiertaDe, rondaQueSeMira, hayVersionNueva,
  etiquetaDeRonda, pendientesEn, observacionesEn, cambiosPendientesEn, cambiosEn, listaDeLaRevision, pedazoVisible, puedeTocarMarca, altoDeLaCapa, hoyLocal, COLORES,
} from "./marcas";
import ObservacionNueva from "./ObservacionNueva";
import TarjetaDeObservacion from "./TarjetaDeObservacion";
import CambioNuevo from "./CambioNuevo";
import TarjetaDeCambio from "./TarjetaDeCambio";
import ListaDelPlano from "./ListaDelPlano";
import RevisionNueva from "./RevisionNueva";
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
// Y después: «los pines y observaciones escritas van de la mano. Markup puede
// ser observaciones de un plano para generar cambios en plano o dibujo»
// (migración 513). En el plano se marca de dos formas: «Observación», tocando
// el punto (un pin), para lo que se vio en obra; o «Mark-up», con nube,
// flecha, lápiz, rectángulo o texto, para pedirle un cambio al plano (M1,
// M2…: violeta pendiente, verde incorporado, gris descartado). Con el Apple
// Pencil, el lápiz dibuja y el dedo mueve el plano. Sobre una foto, «Dibujar»
// marca para su observación. «Lista» muestra lo mismo en lista, y tocar una
// fila lleva el plano a su lugar.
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
  // En el plano, a qué cambio se le suman los dibujos; null es un cambio nuevo.
  const [destino, setDestino] = useState(null);
  // Lo que se está por crear: { marcas, deCambio } — una observación con su pin, o un cambio al plano con sus dibujos.
  const [nueva, setNueva] = useState(null);
  // Lo abierto, de a uno: una observación (su id), un cambio (su id) y el dibujo tocado.
  const [elegida, setElegida] = useState(observacionInicial);
  const [cambioElegido, setCambioElegido] = useState(null);
  const [marcaElegida, setMarcaElegida] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [nitida, setNitida] = useState(null);
  const [fotoAbierta, setFotoAbierta] = useState(null);
  const [noPreguntar, setNoPreguntar] = useState(false);
  const [verLista, setVerLista] = useState(false);
  const [preguntando, setPreguntando] = useState(false);
  // En una pantalla angosta (el teléfono), la lista va encima del plano; si no, al costado.
  const [angosto, setAngosto] = useState(() => window.innerWidth < 760);
  // Adónde llevar el plano (una fila de la lista, «Ver en el plano»): { hoja, x, y }.
  const [objetivo, setObjetivo] = useState(null);
  // La hoja cuya imagen ya cargó: hasta entonces no se sabe cuánto mide.
  const [hojaCargada, setHojaCargada] = useState(null);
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
  // Se abre una cosa por vez: una observación o un cambio (y, si se tocó, su dibujo).
  const elegir = (obsId = null, cambioId = null, marcaId = null) => { setElegida(obsId); setCambioElegido(cambioId); setMarcaElegida(marcaId); };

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
    // El dibujo dice de qué hoja es: al cambiar de hoja, por un momento se sigue viendo la anterior.
    plano.hoja(hoja).then(d => { if (sigue) setDibujo({ ...d, hoja }); }).catch(() => { if (sigue) setSinHoja("No se pudo dibujar esta hoja."); });
    return () => { sigue = false; };
  }, [plano, hoja]);

  // «Ver en el plano»: se abre en la hoja de esa observación, con su pin en el medio.
  const yaFue = useRef(false);
  useEffect(() => {
    if (yaFue.current || !observacionInicial || !marcas.length || esFoto) return;
    const suya = marcas.find(m => m.observacion_id === observacionInicial && !m.borrada_at && m.ronda_id === ronda?.id);
    if (!suya) return;
    yaFue.current = true;
    if (suya.hoja > 1) setHoja(suya.hoja);
    setObjetivo({ hoja: Number(suya.hoja) || 1, x: Number(suya.x), y: Number(suya.y) });
  }, [marcas, ronda, observacionInicial, esFoto]);

  // Llevar el plano a un pin o a un dibujo: se acerca —al doble, si estaba más lejos— y queda en el medio.
  // Espera a que esa hoja esté dibujada y su imagen cargada: antes no se sabe cuánto mide, y
  // centrar la hoja anterior se pierde al cambiar.
  useLayoutEffect(() => {
    const m = marco.current, l = lienzo.current;
    if (!objetivo || !m || !l || !dibujo || hoja !== objetivo.hoja || dibujo.hoja !== objetivo.hoja || hojaCargada !== dibujo.src) return;
    if (zoom < 2) { zoomRef.current = 2; setZoom(2); return; }
    m.scrollLeft = Math.max(0, l.offsetLeft + objetivo.x * l.clientWidth - m.clientWidth / 2);
    m.scrollTop = Math.max(0, l.offsetTop + objetivo.y * l.clientHeight - m.clientHeight / 2);
    setObjetivo(null);
  }, [objetivo, dibujo, hoja, hojaCargada, zoom]);

  useEffect(() => {
    const medir = () => setAngosto(window.innerWidth < 760);
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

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
  // Las fichas de arriba cuentan las dos cosas: observaciones de obra y cambios al plano.
  const enLaRonda = esFoto ? 0 : observacionesEn(marcas, ronda) + cambiosEn(marcas, ronda);
  const pendientes = esFoto ? 0 : pendientesEn(marcas, ronda) + cambiosPendientesEn(marcas, ronda);
  const enEsta = (m, campo, id) => m[campo] === id && !m.borrada_at && m.ronda_id === ronda?.id;
  const marcaDeLaElegida = elegida == null ? null
    : visibles.find(m => m.observacion_id === elegida) || marcas.find(m => enEsta(m, "observacion_id", elegida)) || null;
  const obsElegida = marcaDeLaElegida?.observacion || null;
  const pinDeLaElegida = visibles.find(m => m.observacion_id === elegida && m.tipo === "pin") || null;
  const marcaDelCambio = cambioElegido == null ? null
    : visibles.find(m => m.cambio_id === cambioElegido) || marcas.find(m => enEsta(m, "cambio_id", cambioElegido)) || null;
  const cambioAbierto = marcaDelCambio?.cambio || null;
  // Sus dibujos en la revisión abierta: el último no se borra (se descarta el cambio).
  const dibujosDelCambio = cambioElegido == null || !rondaAbierta ? []
    : marcas.filter(m => m.cambio_id === cambioElegido && !m.borrada_at && m.ronda_id === rondaAbierta.id);
  const dibujoTocado = marcas.find(m => m.id === marcaElegida) || null;
  const siguiente = (rondas.reduce((mx, r) => Math.max(mx, r.numero), 0) || 0) + 1;
  const versionNueva = !esFoto && hayVersionNueva(rondaAbierta, documento) && ronda?.id === rondaAbierta?.id && !noPreguntar;
  const lista = verLista && !esFoto ? listaDeLaRevision(marcas, { ronda, soloPendientes, numeros: numero }) : null;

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
    if (modo === "marcar") { setNueva({ marcas: [{ tipo: "pin", x: punto.x, y: punto.y }], deCambio: false }); setModo(null); elegir(); return; }
    if (modo?.mover) {
      const pin = modo.mover;
      const e = await moverPin(pin, { hoja, ...punto });
      setModo(null);
      if (e) { setAviso(e); return; }
      await cargar();
      elegir(pin.observacion_id);
      return;
    }
    // Con la observación nueva a medio llenar, tocar el plano no la descarta (se perdería lo
    // escrito): si es un pin, lo corre al punto tocado.
    if (nueva) {
      if (nueva.marcas.length === 1 && nueva.marcas[0].tipo === "pin") setNueva(n => ({ ...n, marcas: [{ tipo: "pin", x: punto.x, y: punto.y }] }));
      return;
    }
    // Un dibujo tocado: en el plano es de un cambio, y se abre el cambio; en una foto, se elige el dibujo.
    const tocado = marcaTocada(visibles, punto, altoDeLaCapa(proporcion || 1), 14 / zoomRef.current);
    if (tocado && esDeCambio(tocado)) elegir(null, tocado.cambio_id, tocado.id);
    else if (tocado) elegir(esFoto ? null : tocado.observacion_id, null, tocado.id);
    else elegir();
  }

  // ── Guardar ──
  async function terminarDibujo() {
    if (!borrador.length) { salirDeDibujar(); return; }
    const conAncla = borrador.map(b => ({ ...b, ...anclaDe(b.tipo, b.trazo) }));
    if (esFoto || destino) {
      const para = destino;
      setOcupado(true);
      const e = esFoto
        ? await agregarMarcas({ observacion: observacionDeLaFoto, base: { foto }, marcas: conAncla, quien })
        : await agregarMarcas({ cambio: para, base: { documento, revision, hoja }, marcas: conAncla, quien });
      setOcupado(false);
      if (e) { setAviso(e); return; }
      salirDeDibujar();
      await cargar();
      if (!esFoto) elegir(null, para.id);
      onCambio?.();
      return;
    }
    // Un cambio nuevo al plano: falta decir qué hay que cambiar y quién lo cambia.
    setNueva({ marcas: conAncla, deCambio: true });
    setModo(null); setBorrador([]); cancelarTrazo();
  }

  async function guardarNueva({ datos, gente, foto: fotoDelProblema }) {
    const r = await marcarObservacion({ lead, documento, revision, hoja, hojas, marcas: nueva.marcas, datos, gente, foto: fotoDelProblema, quien });
    if (r.error) return r.error;
    setNueva(null);
    if (r.ronda?.id) setRondaId(r.ronda.id);
    await cargar();
    elegir(r.observacion.id);
    if (r.aviso) setAviso(r.aviso);
    onCambio?.();
    return null;
  }

  async function guardarCambioNuevo({ texto, responsable }) {
    const r = await pedirCambio({ documento, revision, hoja, marcas: nueva.marcas, texto, responsable, quien });
    if (r.error) return r.error;
    setNueva(null);
    if (r.ronda?.id) setRondaId(r.ronda.id);
    await cargar();
    elegir(null, r.cambio.id);
    onCambio?.();
    return null;
  }

  // La revisión siguiente: se pregunta en RevisionNueva —con qué cambios trae la versión nueva, si la hay—.
  async function empezarRevision({ incorporados = [] } = {}) {
    const r = await nuevaRonda(documento, { quien, anterior: rondaAbierta, incorporados });
    if (r.error) return r.error;
    setPreguntando(false);
    setRondaId(r.ronda.id); elegir(); setNoPreguntar(false);
    await cargar();
    onCambio?.();
    return null;
  }

  async function borrarElDibujo(m) {
    if (!window.confirm("¿Borrar este dibujo?")) return;
    const e = await borrarMarca(m, quien);
    if (e) { setAviso(e); return; }
    setMarcaElegida(null);
    await cargar();
    onCambio?.();
  }

  // Desde la lista: abre la observación o el cambio y lleva el plano a su lugar (en su hoja).
  function irA({ tipo, id, hoja: suHoja, x, y }) {
    if (tipo === "cambio") elegir(null, id); else elegir(id);
    if (suHoja !== hoja) setHoja(suHoja);
    setObjetivo({ hoja: suHoja, x, y });
    if (angosto) setVerLista(false);
  }

  // Escape: primero cierra lo que está abierto adentro; después, el visor. Solo el de arriba.
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    const alTeclear = ev => {
      if (ev.key !== "Escape" || abiertos[abiertos.length - 1] !== yo.current) return;
      if (preguntando) setPreguntando(false);
      else if (nueva) setNueva(null);
      else if (modo === "dibujar") { setModo(null); setBorrador([]); setDestino(null); trazo.current = null; setTrazando(null); }
      else if (modo) setModo(null);
      else if (elegida != null || cambioElegido != null || marcaElegida != null) { setElegida(null); setCambioElegido(null); setMarcaElegida(null); }
      else if (verLista) setVerLista(false);
      else cerrarRef.current?.();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [preguntando, nueva, modo, elegida, cambioElegido, marcaElegida, verLista]);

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
            onChange={e => { setRondaId(Number(e.target.value)); elegir(); setModo(null); }}
            style={{ border: `1px solid ${cerrada ? colors.border : colors.brand}`, borderRadius: 8, padding: "5px 7px", fontSize: 12, fontWeight: 600, color: cerrada ? colors.inkSoft : colors.brand, background: "#fff", fontFamily: colors.font }}>
            {rondas.slice().sort((a, b) => b.numero - a.numero).map(r => (
              <option key={r.id} value={r.id}>{etiquetaDeRonda(r)}{r.cerrada_at ? " · cerrada" : ""}</option>
            ))}
          </select>
        )}
        {!esFoto && editable && entra && rondaAbierta && !cerrada && !dibujando && (
          <Button variant="outline" size="sm" disabled={ocupado || !!nueva || !!modo} onClick={() => setPreguntando(true)}><CalendarPlus size={13} /> Nueva revisión</Button>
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
            onClick={() => { setModo(m => (m === "marcar" ? null : "marcar")); elegir(); }}>
            <MapPin size={13} /> {modo === "marcar" ? "Tocá el plano…" : "Observación"}
          </Button>
        )}
        {puedeDibujar && !dibujando && (
          <Button variant="primary" size="sm" disabled={!dibujo || !!nueva} title={esFoto ? undefined : "Dibujar sobre el plano para pedirle un cambio"}
            onClick={() => { setModo("dibujar"); setDestino(null); elegir(); }}>
            <PenLine size={13} /> {esFoto ? "Dibujar" : "Mark-up"}
          </Button>
        )}
        {!esFoto && (
          <Button variant={verLista ? "primary" : "outline"} size="sm" aria-pressed={verLista} onClick={() => setVerLista(v => !v)}>
            <List size={13} /> Lista
          </Button>
        )}
      </div>

      {dibujando && (
        <BarraDeDibujo herramienta={herramienta} color={color} dedoDibuja={dedoDibuja} cuantos={borrador.length} ocupado={ocupado}
          paraQue={esFoto ? "" : destino ? `Para el cambio ${etiquetaDeCambio(destino)}` : "Cambio nuevo al plano"}
          onHerramienta={setHerramienta} onColor={setColor}
          onDedo={() => { const si = !dedoDibuja; setDedoDibuja(si); guardarDedo(si); }}
          onDeshacer={() => setBorrador(b => b.slice(0, -1))} onListo={terminarDibujo} onCancelar={salirDeDibujar} />
      )}

      {versionNueva && !dibujando && (
        <div className="version-nueva" role="status" style={{ background: colors.brandSoft, color: colors.ink, fontSize: 12.5, padding: "8px 12px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", borderBottom: `1px solid ${colors.border}` }}>
          <span style={{ flex: 1, minWidth: 220 }}>
            <b>Este plano tiene una versión más nueva: la rev. {documento.vigente?.revision}.</b> La revisión {rondaAbierta.numero} se hizo sobre la rev. {revision?.revision}.
            {editable ? ` ¿Empezar la revisión ${siguiente} sobre la versión nueva? Se marca qué cambios pedidos trae, y lo pendiente pasa.` : " Quien edita el proyecto puede empezar una revisión nueva sobre ella."}
          </span>
          {editable && entra && <Button variant="primary" size="sm" disabled={ocupado || !!nueva || !!modo} onClick={() => setPreguntando(true)}>Empezar la revisión {siguiente}</Button>}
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

      {/* El cuerpo: el plano —con su tarjeta abajo— y, si se pidió, la lista al costado (encima, en el teléfono). */}
      <div className="cuerpo-del-visor" style={{ flex: 1, minHeight: 0, display: "flex", position: "relative" }}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", position: "relative" }}>
          <div ref={marco} className="marco-del-plano" onPointerDown={alApoyar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alCancelar} onScroll={pedirAfinar}
            style={{ flex: 1, overflow: "auto", touchAction: dedoQueDibuja ? "none" : "pan-x pan-y", position: "relative", cursor: modo ? "crosshair" : "default" }}>
            {!dibujo && <div style={{ color: "#e5e7e3", padding: "60px 20px", textAlign: "center", fontSize: 13, maxWidth: 520, margin: "0 auto", lineHeight: 1.5 }}>{sinHoja || "Dibujando…"}</div>}
            {dibujo && (
              <div ref={lienzo} className="lienzo-del-plano" style={{ position: "relative", width: `${zoom * 100}%`, margin: "0 auto", userSelect: "none", WebkitUserSelect: "none" }}>
                <img src={dibujo.src} alt={esFoto ? titulo : `${documento.codigo}, hoja ${hoja}`} draggable={false}
                  onLoad={e => {
                    const im = e.currentTarget;
                    if (im.naturalWidth > 0) setProporcion(im.naturalHeight / im.naturalWidth);
                    setHojaCargada(im.getAttribute("src"));
                  }}
                  style={{ width: "100%", display: "block", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }} />
                <canvas ref={lienzoNitido} aria-hidden="true"
                  style={{ position: "absolute", pointerEvents: "none", display: nitida ? "block" : "none",
                    left: `${(nitida?.x || 0) * 100}%`, top: `${(nitida?.y || 0) * 100}%`, width: `${(nitida?.w || 0) * 100}%`, height: `${(nitida?.h || 0) * 100}%` }} />
                {proporcion > 0 && (
                  <CapaDeMarcas marcas={visibles} borrador={borradorQueSeVe} trazando={trazando} proporcion={proporcion}
                    cambioElegido={esFoto ? null : cambioElegido} marcaElegida={marcaElegida}
                    apagadas={esFoto ? null : m => esDeCambio(m) && estadoQueSeVe(m, ronda) !== "pendiente"} />
                )}
                {/* Cada observación, en su pin: redondo, con su número. Cada cambio, en su primer dibujo: cuadrado, M1, M2… */}
                {insignias.map(({ clave, observacion_id: obsId, cambio_id: cambioId, marca, x, y }) => {
                  const deCambio = cambioId != null;
                  const grande = deCambio ? cambioElegido === cambioId : elegida === obsId;
                  const lado = grande ? 32 : 26;
                  const dice = deCambio ? etiquetaDeCambio(marca.cambio) : numero[obsId];
                  return (
                    <button key={clave} className="pin"
                      aria-label={deCambio ? `Cambio ${dice}: ${marca.cambio?.texto || ""}` : `Observación ${dice}: ${marca.observacion?.titulo || ""}`}
                      onClick={ev => {
                        ev.stopPropagation();
                        if (modo || nueva) return;
                        if (deCambio) elegir(null, cambioId); else elegir(obsId);
                      }}
                      style={{ position: "absolute", left: `${x * 100}%`, top: `${y * 100}%`, transform: deCambio ? "translate(-70%, -70%)" : "translate(-50%, -50%)",
                        ...(deCambio ? { minWidth: lado, padding: "0 5px", borderRadius: 7 } : { width: lado, padding: 0, borderRadius: "50%" }),
                        height: lado, boxSizing: "border-box", background: colorDeLaMarca(marca, ronda), color: "#fff", border: `${grande ? 3 : 2}px solid #fff`,
                        boxShadow: "0 1px 5px rgba(0,0,0,.5)", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
                      {dice}
                    </button>
                  );
                })}
                {pinNuevo && <div className="pin-nuevo" style={{ position: "absolute", left: `${pinNuevo.x * 100}%`, top: `${pinNuevo.y * 100}%`, transform: "translate(-50%, -50%)", width: 28, height: 28, borderRadius: "50%", border: "3px dashed #fff", background: "rgba(192,57,43,.65)", pointerEvents: "none" }} />}
              </div>
            )}
          </div>

          {!dibujando && (nueva || obsElegida || cambioAbierto || (esFoto && dibujoTocado)) && (
            <div className="panel-del-plano" style={panel}>
              {nueva && !nueva.deCambio && (
                <ObservacionNueva lead={lead} users={users} dice="Observación nueva en este punto" onGuardar={guardarNueva} onCancelar={() => setNueva(null)} />
              )}
              {nueva?.deCambio && (
                <CambioNuevo users={users} onGuardar={guardarCambioNuevo} onCancelar={() => setNueva(null)} />
              )}
              {!nueva && obsElegida && (
                <TarjetaDeObservacion key={obsElegida.id} observacion={obsElegida} numero={numero[obsElegida.id] || "·"} quien={quien} entra={entra} editable={editable}
                  cerrada={cerrada} estadoEnLaRonda={cerrada ? estadoQueSeVe(marcaDeLaElegida, ronda) : null} ronda={ronda}
                  puedeMover={!!pinDeLaElegida && puedeTocarMarca(pinDeLaElegida, { editable, quienId: quien?.id, abierta: puedeMarcar })}
                  onMover={() => { setModo({ mover: pinDeLaElegida }); setElegida(null); }}
                  onVerFoto={f => setFotoAbierta({ foto: f, observacion: obsElegida })}
                  onCambio={async () => { await cargar(); onCambio?.(); }} onCerrar={() => elegir()} />
              )}
              {!nueva && cambioAbierto && (
                <TarjetaDeCambio key={cambioAbierto.id} cambio={cambioAbierto} quien={quien} users={users} editable={editable}
                  abierta={puedeMarcar} cerrada={cerrada} estadoEnLaRonda={cerrada ? estadoQueSeVe(marcaDelCambio, ronda) : null} ronda={ronda}
                  revisiones={documento.revisiones || []} conDibujoAca={dibujosDelCambio.length > 0}
                  dibujo={dibujoTocado && dibujoTocado.cambio_id === cambioAbierto.id ? dibujoTocado : null}
                  puedeBorrarDibujo={!!dibujoTocado && dibujoTocado.cambio_id === cambioAbierto.id && dibujosDelCambio.length > 1
                    && puedeTocarMarca(dibujoTocado, { editable, quienId: quien?.id, abierta: puedeMarcar })}
                  soloUnDibujo={dibujosDelCambio.length <= 1}
                  onBorrarDibujo={() => borrarElDibujo(dibujoTocado)}
                  onDibujar={() => { setDestino(cambioAbierto); setModo("dibujar"); setMarcaElegida(null); }}
                  onCambio={async () => { await cargar(); onCambio?.(); }} onCerrar={() => elegir()} />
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
        </div>

        {lista && (
          <ListaDelPlano lista={lista} ronda={ronda} cerrada={cerrada} hojas={hojas} soloPendientes={soloPendientes} revisiones={documento.revisiones || []}
            elegida={elegida} cambioElegido={cambioElegido} encima={angosto} deshabilitada={!!modo || !!nueva}
            onElegir={irA} onCerrar={() => setVerLista(false)} />
        )}
      </div>

      {preguntando && rondaAbierta && (
        <RevisionNueva siguiente={siguiente} fecha={hoyLocal()} anterior={rondaAbierta}
          versionNueva={rondaAbierta.revision_id !== documento.revision_vigente_id ? documento.vigente?.revision || null : null}
          observaciones={pendientesEn(marcas, rondaAbierta)}
          cambios={listaDeLaRevision(marcas, { ronda: rondaAbierta, soloPendientes: true }).cambios.map(c => c.cambio).filter(Boolean)}
          onEmpezar={empezarRevision} onCancelar={() => setPreguntando(false)} />
      )}

      {fotoAbierta && (
        <VisorDePlano lead={lead} foto={fotoAbierta.foto} observacionDeLaFoto={fotoAbierta.observacion} users={users} quien={quien} entra={entra} editable={editable}
          onCerrar={() => setFotoAbierta(null)} onCambio={onCambio} />
      )}
    </div>
  );
}
