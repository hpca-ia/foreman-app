import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { zoomEntre, desplazamientoAl, factorDeLaRueda, pedazoVisible, esToque, puntoEn, puntoDentro } from "../../observaciones/planos/marcas";
import { UMBRAL_DEL_ARRASTRE, empezarPellizco, pellizcoA, velocidadAlSoltar, deslizar } from "../../observaciones/planos/gestos";

// LA HOJA DE UN PLANO EN LA PANTALLA: acercarla, alejarla, moverla y tocarla.
//
// Es lo mismo que hace el visor de Observaciones, con sus mismas cuentas
// (`marcas.js` y `gestos.js`: no se copian, se llaman): sobre el plano el
// navegador no mueve ni acerca nada (`touch-action: none`), lo hace esta
// pantalla, igual en el iPad, en el teléfono y en la computadora.
//
//   · Un dedo —o el mouse, arrastrando— mueve el plano; soltado con impulso,
//     sigue un poco y frena solo.
//   · Dos dedos lo acercan, lo alejan y lo mueven. La rueda del mouse acerca y
//     aleja hacia donde está el puntero.
//   · UN TOQUE ES UN TOQUE: lo que se movió menos de 8 píxeles. Qué hace el
//     toque lo decide quien usa la hoja (`alTocar`).
//   · AGARRAR: si al apoyar el dedo hay algo de dónde agarrar (`alAgarrar`
//     contesta que sí: una punta de la forma elegida), ese dedo la mueve a ella
//     y no al plano (`alArrastrar`, `alSoltar`).
//   · Con zoom, se vuelve a dibujar nítido solo el pedazo que se ve.

/** Lo que dura como mucho un toque, en milisegundos. Con el mouse se apunta antes de apretar, y se le da más. */
const LO_QUE_DURA_UN_TOQUE = { mouse: 4000, touch: 800, pen: 800 };

/**
 * @param plano      lo que devuelve `abrirPlano` (o null mientras se abre)
 * @param dibujo     la hoja dibujada: { src, ancho, alto, hoja }
 * @param hoja       el número de hoja que se está viendo
 * @param alTocar    (punto | null, { tipo }) => void — un toque sobre la hoja; `punto` es { x, y } de 0 a 1, o null si cayó afuera
 * @param alAgarrar  (punto, tipo) => boolean — al apoyar: ¿hay algo de dónde agarrar ahí?
 * @param alArrastrar (punto, tipo) => void — lo agarrado se mueve
 * @param alSoltar   (punto | null, tipo, { cancelado }) => void — se soltó; null si no se llegó a mover, o si se canceló
 */
