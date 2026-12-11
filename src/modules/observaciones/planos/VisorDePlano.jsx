import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { X, MapPin, Plus, Minus, Maximize2, ChevronLeft, ChevronRight, PenLine, CalendarPlus, Trash2, List, Share2 } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { responsablesDe } from "../observaciones";
import { abrirPlano, abrirImagen } from "./dibujoDePlano";
import { cargarMarcasDelDocumento, cargarMarcasDeLaFoto, marcarObservacion, guardarDibujo, pedirCambio, corregirCambio, borrarMarca, moverPin, nuevaRonda, enlaceDeLaFoto } from "./datosDePlanos";
import {
  marcasQueSeVen, numerosDeObservaciones, insigniasDe, puntoEn, puntoDentro, hojaDelTrazo, esToque, zoomEntre, desplazamientoAl, factorDeLaRueda,
  marcaTocada, distanciaALaTinta, estadoQueSeVe, colorDeLaMarca, esDeCambio, esGeneral, etiquetaDeCambio, rondaAbiertaDe, rondaQueSeMira, hayVersionNueva,
  etiquetaDeRonda, pendientesEn, observacionesEn, cambiosPendientesEn, cambiosEn, listaDeLaRevision, pedazoVisible, puedeTocarMarca, altoDeLaCapa, hoyLocal,
  textoDelDibujo, sinDecir, letraDe, perdonAlTocar, perdonEnLaManija, ANCHO_DE_LA_CAPA, COLOR_DEL_ESTADO, ELEGIR, GOMA,
} from "./marcas";
import { conAncla, manijasDe, manijaTocada, marcoDe, cambiosDelDibujo, claveNueva } from "./edicion";
import { guardarBorrador, leerBorrador, borrarBorrador, memoriaDelAparato } from "./borradorLocal";
import { UMBRAL_DEL_ARRASTRE, empezarPellizco, pellizcoA, velocidadAlSoltar, deslizar } from "./gestos";
import { medirEnPantalla } from "./medidaDeTexto";
import useDibujo from "./useDibujo";
import ObservacionNueva from "./ObservacionNueva";
import TarjetaDeObservacion from "./TarjetaDeObservacion";
import TarjetaDeCambio from "./TarjetaDeCambio";
import ListaDelPlano from "./ListaDelPlano";
import RevisionNueva from "./RevisionNueva";
import CapaDeMarcas from "./CapaDeMarcas";
import BarraDeDibujo from "./BarraDeDibujo";
import TextoDeLaForma from "./TextoDeLaForma";
import CompartirPlano from "./CompartirPlano";
import { armarPdfDelPlano } from "./exportarPlano";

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
// Y al probarlo (10/12/2026, migración 514): una observación puede ser general,
// sin pin («algo general como limpieza»): se anota desde la lista. Y el mark-up
// se edita: «líneas rectas, borrar con borrador y editar sus formas, cuadros de
// texto aparte del texto normal». Lo que se dibuja —y, sobre un cambio o una
// foto que ya tenía dibujos, lo que estaba— se elige, se mueve, se estira, se
// le cambia el color o el texto, y se borra; al guardar se guarda solo lo que
// cambió (useDibujo.js, edicion.js).
//
// «Mandar» arma un PDF con las hojas marcadas y la lista, para compartirlo por
// WhatsApp o por correo («esos comentarios tener la capacidad de exportar y
// enviar por correo o WP, aparte de que el equipo las vean»).
//
// Cada documento tiene en Observaciones su revisión 1, 2… con su fecha («la A»
// de Hernán): se marca en la abierta; las cerradas se miran como estaban ese
// día. Sobre una foto no hay revisiones: se dibuja para su observación.
//
// Y después de probar eso (10/12/2026): «tanto los markup como los pins quiero
// poder ver en la misma pantalla. Las observaciones hechas sin pin, que se
// vean en el listado lateral, no afuera». La lista está al costado desde que
// se abre el plano —abajo, si la pantalla está parada, como el iPad vertical;
// en el teléfono taparía el plano, y ahí se abre con su botón—. Lo que se
// abre o se anota se lee y se llena en la lista, no en un cartel encima del
// plano; si la lista se cierra, pasa abajo del plano sin perder lo escrito.
// Una observación sin pin está solo en la lista: abrirla la trae, aunque
// estuviera cerrada.
//
// Y con el mouse (10/12/2026): «no puedo panear con la mano, y sería bueno,
// aparte de tener botones, hacer zoom in y out con el mouse; también panear
// con mouse». La rueda acerca y aleja hacia donde está el puntero, y
// arrastrando se mueve el plano, con la mano de puntero. Mientras se dibuja,
// el botón de siempre dibuja: el plano se mueve con el botón del medio.
//
// EL MARK-UP SE GUARDA SOLO (10/12/2026): «no se queda grabado el mark up: se
// lo hace, se cierra, al abrir ya no está». Antes, «Listo» abría un formulario
// que pedía escribir qué había que cambiar, y recién su botón guardaba; y
// «Cerrar» cerraba sin guardar ni avisar. En la base no había ni un intento.
// Ahora «Guardar» guarda de una —el cambio queda con su número, y dice lo que
// se escribió en el dibujo o, si no se escribió nada, que está marcado en el
// plano—; «Cerrar» guarda lo dibujado antes de cerrar; y la única salida que
// no guarda es «Cancelar», que pregunta. Si no se pudo guardar, el dibujo
// sigue en la pantalla y se dice por qué. Y por si la página se va sola (se
// recarga, el iPad la saca de la memoria), lo que se dibuja de un cambio nuevo
// queda anotado en el aparato y vuelve al abrir el plano (borradorLocal.js).
//
// LOS DEDOS, EN EL iPAD (10/12/2026): «en el iPad el pinch in out no funciona,
// tampoco el mover con el dedo». El plano dejaba que el navegador lo desplazara
// con el dedo, y entonces el navegador se quedaba con el gesto: el pellizco no
// llegaba nunca; y dibujando con el dedo se perdía en un redondeo. Ahora sobre
// el plano el navegador no mueve ni acerca nada: lo hace esta pantalla
// (gestos.js). Un dedo mueve el plano, dos lo acercan, lo alejan y lo mueven,
// y soltado con impulso sigue un poco. Dibujando con el dedo, el plano se
// mueve con dos dedos.

// Puede haber un visor encima de otro (la foto de una observación, abierta desde
// el plano): Escape cierra solo el de arriba.
const abiertos = [];
const CLAVE_DEL_DEDO = "foreman-dedo-dibuja";
const leerDedo = () => { try { return localStorage.getItem(CLAVE_DEL_DEDO) !== "no"; } catch { return true; } };
const guardarDedo = si => { try { localStorage.setItem(CLAVE_DEL_DEDO, si ? "si" : "no"); } catch { /* sin memoria del aparato */ } };
// El tamaño de letra del mark-up que se usó la última vez en este aparato: quien trabaja con planos grandes no lo elige cada vez.
const CLAVE_DE_LA_LETRA = "foreman-letra-del-markup";
const leerLetra = () => { try { return letraDe({ letra: localStorage.getItem(CLAVE_DE_LA_LETRA) }); } catch { return 1; } };
const guardarLetra = n => { try { localStorage.setItem(CLAVE_DE_LA_LETRA, String(n)); } catch { /* sin memoria del aparato */ } };
// La lista al costado del plano: a la vista, salvo que la persona la haya cerrado en este aparato.
const CLAVE_DE_LA_LISTA = "foreman-lista-del-plano";
const leerLista = () => { try { return localStorage.getItem(CLAVE_DE_LA_LISTA) !== "no"; } catch { return true; } };
const guardarLista = si => { try { localStorage.setItem(CLAVE_DE_LA_LISTA, si ? "si" : "no"); } catch { /* sin memoria del aparato */ } };
/** Más angosto que esto (el teléfono), la lista va encima del plano, y no está abierta de entrada. */
const ANGOSTO = 760;
/** Más baja que esto (el teléfono acostado), al plano le queda muy poco alto para repartirlo con lo que se abre encima. */
const BAJA = 600;
/** El radio del borrador en la pantalla, en píxeles: lo mismo con cualquier zoom. */
const RADIO_DE_LA_GOMA = 13;

const chico = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", cursor: "pointer", display: "inline-flex", alignItems: "center", color: colors.inkSoft };
const panel = { position: "absolute", right: 10, bottom: 10, left: 10, maxWidth: 560, marginLeft: "auto", maxHeight: "52%", overflow: "auto",
  background: colors.surface, borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,.4)", padding: 14 };
