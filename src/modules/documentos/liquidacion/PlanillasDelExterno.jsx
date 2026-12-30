import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { ChevronRight, ChevronLeft, Download } from "lucide-react";
import { colors } from "../../../theme/colors";
import { plata, cantidad, pct, periodoLargo } from "../../liquidaciones/reglas";
import {
  tituloDelContrato, estadoDice, queFaltaDice, loQueVale, enPreparacionDice, cifrasDelContrato,
  rubrosDeLaPlanilla, adicionalesDe, descuentosDe, loQueSePaga, aprobacionesDice,
} from "./reglasDelEnlace";
import { paraLlenarDice } from "./reglasDeLlenar";

// La hoja para llenar se carga recién cuando el proveedor abre una: quien solo mira no la baja.
const LlenarLaPlanilla = lazy(() => import("./LlenarLaPlanilla"));

// LO QUE UN EXTERNO VE DE LIQUIDACIONES, EN SU ENLACE (CDE)
//
// Hernán, 26/12/2026: «En Dodne está el módulo de liquidaciones ? Está pueden
// verla residente y también exterinos si compartimos un link.»
//
// El contrato que el equipo le mostró, con sus totales y sus planillas ya
// enviadas; al tocar una planilla se abre con sus rubros y con lo que se paga,
// y se baja en PDF: la misma hoja que baja el equipo. Solo mira: no cambia nada.
//
// SI ADEMÁS SE LE DEJÓ LLENAR (29/12/2026: «Aceso de porveedores a la planilla
// para su llenado»), arriba de sus planillas sale la que tiene para llenar, o el
// botón para empezar la que sigue. Eso se abre en otra hoja: LlenarLaPlanilla.jsx.
//
// Qué sale y qué no lo decide el servidor (api/_liquidacionDelExterno.js); cómo
// se dice cada cosa está en reglasDelEnlace.js.

const rotulo = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };
const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: 12, padding: "14px 14px 12px", marginBottom: 12 };
const boton = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "9px 13px", fontSize: 13.5, fontWeight: 600, color: colors.ink, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 6 };
const numero = { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const TONO = {
  ok: { color: colors.success, background: colors.successSoft, border: `1px solid ${colors.successBorder}` },
  ambar: { color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}` },
  mal: { color: colors.danger, background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}` },
  gris: { color: colors.inkSoft, background: colors.neutralSoft, border: `1px solid ${colors.border}` },
};

const Sello = ({ estado }) => (
  <span className="estado-de-la-planilla" style={{ ...(TONO[estado.tono] || TONO.gris), borderRadius: 10, padding: "2px 9px", fontSize: 11, fontWeight: 700, whiteSpace: "nowrap" }}>{estado.texto}</span>
);

const Renglon = ({ texto, valor, nota, fuerte = false }) => (
  <div style={{ padding: "6px 0", borderTop: fuerte ? `1.5px solid ${colors.ink}` : `1px solid ${colors.neutralSoft}` }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
      <span style={{ fontSize: fuerte ? 14.5 : 13.5, fontWeight: fuerte ? 700 : 400, color: colors.ink }}>{texto}</span>
      <span style={{ ...numero, fontSize: fuerte ? 16 : 13.5, fontWeight: fuerte ? 700 : 600, color: colors.ink }}>{valor}</span>
    </div>
    {nota && <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 1 }}>{nota}</div>}
  </div>
);

