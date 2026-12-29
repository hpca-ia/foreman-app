import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { X, Plus, Minus, Maximize2, ChevronLeft, ChevronRight, ChevronDown, Ruler, Pentagon, BrickWall, Spline, CircleDot, MousePointer2, Undo2, Check, List, ArrowRightLeft } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";
import { abrirPlano } from "../../observaciones/planos/dibujoDePlano";
import { perdonAlTocar, perdonEnLaManija } from "../../observaciones/planos/marcas";
import { cantidadDeTexto } from "../reglas";
import { useHoja } from "./useHoja";
import CapaDeMateriales from "./CapaDeMateriales";
import LoMarcado from "./LoMarcado";
import ElegirMaterial from "./ElegirMaterial";
import TarjetaDeMarca from "./TarjetaDeMarca";
import { cargarLoMarcado, cargarMaterialesDelProyecto, ponerEscala, marcar, cambiarMarca, borrarMarca, pasarALaVersionNueva } from "./datosDelPlano";
import { TIPOS, FORMAS, ESCALA, ELEGIR, puntasQueFaltan, largoDe, superficieDe, medidaDe, puntasJuntas, distanciaDe, escalaQueQuedo, medidaParaLaEscala, metrosDice, medidaDice,
  loMarcadoEn, marcasTocadas, puntaTocada, afinarElToque, conElToque, sobreLaLinea, anclaDe, colorDe, porQueNoSeMarca } from "./medicion";
import { vale, esPasada, versionesDelPlano, hojasParaPasar, hojaParaLaBase } from "./versiones";

// El antes y el después de una versión nueva se trae recién cuando hay algo pasado.
const VersionNueva = lazy(() => import("./VersionNueva"));

// DÓNDE VA CADA MATERIAL, Y CUÁNTO: EL PLANO PARA MARCAR.
//
// Hernán, 17/12/2026: «la aprobación de materiales debería tener un pdf plano
// donde se pueda señalar en dónde va tal material? […] se puede ver en planta
// y paredes? con metrajes?». El diseño —tres dibujos— lo aprobó el 28/12/2026.
//
// El plano es el PDF que está en Documentos. Arriba, las herramientas:
//   · ESCALA: se da una vez por hoja. Se tocan las dos puntas de una cota y se
//     escribe cuánto mide. FOREMAN dice a qué escala quedó, para compararla
//     con la del rótulo; y tocando otra cota dice cuánto mide, para probarla.
//   · ZONA (m²), PARED (m², con su alto), LÍNEA (m) y PUNTO (una unidad): se
//     elige el material y se toca el plano.
//   · ELEGIR: se toca una marca para ver su cuenta, corregirla arrastrando una
//     punta, descontarle una puerta o un hueco, o borrarla.
//
// UN TOQUE HACE; ARRASTRAR MUEVE EL PLANO, con cualquier herramienta: así se
// puede acercar y correr la hoja mientras se marca una zona grande.
//
// SE GUARDA SOLO: cada forma, apenas se termina; cada punto, al tocarlo; el
// alto de una pared, al escribirlo. No hay «Guardar», salvo en la escala, que
// cambia todo lo medido de la hoja. Al cambiar de herramienta o cerrar, lo que
// se estaba dibujando se guarda si ya es una forma (tres esquinas, dos puntas).
//
// NADA CAMBIA SOLO CON UNA VERSIÓN NUEVA DEL PLANO: se sigue marcando sobre la
// versión donde ya está marcado, y se avisa que hay otra. De ahí, «Pasar lo
// marcado a la rev. N» (el dibujo 7, migración 529) pone las mismas formas
// sobre la hoja nueva, SIN que cuenten todavía: se abre el antes y el después
// (`VersionNueva`), y desde ahí se vuelve acá a CORREGIR LO PASADO, con las
// mismas herramientas, sobre la versión nueva. Mientras tanto, lo de la
// versión anterior no se toca. La cantidad cambia recién al aplicar.

/** Más angosto que esto (el teléfono), la lista va encima del plano y no está abierta de entrada. */
const ANGOSTO = 760;
const DESCUENTO = "#C2410C";
const ICONO = { escala: Ruler, zona: Pentagon, pared: BrickWall, linea: Spline, punto: CircleDot, elegir: MousePointer2 };
const NOMBRE = { escala: "Escala", elegir: "Elegir" };
const mismo = (a, b) => a != null && b != null && String(a) === String(b);

const chico = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", cursor: "pointer", display: "inline-flex", alignItems: "center", color: colors.inkSoft };
const panel = { position: "absolute", right: 10, bottom: 10, left: 10, maxWidth: 560, marginLeft: "auto", maxHeight: "62%", overflow: "auto",
  background: colors.surface, borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,.4)", padding: 14, zIndex: 3 };
