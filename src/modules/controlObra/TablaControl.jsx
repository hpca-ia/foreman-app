import { useState } from "react";
import { ChevronRight, ChevronDown, AlertTriangle } from "lucide-react";
import { colors } from "../../theme/colors";
import Traza from "../../components/Traza";
import { codigoODC } from "../../lib/trazabilidad";
import { fmt, gastosDe, gastosSueltos, quizaYaSeCompro } from "./calculos";
import { notaDeLaOrden } from "./presupuestoParaGastar.js";
import { netoPorRubro } from "./cuentaBeneficios.js";
import { esDeCajaChica, cajaChicaPorRubro, cajaChicaPorCapitulo } from "./origenGasto";
import MarcaCaja from "./MarcaCaja";
import { gastosDeLaPartida } from "./gastosPorAprobar.js";

// Una columna más que antes: el avance de OBRA al lado del económico. Son dos
// preguntas distintas —cuánta obra hay hecha y cuánta plata se consumió— y la
// respuesta casi nunca es la misma.
const COLS = "minmax(200px,3fr) 60px 70px repeat(6, minmax(90px,1fr)) 58px 64px";

function pctColor(pct, saldo) {
  if (saldo < 0) return colors.danger;
  if (pct >= 0.999) return colors.success;
  return colors.inkSoft;
}

function FilaRubro({ rubro: r, porRubro, sangria, comprometido = 0, onAvance = null, beneficio = 0, deCaja = 0, onPedidos = null }) {
  // Sacado del contrato por una orden de cambio: se lee tachado y en gris. Que
  // siga a la vista es el punto — alguien tiene que poder ver que ese trabajo
  // estaba y ya no está, sin ir a buscar la orden.
  // Y en el control del gasto, el original que una orden quitó entero y el
  // renglón negativo que se cancela con él (presupuestoParaGastar.js).
  const fuera = !!r.anulado_por_oc || !!r._anuladoPor || !!r._cancela;
  const nota = notaDeLaOrden(r);
  const acc = porRubro[r.id] || { anterior: 0, periodo: 0, acumulado: 0, saldo: Number(r.total_base) || 0, pct: 0 };

  return (
    <div className="tabla-row"
      style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: `7px 14px 7px ${sangria}px`, borderBottom: `1px solid ${colors.neutralSoft}`, fontSize: 12, alignItems: "center",
        opacity: fuera ? 0.5 : 1, textDecoration: fuera && !nota ? "line-through" : "none" }}>
      <span style={{ color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        title={nota ? `${r.descripcion} — ${nota}` : fuera ? `${r.descripcion} — sacado del contrato por una orden de cambio` : r.descripcion}>
        {/* Con nota, se tacha el nombre y no la fila: el renglón de abajo
            —«eliminado por OC-01»— tiene que poder leerse. */}
        <span style={{ textDecoration: fuera && nota ? "line-through" : "none" }}>
          <span style={{ color: colors.muted, marginRight: 6 }}>{r.numero}</span>{r.descripcion}
        </span>
        {/* Un renglón abajo, como él lo dijo: «eliminado por ODC». */}
        {nota && (
          <span className="nota-de-la-orden" style={{ display: "block", fontSize: 10.5, fontStyle: "italic",
            color: r._anuladoPor || r._cancela ? colors.danger : colors.warning, whiteSpace: "normal" }}>
            {nota}
          </span>
        )}
        {/* LO QUE ESTE RUBRO DEJÓ, O COSTÓ DE MÁS.
            El beneficio se carga en su propia pestaña, pero la pregunta "¿este
            rubro nos está dejando algo?" se hace acá, mirando el control. Ir a
            otra pantalla a buscarla es no hacérsela. */}
        {Math.abs(beneficio) > 0.009 && (
          <span title={beneficio > 0
            ? `Se compró $${fmt(beneficio)} por debajo de lo presupuestado en este rubro`
            : `Se pasó $${fmt(-beneficio)} del presupuesto de este rubro`}
            style={{ marginLeft: 6, fontSize: 9.5, fontWeight: 700, padding: "1px 5px", borderRadius: 9,
              whiteSpace: "nowrap",
              color: beneficio > 0 ? colors.success : colors.danger,
              background: beneficio > 0 ? colors.successSoft : colors.dangerSoft }}>
            {beneficio > 0 ? "+" : "−"}${fmt(Math.abs(beneficio))}
          </span>
        )}
        {/* CUÁNTO DE ESTE NÚMERO VINO DE CAJA CHICA.
            Un rubro cuyo gasto es todo caja chica es un rubro cuyos rubros los
            eligió alguien revisando detalles escritos a mano en el celular.
            Puede estar perfecto, pero se mira distinto. */}
        {Math.abs(deCaja) > 0.009 && <MarcaCaja monto={deCaja} de={acc.acumulado} />}
      </span>
      <span style={{ textAlign: "right", color: colors.muted, fontSize: 11 }}>{r.unidad}</span>
      <span style={{ textAlign: "right", color: colors.muted, fontSize: 11 }}>{fmt(r.cantidad)}</span>
      <span style={{ textAlign: "right", color: colors.inkSoft }}>${fmt(r.total_base)}</span>
      <span style={{ textAlign: "right", color: colors.muted }}>${fmt(acc.anterior)}</span>
      <span style={{ textAlign: "right", color: acc.periodo > 0 ? colors.brand : colors.muted, fontWeight: acc.periodo > 0 ? 600 : 400 }}>${fmt(acc.periodo)}</span>
      <span style={{ textAlign: "right", color: colors.ink }} title={acc.estimado ? "Repartido desde una agrupación a prorrata del presupuesto — no es un monto de factura" : undefined}>
        {acc.estimado && <span style={{ color: colors.muted, marginRight: 2 }}>~</span>}${fmt(acc.acumulado)}
      </span>
      {/* La columna naranja se abre como los gastos: es plata pedida y sin
          facturar, y sin poder preguntarle de dónde sale no se puede bajar. */}
      <span onClick={comprometido && onPedidos ? e => { e.stopPropagation(); onPedidos(); } : undefined}
        title={comprometido ? "Ver de qué pedidos está hecho este número" : undefined}
        style={{ textAlign: "right", color: comprometido ? colors.warning : colors.muted, fontSize: 11,
          cursor: comprometido && onPedidos ? "pointer" : undefined,
          textDecoration: comprometido && onPedidos ? "underline" : undefined }}>
        {comprometido ? `$${fmt(comprometido)}` : ""}
      </span>
      <span style={{ textAlign: "right", color: acc.saldo < 0 ? colors.danger : colors.inkSoft }}>${fmt(acc.saldo)}</span>
      {/* EL AVANCE DE OBRA, ESCRITO ACÁ.
          El % que ya había es el económico —plata invertida sobre
          presupuesto— y sube cuando se paga un anticipo aunque no se haya
          movido un ladrillo. Este dice cuánto de ESTE rubro está hecho, y lo
          sabe quien está en la obra. Se escribe donde se mira el rubro: una
          pantalla aparte para cargar avances es una pantalla que nadie abre. */}
      <span style={{ textAlign: "right" }}>
        {onAvance ? (
          <input type="number" min={0} max={100} step={5}
            defaultValue={Number(r.avance_pct) || 0}
            key={`av${r.id}-${r.avance_pct}`}
            onBlur={e => {
              const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
              if (v !== (Number(r.avance_pct) || 0)) onAvance(r, v);
            }}
            onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
            title={`Cuánto de este rubro está ejecutado en obra. El ${(acc.pct * 100).toFixed(0)}% de al lado es la plata invertida.`}
            style={{ width: 52, textAlign: "right", fontSize: 11.5, padding: "2px 4px",
              border: `1px solid ${colors.border}`, borderRadius: 5, fontFamily: colors.font,
              color: Number(r.avance_pct) > 0 ? colors.brand : colors.muted, fontWeight: 600,
              background: colors.surface }} />
        ) : (
          <span style={{ fontSize: 11.5, color: Number(r.avance_pct) > 0 ? colors.brand : colors.muted, fontWeight: 600 }}>
            {Number(r.avance_pct) || 0}%
          </span>
        )}
      </span>
      <span style={{ textAlign: "right", fontWeight: 600, color: pctColor(acc.pct, acc.saldo) }}>{(acc.pct * 100).toFixed(0)}%</span>
    </div>
  );
}

