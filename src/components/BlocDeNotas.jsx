import { useEffect, useRef, useState } from "react";
import { dentroDeLaPantalla } from "../modules/presupuestos/calculadora";
import { proyectoALaVista } from "../lib/proyectoALaVista.js";
import { leerNota, guardarNota, hojasConNotas } from "../lib/notasPersonales";
import { GENERAL, MAXIMO, hojaAlAbrir, hojasDelBloc, claveDelBorrador, claveDeLaUltimaHoja, alRecuperarBorrador, estadoEnPalabras } from "../lib/blocDeNotas.js";

// EL BLOC DE NOTAS, FLOTANDO, EN TODO FOREMAN.
//
// Hernán, 3/12/2026: «También quiero un block de notas»; y a qué notas: «hay
// veces que se toma notas por proyecto, otras generales».
//
// Un ícono al lado del de la calculadora, siempre a la vista. Abre una
// ventanita que se arrastra de su título. Arriba se elige la hoja: la general
// o la de un proyecto. Si la persona está parada en un proyecto, se abre en la
// de ese proyecto.
//
// SON PRIVADAS: cada persona ve solo las suyas (lo cuida la base, migración
// 210). Y SE GUARDAN SOLAS, con el estado al lado: no hay botón de guardar.
//
// EN EL IPAD Y EL TELÉFONO SE ABRE ARRIBA, no abajo: el teclado de la pantalla
// tapa la mitad de abajo, que es justo donde estaría (está en tokens.css).
//
// NUNCA SE PIERDE LO ESCRITO. Cada letra queda también en este equipo hasta
// que la base confirma. Si se corta la señal —en obra pasa— se sigue
// escribiendo, y se guarda sola cuando vuelve. Si mientras tanto la misma hoja
// cambió desde otro equipo, quedan las dos cosas a la vista.

const ESPERA = 900;        // sin escribir, antes de guardar
const REINTENTO = 6000;    // después de un guardado que falló; se va duplicando
const INTENTOS = 6;        // y después espera a que la persona vuelva a escribir o a abrir
const NO_SE_SABE = "?";    // la base todavía no dijo qué hay en esta hoja

const leerLocal = clave => { try { return JSON.parse(localStorage.getItem(clave) || "null"); } catch { return null; } };
const ponerLocal = (clave, valor) => {
  try { if (valor == null) localStorage.removeItem(clave); else localStorage.setItem(clave, JSON.stringify(valor)); }
  catch { /* sin lugar o en modo privado: se sigue, sin la copia de este equipo */ }
};

