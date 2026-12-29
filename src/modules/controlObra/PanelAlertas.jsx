// LAS ALERTAS DE LA OBRA: lo que hay que revisar porque la plata se está
// contando de más, o de menos.
//
// Antes esta pestaña se llamaba «Duplicados» y miraba una sola cosa: la misma
// factura dos veces. Ahora también mira los pedidos de Compras ya facturados,
// las facturas asignadas por más de lo que valen, lo pagado en Compras sin
// documento en el control, y los documentos sin asignar. La cuenta está en
// `contadoDosVeces.js`; acá solo se dibuja, con las filas que la obra ya tiene.
import { useEffect, useState, useCallback, useMemo } from "react";
import { AlertOctagon, AlertTriangle, ShieldCheck, Trash2, Link2, FileX, Layers, Inbox } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Traza from "../../components/Traza";
import { fmt } from "./calculos";
import { alertasDeLaObra } from "./contadoDosVeces.js";
import { engancharYPonerAlDia } from "../compras/compras";
import { abiertosDe } from "../compras/datosDePendientes";
import { resumenDeTR } from "./estadoDeLasTR.js";
import ResumenDeTR from "./ResumenDeTR";
import RevisarLosPapeles from "./RevisarLosPapeles";
import { confirmarSinFactura, deshacerSinFactura, descartarLoDeNova, decirQueEsFactura } from "./papelesEnLaBase.js";
import EmpatarConElSri from "./EmpatarConElSri";
import { empatarTodos } from "./recibidosDelSri.js";
import { recibidosGuardados, usarLaDelSri } from "./recibidosEnLaBase.js";
import { corregirLaFecha, laFechaEstaBien } from "./fechasEnLaBase.js";
import ModalFactura from "./ModalFactura";
import RevisarTR from "./RevisarTR";
import { renglonesDeLasFacturas } from "./revisarTREnLaBase.js";
import { revisionDeLaTR } from "../../lib/repartoDeLaTR.js";
import AsignarElRol from "./AsignarElRol";
import { puedeAnularse } from "../../lib/queCambio";
import { anularFactura, pedirMotivo } from "./anular";

const ORIGEN = { manual: "a mano", nova: "NOVA", caja_chica: "caja chica", compras: "Órdenes de compra" };

const caja = borde => ({ background: colors.surface, border: `1.5px solid ${borde}`, borderRadius: colors.radiusMd, padding: 12, marginBottom: 10 });
const fila = fondo => ({ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", marginBottom: 5, background: fondo, borderRadius: colors.radiusSm });
const nombre = { fontSize: 12, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const detalle = { fontSize: 10, color: colors.inkSoft, marginTop: 2 };
const plata = { fontSize: 13, fontWeight: 700, color: colors.ink, flexShrink: 0 };

function Titulo({ icono: I, color, children, monto }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 7, margin: "18px 0 8px" }}>
      <I size={14} color={color} />
      <span style={{ fontSize: 12.5, fontWeight: 700, color }}>{children}</span>
      {monto != null && <span style={{ marginLeft: "auto", fontSize: 12, fontWeight: 700, color }}>${fmt(monto)}</span>}
    </div>
  );
}

function Explica({ children }) {
  return <div style={{ fontSize: 11, color: colors.inkSoft, margin: "-4px 0 8px" }}>{children}</div>;
}

const suma = (xs, f) => xs.reduce((t, x) => t + (Number(f(x)) || 0), 0);

