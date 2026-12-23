import { useEffect, useRef, useState } from "react";
import { Ban, Camera, Check, ChevronLeft, ChevronRight, Eye, ImagePlus, RotateCcw, X } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { deDondeSalio, etiquetasDe } from "./reglasDeDocumentos";
import { horaCorta } from "./horario";
import { realizacionDe, culminoDe, deDondeSalioCulminoDice, culminoAntesDeLaRealizacion, enEcuador } from "./realizacion";
import { quienesLaArreglan } from "./listaDeEntrega";
import { ESTADOS_DEL_PUNTO, estadoDelPunto, vistosBuenos, estaTerminado, queLeFaltaDice, motivoDeLaCancelacion } from "./estadosDelPunto";
import { cancelarElPunto, volverAAbrirElPunto } from "./datosDeEstados";
import { fechaCorta } from "../planos/marcas";
import { Casillero, Momento, EligiendoQuien, Estado, useGuardarDelPunto, rotulo, enlace, casillero, sello } from "./Casilleros";

// LA FICHA DE CADA PENDIENTE DEL PUNCH LIST (Hernán, 22/12/2026: «está el
// listado, abrís el listado y se abre una ficha de cada pendiente, en donde
// está lo solicitado, fecha, asignación, comentario y cómo quedó…», «y mejorar
// bajo tu criterio»).
//
// Todo lo de un punto en un solo lugar, en el orden en que él lo dijo:
//
//   1. LO SOLICITADO   qué falta, dónde, de qué documento y página salió, y
//                      sus fotos de cómo estaba: las que hagan falta («se debe
//                      poder poner más de una foto por cada observación»).
//   2. FECHA           y la hora de ingreso y de salida de quien va a hacer el
//                      trabajo («cada actividad debe tener hora de ingreso y
//                      de salida»).
//   3. ASIGNACIÓN      quién lo arregla: del equipo, o un contratista.
//   4. COMENTARIO      lo que se quedó con el cliente sobre ese punto —es el
//                      «acuerdo» de la migración 520, y lo ve el cliente—, y
//                      las notas de lo que se fue conversando.
//   5. REALIZACIÓN     lo que pasó: la fecha y la hora en que se hizo y en que
//                      culminó («Hay que poner fecha de realización y hora de
//                      realización. TAMBIÉN puede suponer cuándo y hora que se
//                      culminó»). «Culminó» lo pone FOREMAN cuando el punto se
//                      marca terminado, y se corrige acá (realizacion.js).
//   6. CÓMO QUEDÓ      las fotos del después, su ESTADO —uno de los cinco de
//                      estadosDelPunto.js— con lo que le falta para pasar al
//                      que sigue, y los pasos: terminada, los dos vistos buenos
//                      (el nuestro se da acá; el del cliente, en su enlace),
//                      «No quedó bien», y cancelarla con su motivo («Cancelada,
//                      no se hace»). El estado no se elige: se lee de lo que el
//                      punto tiene. Con su fecha y su hora pasa sola de
//                      «Abierta» a «Se está ejecutando».
//
// SE GUARDA SOLO: cada casillero al salir de él, al dejar de escribir un
// momento y al cerrar la ficha o pasar a otro punto (Casilleros.jsx). No hay
// botón de guardar ni nada obligatorio.
//
// De un punto se pasa al anterior o al siguiente sin volver a la lista.
//
// Lo que ya hacía la tarjeta —subir y sacar fotos, anotar, marcar terminada,
// dar el visto bueno, el plano, las consultas— lo sigue haciendo la pantalla de
// Observaciones: acá llega por `on…` y por `children`. Nada de eso se hizo de
// nuevo. Lo único de acá es cancelar y volver a abrir (datosDeEstados.js), que
// se guarda con `onHacer`, el mismo de los demás pasos.

const bloque = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "12px 13px", marginBottom: 10 };
const titulo = { ...rotulo, fontSize: 10.5, color: colors.brand, marginBottom: 8 };
const chico = { fontSize: 11.5, color: colors.muted, lineHeight: 1.5 };
const flecha = { background: "none", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "5px 7px", cursor: "pointer", display: "flex", color: colors.ink };
const paraFoto = { background: colors.bg, border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "9px 12px", color: colors.inkSoft, fontSize: 12, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 };

