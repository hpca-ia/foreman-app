import { useState } from "react";
import { Camera } from "lucide-react";
import { colors } from "../../../theme/colors";
import { FOTO_ENTERA } from "./fotoEntera";
import { FALTAS, leFaltaCompletar, loQueFaltaCompletar, deDondeSalio, etiquetasDe } from "./reglasDeDocumentos";
import { fotosDice } from "./reglasDeFotos";
import { ingresoDe, terminacionDe, momentoDice, loQuePusoForemanDice, terminaAntesDeIngresar, anotadoAntesDice } from "./realizacion";
import { quienesLaArreglan } from "./listaDeEntrega";
import { categoriaDe } from "./categorias";
import { estadoDelPunto, queLeFaltaDice, motivoDeLaCancelacion } from "./estadosDelPunto";
import { canceladasDice } from "./canceladas";
import { fechaCorta } from "../planos/marcas";
import { Casillero, Momento, EligiendoQuien, Estado, useGuardarDelPunto, rotulo, enlace, pastilla, sello } from "./Casilleros";

// LA MATRIZ DEL PUNCH LIST (Hernán, 22/12/2026: «cada actividad debe tener
// hora de ingreso y de salida… Debe ser una matriz»; antes, el mismo día: «que
// NOVA los organice y de ahí fechas y acuerdos las organizo manualmente»).
//
// Una fila por actividad y una columna por cada cosa, con sus palabras:
//
//   LO SOLICITADO · INGRESO · TERMINACIÓN · ASIGNACIÓN · COMENTARIOS · CÓMO QUEDÓ
//
// SON LAS MISMAS COSAS DE LA FICHA, QUE AHORA ES SENCILLA (Hernán, 23/12/2026:
// «Hazlo sencillo… Fecha de ingreso, fecha de terminación, con hora»). Cada
// punto tiene dos momentos, el INGRESO y la TERMINACIÓN, cada uno con su fecha
// arriba y su hora abajo (realizacion.js). Antes eran cinco columnas —fecha,
// ingreso, salida, realización y culminó—; la hora de salida y la realización
// ya no se piden, y lo que tenían anotado se dice en chico, debajo de la
// terminación, como «Anotado antes».
//
// Lo que se llena a mano se llena acá mismo: el ingreso, la terminación, quién
// lo arregla y los comentarios —es el «acuerdo» de la migración 520, y el
// cliente lo ve en su enlace—. Tocar «lo solicitado» abre la FICHA de ese
// punto, con sus fotos y todo lo demás. Si nadie escribió la terminación,
// FOREMAN pone el momento en que el punto se marcó terminado, y se corrige acá.
//
// EL ESTADO DE CADA PUNTO —Abierta, Se está ejecutando, Terminada, Cerrada o
// Cancelada (Hernán, 22/12/2026: «Diferencia bien»; estadosDelPunto.js)— va en
// la primera columna, la que queda quieta, para que se vea sin correr la
// matriz; y en la última, con lo que le falta para pasar al que sigue. No se
// elige: se lee de lo que la fila tiene. Con su fecha y su hora de ingreso, una
// «Abierta» pasa sola a «Se está ejecutando».
//
// ES UNA MATRIZ EN CUALQUIER PANTALLA: en una angosta se corre de costado, y la
// primera columna —qué punto es— queda quieta.
//
// SE GUARDA SOLO (Casilleros.jsx). Los filtros —«Sin fecha», «Sin hora»…—
// muestran lo que faltaba AL ELEGIRLOS: una fila no se va de la vista mientras
// se la está completando.
//
// La completa quien edita el proyecto; los demás la ven.

const celdaQuieta = { fontSize: 12.5, paddingTop: 5, overflowWrap: "anywhere" };
/** El renglón que separa, al final, las canceladas que se muestran con lo que falta. */
const APARTE = { id: "aparte-las-canceladas" };

