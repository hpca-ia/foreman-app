import { useState, useRef } from "react";
import { trazoParaGuardar, marcaTocada, COLORES, ELEGIR, GOMA, LARGO_DEL_TEXTO, ANCHO_DE_LA_CAPA, letraDe, llevaLetra } from "./marcas";
import { conAncla, formaDe, manijaTocada, moverForma, estirarForma, pasarLaGoma, cuadroPorDefecto, claveNueva, hayCambios } from "./edicion";
import { medirEnPantalla } from "./medidaDeTexto";

// LA SESIÓN DE DIBUJO: lo que se dibuja, se mueve, se cambia y se borra antes
// de guardar (Hernán, 10/12/2026: «quiero poder hacer líneas rectas, borrar con
// borrador y editar sus formas, cuadros de texto aparte del texto normal»).
//
// Trabaja sobre «formas» (edicion.js): las nuevas y, si se dibuja sobre algo que
// ya estaba —un cambio al plano, una foto—, las guardadas que esta persona
// puede tocar. A la base llega con «Guardar» o al cerrar el plano: ahí el
// visor guarda solo lo que cambió, sin pedir nada antes. Cada paso se puede
// deshacer.
//
// Las herramientas: las de dibujar (nube, flecha, línea, lápiz, rectángulo,
// texto, cuadro de texto), «elegir» —tocar una forma para moverla; de sus
// manijas se estira— y el borrador. Lo escrito tiene su tamaño de letra
// (Hernán, 11/12/2026: «dependiendo del tamaño del plano, escoger el tipo de
// letra»): el que está elegido al escribirlo, y después se le puede cambiar.
//
// Los toques llegan más rápido de lo que se pinta la pantalla: lo que manda
// mientras se arrastra está en `s` (al día en cada toque), y el estado de React
// lo sigue.

const ESPERA_DEL_DOBLE_TOQUE = 450;
/** Un toque siempre tiembla un poco. Hasta correrse esta parte de lo que se perdona al tocar (unos 5 píxeles; con el dedo, unos 9), una forma no se mueve ni se estira. */
const TEMBLOR = 0.35;

/**
 * @param letra  el tamaño de letra con que se empieza (el último que se usó en este aparato)
 * @returns la sesión: lo que se ve (formas, elegida, trazando…) y lo que se puede hacer
 */
