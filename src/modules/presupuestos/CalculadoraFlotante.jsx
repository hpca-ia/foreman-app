import { useEffect, useRef, useState } from "react";
import { calcular, paraLeer, paraPegar, paraSeguir, dentroDeLaPantalla } from "./calculadora";

// LA CALCULADORA, FLOTANDO, EN TODO FOREMAN.
//
// Hernán, 1/12/2026: «calculadora en presupuestos como widget». Armando un
// presupuesto se hacen cuentas todo el tiempo —metros por precio, un IVA, un
// descuento— y se hacían en otra app, perdiendo de vista el rubro.
//
// Hernán, 3/12/2026: «que la calculadora que creamos siempre esté visible, no
// solo en presupuestos… es decir el ícono de la calculadora». Las cuentas
// también se hacen en una orden de compra, en el control de obra o en una
// orden de cambio. Por eso se monta una sola vez, en App.jsx, y queda por
// encima de las ventanas (que están en la capa 300): con una orden abierta se
// la puede abrir igual. Los visores de papeles a pantalla completa la tapan.
// Al cambiar de módulo sigue abierta, con su cuenta y su cinta.
//
// Es un botón abajo a la derecha que abre una ventanita. Se queda abierta
// mientras se baja por los capítulos y se la puede arrastrar de su título para
// que no tape lo que se está mirando. No guarda nada: es una calculadora.
//
// LAS TECLAS ESTÁN EN LA PANTALLA A PROPÓSITO. En el iPad, tocar una casilla
// de texto levanta el teclado y tapa medio presupuesto; por eso la cuenta no
// pide teclado (inputMode "none") y se escribe con estas teclas. En la Mac se
// escribe con el teclado igual, y Enter es «=».

const TECLAS = [
  "C", "(", ")", "÷",
  "7", "8", "9", "×",
  "4", "5", "6", "−",
  "1", "2", "3", "+",
  "0", ",", "%", "=",
];
const NO_ES_DE_CUENTAS = /[^0-9+\-*/×÷−xX.,()% ]/g;
const ES_SIGNO = t => "÷×−+%".includes(t);

