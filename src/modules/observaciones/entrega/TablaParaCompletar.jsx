import { useState } from "react";
import { Camera } from "lucide-react";
import { colors } from "../../../theme/colors";
import { FALTAS, leFaltaCompletar, loQueFaltaCompletar, deDondeSalio, etiquetasDe } from "./reglasDeDocumentos";
import { fotosDice } from "./reglasDeFotos";
import { horaCorta } from "./horario";
import { realizacionDe, culminoDe, momentoDice, loQuePusoForemanDice, culminoAntesDeLaRealizacion } from "./realizacion";
import { quienesLaArreglan } from "./listaDeEntrega";
import { estadoDelPunto, queLeFaltaDice, motivoDeLaCancelacion } from "./estadosDelPunto";
import { fechaCorta } from "../planos/marcas";
import { Casillero, Momento, EligiendoQuien, Estado, useGuardarDelPunto, rotulo, enlace, pastilla, sello } from "./Casilleros";

// LA MATRIZ DEL PUNCH LIST (Hernán, 22/12/2026: «cada actividad debe tener
// hora de ingreso y de salida… Debe ser una matriz»; antes, el mismo día: «que
// NOVA los organice y de ahí fechas y acuerdos las organizo manualmente»).
//
// Una fila por actividad y una columna por cada cosa, con sus palabras:
//
//   LO SOLICITADO · FECHA · INGRESO · SALIDA · ASIGNACIÓN · COMENTARIO · REALIZACIÓN · CULMINÓ · CÓMO QUEDÓ
//
// Lo que se llena a mano se llena acá mismo: la fecha, la hora de ingreso y la
// de salida de quien va a hacer el trabajo, quién lo arregla y el comentario
// —lo que se quedó con el cliente sobre ese punto; es el «acuerdo» de la
// migración 520, y el cliente lo ve en su enlace—. Tocar «lo solicitado» abre
// la FICHA de ese punto, con sus fotos y todo lo demás.
//
// LA FECHA, EL INGRESO Y LA SALIDA SON LO PLANIFICADO. LA REALIZACIÓN Y CULMINÓ
// SON LO QUE PASÓ (Hernán, 22/12/2026: «Hay que poner fecha de realización y
// hora de realización. TAMBIÉN puede suponer cuándo y hora que se culminó»):
// la realización se escribe a mano; «culminó» lo pone FOREMAN cuando el punto
// se marca terminado, y se corrige acá mismo (realizacion.js, migración 523).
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
// SE GUARDA SOLO (Casilleros.jsx). Los filtros —«Sin fecha», «Sin horario»…—
// muestran lo que faltaba AL ELEGIRLOS: una fila no se va de la vista mientras
// se la está completando.
//
// La completa quien edita el proyecto; los demás la ven.

const celdaQuieta = { fontSize: 12.5, paddingTop: 5, overflowWrap: "anywhere" };