/**
 * De qué está hecho el gasto de un renglón.
 *
 * El control dice CUÁNTO lleva gastado cada rubro; esto dice DE QUÉ. Es la
 * pregunta que uno se hace apenas ve algo raro —"¿qué es este $4.200 en
 * mampostería?"— y hasta ahora había que ir al libro de facturas y buscar a
 * mano cuál apuntaba ahí.
 *
 * Lo PRORRATEADO se marca. Un monto repartido desde una agrupación no es lo
 * que dice la factura, y quien revisa tiene que poder distinguirlo sin abrirla:
 * contra un número prorrateado no se reclama nada.
 */

// DE QUÉ ESTÁ HECHO LO COMPROMETIDO.
//
// La columna naranja dice cuánta plata está pedida y todavía no facturada, y
// era el único número del control al que no se le podía preguntar de dónde
// sale: los gastos se abren renglón por renglón desde que existe esta tabla,
// pero "COMPROMETIDO $1.830" no se abría. Un número que no se puede abrir no
// se puede discutir ni bajar, y este es justamente el que decide si todavía
// hay plata para comprometer algo más.
//
// El desglose ya lo calculaba `comprometidoPorGrupo`; lo que faltaba era
// mostrarlo.
function Pedidos({ pedidos, sangria }) {
  if (!pedidos.length) {
    return (
      <div style={{ padding: `6px 14px 8px ${sangria + 14}px`, fontSize: 11, color: colors.muted,
        borderBottom: `1px solid ${colors.neutralSoft}`, background: colors.warningSoft }}>
        No hay pedidos de compra abiertos contra este renglón.
      </div>
    );
  }
  return (
    <div style={{ background: colors.warningSoft, borderBottom: `1px solid ${colors.neutralSoft}`,
      padding: `5px 14px 7px ${sangria + 14}px` }}>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.warning, letterSpacing: 0.3, marginBottom: 3 }}>
        PEDIDO Y TODAVÍA SIN FACTURA · {pedidos.length}
      </div>
      {pedidos.map(d => (
        <div key={`${d.id}-${d.parte ?? ""}`} style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: 11,
          color: colors.inkSoft, lineHeight: 1.65 }}>
          <span style={{ flex: 1, minWidth: 120 }}>
            {d.descripcion || "(sin descripción)"}
            <span style={{ color: colors.muted }}> · {d.destino}</span>
          </span>
          {/* DE DÓNDE SALIÓ EL MONTO: un acordado y un estimado no valen lo
              mismo, y el que mira este número tiene que poder distinguirlos
              sin abrir Compras. */}
          <span style={{ fontSize: 10, color: d.deProforma ? colors.muted : colors.warning, whiteSpace: "nowrap" }}>
            {d.deDonde}
          </span>
          <span style={{ fontSize: 10, color: d.firme ? colors.inkSoft : colors.muted, whiteSpace: "nowrap" }}>
            {d.estado}
          </span>
          <span style={{ fontWeight: 600, color: colors.warning, whiteSpace: "nowrap" }}>${fmt(d.monto)}</span>
        </div>
      ))}
    </div>
  );
}