export default function useDibujo({ letra: letraInicial = 1 } = {}) {
  const [formas, setFormas] = useState([]);
  const [pasos, setPasos] = useState(0);
  const [elegida, setElegida] = useState(null);
  const [herramienta, setHerramienta] = useState("nube");
  const [color, setColor] = useState(COLORES[0].id);
  // El tamaño de la letra de lo que se escriba: cuántas veces la mediana.
  const [letra, setLetra] = useState(() => letraDe({ letra: letraInicial }));
  const [trazando, setTrazando] = useState(null);
  // El texto que se está escribiendo: { tipo, trazo, texto } de uno nuevo, o con `clave` si se corrige uno.
  const [escribiendo, setEscribiendo] = useState(null);
  const [goma, setGoma] = useState(null);
  const s = useRef({ formas: [], historia: [], iniciales: [], elegida: null, gesto: null, toque: null });

  const poner = fs => { s.current.formas = fs; setFormas(fs); };
  const elegir = clave => { s.current.elegida = clave; setElegida(clave); };
  const recordar = antes => { s.current.historia.push(antes); setPasos(s.current.historia.length); };

  /**
   * Empieza a dibujar: con las marcas guardadas que se pueden cambiar, o sin nada.
   * @param paraCorregir  se vino a corregir lo que ya estaba dibujado («Editar el dibujo»)
   */
  function empezar(guardadas = [], { paraCorregir = false } = {}) {
    const iniciales = guardadas.map(formaDe);
    s.current = { formas: iniciales, historia: [], iniciales, elegida: null, gesto: null, toque: null };
    setFormas(iniciales); setPasos(0); setElegida(null); setTrazando(null); setEscribiendo(null); setGoma(null);
    // Quien vino a corregir empieza eligiendo: lo primero que toca es la forma que quiere cambiar,
    // y no le queda una nube encima. Sin nada dibujado no hay qué elegir ni qué borrar: la nube.
    if (paraCorregir && iniciales.length) setHerramienta(ELEGIR);
    else if (!iniciales.length && (herramienta === ELEGIR || herramienta === GOMA)) setHerramienta("nube");
  }

  /** Vuelve a un dibujo que había quedado sin guardar (el que estaba anotado en el aparato): se sigue como dibujo nuevo. */
  function retomar(borrador = []) {
    s.current = { formas: borrador, historia: [], iniciales: [], elegida: null, gesto: null, toque: null };
    setFormas(borrador); setPasos(0); setElegida(null); setTrazando(null); setEscribiendo(null); setGoma(null);
  }

  function agregar(forma) {
    const st = s.current;
    recordar(st.formas);
    poner([...st.formas, conAncla({ clave: claveNueva(), ...forma })]);
  }

  function borrarEn(punto, medidas) {
    const st = s.current;
    const quedan = pasarLaGoma(st.formas, punto, medidas.alto, medidas.radio, medirEnPantalla);
    if (quedan !== st.formas) {
      poner(quedan);
      if (st.elegida && !quedan.some(f => f.clave === st.elegida)) elegir(null);
    }
    setGoma({ x: punto.x, y: punto.y });
  }

  /**
   * Se apoyó el lápiz, el dedo o el ratón en la hoja.
   * @param punto    de 0 a 1 sobre la hoja
   * @param medidas  { alto, tolerancia, manija, radio } en unidades de la capa: el alto de la hoja, cuánto se perdona al tocar una forma y al tocar uno de sus puntos, y el radio del borrador
   */
  function apoyar(punto, medidas) {
    const st = s.current;
    if (herramienta === ELEGIR) {
      const f = st.formas.find(x => x.clave === st.elegida) || null;
      const manija = f ? manijaTocada(f, punto, medidas.alto, medidas.manija ?? medidas.tolerancia * 1.2, medirEnPantalla) : null;
      if (manija) { st.gesto = { tipo: "estirar", clave: f.clave, manija, original: f, desde: punto, antes: st.formas }; return; }
      const tocada = marcaTocada(st.formas, punto, medidas.alto, medidas.tolerancia, medirEnPantalla);
      elegir(tocada?.clave || null);
      st.gesto = tocada ? { tipo: "mover", clave: tocada.clave, original: tocada, desde: punto, antes: st.formas } : null;
      return;
    }
    if (herramienta === GOMA) {
      st.gesto = { tipo: "goma", antes: st.formas };
      borrarEn(punto, medidas);
      return;
    }
    st.gesto = { tipo: "dibujar", puntos: [punto] };
    if (herramienta !== "texto") setTrazando({ tipo: herramienta, color, letra, trazo: [[punto.x, punto.y], [punto.x, punto.y]] });
  }

  function mover(punto, medidas) {
    const st = s.current, g = st.gesto;
    if (!g) return;
    if (g.tipo === "dibujar") {
      g.puntos = herramienta === "lapiz" ? [...g.puntos, punto] : [g.puntos[0], punto];
      if (herramienta !== "texto") setTrazando({ tipo: herramienta, color, letra, trazo: g.puntos.map(q => [q.x, q.y]) });
      return;
    }
    if (g.tipo === "goma") { borrarEn(punto, medidas); return; }
    if (!g.arranco) {
      if (Math.hypot((punto.x - g.desde.x) * ANCHO_DE_LA_CAPA, (punto.y - g.desde.y) * medidas.alto) < medidas.tolerancia * TEMBLOR) return;
      g.arranco = true;
    }
    const nueva = g.tipo === "mover"
      ? moverForma(g.original, punto.x - g.desde.x, punto.y - g.desde.y)
      : estirarForma(g.original, g.manija, punto, medidas.alto, medirEnPantalla);
    poner(g.antes.map(f => (f.clave === g.clave ? nueva : f)));
  }

  function soltar(medidas) {
    const st = s.current, g = st.gesto;
    st.gesto = null;
    setTrazando(null); setGoma(null);
    if (!g) return;
    if (g.tipo === "dibujar") {
      if (herramienta === "texto") {
        const tr = trazoParaGuardar("texto", g.puntos);
        if (tr) setEscribiendo({ tipo: "texto", trazo: tr, texto: "" });
        return;
      }
      if (herramienta === "cuadro") {
        // Arrastrando se le da el tamaño; con un toque sale de un tamaño cómodo para esa letra.
        setEscribiendo({ tipo: "cuadro", trazo: trazoParaGuardar("cuadro", g.puntos) || cuadroPorDefecto(g.puntos[0], medidas.alto, { letra }), texto: "" });
        return;
      }
      const tr = trazoParaGuardar(herramienta, g.puntos);
      if (tr) agregar({ tipo: herramienta, trazo: tr, color });
      return;
    }
    if (g.tipo === "goma") { if (st.formas !== g.antes) recordar(g.antes); return; }
    const ahora = st.formas.find(f => f.clave === g.clave);
    if (ahora && JSON.stringify(ahora.trazo) !== JSON.stringify(g.original.trazo)) { recordar(g.antes); st.toque = null; return; }
    if (st.formas !== g.antes) poner(g.antes);
    // No se movió: fue un toque. Dos toques seguidos sobre un texto lo abren para corregirlo.
    const t = Date.now();
    const doble = g.tipo === "mover" && st.toque?.clave === g.clave && t - st.toque.t < ESPERA_DEL_DOBLE_TOQUE;
    st.toque = doble ? null : { clave: g.clave, t };
    if (doble && (g.original.tipo === "texto" || g.original.tipo === "cuadro")) setEscribiendo({ clave: g.clave, tipo: g.original.tipo, trazo: g.original.trazo, texto: g.original.texto || "" });
  }

  /** Se cortó el gesto (un segundo dedo, el navegador): queda como estaba antes de empezarlo. */
  function cancelarGesto() {
    const st = s.current, g = st.gesto;
    st.gesto = null;
    setTrazando(null); setGoma(null);
    if (g?.antes && st.formas !== g.antes) poner(g.antes);
  }

  function deshacer() {
    const st = s.current;
    if (!st.historia.length) return;
    const antes = st.historia.pop();
    setPasos(st.historia.length);
    poner(antes);
    if (st.elegida && !antes.some(f => f.clave === st.elegida)) elegir(null);
  }

  /** El color para lo que se dibuje; y, si hay una forma elegida, se lo cambia. */
  function ponerColor(c) {
    setColor(c);
    const st = s.current;
    const f = herramienta === ELEGIR ? st.formas.find(x => x.clave === st.elegida) : null;
    if (!f || f.color === c) return;
    recordar(st.formas);
    poner(st.formas.map(x => (x.clave === f.clave ? { ...x, color: c } : x)));
  }

  /** El tamaño de la letra para lo que se escriba; y, si hay un texto o un cuadro de texto elegido, se lo cambia. */
  function ponerLetra(n) {
    const nueva = letraDe({ letra: n });
    setLetra(nueva);
    const st = s.current;
    const f = herramienta === ELEGIR ? st.formas.find(x => x.clave === st.elegida) : null;
    if (!f || !llevaLetra(f) || letraDe(f) === nueva) return;
    recordar(st.formas);
    poner(st.formas.map(x => (x.clave === f.clave ? { ...x, letra: nueva } : x)));
  }

  function borrarElegida() {
    const st = s.current;
    if (!st.elegida || !st.formas.some(f => f.clave === st.elegida)) return;
    recordar(st.formas);
    poner(st.formas.filter(f => f.clave !== st.elegida));
    elegir(null);
  }

  /** Abre lo escrito de la forma elegida (un texto o un cuadro de texto) para corregirlo. */
  function corregirTexto() {
    const f = s.current.formas.find(x => x.clave === s.current.elegida);
    if (f && (f.tipo === "texto" || f.tipo === "cuadro")) setEscribiendo({ clave: f.clave, tipo: f.tipo, trazo: f.trazo, texto: f.texto || "" });
  }

  /** Lo escrito: un texto o un cuadro nuevo, o la corrección de uno que ya estaba. Vacío, no cambia nada. */
  function escribir(texto) {
    const e = escribiendo;
    setEscribiendo(null);
    if (!e) return;
    const limpio = e.tipo === "texto" ? String(texto ?? "").replace(/\s+/g, " ") : String(texto ?? "").replace(/\r/g, "");
    const dicho = limpio.trim().slice(0, LARGO_DEL_TEXTO[e.tipo] || 500);
    if (!dicho) return;
    const st = s.current;
    // Lo nuevo sale con la letra que está elegida en la barra.
    if (!e.clave) { agregar({ tipo: e.tipo, trazo: e.trazo, color, texto: dicho, letra }); return; }
    const f = st.formas.find(x => x.clave === e.clave);
    if (!f || f.texto === dicho) return;
    recordar(st.formas);
    poner(st.formas.map(x => (x.clave === e.clave ? { ...x, texto: dicho } : x)));
  }

  function elegirHerramienta(h) {
    setHerramienta(h);
    if (h !== ELEGIR) elegir(null);
  }

  const formaElegida = formas.find(f => f.clave === elegida) || null;
  return {
    formas, pasos, elegida, herramienta, color, trazando, escribiendo, goma,
    formaElegida,
    /** El tamaño de letra que se ve elegido: el del texto elegido o, si no hay, el de lo próximo que se escriba. */
    letra: llevaLetra(formaElegida) ? letraDe(formaElegida) : letra,
    /** ¿Se está por escribir, o hay algo escrito elegido? Ahí se ofrece el tamaño de la letra. */
    conLetra: herramienta === "texto" || herramienta === "cuadro" || (herramienta === ELEGIR && llevaLetra(formaElegida)),
    /** Las guardadas con las que se empezó: mientras se dibuja, se ven desde acá y no desde lo guardado. */
    iniciales: s.current.iniciales,
    cambio: hayCambios(s.current.iniciales, formas),
    enGesto: () => !!s.current.gesto,
    empezar, retomar, apoyar, mover, soltar, cancelarGesto, deshacer, ponerColor, ponerLetra, borrarElegida, corregirTexto, escribir,
    noEscribir: () => setEscribiendo(null), soltarForma: () => elegir(null), elegirHerramienta,
  };
}