// EN EL TELÉFONO, LO ABIERTO OCUPA LO QUE NECESITE, HASTA LA PANTALLA ENTERA (Hernán, 11/12/2026: «En móvil no se ve
// completo el menú de opciones de observaciones»). La mitad del alto del plano, en un teléfono, son unos 250
// píxeles —la barra de arriba se lleva casi 200—: de una observación nueva se veía menos de la mitad, con «Guardar»
// escondido, y a la tarjeta de una observación con fotos se le cortaban los botones. Ahí va sobre todo el visor,
// también sobre la barra de arriba; y solo si ni así entra, se desliza por dentro. Una tarjeta corta sigue
// ocupando lo suyo, y el plano se ve arriba.
const panelEnPantallaChica = { ...panel, position: "fixed", maxHeight: "calc(100% - 20px)" };

// LO ABIERTO NO SE VUELVE A EMPEZAR. La tarjeta de una observación o de un cambio, y lo nuevo que se está
// anotando, se leen en la lista si está al costado y, si no, abajo del plano. Para que abrir o cerrar la
// lista no borre lo que se estaba escribiendo, se dibujan una sola vez en una caja propia (`cajaDeLoAbierto`),
// y lo que cambia de lugar es la caja: este hueco la recibe donde esté.
function Hueco({ caja }) {
  const aca = useRef(null);
  useLayoutEffect(() => {
    const el = aca.current;
    el.appendChild(caja);
    return () => { if (caja.parentNode === el) el.removeChild(caja); };
  }, [caja]);
  return <div ref={aca} className="hueco-de-lo-abierto" />;
}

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
  // La buena noticia de lo último que se hizo («Guardado: es el cambio M4»). Se va sola.
  const [hecho, setHecho] = useState("");
  // Por qué no se ve la hoja: no se pudo abrir, o es una versión que su cargo no ve.
  const [sinHoja, setSinHoja] = useState("");
  const [zoom, setZoom] = useState(1);
  const [marcas, setMarcas] = useState([]);
  const [rondas, setRondas] = useState([]);
  const [rondaId, setRondaId] = useState(rondaInicial);
  const [soloPendientes, setSoloPendientes] = useState(false);
  // null | "marcar" | "dibujar" | { mover: marca }
  const [modo, setModo] = useState(null);
  const [dedoDibuja, setDedoDibuja] = useState(leerDedo);
  // Lo que se dibuja, se mueve y se borra antes de guardar: las formas, la herramienta, el color, deshacer.
  const d = useDibujo({ letra: leerLetra() });
  // En el plano, a qué cambio se le suman o se le corrigen los dibujos; null es un cambio nuevo.
  const [destino, setDestino] = useState(null);
  // La observación que se está por anotar: { marcas } — con su pin, o general (sin pin). Un cambio al plano no pasa por acá: se guarda solo.
  const [nueva, setNueva] = useState(null);
  // Lo abierto, de a uno: una observación (su id), un cambio (su id) y el dibujo tocado.
  const [elegida, setElegida] = useState(observacionInicial);
  const [cambioElegido, setCambioElegido] = useState(null);
  const [marcaElegida, setMarcaElegida] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [nitida, setNitida] = useState(null);
  const [fotoAbierta, setFotoAbierta] = useState(null);
  const [noPreguntar, setNoPreguntar] = useState(false);
  // En una pantalla angosta (el teléfono), la lista va encima del plano; si no, al costado. Y en una pantalla
  // parada (el iPad vertical), abajo del plano: los planos son apaisados, y ahí el lugar que sobra está abajo.
  const [angosto, setAngosto] = useState(() => window.innerWidth < ANGOSTO);
  const [parada, setParada] = useState(() => window.innerHeight > window.innerWidth);
  // Y en una pantalla chica —angosta o baja: el teléfono, parado o acostado—, lo abierto sobre el plano ocupa lo
  // que necesite, y no la mitad del alto del plano (`panelEnPantallaChica`).
  const [chica, setChica] = useState(() => window.innerWidth < ANGOSTO || window.innerHeight < BAJA);
  // La lista está a la vista desde que se abre el plano, si entra al costado y no se la cerró antes.
  const [verLista, setVerLista] = useState(() => !esFoto && window.innerWidth >= ANGOSTO && leerLista());
  // Lo abierto —una tarjeta o lo que se está anotando— se dibuja una sola vez, en una caja propia, y esa caja
  // se lleva adonde toque: a la lista o abajo del plano (ver `Hueco`).
  const [cajaDeLoAbierto] = useState(() => document.createElement("div"));
  const [preguntando, setPreguntando] = useState(false);
  // Mandar el plano: { armando } mientras se arma el PDF, { pdf } cuando está, o { error }.
  const [mandando, setMandando] = useState(null);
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
  // El zoom con que está dibujada la hoja en la pantalla: el desplazamiento se pone cuando ya tiene ese tamaño.
  const zoomPintado = useRef(1);
  // Lo que arrastra el plano, el mouse o un dedo: { pointerId, deDedo, x0, y0, left, top, corrio, muestras }.
  const arrastre = useRef(null);
  // El plano deslizándose solo, después de soltarlo con impulso: la función que lo frena.
  const frenarImpulso = useRef(null);
  // En una pantalla que se toca, se dice cómo se mueve el plano mientras el dedo dibuja.
  const [tactil] = useState(() => (typeof navigator !== "undefined" && (navigator.maxTouchPoints || 0) > 0));
  const [arrastrando, setArrastrando] = useState(false);
  // Si la hoja no entra entera en su lugar, hay adónde moverla: el puntero es una mano.
  const [seMueve, setSeMueve] = useState(false);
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
    // Una observación general no está en un punto: se abre su tarjeta, y el plano queda como está.
    if (esGeneral(suya)) return;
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
    scrollPendiente.current = null;
    m.scrollLeft = Math.max(0, l.offsetLeft + objetivo.x * l.clientWidth - m.clientWidth / 2);
    m.scrollTop = Math.max(0, l.offsetTop + objetivo.y * l.clientHeight - m.clientHeight / 2);
    setObjetivo(null);
  }, [objetivo, dibujo, hoja, hojaCargada, zoom]);

  useEffect(() => {
    let era = window.innerWidth < ANGOSTO;
    const medir = () => {
      const es = window.innerWidth < ANGOSTO;
      setAngosto(es);
      setParada(window.innerHeight > window.innerWidth);
      setChica(es || window.innerHeight < BAJA);
      // Al achicarse, la lista taparía el plano: se cierra. Al agrandarse, vuelve como se la dejó.
      if (es !== era) { era = es; if (!esFoto) setVerLista(es ? false : leerLista()); }
    };
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [esFoto]);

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

  // Sobre el plano, el navegador no desplaza ni agranda nada con los dedos: de eso se ocupa esta pantalla (más abajo).
  // Alcanza con `touch-action: none`; frenar acá el movimiento cubre al navegador que no le haga caso. Y con el
  // Apple Pencil, el lápiz no arrastra el plano: dibuja.
  const alQuedarSinDedos = useRef(null);
  useEffect(() => {
    const m = marco.current;
    if (!m) return undefined;
    const alTocar = ev => {
      if (modoRef.current !== "dibujar") return;
      if ([...(ev.touches || [])].some(t => t.touchType === "stylus")) ev.preventDefault();
    };
    // (Un aparato tan viejo que no avisa de los punteros no podría mover el plano de otra forma: ahí se lo deja al navegador.)
    const conPunteros = typeof window.PointerEvent !== "undefined";
    const alDeslizar = ev => { if (conPunteros && ev.cancelable) ev.preventDefault(); };
    // Si ya no hay ningún dedo en la pantalla, acá tampoco queda ninguno apoyado, aunque de alguno no hayan avisado.
    // Se mira un instante después, y solo los que ya estaban: el aviso de siempre puede llegar justo detrás de este.
    let abierto = true;
    const alLevantar = ev => {
      if (ev.touches?.length) return;
      const estaban = [...punteros.current].filter(([, p]) => p.tipo !== "mouse").map(([id]) => id);
      if (estaban.length) setTimeout(() => { if (abierto) alQuedarSinDedos.current?.(estaban); }, 80);
    };
    m.addEventListener("touchstart", alTocar, { passive: false });
    m.addEventListener("touchmove", alDeslizar, { passive: false });
    m.addEventListener("touchend", alLevantar); m.addEventListener("touchcancel", alLevantar);
    return () => {
      abierto = false;
      m.removeEventListener("touchstart", alTocar); m.removeEventListener("touchmove", alDeslizar);
      m.removeEventListener("touchend", alLevantar); m.removeEventListener("touchcancel", alLevantar);
    };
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
  // Una observación general no tiene pin: se le puede poner uno.
  const generalDeLaElegida = elegida == null ? null : marcas.find(m => enEsta(m, "observacion_id", elegida) && esGeneral(m)) || null;
  const paraCorrer = pinDeLaElegida || generalDeLaElegida;
  const marcaDelCambio = cambioElegido == null ? null
    : visibles.find(m => m.cambio_id === cambioElegido) || marcas.find(m => enEsta(m, "cambio_id", cambioElegido)) || null;
  const cambioAbierto = marcaDelCambio?.cambio || null;
  // Sus dibujos en la revisión abierta: el último no se borra (se descarta el cambio).
  const dibujosDelCambio = cambioElegido == null || !rondaAbierta ? []
    : marcas.filter(m => m.cambio_id === cambioElegido && !m.borrada_at && m.ronda_id === rondaAbierta.id);
  const dibujoTocado = marcas.find(m => m.id === marcaElegida) || null;
  const siguiente = (rondas.reduce((mx, r) => Math.max(mx, r.numero), 0) || 0) + 1;
  const versionNueva = !esFoto && hayVersionNueva(rondaAbierta, documento) && ronda?.id === rondaAbierta?.id && !noPreguntar;
  // Una observación sin pin no está en el plano: se ve en la lista, que entonces está aunque se la haya cerrado.
  const generalElegida = !nueva && !!obsElegida && !!generalDeLaElegida && !pinDeLaElegida;
  const listaALaVista = !esFoto && (verLista || generalElegida);
  const lista = listaALaVista ? listaDeLaRevision(marcas, { ronda, soloPendientes, numeros: numero }) : null;
  const listaAbajo = parada && !angosto;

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
  // El desplazamiento se pone cuando la hoja ya tiene su tamaño nuevo, y antes de que se pinte: puesto antes,
  // el navegador lo recorta al tamaño viejo y el punto que se miraba se corre.
  const ponerElScroll = useCallback(() => {
    const m = marco.current, p = scrollPendiente.current;
    if (!m || !p) return;
    scrollPendiente.current = null;
    m.scrollLeft = p.left; m.scrollTop = p.top;
  }, []);
  useLayoutEffect(() => { zoomPintado.current = zoom; ponerElScroll(); }, [zoom, ponerElScroll]);
  // El zoom y el desplazamiento van juntos: el desplazamiento queda puesto cuando la hoja ya tiene ese tamaño.
  function llevar(z, donde) {
    scrollPendiente.current = donde;
    if (z !== zoomRef.current) { zoomRef.current = z; setZoom(z); }
    // Si el zoom no cambió (los dedos solo corrieron el plano), no hay nada que esperar.
    if (zoomPintado.current === zoomRef.current) ponerElScroll();
    else requestAnimationFrame(() => { if (zoomPintado.current === zoomRef.current) ponerElScroll(); });
  }
  // Sin cambiar el zoom: ya mismo o, si la hoja está por cambiar de tamaño, cuando lo tenga.
  function desplazarA(left, top) {
    const m = marco.current;
    if (!m) return;
    if (zoomPintado.current !== zoomRef.current) { scrollPendiente.current = { left, top }; return; }
    scrollPendiente.current = null;
    m.scrollLeft = left; m.scrollTop = top;
  }
  function acercar(valor, centro) {
    const m = marco.current;
    const viejo = zoomRef.current;
    const z = zoomEntre(valor);
    if (z === viejo) return;
    if (!m) { zoomRef.current = z; setZoom(z); return; }
    const r = m.getBoundingClientRect();
    const cx = centro ? centro.x - r.left : m.clientWidth / 2;
    const cy = centro ? centro.y - r.top : m.clientHeight / 2;
    const desde = scrollPendiente.current || { left: m.scrollLeft, top: m.scrollTop };
    llevar(z, desplazamientoAl({ viejo, nuevo: z, scrollLeft: desde.left, scrollTop: desde.top, cx, cy }));
  }
  const ajustar = () => { scrollPendiente.current = null; zoomRef.current = 1; setZoom(1); if (marco.current) { marco.current.scrollLeft = 0; marco.current.scrollTop = 0; } };

  // ── El mouse: la rueda acerca y aleja hacia donde está el puntero ──
  // (Dos dedos en el panel táctil mandan lo mismo que la rueda. De costado, el plano se corre como siempre.)
  // El zoom se guarda redondeado; la rueda lleva la cuenta sin redondear, para que los movimientos chicos se sumen.
  const zoomFino = useRef(1);
  const alGirar = useRef(null);
  alGirar.current = e => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    const desde = zoomEntre(zoomFino.current) === zoomRef.current ? zoomFino.current : zoomRef.current;
    zoomFino.current = Math.max(1, Math.min(8, desde * factorDeLaRueda(e)));
    acercar(zoomFino.current, { x: e.clientX, y: e.clientY });
  };
  // Safari avisa del pellizco con eventos propios; los demás mandan el del panel táctil como rueda con Ctrl. En la
  // Mac es el del panel táctil. En el iPad es el de los dedos, que ya se atiende más abajo: mientras haya dedos
  // sobre el plano acá no se hace nada, para no acercar dos veces.
  const alPellizcar = useRef(null);
  alPellizcar.current = (valor, e) => {
    if ([...punteros.current.values()].some(p => p.tipo !== "mouse")) return;
    acercar(valor, Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? { x: e.clientX, y: e.clientY } : undefined);
  };
  useEffect(() => {
    const m = marco.current;
    if (!m) return undefined;
    // El navegador no deja frenar la rueda desde React: se escucha acá, para que no desplace además la hoja.
    const rueda = e => alGirar.current?.(e);
    m.addEventListener("wheel", rueda, { passive: false });
    // Se frenan siempre: si no, el pellizco agranda la página entera en vez del plano.
    let desde = 1;
    const empieza = e => { e.preventDefault(); desde = zoomRef.current; };
    const sigue = e => { e.preventDefault(); alPellizcar.current?.(desde * (Number(e.scale) || 1), e); };
    m.addEventListener("gesturestart", empieza); m.addEventListener("gesturechange", sigue);
    return () => {
      m.removeEventListener("wheel", rueda);
      m.removeEventListener("gesturestart", empieza); m.removeEventListener("gesturechange", sigue);
    };
  }, []);

  // La mano aparece cuando hay adónde mover la hoja: se mide cada vez que cambia el tamaño de la hoja o de su lugar.
  useEffect(() => {
    const m = marco.current, l = lienzo.current;
    if (!m || !l || typeof ResizeObserver === "undefined") { setSeMueve(false); return undefined; }
    const medir = () => setSeMueve(m.scrollWidth > m.clientWidth + 1 || m.scrollHeight > m.clientHeight + 1);
    const ojo = new ResizeObserver(medir);
    ojo.observe(m); ojo.observe(l);
    medir();
    return () => ojo.disconnect();
  }, [dibujo]);

  // ── Dibujar ──
  const dibujando = modo === "dibujar";
  const dedoQueDibuja = dibujando && dedoDibuja;
  // Mientras se guarda no empieza un trazo nuevo: lo que se dibujara en ese momento no entraría en lo guardado.
  const esTrazo = e => dibujando && !ocupado && !d.escribiendo && (e.pointerType === "pen" || e.pointerType === "mouse" || (e.pointerType === "touch" && dedoDibuja));
  const altoDeLaHoja = altoDeLaCapa(proporcion || 1);
  // Cuánto se perdona al tocar y cuánto borra el borrador, en unidades de la capa: lo mismo en
  // la pantalla con cualquier zoom. Al dedo se le perdona más que al lápiz o al mouse (marcas.js).
  function medidas(tipo) {
    const ancho = lienzo.current?.getBoundingClientRect().width || 0;
    const porPixel = ancho > 0 ? ANCHO_DE_LA_CAPA / ancho : 1 / (zoomRef.current || 1);
    return { alto: altoDeLaHoja, tolerancia: perdonAlTocar(tipo) * porPixel, manija: perdonEnLaManija(tipo) * porPixel, radio: RADIO_DE_LA_GOMA * porPixel };
  }

  function empezarTrazo(e) {
    const donde = lienzo.current?.getBoundingClientRect();
    const p = puntoDentro(donde, e.clientX, e.clientY);
    if (!p) return false;
    try { e.currentTarget?.setPointerCapture?.(e.pointerId); } catch { /* el navegador no lo deja: sigue igual */ }
    // Dónde estaban la hoja y el plano al apoyar: si mientras se arrastra algo de la pantalla se
    // corre (un cartel que aparece, la barra que cambia de alto), el trazo no pega un salto.
    const m = marco.current;
    trazo.current = { pointerId: e.pointerId, deDedo: e.pointerType === "touch", tipo: e.pointerType,
      alApoyar: { left: donde.left, top: donde.top, width: donde.width, height: donde.height, scrollLeft: m?.scrollLeft || 0, scrollTop: m?.scrollTop || 0 } };
    d.apoyar(p, medidas(e.pointerType));
    return true;
  }
  function seguirTrazo(e) {
    if (!trazo.current) return;
    const p = puntoDentro(hojaDelTrazo(trazo.current.alApoyar, lienzo.current?.getBoundingClientRect(), marco.current), e.clientX, e.clientY);
    if (p) d.mover(p, medidas(trazo.current.tipo));
  }
  function terminarTrazo() {
    if (!trazo.current) return;
    const { tipo } = trazo.current;
    trazo.current = null;
    d.soltar(medidas(tipo));
  }
  // Con «El dedo mueve», el dedo no dibuja; pero con «Elegir» sigue eligiendo y cambiando (Hernán, 11/12/2026: «la
  // opción de escoger el elemento del freehand para editar no funciona»): un toque suyo elige la forma tocada…
  function elegirConUnToque(cx, cy, tipo) {
    const p = puntoDentro(lienzo.current?.getBoundingClientRect(), cx, cy);
    if (!p) return;
    d.apoyar(p, medidas(tipo));
    d.soltar(medidas(tipo));
  }
  // …y apoyado sobre la forma ya elegida —en su trazo o en uno de sus puntos— la arrastra o la estira. En
  // cualquier otro lado sigue moviendo el plano.
  function sobreLaElegida(e) {
    const f = d.herramienta === ELEGIR ? d.formaElegida : null;
    const p = f && puntoEn(lienzo.current?.getBoundingClientRect(), e.clientX, e.clientY);
    if (!p) return false;
    const m = medidas(e.pointerType);
    return !!manijaTocada(f, p, m.alto, m.manija, medirEnPantalla) || distanciaALaTinta(f, p, m.alto, medirEnPantalla) <= m.tolerancia;
  }
  const cancelarTrazo = () => { trazo.current = null; d.cancelarGesto(); };
  const quienId = quien?.id ?? null;
  function salirDeDibujar() {
    // Lo dibujado de un cambio nuevo ya se guardó o se descartó: en el aparato no queda nada anotado.
    if (!esFoto && !destino) borrarBorrador(memoriaDelAparato(), { quienId, documentoId });
    setModo(null); setDestino(null); trazo.current = null; d.empezar([]);
  }
  // «Cancelar» es la única salida que no guarda: si hay algo dibujado o cambiado, se pregunta antes de perderlo.
  function cancelarDibujo() {
    if (ocupado) return;
    if (d.cambio && !window.confirm("¿Salir sin guardar lo que dibujaste o cambiaste?")) return;
    setAviso("");
    salirDeDibujar();
  }
  // Empezar a dibujar: un cambio nuevo o, sobre lo que ya estaba —los dibujos de ese cambio en
  // esta hoja, o los de la foto—, para sumarle o para moverlos, cambiarlos o borrarlos. Entran
  // solo los que esta persona puede tocar; los demás se siguen viendo, quietos.
  function empezarADibujar(cambio = null) {
    const puede = m => m.tipo !== "pin" && puedeTocarMarca(m, { editable, quienId: quien?.id, abierta: esFoto ? entra : puedeMarcar });
    d.empezar(esFoto ? visibles.filter(puede) : cambio ? visibles.filter(m => m.cambio_id === cambio.id && puede(m)) : [], { paraCorregir: !!cambio });
    setDestino(cambio); setModo("dibujar"); setHecho("");
    elegir();
  }

  // ── Lo dibujado no se pierde aunque la página se vaya sola ──
  // Mientras se dibuja un cambio nuevo, lo dibujado se anota también en el aparato (borradorLocal.js).
  // Hasta que se dibuja algo no se toca lo anotado; desde ahí se lo lleva al día con cada trazo,
  // también cuando se deshace o se borra todo: lo que se sacó no vuelve.
  const seAnoto = useRef(false);
  useEffect(() => {
    if (!dibujando || esFoto || destino || !revisionId) { seAnoto.current = false; return; }
    if (!seAnoto.current && !d.formas.length && !d.pasos) return;
    seAnoto.current = true;
    guardarBorrador(memoriaDelAparato(), { quienId, documentoId, revisionId, hoja }, d.formas);
    // eslint-disable-next-line
  }, [dibujando, destino, d.formas, d.pasos, hoja, revisionId]);
  // Al abrir el plano: si en este aparato quedó un dibujo sin guardar de este documento, vuelve a estar en su hoja,
  // para guardarlo. Una vez por apertura, y solo donde se puede dibujar: la revisión abierta, sobre esa misma versión.
  const yaSeMiro = useRef(false);
  useEffect(() => {
    if (yaSeMiro.current || esFoto || !listo || !puedeDibujar || !plano || !dibujo || !(proporcion > 0) || modo || nueva || !revisionId) return;
    const b = leerBorrador(memoriaDelAparato(), { quienId, documentoId });
    if (!b || b.revisionId !== revisionId || b.hoja > hojas) { yaSeMiro.current = true; return; }
    if (b.hoja !== hoja) { setHoja(b.hoja); return; }
    if (dibujo.hoja !== hoja) return;
    yaSeMiro.current = true;
    d.retomar(b.formas.map(f => conAncla({ clave: claveNueva(), ...f })));
    setDestino(null); setModo("dibujar"); elegir();
    setAviso("Quedó un dibujo sin guardar en este plano, y está de nuevo acá. Tocá «Guardar» para que quede, o «Cancelar» para descartarlo.");
    // eslint-disable-next-line
  }, [listo, puedeDibujar, plano, dibujo, proporcion, hoja, hojas, revisionId, modo, nueva]);
  // Recargar o cerrar la pestaña con algo dibujado sin guardar: el navegador pregunta antes.
  const sinGuardar = dibujando && d.cambio;
  useEffect(() => {
    if (!sinGuardar) return undefined;
    const avisar = ev => { ev.preventDefault(); ev.returnValue = ""; };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [sinGuardar]);
  // La buena noticia se va sola.
  useEffect(() => {
    if (!hecho) return undefined;
    const t = setTimeout(() => setHecho(""), 9000);
    return () => clearTimeout(t);
  }, [hecho]);
  // Una observación general, sin pin: se anota como las demás, sin marcar un punto. Con lugar al costado,
  // en la lista, que es donde va a quedar; en el teléfono la lista taparía el plano, y se llena abajo.
  function anotarGeneral() {
    setNueva({ marcas: [{ tipo: "general" }] });
    setModo(null); elegir();
    setVerLista(!angosto);
  }
  // La lista se cierra con su botón o con su cruz, y el aparato se acuerda. Una observación sin pin
  // se ve solo en la lista: si estaba abierta, se cierra con ella.
  function cerrarLista() {
    setVerLista(false);
    if (!angosto) guardarLista(false);
    if (generalElegida) elegir();
  }
  // El botón hace lo que muestra: si la lista está a la vista —aunque sea porque la trajo una observación sin pin—, la cierra.
  function alternarLista() {
    if (listaALaVista) { cerrarLista(); return; }
    setVerLista(true);
    if (!angosto) guardarLista(true);
  }

  // ── Los dedos y el mouse sobre el plano ──
  // Sobre el plano el navegador no mueve ni acerca nada (`touch-action: none`): lo hace esta pantalla, y así anda igual
  // en el iPad, en el teléfono y en la computadora (gestos.js).
  // Los dedos: uno mueve el plano; dos lo acercan, lo alejan y lo mueven; un toque marca o elige. Dibujando, traza el
  // lápiz —o el dedo, si «el dedo dibuja»—, y entonces el plano se mueve con dos dedos.
  // El mouse: un clic marca o elige; arrastrando se mueve el plano. Dibujando traza, y el plano se mueve con el botón del medio.
  /** Los dedos apoyados que no están dibujando (y el lápiz, cuando no dibuja): los que mueven el plano. */
  const dedos = () => [...punteros.current].filter(([id, p]) => p.tipo !== "mouse" && trazo.current?.pointerId !== id);
  // Cada vez que se apoya o se levanta un dedo se parte de cómo está el plano en ese momento: con dos dedos, el
  // pellizco; con uno, el arrastre. Al levantar uno de los dos, el que queda sigue moviendo el plano, sin saltos.
  function anclarLosDedos() {
    const m = marco.current;
    const ds = dedos();
    if (arrastre.current?.deDedo) arrastre.current = null;
    gesto.current.pellizco = null;
    if (!m || !ds.length) return;
    const { left, top } = scrollPendiente.current || { left: m.scrollLeft, top: m.scrollTop };
    if (ds.length === 1) {
      const [id, p] = ds[0];
      // Después de un pellizco, el dedo que queda ya no hace un toque: mueve el plano desde el primer movimiento.
      arrastre.current = { pointerId: id, deDedo: true, x0: p.x, y0: p.y, left, top, corrio: gesto.current.huboPellizco, muestras: [] };
      return;
    }
    const [[idA, a], [idB, b]] = ds;
    gesto.current = { huboPellizco: true, pellizco: { a: idA, b: idB, ...empezarPellizco(a, b, { zoom: zoomRef.current, scrollLeft: left, scrollTop: top, marco: m.getBoundingClientRect() }) } };
  }
  // Lo que estuvieran haciendo los otros punteros se suelta: de acá en más, sus movimientos no cuentan.
  function soltarLosDemas(menos) {
    if (trazo.current) cancelarTrazo();
    for (const id of [...punteros.current.keys()]) if (id !== menos) { punteros.current.delete(id); soltarArrastre(id); }
    gesto.current = { pellizco: null, huboPellizco: false };
  }
  // El plano soltado con impulso sigue un poco y frena solo. Cualquier toque lo frena.
  const frenar = () => { const f = frenarImpulso.current; frenarImpulso.current = null; return !!f?.(); };
  function impulsar(v) {
    const m = marco.current, z = zoomRef.current;
    if (v && m) frenarImpulso.current = deslizar(m, v, { sigue: () => marco.current === m && zoomRef.current === z });
  }
  useEffect(() => () => { frenarImpulso.current?.(); }, []);

  function alApoyar(e) {
    const tipo = e.pointerType;
    // Mientras dibuja el lápiz, la mano apoyada no mueve ni acerca el plano.
    if (trazo.current && !trazo.current.deDedo && tipo === "touch") return;
    if (tipo === "pen" && dedoDibuja) { setDedoDibuja(false); guardarDedo(false); }
    const delMedio = tipo === "mouse" && e.button === 1;
    // El botón del medio no prende la brújula de desplazamiento del navegador: mueve el plano.
    if (delMedio) e.preventDefault();
    // Si el plano venía deslizándose solo, este toque lo frena: no marca ni elige.
    const freno = frenar();
    if (!punteros.current.size) gesto.current = { pellizco: null, huboPellizco: false };
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: Date.now(), tipo, freno });
    const enUnPin = !!e.target?.closest?.(".pin");
    const solo = punteros.current.size === 1;
    // El dedo que mueve el plano, apoyado sobre la forma elegida, la agarra a ella.
    const agarra = solo && tipo === "touch" && dibujando && !dedoDibuja && !ocupado && !d.escribiendo && !enUnPin && sobreLaElegida(e);
    // El lápiz dibuja aunque la mano ya esté apoyada: lo que la mano estuviera moviendo se suelta.
    if ((solo || tipo === "pen") && !delMedio && (esTrazo(e) || agarra) && !enUnPin) {
      if (!solo) soltarLosDemas(e.pointerId);
      empezarTrazo(e);
      return;
    }
    if (tipo === "mouse") {
      if ((delMedio || e.button === 0 || e.button == null) && !enUnPin) {
        const m = marco.current;
        arrastre.current = { pointerId: e.pointerId, deDedo: false, x0: e.clientX, y0: e.clientY, left: m?.scrollLeft || 0, top: m?.scrollTop || 0, corrio: false };
      }
      return;
    }
    // Un segundo dedo mientras se dibujaba con el dedo: era para mover el plano.
    if (trazo.current?.deDedo) cancelarTrazo();
    anclarLosDedos();
  }
  function alMover(e) {
    const p = punteros.current.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (trazo.current && trazo.current.pointerId === e.pointerId) { seguirTrazo(e); return; }
    const g = gesto.current.pellizco;
    if (g) {
      // Dos dedos: el punto de la hoja que estaba entre los dos sigue entre los dos, y el zoom cambia lo que se
      // abrieron o se cerraron. Se cuenta desde donde se apoyaron: nada se pierde en el camino.
      const a = punteros.current.get(g.a), b = punteros.current.get(g.b), m = marco.current;
      if (!a || !b || !m || (e.pointerId !== g.a && e.pointerId !== g.b)) return;
      const { zoom: z, left, top } = pellizcoA(g, a, b, m.getBoundingClientRect());
      llevar(z, { left, top });
      return;
    }
    const a = arrastre.current;
    if (!a || a.pointerId !== e.pointerId) return;
    // Se soltó el botón del mouse fuera del plano, y nadie avisó: no se sigue arrastrando.
    if (!a.deDedo && !e.buttons) { punteros.current.delete(e.pointerId); soltarArrastre(e.pointerId); return; }
    const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
    // Hasta que se mueve lo que no es un toque, puede ser un toque (o un clic).
    if (!a.corrio && Math.hypot(dx, dy) < UMBRAL_DEL_ARRASTRE) return;
    if (!a.corrio) {
      a.corrio = true;
      if (!a.deDedo) {
        try { e.currentTarget?.setPointerCapture?.(e.pointerId); } catch { /* el navegador no lo deja: sigue igual */ }
        setArrastrando(true);
      }
    }
    desplazarA(a.left - dx, a.top - dy);
    // Por dónde pasó el dedo en el último instante: con eso se sabe con qué impulso se soltó el plano.
    if (a.deDedo) { a.muestras.push({ t: e.timeStamp, x: e.clientX, y: e.clientY }); if (a.muestras.length > 12) a.muestras.shift(); }
  }
  function alSoltar(e) {
    const p = punteros.current.get(e.pointerId);
    punteros.current.delete(e.pointerId);
    if (trazo.current && trazo.current.pointerId === e.pointerId) { terminarTrazo(); return; }
    if (!p) return;
    const a = arrastre.current?.pointerId === e.pointerId ? arrastre.current : null;
    const corrio = soltarArrastre(e.pointerId);
    if (p.tipo !== "mouse") {
      // Los dedos que quedan apoyados siguen desde acá. Y si era el último y soltó el plano con impulso, sigue un poco.
      anclarLosDedos();
      if (corrio && !punteros.current.size) impulsar(velocidadAlSoltar(a.muestras, e.timeStamp));
    }
    // Si se arrastró el plano, no fue un toque; y el botón del medio no marca ni elige.
    if (corrio || (e.pointerType === "mouse" && e.button === 1)) return;
    if (p.freno || gesto.current.huboPellizco || punteros.current.size) return;
    if (e.target?.closest?.(".pin")) return;
    if (!esToque({ x: p.x0, y: p.y0, t: p.t0 }, { x: e.clientX, y: e.clientY, t: Date.now() })) return;
    if (dibujando) {
      // Dibujando, un toque que no dibujó (el dedo que mueve) elige una forma, si se está con «Elegir».
      if (p.tipo !== "mouse" && d.herramienta === ELEGIR && !ocupado && !d.escribiendo) elegirConUnToque(e.clientX, e.clientY, p.tipo);
      return;
    }
    tocarHoja(e.clientX, e.clientY, p.tipo);
  }
  const alCancelar = e => {
    const p = punteros.current.get(e.pointerId);
    punteros.current.delete(e.pointerId);
    if (trazo.current?.pointerId === e.pointerId) cancelarTrazo();
    soltarArrastre(e.pointerId);
    if (p && p.tipo !== "mouse") anclarLosDedos();
  };
  /** Deja de arrastrar. @returns si el plano se llegó a mover */
  function soltarArrastre(pointerId) {
    const a = arrastre.current;
    if (!a || a.pointerId !== pointerId) return false;
    arrastre.current = null;
    if (a.corrio && !a.deDedo) setArrastrando(false);
    return a.corrio;
  }
  // Ya no había ningún dedo en la pantalla: si de alguno de los que estaban no avisaron que se levantó, no queda
  // apoyado de mentira (el próximo toque se tomaría por un segundo dedo). Lo que estaba dibujando queda dibujado.
  alQuedarSinDedos.current = estaban => {
    const colgados = estaban.filter(id => punteros.current.has(id));
    if (!colgados.length) return;
    for (const id of colgados) {
      punteros.current.delete(id);
      if (trazo.current?.pointerId === id) terminarTrazo();
      soltarArrastre(id);
    }
    anclarLosDedos();
  };

  async function tocarHoja(cx, cy, tipo) {
    const punto = puntoEn(lienzo.current?.getBoundingClientRect(), cx, cy);
    if (!punto) return;
    if (modo === "marcar") { setNueva({ marcas: [{ tipo: "pin", x: punto.x, y: punto.y }] }); setModo(null); elegir(); return; }
    if (modo?.mover) {
      const pin = modo.mover;
      const e = await moverPin(pin, { hoja, ...punto }, { codigo: documento.codigo, revision: revision?.revision, hojas });
      setModo(null);
      if (e) { setAviso(e); return; }
      await cargar();
      elegir(pin.observacion_id);
      return;
    }
    // Con la observación nueva a medio llenar, tocar el plano no la descarta (se perdería lo
    // escrito): le pone el pin en el punto tocado, o se lo corre.
    if (nueva) {
      setNueva(n => ({ ...n, marcas: [{ tipo: "pin", x: punto.x, y: punto.y }] }));
      return;
    }
    // Un dibujo tocado: en el plano es de un cambio, y se abre el cambio; en una foto, se elige el dibujo.
    const tocado = marcaTocada(visibles, punto, altoDeLaHoja, medidas(tipo).tolerancia, medirEnPantalla);
    if (tocado && esDeCambio(tocado)) elegir(null, tocado.cambio_id, tocado.id);
    else if (tocado) elegir(esFoto ? null : tocado.observacion_id, null, tocado.id);
    else elegir();
  }

  // ── Guardar ──
  // «Guardar» y «Cerrar» guardan lo dibujado sin pedir nada antes (Hernán, 10/12/2026: «no se queda grabado el
  // mark up: se lo hace, se cierra, al abrir ya no está»). Un cambio nuevo queda con su número, y dice lo que se
  // escribió en el dibujo; si no se escribió nada, qué hay que cambiar se dice después, en su tarjeta.
  const noSeGuardo = error => { const e = String(error || "No se pudo.").trim(); return `No se pudo guardar el dibujo: ${/[.!?…]$/.test(e) ? e : `${e}.`} Sigue acá: probá de nuevo.`; };
  /**
   * @param paraCerrar  se guarda para cerrar el plano: no hace falta volver a leerlo
   * @returns si quedó guardado, o no había nada que guardar: entonces se puede salir. Si no, el dibujo sigue en la pantalla.
   */
  async function terminarDibujo({ paraCerrar = false } = {}) {
    if (ocupado || d.enGesto()) return false;
    if (d.escribiendo) { setAviso("Estás escribiendo un texto: tocá «Listo» en esa ventana, y después guardá."); return false; }
    const c = cambiosDelDibujo(d.iniciales, d.formas);
    if (!c.nuevas.length && !c.cambiadas.length && !c.borradas.length) { salirDeDibujar(); return true; }
    setAviso("");
    if (esFoto || destino) {
      const para = destino;
      // Un cambio al plano no queda sin dibujo: si ya no va, se descarta.
      const leQueda = m => m.cambio_id === para.id && !m.borrada_at && m.ronda_id === rondaAbierta?.id && !c.borradas.some(b => b.id === m.id);
      if (para && !d.formas.length && !marcas.some(leQueda)) {
        setAviso(`El cambio ${etiquetaDeCambio(para)} no puede quedar sin dibujo. Si ya no va, descartalo.`);
        return false;
      }
      setOcupado(true);
      let fallo = null;
      try {
        fallo = await guardarDibujo({ ...(esFoto ? { observacion: observacionDeLaFoto, base: { foto } } : { cambio: para, base: { documento, revision, hoja } }), ...c, quien });
        // A un cambio que todavía no decía nada se le pone lo que ahora se escribió en su dibujo.
        const escrito = !fallo && para && sinDecir(para) ? textoDelDibujo(d.formas) : "";
        if (escrito) await corregirCambio(para, { texto: escrito, responsable: para.responsable_id != null ? { id: para.responsable_id, name: para.responsable_nombre } : null });
      } catch (e) {
        fallo = fallo || { error: e?.message, quedoAlgo: false };
      }
      // Si no se guardó nada, el dibujo sigue acá tal cual, para volver a intentar.
      if (fallo && !fallo.quedoAlgo) { setOcupado(false); setAviso(noSeGuardo(fallo.error)); return false; }
      setOcupado(false);
      // Si algo no se guardó, se vuelve a leer: lo que se ve es lo que quedó.
      salirDeDibujar();
      if (fallo || !paraCerrar) await cargar();
      if (fallo) setAviso(`No se pudo guardar todo el dibujo: ${fallo.error}`);
      else setHecho(esFoto ? "Dibujo guardado." : `Guardado: cambio ${etiquetaDeCambio(para)}.`);
      if (!esFoto) elegir(null, para.id);
      onCambio?.();
      return !fallo;
    }
    // Un cambio nuevo al plano: queda guardado ya, con su número.
    setOcupado(true);
    let r = null;
    try {
      r = await pedirCambio({ documento, revision, hoja, marcas: d.formas.map(conAncla), quien });
    } catch (e) {
      r = { error: e?.message };
    }
    if (!r?.cambio) { setOcupado(false); setAviso(noSeGuardo(r?.error)); return false; }
    if (r.ronda?.id) setRondaId(r.ronda.id);
    // Primero se lee lo guardado y después se sale del dibujo: así lo dibujado no desaparece ni un instante.
    if (!paraCerrar) await cargar();
    setOcupado(false);
    salirDeDibujar();
    elegir(null, r.cambio.id);
    setHecho(`Guardado: es el cambio ${etiquetaDeCambio(r.cambio)}.${sinDecir(r.cambio) ? " Si hace falta, en su tarjeta se dice qué hay que cambiar y quién lo cambia." : ""}`);
    onCambio?.();
    return true;
  }

  // «Cerrar» no pierde nada: lo dibujado se guarda antes de salir. Si no se puede guardar, el plano queda abierto
  // y dice por qué. Y con una observación a medio anotar, pregunta.
  async function cerrar() {
    if (ocupado) return;
    if (dibujando && !(await terminarDibujo({ paraCerrar: true }))) return;
    if (nueva && !window.confirm("La observación que estabas anotando no está guardada. ¿Cerrar igual?")) return;
    onCerrar?.();
  }

  async function guardarNueva({ datos, gente, foto: fotoDelProblema }) {
    const r = await marcarObservacion({ lead, documento, revision, hoja, hojas, marcas: nueva.marcas, datos, gente, foto: fotoDelProblema, quien });
    if (r.error) return r.error;
    setNueva(null);
    if (r.ronda?.id) setRondaId(r.ronda.id);
    await cargar();
    // Queda abierta: con su pin, en el plano; sin pin, en la lista, que es donde está.
    elegir(r.observacion.id);
    if (r.aviso) setAviso(r.aviso);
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

  // El PDF de lo que se está mirando: esta revisión, con «Todas» o con «Pendientes».
  async function mandar() {
    if (!plano || !ronda || mandando) return;
    setMandando({ armando: "Armando el PDF…" });
    try {
      const deLaRevision = listaDeLaRevision(marcas, { ronda, soloPendientes, numeros: numero });
      const responsables = await responsablesDe(deLaRevision.observaciones.map(o => o.id));
      const pdf = await armarPdfDelPlano({
        plano, proyecto: lead?.nombre || "", documento, revision, ronda, soloPendientes, marcas: marcasQueSeVen(marcas, { ronda, soloPendientes }),
        lista: deLaRevision, numeros: numero, responsables, revisiones: documento.revisiones || [], quien,
        alAvanzar: armando => setMandando(m => (m && !m.pdf ? { armando } : m)),
      });
      // Si se cerró mientras se armaba, no se abre solo.
      setMandando(m => (m ? { pdf } : m));
    } catch {
      setMandando(m => (m ? { error: "No se pudo armar el PDF. Probá de nuevo." } : m));
    }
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
  // Una observación general no tiene lugar: se abre, y el plano queda como está.
  function irA({ tipo, id, hoja: suHoja, x, y, general = false }) {
    if (tipo === "cambio") elegir(null, id); else elegir(id);
    if (!general && suHoja != null && x != null && y != null) {
      if (suHoja !== hoja) setHoja(suHoja);
      setObjetivo({ hoja: suHoja, x, y });
    }
    // En el teléfono la lista tapa el plano: se cierra para ver adónde llevó. Una sin pin se queda en la lista.
    if (angosto && !general) setVerLista(false);
  }

  // Escape: primero cierra lo que está abierto adentro; después, el visor. Solo el de arriba.
  // Dibujando: Suprimir borra la forma elegida, y Cmd o Ctrl + Z deshace.
  const alTeclear = useRef(null);
  alTeclear.current = ev => {
    if (abiertos[abiertos.length - 1] !== yo.current) return;
    const escribe = /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target?.tagName || "") || !!ev.target?.isContentEditable;
    if (dibujando && !escribe && !d.escribiendo) {
      if ((ev.key === "Delete" || ev.key === "Backspace") && d.formaElegida) { ev.preventDefault(); d.borrarElegida(); return; }
      if ((ev.metaKey || ev.ctrlKey) && !ev.shiftKey && String(ev.key).toLowerCase() === "z") { ev.preventDefault(); d.deshacer(); return; }
    }
    if (ev.key !== "Escape") return;
    if (d.escribiendo) d.noEscribir();
    else if (mandando) setMandando(null);
    else if (preguntando) setPreguntando(false);
    else if (nueva) setNueva(null);
    else if (dibujando && d.formaElegida) d.soltarForma();
    else if (dibujando) cancelarDibujo();
    else if (modo) setModo(null);
    else if (elegida != null || cambioElegido != null || marcaElegida != null) elegir();
    else if (verLista && angosto) setVerLista(false);
    else onCerrar?.();
  };
  useEffect(() => {
    const tecla = ev => alTeclear.current?.(ev);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  const chip = (activo, dice, alTocar) => (
    <button onClick={alTocar} aria-pressed={activo}
      style={{ border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brand : "#fff", color: activo ? "#fff" : colors.inkSoft,
        borderRadius: 16, padding: "4px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>{dice}</button>
  );
  const titulo = esFoto ? `Foto de «${observacionDeLaFoto?.titulo || "la observación"}»` : documento.titulo;
  const arriba = esFoto ? "Dibujar sobre la foto" : `${documento.codigo} · rev. ${revision?.revision || "—"}${esLaVigente ? "" : " · no es la vigente"}`;
  const queDice = modo === "marcar" ? "Tocá el punto donde está lo que observaste."
    : modo?.mover ? (esGeneral(modo.mover) ? `Tocá el punto donde va el pin de la observación ${numero[modo.mover.observacion_id] || ""}.` : `Tocá el lugar nuevo del pin ${numero[modo.mover.observacion_id] || ""}.`)
    : aviso || hecho || (cerrada ? `${etiquetaDeRonda(ronda)}, cerrada: así estaba ese día.${rondaAbierta ? ` Para marcar, elegí la revisión ${rondaAbierta.numero}.` : ""}` : "");
  // El renglón de arriba indica qué tocar (marcar, correr un pin), avisa de algo que salió mal, o dice lo que quedó guardado.
  const indica = modo === "marcar" || !!modo?.mover;
  const tono = indica ? { background: colors.brandSoft, color: colors.brand } : aviso ? { background: colors.warningSoft, color: colors.warning }
    : hecho ? { background: colors.successSoft, color: colors.success } : { background: colors.neutralSoft, color: colors.inkSoft };
  const borradorQueSeVe = dibujando ? d.formas : [];
  // Mientras se escribe un cuadro de texto nuevo, se ve dónde va a quedar.
  const cuadroPorEscribir = dibujando && d.escribiendo && !d.escribiendo.clave && d.escribiendo.tipo === "cuadro" ? { tipo: "rect", color: d.color, trazo: d.escribiendo.trazo } : null;
  const pinNuevo = nueva?.marcas.length === 1 && nueva.marcas[0].tipo === "pin" ? nueva.marcas[0] : null;
  const generalNueva = !!nueva && nueva.marcas.every(esGeneral);
  // Mientras se dibuja sobre lo que ya estaba, esas marcas se ven desde el borrador (se mueven, se borran): no dos veces.
  const enElBorrador = dibujando && d.iniciales.length ? new Set(d.iniciales.map(f => f.id)) : null;
  const enLaCapa = enElBorrador ? visibles.filter(m => !enElBorrador.has(m.id)) : visibles;
  const insigniasQueSeVen = dibujando && destino ? insignias.filter(i => i.cambio_id !== destino.id) : insignias;
  // De dónde se estira la forma elegida: sus puntas o sus esquinas. El texto no tiene: solo se mueve.
  const manijas = dibujando && d.herramienta === ELEGIR && d.formaElegida ? manijasDe(d.formaElegida, altoDeLaHoja, medirEnPantalla) : [];
  // El trazo a mano alzada elegido lleva un marco alrededor: un trazo fino resaltado casi no se notaba.
  const marcoDeLaElegida = dibujando && d.herramienta === ELEGIR ? marcoDe(d.formaElegida) : null;
  // El renglón de la barra dice siempre para qué es lo que se dibuja y, con «Elegir» o el borrador, qué hacer.
  const pista = !d.formas.length && (d.herramienta === ELEGIR || d.herramienta === GOMA) ? "No queda nada dibujado: elegí con qué dibujar."
    : d.herramienta === ELEGIR ? (!d.formaElegida ? "Tocá una forma para elegirla."
      : manijas.length ? "Arrastrala para moverla; de sus puntos se estira." : "Arrastrala para moverla. El tamaño se cambia con «Letra».")
    : d.herramienta === GOMA ? "Pasá el borrador por lo que querés borrar." : "";
  // Y, con algo dibujado, cómo se guarda: que nadie se quede buscando.
  const comoSeGuarda = d.cambio ? "Se guarda con «Guardar», o al cerrar el plano." : "";
  // En una pantalla que se toca, mientras el dedo dibuja el plano se mueve con dos: que se sepa.
  const conDosDedos = tactil && dedoQueDibuja ? "Con dos dedos se mueve y se acerca el plano." : "";
  const paraQue = [esFoto ? "" : destino ? `Para el cambio ${etiquetaDeCambio(destino)}` : "Cambio nuevo al plano", pista || comoSeGuarda, conDosDedos].filter(Boolean).join(" · ");

  // Lo que se anota y lo que se abre, de a uno. Va a la lista —lo nuevo, en su lugar; lo abierto, en su fila—
  // o, si la lista no está al costado, a un cartel abajo del plano.
  const formularioNuevo = !nueva ? null : (
    <ObservacionNueva lead={lead} users={users} general={generalNueva} dice={generalNueva ? "Observación general, sin pin" : "Observación nueva en este punto"}
      onSinPin={() => setNueva(n => ({ ...n, marcas: [{ tipo: "general" }] }))} onGuardar={guardarNueva} onCancelar={() => setNueva(null)} />
  );
  const tarjetaAbierta = nueva ? null : obsElegida ? (
    <TarjetaDeObservacion key={obsElegida.id} observacion={obsElegida} numero={numero[obsElegida.id] || "·"} quien={quien} entra={entra} editable={editable}
      cerrada={cerrada} estadoEnLaRonda={cerrada ? estadoQueSeVe(marcaDeLaElegida, ronda) : null} ronda={ronda}
      general={!!generalDeLaElegida && !pinDeLaElegida}
      puedeMover={!!paraCorrer && puedeTocarMarca(paraCorrer, { editable, quienId: quien?.id, abierta: puedeMarcar })}
      onMover={() => { setModo({ mover: paraCorrer }); setElegida(null); if (angosto) setVerLista(false); }}
      onVerFoto={f => setFotoAbierta({ foto: f, observacion: obsElegida })}
      onCambio={async () => { await cargar(); onCambio?.(); }} onCerrar={() => elegir()} />
  ) : cambioAbierto ? (
    <TarjetaDeCambio key={cambioAbierto.id} cambio={cambioAbierto} quien={quien} users={users} editable={editable}
      abierta={puedeMarcar} cerrada={cerrada} estadoEnLaRonda={cerrada ? estadoQueSeVe(marcaDelCambio, ronda) : null} ronda={ronda}
      revisiones={documento.revisiones || []} conDibujoAca={dibujosDelCambio.length > 0}
      dibujo={dibujoTocado && dibujoTocado.cambio_id === cambioAbierto.id ? dibujoTocado : null}
      puedeBorrarDibujo={!!dibujoTocado && dibujoTocado.cambio_id === cambioAbierto.id && dibujosDelCambio.length > 1
        && puedeTocarMarca(dibujoTocado, { editable, quienId: quien?.id, abierta: puedeMarcar })}
      soloUnDibujo={dibujosDelCambio.length <= 1}
      onBorrarDibujo={() => borrarElDibujo(dibujoTocado)}
      onDibujar={() => empezarADibujar(cambioAbierto)}
      onCambio={async () => { await cargar(); onCambio?.(); }} onCerrar={() => elegir()} />
  ) : null;
  const loAbierto = dibujando ? null : formularioNuevo || tarjetaAbierta;
  // Con la lista al costado, lo abierto se lee y se llena en ella; en el teléfono, donde la lista tapa el plano, solo lo que no tiene pin.
  const enLaLista = !!loAbierto && !!lista && (!angosto || generalElegida);
  const hueco = loAbierto ? <Hueco caja={cajaDeLoAbierto} /> : null;

  return (
    <div className="visor-de-plano" role="dialog" aria-label={esFoto ? titulo : `${documento.codigo} rev. ${revision?.revision || ""}`}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#2b302d", display: "flex", flexDirection: "column", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" disabled={ocupado} onClick={cerrar} title={sinGuardar ? "Guarda lo dibujado y cierra el plano" : undefined}><X size={13} /> Cerrar</Button>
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
          <button aria-label="Alejar" title="Alejar. También con la rueda del mouse." style={chico} onClick={() => acercar(zoomRef.current / 1.4)}><Minus size={14} /></button>
          <button aria-label="Acercar" title="Acercar. También con la rueda del mouse." style={chico} onClick={() => acercar(zoomRef.current * 1.4)}><Plus size={14} /></button>
          <button aria-label="Ver la hoja entera" title="Ver la hoja entera" style={chico} onClick={ajustar}><Maximize2 size={14} /></button>
        </span>
        {puedeMarcar && !dibujando && (
          <Button variant={modo === "marcar" ? "primary" : "outline"} size="sm" aria-pressed={modo === "marcar"} disabled={!dibujo || !!nueva}
            onClick={() => { setModo(m => (m === "marcar" ? null : "marcar")); elegir(); if (angosto) setVerLista(false); }}>
            <MapPin size={13} /> {modo === "marcar" ? "Tocá el plano…" : "Observación"}
          </Button>
        )}
        {puedeDibujar && !dibujando && (
          <Button variant="primary" size="sm" disabled={!dibujo || !!nueva} title={esFoto ? undefined : "Dibujar sobre el plano para pedirle un cambio"}
            onClick={() => empezarADibujar(null)}>
            <PenLine size={13} /> {esFoto ? "Dibujar" : "Mark-up"}
          </Button>
        )}
        {!esFoto && (
          <Button variant={listaALaVista ? "primary" : "outline"} size="sm" aria-pressed={listaALaVista} onClick={alternarLista}
            title={listaALaVista ? "Cerrar la lista, para ver más plano" : "Las observaciones y los cambios de este plano, en lista"}>
            <List size={13} /> Lista
          </Button>
        )}
        {!esFoto && ronda && !dibujando && (
          <Button variant="outline" size="sm" disabled={!plano || !enLaRonda || !!nueva || !!modo} onClick={mandar}
            title={enLaRonda ? "Un PDF con las hojas marcadas y la lista, para mandar por WhatsApp o por correo" : "Todavía no hay nada marcado para mandar"}>
            <Share2 size={13} /> Mandar
          </Button>
        )}
      </div>

      {dibujando && (
        <BarraDeDibujo herramienta={d.herramienta} color={d.color} dedoDibuja={dedoDibuja} formaElegida={d.formaElegida} hayFormas={d.formas.length > 0}
          pasos={d.pasos} cambio={d.cambio} ocupado={ocupado} paraQue={paraQue} letra={d.letra} conLetra={d.conLetra}
          onHerramienta={d.elegirHerramienta} onColor={d.ponerColor} onLetra={n => { d.ponerLetra(n); guardarLetra(n); }}
          onDedo={() => { const si = !dedoDibuja; setDedoDibuja(si); guardarDedo(si); }}
          onDeshacer={d.deshacer} onBorrar={d.borrarElegida} onTexto={d.corregirTexto} onListo={() => terminarDibujo()} onCancelar={cancelarDibujo} />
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
        <div role="status" style={{ ...tono, fontSize: 12.5, padding: "7px 12px", display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{queDice}</span>
          {modo === "marcar" && (
            <button onClick={anotarGeneral} style={{ background: "#fff", border: `1px solid ${colors.brand}`, borderRadius: 14, padding: "3px 10px", color: colors.brand, fontWeight: 700, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
              Es general: sin pin
            </button>
          )}
          {modo && !dibujando && <button onClick={() => setModo(null)} style={{ background: "none", border: "none", color: "inherit", fontWeight: 700, cursor: "pointer", fontFamily: colors.font }}>Cancelar</button>}
          {!indica && (aviso || hecho) && <button aria-label="Cerrar el aviso" onClick={() => { setAviso(""); setHecho(""); }} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", display: "flex" }}><X size={13} /></button>}
        </div>
      )}

      {/* El cuerpo: el plano —con su tarjeta abajo— y, si se pidió, la lista al costado (encima, en el teléfono). */}
      <div className="cuerpo-del-visor" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: listaAbajo ? "column" : "row", position: "relative" }}>
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", position: "relative" }}>
          <div ref={marco} className="marco-del-plano" onPointerDown={alApoyar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alCancelar} onScroll={pedirAfinar}
            style={{ flex: 1, overflow: "auto", touchAction: "none", position: "relative", userSelect: "none", WebkitUserSelect: "none",
              // El lugar de la barra de desplazamiento está siempre: si apareciera al acercar, la hoja se achicaría un poco y el punto que se mira se correría.
              scrollbarGutter: "stable",
              cursor: arrastrando ? "grabbing" : modo && !(dibujando && d.herramienta === ELEGIR) ? "crosshair" : !modo && seMueve ? "grab" : "default" }}>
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
                  <CapaDeMarcas marcas={enLaCapa} borrador={borradorQueSeVe} formaElegida={dibujando ? d.elegida : null} trazando={d.trazando || cuadroPorEscribir} proporcion={proporcion}
                    cambioElegido={esFoto ? null : cambioElegido} marcaElegida={marcaElegida}
                    apagadas={esFoto ? null : m => esDeCambio(m) && estadoQueSeVe(m, ronda) !== "pendiente"} />
                )}
                {/* Cada observación, en su pin: redondo, con su número. Cada cambio, en su primer dibujo: cuadrado, M1, M2… */}
                {insigniasQueSeVen.map(({ clave, observacion_id: obsId, cambio_id: cambioId, marca, x, y }) => {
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
                {marcoDeLaElegida && (
                  <div className="marco-de-la-elegida" style={{ position: "absolute", left: `${marcoDeLaElegida.izq * 100}%`, top: `${marcoDeLaElegida.arr * 100}%`,
                    width: `${(marcoDeLaElegida.der - marcoDeLaElegida.izq) * 100}%`, height: `${(marcoDeLaElegida.aba - marcoDeLaElegida.arr) * 100}%`,
                    boxSizing: "border-box", border: `1.5px dashed ${colors.brand}`, pointerEvents: "none" }} />
                )}
                {/* La forma elegida se estira de sus manijas; el borrador se ve mientras se pasa. Del mismo tamaño con cualquier zoom. */}
                {manijas.map(m => (
                  <div key={m.id} className="manija" style={{ position: "absolute", left: `${m.x * 100}%`, top: `${m.y * 100}%`, transform: "translate(-50%, -50%)", width: 14, height: 14,
                    boxSizing: "border-box", borderRadius: 4, background: "#fff", border: `2px solid ${colors.brand}`, boxShadow: "0 1px 4px rgba(0,0,0,.45)", pointerEvents: "none" }} />
                ))}
                {dibujando && d.goma && (
                  <div className="goma" style={{ position: "absolute", left: `${d.goma.x * 100}%`, top: `${d.goma.y * 100}%`, transform: "translate(-50%, -50%)", width: RADIO_DE_LA_GOMA * 2, height: RADIO_DE_LA_GOMA * 2,
                    boxSizing: "border-box", borderRadius: "50%", border: "2px solid #111827", background: "rgba(255,255,255,.55)", pointerEvents: "none" }} />
                )}
                {/* El pin recién puesto ya es un pin, con el número que le va a tocar (Hernán, 11/12/2026: «aparece con una forma
                    extraña antes de que sea un pin»). El aro de alrededor dice que todavía falta guardarlo. */}
                {pinNuevo && (
                  <div className="pin-nuevo" aria-hidden="true" style={{ position: "absolute", left: `${pinNuevo.x * 100}%`, top: `${pinNuevo.y * 100}%`, transform: "translate(-50%, -50%)",
                    width: 32, height: 32, boxSizing: "border-box", borderRadius: "50%", background: COLOR_DEL_ESTADO.abierta, color: "#fff", border: "3px solid #fff",
                    boxShadow: "0 0 0 5px rgba(192,57,43,.35), 0 1px 5px rgba(0,0,0,.5)", display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 11, fontWeight: 700, fontFamily: colors.font, lineHeight: 1, pointerEvents: "none" }}>{Object.keys(numero).length + 1}</div>
                )}
              </div>
            )}
          </div>

          {!dibujando && ((loAbierto && !enLaLista) || (esFoto && dibujoTocado)) && (
            <div className="panel-del-plano" style={chica ? panelEnPantallaChica : panel}>
              {!enLaLista && hueco}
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
            elegida={elegida} cambioElegido={cambioElegido} encima={angosto} abajo={listaAbajo} deshabilitada={!!modo || !!nueva}
            formulario={enLaLista && nueva ? { nodo: hueco } : null}
            tarjeta={enLaLista && !nueva ? { tipo: obsElegida ? "observacion" : "cambio", id: (obsElegida || cambioAbierto).id, nodo: hueco } : null}
            onGeneral={puedeMarcar && !modo && !nueva ? anotarGeneral : null}
            onElegir={irA} onCerrar={cerrarLista} />
        )}

        {dibujando && d.escribiendo && (
          <TextoDeLaForma key={d.escribiendo.clave || "nuevo"} tipo={d.escribiendo.tipo} inicial={d.escribiendo.texto} onListo={d.escribir} onCancelar={d.noEscribir} />
        )}
        {mandando && <CompartirPlano armando={mandando.armando} pdf={mandando.pdf} error={mandando.error} onCerrar={() => setMandando(null)} />}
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

      {/* Va último: cuando lo abierto se dibuja, su caja ya está en su hueco, y el cursor queda en el primer campo. */}
      {loAbierto && createPortal(loAbierto, cajaDeLoAbierto)}
    </div>
  );
}