// CADA GASTO ABRE SU FACTURA. Se pidió para reasignar más rápido: se ve un
// gasto mal puesto en el desglose de un rubro y se corrige ahí, sin ir al
// libro de facturas a buscarlo. Quien no puede registrar facturas lo abre para
// leer: se le muestra el papel.
function Gastos({ gastos, sangria, pagadoDe = {}, onAbrir = null }) {
  if (!gastos.length) {
    return (
      <div style={{ padding: `6px 14px 8px ${sangria + 14}px`, fontSize: 11, color: colors.muted,
        borderBottom: `1px solid ${colors.neutralSoft}`, background: colors.bg }}>
        Todavía no hay gastos cargados contra este renglón.
      </div>
    );
  }
  return (
    <div style={{ background: colors.bg, borderBottom: `1px solid ${colors.neutralSoft}` }}>
      {gastos.map((g, i) => (
        <div key={`${g.factura.id}-${i}`} className="gasto-del-desglose"
          onClick={onAbrir ? e => { e.stopPropagation(); onAbrir(g.factura); } : undefined}
          title={onAbrir ? "Abrir esta factura" : undefined}
          style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap",
            padding: `5px 14px 5px ${sangria + 14}px`, fontSize: 11.5, color: colors.inkSoft,
            cursor: onAbrir ? "pointer" : undefined }}>
          <span style={{ color: colors.muted, minWidth: 64 }}>{String(g.fecha || "").slice(0, 10)}</span>
          <span style={{ color: colors.ink, fontWeight: 500 }}>{g.proveedor}</span>
          {esDeCajaChica(g.factura) && <MarcaCaja />}
          {g.numero && <span style={{ color: colors.muted }}>{g.numero}</span>}
          {g.detalle && (
            <span style={{ color: colors.muted, flex: 1, minWidth: 100, overflow: "hidden",
              textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.detalle}</span>
          )}
          {g.agrupacion && <span style={{ color: colors.brand, fontSize: 10.5 }}>{g.agrupacion}</span>}
          {g.planilla != null && <span style={{ color: colors.muted, fontSize: 10.5 }}>planilla {g.planilla}</span>}
          {!g.exacto && (
            <span title="Repartido a prorrata desde una agrupación: no es un monto que diga la factura"
              style={{ color: colors.warning, fontSize: 10 }}>prorrateado</span>
          )}
          {g.alCapitulo && (
            <span title="Cargado al capítulo entero, sin repartir entre sus rubros"
              style={{ color: colors.muted, fontSize: 10 }}>al capítulo</span>
          )}
          {/* POR QUÉ ESTE RENGLÓN NO ESTÁ EN LA COLUMNA DE ARRIBA.
              Invertido es la plata puesta y facturada. Un anticipo no está
              facturado y lo que falta pagar todavía no salió: los dos se ven
              acá, se dicen, y así la lista explica el número en vez de
              contradecirlo. */}
          {g.anticipo && (
            <span title="Es un anticipo: la plata salió y todavía no está facturada, así que no cuenta como invertido"
              style={{ color: colors.warning, fontSize: 10, fontWeight: 600 }}>anticipo · no cuenta todavía</span>
          )}
          {!g.anticipo && (() => {
            const total = Number(g.factura?.total) || 0;
            const falta = Math.round((total - (pagadoDe[g.factura?.id] || 0)) * 100) / 100;
            if (!(falta > 0.009) || total <= 0) return null;
            const parte = Math.round(g.monto * (falta / total) * 100) / 100;
            return (
              <span title="Lo que falta pagar de esta factura entra al control cuando se pague"
                style={{ color: colors.warning, fontSize: 10 }}>faltan ${fmt(parte)} por pagar</span>
            );
          })()}
          <span style={{ marginLeft: "auto", fontWeight: 600, color: colors.ink }}>${fmt(g.monto)}</span>
          {onAbrir && <span className="abrir-factura" style={{ fontSize: 10.5, color: colors.brand, fontWeight: 600 }}>Abrir ›</span>}
        </div>
      ))}
    </div>
  );
}

/**
 * LAS ÓRDENES DE CAMBIO QUE TODAVÍA NO SE APROBARON, debajo del total y en
 * ámbar (Hernán, 17/12/2026): «con un subtotal distinto de órdenes de cambio no
 * aprobadas». Cada orden con sus partidas —las adiciones suman, las
 * reducciones restan— y lo gastado en ellas. No suman al total de la obra ni a
 * la utilidad. Y en rojo, los gastos que quedaron en una orden que ya no se va
 * a aprobar: esos hay que reasignarlos.
 *
 * @param bloque  el de gastosPorAprobar.js → bloqueDeOrdenesPorAprobar
 */