export default function PanelAlertas({ obra, planillas = [], facturas = [], asignaciones = [], pagos = [], solicitudes = [], adjuntos = [], rubros = [], currentUser, onCambio, onCambioPedidos, onVerTR = null, anuladas = [], actividades = [], porRubro = {}, renglones = [] }) {
  const [trabajando, setTrabajando] = useState(null);
  const [error, setError] = useState("");
  // EL DOCUMENTO SE ABRE ACÁ MISMO (Hernán, 28/11/2026: «en Alertas, poder
  // editar desde ahí... asignar las no asignadas desde ahí y no buscarlas en
  // control, que es el camino largo»).
  const [abierta, setAbierta] = useState(null);
  // «REVISAR LA TR» (Hernán, 26/12/2026): una pantalla entera, desde la que se
  // tocó o desde la primera que no cuadra. { desde, lista }
  const [revisando, setRevisando] = useState(null);

  // PARA EL RESUMEN DE LAS TR hacen falta dos cosas que la obra no trae: los
  // gastos de sus cajas chicas (uno devuelto o que no llegó al control es una
  // TR con algo por resolver) y los pendientes abiertos de sus órdenes.
  const [deCaja, setDeCaja] = useState({ cajas: [], gastos: [] });
  const [pendientesDeOrdenes, setPendientesDeOrdenes] = useState({});
  const cuantasFacturas = facturas.length;
  useEffect(() => {
    if (!obra?.id) return undefined;
    let vivo = true;
    (async () => {
      const { data: cs } = await supabase.from("cajas_chicas").select("id,responsable_nombre,lead_id,obra_id").eq("obra_id", obra.id);
      const ids = (cs || []).map(c => c.id);
      const gs = [];
      // De a mil: es el tope de una consulta, y una obra larga lo pasa.
      for (let desde = 0; ids.length; desde += 1000) {
        const { data, error: e } = await supabase.from("cajas_gastos").select("*").in("caja_id", ids).order("id").range(desde, desde + 999);
        if (e) return;
        gs.push(...(data || []));
        if ((data || []).length < 1000) break;
      }
      if (vivo) setDeCaja({ cajas: cs || [], gastos: gs });
    })().catch(() => {});
    return () => { vivo = false; };
  }, [obra?.id, cuantasFacturas]);
  const idsDeOrdenes = solicitudes.map(x => x.id).join(",");
  useEffect(() => {
    let vivo = true;
    abiertosDe(idsDeOrdenes.split(",").filter(Boolean).map(Number)).then(p => { if (vivo) setPendientesDeOrdenes(p); }, () => {});
    return () => { vivo = false; };
  }, [idsDeOrdenes]);

  const a = alertasDeLaObra({ solicitudes, facturas, asignaciones, adjuntos, pagos, rubros });
  const nombrePlanilla = id => planillas.find(p => p.id === id)?.nombre || (id ? "—" : "sin planilla");
  const exactos = a.repetidas.filter(g => g.tipo === "exacto");
  const posibles = a.repetidas.filter(g => g.tipo === "posible");
  const deMasRepetidas = suma(exactos, g => suma(g.facturas.slice(1), f => f.total));
  // Las mismas revisiones de abajo, juntadas por transacción.
  const resumen = resumenDeTR({ leadId: obra?.lead_id, facturas, solicitudes, gastos: deCaja.gastos, cajas: deCaja.cajas,
    alertas: a, pendientes: pendientesDeOrdenes, anuladas, renglones });
  const laAbierta = abierta ? facturas.find(f => Number(f.id) === Number(abierta)) || null : null;
  // EL ✓ DE «REVISADA» en la lista (Hernán, 26/12/2026). Vale mientras la
  // huella sea la de hoy, y para eso hacen falta los renglones: se traen solo
  // los de los documentos que tienen el ✓.
  const conCheck = facturas.filter(f => f.revisada_at).map(f => Number(f.id)).join(",");
  const [renglonesConCheck, setRenglonesConCheck] = useState([]);
  useEffect(() => {
    let vivo = true;
    if (!conCheck) { setRenglonesConCheck([]); return undefined; }
    renglonesDeLasFacturas(conCheck.split(",").map(Number)).then(rs => { if (vivo) setRenglonesConCheck(rs); });
    return () => { vivo = false; };
  }, [conCheck, asignaciones]);
  const revisadas = useMemo(() => {
    const salida = new Map();
    if (!conCheck) return salida;
    const porId = new Map(facturas.map(f => [Number(f.id), f]));
    resumen.trs.forEach(t => {
      const suyas = (t.facturaIds || []).map(id => porId.get(Number(id))).filter(Boolean);
      const ids = new Set(suyas.map(f => Number(f.id)));
      const rev = revisionDeLaTR({ facturas: suyas, asignaciones: asignaciones.filter(a => ids.has(Number(a.factura_id))),
        renglones: renglonesConCheck.filter(r => ids.has(Number(r.factura_id))) });
      if (rev) salida.set(t.clave, rev);
    });
    return salida;
  }, [conCheck, facturas, asignaciones, renglonesConCheck, resumen]);
  // LO QUE NOVA DIJO DEL PAPEL, confirmado o corregido con un toque (Hernán, 15/12/2026).
  const [delPapel, setDelPapel] = useState({ ocupado: null, error: "" });
  async function alPapel(accion, facturaId) {
    const f = facturas.find(x => Number(x.id) === Number(facturaId));
    if (!f) return;
    setDelPapel({ ocupado: f.id, error: "" });
    const r = accion === "sin_factura" ? await confirmarSinFactura(f, currentUser)
      : accion === "deshacer" ? await deshacerSinFactura(f, currentUser)
        : accion === "descartar" ? await descartarLoDeNova(f, currentUser)
          : await decirQueEsFactura(f, currentUser);
    setDelPapel({ ocupado: null, error: r.error || "" });
    if (!r.error) onCambio?.();
  }
  // LAS FACTURAS DEL SRI (Hernán, 16/12/2026: «sí, subir el archivo del SRI»).
  const [delSri, setDelSri] = useState({ recibidos: [], error: "" });
  const cargarDelSri = useCallback(async () => {
    const r = await recibidosGuardados();
    setDelSri({ recibidos: r.recibidos || [], error: r.error || "" });
  }, []);
  useEffect(() => { cargarDelSri(); }, [cargarDelSri]);
  const empatesDelSri = useMemo(() => empatarTodos(facturas, delSri.recibidos), [facturas, delSri.recibidos]);
  async function alSri(facturaId) {
    const f = facturas.find(x => Number(x.id) === Number(facturaId));
    const e = empatesDelSri[facturaId];
    if (!f || !e) return;
    setDelPapel({ ocupado: f.id, error: "" });
    const r = await usarLaDelSri(f, e.recibido, currentUser);
    setDelPapel({ ocupado: null, error: r.error || "" });
    if (!r.error) onCambio?.();
  }
  // LA FECHA DUDOSA, corregida o confirmada con un toque (Hernán, 15/12/2026).
  async function alFecha(accion, facturaId, seria) {
    const f = facturas.find(x => Number(x.id) === Number(facturaId));
    if (!f) return;
    setDelPapel({ ocupado: f.id, error: "" });
    const r = accion === "corregir" ? await corregirLaFecha(f, seria, currentUser) : await laFechaEstaBien(f, currentUser);
    setDelPapel({ ocupado: null, error: r.error || r.aviso || "" });
    if (!r.error) onCambio?.();
  }
  const resumenYDocumento = (
    <>
      {delPapel.error && <div className="error-del-papel" style={{ background: colors.dangerSoft, color: colors.danger, borderRadius: colors.radiusSm, padding: "8px 10px", fontSize: 12, margin: "0 0 8px" }}>{delPapel.error}</div>}
      <ResumenDeTR resumen={resumen} proyecto={obra?.nombre || ""} onVerTR={onVerTR} onAbrir={setAbierta}
        onRevisar={(desde, lista) => setRevisando({ desde, lista })} revisadas={revisadas}
        revisar={<>
          <EmpatarConElSri facturas={facturas} recibidos={delSri.recibidos} error={delSri.error} currentUser={currentUser} onSubido={cargarDelSri} />
          <RevisarLosPapeles facturas={facturas} onCambio={onCambio} />
        </>}
        onPapel={alPapel} onFecha={alFecha} delSri={empatesDelSri} onSri={alSri} ocupado={delPapel.ocupado} />
      {revisando && (
        <RevisarTR obra={obra} lista={revisando.lista} desdeFactura={revisando.desde} facturas={facturas} asignaciones={asignaciones}
          solicitudes={solicitudes} rubros={rubros} actividades={actividades} porRubro={porRubro} currentUser={currentUser} planillas={planillas}
          onCerrar={cambio => { setRevisando(null); if (cambio) onCambio?.(); }} />
      )}
      {laAbierta && (
        <ModalFactura actividades={actividades} control={porRubro} obra={obra} rubros={rubros}
          planilla={planillas.find(p => p.id === laAbierta.planilla_id) || null}
          factura={laAbierta} asignacionesFactura={asignaciones.filter(x => x.factura_id === laAbierta.id)}
          currentUser={currentUser} onCerrar={() => setAbierta(null)}
          onGuardado={() => { setAbierta(null); onCambio?.(); }} />
      )}
    </>
  );

  // ANULAR, NO BORRAR (Hernán, 28/11/2026). La repetida queda a la vista con
  // su TR, tachada en Facturas, y deja de sumar. La orden de compra que la
  // tenía enganchada se suelta sola.
  async function eliminar(f) {
    const se = puedeAnularse(f, { planilla: planillas.find(p => p.id === f.planilla_id) || null, pagos });
    if (!se.ok) { setError(se.motivo); return; }
    const motivo = pedirMotivo(f);
    if (motivo == null) return;
    setTrabajando("f" + f.id); setError("");
    const r = await anularFactura(f, motivo, currentUser);
    setTrabajando(null);
    if (r.error) { setError(r.error); return; }
    onCambio?.();
    if (r.ordenes?.length) onCambioPedidos?.();
  }

  // CADA FILA SE CORRIGE ACÁ (Hernán, 28/11/2026, con las listas de abajo a la
  // vista: «estas quiero editar desde Alertas»). El mismo documento que se
  // abre en Facturas, encima de Alertas: se asigna, se guarda y la fila se va.
  const abrir = f => (
    <button className="alerta-abrir" onClick={() => setAbierta(f.id)} title="Abrir este documento acá mismo para corregirlo o asignarlo"
      style={{ border: `1px solid ${colors.brand}`, background: colors.surface, color: colors.brand, borderRadius: 12,
        padding: "4px 11px", cursor: "pointer", fontFamily: colors.font, fontSize: 11, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}>
      Abrir y corregir
    </button>
  );

  async function enganchar(pedido, factura) {
    if (!window.confirm(`¿Enganchar el pedido «${pedido.descripcion}» a la factura de ${factura.razon_social || "proveedor"} por $${fmt(factura.total)}?\n\nEl pedido deja de contar como comprometido y pasa a «comprada».`)) return;
    setTrabajando("p" + pedido.id); setError("");
    const r = await engancharYPonerAlDia(pedido, factura, currentUser);
    setTrabajando(null);
    if (r?.error) { setError(typeof r.error === "string" ? r.error : (r.error.message || "No se pudo enganchar.")); return; }
    onCambio?.();
    onCambioPedidos?.();
  }

  if (a.cuantas === 0) {
    return (
      <div>
      {resumenYDocumento}
      <div style={{ background: colors.successSoft, border: `1px solid ${colors.successBorder}`, borderRadius: colors.radiusMd, padding: "30px 20px", textAlign: "center" }}>
        <ShieldCheck size={26} color={colors.success} style={{ marginBottom: 8 }} />
        <div style={{ fontSize: 13, color: colors.success, fontWeight: 600 }}>Nada que revisar</div>
        <div style={{ fontSize: 11, color: colors.inkSoft, marginTop: 4 }}>
          Ninguna factura se repite, ninguna está asignada de más o de menos, y los pedidos de Órdenes de compra cuadran con el control.
        </div>
      </div>
      </div>
    );
  }

  return (
    <div>
      {resumenYDocumento}
      <div style={{ fontSize: 12, color: colors.inkSoft, marginBottom: 4 }}>
        Lo que hace que el control cuente plata de más o de menos. Se revisa solo cada vez que cambia algo de la obra.
      </div>
      {error && <div style={{ background: colors.dangerSoft, color: colors.danger, borderRadius: colors.radiusSm, padding: "8px 10px", fontSize: 12, margin: "8px 0" }}>{error}</div>}

      {/* ── 1. La misma factura dos veces ── */}
      {a.repetidas.length > 0 && (
        <>
          <Titulo icono={AlertOctagon} color={colors.danger} monto={exactos.length ? deMasRepetidas : null}>
            La misma factura dos veces · {a.repetidas.length}
          </Titulo>
          <Explica>Sin importar si entró por planilla, caja chica u Órdenes de compra. La primera se queda; las otras sobran.</Explica>
          {[...exactos, ...posibles].map(g => (
            <div key={g.clave} style={caja(g.tipo === "exacto" ? colors.dangerBorder : colors.warningBorder)}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
                {g.tipo === "exacto" ? <AlertOctagon size={13} color={colors.danger} /> : <AlertTriangle size={13} color={colors.warning} />}
                <span style={{ fontSize: 12, fontWeight: 700, color: g.tipo === "exacto" ? colors.danger : colors.warning }}>
                  {g.tipo === "exacto" ? `Misma factura, cargada ${g.facturas.length} veces` : `Parecidas: ${g.facturas.length} facturas`}
                </span>
                {g.justificado && <span style={{ fontSize: 10, background: colors.neutralSoft, color: colors.inkSoft, padding: "2px 7px", borderRadius: 20 }}>justificado</span>}
              </div>
              {g.facturas.map((f, i) => (
                <div key={f.id} style={fila(i === 0 ? colors.bg : (g.tipo === "exacto" ? colors.dangerSoft : colors.warningSoft))}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {i === 0 && <div style={{ fontSize: 9, fontWeight: 700, color: colors.success, letterSpacing: .5 }}>LA PRIMERA</div>}
                    <div style={nombre}>
                      {f.razon_social || "Sin proveedor"}
                      {f.numero_factura && <span style={{ color: colors.muted, fontWeight: 400 }}> · #{f.numero_factura}</span>}
                      {f._traza && <Traza t={f._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                    </div>
                    <div style={detalle}>
                      {f.fecha} · {nombrePlanilla(f.planilla_id)} · entró {ORIGEN[f.origen] || f.origen || "—"}
                      {f.subido_por_nombre ? ` por ${f.subido_por_nombre}` : ""}
                    </div>
                    {f.duplicado_justificacion && (
                      <div style={{ fontSize: 10, color: colors.warning, marginTop: 3, fontStyle: "italic" }}>Justificación: {f.duplicado_justificacion}</div>
                    )}
                  </div>
                  <div style={plata}>${fmt(f.total)}</div>
                  {abrir(f)}
                  {/* LA COPIA QUE ENTRÓ POR CAJA CHICA SE BORRA EN CAJA CHICA.
                      Ahí es un gasto de la caja: borrarla solo del control
                      dejaba la caja contando un gasto que ya no está en
                      ningún lado. Allá se borran los dos y se rehace el
                      cierre, si lo tenía. */}
                  {i > 0 && f.origen === "caja_chica" && f.caja_gasto_id && (
                    <span className="borrar-en-caja-chica" style={{ fontSize: 10.5, color: colors.danger, maxWidth: 120, textAlign: "right", lineHeight: 1.35, flexShrink: 0 }}>
                      Borrala en Caja chica: es un gasto de la caja
                    </span>
                  )}
                  {i > 0 && !(f.origen === "caja_chica" && f.caja_gasto_id) && (
                    <button onClick={() => eliminar(f)} disabled={trabajando === "f" + f.id} title="Anular esta copia: deja de sumar y queda a la vista, tachada, en Facturas"
                      style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: colors.radiusSm, padding: "5px 7px", color: colors.danger, cursor: "pointer", display: "flex" }}>
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      {/* ── 2. Pedido de Compras ya facturado, sin enganchar ── */}
      {a.pedidos.length > 0 && (
        <>
          <Titulo icono={Link2} color={colors.danger} monto={suma(a.pedidos, x => x.deMas)}>
            Pedidos de Órdenes de compra ya facturados · {a.pedidos.length}
          </Titulo>
          <Explica>
            El pedido sigue contando como comprometido y su factura ya está en el control: la misma compra, dos veces.
            Engancharlo lo cuenta una sola vez.
          </Explica>
          {a.pedidos.map(x => (
            <div key={x.pedido.id} style={caja(x.seguro ? colors.dangerBorder : colors.warningBorder)}>
              <div style={fila(colors.bg)}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 9, fontWeight: 700, color: colors.inkSoft, letterSpacing: .5 }}>PEDIDO #{x.pedido.id}{x.pedido.pagado_at ? " · PAGADO" : ""}</div>
                  <div style={nombre}>{x.pedido.descripcion}</div>
                  <div style={detalle}>{x.seguro ? "Mismo proveedor y mismo monto" : "Puede ser este: revisalo"}</div>
                </div>
                <div style={plata}>${fmt(x.monto)}</div>
              </div>
              {x.candidatas.map(c => (
                <div key={c.factura.id} style={fila(x.seguro ? colors.dangerSoft : colors.warningSoft)}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={nombre}>
                      {c.factura.razon_social || "Sin proveedor"}
                      {c.factura.numero_factura && <span style={{ color: colors.muted, fontWeight: 400 }}> · #{c.factura.numero_factura}</span>}
                      {c.factura._traza && <Traza t={c.factura._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                      {c.factura.clase === "anticipo" && <span style={{ color: colors.warning, fontWeight: 600 }}> · anticipo</span>}
                    </div>
                    <div style={detalle}>{c.factura.fecha} · {nombrePlanilla(c.factura.planilla_id)}</div>
                  </div>
                  <div style={plata}>${fmt(c.factura.total)}</div>
                  <button onClick={() => enganchar(x.pedido, c.factura)} disabled={trabajando === "p" + x.pedido.id}
                    style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusSm, padding: "5px 9px", color: colors.brand, cursor: "pointer", fontSize: 11, fontWeight: 600, fontFamily: colors.font, flexShrink: 0 }}>
                    {trabajando === "p" + x.pedido.id ? "Enganchando…" : "Es esta"}
                  </button>
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      {/* ── Gasto en un rubro que una orden de cambio quitó ── */}
      {a.enQuitados.length > 0 && (
        <>
          <Titulo icono={Layers} color={colors.danger} monto={suma(a.enQuitados, x => x.asignacion.monto)}>
            Gastos en un rubro que una orden de cambio quitó · {a.enQuitados.length}
          </Titulo>
          <Explica>
            El renglón en negativo de una orden es obra que ya no se hace: ahí no va gasto. Va al rubro que sigue en el
            presupuesto original o a los rubros nuevos de la orden. Se corrige eligiéndole el rubro donde se usó, con
            «Abrir y corregir».
          </Explica>
          {a.enQuitados.map(x => (
            <div key={x.asignacion.id} className="gasto-en-rubro-quitado" style={fila(colors.dangerSoft)}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={nombre}>
                  {x.factura.razon_social || "Sin proveedor"}
                  {x.factura.numero_factura && <span style={{ color: colors.muted, fontWeight: 400 }}> · #{x.factura.numero_factura}</span>}
                  {x.factura._traza && <Traza t={x.factura._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                </div>
                <div style={detalle}>
                  {x.factura.fecha} · entró {ORIGEN[x.factura.origen] || x.factura.origen || "—"}{x.factura.subido_por_nombre ? ` por ${x.factura.subido_por_nombre}` : ""}
                  {" · "}en {x.rubro.numero} {String(x.rubro.descripcion || "").slice(0, 60)}
                </div>
              </div>
              <div style={plata}>${fmt(x.asignacion.monto)}</div>
              {abrir(x.factura)}
            </div>
          ))}
        </>
      )}

      {/* ── 3. Factura asignada por más de lo que vale ── */}
      {a.sobreasignadas.length > 0 && (
        <>
          <Titulo icono={Layers} color={colors.danger} monto={suma(a.sobreasignadas, x => x.deMas)}>
            Facturas asignadas por más de lo que valen · {a.sobreasignadas.length}
          </Titulo>
          <Explica>Sus asignaciones suman más que su total: lo de más aparece gastado en los rubros y no existe. Se corrige acá mismo, con «Abrir y corregir».</Explica>
          {a.sobreasignadas.map(x => (
            <div key={x.factura.id} style={fila(colors.dangerSoft)}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={nombre}>
                  {x.factura.razon_social || "Sin proveedor"}
                  {x.factura.numero_factura && <span style={{ color: colors.muted, fontWeight: 400 }}> · #{x.factura.numero_factura}</span>}
                  {x.factura._traza && <Traza t={x.factura._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                </div>
                <div style={detalle}>
                  Vale ${fmt(x.factura.total)} y está asignada por ${fmt(x.asignado)}
                  {x.aAgrupaciones > 0 && x.aRubros > 0 ? ` — a una agrupación entera y además a ${x.aRubros} rubros` : ""}
                </div>
              </div>
              <div style={{ ...plata, color: colors.danger }}>+${fmt(x.deMas)}</div>
              {abrir(x.factura)}
            </div>
          ))}
        </>
      )}

      {/* ── 4. Pagado en Compras, sin documento en el control ── */}
      {a.pagados.length > 0 && (
        <>
          <Titulo icono={FileX} color={colors.warning} monto={suma(a.pagados, x => x.monto)}>
            Pagados en Órdenes de compra sin documento en el control · {a.pagados.length}
          </Titulo>
          <Explica>La plata salió y el control no la tiene de ninguna forma. Falta cargar su factura desde el pedido, en Órdenes de compra.</Explica>
          {a.pagados.map(x => (
            <div key={x.pedido.id} style={fila(colors.warningSoft)}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={nombre}>{x.pedido.descripcion}</div>
                <div style={detalle}>Pedido #{x.pedido.id} · pagado el {String(x.pedido.pagado_at).slice(0, 10)}{x.pedido.proveedor ? ` · ${x.pedido.proveedor}` : ""}</div>
              </div>
              <div style={plata}>${fmt(x.monto)}</div>
              {/* No hay documento que abrir: la factura se carga desde la orden. */}
              <span style={{ fontSize: 10.5, color: colors.inkSoft, whiteSpace: "nowrap", flexShrink: 0 }}>en Órdenes de compra: ODC{x.pedido.id}</span>
            </div>
          ))}
        </>
      )}

      {/* ── 5. Documento sin asignar ── */}
      {a.sinAsignar.length > 0 && (
        <>
          <Titulo icono={Inbox} color={colors.warning} monto={suma(a.sinAsignar, x => x.falta)}>
            Documentos sin asignar · {a.sinAsignar.length}
          </Titulo>
          <Explica>Están en el control y lo que les falta no descuenta de ningún rubro. Se asignan acá mismo, con «Abrir y corregir».</Explica>
          {/* LOS PAGOS DEL ROL, TODOS DE UNA VEZ, cada cargo a su rubro (Hernán,
              28/11/2026). Los que queden se asignan abajo, de a uno. */}
          <AsignarElRol facturas={facturas} asignaciones={asignaciones} sinAsignar={a.sinAsignar} rubros={rubros} actividades={actividades}
            currentUser={currentUser} onHecho={() => onCambio?.()} />
          {a.sinAsignar.map(x => (
            <div key={x.factura.id} style={fila(colors.warningSoft)}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={nombre}>
                  {x.factura.razon_social || "Sin proveedor"}
                  {x.factura.numero_factura && <span style={{ color: colors.muted, fontWeight: 400 }}> · #{x.factura.numero_factura}</span>}
                  {x.factura._traza && <Traza t={x.factura._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                </div>
                <div style={detalle}>
                  {x.factura.fecha} · {nombrePlanilla(x.factura.planilla_id)}
                  {x.asignado ? ` · asignado $${fmt(x.asignado)} de $${fmt(x.factura.total)}` : " · nada asignado"}
                </div>
              </div>
              <div style={plata}>${fmt(x.falta)}</div>
              {abrir(x.factura)}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
