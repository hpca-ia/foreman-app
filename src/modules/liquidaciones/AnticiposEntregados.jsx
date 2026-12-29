import { useState, useEffect, useRef } from "react";
import { colors } from "../../theme/colors";
import { abrirArchivo } from "../../lib/archivos";
import * as datos from "./datos";
import { plata, pct, fechaCorta, esComprobante, rotuloDelPapel } from "./reglas";
import { Caja, CampoNumero, CampoTexto, CampoFecha, Boton, Renglon, Chip, th, td, num } from "./piezas";

// LOS ANTICIPOS ENTREGADOS AL CONTRATISTA (Hernán, 28/12/2026: «cuando se pone
// el contratista quiero poder también que se traigan los anticipos realizados:
// los pagos realizados desde ODC o desde caja chica o que estén en el control.
// Ahora, puede que se hayan hecho anticipos a otro nombre… poder también
// llenar manualmente de ser necesario»).
//
// La lista es de pagos de verdad: los trae la base del control de la obra, de
// la caja chica y de las órdenes de compra (migración 242), cada uno una sola
// vez. Los que están a nombre del contratista entran solos al crear el
// contrato; los que salieron a otro nombre se buscan; y el que no tiene papel
// en FOREMAN se escribe a mano. El que no es de este contrato se quita con un
// toque: queda anotado como quitado y no se vuelve a ofrecer.
//
// Cómo se descuentan lo elige cada contrato («lo elijo en cada contrato»):
// todo en la planilla que sigue, o un % de cada planilla.
//
// Los carga solo la oficina. Lo que ya restó una planilla enviada no se toca.
//
// Cada anticipo traído muestra su comprobante (Hernán, 29/12/2026: «Los
// anticipos deben tener documento subido a la orden de compra o caja chica,
// que jale los comprobantes a liquidación como anexo»): el que ya está subido
// allá. Si no tiene, lo dice, y dice dónde se sube. La planilla los anexa sola.

const chico = { fontSize: 12.5, color: colors.inkSoft };
const opcion = activo => ({
  display: "inline-flex", alignItems: "center", gap: 7, border: `1.5px solid ${activo ? colors.brand : colors.border}`,
  background: activo ? colors.brandSoft : colors.surface, color: activo ? colors.brand : colors.inkSoft, borderRadius: 9,
  padding: "7px 11px", fontSize: 13.5, fontWeight: activo ? 700 : 500, fontFamily: colors.font, cursor: "pointer",
});
const punto = activo => ({ width: 11, height: 11, borderRadius: 11, border: `2px solid ${activo ? colors.brand : colors.muted}`,
  background: activo ? colors.brand : "transparent", flexShrink: 0 });

/** «Control · TR52», «Caja chica · TR300», «ODC12», «A mano». */
const deDonde = a => [a.de_donde || "A mano", a.tr ? `TR${a.tr}` : null].filter(Boolean).join(" · ");

/** Dónde se sube el comprobante de un anticipo traído que no lo tiene. */
const dondeSeSube = a => {
  const orden = String(a.de_donde || "").match(/^ODC\s*(\d+)$/);
  if (orden) return `la orden de compra ${orden[1]}, como comprobante de pago`;
  if (a.de_donde === "Caja chica") return "su gasto de la caja chica";
  return a.tr ? `el control, en la TR${a.tr}` : "el control";
};

/** Un pago que se puede poner en la lista: lo que es, y sus botones a la derecha. */
function Pago({ p, children }) {
  return (
    <div className="pago-para-anticipo" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "7px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontSize: 13.5, overflowWrap: "anywhere" }}>
          <b>{plata(p.monto)}</b> · {fechaCorta(p.fecha) || "sin fecha"} · {deDonde(p)}
        </div>
        <div style={{ ...chico, overflowWrap: "anywhere" }}>
          {[p.a_nombre_de || "sin nombre", p.ruc ? `RUC ${p.ruc}` : null, p.detalle].filter(Boolean).join(" · ")}
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>{children}</div>
    </div>
  );
}

