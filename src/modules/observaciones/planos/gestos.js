import { zoomEntre, desplazamientoAl } from "./marcas.js";

// LOS DEDOS SOBRE EL PLANO.
//
// Hernán, 10/12/2026, al probarlo en el iPad: «el pinch in out no funciona,
// tampoco el mover con el dedo». Eran dos cosas.
// - Fuera del dibujo, el plano dejaba que el navegador lo desplazara con el
//   dedo (`touch-action: pan-x pan-y`). Con eso, apenas los dedos se mueven el
//   navegador se queda con el gesto y a la pantalla le avisa que se canceló:
//   el pellizco no llegaba nunca. Y con la hoja entera a la vista no había
//   adónde desplazarla, así que el dedo tampoco la movía.
// - Dibujando con el dedo, el pellizco se contaba de a un movimiento por vez
//   contra un zoom redondeado a centésimas: cada movimiento era más chico que
//   el redondeo, y se perdía entero.
//
// Ahora sobre el plano el navegador no mueve ni acerca nada (`touch-action:
// none`): lo hace esta pantalla, igual en el iPad, en el teléfono y en la
// computadora. Un dedo mueve el plano; dos dedos lo acercan, lo alejan y lo
// mueven a la vez; y soltado con impulso sigue un poco y frena solo, como
// cualquier pantalla del iPad. Todo se cuenta desde donde empezó el gesto, no
// de a un movimiento: ningún redondeo se acumula ni se pierde.

/** Cuánto hay que moverse para que sea arrastrar y no un toque, en píxeles. Lo mismo que perdona `esToque`. */
export const UMBRAL_DEL_ARRASTRE = 8;

const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * DOS DEDOS, AL APOYARLOS: de dónde se parte.
 * @param a, b   los dos dedos, { x, y } en la pantalla
 * @param zoom   el zoom en ese momento
 * @param marco  { left, top }: dónde está el marco del plano en la pantalla
 */
export function empezarPellizco(a, b, { zoom = 1, scrollLeft = 0, scrollTop = 0, marco = null } = {}) {
  return {
    d0: distancia(a, b) || 1,
    z0: Number(zoom) || 1,
    left: Number(scrollLeft) || 0,
    top: Number(scrollTop) || 0,
    cx: (a.x + b.x) / 2 - (marco?.left || 0),
    cy: (a.y + b.y) / 2 - (marco?.top || 0),
  };
}

/**
 * DOS DEDOS, AHORA: el zoom y el desplazamiento que le tocan al plano. El punto
 * de la hoja que estaba entre los dos dedos al apoyarlos sigue entre los dos; y
 * el zoom cambia lo que cambió la distancia entre ellos.
 * @param inicio  lo que dio `empezarPellizco`
 * @returns { zoom, left, top }
 */
export function pellizcoA(inicio, a, b, marco = null) {
  const d = distancia(a, b);
  const zoom = zoomEntre(d > 0 ? inicio.z0 * d / inicio.d0 : inicio.z0);
  const ax = (a.x + b.x) / 2 - (marco?.left || 0), ay = (a.y + b.y) / 2 - (marco?.top || 0);
  return { zoom, ...desplazamientoAl({ viejo: inicio.z0, nuevo: zoom, scrollLeft: inicio.left, scrollTop: inicio.top, cx: inicio.cx, cy: inicio.cy, ax, ay }) };
}

// ── El impulso ──
/** Qué parte de la velocidad queda después de cada milisegundo. Soltado a 1000 píxeles por segundo, recorre unos 250. */
const ROCE = 0.996;
/** Más despacio que esto (píxeles por milisegundo), el plano ya está quieto. */
const QUIETO = 0.02;
/** Soltado más despacio que esto no hay impulso: se lo dejó donde se quería. */
const MINIMA = 0.3;
/** Por rápido que se lo suelte, no sale más rápido que esto. */
const TOPE = 4;
/** Se mira solo el último instante del movimiento (ms): lo de antes ya no dice hacia dónde iba. */
const VENTANA = 100;