const tira = { display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", fontSize: 12.5, lineHeight: 1.45, flexWrap: "wrap" };
/** El alto del renglón que dice qué hacer. Está siempre, para que el plano no se corra cuando cambia lo que dice. */
const ALTO_DE_QUE_HACER = 44;

/**
 * @param documento        el plano, con sus revisiones y sus archivos (cargarDocumentos)
 * @param leadId           el proyecto: de ahí salen los materiales que se pueden marcar
 * @param puede            si esta persona puede marcar (entra al proyecto)
 * @param verAnteriores    si su cargo ve las versiones anteriores de un documento
 * @param materialInicial  el material que queda elegido al abrir (se abrió desde su ficha)
 * @param hojaInicial      la hoja en la que se abre
 * @param onCerrar         (huboCambio) => void
 */
export default function PlanoDeMateriales({ documento, leadId, quien, puede = false, verAnteriores = true, materialInicial = null, hojaInicial = 1, onCerrar }) {
  const [datos, setDatos] = useState(null);
  const [materiales, setMateriales] = useState([]);
  const [plano, setPlano] = useState(null);
  const [dibujo, setDibujo] = useState(null);
  const [proporcion, setProporcion] = useState(0);
  const [hoja, setHoja] = useState(Math.max(1, Number(hojaInicial) || 1));
  const [sinHoja, setSinHoja] = useState("");
  const [herramienta, setHerramienta] = useState(ELEGIR);
  const [materialId, setMaterialId] = useState(materialInicial);
  const [eligiendo, setEligiendo] = useState(false);
  const [trazo, setTrazo] = useState([]);
  const [descuenta, setDescuenta] = useState(null);
  const [regla, setRegla] = useState({ a: null, b: null });
  const [mide, setMide] = useState("");
  const [quedo, setQuedo] = useState(null);
  const [elegida, setElegida] = useState(null);
  const [movida, setMovida] = useState(null);
  const [pendientes, setPendientes] = useState([]);
  const [aviso, setAviso] = useState("");
  const [guardando, setGuardando] = useState(0);
  const [guardoAlgo, setGuardoAlgo] = useState(false);
  const [altoSugerido, setAltoSugerido] = useState({ pared: null, descuento: null });
  const [angosto, setAngosto] = useState(() => window.innerWidth < ANGOSTO);
  const [verLista, setVerLista] = useState(() => window.innerWidth >= ANGOSTO);
  // Con algo pasado a la versión nueva: si se está corrigiendo ahí (o mirando el antes y el después), y si se está pasando.
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [pasando, setPasando] = useState(false);
  const [recien, setRecien] = useState("");

  // Lo último que contestó la base de cada marca, anotado AL INSTANTE. Lo usa lo que espera su turno para guardarse: si esperara
  // a que la pantalla se vuelva a dibujar, un cambio pisaría al anterior (escribir el alto y enseguida tocar «puerta» lo borraba).
  const sabidas = useRef(new Map());
  const trazoRef = useRef(trazo);
  trazoRef.current = trazo;
  const movidaRef = useRef(null);
  const cuenta = useRef(0);
  const cola = useRef(Promise.resolve());
  const huboCambio = useRef(false);
  const relojDeMateriales = useRef(null);

  // ── Leer ──
  const ponerDatos = useCallback(d => { sabidas.current = new Map((d?.marcas || []).map(m => [m.id, m])); setDatos(d); }, []);
  const leer = useCallback(async () => {
    const [d, m] = await Promise.all([cargarLoMarcado(documento.id), cargarMaterialesDelProyecto(leadId)]);
    ponerDatos(d);
    setMateriales(m.materiales || []);
    if (d.error || m.error) setAviso(d.error || m.error);
  }, [documento.id, leadId, ponerDatos]);
  useEffect(() => { leer(); }, [leer]);

  // Después de cada cambio: lo que suma cada material en todas sus hojas se vuelve a leer, sin frenar a quien marca.
  const alCambiar = useCallback(() => {
    huboCambio.current = true;
    setGuardoAlgo(true);
    clearTimeout(relojDeMateriales.current);
    relojDeMateriales.current = setTimeout(async () => {
      const m = await cargarMaterialesDelProyecto(leadId);
      if (!m.error) setMateriales(m.materiales);
    }, 350);
  }, [leadId]);
  useEffect(() => () => clearTimeout(relojDeMateriales.current), []);

  const listo = !!datos && !datos.error;
  // Si lo marcado se está pasando a una versión nueva, acá se ve y se corrige LO PASADO, sobre esa versión: todavía no cuenta.
  const pasada = listo ? datos.pasada || null : null;
  const marcas = listo ? datos.marcas.filter(pasada ? esPasada : vale) : [];
  const escalas = listo ? datos.escalas : [];
  const porId = Object.fromEntries(materiales.map(m => [m.id, m]));
  // Se marca donde ya está marcado; si no hay nada, sobre la versión vigente. Con algo pasado, sobre la versión a la que se pasó.
  const versiones = versionesDelPlano(documento, listo ? datos.marcas : [], pasada);
  const { revision, vigente } = versiones;
  const vieja = versiones.vieja && !pasada;
  const revisionId = revision?.id ?? null;
  // Lo pasado quedó sobre una versión que tampoco es ya la vigente: llegó otra mientras tanto.
  const pasadaVieja = !!pasada && !!revision && !!vigente && !mismo(revision.id, vigente.id);
  // Quien no ve las versiones anteriores de un documento tampoco las ve acá.
  const noLaVe = (vieja || pasadaVieja) && !verAnteriores;
  // Con algo pasado se abre primero el antes y el después; de ahí se entra a corregir.
  const comparando = !!pasada && !corrigiendo;
  const escala = escalas.find(e => mismo(e.revision_id, revisionId) && e.hoja === hoja) || null;
  const guardadas = marcas.filter(m => mismo(m.revision_id, revisionId) && m.hoja === hoja && porId[m.material_id]?.estado !== "anulado");
  const deLaHoja = [...guardadas, ...pendientes.filter(p => p.hoja === hoja)];
  const marcaElegida = elegida != null ? guardadas.find(m => m.id === elegida) || null : null;
  const material = materialId != null ? porId[materialId] || null : null;
  const forma = descuenta ? descuenta.tipo : FORMAS.includes(herramienta) ? herramienta : null;
  const hojas = plano?.hojas || 1;
  const sePuedeMarcar = puede && listo && !noLaVe && !!dibujo && proporcion > 0;

  // ── La hoja: el plano se abre una vez por versión, y se dibuja al cambiar de hoja ──
  const revisionRef = useRef(revision);
  revisionRef.current = revision;
  useEffect(() => {
    if (!listo) return undefined;
    let sigue = true;
    let abierto = null;
    setPlano(null); setDibujo(null); setProporcion(0); setSinHoja("");
    // Mientras se mira el antes y el después, este plano no se abre: de eso se ocupa esa pantalla, con las dos versiones.
    if (comparando) return undefined;
    if (noLaVe && pasada) { setSinHoja(`Lo pasado de este plano está sobre la rev. ${revisionRef.current?.revision}, que ya no es la vigente y tu cargo no ve.`); return undefined; }
    if (noLaVe) { setSinHoja(`Lo marcado de este plano está sobre la rev. ${revisionRef.current?.revision}, una versión anterior que tu cargo no ve.`); return undefined; }
    (async () => {
      const p = revisionRef.current ? await abrirPlano(revisionRef.current) : { error: "Este documento no tiene una versión para mostrar." };
      if (!sigue) { p.cerrar?.(); return; }
      if (p.error) { setSinHoja(p.error); return; }
      abierto = p; setPlano(p);
      setHoja(n => Math.max(1, Math.min(p.hojas || 1, n)));
    })();
    return () => { sigue = false; abierto?.cerrar?.(); };
    // La versión se lee de revisionRef: el plano se abre de nuevo solo si cambia cuál es.
    // eslint-disable-next-line
  }, [listo, revisionId, noLaVe, comparando]);

  useEffect(() => {
    if (!plano) return undefined;
    let sigue = true;
    setDibujo(null);
    plano.hoja(hoja).then(d => { if (sigue) setDibujo({ ...d, hoja }); }).catch(() => { if (sigue) setSinHoja("No se pudo dibujar esta hoja."); });
    return () => { sigue = false; };
  }, [plano, hoja]);

  // ── La pantalla ──
  useEffect(() => {
    let era = window.innerWidth < ANGOSTO;
    const medir = () => {
      const es = window.innerWidth < ANGOSTO;
      setAngosto(es);
      if (es !== era) { era = es; setVerLista(!es); }
    };
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);
  // Mientras el plano está abierto, la página de atrás no se mueve.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, []);

  // ── Guardar: de a una cosa por vez, en el orden en que se hizo ──
  function encolar(tarea) {
    setGuardando(n => n + 1);
    const hecha = cola.current.then(tarea).catch(() => { setAviso("No se pudo guardar. Probá de nuevo."); }).finally(() => setGuardando(n => n - 1));
    cola.current = hecha;
    return hecha;
  }
  /** Se ve en la pantalla (también lo que todavía no contestó la base: una punta recién soltada). */
  const verMarca = marca => setDatos(d => (d?.marcas ? { ...d, marcas: d.marcas.some(x => x.id === marca.id) ? d.marcas.map(x => (x.id === marca.id ? marca : x)) : [...d.marcas, marca] } : d));
  /** Lo que contestó la base: se anota y se ve. */
  const ponerMarca = marca => { sabidas.current.set(marca.id, marca); verMarca(marca); };
  const quitarMarca = id => {
    for (const [k, m] of [...sabidas.current]) if (k === id || m.descuenta_de === id) sabidas.current.delete(k);
    setDatos(d => (d?.marcas ? { ...d, marcas: d.marcas.filter(x => x.id !== id && x.descuenta_de !== id) } : d));
  };
  const laSabida = marca => sabidas.current.get(marca.id) || marca;

  // Cuánto se perdona, en anchos de hoja: lo mismo en la pantalla con cualquier zoom. Al dedo, más que al mouse.
  const anchoPx = h => (h > 0 ? h : 1);
  const cerca = (tipo, ancho) => (tipo === "touch" ? 16 : 9) / anchoPx(ancho);
  const derecho = (tipo, ancho) => (tipo === "touch" ? 8 : 5) / anchoPx(ancho);

  /** Lo que se estaba dibujando queda guardado, si ya es una forma. */
  function terminar(puntos) {
    if (!forma || forma === "punto" || puntasQueFaltan(forma, puntos) > 0 || revisionId == null) return;
    const de = descuenta;
    const paraQuien = de ? de.material_id : materialId;
    if (paraQuien == null) return;
    // Se ve enseguida, con la medida de la pantalla; cuando la base contesta, queda la suya.
    const nueva = { id: `nueva-${++cuenta.current}`, material_id: paraQuien, tipo: forma, puntos, hoja, alto: null, descuenta_de: de?.id ?? null, nombre: null, pendiente: true };
    nueva.largo = forma === "zona" ? null : largoDe(puntos, escala);
    nueva.medida = medidaDe(nueva, escala);
    setTrazo([]);
    setPendientes(ps => [...ps, nueva]);
    if (de) { setDescuenta(null); setHerramienta(ELEGIR); }
    encolar(async () => {
      const r = await marcar({ materialId: paraQuien, documentoId: documento.id, revisionId, hoja, tipo: forma, puntos, descuentaDe: de?.id ?? null }, quien);
      setPendientes(ps => ps.filter(x => x.id !== nueva.id));
      if (r.error) { setAviso(r.error); return; }
      ponerMarca(r.marca);
      // Queda elegida, con su cuenta a la vista; salvo que ya se esté dibujando la siguiente.
      if (!trazoRef.current.length) setElegida(r.marca.id);
      alCambiar();
    });
  }
  function soltarTrazo() {
    if (trazo.length && forma && puntasQueFaltan(forma, trazo) === 0) terminar(trazo);
    else if (trazo.length) setTrazo([]);
  }

  function guardarPunto(punto) {
    if (materialId == null || revisionId == null) return;
    const nueva = { id: `nueva-${++cuenta.current}`, material_id: materialId, tipo: "punto", puntos: [punto], hoja, alto: null, largo: null, medida: 1, descuenta_de: null, pendiente: true };
    setPendientes(ps => [...ps, nueva]);
    encolar(async () => {
      const r = await marcar({ materialId: nueva.material_id, documentoId: documento.id, revisionId, hoja: nueva.hoja, tipo: "punto", puntos: [punto] }, quien);
      setPendientes(ps => ps.filter(x => x.id !== nueva.id));
      if (r.error) { setAviso(r.error); return; }
      ponerMarca(r.marca); alCambiar();
    });
  }

  // ── La escala ──
  const escrito = mide.trim() ? cantidadDeTexto(mide.trim()) : null;
  const medidaEscrita = escrito != null && escrito > 0 ? escrito : null;
  const proporcionDelPapel = dibujo?.altoPt > 0 && dibujo?.anchoPt > 0 ? dibujo.altoPt / dibujo.anchoPt : proporcion;

  function tocarConLaRegla(punto, tipo, ancho) {
    setQuedo(null); setAviso("");
    if (!regla.a || regla.b) { setRegla({ a: punto, b: null }); setMide(""); return; }
    // Una cota va derecha: si la segunda punta quedó a un pelo de la horizontal o la vertical de la primera, se alinea.
    const b = afinarElToque(punto, { guias: [regla.a], derecho: derecho(tipo, ancho), proporcion });
    if (puntasJuntas(regla.a, b, proporcion)) { setAviso("Las dos puntas quedaron casi en el mismo lugar. Tocá los dos extremos de una cota."); return; }
    setRegla({ a: regla.a, b });
  }
  function guardarLaEscala(medida) {
    const { a, b } = regla;
    if (!a || !b || !(medida > 0) || revisionId == null) return;
    setAviso("");
    encolar(async () => {
      const r = await ponerEscala({ documentoId: documento.id, revisionId, hoja, a, b, medida, proporcion: proporcionDelPapel, anchoPt: dibujo?.anchoPt > 0 ? dibujo.anchoPt : null }, quien);
      if (r.error) { setAviso(r.error); return; }
      // Lo ya marcado en esta hoja se calculó de nuevo: se vuelve a leer.
      const d = await cargarLoMarcado(documento.id);
      if (!d.error) ponerDatos(d);
      else setDatos(x => (x?.escalas ? { ...x, escalas: [...x.escalas.filter(e => !(mismo(e.revision_id, r.escala.revision_id) && e.hoja === r.escala.hoja)), r.escala] } : x));
      setQuedo({ a, b, escala: r.escala }); setMide("");
      alCambiar();
    });
  }

  // ── Las herramientas ──
  function ponerHerramienta(cual) {
    soltarTrazo();
    setDescuenta(null); setRegla({ a: null, b: null }); setMide(""); setQuedo(null); setAviso("");
    setHerramienta(cual);
    if (cual !== ELEGIR) setElegida(null);
    if (!FORMAS.includes(cual)) { setEligiendo(false); return; }
    const noVa = material ? porQueNoSeMarca(material, cual, marcas.filter(m => mismo(m.material_id, material.id))) : "";
    if (noVa) setMaterialId(null);
    if (!material || noVa) { setEligiendo(true); setVerLista(true); }
  }
  function elegirMaterial(m) {
    soltarTrazo();
    setMaterialId(m.id); setEligiendo(false); setAviso("");
    if (angosto) setVerLista(false);
  }
  function irALaHoja(n) {
    soltarTrazo();
    setElegida(null); setDescuenta(null); setRegla({ a: null, b: null }); setMide(""); setQuedo(null);
    setHoja(Math.max(1, Math.min(hojas, n)));
  }

  // ── La marca elegida ──
  function cambiar(marca, cambio) {
    if (cambio.alto != null) setAltoSugerido(s => ({ ...s, [marca.descuenta_de == null ? "pared" : "descuento"]: cambio.alto }));
    encolar(async () => {
      // Sobre lo último que guardó la base: dos cambios seguidos (el alto y el nombre) no se pisan.
      const r = await cambiarMarca(laSabida(marca), cambio, quien);
      if (r.error) { setAviso(r.error); return; }
      ponerMarca(r.marca); alCambiar();
    });
  }
  function borrar(marca) {
    setElegida(null);
    encolar(async () => {
      const r = await borrarMarca(marca.id, quien);
      if (r.error) { setAviso(r.error); return; }
      quitarMarca(marca.id); alCambiar();
    });
  }
  function descontarDe(marca) {
    soltarTrazo();
    setTrazo([]); setEligiendo(false); setAviso("");
    setDescuenta(marca); setHerramienta(marca.tipo);
  }

  // ── Los toques sobre el plano ──
  const hojaEnPantalla = useHoja({
    plano, dibujo, hoja,
    alTocar: (p, { tipo }) => {
      if (!p || !listo || noLaVe) return;
      const punto = [p.x, p.y];
      const ancho = hojaEnPantalla.ancho;
      if (herramienta === ESCALA && puede) { tocarConLaRegla(punto, tipo, ancho); return; }
      if (!forma || !sePuedeMarcar) {
        // Elegir: la marca tocada. Si hay varias encimadas, el toque siguiente elige la otra.
        const tocadas = marcasTocadas(guardadas, punto, proporcion, perdonAlTocar(tipo) / anchoPx(ancho));
        if (!tocadas.length) { setElegida(null); return; }
        setElegida(tocadas[(tocadas.findIndex(m => m.id === elegida) + 1) % tocadas.length].id);
        return;
      }
      if (!descuenta && !material) { setEligiendo(true); setVerLista(true); return; }
      if (elegida != null) setElegida(null);
      setAviso("");
      // ¿Tocó de nuevo la primera esquina (cierra la zona) o la última punta (termina la línea)?
      if (forma !== "punto" && conElToque(forma, trazo, punto, { cerca: cerca(tipo, ancho), proporcion }).termina) { terminar(trazo); return; }
      const afinado = descuenta && forma === "pared"
        ? sobreLaLinea(punto, descuenta.puntos, proporcion)
        : afinarElToque(punto, { puntas: guardadas.flatMap(m => m.puntos), guias: [trazo[trazo.length - 1], trazo[0]], cerca: cerca(tipo, ancho), derecho: derecho(tipo, ancho), proporcion });
      if (forma === "punto") { guardarPunto(afinado); return; }
      const r = conElToque(forma, trazo, afinado, { proporcion, deADos: !!descuenta && forma === "pared" });
      if (r.termina) terminar(r.puntos); else setTrazo(r.puntos);
    },
    // Con «Elegir», la marca elegida se corrige arrastrando una de sus puntas.
    alAgarrar: (p, tipo) => {
      if (!sePuedeMarcar || herramienta !== ELEGIR || !marcaElegida) return false;
      const cual = puntaTocada(marcaElegida, [p.x, p.y], proporcion, perdonEnLaManija(tipo) / anchoPx(hojaEnPantalla.ancho));
      if (cual < 0) return false;
      movidaRef.current = { id: marcaElegida.id, puntos: marcaElegida.puntos.map(x => [x[0], x[1]]), cual };
      setMovida(movidaRef.current);
      return true;
    },
    alArrastrar: p => {
      const m = movidaRef.current;
      if (!m) return;
      const marca = guardadas.find(x => x.id === m.id);
      const padre = marca?.descuenta_de != null && marca.tipo === "pared" ? guardadas.find(x => x.id === marca.descuenta_de) : null;
      const punto = padre ? sobreLaLinea([p.x, p.y], padre.puntos, proporcion) : [p.x, p.y];
      movidaRef.current = { ...m, puntos: m.puntos.map((x, i) => (i === m.cual ? punto : x)) };
      setMovida(movidaRef.current);
    },
    alSoltar: (p, tipo, { cancelado } = {}) => {
      const m = movidaRef.current;
      movidaRef.current = null;
      setMovida(null);
      if (!m || !p || cancelado) return;
      const marca = guardadas.find(x => x.id === m.id);
      if (!marca) return;
      const ancho = hojaEnPantalla.ancho;
      const padre = marca.descuenta_de != null && marca.tipo === "pared" ? guardadas.find(x => x.id === marca.descuenta_de) : null;
      const n = marca.puntos.length;
      const vecinas = marca.tipo === "zona" ? [marca.puntos[(m.cual + n - 1) % n], marca.puntos[(m.cual + 1) % n]] : [marca.puntos[m.cual - 1], marca.puntos[m.cual + 1]];
      const punto = padre ? sobreLaLinea([p.x, p.y], padre.puntos, proporcion)
        : afinarElToque([p.x, p.y], { puntas: guardadas.filter(x => x.id !== marca.id).flatMap(x => x.puntos), guias: vecinas, cerca: cerca(tipo, ancho), derecho: derecho(tipo, ancho), proporcion });
      const puntos = marca.puntos.map((x, i) => (i === m.cual ? punto : x));
      // Queda donde se soltó mientras se guarda; si la base no lo acepta, vuelve a donde estaba.
      const movidaYa = { ...marca, puntos };
      movidaYa.largo = marca.tipo === "pared" || marca.tipo === "linea" ? largoDe(puntos, escala) : null;
      movidaYa.medida = medidaDe(movidaYa, escala);
      verMarca(movidaYa);
      encolar(async () => {
        const r = await cambiarMarca(laSabida(marca), { puntos }, quien);
        if (r.error) { setAviso(r.error); verMarca(laSabida(marca)); return; }
        ponerMarca(r.marca); alCambiar();
      });
    },
  });
  const { ajustar } = hojaEnPantalla;
  // Otra hoja: se la ve entera.
  useEffect(() => { ajustar(); }, [hoja, ajustar]);

  function elegirDeLaLista(marca) {
    soltarTrazo();
    setDescuenta(null); setHerramienta(ELEGIR); setEligiendo(false);
    setElegida(marca.id);
    const m = guardadas.find(x => x.id === marca.id);
    if (m) { const [x, y] = anclaDe(m, proporcion); hojaEnPantalla.centrarEn(x, y); }
    if (angosto) setVerLista(false);
  }

  /** Lo que se estaba haciendo queda guardado: la forma a medio dibujar, el alto a medio escribir y lo que espera su turno. */
  async function guardarLoPendiente() {
    soltarTrazo();
    // La tarjeta guarda el alto a medio escribir al cerrarse; y se espera a que termine lo que se está guardando.
    setElegida(null);
    await new Promise(r => setTimeout(r, 60));
    await cola.current;
  }
  async function cerrar() {
    await guardarLoPendiente();
    onCerrar?.(huboCambio.current);
  }

  // ── Cuando llega una versión nueva del plano ──
  /** «Pasar lo marcado a la rev. N»: las mismas formas, sobre la versión vigente. Todavía no cuentan. */
  async function pasar() {
    if (pasando || !vigente || revisionId == null) return;
    setPasando(true); setAviso(""); setRecien("");
    await guardarLoPendiente();
    // Se abre la versión nueva para saber cuántas hojas tiene y cuánto mide cada una: la escala pasa solo si la hoja mide igual.
    const nuevo = await abrirPlano(vigente);
    if (nuevo.error) { setAviso(`No se pudo abrir la rev. ${vigente.revision}: no se pasó nada. ${nuevo.error}`); setPasando(false); return; }
    try {
      // Lo marcado se lee de nuevo: lo que se acaba de guardar también pasa.
      const d = await cargarLoMarcado(documento.id);
      if (d.error) { setAviso(d.error); return; }
      const { pasan } = hojasParaPasar(d.marcas.filter(vale), d.escalas.filter(e => mismo(e.revision_id, revisionId)), nuevo.hojas || 1);
      const hojasNuevas = [];
      for (const n of pasan) hojasNuevas.push(hojaParaLaBase(n, nuevo.medidas ? await nuevo.medidas(n) : null));
      const r = await pasarALaVersionNueva({ documentoId: documento.id, revisionId: vigente.id, hojas: hojasNuevas }, quien);
      if (r.error) { setAviso(r.error); return; }
      huboCambio.current = true;
      setCorrigiendo(false);
      await leer();
    } catch {
      setAviso(`No se pudo leer la rev. ${vigente.revision}: no se pasó nada.`);
    } finally {
      nuevo.cerrar?.();
      setPasando(false);
    }
  }
  /** De corregir lo pasado, al antes y el después. */
  async function verAntesYDespues() {
    await guardarLoPendiente();
    setDescuenta(null); setHerramienta(ELEGIR); setRegla({ a: null, b: null }); setMide(""); setQuedo(null); setAviso("");
    await leer();
    setCorrigiendo(false);
  }
  /** Se aplicó o se descartó lo pasado: se vuelve a leer, y queda dicho qué pasó. */
  async function alTerminarLoPasado(que) {
    huboCambio.current = true;
    setElegida(null); setTrazo([]); setDescuenta(null); setHerramienta(ELEGIR);
    await leer();
    setCorrigiendo(false);
    setRecien(que);
  }

  // ── El teclado ──
  const teclas = useRef(null);
  teclas.current = e => {
    const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "");
    if (e.key === "Escape") {
      if (eligiendo) setEligiendo(false);
      else if (trazo.length) setTrazo([]);
      else if (descuenta) { setDescuenta(null); setHerramienta(ELEGIR); }
      else if (regla.a) { setRegla({ a: null, b: null }); setMide(""); }
      else if (elegida != null) setElegida(null);
      return;
    }
    if (escribiendo) return;
    if (e.key === "Enter" && trazo.length) { e.preventDefault(); terminar(trazo); }
    if ((e.key === "Backspace" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")) && trazo.length) { e.preventDefault(); setTrazo(t => t.slice(0, -1)); }
  };
  useEffect(() => {
    const alTeclear = e => teclas.current?.(e);
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, []);

  // ── Lo que se ve ──
  const grupos = loMarcadoEn(deLaHoja, escala).sort((a, b) => (Number(porId[a.material_id]?.numero) || 0) - (Number(porId[b.material_id]?.numero) || 0));
  const colorDelTrazo = descuenta ? DESCUENTO : colorDe(material);
  const reglaQueSeVe = herramienta !== ESCALA ? null
    : regla.a ? { a: regla.a, b: regla.b, dice: !regla.b ? "" : escala ? `${metrosDice(distanciaDe(regla.a, regla.b, escala))} m` : medidaEscrita ? `${metrosDice(medidaEscrita)} m` : "" }
    : escala ? { a: [escala.x1, escala.y1], b: [escala.x2, escala.y2], dice: `${metrosDice(escala.medida)} m` } : null;
  const vivo = !escala || trazo.length < 2 ? "" : forma === "zona" ? (trazo.length >= 3 ? medidaDice(superficieDe(trazo, escala), "m²") : "") : `${metrosDice(largoDe(trazo, escala))} m`;
  const sinEscalaDice = !escala && forma && forma !== "punto" ? " Esta hoja no tiene escala: queda marcado, sin medida." : "";
  const laEscala = escalaQueQuedo(escala);

  const soloMira = listo && !puede && !noLaVe;
  let indica = "";
  if (soloMira) {
    indica = "Acá se ve lo marcado. Para marcar hay que entrar al proyecto.";
  } else if (sePuedeMarcar && descuenta) {
    indica = forma === "pared"
      ? (trazo.length ? "Ahora la otra punta de la puerta o de la ventana." : "Descuento: tocá las dos puntas de la puerta o de la ventana, sobre la pared.")
      : (trazo.length >= 3 ? `Hueco de ${trazo.length} esquinas${vivo ? ` · ${vivo}` : ""}. Para cerrarlo, tocá de nuevo la primera.` : "Descuento: tocá las esquinas del hueco, adentro de la zona.");
  } else if (sePuedeMarcar && herramienta === ESCALA) {
    indica = !regla.a ? (escala ? "Para probar la escala o volver a darla, tocá las dos puntas de una cota del plano." : "Tocá una punta de una cota del plano: una medida que conozcas.")
      : !regla.b ? "Ahora la otra punta de esa cota."
      : quedo ? "La escala de esta hoja quedó guardada."
      : escala ? "Abajo dice cuánto mide esa línea con la escala de esta hoja." : "Abajo, escribí cuánto mide de verdad esa línea.";
  } else if (sePuedeMarcar && forma && !material) {
    indica = "Decí qué material vas a marcar.";
  } else if (sePuedeMarcar && forma === "zona") {
    indica = (trazo.length >= 3 ? `${trazo.length} esquinas${vivo ? ` · ${vivo}` : ""}. Para cerrarla, tocá de nuevo la primera.` : trazo.length ? "Seguí tocando las esquinas." : "Tocá las esquinas de la zona, una por una.") + sinEscalaDice;
  } else if (sePuedeMarcar && (forma === "pared" || forma === "linea")) {
    const que = forma === "pared" ? "la pared" : "la línea";
    indica = (trazo.length >= 2 ? `${vivo ? `${vivo} de largo. ` : ""}Para terminar, tocá «Listo» o de nuevo la última punta.` : trazo.length ? "Ahora la otra punta." : `Tocá las puntas de ${que}, una tras otra.${forma === "pared" ? " El alto se escribe después." : ""}`) + sinEscalaDice;
  } else if (sePuedeMarcar && forma === "punto") {
    const van = deLaHoja.filter(m => m.tipo === "punto" && mismo(m.material_id, materialId)).length;
    indica = `Un toque por cada una.${van ? ` Van ${van} en esta hoja.` : ""}`;
  } else if (sePuedeMarcar) {
    indica = marcaElegida ? (marcaElegida.tipo === "punto" ? "Arrastrando el punto, se mueve de lugar." : "Arrastrando una punta de la marca, se corrige. Abajo está su cuenta.")
      : guardadas.length ? "Tocá una marca para ver su cuenta o corregirla. Arrastrando se mueve el plano."
      : "Para marcar, elegí arriba una herramienta: Zona, Pared, Línea o Punto.";
  }
  const dibujandoForma = sePuedeMarcar && !!forma && forma !== "punto" && trazo.length > 0;
  const costado = verLista || eligiendo;
  const cursor = hojaEnPantalla.arrastrando ? "grabbing" : sePuedeMarcar && (forma || herramienta === ESCALA) ? "crosshair" : hojaEnPantalla.seMueve ? "grab" : "default";
  const { nitida } = hojaEnPantalla;

  // Con algo pasado a la versión nueva, primero el antes y el después (el dibujo 7).
  if (comparando) {
    return (
      <Suspense fallback={<div className="plano-de-materiales" style={{ position: "fixed", inset: 0, zIndex: 1000, background: colors.bg, color: colors.muted, fontSize: 13, padding: "60px 20px", textAlign: "center", fontFamily: colors.font }}>Abriendo…</div>}>
        <VersionNueva documento={documento} versiones={versiones} pasada={pasada} marcas={datos.marcas} escalas={escalas} materiales={porId} quien={quien} puede={puede} verAnteriores={verAnteriores} hojaInicial={hoja}
          onCorregir={(n, conLaEscala) => { setHoja(Math.max(1, Number(n) || 1)); setRecien(""); setHerramienta(conLaEscala ? ESCALA : ELEGIR); setCorrigiendo(true); }} onListo={alTerminarLoPasado} onCerrar={cerrar} />
      </Suspense>
    );
  }

  return (
    <div className="plano-de-materiales" role="dialog" aria-label={`Dónde va cada material: ${documento.codigo}`}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#2b302d", display: "flex", flexDirection: "column", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" onClick={cerrar}><X size={13} /> Cerrar</Button>
        <div style={{ flex: 1, minWidth: 150 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: colors.brand }}>{documento.codigo}{revision ? ` · rev. ${revision.revision}` : ""} · {plano?.esImagen ? "tu imagen, la que está en Documentos" : "tu PDF, el que está en Documentos"}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{documento.titulo}</div>
        </div>
        <span role="status" className="se-guardo" style={{ fontSize: 11, color: colors.muted, whiteSpace: "nowrap", minWidth: 62, textAlign: "right" }}>{guardando > 0 ? "Guardando…" : guardoAlgo ? "Guardado" : ""}</span>
        {hojas > 1 && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <button aria-label="Hoja anterior" style={chico} disabled={hoja <= 1} onClick={() => irALaHoja(hoja - 1)}><ChevronLeft size={14} /></button>
            <span style={{ fontSize: 12, color: colors.inkSoft, whiteSpace: "nowrap" }}>Hoja {hoja} de {hojas}</span>
            <button aria-label="Hoja siguiente" style={chico} disabled={hoja >= hojas} onClick={() => irALaHoja(hoja + 1)}><ChevronRight size={14} /></button>
          </span>
        )}
        <span style={{ display: "inline-flex", gap: 4 }}>
          <button aria-label="Alejar" title="Alejar. También con la rueda del mouse o con dos dedos." style={chico} onClick={() => hojaEnPantalla.acercar(1 / 1.4)}><Minus size={14} /></button>
          <button aria-label="Acercar" title="Acercar. También con la rueda del mouse o con dos dedos." style={chico} onClick={() => hojaEnPantalla.acercar(1.4)}><Plus size={14} /></button>
          <button aria-label="Ver la hoja entera" title="Ver la hoja entera" style={chico} onClick={ajustar}><Maximize2 size={14} /></button>
          <button aria-label={verLista ? "Esconder lo marcado" : "Ver lo marcado"} aria-pressed={verLista} title="Lo marcado en esta hoja" onClick={() => { setVerLista(v => !v); setEligiendo(false); }}
            style={{ ...chico, background: verLista ? colors.brandSoft : "#fff", color: verLista ? colors.brand : colors.inkSoft }}><List size={14} /></button>
        </span>
      </div>

      {puede && !noLaVe && (
        <div className="herramientas" style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 10px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
          {[ESCALA, ...FORMAS, ELEGIR].map(id => {
            const Icono = ICONO[id];
            const puesta = herramienta === id && !descuenta;
            const sinEscala = id === ESCALA && listo && !escala;
            return (
              <button key={id} className={`herramienta herramienta-${id}`} aria-pressed={puesta} title={TIPOS[id] ? `${TIPOS[id].que} Sale en ${TIPOS[id].unidad}.` : id === ESCALA ? "La escala de esta hoja: se da una vez." : "Elegir una marca para verla o corregirla."}
                onClick={() => ponerHerramienta(id)}
                style={{ display: "inline-flex", alignItems: "center", gap: 5, border: `1.5px solid ${puesta ? colors.brand : sinEscala ? colors.warningBorder : colors.border}`, background: puesta ? colors.brand : sinEscala ? colors.warningSoft : "#fff",
                  color: puesta ? "#fff" : sinEscala ? colors.warning : colors.inkSoft, borderRadius: 9, padding: "6px 11px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
                <Icono size={14} /> {NOMBRE[id] || TIPOS[id].dice}
              </button>
            );
          })}
          {FORMAS.includes(herramienta) && !descuenta && (
            <button className="material-que-se-marca" aria-label="Cambiar el material que se marca" onClick={() => { setEligiendo(true); setVerLista(true); }}
              style={{ display: "flex", alignItems: "center", gap: 6, flex: "0 1 auto", maxWidth: 420, border: `1.5px solid ${material ? colors.border : colors.warningBorder}`, background: material ? "#fff" : colors.warningSoft,
                borderRadius: 9, padding: "6px 10px", fontSize: 12.5, cursor: "pointer", fontFamily: colors.font, color: colors.ink, marginLeft: 4, minWidth: 0 }}>
              {material ? (
                <>
                  <span style={{ width: 11, height: 11, borderRadius: "50%", background: colorDe(material), flexShrink: 0 }} />
                  <b style={{ color: colors.brand, whiteSpace: "nowrap" }}>{material.codigo}</b>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{material.nombre}</span>
                </>
              ) : <b style={{ color: colors.warning }}>¿Qué material?</b>}
              <ChevronDown size={13} style={{ flexShrink: 0, color: colors.muted }} />
            </button>
          )}
        </div>
      )}

      {/* A quien su cargo no le deja ver la versión anterior también se le ofrece pasarlo: la nueva sí la ve. */}
      {listo && vieja && (
        <div className="version-nueva" role="status" style={{ ...tira, background: colors.warningSoft, color: colors.warning, borderBottom: `1px solid ${colors.warningBorder}` }}>
          <span style={{ flex: 1, minWidth: 200 }}>
            <b>Este plano ya tiene la rev. {vigente?.revision}.</b> Lo marcado está sobre la rev. {revision?.revision}, y la cantidad sigue saliendo de ahí: nada cambia solo.
            {noLaVe && puede ? ` Para seguir marcando, pasalo a la rev. ${vigente?.revision}.` : ""}
          </span>
          {puede && (
            <Button size="sm" className="pasar-a-la-nueva" disabled={pasando} onClick={pasar}><ArrowRightLeft size={13} /> {pasando ? "Pasando…" : `Pasar lo marcado a la rev. ${vigente?.revision}`}</Button>
          )}
        </div>
      )}
      {listo && pasada && (
        <div className="corrigiendo-lo-pasado" role="status" style={{ ...tira, background: colors.warningSoft, color: colors.warning, borderBottom: `1px solid ${colors.warningBorder}` }}>
          <span style={{ flex: 1, minWidth: 150 }}>
            <b>Esto es lo pasado a la rev. {revision?.revision}: todavía no cuenta.</b>
            {/* En el teléfono va lo justo: el plano necesita el lugar. */}
            {angosto ? "" : ` Corregí las formas que se movieron. La cantidad sigue saliendo de la rev. ${versiones.origen?.revision} hasta que se aplique.`}
          </span>
          <Button size="sm" className="ver-antes-y-despues" onClick={verAntesYDespues}>Ver antes y después</Button>
        </div>
      )}
      {listo && !pasada && recien && (
        <div className="recien-paso" role="status" style={{ ...tira, flexWrap: "nowrap", background: recien === "aplicada" ? colors.successSoft : colors.neutralSoft, color: recien === "aplicada" ? colors.success : colors.inkSoft, borderBottom: `1px solid ${recien === "aplicada" ? colors.successBorder : colors.border}` }}>
          <span style={{ flex: 1 }}>
            {recien === "aplicada"
              ? <><b>Listo: se aplicó la rev. {revision?.revision}.</b> La cantidad ahora sale de ahí; lo marcado sobre la versión anterior quedó guardado.</>
              : <><b>Se descartó lo pasado.</b> Lo marcado sigue sobre la rev. {revision?.revision}, como estaba.</>}
          </span>
          <button aria-label="Cerrar el aviso" onClick={() => setRecien("")} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", display: "flex", padding: 2 }}><X size={14} /></button>
        </div>
      )}
      {/* Qué hacer ahora. Su lugar está SIEMPRE, y si no entra en un renglón crece encima del plano: el plano no se corre nunca
          solo. Si se corriera justo al tocar una herramienta, el toque siguiente caería en otro lado. */}
      <div className="que-hacer" style={{ position: "relative", height: ALTO_DE_QUE_HACER, flexShrink: 0, zIndex: 4 }}>
        <div style={{ ...tira, position: "absolute", top: 0, left: 0, right: 0, minHeight: ALTO_DE_QUE_HACER, boxSizing: "border-box", borderBottom: `1px solid ${colors.border}`,
          background: soloMira ? colors.neutralSoft : colors.brandSoft, color: soloMira ? colors.inkSoft : colors.brand, fontWeight: soloMira ? 400 : 600 }}>
          <span className="que-hacer-dice" style={{ flex: 1, minWidth: 160 }}>{indica}</span>
          {dibujandoForma && (
            <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
              <Button variant="outline" size="sm" onClick={() => setTrazo(t => t.slice(0, -1))}><Undo2 size={13} /> Deshacer</Button>
              <Button size="sm" disabled={puntasQueFaltan(forma, trazo) > 0} onClick={() => terminar(trazo)}><Check size={13} /> Listo</Button>
              <Button variant="secondary" size="sm" onClick={() => { setTrazo([]); if (descuenta) { setDescuenta(null); setHerramienta(ELEGIR); } }}>Cancelar</Button>
            </span>
          )}
          {!dibujandoForma && descuenta && <Button variant="secondary" size="sm" onClick={() => { setDescuenta(null); setHerramienta(ELEGIR); }}>Cancelar</Button>}
        </div>
      </div>

      {/* El cuerpo: el plano —con lo abierto abajo— y, al costado, lo marcado o la lista para elegir el material. */}
      <div className="cuerpo-del-plano" style={{ flex: 1, minHeight: 0, display: "flex", position: "relative" }}>
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", position: "relative" }}>
          {/* Un aviso va encima del plano, por lo mismo: no lo corre. */}
          {aviso && (
            <div className="aviso-del-plano" role="alert" style={{ ...tira, flexWrap: "nowrap", alignItems: "flex-start", position: "absolute", top: 8, left: 8, right: 8, zIndex: 6, background: colors.dangerSoft, color: colors.danger,
              border: `1px solid ${colors.dangerBorder}`, borderRadius: 9, boxShadow: "0 6px 18px rgba(0,0,0,.3)" }}>
              <span style={{ flex: 1 }}>{aviso}</span>
              <button aria-label="Cerrar el aviso" onClick={() => setAviso("")} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", display: "flex", padding: 2 }}><X size={14} /></button>
            </div>
          )}
          <div ref={hojaEnPantalla.marco} className="marco-del-plano" {...hojaEnPantalla.delMarco}
            style={{ flex: 1, overflow: "auto", touchAction: "none", position: "relative", userSelect: "none", WebkitUserSelect: "none",
              // El lugar de la barra de desplazamiento está siempre: si apareciera al acercar, la hoja se achicaría un poco y el punto que se mira se correría.
              scrollbarGutter: "stable", cursor }}>
            {!dibujo && <div style={{ color: "#e5e7e3", padding: "60px 20px", textAlign: "center", fontSize: 13, maxWidth: 520, margin: "0 auto", lineHeight: 1.5 }}>{sinHoja || datos?.error || "Dibujando…"}</div>}
            {dibujo && (
              <div ref={hojaEnPantalla.lienzo} className="lienzo-del-plano" style={{ position: "relative", width: `${hojaEnPantalla.zoom * 100}%`, margin: "0 auto", userSelect: "none", WebkitUserSelect: "none" }}>
                <img src={dibujo.src} alt={`${documento.codigo}, hoja ${hoja}`} draggable={false}
                  onLoad={e => { const im = e.currentTarget; if (im.naturalWidth > 0) setProporcion(im.naturalHeight / im.naturalWidth); }}
                  style={{ width: "100%", display: "block", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }} />
                <canvas ref={hojaEnPantalla.lienzoNitido} aria-hidden="true"
                  style={{ position: "absolute", pointerEvents: "none", display: nitida ? "block" : "none",
                    left: `${(nitida?.x || 0) * 100}%`, top: `${(nitida?.y || 0) * 100}%`, width: `${(nitida?.w || 0) * 100}%`, height: `${(nitida?.h || 0) * 100}%` }} />
                {proporcion > 0 && (
                  <CapaDeMateriales marcas={deLaHoja} materiales={porId} proporcion={proporcion} ancho={hojaEnPantalla.ancho} elegida={elegida} movida={movida}
                    trazo={trazo.length && forma ? { tipo: forma, puntos: trazo, color: colorDelTrazo, descuento: !!descuenta } : null} regla={reglaQueSeVe} />
                )}
              </div>
            )}
          </div>

          {/* La escala: cuánto mide la línea, y a qué escala quedó la hoja. */}
          {sePuedeMarcar && herramienta === ESCALA && regla.a && regla.b && (
            <div className="panel-de-la-escala" style={panel}>
              {quedo ? (
                <div className="quedo-a-escala" role="status" style={{ background: colors.successSoft, border: `1px solid ${colors.successBorder}`, borderRadius: 9, padding: "10px 12px", fontSize: 12.5, color: colors.success, lineHeight: 1.55 }}>
                  {laEscala ? (
                    <>
                      <b>Esta hoja quedó a escala {laEscala.dice}.</b>{laEscala.cerca && laEscala.comun ? ` Está cerca de 1:${laEscala.comun}: unos píxeles al tocar las puntas ya la corren.` : ""} Comparala con la del rótulo del plano.
                    </>
                  ) : <b>Esta hoja ya tiene escala.</b>}
                  {" "}Para probar, tocá las dos puntas de otra cota: te digo cuánto mide.
                  {guardadas.length > 0 && <div style={{ color: colors.inkSoft, marginTop: 3 }}>Lo ya marcado en esta hoja se calculó de nuevo.</div>}
                  {laEscala?.cerca && laEscala.comun && (
                    <div style={{ marginTop: 7 }}>
                      <Button variant="outline" size="sm" onClick={() => guardarLaEscala(medidaParaLaEscala(quedo.a, quedo.b, laEscala.comun, { ancho_pt: quedo.escala.ancho_pt, proporcion: quedo.escala.proporcion }))}>
                        Usar 1:{laEscala.comun} exacto
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {escala ? (
                    <div style={{ fontSize: 13, color: colors.ink, lineHeight: 1.5 }}>
                      Con la escala de esta hoja, esa línea mide <b className="mide-con-la-escala">{metrosDice(distanciaDe(regla.a, regla.b, escala))} m</b>.
                      <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 2 }}>¿No es así? Escribí cuánto mide de verdad y guardá: la escala se vuelve a dar, y lo ya marcado en esta hoja se calcula de nuevo solo.</div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: colors.ink, lineHeight: 1.5 }}>
                      <b>¿Cuánto mide de verdad esa línea?</b>
                      <div style={{ fontSize: 12, color: colors.inkSoft }}>La que va de la punta 1 a la punta 2.</div>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap", marginTop: 9 }}>
                    <input aria-label="Cuánto mide de verdad esa línea, en metros" inputMode="decimal" value={mide} placeholder="6,00" onChange={e => setMide(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter" && medidaEscrita) { e.preventDefault(); guardarLaEscala(medidaEscrita); } }}
                      style={{ ...inputStyle, width: 110, fontSize: 15, fontWeight: 700 }} />
                    <span style={{ fontSize: 13, color: colors.inkSoft }}>m</span>
                    <Button size="md" disabled={!medidaEscrita || guardando > 0} onClick={() => guardarLaEscala(medidaEscrita)}>Guardar la escala</Button>
                    {!!mide.trim() && !medidaEscrita && <span role="status" style={{ fontSize: 11.5, color: colors.warning }}>eso no es una medida: va solo el número, en metros</span>}
                  </div>
                </>
              )}
            </div>
          )}

          {/* La marca elegida, con su cuenta. */}
          {marcaElegida && herramienta !== ESCALA && !dibujandoForma && (
            <div className="panel-de-la-marca" style={panel}>
              <TarjetaDeMarca key={marcaElegida.id} marca={marcaElegida} material={porId[marcaElegida.material_id] || {}} escala={escala} puede={sePuedeMarcar}
                descuentos={guardadas.filter(d => d.descuenta_de === marcaElegida.id)}
                padre={marcaElegida.descuenta_de != null ? guardadas.find(x => x.id === marcaElegida.descuenta_de) || null : null}
                altoSugerido={altoSugerido[marcaElegida.descuenta_de == null ? "pared" : "descuento"]} seCorrige={herramienta === ELEGIR}
                onCambiar={cambio => cambiar(marcaElegida, cambio)} onDescontar={() => descontarDe(marcaElegida)} onBorrar={() => borrar(marcaElegida)} onCerrar={() => setElegida(null)} />
            </div>
          )}
        </div>

        {costado && (
          <div className="costado-del-plano" style={angosto
            ? { position: "absolute", top: 0, right: 0, bottom: 0, width: "min(92%, 360px)", zIndex: 5, boxShadow: "-6px 0 22px rgba(0,0,0,.35)" }
            : { width: 340, flexShrink: 0, borderLeft: `1px solid ${colors.border}`, minHeight: 0 }}>
            {eligiendo
              ? <ElegirMaterial materiales={materiales} tipo={forma} elegido={materialId} marcas={marcas} onElegir={elegirMaterial} onCerrar={() => { setEligiendo(false); if (angosto) setVerLista(false); }} />
              : <LoMarcado grupos={grupos} materiales={porId} escala={escala} elegida={elegida} puede={sePuedeMarcar} hojas={hojas} sinContar={!!pasada} onElegir={elegirDeLaLista} onEscala={() => { ponerHerramienta(ESCALA); if (angosto) setVerLista(false); }} />}
          </div>
        )}
      </div>
    </div>
  );
}
