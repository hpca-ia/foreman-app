import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, Camera, Check, ChevronLeft, ChevronRight, ClipboardPaste, Eye, Hourglass, ImagePlus, Plus, RotateCcw, X } from "lucide-react";
import { colors } from "../../../theme/colors";
import { FOTO_ENTERA } from "./fotoEntera";
import Button from "../../../components/ui/Button";
import { deDondeSalio, etiquetasDe } from "./reglasDeDocumentos";
import { ingresoDe, terminacionDe, deDondeSalioCulminoDice, terminaAntesDeIngresar, anotadoAntesDice, momentoDice, enEcuador } from "./realizacion";
import { comentariosDe, sumarComentario, entraOtroComentario, LARGO_DE_UN_COMENTARIO } from "./comentarios";
import { categoriaDe } from "./categorias";
import ElegirCategoria from "./ElegirCategoria";
import { quienesLaArreglan } from "./listaDeEntrega";
import { ESTADOS_DEL_PUNTO, estadoDelPunto, vistosBuenos, estaTerminado, estaPorResolver, esUrgente, queLeFaltaDice, motivoDeLaCancelacion } from "./estadosDelPunto";
import { cancelarElPunto, volverAAbrirElPunto } from "./datosDeEstados";
import { LADOS, imagenesDe, imagenesDelPortapapeles, traeArchivos, traeTexto, cuantasDice, sinImagenDice, PEGAR_A_MANO } from "./fotosPegadas";
import { fechaCorta, hoyLocal } from "../planos/marcas";
import { Casillero, Momento, EligiendoQuien, Estado, useGuardarDelPunto, DESHACER, rotulo, enlace, casillero, pastilla, sello } from "./Casilleros";

// LA FICHA DE CADA PUNTO DEL PUNCH LIST: UNA SOLA PÁGINA, Y SENCILLA.
//
// Hernán, 22/12/2026: «abrís el listado y se abre una ficha de cada pendiente».
// Hernán, 23/12/2026: «el camino de agregar un item del punch list es muy
// largo, dos páginas distintas…» y, al ver el dibujo de una sola: «Si. Hazlo
// sencillo. Fotos como estaba como quedó side by side. Fecha de ingreso fecha
// de terminación con hora. Comentarios solo 1 campo. Se pueden adicionar.
// Estado.»
//
// Todo lo de un punto, en este orden:
//
//   1. LO SOLICITADO          qué falta y dónde.
//   2. FOTOS                  cómo estaba y cómo quedó, UNA AL LADO DE LA OTRA.
//   3. INGRESO Y TERMINACIÓN  cada uno con su fecha y su hora (realizacion.js).
//   4. ASIGNACIÓN             quién lo arregla: del equipo, o un Externo.
//   5. COMENTARIOS            un solo casillero; cada comentario que se agrega
//                             queda en la lista (comentarios.js). Los ve el cliente.
//   6. ESTADO                 uno de los seis (estadosDelPunto.js), con lo que
//                             le falta y los pasos: terminada, en espera de
//                             confirmación, los vistos buenos, «No quedó
//                             bien», cancelarla.
//
// ES TAMBIÉN LA PÁGINA DE UN PUNTO NUEVO (`nuevo`): «+ Punto» la abre vacía, con
// el cursor en «¿Qué falta?». No hay otra página antes ni botón de guardar: el
// punto se crea solo apenas se escribe qué falta (`onCrear`), y ahí se habilita
// lo demás, que se guarda como siempre. «+ Otro punto» deja este guardado y
// abre uno en blanco; «Listo» vuelve a la lista. Sin nada escrito, no se crea
// ningún punto.
//
// SE GUARDA SOLO: cada casillero al salir de él, al dejar de escribir un
// momento y al cerrar la ficha o pasar a otro punto (Casilleros.jsx). Un
// comentario a medio escribir también se agrega al salir.
//
// De un punto se pasa al anterior o al siguiente sin volver a la lista.
//
// LAS FOTOS ENTRAN DE CUATRO MANERAS (Hernán, 23/12/2026: «aparte de subir o
// elegir fotos, poder hacer copy paste de una pantalla» y «o arrastrar fotos»):
// la cámara, la galería, PEGADAS —una captura copiada: el botón «Pegar», ⌘V o
// Ctrl+V— y ARRASTRADAS desde otra ventana. Lo que llega sobre una mitad va a
// esa mitad; lo que llega sin decir a cuál se pregunta: nunca se adivina si es
// de cómo estaba o de cómo quedó (fotosPegadas.js).
//
// Subir y sacar fotos, marcar terminada, dar el visto bueno, el plano y las
// consultas los sigue haciendo la pantalla de Observaciones: acá llegan por
// `on…` y por `children`. Lo único de acá es cancelar y volver a abrir
// (datosDeEstados.js), que se guarda con `onHacer`, y poner en espera de
// confirmación, que es un casillero más del punto (`guardar.espera`).

const bloque = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "12px 13px", marginBottom: 10 };
const titulo = { ...rotulo, fontSize: 10.5, color: colors.brand, marginBottom: 8 };
const chico = { fontSize: 11.5, color: colors.muted, lineHeight: 1.5 };
const flecha = { background: "none", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "5px 7px", cursor: "pointer", display: "flex", color: colors.ink };
const paraFoto = { background: colors.bg, border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "9px 10px", color: colors.inkSoft, fontSize: 12, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 };
/** El casillero de «¿Qué falta?»: es lo primero que se escribe y lo único necesario. */
const elPrincipal = { fontSize: 14, padding: "9px 10px", fontWeight: 600 };
/** Un punto que todavía no existe: lo que se ve mientras no se escribió qué falta. */
const BORRADOR = { id: null, titulo: "", ubicacion: "", detalle: "", estado: "abierta", prioridad: "media", visible_cliente: true };