export default function PlanillasDelExterno({ liquidaciones = [], pedir, proyecto = "", onAbierta }) {
  const [abierta, setAbierta] = useState(null); // { id, cargando } o { id, d }
  const [aviso, setAviso] = useState("");
  const [bajando, setBajando] = useState(false);
  // Los contratos como están ahora: después de llenar una planilla se vuelven a pedir.
  const [lista, setLista] = useState(liquidaciones);
  // La planilla que está llenando: { clave, cargando } o { d, topeMb }
  const [llenando, setLlenando] = useState(null);
  const raiz = useRef(null);
  useEffect(() => { setLista(liquidaciones); }, [liquidaciones]);

  // Con una planilla abierta, la página guarda lo demás (PortalExterno.jsx).
  const hayAbierta = !!abierta?.d || !!llenando?.d;
  useEffect(() => { onAbierta?.(hayAbierta); }, [hayAbierta, onAbierta]);

  // Al volver, la página queda donde están las planillas, y no arriba de todo.
  const volver = () => {
    setAbierta(null); setAviso("");
    setTimeout(() => raiz.current?.scrollIntoView?.({ block: "start" }), 60);
  };

  const abrir = async p => {
    setAviso("");
    setAbierta({ id: p.id, cargando: true });
    const r = await pedir({ que: "liq-planilla", planillaId: p.id });
    if (!r?.planilla) { setAbierta(null); setAviso(r?.error || "No se pudo abrir la planilla. Probá de nuevo."); return; }
    setAbierta({ id: p.id, d: r.planilla });
    if (typeof window !== "undefined") window.scrollTo?.(0, 0);
  };

  // ── Llenar una planilla (solo si al enlace se le dejó) ──
  const alDia = async () => {
    const r = await pedir({ que: "liq-llenar-lista" });
    if (Array.isArray(r?.liquidaciones)) setLista(r.liquidaciones);
  };
  const abrirLaHoja = async (clave, pedido, siNo) => {
    setAviso("");
    setLlenando({ clave, cargando: true });
    const r = await pedir(pedido);
    if (!r?.planilla) { setLlenando(null); setAviso(r?.error || siNo); alDia(); return; }
    setLlenando({ d: r.planilla, topeMb: r.topeMb });
    if (typeof window !== "undefined") window.scrollTo?.(0, 0);
    // Si recién la empezó, la lista de atrás se pone al día ya: al volver sin conexión tiene que mostrar la planilla abierta.
    if (pedido.que === "liq-llenar-empezar") alDia();
  };
  const llenar = p => abrirLaHoja(`p${p.id}`, { que: "liq-llenar-ver", planillaId: p.id }, "No se pudo abrir la planilla. Probá de nuevo.");
  const empezar = c => abrirLaHoja(`k${c.contrato.id}`, { que: "liq-llenar-empezar", contratoId: c.contrato.id }, "No se pudo empezar la planilla. Probá de nuevo.");
  // Al volver de la hoja, la lista se pide de nuevo: la planilla pudo quedar enviada a revisión.
  const volverDeLlenar = async motivo => {
    setLlenando(null); setAviso(motivo || "");
    if (typeof window !== "undefined") window.scrollTo?.(0, 0);
    await alDia();
    setTimeout(() => raiz.current?.scrollIntoView?.({ block: "start" }), 60);
  };

  const bajar = async () => {
    if (bajando || !abierta?.d) return;
    setBajando(true); setAviso("");
    try {
      const { bajarPdfDeLiquidacion } = await import("../../liquidaciones/pdf");
      await bajarPdfDeLiquidacion(abierta.d, { proyecto });
    } catch (e) {
      setAviso(`No se pudo armar el PDF: ${e?.message || e}`);
    }
    setBajando(false);
  };

  const elAviso = aviso && (
    <div role="alert" style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>
  );

  // ── La planilla que está llenando ──
  if (llenando?.d) {
    return (
      <div className="planilla-del-externo" ref={raiz}>
        <Suspense fallback={<div style={{ color: colors.muted, fontSize: 13, padding: "14px 0" }}>Abriendo la planilla…</div>}>
          <LlenarLaPlanilla planilla={llenando.d} topeMb={llenando.topeMb} pedir={pedir} onVolver={volverDeLlenar} />
        </Suspense>
      </div>
    );
  }

  // ── Una planilla abierta ──
  if (abierta?.d) {
    const d = abierta.d, p = d.planilla, k = d.contrato;
    const rubros = rubrosDeLaPlanilla(d), adicionales = adicionalesDe(d), descuentos = descuentosDe(d);
    const pago = loQueSePaga(d);
    const total = (d.cuentas || []).find(c => Number(c.planilla_id) === Number(p.id))?.total_a_pagar;
    const pagada = loQueVale({ ...p, total_a_pagar: pago.total });
    return (
      <div className="planilla-del-externo" ref={raiz}>
        <button type="button" style={{ ...boton, marginBottom: 12 }} onClick={volver}><ChevronLeft size={15} /> Volver a las planillas</button>
        {elAviso}
        <div style={caja}>
          <div style={rotulo}>PLANILLA DE LIQUIDACIÓN</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 3 }}>
            <span style={{ fontSize: 20, fontWeight: 700, color: colors.ink }}>N° {p.numero}{p.es_final ? " · final" : ""}</span>
            <Sello estado={estadoDice({ ...p, total_a_pagar: total })} />
          </div>
          <div style={{ fontSize: 13, color: colors.inkSoft, marginTop: 3 }}>{periodoLargo(p.desde, p.hasta)}</div>
          <div style={{ fontSize: 12, color: colors.muted, marginTop: 2, overflowWrap: "anywhere" }}>Contrato {tituloDelContrato(k)} · {k.proveedor_nombre}</div>
        </div>

        <div style={caja}>
          <div style={{ ...rotulo, marginBottom: 4 }}>RUBROS DE ESTA PLANILLA</div>
          {!rubros.length && <div style={{ fontSize: 12.5, color: colors.muted, padding: "6px 0" }}>Esta planilla no tiene rubros del contrato.</div>}
          {rubros.map((r, i) => (r.titulo != null ? (
            <div key={`t${i}`} style={{ fontSize: 12, fontWeight: 700, color: colors.inkSoft, padding: "9px 0 3px" }}>{r.titulo}</div>
          ) : (
            <div key={r.id} className="rubro-de-la-planilla" style={{ padding: "7px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
              <div style={{ fontSize: 13.5, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere" }}>{r.descripcion}</div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", marginTop: 2 }}>
                <span style={{ ...numero, fontSize: 12.5, color: colors.inkSoft }}>{cantidad(r.cantidad)} {r.unidad} × {plata(r.precio)}</span>
                <span style={{ ...numero, fontSize: 13.5, fontWeight: 600, color: colors.ink }}>{plata(r.valor)}</span>
              </div>
              <div style={{ fontSize: 11.5, color: r.pasa ? colors.warning : colors.muted, marginTop: 1 }}>
                Contratado {cantidad(r.contratado)} · acumulado {cantidad(r.acumulado)} · saldo {cantidad(r.saldo)}{r.pasa ? " · pasa lo contratado" : ""}
              </div>
            </div>
          )))}
        </div>

        {adicionales.length > 0 && (
          <div style={caja}>
            <div style={{ ...rotulo, marginBottom: 4 }}>TRABAJOS ADICIONALES</div>
            {adicionales.map(l => (
              <div key={l.id} style={{ padding: "7px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
                <div style={{ fontSize: 13.5, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere" }}>{l.descripcion}</div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", marginTop: 2 }}>
                  <span style={{ ...numero, fontSize: 12.5, color: colors.inkSoft }}>{cantidad(l.cantidad)} {l.unidad || ""} × {plata(l.precio_unitario)}</span>
                  <span style={{ ...numero, fontSize: 13.5, fontWeight: 600, color: colors.ink }}>{plata(l.valor_calculado)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 11.5, color: colors.muted, marginTop: 1 }}>
                  <span>IVA {pct(k.iva_pct)}</span><span style={numero}>{plata(l.iva)}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {descuentos.length > 0 && (
          <div style={caja}>
            <div style={{ ...rotulo, marginBottom: 4 }}>DESCUENTOS DEL PERÍODO</div>
            {descuentos.map(l => <Renglon key={l.id} texto={l.descripcion || "Descuento"} valor={plata(-Number(l.valor_calculado || 0))} />)}
          </div>
        )}

        <div style={caja} className="lo-que-se-paga">
          <div style={{ ...rotulo, marginBottom: 4 }}>LO QUE SE PAGA</div>
          {pago.renglones.map(r => <Renglon key={r.texto} texto={r.texto} valor={plata(r.valor)} />)}
          <Renglon fuerte texto="Total a pagar" valor={plata(pago.total)} />
          {pago.pagado != null && <Renglon texto={pagada.texto} valor={pagada.valor} nota={pagada.nota} />}
          {aprobacionesDice(p) && <div style={{ fontSize: 12, color: colors.muted, marginTop: 8, lineHeight: 1.5 }}>{aprobacionesDice(p)}</div>}
          <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 4, lineHeight: 1.5 }}>Las retenciones del SRI se descuentan al pagar, contra tu factura.</div>
        </div>

        <button type="button" style={{ ...boton, background: colors.brand, color: "#fff", border: "none", opacity: bajando ? 0.6 : 1 }} disabled={bajando} onClick={bajar}>
          <Download size={15} /> {bajando ? "Armando…" : "Bajar en PDF"}
        </button>
        <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>El PDF es la hoja completa de la planilla, con todos los rubros del contrato.</div>
      </div>
    );
  }

  // ── Los contratos y sus planillas ──
  const ocupada = !!abierta?.cargando || !!llenando?.cargando;
  return (
    <div className="planillas-del-externo" ref={raiz} style={{ marginBottom: 18 }}>
      {elAviso}
      {lista.map(c => (
        <div key={c.contrato.id} className="contrato-del-externo">
          <div style={caja}>
            <div style={rotulo}>TU CONTRATO</div>
            <div style={{ fontSize: 16.5, fontWeight: 700, color: colors.ink, margin: "3px 0 6px", lineHeight: 1.3, overflowWrap: "anywhere" }}>{tituloDelContrato(c.contrato)}</div>
            {cifrasDelContrato(c).map(r => <Renglon key={r.texto} texto={r.texto} valor={r.valor} nota={r.nota} />)}
            <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 6 }}>Valores sin IVA.</div>
          </div>

          <div style={{ ...rotulo, margin: "2px 0 7px" }}>PLANILLAS</div>
          {(c.para_llenar || []).map(p => {
            const dice = paraLlenarDice(p), cargando = llenando?.clave === `p${p.id}`;
            return (
              <button key={`ll${p.id}`} type="button" className="planilla-para-llenar" onClick={() => llenar(p)} disabled={ocupada}
                style={{ ...caja, background: "#FFFBF4", border: `1px solid ${colors.warningBorder}`, display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: colors.font, marginBottom: 9, opacity: ocupada && !cargando ? 0.6 : 1 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: colors.ink }}>Planilla N° {p.numero}</span>
                    <Sello estado={dice.sello} />
                  </div>
                  <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 3 }}>{cargando ? "Abriendo…" : dice.dice}</div>
                  {dice.nota && <div style={{ fontSize: 12, color: colors.danger, marginTop: 3, lineHeight: 1.4, overflowWrap: "anywhere" }}>{dice.nota}</div>}
                </div>
                <ChevronRight size={17} color={colors.muted} />
              </button>
            );
          })}
          {c.puede_empezar && (
            <button type="button" className="empezar-la-planilla" onClick={() => empezar(c)} disabled={ocupada}
              style={{ ...boton, background: colors.brand, color: "#fff", border: "none", width: "100%", justifyContent: "center", padding: "12px 13px", marginBottom: 9, opacity: ocupada && llenando?.clave !== `k${c.contrato.id}` ? 0.6 : 1 }}>
              {llenando?.clave === `k${c.contrato.id}` ? "Abriendo…" : `Llenar la planilla N° ${c.siguiente}`}
            </button>
          )}
          {!c.planillas.length && !c.en_preparacion.length && !(c.para_llenar || []).length && (
            <div style={{ ...caja, fontSize: 13, color: colors.muted, textAlign: "center" }}>Todavía no hay ninguna planilla enviada.</div>
          )}
          {c.planillas.map(p => {
            const vale = loQueVale(p), falta = queFaltaDice(p), cargando = abierta?.id === p.id && abierta.cargando;
            return (
              <button key={p.id} type="button" className="planilla-en-la-lista" onClick={() => abrir(p)} disabled={ocupada}
                style={{ ...caja, display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: colors.font, marginBottom: 9, opacity: ocupada && !cargando ? 0.6 : 1 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: colors.ink }}>Planilla N° {p.numero}{p.es_final ? " · final" : ""}</span>
                    <Sello estado={estadoDice(p)} />
                  </div>
                  <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 2 }}>{periodoLargo(p.desde, p.hasta)}</div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", marginTop: 5 }}>
                    <span style={{ fontSize: 12.5, color: colors.inkSoft }}>{cargando ? "Abriendo…" : vale.texto}</span>
                    <span style={{ ...numero, fontSize: 14.5, fontWeight: 700, color: colors.ink }}>{vale.valor}</span>
                  </div>
                  {(falta || vale.nota) && <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 2, lineHeight: 1.4 }}>{falta || vale.nota}</div>}
                </div>
                <ChevronRight size={17} color={colors.muted} />
              </button>
            );
          })}
          {c.en_preparacion.map(n => (
            <div key={`b${n}`} className="planilla-en-preparacion" style={{ fontSize: 12.5, color: colors.muted, border: `1px dashed ${colors.border}`, borderRadius: 10, padding: "9px 12px", marginBottom: 9, lineHeight: 1.45 }}>{enPreparacionDice(n)}</div>
          ))}
        </div>
      ))}
    </div>
  );
}