export default function AnticiposEntregados({ d, existe, oficina, enUso, hayBorrador, cerrado, onModo, onHecho, onAviso }) {
  const k = d?.contrato || {};
  const todos = d?.anticipos || [];
  const lista = todos.filter(a => !a.descartado);
  const quitados = todos.filter(a => a.descartado);
  const entregado = Number(d?.anticipo_total) || 0;
  const restado = Number(d?.anticipos_descontado) || 0;
  const [delContratista, setDelContratista] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [texto, setTexto] = useState("");
  const [hallados, setHallados] = useState(null); // null: todavía no se buscó
  const [verQuitados, setVerQuitados] = useState(false);
  const [ocupado, setOcupado] = useState("");
  const [eligePct, setEligePct] = useState(false);
  const subir = useRef(null);
  const paraSubir = useRef(null);
  const ultimaBusqueda = useRef("");

  // Los pagos a nombre del contratista: se vuelven a mirar cada vez que cambia
  // el contratista o la lista.
  const huella = `${k.id || ""}|${k.proveedor_nombre || ""}|${k.proveedor_ruc || ""}|${todos.map(a => `${a.id}${a.descartado ? "x" : ""}`).join(",")}`;
  const contratoId = k.id;
  useEffect(() => {
    let vivo = true;
    if (!existe || !oficina || !contratoId) { setDelContratista([]); return undefined; }
    datos.pagosDelContratista(contratoId).then(r => { if (vivo) setDelContratista(r.error ? [] : r.pagos); });
    return () => { vivo = false; };
  }, [existe, oficina, contratoId, huella]);

  // El comprobante de cada anticipo de la lista: el que ya está en su orden de compra, en la caja chica o en el control.
  const [papeles, setPapeles] = useState(null); // null: todavía no se sabe
  const [notas, setNotas] = useState({}); // lo que hay que saber de la cotización de un anticipo
  const idsDeLaLista = lista.map(a => a.id).join(",");
  useEffect(() => {
    let vivo = true;
    if (!existe || !idsDeLaLista) { setPapeles({}); return undefined; }
    datos.papelesDeLosAnticipos(idsDeLaLista.split(",").map(x => ({ id: x }))).then(r => {
      if (!vivo) return;
      setPapeles(r.error ? null : r.papeles);
      setNotas(r.notas || {});
    });
    return () => { vivo = false; };
  }, [existe, idsDeLaLista]);

  const nuevos = delContratista.filter(p => !p.tomado && !p.descartado && !p.en_otro);
  const sumaNuevos = nuevos.reduce((s, p) => s + Number(p.monto || 0), 0);
  const modoPct = k.anticipo_pct != null;
  const verPct = modoPct || eligePct;

  const buscar = async (que = texto) => {
    const t = String(que || "").trim();
    ultimaBusqueda.current = t;
    if (t.length < 2) { setHallados(null); return; }
    setOcupado("buscar");
    const r = await datos.pagosDelContratista(k.id, t);
    setOcupado("");
    if (ultimaBusqueda.current !== t) return;
    if (r.error) { onAviso(r.error); setHallados([]); return; }
    setHallados(r.pagos);
  };
  /** Un paso sobre la lista: se guarda, se vuelve a leer el contrato y, si había una búsqueda, se repite. */
  const paso = async (que, fn, dicho) => {
    setOcupado(que);
    try {
      const r = await onHecho(await fn(), dicho);
      if (!r?.error && buscando && ultimaBusqueda.current) await buscar(ultimaBusqueda.current);
      return r;
    } finally { setOcupado(""); }
  };
  const cuantos = n => (n === 1 ? "un pago" : `${n} pagos`);
  const poner = claves => paso(`poner:${claves.join()}`, () => datos.tomarAnticipos(k.id, claves),
    claves.length === 1 ? "Listo: el pago quedó en los anticipos entregados." : `Listo: ${cuantos(claves.length)} quedaron en los anticipos entregados.`);
  const noEs = clave => paso(`noes:${clave}`, () => datos.tomarAnticipos(k.id, [clave], true), "Anotado: ese pago no es de este contrato. No se vuelve a ofrecer.");
  const quitar = a => paso(`quitar:${a.id}`, () => datos.quitarAnticipo(a.id), "Quitado de este contrato. Queda abajo, en «Quitados», por si hay que volver a ponerlo.");
  const volver = a => paso(`volver:${a.id}`, () => datos.quitarAnticipo(a.id, false), "Listo: volvió a los anticipos entregados.");
  const alDia = a => paso(`aldia:${a.id}`, () => datos.anticipoAlDia(a.id), "Listo: el anticipo quedó con el valor de hoy.");
  const guardar = (a, cambios) => paso("", () => datos.guardarAnticipo(a.id, cambios), "");
  const aMano = () => paso("amano", () => datos.anticipoAMano(k.id), "Renglón agregado: escribí la fecha, a nombre de quién y cuánto.");

  const pedirPapel = a => { paraSubir.current = a.id; subir.current?.click(); };
  const subirPapel = async e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !paraSubir.current) return;
    const id = paraSubir.current;
    await paso(`papel:${id}`, () => datos.subirPapelDelAnticipo({ contratoId: k.id, anticipoId: id, file }), "Papel guardado.");
  };

  const elegirTodo = async () => { setEligePct(false); if (modoPct) await onModo(null); };
  const guardarPct = async v => {
    if (v == null) { await elegirTodo(); return {}; }
    if (!(v > 0 && v <= 100)) { onAviso("El porcentaje va entre 1 y 100."); return { error: "fuera de rango" }; }
    return onModo(v);
  };

  if (!existe) {
    return (
      <Caja titulo="ANTICIPOS ENTREGADOS">
        <div style={{ fontSize: 13, color: colors.muted }}>
          Cuando escribas el proveedor, acá aparecen los pagos que ya se le hicieron en este proyecto: los del control, los de las órdenes de compra y los de la caja chica.
        </div>
      </Caja>
    );
  }

  return (
    <Caja titulo="ANTICIPOS ENTREGADOS" extra="lo que ya se le pagó a este contratista y las planillas van a restar" sinRelleno>
      <input ref={subir} type="file" hidden onChange={subirPapel} />

      {/* Cómo se descuenta */}
      <div style={{ padding: "0 14px 10px" }}>
        {enUso ? (
          <div style={{ fontSize: 13.5 }}>
            <b>Cómo se descuenta:</b>{" "}
            {modoPct ? `cada planilla resta el ${pct(k.anticipo_pct)} de lo que liquida, hasta agotar lo entregado.` : "todo lo entregado se resta en la planilla que sigue."}
            <span style={chico}> Ya hay planillas enviadas: esto no cambia.</span>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <b style={{ fontSize: 13.5 }}>Cómo se descuenta:</b>
              <button type="button" aria-pressed={!verPct} onClick={elegirTodo} style={opcion(!verPct)}>
                <span style={punto(!verPct)} />Todo en la planilla que sigue
              </button>
              <button type="button" aria-pressed={verPct} onClick={() => setEligePct(true)} style={opcion(verPct)}>
                <span style={punto(verPct)} />Un % de cada planilla
              </button>
              {verPct && (
                <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  <CampoNumero valor={k.anticipo_pct} decimales={3} ancho={70} permitirVacio placeholder="%" resaltar={!modoPct}
                    ariaLabel="Porcentaje que resta cada planilla" onGuardar={guardarPct} />
                  <span style={{ fontSize: 13 }}>%</span>
                </span>
              )}
            </div>
            <div style={{ ...chico, marginTop: 6 }}>
              {!verPct && "Todo lo entregado se resta en la planilla que sigue. Si es más que la planilla, lo que sobra pasa a la siguiente."}
              {verPct && !modoPct && "Escribí el porcentaje: cada planilla resta ese % de lo que liquida, hasta agotar lo entregado."}
              {modoPct && `Cada planilla resta el ${pct(k.anticipo_pct)} de lo que liquida, hasta agotar lo entregado. La planilla final resta todo lo que quede.`}
              {" "}Cuando se envíe la primera planilla, esto ya no cambia.
            </div>
          </>
        )}
      </div>

      {/* Los pagos a nombre del contratista que todavía no están en la lista */}
      {oficina && nuevos.length > 0 && (
        <div className="anticipos-por-poner" style={{ margin: "0 14px 10px", background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 10, padding: "9px 12px" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", color: "#7c3d06", fontSize: 13.5 }}>
            <span style={{ flex: 1, minWidth: 220 }}>
              <b>{nuevos.length === 1 ? "Hay un pago" : `Hay ${nuevos.length} pagos`} a nombre de este contratista que no {nuevos.length === 1 ? "está" : "están"} en la lista</b> · {plata(sumaNuevos)}
            </span>
            {nuevos.length > 1 && <Boton tono="brand" chico ocupado={ocupado === `poner:${nuevos.map(p => p.clave).join()}`} onClick={() => poner(nuevos.map(p => p.clave))}>Poner todos</Boton>}
          </div>
          {nuevos.map(p => (
            <Pago key={p.clave} p={p}>
              <Boton tono="brand" chico ocupado={ocupado === `poner:${p.clave}`} onClick={() => poner([p.clave])}>Poner</Boton>
              <Boton tono="borde" chico ocupado={ocupado === `noes:${p.clave}`} onClick={() => noEs(p.clave)}>No es de este contrato</Boton>
            </Pago>
          ))}
        </div>
      )}

      {/* La lista */}
      {!lista.length ? (
        <div style={{ padding: "0 14px 10px", fontSize: 13.5, color: colors.muted }}>
          Todavía no hay ningún anticipo en la lista{modoPct ? ": las planillas no restan nada." : "."}
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="tabla-de-anticipos" style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <th style={{ ...th, width: 164 }}>FECHA</th><th style={{ ...th, width: 150 }}>DE DÓNDE SALE</th><th style={th}>A NOMBRE DE</th>
              <th style={th}>QUÉ ES · NOTA</th><th style={{ ...th, ...num, width: 120 }}>MONTO</th><th style={{ ...th, width: 150 }}>ENTRA EN</th>
              {oficina && <th style={{ ...th, width: 90 }} />}
            </tr></thead>
            <tbody>
              {lista.map(a => {
                const esAMano = a.origen === "manual";
                const editar = oficina && !a.fijo;
                const entra = a.planilla ? `Planilla N° ${a.planilla}` : cerrado ? "En ninguna: el contrato ya tiene su planilla final"
                  : hayBorrador ? "La planilla en borrador" : "La planilla que sigue";
                return (
                  <tr key={a.id} className={esAMano ? "anticipo-a-mano" : "anticipo-traido"}>
                    <td style={td}>{esAMano && editar
                      ? <div style={{ width: 164, maxWidth: "100%", overflow: "hidden" }}>
                          <CampoFecha valor={a.fecha} ariaLabel="Fecha del anticipo" onGuardar={v => guardar(a, { fecha: v || "" })} />
                        </div>
                      : fechaCorta(a.fecha) || <span style={{ color: colors.muted }}>sin fecha</span>}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{deDonde(a)}</td>
                    <td style={{ ...td, minWidth: 170 }}>{esAMano && editar
                      ? <CampoTexto valor={a.a_nombre_de} placeholder="A nombre de quién" ariaLabel="A nombre de quién" onGuardar={v => guardar(a, { a_nombre_de: v })} />
                      : a.a_nombre_de || <span style={{ color: colors.muted }}>sin nombre</span>}</td>
                    <td style={{ ...td, minWidth: 220 }}>
                      {a.detalle && <div style={{ ...chico, overflowWrap: "anywhere", marginBottom: editar ? 4 : 0 }}>{a.detalle}</div>}
                      {editar
                        ? <CampoTexto valor={a.nota} placeholder="Nota: para qué fue" ariaLabel="Nota del anticipo" onGuardar={v => guardar(a, { nota: v })} />
                        : a.nota && <div style={{ fontSize: 13.5, overflowWrap: "anywhere" }}>{a.nota}</div>}
                      {esAMano && (a.archivo_path || editar) && (
                        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                          {a.archivo_path && <button type="button" onClick={() => abrirArchivo(a.archivo_path, { nombre: a.archivo_nombre })}
                            style={{ border: "none", background: "none", padding: 0, color: colors.brand, cursor: "pointer", fontSize: 12.5, fontFamily: colors.font, textAlign: "left" }}>📎 {a.archivo_nombre || "Ver el papel"}</button>}
                          {editar && <Boton tono="borde" chico ocupado={ocupado === `papel:${a.id}`} onClick={() => pedirPapel(a)}>{a.archivo_path ? "Cambiar el papel" : "Subir su papel"}</Boton>}
                        </div>
                      )}
                      {!esAMano && papeles && (
                        <div className="comprobante-del-anticipo" style={{ display: "flex", gap: "3px 10px", alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                          {(papeles[a.id] || []).map(x => (
                            <button key={x.ruta} type="button" aria-label={`Abrir: ${x.nombre}`} onClick={() => abrirArchivo(x.ruta, { nombre: x.nombre })}
                              style={{ border: "none", background: "none", padding: 0, color: colors.brand, cursor: "pointer", fontSize: 12.5, fontFamily: colors.font, textAlign: "left" }}>
                              📎 {rotuloDelPapel(x)}
                            </button>
                          ))}
                          {!(papeles[a.id] || []).some(esComprobante) && <>
                            <Chip tono="ambar">sin comprobante</Chip>
                            <span style={chico}>Se sube en {dondeSeSube(a)}, y acá aparece solo.</span>
                          </>}
                          {notas[a.id] && <span className="sobre-la-cotizacion" style={{ ...chico, flexBasis: "100%" }}>{notas[a.id]}</span>}
                        </div>
                      )}
                      {a.aviso && (
                        <div className="aviso-del-anticipo" style={{ marginTop: 4, fontSize: 12.5, color: colors.warning, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          <span>⚠ {a.aviso}{a.fijo ? " Ya lo restó una planilla enviada: acá no cambia." : ""}</span>
                          {editar && /ahora dice/.test(a.aviso) && <Boton tono="ambar" chico ocupado={ocupado === `aldia:${a.id}`} onClick={() => alDia(a)}>Tomar ese valor</Boton>}
                        </div>
                      )}
                    </td>
                    <td style={{ ...td, ...num, fontWeight: 700 }}>{esAMano && editar
                      ? <CampoNumero valor={a.monto} ancho={110} ariaLabel="Monto del anticipo" resaltar={!Number(a.monto)} onGuardar={v => guardar(a, { monto: v })} />
                      : plata(a.monto)}</td>
                    <td style={{ ...td, ...chico, color: !a.planilla && cerrado ? colors.warning : colors.inkSoft }}>{Number(a.monto) > 0 ? entra : "—"}</td>
                    {oficina && <td style={{ ...td, textAlign: "right" }}>
                      {editar && <Boton tono="borde" chico ocupado={ocupado === `quitar:${a.id}`} onClick={() => quitar(a)}>Quitar</Boton>}
                    </td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ padding: "10px 14px 12px", display: "flex", gap: "10px 26px", alignItems: "flex-start", flexWrap: "wrap" }}>
        {lista.length > 0 && (
          <div style={{ minWidth: 260, flex: "0 1 340px" }}>
            <Renglon texto="Entregado" valor={plata(entregado)} />
            <Renglon texto="Ya lo restaron las planillas" valor={plata(-restado)} nota={hayBorrador && restado > 0 ? "Cuenta también la planilla que está en borrador." : undefined} />
            <Renglon texto="Queda por restar" valor={plata(entregado - restado)} raya />
          </div>
        )}
        <div style={{ flex: 1, minWidth: 240 }}>
          {oficina ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Boton tono="borde" onClick={() => { setBuscando(b => !b); setHallados(null); setTexto(""); ultimaBusqueda.current = ""; }}>{buscando ? "Cerrar la búsqueda" : "Buscar otro pago"}</Boton>
              <Boton tono="borde" ocupado={ocupado === "amano"} onClick={aMano}>+ Agregar a mano</Boton>
              <span style={chico}>«Buscar otro pago» es para los que salieron a otro nombre.</span>
            </div>
          ) : (
            <div style={chico}>Los anticipos los carga la oficina.</div>
          )}

          {oficina && buscando && (
            <div className="buscar-otro-pago" style={{ marginTop: 10, border: `1px solid ${colors.border}`, borderRadius: 10, padding: "10px 12px", background: colors.bg }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <input autoFocus value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={e => { if (e.key === "Enter") buscar(); }}
                  aria-label="Buscar un pago del proyecto" placeholder="Nombre, RUC, TR o monto"
                  style={{ flex: 1, minWidth: 200, border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 14, fontFamily: colors.font, outline: "none", minHeight: 36, boxSizing: "border-box" }} />
                <Boton tono="brand" ocupado={ocupado === "buscar"} onClick={() => buscar()}>Buscar</Boton>
              </div>
              <div style={{ ...chico, marginTop: 6 }}>Busca en todos los pagos de este proyecto: los del control, los de las órdenes de compra y los de la caja chica.</div>
              {hallados && !hallados.length && <div style={{ fontSize: 13.5, color: colors.muted, marginTop: 8 }}>No hay ningún pago así en este proyecto. Si no está cargado en FOREMAN, agregalo a mano.</div>}
              {hallados && hallados.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  {hallados.map(p => (
                    <Pago key={p.clave} p={p}>
                      {p.tomado ? <span style={{ ...chico, color: colors.success, fontWeight: 600 }}>✓ Ya está en la lista</span>
                        : p.en_otro ? <span style={chico}>Está en el contrato {p.en_otro}</span>
                        : <>
                            {p.descartado && <span style={chico}>Lo quitaron de este contrato</span>}
                            <Boton tono="brand" chico ocupado={ocupado === `poner:${p.clave}`} onClick={() => poner([p.clave])}>{p.descartado ? "Volver a poner" : "Poner"}</Boton>
                          </>}
                    </Pago>
                  ))}
                  {hallados.length >= 200 && <div style={{ ...chico, marginTop: 6 }}>Se muestran los primeros 200: escribí algo más para afinar.</div>}
                </div>
              )}
            </div>
          )}

          {quitados.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <button type="button" onClick={() => setVerQuitados(v => !v)} aria-expanded={verQuitados}
                style={{ border: "none", background: "none", padding: "4px 0", color: colors.inkSoft, cursor: "pointer", fontSize: 13, fontFamily: colors.font }}>
                {verQuitados ? "▾" : "▸"} Quitados de este contrato ({quitados.length})
              </button>
              {verQuitados && quitados.map(a => (
                <Pago key={a.id} p={a}>
                  {oficina && <Boton tono="borde" chico ocupado={ocupado === `volver:${a.id}`} onClick={() => volver(a)}>Volver a poner</Boton>}
                </Pago>
              ))}
            </div>
          )}
        </div>
      </div>
    </Caja>
  );
}