/** Las fotos de un momento —cómo estaba o cómo quedó—, con cómo sumar más. */
function Fotos({ cuales, enlaces, dice, puedeSubir, puedeQuitar, subiendo, onMirar, onQuitar, onCamara, onGaleria }) {
  return (
    <div className="fotos-de-la-ficha">
      {cuales.length > 0 ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 6, marginBottom: 7 }}>
          {cuales.map(f => (
            <div key={f.id} style={{ position: "relative" }}>
              {enlaces[f.id]
                ? <img src={enlaces[f.id]} alt={f.descripcion || dice} title={f.descripcion || undefined} onClick={() => onMirar?.(f)}
                    style={{ width: "100%", height: 92, objectFit: "cover", borderRadius: 7, border: `1px solid ${colors.border}`, display: "block", cursor: "zoom-in" }} />
                : <div style={{ width: "100%", height: 92, borderRadius: 7, background: colors.neutralSoft }} />}
              {puedeQuitar && (
                <button onClick={() => { if (window.confirm("¿Quitar esta foto?")) onQuitar?.(f); }} aria-label="Quitar esta foto"
                  style={{ position: "absolute", top: 4, right: 4, background: "rgba(17,24,39,0.7)", border: "none", borderRadius: 5, color: "#fff", cursor: "pointer", display: "flex", padding: 3 }}>
                  <X size={11} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : <div style={{ ...chico, marginBottom: 7 }}>Todavía no tiene {dice.toLowerCase()}.</div>}
      {puedeSubir && (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button disabled={!!subiendo} onClick={onCamara} style={{ ...paraFoto, flex: "1 1 130px" }}><Camera size={13} /> Sacar una foto</button>
            <button disabled={!!subiendo} onClick={onGaleria} style={{ ...paraFoto, flex: "1 1 130px" }}><ImagePlus size={13} /> Elegir fotos</button>
          </div>
          <div style={{ ...chico, marginTop: 4 }}>{subiendo || "Podés poner todas las que hagan falta: con «Elegir fotos» entran varias de una vez."}</div>
        </>
      )}
    </div>
  );
}

/**
 * @param observacion  el punto
 * @param numero       su número en la lista
 * @param lugar        { i, total }: cuál es entre los que se están viendo
 * @param punto        { acuerdo, acuerdo_nombre, acuerdo_at, hora_ingreso, hora_salida, realizacion_fecha, realizacion_hora, culmino_fecha, culmino_hora, fuentes } o nada
 * @param fotos        las de este punto: [{ id, momento, descripcion }]
 * @param notas        lo que se fue conversando: [{ id, texto, autor_nombre, de_cliente }]
 * @param puedeAnotar  entra al proyecto: sube fotos y anota
 * @param editable     edita el proyecto: completa, da el visto bueno, cancela, borra
 * @param esMia        le toca arreglarlo: sube sus fotos y lo marca terminado
 * @param onHacer      (fn) guarda un paso: avisa si falla y vuelve a cargar; devuelve si se pudo
 * @param cerrada      la lista está cerrada: el punto ya no se borra
 * @param subiendo     texto mientras suben fotos («Subiendo 2 de 5…»), o nada
 * @param onFoto       (momento, "camara" | "galeria") abrir la cámara o la galería
 * @param children     lo demás de la tarjeta de siempre: el plano y las consultas
 */
export default function FichaDelPunto({
  observacion: o, numero = null, lugar = null, punto = null, puntos = {}, numeros = {}, documentos = [], responsables = {}, users = [],
  fotos = [], enlaces = {}, notas = [], quien = null, puedeAnotar = false, editable = false, esMia = false, cerrada = false, ocupado = false, subiendo = "",
  onCerrar, onAnterior, onSiguiente, onCambio, onPunto, onVer, onMirar, onFoto, onQuitarFoto, onAnotar,
  onResuelta, onVerificar, onReabrir, onHacer, onVisible, onBorrar, children,
}) {
  const guardar = useGuardarDelPunto({ quien, numeros, puntos, onCambio, onPunto });
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [nota, setNota] = useState("");
  // Cancelarla se pregunta acá mismo, con el motivo: nada, o lo que se va escribiendo.
  const [cancelando, setCancelando] = useState(null);
  useEffect(() => { setCorrigiendo(false); setNota(""); setCancelando(null); }, [o?.id]);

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

  if (!o) return null;
  const antes = fotos.filter(f => f.momento === "problema"), despues = fotos.filter(f => f.momento === "solucion");
  const tira = [
    ...antes.map(x => ({ ...x, titulo: "Cómo estaba", url: enlaces[x.id] })),
    ...despues.map(x => ({ ...x, titulo: "Cómo quedó", url: enlaces[x.id] })),
  ].filter(x => x.url);
  const mirar = f => onMirar?.(tira, Math.max(0, tira.findIndex(x => x.id === f.id)));
  const fuentes = deDondeSalio(punto?.fuentes, etiquetasDe(documentos));
  const quienes = quienesLaArreglan(o, responsables);
  const comentario = punto?.acuerdo || "";
  const entra = horaCorta(punto?.hora_ingreso), sale = horaCorta(punto?.hora_salida);
  const realizacion = realizacionDe(punto), culmino = culminoDe(punto, o);
  // El estado se lee de lo que el punto tiene (estadosDelPunto.js): no se guarda aparte.
  const estado = estadoDelPunto(o, punto || {}), vistos = vistosBuenos(o);
  const leFalta = queLeFaltaDice(o, punto || {}), motivo = motivoDeLaCancelacion(o);
  const elDia = cuando => fechaCorta(enEcuador(cuando)?.fecha);
  const cancelar = async () => { if (await onHacer?.(() => cancelarElPunto(o, quien, cancelando))) setCancelando(null); };
  // «No quedó bien»: el punto vuelve a estar sin terminar y ya no culminó. Lo que supuso FOREMAN se va solo; lo escrito a mano se vacía.
  const devolver = async motivo => {
    const volvio = await onReabrir?.(motivo);
    if (volvio && (punto?.culmino_fecha || punto?.culmino_hora)) await guardar.realizado(o, "culmino", { fecha: "", hora: "" });
  };
  const sube = puedeAnotar || esMia;
  const anotar = async () => { const t = nota.trim(); if (!t) return; setNota(""); await onAnotar?.(t); };
  const quieto = (texto, vacio = "—") => <div style={{ fontSize: 13, color: texto ? colors.ink : colors.muted, whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.5 }}>{texto || vacio}</div>;
  const campo = (nombre, hijo, ancho = 150) => (
    <label style={{ display: "grid", gap: 3, flex: `1 1 ${ancho}px`, minWidth: 0 }}>
      <span style={rotulo}>{nombre}</span>
      {hijo}
    </label>
  );

  return (
    <div ref={raiz} className="ficha-del-punto" role="dialog" aria-label={`Ficha del punto ${numero ?? ""}`}
      // Por debajo del plano (1000), de la página del documento (1200) y de los visores de fotos: todos se abren desde acá.
      style={{ position: "fixed", inset: 0, zIndex: 900, background: colors.bg, display: "flex", flexDirection: "column", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
        <button onClick={onAnterior} disabled={!onAnterior} aria-label="Punto anterior" title="Punto anterior" style={{ ...flecha, opacity: onAnterior ? 1 : 0.35 }}><ChevronLeft size={15} /></button>
        <button onClick={onSiguiente} disabled={!onSiguiente} aria-label="Punto siguiente" title="Punto siguiente" style={{ ...flecha, opacity: onSiguiente ? 1 : 0.35 }}><ChevronRight size={15} /></button>
        <div style={{ flex: 1, minWidth: 110 }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink }}>Punto {numero ?? "—"}</div>
          {lugar && <div style={{ fontSize: 11, color: colors.muted }}>{lugar.i} de {lugar.total}</div>}
        </div>
        <Estado observacion={o} punto={punto} />
        <Button variant="secondary" size="sm" onClick={onCerrar}><X size={13} /> Cerrar</Button>
      </div>

      <div key={o.id} style={{ flex: 1, overflow: "auto", WebkitOverflowScrolling: "touch", padding: "12px 12px 28px" }}>
        <div style={{ maxWidth: 760, margin: "0 auto" }}>
          {guardar.aviso && <div role="alert" style={{ fontSize: 12, color: colors.danger, marginBottom: 8, lineHeight: 1.5 }}>{guardar.aviso}</div>}

          {/* 1. LO SOLICITADO */}
          <div className="bloque lo-solicitado" style={bloque}>
            <div style={titulo}>LO SOLICITADO</div>
            {corrigiendo ? (
              <div style={{ display: "grid", gap: 6, marginBottom: 8 }}>
                <Casillero tipo="renglon" largo={500} valor={o.titulo || ""} dice="Qué falta" placeholder="¿Qué falta?"
                  onGuardar={v => (String(v).trim() ? guardar.enLaObservacion(o, { titulo: String(v).trim() }, "el texto") : false)} />
                <Casillero tipo="renglon" largo={200} valor={o.ubicacion || ""} dice="Dónde" placeholder="¿Dónde?"
                  onGuardar={v => guardar.enLaObservacion(o, { ubicacion: String(v).trim() || null }, "el lugar")} />
                <Casillero largo={4000} valor={o.detalle || ""} dice="Detalle" placeholder="Detalle (si hace falta)"
                  onGuardar={v => guardar.enLaObservacion(o, { detalle: String(v).trim() || null }, "el detalle")} />
                <div><button onClick={() => setCorrigiendo(false)} style={enlace}>Listo</button></div>
              </div>
            ) : (
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere", lineHeight: 1.4 }}>{o.titulo}</div>
                {o.ubicacion && <div style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>{o.ubicacion}</div>}
                {o.detalle && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 5, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{o.detalle}</div>}
                <div style={{ display: "flex", gap: "4px 8px", flexWrap: "wrap", alignItems: "center", marginTop: 6, fontSize: 11, color: colors.muted }}>
                  {fuentes.length > 0 && <>Salió de {fuentes.map((x, i) => <button key={i} onClick={() => onVer?.(x.documentoId, x.pagina)} title="Abrir esa página del documento" style={sello}>{x.dice}</button>)}</>}
                  {editable && <button onClick={() => setCorrigiendo(true)} style={{ ...enlace, fontWeight: 500 }}>corregir el texto</button>}
                </div>
              </div>
            )}
            <div style={{ ...rotulo, marginBottom: 5 }}>CÓMO ESTABA</div>
            <Fotos cuales={antes} enlaces={enlaces} dice="Foto de cómo estaba" puedeSubir={sube} puedeQuitar={editable} subiendo={subiendo}
              onMirar={mirar} onQuitar={onQuitarFoto} onCamara={() => onFoto?.("problema", "camara")} onGaleria={() => onFoto?.("problema", "galeria")} />
          </div>

          {/* 2. FECHA, y el horario de quien va a hacer el trabajo */}
          <div className="bloque fecha-y-horario" style={bloque}>
            <div style={titulo}>FECHA Y HORARIO</div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {campo("FECHA", editable
                ? <Casillero tipo="fecha" valor={o.fecha_limite || ""} dice="Fecha" onGuardar={v => guardar.enLaObservacion(o, { fecha_limite: v || null }, "la fecha")} />
                : quieto(o.fecha_limite ? fechaCorta(o.fecha_limite) : ""), 150)}
              {campo("HORA DE INGRESO", editable
                ? <Casillero tipo="hora" valor={entra} dice="Hora de ingreso" onGuardar={v => guardar.horario(o, "ingreso", v)} />
                : quieto(entra), 110)}
              {campo("HORA DE SALIDA", editable
                ? <Casillero tipo="hora" valor={sale} dice="Hora de salida" onGuardar={v => guardar.horario(o, "salida", v)} />
                : quieto(sale), 110)}
            </div>
            <div style={{ ...chico, marginTop: 6 }}>El horario es el de quien va a hacer el trabajo. Lo ve el cliente en su enlace, junto con la fecha.</div>
          </div>

          {/* 3. ASIGNACIÓN */}
          <div className="bloque asignacion" style={bloque}>
            <div style={titulo}>ASIGNACIÓN</div>
            {quieto(quienes.join(", "), "Todavía no tiene quién lo arregle.")}
            {editable && (
              <div style={{ marginTop: 7 }}>
                <EligiendoQuien titulo="" observacion={o} responsables={responsables} users={users}
                  onGente={gente => guardar.gente(o, gente)}
                  onExterno={t => guardar.enLaObservacion(o, { responsable_externo: String(t).trim() || null }, "el contratista")} />
              </div>
            )}
          </div>

          {/* 4. COMENTARIO */}
          <div className="bloque comentario" style={bloque}>
            <div style={titulo}>COMENTARIO</div>
            {editable
              ? <Casillero valor={comentario} dice="Comentario" placeholder="Lo que se quedó con el cliente sobre este punto" estilo={{ minHeight: 62, fontSize: 13 }} onGuardar={t => guardar.comentario(o, t)} />
              : quieto(comentario)}
            <div style={{ ...chico, marginTop: 4 }}>
              Lo ve el cliente en su enlace.{punto?.acuerdo && punto?.acuerdo_nombre ? ` Lo escribió ${punto.acuerdo_nombre}${punto.acuerdo_at ? ` el ${fechaCorta(punto.acuerdo_at)}` : ""}.` : ""}
            </div>
            {(notas.length > 0 || sube) && <div style={{ ...rotulo, margin: "10px 0 4px" }}>NOTAS DE LO QUE SE CONVERSÓ</div>}
            {notas.map(x => (
              <div key={x.id} style={{ fontSize: 12, color: colors.ink, padding: "4px 0", borderTop: `1px solid ${colors.neutralSoft}`, overflowWrap: "anywhere" }}>
                <span style={{ color: x.de_cliente ? colors.brand : colors.muted, fontWeight: 600 }}>{x.autor_nombre || "—"}{x.de_cliente ? " (cliente)" : ""}</span>{" "}{x.texto}
              </div>
            ))}
            {sube && (
              <div style={{ display: "flex", gap: 6, marginTop: 5 }}>
                <input value={nota} onChange={ev => setNota(ev.target.value)} onKeyDown={ev => { if (ev.key === "Enter") anotar(); }}
                  placeholder="Anotar algo…" aria-label="Anotar algo" style={{ ...casillero, flex: 1, minWidth: 0 }} />
                <Button variant="outline" size="sm" disabled={!nota.trim()} onClick={anotar}>Anotar</Button>
              </div>
            )}
          </div>

          {/* 5. LA REALIZACIÓN y cuándo culminó: lo que pasó. La fecha y el horario de arriba son lo planificado. */}
          <div className="bloque realizacion" style={bloque}>
            <div style={titulo}>REALIZACIÓN</div>
            {editable
              ? <Momento momento={realizacion} de="realización" rotulos={{ fecha: "FECHA DE REALIZACIÓN", hora: "HORA DE REALIZACIÓN" }} onGuardar={campos => guardar.realizado(o, "realizacion", campos)} />
              : (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {campo("FECHA DE REALIZACIÓN", quieto(realizacion.fecha ? fechaCorta(realizacion.fecha) : ""), 150)}
                  {campo("HORA DE REALIZACIÓN", quieto(realizacion.hora), 110)}
                </div>
              )}
            <div style={{ ...titulo, marginTop: 12 }}>CULMINÓ</div>
            {editable
              ? <Momento momento={culmino} de="cuando culminó" rotulos={{ fecha: "FECHA EN QUE CULMINÓ", hora: "HORA EN QUE CULMINÓ" }} onGuardar={campos => guardar.realizado(o, "culmino", campos)} />
              : (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {campo("FECHA EN QUE CULMINÓ", quieto(culmino.fecha ? fechaCorta(culmino.fecha) : ""), 150)}
                  {campo("HORA EN QUE CULMINÓ", quieto(culmino.hora), 110)}
                </div>
              )}
            {culminoAntesDeLaRealizacion(punto, o) && <div role="note" className="culmino-antes" style={{ fontSize: 11.5, color: colors.danger, marginTop: 6 }}>Culminó antes de la realización: revisá las fechas.</div>}
            <div className="de-donde-salio-culmino" style={{ ...chico, marginTop: 6 }}>
              {[deDondeSalioCulminoDice(culmino, { quienLoMarco: o.resuelta_nombre, quienLoEscribio: punto?.culmino_nombre, cuando: punto?.culmino_at ? fechaCorta(enEcuador(punto.culmino_at)?.fecha) : "", corrige: editable }),
                "La realización y cuándo culminó los ve el cliente en su enlace."].filter(Boolean).join(" ")}
            </div>
          </div>

          {/* 6. CÓMO QUEDÓ: las fotos del después, el estado con lo que le falta, y los pasos. */}
          <div className="bloque como-quedo" style={bloque}>
            <div style={titulo}>CÓMO QUEDÓ</div>
            <Fotos cuales={despues} enlaces={enlaces} dice="Foto de cómo quedó" puedeSubir={sube} puedeQuitar={editable} subiendo={subiendo}
              onMirar={mirar} onQuitar={onQuitarFoto} onCamara={() => onFoto?.("solucion", "camara")} onGaleria={() => onFoto?.("solucion", "galeria")} />

            <div className="el-estado" style={{ display: "flex", gap: "4px 8px", alignItems: "baseline", flexWrap: "wrap", marginTop: 12 }}>
              <Estado observacion={o} punto={punto} />
              <span style={{ fontSize: 12, color: colors.inkSoft }}>{ESTADOS_DEL_PUNTO[estado].pista}</span>
            </div>
            {leFalta && <div className="que-le-falta" style={{ fontSize: 12, fontWeight: 600, color: vistos.cliente === "no" && estado === "terminada" ? colors.warning : colors.ink, marginTop: 4 }}>{leFalta}.</div>}
            {estado === "abierta" && <div style={{ ...chico, marginTop: 2 }}>Con su fecha y su hora de ingreso pasa sola a «Se está ejecutando».</div>}

            {/* Sin terminar: se marca terminada, o se cancela. */}
            {!estaTerminado(o) && estado !== "cancelada" && cancelando === null && (editable || esMia) && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                <Button variant="primary" size="sm" disabled={ocupado}
                  onClick={() => { if (!despues.length && !window.confirm("No hay foto de cómo quedó. ¿Marcarla terminada igual?")) return; onResuelta?.(); }}>
                  <Check size={12} /> Terminada
                </Button>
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

          {editable && (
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
  );
}
