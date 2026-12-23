import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { colors } from "../../../theme/colors";
import { opcionesDeExterno, queOfrecer, estaEnLaLista, loQueQueda, detalleDe, LETRAS_PARA_GUARDARLO } from "./externosParaElegir";
import { cargarParaElegir, guardarEnLaLista } from "./datosDeExternos";
import { nombreLlano } from "./responsablesDeEntrega";

// EL EXTERNO DE UN PUNTO, DE UNA LISTA PARA ELEGIR.
//
// Hernán, 23/12/2026: «Cuando se incluyan proveedores externos se vayan
// grabando y estén en un dropdown.»
//
// El casillero muestra el Externo que está puesto. Al tocarlo se abre la lista:
// arriba, los de este proyecto —los que ya están en algún punto y sus Externos
// con enlace—; después, los proveedores de FOREMAN. Elegir uno lo guarda. En el
// renglón de arriba de la lista se escribe para buscar, o un nombre nuevo: lo
// que no está se usa igual, y queda guardado para la próxima
// (externosParaElegir.js).
//
// SE ELIGE SIN TECLADO. En el iPad, al tocar el casillero se abre la lista y el
// teclado no sale: taparía justo la lista. Sale recién al tocar el renglón de
// buscar, y ahí la lista se sube a la parte de arriba de la pantalla.
//
// LA LISTA VA DEBAJO DEL CASILLERO, EN EL RENGLÓN, y no flotando encima: adentro
// de la matriz, que se corre de costado, una lista flotante se corta.
//
// SE GUARDA SOLO: al elegir uno y, si hay algo escrito, al tocar afuera, con
// Enter y al cerrarse. Con el renglón vacío, cerrar no cambia nada; y con algo
// escrito, el que solo buscaba tiene «Cerrar sin cambiar nada» (o Escape). Si
// no se pudo guardar, se dice ahí mismo, con cómo probar de nuevo.
//
// A LA LISTA DE PROVEEDORES VA SOLO LO NUEVO: lo que se escribe y no encuentra
// a nadie, o lo que se manda con «Usar «…»». Elegir uno de la lista no agrega
// nada, y una búsqueda a medias tampoco (externosParaElegir.js → loQueQueda).