export function useHoja({ plano, dibujo, hoja, alTocar, alAgarrar, alArrastrar, alSoltar: alSoltarLoAgarrado }) {
  const marco = useRef(null);
  const lienzo = useRef(null);
  const lienzoNitido = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [nitida, setNitida] = useState(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [seMueve, setSeMueve] = useState(false);
  const [ancho, setAncho] = useState(0);

  const zoomRef = useRef(1);
  const zoomPintado = useRef(1);
  const scrollPendiente = useRef(null);
  const punteros = useRef(new Map());
  const arrastre = useRef(null);
  const agarrado = useRef(null);
  const gesto = useRef({ pellizco: null, huboPellizco: false });
  const frenarImpulso = useRef(null);
  const programado = useRef(null);
  const hojaRef = useRef(hoja);
  hojaRef.current = hoja;
  // Lo que hace cada gesto se lee al momento: quien usa la hoja lo cambia en cada pintada.
  const manos = useRef({});
  manos.current = { alTocar, alAgarrar, alArrastrar, alSoltarLoAgarrado };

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
  // Otra hoja: lo nítido de la anterior no es de esta.
  useEffect(() => { setNitida(null); }, [dibujo]);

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
  const ajustar = useCallback(() => {
    scrollPendiente.current = null; zoomRef.current = 1; setZoom(1);
    if (marco.current) { marco.current.scrollLeft = 0; marco.current.scrollTop = 0; }
  }, []);
  /** Lleva un punto de la hoja (de 0 a 1) al medio de lo que se ve, sin cambiar el zoom. */
  function centrarEn(x, y) {
    const m = marco.current, l = lienzo.current;
    if (!m || !l) return;
    frenar();
    desplazarA(Math.max(0, l.offsetLeft + x * l.clientWidth - m.clientWidth / 2), Math.max(0, l.offsetTop + y * l.clientHeight - m.clientHeight / 2));
  }

  // ── El mouse: la rueda acerca y aleja hacia donde está el puntero ──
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
  // Safari avisa del pellizco con eventos propios. En el iPad es el de los dedos, que ya se atiende más abajo:
  // mientras haya dedos sobre el plano acá no se hace nada, para no acercar dos veces.
  const alPellizcar = useRef(null);
  alPellizcar.current = (valor, e) => {
    if ([...punteros.current.values()].some(p => p.tipo !== "mouse")) return;
    acercar(valor, Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? { x: e.clientX, y: e.clientY } : undefined);
  };
  const alQuedarSinDedos = useRef(null);
  // El marco aparece cuando la hoja ya se dibujó: los avisos del navegador se enganchan recién ahí.
  const hayHoja = !!dibujo;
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
    // Alcanza con `touch-action: none`; frenar acá el movimiento cubre al navegador que no le haga caso.
    const conPunteros = typeof window.PointerEvent !== "undefined";
    const alDeslizar = ev => { if (conPunteros && ev.cancelable) ev.preventDefault(); };
    // Si ya no hay ningún dedo en la pantalla, acá tampoco queda ninguno apoyado, aunque de alguno no hayan avisado.
    let abierto = true;
    const alLevantar = ev => {
      if (ev.touches?.length) return;
      const estaban = [...punteros.current].filter(([, p]) => p.tipo !== "mouse").map(([id]) => id);
      if (estaban.length) setTimeout(() => { if (abierto) alQuedarSinDedos.current?.(estaban); }, 80);
    };
    m.addEventListener("touchmove", alDeslizar, { passive: false });
    m.addEventListener("touchend", alLevantar); m.addEventListener("touchcancel", alLevantar);
    return () => {
      abierto = false;
      m.removeEventListener("wheel", rueda);
      m.removeEventListener("gesturestart", empieza); m.removeEventListener("gesturechange", sigue);
      m.removeEventListener("touchmove", alDeslizar);
      m.removeEventListener("touchend", alLevantar); m.removeEventListener("touchcancel", alLevantar);
    };
  }, [hayHoja]);

  // Cuánto mide la hoja en la pantalla, y si hay adónde moverla: se mide cada vez que cambia su tamaño o el de su lugar.
  useEffect(() => {
    const m = marco.current, l = lienzo.current;
    if (!m || !l) { setSeMueve(false); setAncho(0); return undefined; }
    const medir = () => {
      setSeMueve(m.scrollWidth > m.clientWidth + 1 || m.scrollHeight > m.clientHeight + 1);
      setAncho(l.getBoundingClientRect().width || 0);
    };
    medir();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", medir);
      return () => window.removeEventListener("resize", medir);
    }
    const ojo = new ResizeObserver(medir);
    ojo.observe(m); ojo.observe(l);
    return () => ojo.disconnect();
  }, [dibujo]);

  // ── Los dedos y el mouse sobre el plano ──
  /** Los dedos apoyados que mueven el plano: todos, menos el que está agarrando algo. */
  const dedos = () => [...punteros.current].filter(([id, p]) => p.tipo !== "mouse" && agarrado.current?.pointerId !== id);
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
  // El plano soltado con impulso sigue un poco y frena solo. Cualquier toque lo frena.
  function frenar() { const f = frenarImpulso.current; frenarImpulso.current = null; return !!f?.(); }
  function impulsar(v) {
    const m = marco.current, z = zoomRef.current;
    if (v && m) frenarImpulso.current = deslizar(m, v, { sigue: () => marco.current === m && zoomRef.current === z });
  }
  useEffect(() => () => { frenarImpulso.current?.(); }, []);

  /** Deja de arrastrar el plano. @returns si se llegó a mover */
  function soltarArrastre(pointerId) {
    const a = arrastre.current;
    if (!a || a.pointerId !== pointerId) return false;
    arrastre.current = null;
    if (a.corrio && !a.deDedo) setArrastrando(false);
    return a.corrio;
  }
  /** Suelta lo agarrado. Con `punto`, queda ahí; con `undefined` (otro dedo, un aviso de cancelado), vuelve a donde estaba. */
  function soltarLoAgarrado(punto, tipo) {
    const ag = agarrado.current;
    if (!ag) return;
    agarrado.current = null;
    manos.current.alSoltarLoAgarrado?.(ag.movio && punto ? punto : null, tipo, { cancelado: punto === undefined });
  }

  function alApoyar(e) {
    const tipo = e.pointerType;
    const delMedio = tipo === "mouse" && e.button === 1;
    // El botón del medio no prende la brújula de desplazamiento del navegador: mueve el plano.
    if (delMedio) e.preventDefault();
    // Si el plano venía deslizándose solo, este toque lo frena: no marca ni elige.
    const freno = frenar();
    if (!punteros.current.size) gesto.current = { pellizco: null, huboPellizco: false };
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: Date.now(), tipo, freno });
    const solo = punteros.current.size === 1;
    const principal = tipo !== "mouse" || e.button === 0 || e.button == null;
    // ¿Hay algo de dónde agarrar justo ahí? Entonces este dedo lo mueve a eso, y no al plano.
    if (solo && principal && !freno) {
      const punto = puntoEn(lienzo.current?.getBoundingClientRect(), e.clientX, e.clientY);
      if (punto && manos.current.alAgarrar?.(punto, tipo)) {
        agarrado.current = { pointerId: e.pointerId, movio: false };
        try { e.currentTarget?.setPointerCapture?.(e.pointerId); } catch { /* el navegador no lo deja: sigue igual */ }
        return;
      }
    }
    if (tipo === "mouse") {
      if (delMedio || principal) {
        const m = marco.current;
        arrastre.current = { pointerId: e.pointerId, deDedo: false, x0: e.clientX, y0: e.clientY, left: m?.scrollLeft || 0, top: m?.scrollTop || 0, corrio: false };
      }
      return;
    }
    // Un segundo dedo mientras se movía una punta: era para mover el plano. La punta vuelve a donde estaba.
    if (agarrado.current) soltarLoAgarrado(undefined, tipo);
    anclarLosDedos();
  }
  function alMover(e) {
    const p = punteros.current.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    const ag = agarrado.current;
    if (ag && ag.pointerId === e.pointerId) {
      if (!ag.movio && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 3) return;
      ag.movio = true;
      const punto = puntoDentro(lienzo.current?.getBoundingClientRect(), e.clientX, e.clientY);
      if (punto) manos.current.alArrastrar?.(punto, p.tipo);
      return;
    }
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
    if (agarrado.current?.pointerId === e.pointerId) {
      soltarLoAgarrado(puntoDentro(lienzo.current?.getBoundingClientRect(), e.clientX, e.clientY), p?.tipo);
      return;
    }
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
    if (!esToque({ x: p.x0, y: p.y0, t: p.t0 }, { x: e.clientX, y: e.clientY, t: Date.now() }, LO_QUE_DURA_UN_TOQUE[p.tipo] || 800)) return;
    manos.current.alTocar?.(puntoEn(lienzo.current?.getBoundingClientRect(), e.clientX, e.clientY), { tipo: p.tipo });
  }
  function alCancelar(e) {
    const p = punteros.current.get(e.pointerId);
    punteros.current.delete(e.pointerId);
    if (agarrado.current?.pointerId === e.pointerId) soltarLoAgarrado(undefined, p?.tipo);
    soltarArrastre(e.pointerId);
    if (p && p.tipo !== "mouse") anclarLosDedos();
  }
  // Ya no había ningún dedo en la pantalla: si de alguno de los que estaban no avisaron que se levantó, no queda
  // apoyado de mentira (el próximo toque se tomaría por un segundo dedo).
  alQuedarSinDedos.current = estaban => {
    const colgados = estaban.filter(id => punteros.current.has(id));
    if (!colgados.length) return;
    for (const id of colgados) {
      punteros.current.delete(id);
      if (agarrado.current?.pointerId === id) soltarLoAgarrado(undefined, "touch");
      soltarArrastre(id);
    }
    anclarLosDedos();
  };

  return {
    marco, lienzo, lienzoNitido, zoom, nitida, arrastrando, seMueve, ancho,
    acercar: (factor, centro) => acercar(zoomRef.current * factor, centro),
    ajustar, centrarEn,
    /** Lo que va en el marco del plano. */
    delMarco: { onPointerDown: alApoyar, onPointerMove: alMover, onPointerUp: alSoltar, onPointerCancel: alCancelar, onScroll: pedirAfinar },
  };
}