/**
 * @param observaciones  los puntos de la lista que se están viendo
 * @param canceladas     los cancelados que se muestran además, al final y aparte (mirando «Lo que falta»): no se
 *                       cuentan entre lo que falta completar
 * @param numeros        { [id]: número en la lista }
 * @param puntos         { [observacion_id]: { acuerdo, hora_ingreso, culmino_fecha, culmino_hora, fuentes, … } } (datosDePuntos)
 * @param responsables   { [observacion_id]: [{ usuario_id, nombre }] }
 * @param documentos     los de la lista, para decir de dónde salió cada punto
 * @param fotos          { [observacion_id]: [{ id, momento }] }
 * @param enlaces        { [foto_id]: dirección }
 * @param editable       edita el proyecto: completa la matriz
 * @param onCambio       cambió una observación (la fecha, quién la arregla): hay que volver a cargarlas
 * @param onPunto        (punto) lo del punto que se acaba de guardar
 * @param onVer          (documentoId, pagina) abrir la página de donde salió
 * @param onAbrir        (observacionId) abrir la ficha de ese punto
 */
export default function TablaParaCompletar({ observaciones = [], canceladas = [], numeros = {}, puntos = {}, responsables = {}, documentos = [], fotos = {}, enlaces = {}, users = [], editable = false, quien = null, onCambio, onPunto, onVer, onAbrir }) {
  const [falta, setFalta] = useState("todos");
  const [fijos, setFijos] = useState(null);     // los que faltaban al elegir el filtro
  const [eligiendo, setEligiendo] = useState(null);
  const guardar = useGuardarDelPunto({ quien, numeros, puntos, onCambio, onPunto });
  const datos = { puntos, responsables };
  const cuentas = loQueFaltaCompletar(observaciones, datos);
  const etiquetas = etiquetasDe(documentos);

  const elegir = id => {
    setFalta(id);
    setFijos(id === "todos" ? null : new Set(observaciones.filter(o => leFaltaCompletar(o, id, datos)).map(o => String(o.id))));
  };
  const porNumero = (a, b) => (numeros[a.id] ?? 1e9) - (numeros[b.id] ?? 1e9);
  const filas = observaciones.filter(o => !fijos || fijos.has(String(o.id))).sort(porNumero);
  // LAS CANCELADAS, TAMBIÉN EN EL LISTADO (Hernán, 23/12/2026): al final y aparte. Buscando lo que falta completar
  // —«Sin fecha», «Sin hora»…— no van: a una cancelada no le falta nada.
  const alFinal = falta === "todos" ? [...canceladas].sort(porNumero) : [];

  return (
    <div className="tabla-para-completar" style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 8 }}>
        {FALTAS.map(f => (
          <button key={f.id} onClick={() => elegir(f.id)} aria-pressed={falta === f.id} style={pastilla(falta === f.id)}>
            {f.dice} <span style={{ opacity: 0.75, fontWeight: 400 }}>{cuentas[f.id]}</span>
          </button>
        ))}
      </div>
      {guardar.aviso && <div role="alert" style={{ fontSize: 11.5, color: colors.danger, marginBottom: 8, lineHeight: 1.5 }}>{guardar.aviso}</div>}

      <div className="matriz" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
        <div className="fila encabezado" style={rotulo}>
          <div className="fija">LO SOLICITADO</div>
          <div title="La fecha y la hora en que entra quien va a hacer el trabajo">INGRESO</div>
          <div title="La fecha y la hora en que termina. Si nadie la escribe, FOREMAN pone el momento en que el punto se marca terminado, y se puede corregir">TERMINACIÓN</div>
          <div>ASIGNACIÓN</div><div>COMENTARIOS</div><div>CÓMO QUEDÓ</div>
        </div>
        {[...filas, ...(alFinal.length ? [APARTE] : []), ...alFinal].map(o => {
          if (o === APARTE) {
            return (
              <div key="canceladas" className="aparte-las-canceladas" role="note"
                style={{ position: "sticky", left: 0, padding: "7px 10px", fontSize: 10.5, fontWeight: 700, letterSpacing: 0.4, color: colors.muted, background: "var(--neutral-soft)", borderTop: `1px solid ${colors.border}` }}>
                {canceladasDice(alFinal.length)}
              </div>
            );
          }
          const n = numeros[o.id] ?? "";
          const quienes = quienesLaArreglan(o, responsables);
          const fuentes = deDondeSalio(puntos[o.id]?.fuentes, etiquetas);
          const comentario = puntos[o.id]?.acuerdo || "";
          const ingreso = ingresoDe(o, puntos[o.id]), terminacion = terminacionDe(puntos[o.id], o);
          const alReves = terminaAntesDeIngresar(o, puntos[o.id]);
          const anotadoAntes = anotadoAntesDice(puntos[o.id], fechaCorta);
          // El estado, y lo que le falta para pasar al que sigue (o por qué no se hace).
          const estado = estadoDelPunto(o, puntos[o.id] || {});
          const leFalta = estado === "cancelada" ? motivoDeLaCancelacion(o) : queLeFaltaDice(o, puntos[o.id] || {});
          const quieto = (momento, nota = "") => (
            <div style={{ ...celdaQuieta, color: momentoDice(momento) ? colors.ink : colors.muted }}>
              {momentoDice(momento, fechaCorta) || "—"}
              {nota && <span className="lo-puso-foreman" style={{ display: "block", fontSize: 10.5, color: colors.muted }}>{nota}</span>}
            </div>
          );
          const suyas = fotos[o.id] || [];
          const antes = suyas.filter(f => f.momento === "problema"), despues = suyas.filter(f => f.momento === "solucion");
          const miniatura = (f, alt) => (f && enlaces[f.id]
            ? <img src={enlaces[f.id]} alt="" title={alt} style={{ width: 40, height: 40, ...FOTO_ENTERA, borderRadius: 6, flexShrink: 0, overflow: "hidden" }} />
            : null);
          return (
            <div key={o.id} className="fila" data-punto={o.id} data-estado={estado}>
              <div className="fija celda" style={{ minWidth: 0 }}>
                <button className="abrir-la-ficha" onClick={() => onAbrir?.(o.id)} title="Abrir la ficha de este punto"
                  style={{ display: "flex", gap: 8, alignItems: "flex-start", width: "100%", background: "none", border: "none", padding: "4px 0 0", cursor: "pointer", fontFamily: colors.font, textAlign: "left" }}>
                  {miniatura(antes[0], "Cómo estaba")}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere", lineHeight: 1.4 }}>
                      <span style={{ color: colors.muted, fontWeight: 700 }}>{n !== "" ? `${n}. ` : ""}</span>{o.titulo}
                    </span>
                    <span style={{ display: "block", fontSize: 11, color: colors.muted }}>
                      {[o.ubicacion, antes.length ? fotosDice(antes.length) : "sin foto"].filter(Boolean).join(" · ")}
                    </span>
                    <span style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", marginTop: 3 }}>
                      <Estado observacion={o} punto={puntos[o.id]} />
                      {categoriaDe(puntos[o.id]) && <span className="categoria" title="Categoría" style={{ ...sello, cursor: "inherit", background: "var(--neutral-soft)", color: colors.inkSoft }}>{categoriaDe(puntos[o.id])}</span>}
                    </span>
                  </span>
                </button>
                {fuentes.length > 0 && (
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 3 }}>
                    {fuentes.map((x, i) => <button key={i} onClick={() => onVer?.(x.documentoId, x.pagina)} title="Abrir esa página del documento" style={sello}>{x.dice}</button>)}
                  </div>
                )}
              </div>
              <div className="celda ingreso">
                {editable ? (
                  <div className="momento" style={{ display: "grid", gap: 4 }}>
                    <Casillero tipo="fecha" valor={ingreso.fecha} onGuardar={v => guardar.enLaObservacion(o, { fecha_limite: v || null }, "la fecha de ingreso")} dice={`Fecha de ingreso del punto ${n}`} />
                    <Casillero tipo="hora" valor={ingreso.hora} onGuardar={v => guardar.horario(o, "ingreso", v)} dice={`Hora de ingreso del punto ${n}`} />
                  </div>
                ) : quieto(ingreso)}
              </div>
              <div className="celda terminacion">
                {editable
                  ? <Momento momento={terminacion} onGuardar={campos => guardar.realizado(o, "culmino", campos)} de={`terminación del punto ${n}`} />
                  : quieto(terminacion, loQuePusoForemanDice(terminacion))}
                {alReves && <div role="note" className="termina-antes" style={{ fontSize: 10.5, color: colors.danger, lineHeight: 1.3, marginTop: 3 }}>Es anterior al ingreso: revisá las fechas.</div>}
                {anotadoAntes && <div className="anotado-antes" title="Lo que el punto tenía en los casilleros que ya no se piden" style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.3, marginTop: 3 }}>Antes: {anotadoAntes}</div>}
              </div>
              <div className="celda" style={{ minWidth: 0, paddingTop: 5 }}>
                <span style={{ fontSize: 12.5, color: quienes.length ? colors.ink : colors.muted, overflowWrap: "anywhere" }}>{quienes.join(", ") || "—"}</span>
                {editable && eligiendo !== o.id && <> <button onClick={() => setEligiendo(o.id)} style={{ ...enlace, fontWeight: 500 }}>{quienes.length ? "cambiar" : "elegir"}</button></>}
              </div>
              <div className="celda" style={{ minWidth: 0 }}>
                {editable
                  ? <Casillero valor={comentario} onGuardar={t => guardar.comentario(o, t)} placeholder="Un comentario por renglón" dice={`Comentarios del punto ${n}`} />
                  : <div style={{ ...celdaQuieta, color: comentario ? colors.ink : colors.muted, whiteSpace: "pre-wrap" }}>{comentario || "—"}</div>}
              </div>
              <div className="celda" style={{ minWidth: 0 }}>
                <button onClick={() => onAbrir?.(o.id)} title="Abrir la ficha: ahí van las fotos de cómo quedó"
                  style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", background: "none", border: "none", padding: "4px 0 0", cursor: "pointer", fontFamily: colors.font, textAlign: "left" }}>
                  {miniatura(despues[0], "Cómo quedó")}
                  <span style={{ display: "grid", gap: 3, justifyItems: "start" }}>
                    <Estado observacion={o} punto={puntos[o.id]} />
                    {leFalta && <span className="que-le-falta" style={{ fontSize: 10.5, color: colors.inkSoft, lineHeight: 1.3, overflowWrap: "anywhere" }}>{leFalta}</span>}
                    <span style={{ fontSize: 11, color: colors.muted, display: "inline-flex", alignItems: "center", gap: 3 }}>
                      {despues.length ? fotosDice(despues.length) : <><Camera size={10} /> sin foto</>}
                    </span>
                  </span>
                </button>
              </div>
              {editable && eligiendo === o.id && (
                <div className="a-lo-ancho">
                  <EligiendoQuien observacion={o} responsables={responsables} users={users}
                    onGente={gente => guardar.gente(o, gente)}
                    onExterno={t => guardar.enLaObservacion(o, { responsable_externo: String(t).trim() || null }, "el Externo")}
                    onListo={() => setEligiendo(null)} />
                </div>
              )}
            </div>
          );
        })}
        {!filas.length && !alFinal.length && <div style={{ fontSize: 12, color: colors.muted, padding: "14px 10px", textAlign: "center" }}>{falta === "todos" ? "No hay puntos para completar." : "A ninguno le falta eso."}</div>}
      </div>
      <div style={{ fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
        {editable
          ? "Se guarda solo al salir de cada casillero. Tocá lo solicitado para abrir la ficha del punto, con sus fotos. El estado no se elige acá: con su fecha y su hora de ingreso, una «Abierta» pasa a «Se está ejecutando»; ponerla «En espera de confirmación», terminarla, darle el visto bueno o cancelarla se hace en la ficha. Si nadie escribe la terminación, FOREMAN pone el momento en que el punto se marca terminado. El ingreso, la terminación y los comentarios los ve el cliente en su enlace."
          : "La completa quien edita el proyecto. Tocá lo solicitado para abrir la ficha del punto. El ingreso, la terminación y los comentarios los ve el cliente en su enlace."}
      </div>
    </div>
  );
}
