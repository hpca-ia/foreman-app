import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { colors } from "../../../theme/colors";
import { categoriasParaElegir, mismaCategoria, LARGO_DE_UNA_CATEGORIA } from "./categorias";
import { useCategorias, quitarDeLasGuardadas } from "./datosDeCategorias";
import { rotulo, enlace, casillero, pastilla } from "./Casilleros";

// LA CATEGORÍA DE UN PUNTO, EN SU FICHA (Hernán, 23/12/2026: «Tal vez
// categorías escritas y guardadas. Baños, accesorios, acabados, pinturas, etc»).
//
// Las guardadas van como botones: un toque la pone, y otro toque en la que
// está puesta la saca. «Otra» abre un renglón para escribir una nueva, que
// queda guardada para los demás puntos y los demás proyectos.
//
// SE GUARDA SOLA: al tocar un botón; y lo escrito, con Enter, al salir del
// renglón y al cerrar la ficha.
//
// «corregir la lista» deja sacar una guardada —una mal escrita, o que ya no se
// usa—. Los puntos que la tienen la conservan: deja de ofrecerse, nada más.
//
// Sin la migración 524 no dibuja nada.

const punteada = { ...pastilla(false), borderStyle: "dashed", display: "inline-flex", alignItems: "center", gap: 4 };

/**
 * @param valor     la categoría del punto, o ""
 * @param puede     quien mira la puede cambiar
 * @param corrige   quien mira puede sacar una de la lista guardada (edita el proyecto)
 * @param quien     quien entró: firma lo que saca de la lista
 * @param onElegir  (nombre, o "" para sacarla) guarda la categoría del punto → si se pudo
 */
export default function ElegirCategoria({ valor = "", puede = false, corrige = false, quien = null, onElegir }) {
  const { categorias, sinTabla } = useCategorias();
  const [escribiendo, setEscribiendo] = useState(false);
  const [texto, setTexto] = useState("");
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState("");
  const vivo = useRef({ texto: "", onElegir, montado: true });
  vivo.current.texto = texto;
  vivo.current.onElegir = onElegir;

  const elegir = async nombre => {
    setAviso("");
    setGuardando(true);
    await onElegir?.(nombre);
    if (vivo.current.montado) setGuardando(false);
  };
  // Lo escrito se guarda una sola vez, aunque lleguen acá Enter y, enseguida, la salida del renglón.
  const guardarLoEscrito = useCallback(async () => {
    const e = vivo.current;
    const t = e.texto.replace(/\s+/g, " ").trim();
    e.texto = "";
    if (e.montado) { setTexto(""); setEscribiendo(false); }
    if (!t) return;
    const pudo = await e.onElegir?.(t);
    // No se pudo: lo escrito vuelve al renglón, para probar de nuevo.
    if (pudo === false && e.montado) { setTexto(t); setEscribiendo(true); }
  }, []);
  // Cerrar guarda.
  useEffect(() => {
    const e = vivo.current;
    e.montado = true;
    return () => { e.montado = false; guardarLoEscrito(); };
  }, [guardarLoEscrito]);

  const sacar = async nombre => {
    if (!window.confirm(`¿Sacar «${nombre}» de la lista de categorías?\n\nLos puntos que ya la tienen la conservan.`)) return;
    const r = await quitarDeLasGuardadas(nombre, quien);
    if (vivo.current.montado) setAviso(r.error ? `No se pudo sacar «${nombre}» de la lista: ${r.error}` : "");
  };

  if (sinTabla) return null;
  const opciones = categoriasParaElegir(categorias, valor);
  if (!puede) {
    return valor ? (
      <div className="categoria-del-punto" style={{ display: "flex", gap: 7, alignItems: "center", marginTop: 8 }}>
        <span style={rotulo}>CATEGORÍA</span>
        <span className="categoria" style={{ ...pastilla(true), cursor: "default" }}>{valor}</span>
      </div>
    ) : null;
  }
  return (
    <div className="categoria-del-punto" style={{ marginTop: 9 }}>
      <div style={{ display: "flex", gap: "5px 6px", flexWrap: "wrap", alignItems: "center" }} role="group" aria-label="Categoría del punto">
        <span style={{ ...rotulo, marginRight: 2 }}>CATEGORÍA</span>
        {corrigiendo
          ? categoriasParaElegir(categorias).map(c => (
            <button key={c} type="button" className="sacar-de-la-lista" title={`Sacar «${c}» de la lista`} onClick={() => sacar(c)} style={{ ...punteada, color: colors.danger, borderColor: colors.dangerBorder }}>
              {c} <X size={11} />
            </button>
          ))
          : opciones.map(c => {
            const puesta = mismaCategoria(c, valor);
            return (
              <button key={c} type="button" className="categoria" aria-pressed={puesta} disabled={guardando} title={puesta ? "Tocá para sacársela" : undefined}
                onClick={() => elegir(puesta ? "" : c)} style={pastilla(puesta)}>{c}</button>
            );
          })}
        {!corrigiendo && (escribiendo ? (
          <input className="categoria-nueva" autoFocus value={texto} maxLength={LARGO_DE_UNA_CATEGORIA} onChange={ev => setTexto(ev.target.value)} onBlur={guardarLoEscrito}
            onKeyDown={ev => { if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); guardarLoEscrito(); } }}
            placeholder="Escribir una categoría…" aria-label="Categoría nueva" style={{ ...casillero, width: 190, padding: "4px 9px", borderRadius: 20 }} />
        ) : (
          <button type="button" className="otra-categoria" onClick={() => { setAviso(""); setEscribiendo(true); }} style={punteada}><Plus size={11} /> Otra</button>
        ))}
        {corrige && (corrigiendo || categorias.length > 0) && !escribiendo && (
          <button type="button" className="corregir-la-lista" onClick={() => { setAviso(""); setCorrigiendo(v => !v); }} style={{ ...enlace, fontWeight: 500, marginLeft: 2 }}>
            {corrigiendo ? "listo" : "corregir la lista"}
          </button>
        )}
      </div>
      {corrigiendo && <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>Tocá la que querés sacar de la lista. Los puntos que ya la tienen la conservan.</div>}
      {aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.danger, marginTop: 4 }}>{aviso}</div>}
    </div>
  );
}