/**
 * @param observaciones  los puntos de la lista que se están viendo
 * @param numeros        { [id]: número en la lista }
 * @param puntos         { [observacion_id]: { acuerdo, hora_ingreso, hora_salida, realizacion_fecha, realizacion_hora, culmino_fecha, culmino_hora, fuentes } } (datosDePuntos)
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
export default function TablaParaCompletar({ observaciones = [], numeros = {}, puntos = {}, responsables = {}, documentos = [], fotos = {}, enlaces = {}, users = [], editable = false, quien = null, onCambio, onPunto, onVer, onAbrir }) {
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
  const filas = observaciones.filter(o => !fijos || fijos.has(String(o.id))).sort((a, b) => (numeros[a.id] ?? 1e9) - (numeros[b.id] ?? 1e9));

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
          <div className="fija">LO SOLICITADO</div><div>FECHA</div><div>INGRESO</div><div>SALIDA</div><div>ASIGNACIÓN</div><div>COMENTARIO</div>
          <div title="La fecha y la hora en que se hizo el trabajo">REALIZACIÓN</div>
          <div title="La fecha y la hora en que se terminó. La pone FOREMAN cuando el punto se marca terminado, y se puede corregir">CULMINÓ</div>
          <div>CÓMO QUEDÓ</div>
        </div>
        {filas.map(o => {
          const n = numeros[o.id] ?? "";
          const quienes = quienesLaArreglan(o, responsables);
          const fuentes = deDondeSalio(puntos[o.id]?.fuentes, etiquetas);
          const comentario = puntos[o.id]?.acuerdo || "";
          const entra = horaCorta(puntos[o.id]?.hora_ingreso), sale = horaCorta(puntos[o.id]?.hora_salida);
          const realizacion = realizacionDe(puntos[o.id]), culmino = culminoDe(puntos[o.id], o);
          const alReves = culminoAntesDeLaRealizacion(puntos[o.id], o);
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
            ? <img src={enlaces[f.id]} alt="" title={alt} style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6, flexShrink: 0, background: "var(--neutral-soft)", overflow: "hidden" }} />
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
                    <span style={{ display: "block", marginTop: 3 }}><Estado observacion={o} punto={puntos[o.id]} /></span>
                  </span>
                </button>
                {fuentes.length > 0 && (
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 3 }}>
                    {fuentes.map((x, i) => <button key={i} onClick={() => onVer?.(x.documentoId, x.pagina)} title="Abrir esa página del documento" style={sello}>{x.dice}</button>)}
                  </div>
                )}
              </div>
              <div className="celda">
                {editable
                  ? <Casillero tipo="fecha" valor={o.fecha_limite || ""} onGuardar={v => guardar.enLaObservacion(o, { fecha_limite: v || null }, "la fecha")} dice={`Fecha del punto ${n}`} />
                  : <div style={{ ...celdaQuieta, color: o.fecha_limite ? colors.ink : colors.muted }}>{o.fecha_limite ? fechaCorta(o.fecha_limite) : "—"}</div>}
              </div>
              <div className="celda">
                {editable
                  ? <Casillero tipo="hora" valor={entra} onGuardar={v => guardar.horario(o, "ingreso", v)} dice={`Hora de ingreso del punto ${n}`} />
                  : <div style={{ ...celdaQuieta, color: entra ? colors.ink : colors.muted }}>{entra || "—"}</div>}
              </div>
              <div className="celda">
                {editable
                  ? <Casillero tipo="hora" valor={sale} onGuardar={v => guardar.horario(o, "salida", v)} dice={`Hora de salida del punto ${n}`} />
                  : <div style={{ ...celdaQuieta, color: sale ? colors.ink : colors.muted }}>{sale || "—"}</div>}
              </div>
              <div className="celda" style={{ minWidth: 0, paddingTop: 5 }}>
                <span style={{ fontSize: 12.5, color: quienes.length ? colors.ink : colors.muted, overflowWrap: "anywhere" }}>{quienes.join(", ") || "—"}</span>
                {editable && eligiendo !== o.id && <> <button onClick={() => setEligiendo(o.id)} style={{ ...enlace, fontWeight: 500 }}>{quienes.length ? "cambiar" : "elegir"}</button></>}
              </div>
              <div className="celda" style={{ minWidth: 0 }}>
                {editable
                  ? <Casillero valor={comentario} onGuardar={t => guardar.comentario(o, t)} placeholder="Lo que se quedó con el cliente" dice={`Comentario del punto ${n}`} />
                  : <div style={{ ...celdaQuieta, color: comentario ? colors.ink : colors.muted, whiteSpace: "pre-wrap" }}>{comentario || "—"}</div>}
              </div>
              <div className="celda realizacion">
                {editable
                  ? <Momento momento={realizacion} onGuardar={campos => guardar.realizado(o, "realizacion", campos)} de={`realización del punto ${n}`} />
                  : quieto(realizacion)}
              </div>
              <div className="celda culmino">
                {editable
                  ? <Momento momento={culmino} onGuardar={campos => guardar.realizado(o, "culmino", campos)} de={`cuando culminó el punto ${n}`} />
                  : quieto(culmino, loQuePusoForemanDice(culmino))}
                {alReves && <div role="note" className="culmino-antes" style={{ fontSize: 10.5, color: colors.danger, lineHeight: 1.3, marginTop: 3 }}>Culminó antes de la realización: revisá las fechas.</div>}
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
                    onExterno={t => guardar.enLaObservacion(o, { responsable_externo: String(t).trim() || null }, "el contratista")}
                    onListo={() => setEligiendo(null)} />
                </div>
              )}
            </div>
          );
        })}
        {!filas.length && <div style={{ fontSize: 12, color: colors.muted, padding: "14px 10px", textAlign: "center" }}>{falta === "todos" ? "No hay puntos para completar." : "A ninguno le falta eso."}</div>}
      </div>
      <div style={{ fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
        {editable
          ? "Se guarda solo al salir de cada casillero. Tocá lo solicitado para abrir la ficha del punto, con sus fotos. El estado no se elige: con su fecha y su hora de ingreso, una «Abierta» pasa a «Se está ejecutando»; terminarla, darle el visto bueno o cancelarla se hace en la ficha. «Culminó» lo pone FOREMAN cuando el punto se marca terminado: si no fue a esa hora, corregilo. La fecha, el horario, el comentario, la realización y cuándo culminó los ve el cliente en su enlace."
          : "La completa quien edita el proyecto. Tocá lo solicitado para abrir la ficha del punto. La fecha, el horario, el comentario, la realización y cuándo culminó los ve el cliente en su enlace."}
      </div>
    </div>
  );
}
