import { Fragment, useState } from "react";
import { Check, X, Sparkles, RotateCcw, AlertTriangle, ChevronDown, ChevronRight } from "lucide-react";
import { colors } from "../../theme/colors";
import { comprobar, dichoDeLaComprobacion, comoSeDecidio, dichoDeLaCuenta, delPapelDe, plata } from "./porRenglones.js";
import { destinoDe } from "./destinoDelRenglon.js";
import DestinoEnElPresupuesto from "../../components/DestinoEnElPresupuesto";

// LOS RENGLONES DE UNA COTIZACIÓN, DEBAJO DE ELLA.
//
// Hernán, 3/12/2026: «cuando NOVA lee un documento que el residente sube, que
// lea los ítems, así se puede aprobar por ítem y no toda la cotización».
//
// Lo que se ve es lo que dice el papel: qué, cuántos, a cuánto y cuánto suma
// cada renglón, sin IVA, y abajo si eso suma lo mismo que el papel. Quien da el
// visto tiene una casilla por renglón, todas marcadas: saca la de lo que no
// aprueba. Los demás ven la lista y, cuando ya se decidió, qué entró y qué no.
//
// SI LO LEÍDO NO SUMA LO DEL PAPEL SE DICE, CON LOS NÚMEROS, Y NO SE TRABA: el
// papel está a un toque y quien aprueba es quien decide.

const cant = v => Number(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });

/** «4 u × $30,00», con lo que el papel traiga. */
function comoSeCobra(x) {
  const q = Number(x.cantidad) || 0, u = Number(x.unitario) || 0;
  const cuanto = q ? `${cant(q)}${x.unidad ? ` ${x.unidad}` : ""}` : "";
  if (cuanto && u) return `${cuanto} × ${plata(u)}`;
  return cuanto || (u ? `a ${plata(u)}` : "");
}

const botonChico = {
  background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
  fontSize: 11, color: colors.brand, display: "inline-flex", alignItems: "center", gap: 4,
};

/**
 * @param cotizacion  el adjunto (su `lectura` es el pie del papel)
 * @param items       sus renglones
 * @param leyendo     null, o el paso en el que va NOVA ("" si todavía no dijo)
 * @param error       por qué no se pudo leer, si falló
 * @param puedeLeer   si quien mira puede pedir la lectura
 * @param onLeer      (forzar) => void
 * @param marcando    si quien mira decide por renglón: muestra las casillas
 * @param fuera       Set con los id de los renglones sin marcar
 * @param cuenta      la cuenta de lo marcado (porRenglones.cuentaDeLoAprobado)
 * @param escogido    lo que la orden le compra a este papel (porRenglones.loQueSeCompra),
 *                    cuando no es la cotización entera como vino; si no, null
 * @param asignar     a qué rubro va cada renglón (migración 217), o null:
 *                    { opciones, onDestino(item, destino), onProponer(), proponiendo, aviso,
 *                      onElegir(item): abre el presupuesto al costado para ese renglón,
 *                      eligiendoId: el renglón que se está eligiendo ahora }
 */