const prolijo = t => String(t || "").replace(/\s+/g, " ").trim();
const casillero = { border: `1px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12.5, fontFamily: colors.font, color: colors.ink, width: "100%", boxSizing: "border-box", background: "#fff" };
const titulito = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, padding: "7px 10px 3px", background: colors.bg };
const renglon = { display: "block", width: "100%", textAlign: "left", background: "#fff", border: "none", borderTop: `1px solid ${colors.neutralSoft}`, padding: "9px 10px", cursor: "pointer", fontFamily: colors.font, fontSize: 12.5, color: colors.ink, lineHeight: 1.35 };
const nota = { fontSize: 11.5, color: colors.muted, padding: "9px 10px", lineHeight: 1.45 };
const DE = { proyecto: "DE ESTE PROYECTO", proveedor: "PROVEEDORES" };
/**
 * Recién abierta, la lista no toma un toque: al abrirse, la pantalla se puede correr para mostrarla, y el segundo
 * toque de un doble toque caería sobre un nombre que nadie eligió.
 */
const RECIEN_ABIERTA_MS = 350;
const conDedo = () => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;

/**
 * @param valor       el Externo que tiene el punto
 * @param leadId      el proyecto: de ahí salen los de arriba de la lista
 * @param onGuardar   (nombre) guarda en el punto y devuelve si se pudo. En un formulario, que todavía no guarda nada, no se pasa.
 * @param onEscribir  (nombre) lo que quedó puesto: para un formulario, que lo lee al anotar
 */
export default function ElegirExterno({ valor = "", leadId = null, onGuardar = null, onEscribir = null, placeholder = "O un Externo: elegilo de la lista", dice = "Externo", estilo = null }) {
  const [puesto, setPuesto] = useState(valor || "");
  const [abierto, setAbierto] = useState(false);
  // Lo que se escribe con la lista abierta: busca, o es un nombre nuevo.
  const [texto, setTexto] = useState("");
  const [datos, setDatos] = useState(null);
  const [fallo, setFallo] = useState("");
  const [quedo, setQuedo] = useState("");
  const raiz = useRef(null);
  const caja = useRef(null);
  const idDeLaLista = useId();
  const opciones = useMemo(() => opcionesDeExterno(datos || {}), [datos]);
  // `guardado`: lo último que se mandó a guardar. `firme`: lo último que se sabe guardado.
  const estado = useRef({ guardado: valor || "", firme: valor || "", sinGuardar: "", vivo: true, abiertoEn: 0 });
  estado.current.texto = texto;
  estado.current.abierto = abierto;
  estado.current.opciones = opciones;
  estado.current.onGuardar = onGuardar;
  estado.current.onEscribir = onEscribir;
  estado.current.leadId = leadId;

  // Si cambió afuera y acá no quedó nada sin guardar, se muestra lo nuevo.
  useEffect(() => {
    const e = estado.current;
    if (e.sinGuardar) return;
    e.guardado = e.firme = valor || "";
    setPuesto(valor || "");
  }, [valor]);

  /**
   * Pone ese Externo en el punto.
   * @param aLaLista  si además es nuevo, queda guardado en la lista de proveedores
   */
  const poner = useCallback(async (nombre, { aLaLista = true } = {}) => {
    const e = estado.current;
    const ahora = prolijo(nombre);
    // Se volvió a poner lo que ya estaba guardado: lo que había quedado sin guardar ya no importa.
    if (e.sinGuardar && ahora === prolijo(e.guardado)) { e.sinGuardar = ""; if (e.vivo) { setFallo(""); setPuesto(ahora); } }
    if (ahora !== prolijo(e.guardado)) {
      e.guardado = ahora;
      if (e.vivo) { setPuesto(ahora); setQuedo(""); }
      e.onEscribir?.(ahora);
      const pudo = e.onGuardar ? await e.onGuardar(ahora) : true;
      if (pudo === false) {
        // Si después se puso otro, ese manda. Si no, sigue valiendo lo último que de verdad se guardó, y lo que se
        // quiso poner queda a la vista para probar de nuevo.
        if (e.guardado !== ahora) return;
        e.guardado = e.firme;
        e.sinGuardar = ahora;
        e.alProbarDeNuevo = { aLaLista };
        if (e.vivo) setFallo(ahora);
        return;
      }
      e.firme = ahora;
      if (e.guardado === ahora) { e.sinGuardar = ""; if (e.vivo) setFallo(""); }
    }
    if (!ahora) return;
    const r = await guardarEnLaLista(e.leadId, ahora, { aLaLista });
    if (!e.vivo) return;
    setDatos(r.datos);
    setQuedo(r.nuevo ? r.nombre : "");
  }, []);

  const abrir = useCallback(() => {
    estado.current.abiertoEn = Date.now();
    setAbierto(true);
    cargarParaElegir(estado.current.leadId).then(d => { if (estado.current.vivo) setDatos(d); });
  }, []);
  const cerrar = useCallback(() => { estado.current.texto = ""; setAbierto(false); setTexto(""); }, []);
  // Irse: se cierra la lista y queda lo escrito (externosParaElegir.js → loQueQueda). Con el renglón vacío no cambia nada.
  const salir = useCallback(() => {
    const queda = loQueQueda(estado.current.texto, estado.current.opciones);
    cerrar();
    if (queda) poner(queda.nombre, { aLaLista: queda.aLaLista });
  }, [cerrar, poner]);
  const elegir = nombre => {
    if (Date.now() - estado.current.abiertoEn < RECIEN_ABIERTA_MS) return;
    cerrar();
    // Ya está en la lista: no hay nada nuevo que guardar en la de proveedores.
    poner(nombre, { aLaLista: false });
  };

  // Tocar afuera es irse. Se mira el toque ya hecho (`click`), y no cuando empieza: al cerrarse, la lista deja de ocupar
  // lugar y lo de abajo sube. Si se cerrara al empezar el toque, el toque caería sobre otra cosa: «Guardar» no se
  // enteraría, o se tocaría sin querer un botón que subió debajo del dedo. Así, lo tocado recibe su toque, ya con lo
  // escrito puesto. Correr la pantalla con el dedo no es un toque: la lista sigue abierta.
  useEffect(() => {
    if (!abierto) return undefined;
    const e = estado.current;
    const afuera = ev => { if (raiz.current && !raiz.current.contains(ev.target)) salir(); };
    const conPuntero = () => { e.conPuntero = true; };
    const conTeclado = () => { e.conPuntero = false; };
    document.addEventListener("click", afuera, true);
    document.addEventListener("pointerdown", conPuntero, true);
    document.addEventListener("keydown", conTeclado, true);
    return () => {
      document.removeEventListener("click", afuera, true);
      document.removeEventListener("pointerdown", conPuntero, true);
      document.removeEventListener("keydown", conTeclado, true);
    };
  }, [abierto, salir]);
  // Con el teclado (Tab), pasar a otro casillero también es irse. Con el mouse o el dedo no se mira el foco, que
  // cambia cuando el toque empieza: de eso se ocupa lo de arriba, cuando el toque termina.
  const alPerderElFoco = ev => {
    const e = estado.current;
    if (e.abierto && !e.conPuntero && ev.relatedTarget && !raiz.current?.contains(ev.relatedTarget)) salir();
  };
  // Cerrar guarda lo escrito en el punto. A la lista de proveedores no va: al cerrarse así, nadie dijo que estuviera completo.
  useEffect(() => {
    const e = estado.current;
    e.vivo = true;
    return () => {
      e.vivo = false;
      const queda = e.abierto ? loQueQueda(e.texto, e.opciones) : null;
      if (queda) poner(queda.nombre, { aLaLista: false });
    };
  }, [poner]);
  // Al abrirse, la lista se trae a la vista si quedó debajo del borde. Con el mouse, además, el cursor va al renglón
  // de buscar, para escribir enseguida; con el dedo no, que saldría el teclado.
  const hayLista = abierto && !!datos;
  useEffect(() => {
    if (!abierto) return;
    raiz.current?.scrollIntoView?.({ block: "nearest" });
    if (!conDedo()) caja.current?.focus?.({ preventScroll: true });
  }, [abierto, hayLista]);
  // Al tocar el renglón de buscar en el iPad sale el teclado, que tapa media pantalla: la lista se sube arriba.
  const alEscribirConDedo = () => {
    if (!conDedo()) return;
    const subir = () => raiz.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
    if (typeof window.requestAnimationFrame === "function") window.requestAnimationFrame(subir); else subir();
  };

  const escrito = prolijo(texto);
  const ofrecidas = hayLista ? queOfrecer(opciones, escrito) : [];
  const sinEstar = hayLista && nombreLlano(escrito).length >= LETRAS_PARA_GUARDARLO && !estaEnLaLista(escrito, opciones);

  return (
    // El margen de arriba es para cuando la lista se sube: que no quede debajo de la barra de FOREMAN.
    <div ref={raiz} className="elegir-externo" style={{ display: "grid", gap: 4, scrollMarginTop: 96 }} onBlur={alPerderElFoco}>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <button type="button" className="externo-puesto" aria-haspopup="listbox" aria-expanded={abierto} aria-controls={idDeLaLista}
          aria-label={puesto ? `${dice}: ${puesto}. Tocá para cambiarlo` : `${dice}: elegir de la lista`}
          onClick={() => (abierto ? salir() : abrir())}
          style={{ ...casillero, ...(estilo || {}), display: "flex", alignItems: "center", gap: 6, textAlign: "left", cursor: "pointer", ...(fallo ? { border: `1px solid ${colors.danger}`, background: colors.dangerSoft } : {}) }}>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", color: puesto ? colors.ink : colors.muted }}>{puesto || placeholder}</span>
          <ChevronDown size={14} color={colors.muted} style={{ flexShrink: 0, transform: abierto ? "rotate(180deg)" : "none" }} />
        </button>
        {puesto && (
          <button type="button" className="quitar-el-externo" aria-label="Quitar el Externo" title="Quitar el Externo" onClick={() => { cerrar(); poner(""); }}
            style={{ background: "none", border: "none", padding: 4, cursor: "pointer", color: colors.muted, display: "inline-flex", flexShrink: 0 }}><X size={14} /></button>
        )}
      </div>

      {abierto && (
        <div className="lista-de-externos" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, background: "#fff", overflow: "hidden" }}>
          <input ref={caja} type="text" className="buscar-externo" aria-label="Buscar un Externo, o escribir uno nuevo" placeholder="Buscar, o escribir uno nuevo" autoComplete="off" autoCapitalize="words" maxLength={120}
            value={texto} onChange={ev => { setTexto(ev.target.value); setQuedo(""); }}
            onFocus={alEscribirConDedo}
            onKeyDown={ev => {
              if (ev.key === "Enter") { ev.preventDefault(); salir(); }
              // Escape es arrepentirse: se cierra la lista sin guardar lo escrito, y nada más (no cierra también la ficha).
              else if (ev.key === "Escape") { ev.stopPropagation(); cerrar(); }
            }}
            style={{ ...casillero, border: "none", borderBottom: `1px solid ${colors.border}`, borderRadius: 0, padding: "9px 10px" }} />
          <div id={idDeLaLista} role="listbox" aria-label="Externos para elegir" style={{ maxHeight: 236, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
            {!datos && <div style={nota}>Cargando la lista…</div>}
            {ofrecidas.map((o, i) => (
              <Fragment key={`${o.de}:${o.nombre}`}>
                {(i === 0 || ofrecidas[i - 1].de !== o.de) && <div style={titulito}>{DE[o.de]}</div>}
                <button type="button" role="option" aria-selected={nombreLlano(o.nombre) === nombreLlano(puesto)} data-de={o.de} onClick={() => elegir(o.nombre)}
                  style={{ ...renglon, ...(nombreLlano(o.nombre) === nombreLlano(puesto) ? { background: colors.brandSoft } : {}) }}>
                  <span style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{o.nombre}</span>
                  {detalleDe(o) && <span style={{ color: colors.muted, fontSize: 11 }}> · {detalleDe(o)}</span>}
                </button>
              </Fragment>
            ))}
            {datos && !ofrecidas.length && !sinEstar && (
              <div style={nota}>{escrito ? "No hay ninguno con ese nombre. Seguí escribiendo." : "Todavía no hay ninguno. Escribí el nombre arriba: queda guardado para la próxima."}</div>
            )}
          </div>
          {/* Debajo de los que encontró: el que busca tiene primero lo que buscaba. Si no encontró a nadie, es lo único que hay. */}
          {sinEstar && (
            <button type="button" className="usar-lo-escrito" onClick={() => { cerrar(); poner(escrito); }} style={{ ...renglon, borderTop: ofrecidas.length ? `1px solid ${colors.border}` : "none", color: colors.brand, fontWeight: 600 }}>
              Usar «{escrito}» <span style={{ color: colors.muted, fontSize: 11, fontWeight: 400 }}>· no está en la lista: queda guardado para la próxima</span>
            </button>
          )}
          {/* Con algo escrito, tocar afuera lo deja puesto. Para el que solo estaba buscando y se arrepintió, en el iPad no hay tecla Escape: va este renglón. */}
          {escrito && (
            <button type="button" className="cerrar-sin-cambiar" onClick={cerrar} style={{ ...renglon, borderTop: `1px solid ${colors.border}`, color: colors.muted, fontSize: 11.5 }}>
              Cerrar sin cambiar nada
            </button>
          )}
        </div>
      )}

      {fallo && (
        <div role="alert" className="no-se-guardo" style={{ fontSize: 11.5, color: colors.danger, lineHeight: 1.4 }}>
          No se pudo guardar «{fallo}». <button type="button" onClick={() => { estado.current.sinGuardar = ""; setFallo(""); poner(fallo, estado.current.alProbarDeNuevo || {}); }}
            style={{ background: "none", border: "none", padding: 0, color: colors.danger, fontWeight: 700, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, textDecoration: "underline" }}>Probar de nuevo</button>
        </div>
      )}
      {quedo && <div role="status" className="quedo-guardado" style={{ fontSize: 11, color: colors.success, lineHeight: 1.4 }}>«{quedo}» quedó guardado en la lista de proveedores: ya está para elegir.</div>}
    </div>
  );
}