/** Las fotos de un momento —cómo estaba o cómo quedó—, con cómo sumar más. Entra en media página: van las dos lado a lado. */
function Fotos({ cuales, enlaces, de, puedeSubir, puedeQuitar, subiendo, onMirar, onQuitar, onCamara, onGaleria, onPegar }) {
  // Una sola foto ocupa su mitad entera: así la de cómo estaba y la de cómo quedó se comparan de un vistazo.
  const sola = cuales.length === 1;
  const alto = sola ? 150 : 92;
  return (
    <div className="fotos-de-la-ficha" style={{ minWidth: 0 }}>
      {cuales.length > 0 ? (
        <div style={{ display: "grid", gridTemplateColumns: sola ? "minmax(0, 1fr)" : "repeat(auto-fill, minmax(84px, 1fr))", gap: 6, marginBottom: 7 }}>
          {cuales.map(f => (
            <div key={f.id} style={{ position: "relative" }}>
              {enlaces[f.id]
                // No se arrastra: soltarla en la otra mitad la subiría de nuevo, como si fuera una foto que llega de afuera.
                ? <img src={enlaces[f.id]} alt={f.descripcion || `Foto de ${de}`} title={f.descripcion || undefined} draggable={false} onClick={() => onMirar?.(f)}
                    style={{ width: "100%", height: alto, ...FOTO_ENTERA, borderRadius: 7, border: `1px solid ${colors.border}`, display: "block", cursor: "zoom-in" }} />
                : <div style={{ width: "100%", height: alto, borderRadius: 7, background: colors.neutralSoft }} />}
              {puedeQuitar && (
                <button onClick={() => { if (window.confirm("¿Quitar esta foto?")) onQuitar?.(f); }} aria-label="Quitar esta foto"
                  style={{ position: "absolute", top: 4, right: 4, background: "rgba(17,24,39,0.7)", border: "none", borderRadius: 5, color: "#fff", cursor: "pointer", display: "flex", padding: 3 }}>
                  <X size={11} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : <div style={{ ...chico, marginBottom: 7 }}>Sin foto.</div>}
      {puedeSubir && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button disabled={!!subiendo} onClick={onCamara} aria-label={`Sacar una foto de ${de}`} style={{ ...paraFoto, flex: "1 1 118px" }}><Camera size={13} /> Sacar una foto</button>
          <button disabled={!!subiendo} onClick={onGaleria} aria-label={`Elegir fotos de ${de}`} style={{ ...paraFoto, flex: "1 1 118px" }}><ImagePlus size={13} /> Elegir fotos</button>
          <button className="pegar-una-captura" disabled={!!subiendo} onClick={onPegar} aria-label={`Pegar una captura en ${de}`} title="Pegar una captura de pantalla que copiaste"
            style={{ ...paraFoto, flex: "1 1 118px" }}><ClipboardPaste size={13} /> Pegar</button>
        </div>
      )}
    </div>
  );
}

/**
 * EL ÚNICO CASILLERO DE LOS COMENTARIOS: lo que se escribe se agrega a la
 * lista con «Agregar», con Enter, al salir del casillero y al cerrar la ficha.
 * No se agrega solo al dejar de escribir: un comentario a medias quedaría
 * partido en dos. Si no se pudo guardar, lo escrito vuelve al casillero.
 *
 * @param onAgregar  (texto) → si se pudo
 */
function AgregarComentario({ onAgregar }) {
  const [texto, setTexto] = useState("");
  const vivo = useRef({ texto: "", onAgregar, montado: true });
  vivo.current.texto = texto;
  vivo.current.onAgregar = onAgregar;
  const agregar = useCallback(async () => {
    const e = vivo.current;
    const t = e.texto.replace(/\s+/g, " ").trim();
    if (!t) return;
    e.texto = "";
    if (e.montado) setTexto("");
    const pudo = await e.onAgregar(t);
    if (pudo === false && e.montado) setTexto(ahora => ahora || t);
  }, []);
  // Cerrar guarda.
  useEffect(() => {
    const e = vivo.current;
    e.montado = true;
    return () => { e.montado = false; agregar(); };
  }, [agregar]);
  return (
    <div className="agregar-comentario" style={{ display: "flex", gap: 6, marginTop: 6 }}>
      <input value={texto} maxLength={LARGO_DE_UN_COMENTARIO} onChange={ev => setTexto(ev.target.value)} onBlur={agregar}
        onKeyDown={ev => { if (ev.key === "Enter") { ev.preventDefault(); agregar(); } }}
        placeholder="Escribir un comentario…" aria-label="Escribir un comentario" style={{ ...casillero, flex: 1, minWidth: 0 }} />
      <Button variant="outline" size="sm" disabled={!texto.trim()} onClick={agregar}><Plus size={12} /> Agregar</Button>
    </div>
  );
}

/**
 * @param observacion  el punto; nada, mientras es uno nuevo y todavía no se escribió qué falta
 * @param nuevo        es la página de «+ Punto»: arranca vacía, y lleva «+ Otro punto» y «Listo»
 * @param clave        en un punto nuevo, la de su página: no cambia cuando el punto se crea, y lo escrito no se pierde
 * @param numero       su número en la lista
 * @param lugar        { i, total }: cuál es entre los que se están viendo
 * @param punto        { acuerdo, acuerdo_nombre, acuerdo_at, hora_ingreso, hora_salida, realizacion_fecha, realizacion_hora, culmino_fecha, culmino_hora, fuentes } o nada
 * @param fotos        las de este punto: [{ id, momento, descripcion }]
 * @param notas        lo que fue pasando con el punto: [{ id, texto, autor_nombre, de_cliente }]
 * @param puedeAnotar  entra al proyecto: sube fotos y comenta
 * @param editable     edita el proyecto: completa, da el visto bueno, cancela, borra
 * @param esMia        le toca arreglarlo: sube sus fotos y lo marca terminado
 * @param onCrear      ({ titulo, ubicacion }) crea el punto nuevo → { observacion } o { error }
 * @param onOtro       deja este punto y abre la página de otro nuevo
 * @param onHacer      (fn) guarda un paso: avisa si falla y vuelve a cargar; devuelve si se pudo
 * @param cerrada      la lista está cerrada: el punto ya no se borra
 * @param subiendo     texto mientras suben fotos («Subiendo 2 de 5…»), o nada
 * @param onFoto       (momento, "camara" | "galeria") abrir la cámara o la galería
 * @param onArchivos   (momento, archivos) subir las imágenes que se pegaron o se arrastraron
 * @param children     lo demás de la tarjeta de siempre: el plano y las consultas
 */
function LaFicha({
  observacion = null, nuevo = false, clave = null, numero = null, lugar = null, punto = null, puntos = {}, numeros = {}, documentos = [], responsables = {}, users = [],
  fotos = [], enlaces = {}, notas = [], quien = null, puedeAnotar = false, editable = false, esMia = false, cerrada = false, ocupado = false, subiendo = "",
  onCerrar, onAnterior, onSiguiente, onCambio, onPunto, onVer, onMirar, onFoto, onArchivos, onQuitarFoto, onCrear, onOtro,
  onResuelta, onVerificar, onReabrir, onHacer, onVisible, onBorrar, children,
}) {
  const o = observacion || BORRADOR;
  const existe = o.id != null;
  // La página: la de un punto nuevo es la misma antes y después de crearlo.
  const pagina = clave || o.id;
  const guardar = useGuardarDelPunto({ quien, numeros, puntos, onCambio, onPunto });
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [corrigiendoComentarios, setCorrigiendoComentarios] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);
  // Cancelarla se pregunta acá mismo, con el motivo: nada, o lo que se va escribiendo.
  const [cancelando, setCancelando] = useState(null);
  // Mientras se guarda «en espera de confirmación», su botón no admite otro toque.
  const [esperando, setEsperando] = useState(false);
  // PEGAR UNA CAPTURA Y ARRASTRAR FOTOS (fotosPegadas.js).
  //   · `porUbicar`: imágenes que llegaron sin decir a qué mitad van, y esperan que se elija: { imagenes, pegadas }.
  //   · `soltandoEn`: la mitad sobre la que se está arrastrando, para pintarla.
  //   · `sobre`: la mitad sobre la que está el cursor; ⌘V va ahí.
  const [porUbicar, setPorUbicar] = useState(null);
  const [soltandoEn, setSoltandoEn] = useState(null);
  const [avisoDeFotos, setAvisoDeFotos] = useState("");
  const sobre = useRef(null);
  const lasFotos = useRef(null);
  // LO DE CADA PÁGINA NO SE MEZCLA CON LO DE OTRA. Lo que se guarda al cerrar una página —o al pasar a otro punto— llega
  // cuando la ficha ya muestra la siguiente: por eso cada página tiene lo suyo, y lo usa lo que se escribió en ella.
  //   · `creando`: el pedido de crear el punto nuevo. ES UNO SOLO: lo que se escriba mientras tanto lo espera.
  //   · `ubicacion`: el «¿dónde?» escrito antes que el «¿qué falta?».
  const dePagina = useRef(null);
  if (dePagina.current?.pagina !== pagina) dePagina.current = { pagina, creando: null, ubicacion: "" };
  const suya = dePagina.current;
  // LOS COMENTARIOS DE UN PUNTO SE GUARDAN TODOS JUNTOS, en un solo texto. El que se agrega se suma a lo último que se mandó
  // a guardar, y no a lo que la pantalla ya recibió: con la señal lenta, dos agregados seguidos no se pisan. Van de a uno.
  const hilos = useRef(null);
  if (hilos.current?.de !== o.id) hilos.current = { de: o.id, texto: punto?.acuerdo || "", pendientes: 0, cola: Promise.resolve() };
  else if (!hilos.current.pendientes) hilos.current.texto = punto?.acuerdo || "";
  const hilo = hilos.current;
  useEffect(() => { setCorrigiendo(false); setCorrigiendoComentarios(false); setVerHistorial(false); setCancelando(null); setPorUbicar(null); setSoltandoEn(null); setAvisoDeFotos(""); }, [pagina]);

  // Escape cierra; las flechas pasan de punto, salvo que se esté escribiendo.
  // Desde la ficha se abren cosas que la tapan —una foto, la página del
  // documento, el plano— y que usan las mismas teclas: mientras haya algo
  // encima, la tecla es de eso y la ficha no hace nada. Se escucha una sola
  // vez, al abrir, para que la ficha siempre se entere antes que lo de arriba.
  const raiz = useRef(null);
  const alTeclear = useRef(null);
  alTeclear.current = e => {
    const arriba = document.elementFromPoint?.(window.innerWidth / 2, window.innerHeight / 2);
    if (arriba && raiz.current && !raiz.current.contains(arriba)) return;
    const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "");
    if (e.key === "Escape") onCerrar?.();
    else if (!escribiendo && e.key === "ArrowLeft") onAnterior?.();
    else if (!escribiendo && e.key === "ArrowRight") onSiguiente?.();
  };
  useEffect(() => {
    const tecla = e => alTeclear.current?.(e);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);
  // Mientras la ficha está abierta, lo de atrás no se mueve.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, []);

  const antes = fotos.filter(f => f.momento === "problema"), despues = fotos.filter(f => f.momento === "solucion");
  const tira = [
    ...antes.map(x => ({ ...x, titulo: "Cómo estaba", url: enlaces[x.id] })),
    ...despues.map(x => ({ ...x, titulo: "Cómo quedó", url: enlaces[x.id] })),
  ].filter(x => x.url);
  const mirar = f => onMirar?.(tira, Math.max(0, tira.findIndex(x => x.id === f.id)));
  const fuentes = deDondeSalio(punto?.fuentes, etiquetasDe(documentos));
  const quienes = quienesLaArreglan(o, responsables);
  const comentario = punto?.acuerdo || "";
  const comentarios = comentariosDe(comentario);
  const ingreso = ingresoDe(o, punto), terminacion = terminacionDe(punto, o);
  const anotadoAntes = anotadoAntesDice(punto, fechaCorta);
  // El estado se lee de lo que el punto tiene (estadosDelPunto.js): no se guarda aparte.
  const estado = estadoDelPunto(o, punto || {}), vistos = vistosBuenos(o);
  const leFalta = queLeFaltaDice(o, punto || {}), motivo = motivoDeLaCancelacion(o);
  // Urgente se marca solo mientras está por resolver (Hernán, 26/12/2026: «si ya está terminada ya no es urgente»).
  const urgente = esUrgente(o), sePuedeApurar = estaPorResolver(o);
  const elDia = cuando => fechaCorta(enEcuador(cuando)?.fecha);
  const cancelar = async () => { if (await onHacer?.(() => cancelarElPunto(o, quien, cancelando))) setCancelando(null); };
  // «En espera de confirmación» (Hernán, 26/12/2026) se pone y se saca a mano. Al marcarla terminada o cancelarla, la base la saca sola.
  const ponerEnEspera = async pone => { setEsperando(true); try { await guardar.espera(o, pone); } finally { setEsperando(false); } };
  const enEsperaDesde = estado !== "confirmar" ? "" : [
    punto?.espera_confirmacion_at ? `En espera desde el ${elDia(punto.espera_confirmacion_at)}` : "",
    punto?.espera_confirmacion_nombre ? `la puso ${punto.espera_confirmacion_nombre}` : "",
  ].filter(Boolean).join(": ");
  // «No quedó bien»: el punto vuelve a estar sin terminar, y su terminación ya no vale. Lo que supuso FOREMAN se va solo; lo escrito a mano se vacía.
  const devolver = async motivo => {
    const volvio = await onReabrir?.(motivo);
    if (volvio && (punto?.culmino_fecha || punto?.culmino_hora)) await guardar.realizado(o, "culmino", { fecha: "", hora: "" });
  };
  const sube = puedeAnotar || esMia;

  // ── Pegar y arrastrar ──
  const ladoDe = donde => LADOS.find(l => donde?.closest?.(`.${l.clase}`))?.momento || null;
  const recibir = ({ imagenes = [], otros = 0 }, momento, pegadas) => {
    // Un punto nuevo que todavía no existe: se dice arriba, donde se escribe. Lo de abajo está apagado.
    if (!existe) { guardar.setAviso("Primero escribí qué falta: la foto necesita un punto donde guardarse."); return; }
    if (!sube) return;
    if (!imagenes.length) { setAvisoDeFotos(sinImagenDice({ otros, pegado: pegadas })); return; }
    if (subiendo || ocupado) { setAvisoDeFotos("Esperá a que termine de subir lo anterior y probá de nuevo."); return; }
    setAvisoDeFotos("");
    if (!momento) { setPorUbicar({ imagenes, pegadas }); return; }
    setPorUbicar(null);
    onArchivos?.(momento, imagenes);
  };
  // ⌘V o Ctrl+V con la ficha abierta. Si hay algo encima —una foto, el plano—, lo pegado es de eso.
  const alPegar = useRef(null);
  alPegar.current = ev => {
    const arriba = document.elementFromPoint?.(window.innerWidth / 2, window.innerHeight / 2);
    if (arriba && raiz.current && !raiz.current.contains(arriba)) return;
    const llego = imagenesDe(ev.clipboardData);
    if (!llego.imagenes.length && !llego.otros) return;
    // En un casillero de escribir, el texto gana: lo copiado de una planilla trae texto y también su dibujo.
    if (/^(INPUT|TEXTAREA)$/.test(ev.target?.tagName || "") && traeTexto(ev.clipboardData)) return;
    ev.preventDefault();
    recibir(llego, ladoDe(ev.target) || sobre.current, true);
  };
  useEffect(() => {
    const pegar = ev => alPegar.current?.(ev);
    document.addEventListener("paste", pegar);
    return () => document.removeEventListener("paste", pegar);
  }, []);
  // El botón «Pegar» de una mitad: lee el portapapeles. Donde el navegador no deja, se dice cómo pegar con el teclado.
  const pegarEn = async momento => {
    let copiado = null;
    try { copiado = await navigator.clipboard.read(); } catch { /* no hay cómo leerlo, o no lo dejaron */ }
    if (!copiado) { setAvisoDeFotos(PEGAR_A_MANO); return; }
    let imagenes = [];
    try { imagenes = await imagenesDelPortapapeles(copiado); } catch { /* lo copiado no se pudo abrir */ }
    recibir({ imagenes }, momento, true);
  };
  // Una mitad de «FOTOS» recibe lo que se le suelta encima, y se pinta mientras se arrastra sobre ella.
  const paraSoltar = momento => ({
    onDragEnter: ev => { if (traeArchivos(ev.dataTransfer)) { ev.preventDefault(); setSoltandoEn(momento); } },
    onDragOver: ev => { if (traeArchivos(ev.dataTransfer)) { ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; setSoltandoEn(momento); } },
    onDragLeave: ev => { if (!ev.currentTarget.contains(ev.relatedTarget)) setSoltandoEn(en => (en === momento ? null : en)); },
    onDrop: ev => {
      if (!traeArchivos(ev.dataTransfer)) return;
      ev.preventDefault(); ev.stopPropagation(); setSoltandoEn(null);
      recibir(imagenesDe(ev.dataTransfer), momento, false);
    },
    onMouseEnter: () => { sobre.current = momento; },
    onMouseLeave: () => { if (sobre.current === momento) sobre.current = null; },
  });
  const mitad = momento => ({ minWidth: 0, borderRadius: 8, ...(soltandoEn === momento ? { outline: `2px dashed ${colors.brand}`, outlineOffset: 4, background: colors.brandSoft } : {}) });
  // Lo que se pregunta o se avisa de las fotos tiene que verse, aunque la página esté corrida hacia abajo.
  useEffect(() => { if (porUbicar || avisoDeFotos) lasFotos.current?.scrollIntoView?.({ block: "nearest" }); }, [porUbicar, avisoDeFotos]);
  const escribiendo = nuevo || corrigiendo;
  // Quien anota un punto nuevo dice también si es urgente y quién lo arregla, como en el formulario de antes; después, lo completa quien edita el proyecto.
  const completa = editable || nuevo;

  // ── El punto nuevo: se crea solo, apenas se escribe qué falta ──
  const crear = async campos => {
    const r = await onCrear?.(campos);
    if (!r?.observacion) { guardar.setAviso(`No se pudo guardar el punto «${campos.titulo}»: ${r?.error || "probá de nuevo."}`); return null; }
    guardar.setAviso("");
    return r.observacion;
  };
  const guardarQueFalta = async v => {
    const t = String(v).replace(/\s+/g, " ").trim();
    // Un punto no queda sin texto: vacío, el casillero vuelve a mostrar el que tenía.
    if (!t) return existe || suya.creando ? DESHACER : true;
    if (existe) return guardar.enLaObservacion(o, { titulo: t }, "el texto");
    if (!suya.creando) suya.creando = crear({ titulo: t, ubicacion: suya.ubicacion });
    const pedido = suya.creando;
    const creado = await pedido;
    // No se pudo: el que sigue lo vuelve a intentar.
    if (!creado) { if (suya.creando === pedido) suya.creando = null; return false; }
    // Se siguió escribiendo mientras se creaba: lo de ahora va al punto ya creado.
    return creado.titulo === t ? true : guardar.enLaObservacion(creado, { titulo: t }, "el texto");
  };
  const guardarDonde = async v => {
    const t = String(v).trim();
    const suyo = existe ? o : suya.creando ? await suya.creando : null;
    // Todavía no hay punto: el lugar espera, y va con él cuando se escriba qué falta.
    if (!suyo) { suya.ubicacion = t; return true; }
    return guardar.enLaObservacion(suyo, { ubicacion: t || null }, "el lugar");
  };
  // Enter pasa al casillero que sigue: salir del anterior es lo que lo guarda.
  const alEnter = ev => {
    if (ev.key !== "Enter" || ev.target?.tagName !== "INPUT") return;
    ev.preventDefault();
    const cajas = [...ev.currentTarget.querySelectorAll("input")];
    const sigue = cajas[cajas.indexOf(ev.target) + 1];
    if (sigue) sigue.focus(); else ev.target.blur();
  };
  const agregarComentario = t => {
    const firma = { quien: quien?.name, hoy: hoyLocal() };
    hilo.pendientes += 1;
    const paso = hilo.cola.then(async () => {
      if (!entraOtroComentario(hilo.texto, t, firma)) {
        guardar.setAviso("No entra otro comentario: entre todos llegan hasta 2.000 letras. Acortá alguno con «corregir».");
        return false;
      }
      const antes = hilo.texto, todos = sumarComentario(antes, t, firma);
      hilo.texto = todos;
      const pudo = await guardar.comentario(o, todos);
      if (!pudo) hilo.texto = antes;
      return pudo;
    }).finally(() => { hilo.pendientes -= 1; });
    hilo.cola = paso.catch(() => {});
    return paso;
  };

  const quieto = (texto, vacio = "—") => <div style={{ fontSize: 13, color: texto ? colors.ink : colors.muted, whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.5 }}>{texto || vacio}</div>;
  const campo = (nombre, hijo, ancho = 150) => (
    <label style={{ display: "grid", gap: 3, flex: `1 1 ${ancho}px`, minWidth: 0 }}>
      <span style={rotulo}>{nombre}</span>
      {hijo}
    </label>
  );
  // Mientras el punto nuevo no existe, lo demás está a la vista pero apagado: no tiene dónde guardarse.
  const apagado = existe ? {} : { inert: "", "aria-disabled": true, style: { opacity: 0.45, pointerEvents: "none" } };

  return (
    <div ref={raiz} className="ficha-del-punto" role="dialog" aria-label={existe ? `Ficha del punto ${numero ?? ""}` : "Punto nuevo"} data-nuevo={nuevo ? "si" : undefined}
      // Por debajo del plano (1000), de la página del documento (1200) y de los visores de fotos: todos se abren desde acá.
      // Una foto soltada fuera de las dos mitades no se pierde ni reemplaza la página: se pregunta dónde va.
      onDragOver={ev => { if (traeArchivos(ev.dataTransfer)) ev.preventDefault(); }}
      onDrop={ev => { if (!traeArchivos(ev.dataTransfer)) return; ev.preventDefault(); setSoltandoEn(null); recibir(imagenesDe(ev.dataTransfer), null, false); }}
      style={{ position: "fixed", inset: 0, zIndex: 900, background: colors.bg, display: "flex", flexDirection: "column", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
        {!nuevo && <button onClick={onAnterior} disabled={!onAnterior} aria-label="Punto anterior" title="Punto anterior" style={{ ...flecha, opacity: onAnterior ? 1 : 0.35 }}><ChevronLeft size={15} /></button>}
        {!nuevo && <button onClick={onSiguiente} disabled={!onSiguiente} aria-label="Punto siguiente" title="Punto siguiente" style={{ ...flecha, opacity: onSiguiente ? 1 : 0.35 }}><ChevronRight size={15} /></button>}
        <div style={{ flex: 1, minWidth: 110 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            {existe ? `Punto ${numero ?? "—"}` : "Punto nuevo"}
            {nuevo && existe && <span className="ya-guardado" style={{ fontSize: 10.5, fontWeight: 700, color: colors.success, background: colors.successSoft, borderRadius: 10, padding: "2px 8px", whiteSpace: "nowrap" }}>✓ Guardado</span>}
          </div>
          {!existe && <div style={{ fontSize: 11, color: colors.muted }}>Escribí qué falta: se guarda solo.</div>}
          {existe && !nuevo && lugar && <div style={{ fontSize: 11, color: colors.muted }}>{lugar.i} de {lugar.total}</div>}
        </div>
        {existe && <Estado observacion={o} punto={punto} />}
        {nuevo && <Button variant="outline" size="sm" className="otro-punto" onClick={onOtro}><Plus size={13} /> Otro punto</Button>}
        {nuevo
          ? <Button variant="primary" size="sm" className="listo" onClick={onCerrar}><Check size={13} /> Listo</Button>
          : <Button variant="secondary" size="sm" onClick={onCerrar}><X size={13} /> Cerrar</Button>}
      </div>

      <div key={pagina} style={{ flex: 1, overflow: "auto", WebkitOverflowScrolling: "touch", padding: "12px 12px 28px" }}>
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          {/* Lo que no se pudo guardar se dice arriba y queda a la vista aunque la página esté corrida hacia abajo. */}
          {guardar.aviso && (
            <div role="alert" className="no-se-guardo" style={{ position: "sticky", top: 0, zIndex: 2, fontSize: 12, color: colors.danger, background: colors.dangerSoft,
              border: `1px solid ${colors.dangerBorder}`, borderRadius: 8, padding: "7px 10px", marginBottom: 8, lineHeight: 1.5 }}>{guardar.aviso}</div>
          )}

          {/* 1. LO SOLICITADO */}
          <div className="bloque lo-solicitado" style={bloque}>
            <div style={titulo}>LO SOLICITADO</div>
            {escribiendo && completa ? (
              <div className="los-textos" style={{ display: "grid", gap: 6 }} onKeyDown={alEnter}>
                <Casillero tipo="renglon" foco={nuevo && !existe} largo={500} valor={o.titulo || ""} dice="Qué falta" placeholder="¿Qué falta? Ej: falta sellar la mesada del baño 2"
                  estilo={elPrincipal} onGuardar={guardarQueFalta} />
                <Casillero tipo="renglon" largo={200} valor={o.ubicacion || ""} dice="Dónde" placeholder="¿Dónde? Planta baja, eje 3…" onGuardar={guardarDonde} />
                {existe && !nuevo && (
                  <Casillero largo={4000} valor={o.detalle || ""} dice="Detalle" placeholder="Detalle (si hace falta)"
                    onGuardar={v => guardar.enLaObservacion(o, { detalle: String(v).trim() || null }, "el detalle")} />
                )}
                {!nuevo && <div><button onClick={() => setCorrigiendo(false)} style={enlace}>Listo</button></div>}
              </div>
            ) : (
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere", lineHeight: 1.4 }}>{o.titulo}</div>
                {o.ubicacion && <div style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>{o.ubicacion}</div>}
                {o.detalle && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 5, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{o.detalle}</div>}
              </div>
            )}
            {existe && (
              <div style={{ display: "flex", gap: "4px 8px", flexWrap: "wrap", alignItems: "center", marginTop: 7, fontSize: 11, color: colors.muted }}>
                {completa && sePuedeApurar
                  ? <button className="urgente" aria-pressed={urgente} title="Lo urgente se ve marcado en la lista, y quien lo arregla también lo ve"
                      onClick={() => guardar.enLaObservacion(o, { prioridad: urgente ? "media" : "urgente" }, "si es urgente")}
                      style={{ ...pastilla(urgente), ...(urgente ? { border: `1px solid ${colors.danger}`, background: colors.danger } : {}) }}>
                      Urgente
                    </button>
                  : urgente && <span style={{ fontWeight: 700, color: colors.danger }}>URGENTE</span>}
                {fuentes.length > 0 && <>Salió de {fuentes.map((x, i) => <button key={i} onClick={() => onVer?.(x.documentoId, x.pagina)} title="Abrir esa página del documento" style={sello}>{x.dice}</button>)}</>}
                {editable && !escribiendo && <button onClick={() => setCorrigiendo(true)} style={{ ...enlace, fontWeight: 500 }}>corregir el texto</button>}
              </div>
            )}
            {/* LA CATEGORÍA (Baños, Acabados…): escrita una vez, queda guardada para elegirla de un toque. */}
            {existe && <ElegirCategoria valor={categoriaDe(punto)} puede={completa} corrige={editable} quien={quien} onElegir={nombre => guardar.categoria(o, nombre)} />}
          </div>

          <div className="lo-demas" {...apagado}>
            {/* 2. LAS FOTOS: cómo estaba y cómo quedó, una al lado de la otra. */}
            <div ref={lasFotos} className="bloque fotos" style={bloque}>
              <div style={titulo}>FOTOS</div>
              <div className="lado-a-lado" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 12 }}>
                <div className="como-estaba" data-soltando={soltandoEn === "problema" ? "si" : undefined} style={mitad("problema")} {...(sube ? paraSoltar("problema") : {})}>
                  <div style={{ ...rotulo, marginBottom: 5 }}>CÓMO ESTABA</div>
                  <Fotos cuales={antes} enlaces={enlaces} de="cómo estaba" puedeSubir={sube} puedeQuitar={editable} subiendo={subiendo}
                    onMirar={mirar} onQuitar={onQuitarFoto} onCamara={() => onFoto?.("problema", "camara")} onGaleria={() => onFoto?.("problema", "galeria")} onPegar={() => pegarEn("problema")} />
                </div>
                <div className="como-quedo" data-soltando={soltandoEn === "solucion" ? "si" : undefined} style={mitad("solucion")} {...(sube ? paraSoltar("solucion") : {})}>
                  <div style={{ ...rotulo, marginBottom: 5 }}>CÓMO QUEDÓ</div>
                  <Fotos cuales={despues} enlaces={enlaces} de="cómo quedó" puedeSubir={sube} puedeQuitar={editable} subiendo={subiendo}
                    onMirar={mirar} onQuitar={onQuitarFoto} onCamara={() => onFoto?.("solucion", "camara")} onGaleria={() => onFoto?.("solucion", "galeria")} onPegar={() => pegarEn("solucion")} />
                </div>
              </div>
              {/* Llegó una imagen sin decir a qué mitad va: se pregunta. */}
              {porUbicar && (
                <div className="donde-va" role="group" aria-label="Dónde va lo que llegó"
                  style={{ display: "flex", gap: "6px 8px", flexWrap: "wrap", alignItems: "center", marginTop: 9, background: colors.brandSoft, borderRadius: 8, padding: "8px 10px", fontSize: 12.5, color: colors.ink }}>
                  <span style={{ flex: "1 1 160px", fontWeight: 600 }}>
                    {porUbicar.pegadas ? "Pegaste" : "Soltaste"} {cuantasDice(porUbicar.imagenes.length, porUbicar.pegadas)}. ¿Dónde {porUbicar.imagenes.length === 1 ? "va" : "van"}?
                  </span>
                  {LADOS.map(l => (
                    <Button key={l.momento} variant="primary" size="sm" disabled={!!subiendo || ocupado} onClick={() => recibir({ imagenes: porUbicar.imagenes }, l.momento, porUbicar.pegadas)}>{l.dice}</Button>
                  ))}
                  <button onClick={() => setPorUbicar(null)} style={enlace}>No {porUbicar.pegadas ? "pegarla" : "subirla"}{porUbicar.imagenes.length === 1 ? "" : "s"}</button>
                </div>
              )}
              {avisoDeFotos && <div role="alert" className="aviso-de-fotos" style={{ ...chico, color: colors.danger, marginTop: 6 }}>{avisoDeFotos}</div>}
              {subiendo && <div style={{ ...chico, marginTop: 5 }}>{subiendo}</div>}
              {sube && <div className="como-sumar-fotos" style={{ ...chico, marginTop: 6 }}>También podés arrastrar fotos hasta acá, o copiar una captura de pantalla y pegarla.</div>}
            </div>

            {/* 3. EL INGRESO Y LA TERMINACIÓN, cada uno con su fecha y su hora. */}
            <div className="bloque ingreso-y-terminacion" style={bloque}>
              <div className="lado-a-lado" style={{ display: "flex", gap: "12px 18px", flexWrap: "wrap" }}>
                <div className="ingreso" style={{ flex: "1 1 250px", minWidth: 0 }}>
                  <div style={titulo}>INGRESO</div>
                  {editable ? (
                    <div className="momento" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      {campo("FECHA", <Casillero tipo="fecha" valor={ingreso.fecha} dice="Fecha de ingreso" onGuardar={v => guardar.enLaObservacion(o, { fecha_limite: v || null }, "la fecha de ingreso")} />, 150)}
                      {campo("HORA", <Casillero tipo="hora" valor={ingreso.hora} dice="Hora de ingreso" onGuardar={v => guardar.horario(o, "ingreso", v)} />, 110)}
                    </div>
                  ) : quieto(momentoDice(ingreso, fechaCorta))}
                </div>
                <div className="terminacion" style={{ flex: "1 1 250px", minWidth: 0 }}>
                  <div style={titulo}>TERMINACIÓN</div>
                  {editable
                    ? <Momento momento={terminacion} de="terminación" rotulos={{ fecha: "FECHA", hora: "HORA" }} onGuardar={campos => guardar.realizado(o, "culmino", campos)} />
                    : quieto(momentoDice(terminacion, fechaCorta))}
                  {/* De dónde salió, debajo de sus casilleros: así no se lee como si hablara del ingreso. */}
                  <div className="de-donde-salio-la-terminacion" style={{ ...chico, marginTop: 6 }}>
                    {deDondeSalioCulminoDice(terminacion, { quienLoMarco: o.resuelta_nombre, quienLoEscribio: punto?.culmino_nombre, cuando: punto?.culmino_at ? fechaCorta(enEcuador(punto.culmino_at)?.fecha) : "", corrige: editable })}
                  </div>
                </div>
              </div>
              {terminaAntesDeIngresar(o, punto) && <div role="note" className="termina-antes" style={{ fontSize: 11.5, color: colors.danger, marginTop: 6 }}>La terminación es anterior al ingreso: revisá las fechas.</div>}
              {anotadoAntes && <div className="anotado-antes" style={{ ...chico, marginTop: 2 }}>Anotado antes: {anotadoAntes}.</div>}
            </div>

            {/* 4. ASIGNACIÓN */}
            <div className="bloque asignacion" style={bloque}>
              <div style={titulo}>ASIGNACIÓN</div>
              {quieto(quienes.join(", "), "Todavía no tiene quién lo arregle.")}
              {completa && existe && (
                <div style={{ marginTop: 7 }}>
                  <EligiendoQuien titulo="" observacion={o} responsables={responsables} users={users}
                    onGente={gente => guardar.gente(o, gente)}
                    onExterno={t => guardar.enLaObservacion(o, { responsable_externo: String(t).trim() || null }, "el Externo")} />
                </div>
              )}
            </div>

            {/* 5. COMENTARIOS: un solo casillero, y cada uno que se agrega queda en la lista. */}
            <div className="bloque comentarios" style={bloque}>
              <div style={titulo}>COMENTARIOS</div>
              {corrigiendoComentarios ? (
                <>
                  <Casillero valor={comentario} dice="Comentarios" placeholder="Un comentario por renglón" estilo={{ minHeight: 62, fontSize: 13 }} onGuardar={t => guardar.comentario(o, t)} />
                  <div style={{ marginTop: 4 }}><button onClick={() => setCorrigiendoComentarios(false)} style={enlace}>Listo</button></div>
                </>
              ) : (
                <>
                  {comentarios.map((t, i) => (
                    <div key={i} className="comentario" style={{ fontSize: 13, color: colors.ink, padding: "5px 0", borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", overflowWrap: "anywhere", lineHeight: 1.45 }}>{t}</div>
                  ))}
                  {!comentarios.length && !sube && quieto("")}
                  {sube && existe && <AgregarComentario onAgregar={agregarComentario} />}
                </>
              )}
              <div style={{ ...chico, marginTop: 5, display: "flex", gap: "2px 8px", flexWrap: "wrap" }}>
                <span>Los ve el cliente en su enlace.</span>
                {editable && comentarios.length > 0 && !corrigiendoComentarios && <button onClick={() => setCorrigiendoComentarios(true)} style={{ ...enlace, fontWeight: 500 }}>corregir</button>}
                {notas.length > 0 && <button className="ver-el-historial" onClick={() => setVerHistorial(v => !v)} aria-expanded={verHistorial} style={{ ...enlace, fontWeight: 500 }}>{verHistorial ? "ocultar el historial" : `historial (${notas.length})`}</button>}
              </div>
              {/* Lo que fue pasando con el punto: quién lo devolvió y por qué, quién lo marcó terminado. No lo ve el cliente. */}
              {verHistorial && notas.map(x => (
                <div key={x.id} className="del-historial" style={{ fontSize: 12, color: colors.inkSoft, padding: "4px 0", borderTop: `1px solid ${colors.neutralSoft}`, overflowWrap: "anywhere" }}>
                  <span style={{ color: x.de_cliente ? colors.brand : colors.muted, fontWeight: 600 }}>{x.autor_nombre || "—"}{x.de_cliente ? " (cliente)" : ""}</span>{" "}{x.texto}
                </div>
              ))}
            </div>

            {/* 6. EL ESTADO: uno de los seis, lo que le falta para pasar al que sigue, y los pasos. */}
            <div className="bloque estado" style={bloque}>
              <div style={titulo}>ESTADO</div>
              <div className="el-estado" style={{ display: "flex", gap: "4px 8px", alignItems: "baseline", flexWrap: "wrap" }}>
                <Estado observacion={o} punto={punto} />
                <span style={{ fontSize: 12, color: colors.inkSoft }}>{existe ? ESTADOS_DEL_PUNTO[estado].pista : "Así empieza cada punto."}</span>
              </div>
              {existe && leFalta && <div className="que-le-falta" style={{ fontSize: 12, fontWeight: 600, color: vistos.cliente === "no" && estado === "terminada" ? colors.warning : colors.ink, marginTop: 4 }}>{leFalta}.</div>}
              {estado === "abierta" && <div style={{ ...chico, marginTop: 2 }}>Con su fecha y su hora de ingreso pasa sola a «Se está ejecutando».</div>}
              {estado === "confirmar" && (enEsperaDesde || editable || esMia) && (
                <div className="en-espera-desde" style={{ ...chico, marginTop: 2 }}>
                  {enEsperaDesde ? `${enEsperaDesde}. ` : ""}{editable || esMia ? "Cuando llegue la confirmación, tocá «Ya se confirmó»." : ""}
                </div>
              )}

              {/* Sin terminar: se marca terminada, se pone en espera de confirmación —o se saca—, o se cancela. */}
              {existe && !estaTerminado(o) && estado !== "cancelada" && cancelando === null && (editable || esMia) && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                  <Button variant="primary" size="sm" disabled={ocupado}
                    onClick={() => { if (!despues.length && !window.confirm("No hay foto de cómo quedó. ¿Marcarla terminada igual?")) return; onResuelta?.(); }}>
                    <Check size={12} /> Terminada
                  </Button>
                  {estado === "confirmar"
                    ? <Button variant="secondary" size="sm" disabled={ocupado || esperando} onClick={() => ponerEnEspera(false)}><Check size={12} /> Ya se confirmó</Button>
                    : <Button variant="secondary" size="sm" disabled={ocupado || esperando} onClick={() => ponerEnEspera(true)}><Hourglass size={12} /> En espera de confirmación</Button>}
                  {editable && <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setCancelando("")}><Ban size={12} /> No se hace: cancelarla</Button>}
                </div>
              )}
              {cancelando !== null && (
                <div className="cancelar-el-punto" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 10 }}>
                  <div style={{ ...rotulo, marginBottom: 4 }}>¿POR QUÉ NO SE HACE?</div>
                  <textarea aria-label="Por qué no se hace" rows={2} value={cancelando} maxLength={1000} autoFocus onChange={ev => setCancelando(ev.target.value)}
                    placeholder="El motivo. Lo ven el cliente y quien lo arregla." style={{ ...casillero, resize: "vertical" }} />
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7 }}>
                    <Button variant="primary" size="sm" disabled={ocupado} onClick={cancelar}><Ban size={12} /> Cancelarla: no se hace</Button>
                    <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => setCancelando(null)}>No cancelar</Button>
                  </div>
                  <div style={{ ...chico, marginTop: 6 }}>Deja de contar en lo que falta y queda en la lista, marcada como cancelada. Se puede volver a abrir.</div>
                </div>
              )}

              {/* Terminada o cerrada: los dos vistos buenos. */}
              {estaTerminado(o) && (
                <div className="vistos-buenos" style={{ display: "grid", gap: 10, marginTop: 12 }}>
                  <div className="visto-bueno nuestro" data-dado={vistos.nuestro ? "si" : "no"}>
                    <div style={{ ...rotulo, marginBottom: 2 }}>NUESTRO VISTO BUENO</div>
                    {vistos.nuestro
                      ? <div style={{ fontSize: 12.5, color: colors.success }}>Lo dio {o.verificada_nombre || "—"}{o.verificada_at ? ` el ${elDia(o.verificada_at)}` : ""}.</div>
                      : <div style={{ fontSize: 12.5, color: colors.inkSoft }}>Falta.{editable ? "" : " Lo da quien edita el proyecto."}</div>}
                    {editable && !vistos.nuestro && (
                      <div style={{ marginTop: 6 }}>
                        <Button variant="primary" size="sm" disabled={ocupado} onClick={onVerificar}><Eye size={12} /> La fui a ver: doy el visto bueno</Button>
                      </div>
                    )}
                  </div>
                  <div className="visto-bueno del-cliente" data-dado={vistos.cliente}>
                    <div style={{ ...rotulo, marginBottom: 2 }}>VISTO BUENO DEL CLIENTE</div>
                    {vistos.cliente === "si" && <div style={{ fontSize: 12.5, color: colors.success }}>Lo dio el {elDia(o.cliente_visto_at)}, desde su enlace.</div>}
                    {vistos.cliente === "no" && (
                      <div style={{ fontSize: 12.5, color: colors.warning, overflowWrap: "anywhere" }}>
                        Dijo que todavía no, el {elDia(o.cliente_visto_at)}{o.cliente_nota ? `: «${o.cliente_nota}»` : "."}
                      </div>
                    )}
                    {vistos.cliente === "falta" && (
                      <div style={{ fontSize: 12.5, color: colors.inkSoft }}>
                        Falta. Lo da él desde su enlace.{o.cliente_visto_at ? " Lo que contestó antes fue de la vez anterior: se le vuelve a preguntar." : ""}
                      </div>
                    )}
                    {vistos.cliente === "no_lo_ve" && <div style={{ fontSize: 12.5, color: colors.inkSoft }}>No hace falta: este punto no se le muestra al cliente.</div>}
                  </div>
                  {editable && estado === "terminada" && (
                    <div>
                      <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => { const m = window.prompt("¿Qué sigue mal?", ""); if (m !== null) devolver(m); }}>
                        <RotateCcw size={12} /> No quedó bien
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {/* Cancelada: por qué, y volver a abrirla. */}
              {estado === "cancelada" && (
                <div className="cancelada" style={{ marginTop: 10 }}>
                  <div style={{ ...rotulo, marginBottom: 3 }}>POR QUÉ NO SE HACE</div>
                  {editable
                    ? <Casillero valor={motivo} dice="Por qué no se hace" placeholder="El motivo. Lo ven el cliente y quien lo arregla." estilo={{ minHeight: 44, fontSize: 13 }}
                      onGuardar={t => guardar.enLaObservacion(o, { cierre_nota: String(t).replace(/\s+/g, " ").trim() || null }, "el motivo")} />
                    : quieto(motivo, "Sin motivo")}
                  {editable && (
                    <div style={{ marginTop: 8 }}>
                      <Button variant="secondary" size="sm" disabled={ocupado} onClick={() => onHacer?.(() => volverAAbrirElPunto(o, quien))}><RotateCcw size={12} /> Volver a abrirla: sí se hace</Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Lo demás de la tarjeta de siempre: el plano y las consultas. */}
            {children}

            {editable && existe && (
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "4px 2px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, cursor: "pointer" }}>
                  <input type="checkbox" checked={!!o.visible_cliente} onChange={ev => onVisible?.(ev.target.checked)} />
                  La ve el cliente
                </label>
                {!cerrada && (
                  <button onClick={() => { if (window.confirm(`¿Borrar "${o.titulo}"? Se van también sus fotos.`)) onBorrar?.(); }}
                    style={{ marginLeft: "auto", background: "none", border: "none", color: colors.danger, fontSize: 12, cursor: "pointer", fontFamily: colors.font }}>
                    Borrar el punto
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * La ficha, cuando hay un punto abierto o uno nuevo; si no, nada. La pantalla
 * la tiene puesta desde que se entra al punch list: así abrir un punto —o la
 * página de uno nuevo— no espera a que llegue este archivo, y el casillero
 * aparece en el mismo toque (en el iPad, el teclado sale solo así).
 */
export default function FichaDelPunto(props) {
  if (!props.observacion && !props.nuevo) return null;
  return <LaFicha {...props} />;
}