export default function RenglonesDeCotizacion({
  cotizacion, items = [], leyendo = null, error = "", puedeLeer = false, onLeer,
  marcando = false, fuera = new Set(), onMarcar, onTodos, cuenta = null, ocupado = false, asignar = null,
  escogido = null,
}) {
  const [abierto, setAbierto] = useState(null);
  const pie = cotizacion?.lectura || null;
  const n = items.length;
  const decidida = comoSeDecidio(items);
  const caja = { margin: "0 0 8px 10px", padding: "2px 0 4px 10px", borderLeft: `2px solid ${colors.border}` };

  if (leyendo != null) {
    return (
      <div className="renglones renglones-leyendo" role="status" style={{ ...caja, fontSize: 11.5, color: colors.inkSoft, display: "flex", alignItems: "center", gap: 6 }}>
        <Sparkles size={12} color={colors.brand} style={{ flexShrink: 0 }} />
        <span>NOVA está leyendo los renglones{leyendo ? ` · ${leyendo}` : "…"}</span>
      </div>
    );
  }

  if (!n) {
    if (error) {
      return (
        <div className="renglones renglones-sin-leer" style={{ ...caja, fontSize: 11.5, color: colors.warning, lineHeight: 1.45 }}>
          NOVA no pudo leer los renglones de este papel: {error}
          {puedeLeer && <>{" "}<button className="leer-renglones" onClick={() => onLeer?.(true)} style={botonChico}><RotateCcw size={11} /> Probar de nuevo</button></>}
        </div>
      );
    }
    if (pie) {
      return (
        <div className="renglones renglones-sin-leer" style={{ ...caja, fontSize: 11.5, color: colors.muted, lineHeight: 1.45 }}>
          NOVA no encontró renglones en este papel.
          {puedeLeer && <>{" "}<button className="leer-renglones" onClick={() => onLeer?.(true)} style={botonChico}><RotateCcw size={11} /> Leer de nuevo</button></>}
        </div>
      );
    }
    if (!puedeLeer) return null;
    return (
      <div className="renglones renglones-sin-leer" style={{ ...caja, fontSize: 11.5, color: colors.muted, lineHeight: 1.45 }}>
        <button className="leer-renglones" onClick={() => onLeer?.(false)} style={botonChico}><Sparkles size={11} /> Leer los renglones</button>
        {" "}para poder aprobar por renglón.
      </div>
    );
  }

  // Con rubros para elegir, los renglones se ven: es ahí donde se reparte.
  const ver = abierto ?? (marcando || decidida.porRenglones || n <= 8 || !!asignar);
  const vanAlControl = items.filter(x => x.aprobado !== false);
  const conRubro = vanAlControl.filter(x => destinoDe(x)).length;
  // Con casilla, toda la fila la marca: en el iPad el dedo no acierta a un cuadrado de 18 px.
  const Fila = marcando ? "label" : "div";
  const c = comprobar(items, pie);
  // Las cantidades que se corrigieron en Diferencias: la orden pide una cosa y el papel dice otra.
  const corregidos = items.filter(x => delPapelDe(x, pie)).length;
  // Con una parte escogida, que el papel entero cuadre es una referencia: la suma que vale es la de lo escogido.
  const colorDeLaCuenta = c.quedo === "cuadra" ? (escogido ? colors.muted : colors.success) : c.quedo === "no-cuadra" ? colors.warning : colors.muted;
  const delPie = [
    pie?.subtotal != null && `subtotal ${plata(pie.subtotal)}`,
    pie?.descuento ? `descuento ${plata(pie.descuento)}` : null,
    pie?.iva != null && `IVA ${plata(pie.iva)}`,
    pie?.total != null && `total ${plata(pie.total)}`,
  ].filter(Boolean);

  return (
    <div className="renglones" style={caja}>
      <button className="ver-renglones" onClick={() => setAbierto(!ver)}
        style={{ ...botonChico, color: colors.muted, fontWeight: 600, fontSize: 10.5, letterSpacing: 0.2 }}>
        {ver ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {n === 1 ? "1 RENGLÓN" : `${n} RENGLONES`} · SIN IVA
        {decidida.porRenglones && <span style={{ color: colors.warning }}> · {decidida.no === 1 ? "1 NO APROBADO" : `${decidida.no} NO APROBADOS`}</span>}
      </button>

      {/* A QUÉ RUBRO VA CADA RENGLÓN (Hernán, 11/12/2026: «el camino de la
          asignación puede iniciar desde la proforma»). Se elige acá, con el
          presupuesto al costado, y se guarda solo. El anticipo y la factura de esta orden
          entran al control con este reparto. */}
      {ver && asignar && (
        <div className="reparto-de-la-cotizacion" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
          fontSize: 11, color: colors.inkSoft, margin: "4px 0 2px" }}>
          <span>
            {conRubro === vanAlControl.length
              ? "Cada renglón ya dice a qué rubro va."
              : `${conRubro} de ${vanAlControl.length} ${vanAlControl.length === 1 ? "renglón" : "renglones"} con rubro. Lo que quede sin rubro va al destino de la orden.`}
          </span>
          {conRubro < vanAlControl.length && asignar.onProponer && (
            <button className="nova-propone-rubros" disabled={ocupado || !!asignar.proponiendo} onClick={() => asignar.onProponer()} style={botonChico}>
              <Sparkles size={11} /> {asignar.proponiendo ? "NOVA está eligiendo…" : "Que NOVA proponga los rubros"}
            </button>
          )}
        </div>
      )}
      {ver && asignar?.aviso && (
        <div className="aviso-del-reparto" role="alert" style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45, margin: "2px 0" }}>{asignar.aviso}</div>
      )}

      {ver && items.map((x, k) => {
        const noVa = marcando ? fuera.has(x.id) : x.aprobado === false;
        const papel = delPapelDe(x, pie);
        const detalle = [comoSeCobra(x), noVa && !marcando ? "no aprobado" : ""].filter(Boolean).join(" · ");
        return (
          <Fragment key={x.id}>
          <Fila className={noVa ? "renglon renglon-fuera" : "renglon"}
            style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "6px 0",
              borderTop: k ? `1px solid ${colors.border}` : "none", cursor: marcando ? "pointer" : "default" }}>
            {marcando && (
              <input type="checkbox" checked={!noVa} disabled={ocupado} onChange={() => onMarcar?.(x.id)}
                aria-label={`Aprobar: ${x.descripcion}`}
                style={{ width: 18, height: 18, margin: "1px 0 0", flexShrink: 0, accentColor: colors.brand }} />
            )}
            {!marcando && decidida.porRenglones && (noVa
              ? <X size={13} color={colors.danger} style={{ flexShrink: 0, marginTop: 2 }} />
              : <Check size={13} color={colors.success} style={{ flexShrink: 0, marginTop: 2 }} />)}
            <div style={{ flex: 1, minWidth: 0, opacity: noVa ? 0.55 : 1 }}>
              <div style={{ fontSize: 12, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere",
                textDecoration: noVa ? "line-through" : "none" }}>{x.descripcion}</div>
              {detalle && <div style={{ fontSize: 10.5, color: noVa && !marcando ? colors.danger : colors.muted, marginTop: 1 }}>{detalle}</div>}
              {papel && <div className="cantidad-corregida" style={{ fontSize: 10.5, color: colors.warning, marginTop: 1 }}>Cantidad corregida: el papel dice {cant(papel.cantidad)}{x.unidad ? ` ${x.unidad}` : ""}, {plata(papel.monto)}</div>}
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: colors.ink, whiteSpace: "nowrap", opacity: noVa ? 0.55 : 1,
              textDecoration: noVa ? "line-through" : "none" }}>{plata(x.monto)}</div>
          </Fila>
          {/* Afuera de la fila: con casillas la fila es un <label>, y tocar el botón del rubro no tiene que desmarcar el renglón. */}
          {asignar && !noVa && (
            <div className="rubro-del-renglon" style={{ padding: "0 0 6px", marginLeft: marcando ? 26 : 0, maxWidth: 420 }}>
              {/* En el presupuesto al costado, no en una lista (Hernán, 12/12/2026). */}
              <DestinoEnElPresupuesto destino={destinoDe(x)} opciones={asignar.opciones} disabled={ocupado}
                eligiendo={asignar.eligiendoId === x.id} onElegir={() => asignar.onElegir?.(x)}
                onQuitar={() => asignar.onDestino(x, null)} />
            </div>
          )}
          </Fragment>
        );
      })}

      {/* LA SUMA ES LA DE LO ESCOGIDO (Hernán, 14/12/2026: «la suma debe aparecer
          lo escogido, no el total de la proforma»). Al pie de la lista la única
          suma era la del papel entero, con lo tachado adentro. Mientras se
          marca, la dice la cuenta de más abajo. */}
      {escogido && !marcando && (
        <div className="suma-de-lo-escogido" style={{ borderTop: `1px solid ${colors.ink}`, marginTop: 2, padding: "6px 0 4px" }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 2 }}>
            LO ESCOGIDO{escogido.noVan.length ? ` · ${escogido.renglones.length} DE ${n} RENGLONES` : ""}
          </div>
          {escogido.totales.map(([rotulo, monto], k) => {
            const ultimo = k === escogido.totales.length - 1;
            return (
              <div key={rotulo} className={ultimo ? "total-de-lo-escogido" : undefined}
                style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "1px 0", fontSize: ultimo ? 13 : 12,
                  fontWeight: ultimo ? 700 : 400, color: ultimo ? colors.ink : colors.inkSoft }}>
                <span>{rotulo}</span><span style={{ whiteSpace: "nowrap" }}>{plata(monto)}</span>
              </div>
            );
          })}
          {escogido.nota && <div style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45, marginTop: 2 }}>{escogido.nota}</div>}
        </div>
      )}

      {/* LA CUENTA DE LO LEÍDO CONTRA EL PAPEL, y el pie tal como el papel lo trae. */}
      <div className={`renglones-comprobacion renglones-${c.quedo}`} role={c.quedo === "no-cuadra" ? "alert" : undefined}
        style={{ fontSize: 11, color: colorDeLaCuenta, lineHeight: 1.45, marginTop: 4, display: "flex", gap: 5, alignItems: "flex-start" }}>
        {c.quedo === "cuadra" && <Check size={12} style={{ flexShrink: 0, marginTop: 2 }} />}
        {c.quedo === "no-cuadra" && <AlertTriangle size={12} style={{ flexShrink: 0, marginTop: 2 }} />}
        <span>
          {escogido ? "La cotización entera, como referencia: " : ""}{dichoDeLaComprobacion(c, n)}
          {corregidos ? ` Esa suma es con las cantidades del papel: ${corregidos === 1 ? "una se corrigió" : `${corregidos} se corrigieron`} en Diferencias.` : ""}
          {pie?.cortado ? " NOVA no llegó al final del papel: puede faltar algún renglón." : ""}
          {delPie.length ? <span style={{ color: colors.muted }}> El pie del papel: {delPie.join(" · ")}.</span> : null}
        </span>
      </div>

      {/* LO QUE SE ESTÁ POR APROBAR, mientras se marca. */}
      {marcando && cuenta?.parcial && (
        <div className="renglones-cuenta" role="status" style={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.45, marginTop: 5,
          color: cuenta.si.length ? colors.ink : colors.danger }}>
          {dichoDeLaCuenta(cuenta)}
        </div>
      )}

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 4 }}>
        {marcando && fuera.size > 0 && (
          <button className="marcar-todos" disabled={ocupado} onClick={() => onTodos?.()} style={botonChico}>
            <Check size={11} /> Marcar todos
          </button>
        )}
        {/* Leerlo de nuevo volvería a las cantidades del papel: las corregidas se perderían. */}
        {puedeLeer && !corregidos && (
          <button className="leer-renglones" disabled={ocupado} onClick={() => onLeer?.(true)} style={{ ...botonChico, color: colors.muted }}
            title="NOVA vuelve a leer el papel y reemplaza estos renglones">
            <RotateCcw size={11} /> Leer de nuevo
          </button>
        )}
      </div>
    </div>
  );
}