function OrdenesPorAprobar({ bloque, facturas = [], asignaciones = [], pagadoDe = {}, onAbrirFactura = null }) {
  const [abiertas, setAbiertas] = useState(() => new Set());
  const [verGastos, setVerGastos] = useState(null);
  const alternar = id => setAbiertas(s => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x; });
  const fila = { display: "grid", gridTemplateColumns: COLS, gap: 8, alignItems: "center" };
  const der = { textAlign: "right" };
  const plata = v => (v < 0 ? `−$${fmt(-v)}` : `$${fmt(v)}`);
  const reasignar = bloque.paraReasignar || [];
  return (
    <div className="ordenes-por-aprobar-en-el-control">
      {bloque.ordenes.length > 0 && (
        <>
          <div style={{ ...fila, padding: "10px 14px", background: colors.warningSoft, borderTop: `2px solid ${colors.warning}`,
            borderBottom: `1px solid ${colors.warningBorder}`, fontSize: 11, fontWeight: 700, color: colors.warning }}>
            <span>ÓRDENES DE CAMBIO POR APROBAR · NO SUMAN AL TOTAL</span>
            <span /><span />
            <span style={der} title="Lo que valen si se aprueban: las adiciones menos las reducciones, con IVA">{plata(bloque.subtotal)}</span>
            <span style={der}>${fmt(bloque.anterior)}</span>
            <span style={der}>${fmt(bloque.periodo)}</span>
            <span style={der}>${fmt(bloque.gastado)}</span>
            <span style={der}>—</span>
            <span style={{ ...der, color: bloque.saldo < 0 ? colors.danger : colors.warning }}
              title="Lo que valen las adiciones menos lo que ya se gastó en ellas">{plata(bloque.saldo)}</span>
            <span /><span />
          </div>
          <div style={{ padding: "6px 14px 8px", background: colors.warningSoft, borderBottom: `1px solid ${colors.warningBorder}`,
            fontSize: 11, color: colors.warning, lineHeight: 1.5 }}>
            Lo que valen si se aprueban —las adiciones suman, las reducciones restan— y lo que ya se gastó en ellas.
            No entra al total de la obra ni a la utilidad. El día que se aprueba una, sus gastos pasan solos a sus
            rubros, arriba, y la orden queda en verde.
          </div>
          {bloque.ordenes.map(o => {
            const abierta = abiertas.has(o.id);
            return (
              <div key={o.id}>
                <div className="orden-por-aprobar" onClick={() => alternar(o.id)}
                  style={{ ...fila, padding: "8px 14px", background: colors.warningSoft, borderBottom: `1px solid ${colors.warningBorder}`,
                    cursor: "pointer", fontSize: 11, fontWeight: 700, color: colors.warning }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
                    {abierta ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    <span style={{ flexShrink: 0 }}>{o.codigo}</span>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.titulo}</span>
                    <span style={{ fontWeight: 400, flexShrink: 0 }}>· {o.estado === "borrador" ? "en borrador" : "enviada"}</span>
                  </span>
                  <span /><span />
                  <span style={der} title={`Adiciones ${plata(o.adiciones)} · reducciones ${plata(o.reducciones)}`}>{plata(o.subtotal)}</span>
                  <span style={der}>${fmt(o.anterior)}</span>
                  <span style={der}>${fmt(o.periodo)}</span>
                  <span style={der}>${fmt(o.gastado)}</span>
                  <span style={der}>—</span>
                  <span style={{ ...der, color: o.saldo < 0 ? colors.danger : colors.warning }}>{plata(o.saldo)}</span>
                  <span /><span />
                </div>
                {abierta && o.partidas.map(pt => (
                  <div key={pt.id}>
                    <div className="partida-por-aprobar" onClick={pt.reduce ? undefined : () => setVerGastos(v => (v === pt.id ? null : pt.id))}
                      title={pt.reduce ? "Reducción: resta lo suyo y no recibe gastos" : "Ver de qué gastos está hecho este número"}
                      style={{ ...fila, padding: "7px 14px 7px 28px", borderBottom: `1px solid ${colors.neutralSoft}`, fontSize: 12,
                        background: colors.surface, boxShadow: `inset 3px 0 0 ${colors.warningBorder}`, cursor: pt.reduce ? "default" : "pointer" }}>
                      <span style={{ color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {pt.reduce && <span style={{ color: colors.danger, marginRight: 4 }}>(–)</span>}
                        {pt.item && <span style={{ color: colors.muted, marginRight: 6 }}>{pt.item}</span>}{pt.descripcion}
                      </span>
                      <span style={{ ...der, color: colors.muted }}>{pt.unidad}</span>
                      <span style={{ ...der, color: colors.muted }}>{fmt(pt.cantidad)}</span>
                      <span style={{ ...der, color: pt.reduce ? colors.danger : colors.ink }}>{plata(pt.monto)}</span>
                      <span style={der}>{pt.reduce ? "—" : `$${fmt(pt.anterior)}`}</span>
                      <span style={der}>{pt.reduce ? "—" : `$${fmt(pt.periodo)}`}</span>
                      <span style={der}>{pt.reduce ? "—" : `$${fmt(pt.gastado)}`}</span>
                      <span style={der}>—</span>
                      <span style={{ ...der, color: pt.saldo < 0 ? colors.danger : colors.inkSoft }}>{pt.reduce ? "—" : plata(pt.saldo)}</span>
                      <span /><span />
                    </div>
                    {verGastos === pt.id && (
                      <Gastos sangria={28} pagadoDe={pagadoDe} onAbrir={onAbrirFactura}
                        gastos={gastosDeLaPartida(pt.id, { facturas, asignaciones })} />
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </>
      )}
      {reasignar.length > 0 && (
        <div className="gastos-para-reasignar" style={{ padding: "9px 14px", background: colors.dangerSoft,
          borderTop: `2px solid ${colors.danger}`, fontSize: 11.5, color: colors.danger, lineHeight: 1.6 }}>
          <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
            <AlertTriangle size={12} />
            {reasignar.length === 1 ? "Un gasto quedó en una orden de cambio que ya no se va a aprobar"
              : `${reasignar.length} gastos quedaron en órdenes de cambio que ya no se van a aprobar`}: hay que reasignar{reasignar.length === 1 ? "lo" : "los"}
          </div>
          {reasignar.map((g, i) => (
            <div key={`${g.factura.id}-${i}`} className="gasto-para-reasignar"
              onClick={onAbrirFactura ? () => onAbrirFactura(g.factura) : undefined}
              style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", cursor: onAbrirFactura ? "pointer" : undefined }}>
              <span style={{ color: colors.muted, minWidth: 64 }}>{String(g.factura.fecha || "").slice(0, 10)}</span>
              <span style={{ color: colors.ink, fontWeight: 500 }}>{g.factura.razon_social || "—"}</span>
              {g.factura.numero_factura && <span style={{ color: colors.muted }}>{g.factura.numero_factura}</span>}
              <span>{g.porque}{g.partida ? ` (${g.partida})` : ""}</span>
              <span style={{ marginLeft: "auto", fontWeight: 700 }}>${fmt(g.monto)}</span>
              {onAbrirFactura && <span style={{ fontSize: 10.5, color: colors.brand, fontWeight: 600 }}>Abrir ›</span>}
            </div>
          ))}
          <div style={{ color: colors.muted, marginTop: 3 }}>
            No suman en ningún lado hasta que se reasignen: abrí la factura y elegí a dónde va.
          </div>
        </div>
      )}
    </div>
  );
}

export default function TablaControl({ grupos, porRubro, totales, modo = "capitulo", comprometido = null,
  fuera = [], obra = null, facturas = [], asignaciones = [], rubros = [], actividades = [], pagos = [],
  onAvance = null, beneficios = [], onAbrirFactura = null, porAprobar = null }) {
  // EL BENEFICIO, PEGADO AL RUBRO.
  //
  // Vive en su propia pestaña porque ahí se carga, pero la pregunta "¿este
  // rubro nos está dejando algo?" se hace acá, mirando el control: ir a otra
  // pantalla a buscarla es no hacerse la pregunta. Una marca verde o roja al
  // lado del renglón alcanza; el detalle está en Beneficios.
  // Solo lo ya comprado: un beneficio previsto sale de una proforma y todavía
  // puede no pasar.
  const beneficioDe = netoPorRubro(beneficios, rubros);
  // Lo que cada rubro recibió por la puerta de la caja chica.
  const deCajaDe = cajaChicaPorRubro(facturas, asignaciones);
  // Lo pagado de cada factura, para poder decir en cada renglón qué parte
  // todavía no entró al control.
  const pagadoDe = {};
  pagos.forEach(p => { pagadoDe[p.factura_id] = (pagadoDe[p.factura_id] || 0) + (Number(p.monto) || 0); });
  // Y lo que se cargó al capítulo entero, que por rubro no aparece en ningún
  // lado: es así como entra la mayoría de los gastos de caja chica.
  const deCajaCap = cajaChicaPorCapitulo(facturas, asignaciones);
  const cajaDelGrupo = g => (g.rubros || []).reduce((t, r) => t + (deCajaDe[r.id] || 0), 0)
    + (modo === "capitulo" ? (deCajaCap[g.capitulo] || 0) : 0);
  // Qué renglón está abierto mostrando sus gastos. Uno a la vez: abrir varios
  // llena la pantalla de listas y se pierde la tabla, que es lo que se vino a
  // mirar.
  const [verGastos, setVerGastos] = useState(null);
  // Qué columna naranja está desplegada: lo comprometido también se abre.
  const [verPedidos, setVerPedidos] = useState(null);
  const [verDetalle, setVerDetalle] = useState(false);
  // Se guardan los CERRADOS, no los abiertos: así al cambiar de agrupación
  // los grupos nuevos aparecen abiertos en vez de colapsarse todos.
  const [cerrados, setCerrados] = useState(() => new Set());

  function toggle(cap) {
    setCerrados(prev => {
      const n = new Set(prev);
      if (n.has(cap)) n.delete(cap); else n.add(cap);
      return n;
    });
  }

  if (!grupos.length) {
    return <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Esta obra no tiene rubros.</div>;
  }


  // CUÁNTO DE LO COMPROMETIDO CAE EN UNA FILA Y CUÁNTO NO.
  //
  // Se mide contra lo que las filas REALMENTE muestran, no contra una regla:
  // así aparece cualquiera sea el motivo por el que un pedido no encontró su
  // grupo —no apunta a ningún rubro, apunta a un capítulo con un nombre que
  // esta obra no tiene, o quedó colgado del proyecto y no de la obra—.
  //
  // Sin esto, el total decía "$1.830 comprometido" con cero facturas cargadas
  // y ninguna fila en la que mirar: el número estaba ahí y no había de dónde
  // agarrarse para averiguar de qué venía.
  const ubicado = grupos.reduce((t, g) => t + ((modo === "actividad"
    ? comprometido?.porActividad?.[g.clave]
    : comprometido?.porCapitulo?.[g.capitulo]) || 0), 0);
  const sinUbicar = (comprometido?.total || 0) - ubicado;
  const detalle = comprometido?.detalle || [];
  // De qué está hecho el comprometido. Un número solo no se puede discutir ni
  // bajar; sabiendo que son tres aprobadas y una esperando visto, se sabe a
  // quién ir a buscar. Al final de la obra tiene que quedar en cero.
  const ETIQUETA = {
    pendiente_aprobacion: "esperando visto", aprobada: "aprobada", comprada: "comprada",
    requiere_info: "devuelta",
  };
  // Pedidos vivos que ya tienen una factura cargada por el mismo monto: la
  // misma plata contada dos veces, comprometida y gastada.
  const yaFacturado = quizaYaSeCompro(comprometido?.detalle || [], facturas);
  const desgloseComprometido = Object.entries(comprometido?.porEstado || {})
    .sort((a, b) => b[1] - a[1])
    .map(([e, v]) => `$${fmt(v)} ${ETIQUETA[e] || e}`)
    .join(" · ") + "\n\nPedidos de compra vivos y sin factura. Cuando la factura entra al control, dejan de estar comprometidos: al final de la obra esto queda en cero.";

  return (
    <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
      <div style={{ overflowX: "auto" }}>
        <div style={{ minWidth: 900 }}>

          {/* Encabezado */}
          <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "8px 14px", background: colors.bg, borderBottom: `1px solid ${colors.border}`, fontSize: 9, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>
            <span>{modo === "actividad" ? "AGRUPACIÓN / RUBRO" : "CAPÍTULO / RUBRO"}</span>
            <span style={{ textAlign: "right" }}>UND</span>
            <span style={{ textAlign: "right" }}>CANT</span>
            <span style={{ textAlign: "right" }}>PRESUPUESTO</span>
            <span style={{ textAlign: "right" }}>ACUM. ANT.</span>
            <span style={{ textAlign: "right" }}>ESTE PERÍODO</span>
            <span style={{ textAlign: "right" }}>INVERTIDO</span>
            {/* Lo pedido y todavía no facturado. Un capítulo al 80% con otro
                20% comprometido ya está gastado, aunque el papel no llegue. */}
            <span style={{ textAlign: "right" }} title="Solicitudes de compra vivas y sin factura: plata ya comprometida contra este grupo">COMPROMETIDO</span>
            <span style={{ textAlign: "right" }}>SALDO</span>
            <span style={{ textAlign: "right" }} title="Cuánto de cada rubro está ejecutado en obra">OBRA</span>
            <span style={{ textAlign: "right" }} title="Plata invertida sobre presupuesto">AVANCE</span>
          </div>

          {grupos.map(g => {
            const abierto = !cerrados.has(g.clave || g.capitulo);
            // La misma plata, leída por la vista que esté puesta: el pedido se
            // hace contra una agrupación y el contrato está por capítulos.
            const pedido = (modo === "actividad"
              ? comprometido?.porActividad?.[g.clave]
              : comprometido?.porCapitulo?.[g.capitulo]) || 0;
            const libre = g.saldo - pedido;
            return (
              <div key={g.clave || g.capitulo}>
                {/* Capítulo o actividad */}
                <div onClick={() => toggle(g.clave || g.capitulo)}
                  style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "9px 14px", background: colors.brandSoft, borderBottom: `1px solid ${colors.border}`, cursor: "pointer", fontSize: 11, fontWeight: 700, color: colors.brand, alignItems: "center" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
                    {abierto ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    {g.codigo && <span style={{ opacity: 0.6 }}>{g.codigo}</span>}
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                      ...(g.rubros.length > 0 && g.rubros.every(r => r.orden_cambio_id) ? { color: colors.success } : {}) }}>{g.capitulo}</span>
                    <span style={{ fontWeight: 400, opacity: 0.7 }}>({g.rubros.length})</span>
                    {/* CUÁNTO DE ESTE CAPÍTULO SE PAGÓ DE CAJA CHICA.
                        Mirar el control y ver dónde se acumula la caja chica
                        es lo que permite preguntarse si está bien asignada:
                        un capítulo que casi no se compró y sin embargo tiene
                        mil dólares de caja chica, probablemente los tenga
                        prestados de otro. */}
                    {Math.abs(cajaDelGrupo(g)) > 0.009 && <MarcaCaja monto={cajaDelGrupo(g)} de={g.acumulado} />}
                    {/* Esto se gastó sin estar contratado: salarios, oficina,
                        logística. Que se vea distinto es el punto. */}
                    {/* LOS RUBROS DE UNA ORDEN ESTÁN CON IVA ACÁ Y SIN IVA EN
                        EL PAPEL, y nada lo decía: el que compara el capítulo
                        contra la orden firmada encuentra un 15% de diferencia
                        en cada renglón y sale a buscar el rubro que falta.
                        Encima el capítulo no suma la orden entera, porque sus
                        líneas pueden caer en otros capítulos. */}
                    {g.rubros.some(r => r.orden_cambio_id) && (
                      <span title="El control trabaja con IVA; la orden de cambio se firma sin IVA. Y una orden puede dejar líneas en otros capítulos, así que este total no es el de la orden."
                        style={{ background: colors.neutralSoft || "#F3F4F6", color: colors.muted, borderRadius: 10,
                          padding: "1px 7px", fontSize: 9, fontWeight: 600, flexShrink: 0 }}>
                        con IVA · el papel va sin IVA
                      </span>
                    )}
                    {/* APROBADA, EN VERDE (Hernán, 17/12/2026: «el rato que se
                        aprueben ya se hacen en verde»). Lo de una orden que
                        todavía no se aprobó va abajo del total, en ámbar. */}
                    {g.rubros.length > 0 && g.rubros.every(r => r.orden_cambio_id) && (
                      <span className="orden-aprobada" title="Orden de cambio aprobada: suma al control y a la utilidad"
                        style={{ background: colors.successSoft, color: colors.success, borderRadius: 10,
                          padding: "1px 7px", fontSize: 9, fontWeight: 700, flexShrink: 0 }}>
                        aprobada
                      </span>
                    )}
                    {g.sinPresupuesto && (
                      <span title="Gasto sin presupuesto: no estaba contratado, por eso el saldo va en negativo"
                        style={{ background: colors.warningSoft, color: colors.warning, borderRadius: 10,
                          padding: "1px 7px", fontSize: 9, fontWeight: 600, flexShrink: 0 }}>
                        sin presupuesto
                      </span>
                    )}
                    {g.cruzaCapitulos && (
                      <span title={`Esta agrupación toca ${g.capitulos.length} capítulos: ${g.capitulos.join(", ")}. El gasto que se le asigne se reparte entre ellos a prorrata.`}
                        style={{ display: "flex", alignItems: "center", gap: 3, background: colors.warningSoft, color: colors.warning, borderRadius: 10, padding: "1px 7px", fontSize: 9, fontWeight: 600, flexShrink: 0 }}>
                        <AlertTriangle size={9} /> {g.capitulos.length} capítulos
                      </span>
                    )}
                  </span>
                  <span /><span />
                  <span style={{ textAlign: "right" }}>${fmt(g.base)}</span>
                  <span style={{ textAlign: "right" }}>${fmt(g.anterior)}</span>
                  <span style={{ textAlign: "right" }}>${fmt(g.periodo)}</span>
                  <span style={{ textAlign: "right" }}>${fmt(g.acumulado)}</span>
                  <span onClick={pedido ? e => { e.stopPropagation(); setVerPedidos(v => (v === `g${g.clave || g.capitulo}` ? null : `g${g.clave || g.capitulo}`)); } : undefined}
                    title={pedido ? "Ver de qué pedidos está hecho este número" : undefined}
                    style={{ textAlign: "right", color: pedido ? colors.warning : colors.muted,
                      cursor: pedido ? "pointer" : undefined, textDecoration: pedido ? "underline" : undefined }}>
                    {pedido ? `$${fmt(pedido)}` : "—"}
                  </span>
                  <span style={{ textAlign: "right", color: libre < 0 ? colors.danger : colors.brand }}
                    title={pedido ? `Quedan $${fmt(g.saldo)} sin contar lo comprometido; contándolo, $${fmt(libre)}` : undefined}>
                    ${fmt(g.saldo)}
                  </span>
                  {/* El avance es contra algo: sin presupuesto no hay contra qué. */}
                  <span style={{ textAlign: "right", fontSize: 10.5, color: colors.muted }}>
                    {(() => {
                      // El avance de obra del grupo, pesado por lo que vale
                      // cada rubro: uno de cien mil al 50% no pesa lo mismo
                      // que uno de mil al 100%.
                      const vivos = (g.rubros || []).filter(r => Number(r.total_base) > 0);
                      const base = vivos.reduce((t, r) => t + Number(r.total_base), 0);
                      if (!base) return "—";
                      const hecho = vivos.reduce((t, r) => t + Number(r.total_base) * (Number(r.avance_pct) || 0) / 100, 0);
                      return `${Math.round((hecho / base) * 100)}%`;
                    })()}
                  </span>
                  <span style={{ textAlign: "right" }}>{g.base > 0 ? `${(g.pct * 100).toFixed(0)}%` : "—"}</span>
                </div>

                {/* UN GRUPO SIN RUBROS TAMBIÉN SE ABRE.
                    "GASTOS SIN PRESUPUESTO (0)" mostraba mil dólares y, al
                    hacerle clic, no pasaba nada: no tiene rubros que
                    desplegar porque esa plata se cargó contra agrupaciones
                    —viáticos, logística, honorarios—, no contra el contrato.
                    El número estaba y no había forma de preguntarle de dónde
                    venía. Ahora se abre con sus gastos, uno por uno. */}
                {verPedidos === `g${g.clave || g.capitulo}` && (
                  <Pedidos sangria={14}
                    pedidos={(comprometido?.detalle || []).filter(d => (modo === "actividad"
                      ? d.claveAct === (g.clave || g.capitulo)
                      : d.capitulo === g.capitulo))} />
                )}

                {abierto && !g.rubros.length && (
                  <Gastos sangria={14} pagadoDe={pagadoDe} onAbrir={onAbrirFactura}
                    gastos={modo === "actividad"
                      ? gastosDe({ actividadId: Number(String(g.clave).slice(1)) }, { facturas, asignaciones, rubros })
                      : gastosSueltos({ facturas, asignaciones, rubros, actividades })} />
                )}

                {abierto && g.rubros.map(r => (
                  <div key={r.id} onClick={() => setVerGastos(v => (v === `r${r.id}` ? null : `r${r.id}`))}
                    style={{ cursor: "pointer" }} title="Ver de qué gastos está hecho este número">
                    <FilaRubro rubro={r} porRubro={porRubro} sangria={14} onAvance={onAvance}
                      beneficio={beneficioDe[r.id] || 0}
                      deCaja={deCajaDe[r.id] || 0}
                      comprometido={comprometido?.porRubro?.[r.id] || 0}
                      onPedidos={() => setVerPedidos(v => (v === `r${r.id}` ? null : `r${r.id}`))} />
                    {verPedidos === `r${r.id}` && (
                      <Pedidos sangria={14}
                        pedidos={(comprometido?.detalle || []).filter(d => Number(d.rubroId) === Number(r.id))} />
                    )}
                    {verGastos === `r${r.id}` && (
                      <Gastos sangria={14} pagadoDe={pagadoDe} onAbrir={onAbrirFactura}
                        gastos={gastosDe({ rubroId: r.id }, { facturas, asignaciones, rubros })} />
                    )}
                  </div>
                ))}
              </div>
            );
          })}

          {/* PLATA QUE NO ESTÁ EN ESTOS TOTALES.
              Una factura sin planilla no tiene corte al cual sumarse, así que
              `calcularControl` la saltea. Hasta acá eso pasaba en silencio: el
              gasto existía, se veía en el libro de facturas, y en el control
              valía cero. Un control que pierde plata sin avisar es peor que no
              tener control, porque igual se decide con él. */}
          {porRubro?._fueraDePlanilla > 0.005 && (
            <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "9px 14px",
              background: colors.warningSoft, borderBottom: `1px solid ${colors.warningBorder}`,
              fontSize: 11.5, color: colors.warning, alignItems: "center" }}>
              <span style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                <AlertTriangle size={12} /> FUERA DE PLANILLA — NO SUMA ACÁ
              </span>
              <span /><span />
              <span style={{ textAlign: "right", fontWeight: 700 }}>${fmt(porRubro._fueraDePlanilla)}</span>
              <span /><span /><span /><span /><span /><span />
            </div>
          )}
          {porRubro?._fueraDePlanilla > 0.005 && (
            <div style={{ padding: "7px 14px 9px", background: colors.warningSoft,
              borderBottom: `1px solid ${colors.border}`, fontSize: 11, color: colors.warning, lineHeight: 1.55 }}>
              {porRubro._facturasFueraDePlanilla === 1 ? "Una factura está" : `${porRubro._facturasFueraDePlanilla} facturas están`}{" "}
              cargadas y asignadas a su rubro, pero sin planilla. Sin un corte al cual sumarse no entran en
              ninguna columna de arriba: el invertido y el avance de esta tabla están <strong>por debajo</strong> de
              lo que realmente se gastó. Asignales planilla en el libro de facturas y entran solas.
            </div>
          )}

          {/* COMPRADO Y SIN FACTURA: el hueco entre que sale la plata y llega
              el papel. No es comprometido —ya se gastó— ni está planillado
              —no hay documento—, así que si no tuviera su propio renglón sería
              gasto real que no aparece en ninguna columna. Dura días o semanas
              y es donde se pierde el gasto si nadie lo mira. */}
          {comprometido?.compradas > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "9px 14px",
              background: colors.warningSoft, borderBottom: `1px solid ${colors.warningBorder}`,
              fontSize: 11.5, color: colors.warning, alignItems: "center" }}>
              <span style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}
                title={comprometido.detalleComprado.map(d => `${d.descripcion}: $${fmt(d.monto)}${d.faltaDeLaOrden
                  ? ` (lo que falta de la orden: lo pagado, $${fmt(d.documento)}, ya está en el control)` : ""}`).join("\n")}>
                <AlertTriangle size={12} /> COMPRADO, FALTA LA FACTURA
                <span style={{ fontWeight: 400 }}>
                  ({comprometido.compradas} {comprometido.compradas === 1 ? "compra" : "compras"})
                </span>
              </span>
              <span /><span />
              <span style={{ textAlign: "right", fontWeight: 700 }}>${fmt(comprometido.comprado)}</span>
              <span /><span /><span /><span /><span /><span />
            </div>
          )}

          {/* DE QUÉ ESTÁ HECHO EL COMPROMETIDO, renglón por renglón.
              Un total que no se puede abrir no se puede discutir ni corregir,
              y un número de plata que nadie puede auditar es peor que no
              tenerlo: se toman decisiones con él. Acá está cada pedido vivo con
              su estado, su monto, a qué apunta y de qué campo salió la cifra
              —`monto` lo pone la proforma elegida, `monto_estimado` es lo que
              se pidió—, para poder contrastarlo contra la pantalla de Compras
              línea por línea. */}
          {detalle.length > 0 && (
            <div style={{ borderBottom: `1px solid ${colors.border}`, background: colors.surface }}>
              <button onClick={() => setVerDetalle(v => !v)}
                style={{ width: "100%", textAlign: "left", background: "none", border: "none",
                  padding: "8px 14px", cursor: "pointer", fontFamily: colors.font,
                  fontSize: 11.5, color: colors.inkSoft, display: "flex", gap: 7, alignItems: "center" }}>
                <span style={{ color: colors.brand, fontWeight: 700 }}>
                  {verDetalle ? "▾" : "▸"} De qué está hecho el comprometido
                </span>
                <span style={{ color: colors.muted }}>
                  {new Set(detalle.map(d => d.id)).size} {new Set(detalle.map(d => d.id)).size === 1 ? "pedido vivo" : "pedidos vivos"} · ${fmt(comprometido.total)}
                  {sinUbicar > 0.005 && ` · $${fmt(sinUbicar)} sin ubicar en ninguna fila`}
                </span>
              </button>
              {verDetalle && (
                <div style={{ padding: "0 14px 10px" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(140px,1fr) 100px 92px minmax(120px,1.2fr)",
                    gap: 8, fontSize: 9.5, fontWeight: 700, color: colors.muted, padding: "4px 0",
                    borderBottom: `1px solid ${colors.neutralSoft}` }}>
                    <span>PEDIDO</span><span>ESTADO</span>
                    <span style={{ textAlign: "right" }}>MONTO</span><span>CONTRA QUÉ</span>
                  </div>
                  {detalle.map(d => (
                    <div key={`${d.id}-${d.parte ?? ""}`} style={{ display: "grid",
                      gridTemplateColumns: "minmax(140px,1fr) 100px 92px minmax(120px,1.2fr)", gap: 8,
                      fontSize: 11, padding: "5px 0", borderBottom: `1px solid ${colors.neutralSoft}`,
                      alignItems: "center" }}>
                      <span style={{ color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                        title={d.descripcion}>
                        {/* La orden de compra, con su código: es por el que se la busca en Compras. */}
                        <strong style={{ color: colors.brand, fontWeight: 600 }}>{codigoODC(d.id)}</strong> {d.descripcion || ""}
                      </span>
                      <span style={{ color: colors.muted }}>{ETIQUETA[d.estado] || d.estado}</span>
                      <span style={{ textAlign: "right", color: colors.ink, fontWeight: 600 }}
                        title={`Monto: ${d.deDonde}`}>
                        ${fmt(d.monto)}{d.deProforma ? "" : " e"}
                      </span>
                      <span style={{ color: d.destino === "SIN ASIGNAR" ? colors.warning : colors.muted,
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                        title={d.destino}>{d.destino}</span>
                      {/* YA TIENE SU FACTURA Y SIGUE COMPROMETIDO.
                          Un pedido deja de pesar cuando se lo marca comprado o
                          cuando se engancha su factura. Si no se hace ninguna
                          de las dos, la factura entra al control y el pedido
                          sigue ahí: la misma plata contada dos veces, y no hay
                          forma de notarlo mirando un total. */}
                      {yaFacturado[d.id] && (
                        <span style={{ gridColumn: "1 / -1", fontSize: 10.5, color: colors.warning, marginTop: -2 }}
                          title="Cerrá el pedido en Órdenes de compra, o enganchale esta factura al editarla: hasta entonces el control cuenta esta plata dos veces">
                          ⚠ Ya hay una factura cargada por ${fmt(yaFacturado[d.id].total)} —{" "}
                          {yaFacturado[d.id].razon_social || "sin proveedor"}
                          {yaFacturado[d.id].detalle ? ` · ${String(yaFacturado[d.id].detalle).slice(0, 50)}` : ""}:
                          {" "}si es esta compra, el control la está contando dos veces.
                          {yaFacturado[d.id]._traza && <Traza t={yaFacturado[d.id]._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                        </span>
                      )}
                    </div>
                  ))}
                  <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
    Cuando hay una proforma subida manda el documento, no lo que alguien calculó al pedir; la{" "}
                    <strong>e</strong> aparece solo cuando no hay ningún papel y el monto es el estimado. Pasá el mouse
                    por la cifra y dice de dónde salió. Lo que dice <strong>SIN ASIGNAR</strong> suma al total y no
                    aparece en ninguna fila de arriba: asignalo a un rubro desde Órdenes de compra y cae en su capítulo.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PEDIDOS QUE EL CONTROL NO ESTÁ CONTANDO, y por qué.
              Un pedido que la regla deja afuera es plata que alguien pidió y
              que no aparece en ningún número de esta pantalla. Que falte puede
              estar bien —es de otra obra— o puede ser un dato mal puesto, y
              desde acá no había manera de distinguirlo: simplemente no estaba.
              Ahora está, con su motivo, que es lo que dice cómo arreglarlo. */}
          {fuera.length > 0 && (
            <div style={{ padding: "9px 14px", background: colors.warningSoft,
              borderBottom: `1px solid ${colors.warningBorder}`, fontSize: 11.5, color: colors.warning, lineHeight: 1.6 }}>
              <div style={{ fontWeight: 700, marginBottom: 3, display: "flex", alignItems: "center", gap: 6 }}>
                <AlertTriangle size={12} />
                {fuera.length === 1 ? "Un pedido de compra no entra en este control" : `${fuera.length} pedidos de compra no entran en este control`}
              </div>
              {fuera.map(f => (
                <div key={f.id} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ color: colors.ink }}>{f.descripcion || `#${f.id}`}</span>
                  <span style={{ fontWeight: 700 }}>
                    ${fmt(Number(f.monto ?? f.monto_estimado) || 0)}
                  </span>
                  <span>· {f.porque}</span>
                  <span style={{ color: colors.muted }}>
                    (pedido obra {f.obra_id ?? "—"} / proyecto {f.lead_id ?? "—"})
                  </span>
                </div>
              ))}
              <div style={{ color: colors.muted, marginTop: 4 }}>
                Esta obra es la <strong>{obra?.id}</strong> y su proyecto es el{" "}
                <strong>{obra?.lead_id ?? "— (ninguno)"}</strong>. Un pedido entra si apunta a esta obra,
                o si no apunta a ninguna y es de este proyecto.
              </div>
            </div>
          )}

          {/* Lo DEVUELTO no vive acá: vive en Compras.
              Estuvo un rato en esta tabla y estaba de más. El control dice en
              qué va la plata de la obra; un pedido rebotado no es plata de la
              obra —nadie la aprobó— sino una tarea de quien lo pidió. Ponerlo
              acá obliga a leer, en la pantalla de los números, algo sobre lo
              que esta pantalla no puede hacer nada. */}

          {/* Total */}
          <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 8, padding: "11px 14px", background: colors.ink, fontSize: 12, fontWeight: 700, color: "#fff", alignItems: "center" }}>
            <span>TOTAL OBRA</span>
            <span /><span />
            <span style={{ textAlign: "right" }}>${fmt(totales.base)}</span>
            <span style={{ textAlign: "right" }}>${fmt(totales.anterior)}</span>
            <span style={{ textAlign: "right" }}>${fmt(totales.periodo)}</span>
            <span style={{ textAlign: "right" }}>${fmt(totales.acumulado)}</span>
            <span style={{ textAlign: "right" }}
              title={comprometido?.total ? desgloseComprometido : undefined}>
              {comprometido?.total ? `$${fmt(comprometido.total)}` : "—"}</span>
            <span style={{ textAlign: "right" }}>${fmt(totales.saldo)}</span>
            <span />
            <span style={{ textAlign: "right" }}>{(totales.pct * 100).toFixed(1)}%</span>
          </div>

          {porAprobar && (porAprobar.ordenes?.length > 0 || porAprobar.paraReasignar?.length > 0) && (
            <OrdenesPorAprobar bloque={porAprobar} facturas={facturas} asignaciones={asignaciones}
              pagadoDe={pagadoDe} onAbrirFactura={onAbrirFactura} />
          )}

        </div>
      </div>
    </div>
  );
}