/**
 * CON QUÉ VELOCIDAD SE SOLTÓ EL PLANO, en píxeles por milisegundo. null si se lo
 * soltó quieto o casi: el dedo que se detiene antes de levantarse lo deja donde
 * está, y un movimiento de un instante (el dedo que resbala al levantarse) no
 * alcanza para saber hacia dónde iba.
 * @param muestras  [{ t, x, y }] por dónde pasó el dedo, en orden
 * @param ahora     cuándo se levantó, en el mismo reloj que `t`
 */
export function velocidadAlSoltar(muestras = [], ahora = 0) {
  const ultimas = (Array.isArray(muestras) ? muestras : []).filter(m => m && ahora - m.t <= VENTANA && ahora >= m.t);
  if (ultimas.length < 3) return null;
  const a = ultimas[0], b = ultimas[ultimas.length - 1];
  const dt = b.t - a.t;
  if (dt < 30 || ahora - b.t > 50) return null;
  let vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
  const v = Math.hypot(vx, vy);
  if (!(v >= MINIMA)) return null;
  if (v > TOPE) { vx *= TOPE / v; vy *= TOPE / v; }
  return { vx, vy };
}

/**
 * UN PASO DEL IMPULSO: cuánto se corre el plano en `dt` milisegundos y con qué
 * velocidad sigue. Frena de a poco, lo mismo con cualquier ritmo de pantalla.
 */
export function pasoDelImpulso({ vx = 0, vy = 0 } = {}, dt = 16) {
  const queda = ROCE ** dt;
  const recorre = (queda - 1) / Math.log(ROCE);
  return { dx: vx * recorre, dy: vy * recorre, vx: vx * queda, vy: vy * queda };
}

/**
 * EL PLANO SIGUE SOLO, con la velocidad con que se lo soltó, hasta frenar o
 * llegar a un borde. Si mientras tanto otra cosa lo mueve (un botón, la rueda,
 * «ver en el plano»), se termina ahí: no pelea.
 * @param m       lo que se desplaza: su `scrollLeft` y su `scrollTop`
 * @param v       { vx, vy } hacia donde iba el dedo, en píxeles por milisegundo
 * @param sigue   () => boolean: cuando dice que no, se termina (cambió el zoom, se cerró el plano)
 * @returns       una función que lo frena, y dice si todavía se estaba moviendo
 */
export function deslizar(m, v, { sigue = () => true, pedir = f => requestAnimationFrame(f),
  soltar = id => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : clearTimeout(id)) } = {}) {
  if (!m || !v) return () => false;
  let vel = { vx: Number(v.vx) || 0, vy: Number(v.vy) || 0 };
  // `vivo` lo frena aunque el cuadro ya pedido no se pueda cancelar.
  let antes = null, cuadro = null, vivo = true;
  // Con decimales: el navegador redondea el desplazamiento, y de a menos de un píxel no avanzaría nunca.
  const pos = { left: m.scrollLeft, top: m.scrollTop };
  let puesto = { ...pos };
  const paso = cuando => {
    cuadro = null;
    if (!vivo) return;
    if (!sigue() || Math.abs(m.scrollLeft - puesto.left) > 1 || Math.abs(m.scrollTop - puesto.top) > 1) { vivo = false; return; }
    const ahora = Number.isFinite(cuando) ? cuando : Date.now();
    const dt = antes == null ? 16 : Math.max(1, Math.min(50, ahora - antes));
    antes = ahora;
    const p = pasoDelImpulso(vel, dt);
    pos.left -= p.dx; pos.top -= p.dy;
    m.scrollLeft = pos.left; m.scrollTop = pos.top;
    puesto = { left: m.scrollLeft, top: m.scrollTop };
    // Contra un borde no sigue empujando.
    const topoX = Math.abs(puesto.left - pos.left) > 1, topoY = Math.abs(puesto.top - pos.top) > 1;
    if (topoX) pos.left = puesto.left;
    if (topoY) pos.top = puesto.top;
    vel = { vx: topoX ? 0 : p.vx, vy: topoY ? 0 : p.vy };
    if (Math.hypot(vel.vx, vel.vy) < QUIETO) { vivo = false; return; }
    cuadro = pedir(paso);
  };
  cuadro = pedir(paso);
  return () => {
    if (!vivo) return false;
    vivo = false;
    if (cuadro != null) soltar(cuadro);
    cuadro = null;
    return true;
  };
}