export default function BlocDeNotas({ usuario, proyectos = [] }) {
  const quien = usuario?.id;
  const [abierto, setAbierto] = useState(false);
  const [hoja, setHoja] = useState(GENERAL);
  const [texto, setTexto] = useState("");
  const [estado, setEstado] = useState("abriendo");
  const [cuando, setCuando] = useState(null);
  const [conNotas, setConNotas] = useState([]);
  // Cuánto se lo corrió de su rincón, arrastrándolo.
  const [corrida, setCorrida] = useState({ x: 0, y: 0 });
  const caja = useRef(null), agarre = useRef(null), campo = useRef(null);
  // Lo que está en juego ahora, para los relojes y los avisos del navegador:
  // la hoja, lo que se ve, lo último que la base confirmó y de cuándo es.
  const vivo = useRef({ hoja: GENERAL, texto: "", guardado: null, base: NO_SE_SABE, cargada: false, abierta: false,
    cola: Promise.resolve(), reloj: null, reintento: null, intentos: 0, montado: true });

  // UN PASO: lo que haga falta para que la base y la pantalla digan lo mismo.
  // Primero leer la hoja, si todavía no se sabe qué tiene; después guardar, si
  // hay algo distinto. Van de a uno, en fila: así una hoja nunca se guarda
  // encima de otra ni dos guardados se cruzan.
  const paso = async () => {
    const v = vivo.current;
    if (!v.montado || quien == null) return;
    const h = v.hoja, clave = claveDelBorrador(quien, h);
    if (!v.cargada) {
      const r = await leerNota(quien, h);
      if (!v.montado) return;
      if (r.error) {
        // Sin poder leer se puede escribir igual: queda en este equipo.
        if (!v.texto) { const b = leerLocal(clave); if (b?.texto) { v.texto = b.texto; setTexto(b.texto); } }
        setEstado("sin-guardar"); reintentarLuego(); return;
      }
      const m = alRecuperarBorrador({ borrador: leerLocal(clave), enLaBase: r });
      v.guardado = r.texto; v.base = r.cuando; v.cargada = true;
      v.texto = m.texto; setTexto(m.texto); setCuando(r.cuando);
      if (!m.sinGuardar) { ponerLocal(clave, null); v.intentos = 0; setEstado("guardado"); return; }
    }
    if (v.texto === v.guardado) { v.intentos = 0; setEstado("guardado"); return; }
    const t = v.texto;
    setEstado("guardando");
    const r = await guardarNota(quien, h, t);
    if (!v.montado) return;
    if (r.error) { setEstado("sin-guardar"); reintentarLuego(); return; }
    v.guardado = t; v.base = r.cuando; v.intentos = 0; setCuando(r.cuando);
    if (h !== GENERAL) setConNotas(l => (t ? (l.includes(h) ? l : [...l, h]) : l.filter(x => x !== h)));
    if (v.texto === t) { ponerLocal(clave, null); setEstado("guardado"); }
    else { ponerLocal(clave, { texto: v.texto, base: r.cuando }); setEstado("escribiendo"); programar(); }
  };
  const enFila = fn => { const v = vivo.current; v.cola = v.cola.then(fn).catch(() => {}); return v.cola; };
  const guardarYa = () => { const v = vivo.current; clearTimeout(v.reloj); v.reloj = null; return enFila(paso); };
  const programar = () => { const v = vivo.current; clearTimeout(v.reloj); v.reloj = setTimeout(guardarYa, ESPERA); };
  // Cada vez más espaciado, y no para siempre: un guardado que falla por algo
  // que no es la señal no tiene que repetirse cada seis segundos todo el día.
  const reintentarLuego = () => {
    const v = vivo.current;
    clearTimeout(v.reintento);
    if (v.intentos >= INTENTOS) return;
    v.reintento = setTimeout(() => enFila(paso), REINTENTO * 2 ** v.intentos);
    v.intentos += 1;
  };

  // Cambiar de hoja: primero queda guardada la que se deja, después se abre la otra.
  const irALaHoja = h => {
    const v = vivo.current;
    clearTimeout(v.reloj); v.reloj = null;
    return enFila(async () => {
      if (v.hoja !== h || !v.cargada) {
        if (v.cargada) await paso();
        clearTimeout(v.reintento); v.intentos = 0;
        v.hoja = h; v.texto = ""; v.guardado = null; v.base = NO_SE_SABE; v.cargada = false;
        setHoja(h); setTexto(""); setCuando(null); setEstado("abriendo");
        ponerLocal(claveDeLaUltimaHoja(quien), h);
      } else if (v.texto === v.guardado) {
        // La misma hoja, sin nada a medias: se vuelve a leer, por si se escribió desde otro equipo.
        v.cargada = false;
      }
      await paso();
    });
  };

  const abrir = () => {
    setAbierto(true); vivo.current.abierta = true;
    irALaHoja(hojaAlAbrir({ aLaVista: proyectoALaVista(), ultima: leerLocal(claveDeLaUltimaHoja(quien)), proyectos }));
    hojasConNotas(quien).then(l => { if (vivo.current.montado) setConNotas(l); });
  };
  const cerrar = () => { guardarYa(); setAbierto(false); vivo.current.abierta = false; };
  const escribir = e => {
    const v = vivo.current, t = e.target.value.slice(0, MAXIMO);
    v.texto = t; v.intentos = 0; setTexto(t);
    ponerLocal(claveDelBorrador(quien, v.hoja), { texto: t, base: v.base });
    setEstado(antes => (antes === "sin-guardar" ? antes : "escribiendo"));
    programar();
  };

  // Al esconder la pestaña o volver la señal: guardar lo que haya, sin esperar.
  useEffect(() => {
    const v = vivo.current;
    v.montado = true;
    const yaMismo = () => { if (v.texto !== v.guardado || !v.cargada) guardarYa(); };
    const alEsconder = () => { if (document.visibilityState === "hidden") yaMismo(); };
    const alVolverLaSenal = () => { v.intentos = 0; if (v.abierta || v.texto !== v.guardado) yaMismo(); };
    document.addEventListener("visibilitychange", alEsconder);
    window.addEventListener("pagehide", yaMismo);
    window.addEventListener("online", alVolverLaSenal);
    return () => {
      document.removeEventListener("visibilitychange", alEsconder);
      window.removeEventListener("pagehide", yaMismo);
      window.removeEventListener("online", alVolverLaSenal);
      clearTimeout(v.reloj); clearTimeout(v.reintento);
      // Al salir, un último intento; lo que no llegue quedó en este equipo.
      if (v.cargada && v.texto !== v.guardado) guardarNota(quien, v.hoja, v.texto);
      v.montado = false;
    };
    // eslint-disable-next-line
  }, [quien]);

  // Al girar el iPad o achicar la ventana vuelve a su rincón: corrido como
  // estaba podría quedar afuera, y de ahí no se lo puede volver a agarrar.
  useEffect(() => {
    const volver = () => setCorrida({ x: 0, y: 0 });
    window.addEventListener("resize", volver);
    return () => window.removeEventListener("resize", volver);
  }, []);
  // En la Mac se puede escribir apenas termina de abrir la hoja.
  useEffect(() => { if (abierto && estado === "guardado") campo.current?.focus({ preventScroll: true }); }, [abierto, hoja, estado === "abriendo"]); // eslint-disable-line

  const alAgarrar = e => {
    if (e.target.closest("button, select") || (e.button != null && e.button !== 0)) return;
    const r = caja.current.getBoundingClientRect();
    agarre.current = { x: e.clientX, y: e.clientY, corrida, caja: { left: r.left, top: r.top, width: r.width, height: r.height } };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const alMover = e => {
    const a = agarre.current;
    if (!a) return;
    setCorrida(dentroDeLaPantalla(a.caja, a.corrida, { x: e.clientX - a.x, y: e.clientY - a.y }, { ancho: window.innerWidth, alto: window.innerHeight }));
  };
  const alSoltar = () => { agarre.current = null; };

  if (quien == null) return null;

  if (!abierto) {
    return (
      <button className="bloc-flotante bloc-abrir" onClick={abrir} title="Bloc de notas" aria-label="Abrir el bloc de notas"
        style={{ position: "fixed", zIndex: 310, width: 46, height: 46, borderRadius: 23, background: "#fff", border: "1.5px solid var(--brand)", color: "var(--brand)",
          cursor: "pointer", boxShadow: "0 8px 22px rgba(15,23,42,.22)", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <rect x="5" y="4" width="14" height="17" rx="2.5" />
          <path d="M9 2.5v3M12 2.5v3M15 2.5v3" />
          <path d="M8.5 10.5h7M8.5 14h7M8.5 17.5h4" />
        </svg>
      </button>
    );
  }

  const aLaVista = proyectoALaVista();
  const hojas = hojasDelBloc({ proyectos, conNotas, aLaVista });
  const laConozco = hoja === GENERAL || [...hojas.conNotas, ...hojas.sinNotas].some(h => h.id === hoja);
  const dice = estadoEnPalabras({ estado, cuando });
  const opcion = h => <option key={h.id} value={h.id}>{h.nombre}{h.aca ? " · donde estás" : ""}</option>;

  return (
    <div ref={caja} className="bloc-flotante bloc-abierto" role="dialog" aria-label="Bloc de notas"
      style={{ position: "fixed", zIndex: 330, width: 320, maxWidth: "calc(100vw - 80px)", background: "#fff", border: "1px solid var(--border)", borderRadius: 14,
        boxShadow: "0 14px 40px rgba(15,23,42,.26)", fontFamily: "var(--font)", overflow: "hidden",
        transform: `translate(${corrida.x}px, ${corrida.y}px)` }}>
      <div className="bloc-agarre" onPointerDown={alAgarrar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alSoltar}
        title="Arrastrá de acá para moverlo"
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "7px 8px 7px 12px", background: "var(--brand)", color: "#fff",
          cursor: "grab", touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700 }}>Notas <span style={{ fontWeight: 400, opacity: .7, fontSize: 11 }}>· se arrastra de acá</span></span>
        <button className="bloc-cerrar" onClick={cerrar} title="Cerrar" aria-label="Cerrar el bloc de notas"
          style={{ background: "none", border: "none", color: "#fff", fontSize: 15, cursor: "pointer", padding: "2px 6px", lineHeight: 1, fontFamily: "inherit" }}>✕</button>
      </div>
      <div style={{ padding: "8px 10px 9px", display: "grid", gap: 7 }}>
        <select className="bloc-hoja" value={hoja} onChange={e => irALaHoja(Number(e.target.value))} aria-label="De qué son las notas"
          style={{ width: "100%", border: "1px solid var(--border)", borderRadius: 8, padding: "7px 8px", fontSize: 13, fontWeight: 600,
            background: "var(--bg)", color: "var(--ink)", fontFamily: "inherit" }}>
          <option value={GENERAL}>Generales</option>
          {!laConozco && <option value={hoja}>Un proyecto que ya no está en tu lista</option>}
          {hojas.conNotas.length > 0 && <optgroup label="Proyectos con notas">{hojas.conNotas.map(opcion)}</optgroup>}
          {hojas.sinNotas.length > 0 && <optgroup label={hojas.conNotas.length ? "Otros proyectos" : "Por proyecto"}>{hojas.sinNotas.map(opcion)}</optgroup>}
        </select>
        <textarea ref={campo} className="bloc-texto" value={texto} onChange={escribir} disabled={estado === "abriendo"} maxLength={MAXIMO}
          placeholder={estado === "abriendo" ? "" : hoja === GENERAL ? "Tus notas generales…" : "Tus notas de este proyecto…"}
          aria-label="Las notas" spellCheck
          style={{ width: "100%", height: 190, minHeight: 90, maxHeight: "50vh", resize: "vertical", boxSizing: "border-box", border: "1px solid var(--border)", borderRadius: 8,
            padding: "8px 9px", lineHeight: 1.45, background: estado === "abriendo" ? "var(--bg)" : "#fff", color: "var(--ink)", fontFamily: "inherit" }} />
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, fontSize: 10.5, lineHeight: 1.4 }}>
          <span className="bloc-estado" role="status" style={{ color: dice.mal ? "var(--danger)" : "var(--muted)", minWidth: 0 }}>{dice.texto}</span>
          <span style={{ color: "var(--muted)", flexShrink: 0 }}>Solo vos las ves</span>
        </div>
      </div>
    </div>
  );
}