export default function CalculadoraFlotante() {
  const [abierta, setAbierta] = useState(false);
  const [texto, setTexto] = useState("");
  // Las últimas cuentas, para no perder un resultado al empezar otra.
  const [cinta, setCinta] = useState([]);
  // Se acaba de apretar «=»: lo que sigue decide si es una cuenta nueva.
  const [recien, setRecien] = useState(false);
  const [aviso, setAviso] = useState("");
  // Cuánto se la corrió de su rincón, arrastrándola.
  const [corrida, setCorrida] = useState({ x: 0, y: 0 });
  const caja = useRef(null), agarre = useRef(null), campo = useRef(null);
  const cuenta = calcular(texto);
  const hay = cuenta?.valor != null;

  // Al girar el iPad o achicar la ventana vuelve a su rincón: corrida como
  // estaba podría quedar afuera, y de ahí no se la puede volver a agarrar.
  useEffect(() => {
    const volver = () => setCorrida({ x: 0, y: 0 });
    window.addEventListener("resize", volver);
    return () => window.removeEventListener("resize", volver);
  }, []);
  useEffect(() => {
    if (!aviso) return undefined;
    const r = setTimeout(() => setAviso(""), 1800);
    return () => clearTimeout(r);
  }, [aviso]);
  // Abierta ocupa el rincón donde está el ícono del bloc de notas: se avisa
  // con una clase en el body, y el bloc se corre al costado (tokens.css).
  useEffect(() => {
    document.body.classList.toggle("con-la-calculadora", abierta);
    return () => document.body.classList.remove("con-la-calculadora");
  }, [abierta]);
  // En la Mac se puede escribir apenas se abre. En el iPad no levanta el teclado.
  useEffect(() => { if (abierta) campo.current?.focus({ preventScroll: true }); }, [abierta]);

  const igual = () => {
    if (!hay || recien) return;
    setCinta(c => [...c, { texto: texto.trim(), valor: cuenta.valor }].slice(-3));
    setTexto(paraSeguir(cuenta.valor));
    setRecien(true);
  };
  const tecla = t => {
    if (t === "C") { setTexto(""); setRecien(false); return; }
    if (t === "=") { igual(); return; }
    // Después de «=», un número empieza una cuenta nueva y un signo sigue con
    // el resultado, como en una calculadora de mano.
    setTexto(v => (recien && !ES_SIGNO(t) ? t : v + t));
    setRecien(false);
  };
  const borrar = () => { setTexto(v => v.slice(0, -1)); setRecien(false); };
  const escribir = e => {
    const nuevo = e.target.value.replace(NO_ES_DE_CUENTAS, "");
    const agregado = recien && nuevo.startsWith(texto) ? nuevo.slice(texto.length) : "";
    setTexto(agregado && /^[0-9.,(]/.test(agregado) ? agregado : nuevo);
    setRecien(false);
  };
  const usar = valor => { setTexto(v => (recien ? "" : v) + paraSeguir(valor)); setRecien(false); };
  // Se copia como lo aceptan las casillas del presupuesto (1234.56), no como se lee.
  const copiar = async () => {
    if (!hay) return;
    try { await navigator.clipboard.writeText(paraPegar(cuenta.valor)); setAviso("Copiado"); }
    catch { setAviso("No se pudo copiar"); }
  };

  const alAgarrar = e => {
    if (e.target.closest("button") || (e.button != null && e.button !== 0)) return;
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

  const lugar = "calculadora-flotante";

  if (!abierta) {
    return (
      <button className={`${lugar} calculadora-abrir`} onClick={() => setAbierta(true)} title="Calculadora" aria-label="Abrir la calculadora"
        style={{ position: "fixed", zIndex: 310, width: 46, height: 46, borderRadius: 23, background: "var(--brand)", border: "none", color: "#fff",
          cursor: "pointer", boxShadow: "0 8px 22px rgba(15,23,42,.28)", display: "flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <rect x="5" y="3" width="14" height="18" rx="2.5" />
          <path d="M8.5 7.5h7" />
          <path strokeWidth="2.3" d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15h.01M12 15h.01M15.5 15h.01M8.5 18h.01M12 18h.01M15.5 18h.01" />
        </svg>
      </button>
    );
  }

  const gris = { background: "var(--neutral-soft)", color: "var(--ink)" };
  const verde = { background: "var(--brand-soft)", color: "var(--brand)" };
  const estiloDe = t => (t === "=" ? { background: "var(--brand)", color: "#fff" } : /[0-9,]/.test(t) ? gris : verde);

  return (
    <div ref={caja} className={`${lugar} calculadora-abierta`} role="dialog" aria-label="Calculadora"
      style={{ position: "fixed", zIndex: 320, width: 252, maxWidth: "calc(100vw - 16px)", background: "#fff", border: "1px solid var(--border)", borderRadius: 14,
        boxShadow: "0 14px 40px rgba(15,23,42,.26)", fontFamily: "var(--font)", overflow: "hidden", transform: `translate(${corrida.x}px, ${corrida.y}px)` }}>
      <div className="calculadora-agarre" onPointerDown={alAgarrar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alSoltar}
        title="Arrastrá de acá para moverla"
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "7px 8px 7px 12px", background: "var(--brand)", color: "#fff",
          cursor: "grab", touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}>
        <span style={{ fontSize: 12.5, fontWeight: 700 }}>Calculadora <span style={{ fontWeight: 400, opacity: .7, fontSize: 11 }}>· se arrastra de acá</span></span>
        <button className="calculadora-cerrar" onClick={() => setAbierta(false)} title="Cerrar" aria-label="Cerrar la calculadora"
          style={{ background: "none", border: "none", color: "#fff", fontSize: 15, cursor: "pointer", padding: "2px 6px", lineHeight: 1, fontFamily: "inherit" }}>✕</button>
      </div>
      <div style={{ padding: "8px 10px 10px" }}>
        {cinta.length > 0 && (
          <div className="calculadora-cinta" style={{ marginBottom: 6 }}>
            {cinta.map((c, i) => (
              <button key={`${i}-${c.texto}`} onClick={() => usar(c.valor)} title="Usar este resultado en la cuenta"
                style={{ display: "flex", justifyContent: "space-between", gap: 8, width: "100%", background: "none", border: "none", padding: "2px 2px",
                  fontSize: 11, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{c.texto}</span>
                <span style={{ color: "var(--ink-soft)", flexShrink: 0 }}>= {paraLeer(c.valor)}</span>
              </button>
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 6, alignItems: "stretch" }}>
          <input ref={campo} className="calculadora-cuenta" value={texto} onChange={escribir} inputMode="none" placeholder="0" aria-label="La cuenta"
            autoComplete="off" autoCorrect="off" spellCheck={false}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); igual(); } if (e.key === "Escape") setAbierta(false); }}
            style={{ flex: 1, minWidth: 0, border: "1px solid var(--border)", borderRadius: 8, padding: "8px 9px", fontSize: 16, textAlign: "right",
              background: "var(--bg)", color: "var(--ink)", fontFamily: "inherit" }} />
          <button className="calculadora-borrar" onClick={borrar} title="Borrar el último" aria-label="Borrar el último"
            style={{ ...gris, border: "none", borderRadius: 8, width: 40, fontSize: 15, cursor: "pointer", fontFamily: "inherit" }}>⌫</button>
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 36, margin: "5px 0 7px" }}>
          <button className="calculadora-copiar" onClick={copiar} disabled={!hay} title="Copiar el resultado para pegarlo en una casilla"
            style={{ background: "#fff", border: `1px solid ${hay ? "var(--brand)" : "var(--border)"}`, borderRadius: 7, padding: "4px 9px", fontSize: 11.5, fontWeight: 600,
              color: hay ? "var(--brand)" : "var(--muted)", cursor: hay ? "pointer" : "default", fontFamily: "inherit", flexShrink: 0 }}>
            {aviso || "Copiar"}
          </button>
          <span className="calculadora-resultado" role="status"
            style={{ minWidth: 0, textAlign: "right", overflowWrap: "anywhere", fontWeight: 700, lineHeight: 1.2,
              fontSize: cuenta?.error ? 11.5 : 19, color: cuenta?.error ? "var(--danger)" : "var(--ink)" }}>
            {cuenta?.error ? cuenta.error : hay ? `= ${paraLeer(cuenta.valor)}` : ""}
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
          {TECLAS.map(t => (
            <button key={t} className="calculadora-tecla" onClick={() => tecla(t)}
              style={{ ...estiloDe(t), border: "none", borderRadius: 9, height: 42, fontSize: 17, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", touchAction: "manipulation" }}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
