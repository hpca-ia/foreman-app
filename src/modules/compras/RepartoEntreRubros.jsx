import { useState } from "react";
import { Check, Trash2, Split } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt, recibeGasto } from "../controlObra/calculos";
import { esDeOrden } from "../controlObra/agrupacionesDeOrdenes.js";
import {
  estadoDelReparto, enPartesIguales, aProrrata, porcentajeDe, montoDelPorcentaje, marcar, marcarTodos,
} from "./repartoDeLaCompra.js";

// EN QUÉ RUBROS DEL CONTROL ENTRA LA FACTURA DE LA ORDEN.
//
// Hernán, 4/12/2026: repartir desde la orden, sin ir al control. Las mismas
// maneras que el control: partes iguales, a prorrata de lo que pesa cada
// rubro, porcentaje o monto. Sin reparto, todo va al destino de la orden.

export default function RepartoEntreRubros({ total, rubros = [], actividades = [], destino = {}, imputado = "",
  reparto = [], onReparto, desdeRenglones = false, mini = {} }) {
  const [abierto, setAbierto] = useState(reparto.length > 0);
  const [agrupacion, setAgrupacion] = useState(String(destino.obra_actividad_id || actividades[0]?.id || ""));

  const T = Number(total) || 0;
  const { repartido, falta, sobra, cuadrado } = estadoDelReparto(reparto, T);
  const deLaAgrupacion = rubros.filter(r => String(r.actividad_id || "") === agrupacion && !r.oculto && recibeGasto(r));
  const nombreDe = id => rubros.find(r => Number(r.id) === Number(id));
  const delContrato = actividades.filter(a => !esDeOrden(a));
  const deOrdenes = actividades.filter(esDeOrden);
  const nombreAct = a => (a.codigo ? `${a.codigo} · ${a.nombre}` : a.nombre);
  const aDondeVaElResto = imputado || null;
  const esAgrupacion = !destino.obra_rubro_id && !!destino.obra_actividad_id;
  const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };

  // Con algo repartido —a mano o por los renglones de NOVA— se ve abierto.
  if (!abierto && !reparto.length) {
    return (
      <div className="reparto-de-la-compra" style={{ background: colors.bg, borderRadius: 8, padding: "9px 10px", display: "flex",
        gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, color: colors.inkSoft, flex: 1, minWidth: 200, lineHeight: 1.45 }}>
          {aDondeVaElResto
            ? <>En el control va entero a <strong style={{ color: colors.ink }}>{aDondeVaElResto}</strong>
                {esAgrupacion ? ", repartido entre sus rubros por lo que pesa cada uno." : "."}</>
            : <>Esta orden no tiene a qué agrupación va: si no lo repartís, entra al control sin asignar.</>}
        </span>
        <Button variant="outline" size="sm" onClick={() => setAbierto(true)}>
          <Split size={12} /> Repartir entre rubros
        </Button>
      </div>
    );
  }

  return (
    <div className="reparto-de-la-compra" style={{ background: colors.bg, borderRadius: 8, padding: "9px 10px", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11.5, fontWeight: 700, color: colors.ink }}>En qué rubros del control</span>
        {/* SI SOBRA, SE DICE QUE SOBRA; si falta, a dónde va lo que falta. */}
        <span className="estado-del-reparto" style={{ marginLeft: "auto", fontSize: 11, fontWeight: 600,
          color: sobra > 0 ? colors.danger : cuadrado ? colors.success : colors.warning }}>
          {!(T > 0) ? "Poné primero el total del documento"
            : sobra > 0 ? `Sobran $${fmt(sobra)}: hay más repartido que el documento`
            : cuadrado ? "Cuadrado"
            : reparto.length ? `Repartido $${fmt(repartido)} de $${fmt(T)}` : "Marcá los rubros"}
        </span>
      </div>
      {desdeRenglones && reparto.length > 0 && (
        <div style={{ fontSize: 10.5, color: colors.muted }}>
          {desdeRenglones === "cotizacion"
            ? "Se llenó con el reparto de la cotización, llevado al total con su IVA. Podés corregirlo."
            : "Se llenó con los renglones que leyó NOVA, con su parte del IVA. Podés corregirlo."}
        </div>
      )}

      {reparto.map((x, i) => {
        const r = nombreDe(x.id);
        return (
          <div key={x.id} className="linea-del-reparto" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              title={r?.descripcion}>
              <span style={{ color: colors.muted, marginRight: 4 }}>{r?.numero}</span>{r?.descripcion || "Rubro"}
            </span>
            {/* EL PORCENTAJE AL LADO DEL MONTO: «mitad y mitad», «60 y 40». */}
            <input type="number" step="0.01" aria-label={`Porcentaje de ${r?.descripcion || "el rubro"}`}
              value={porcentajeDe(x, T)} disabled={!(T > 0)}
              onChange={e => onReparto(reparto.map((y, j) => (j === i ? { ...y, monto: montoDelPorcentaje(e.target.value, T) } : y)))}
              style={{ ...mini, width: 62, padding: "4px 6px", fontSize: 11, textAlign: "right" }} />
            <span style={{ fontSize: 10.5, color: colors.muted }}>%</span>
            <input type="number" step="0.01" aria-label={`Monto de ${r?.descripcion || "el rubro"}`} value={x.monto}
              onChange={e => onReparto(reparto.map((y, j) => (j === i ? { ...y, monto: e.target.value } : y)))}
              style={{ ...mini, width: 92, padding: "4px 6px", fontSize: 11, textAlign: "right" }} />
            <button onClick={() => onReparto(reparto.filter((_, j) => j !== i))} aria-label="Quitar el rubro" title="Quitar"
              style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 2 }}>
              <Trash2 size={12} />
            </button>
          </div>
        );
      })}

      {reparto.length > 0 && T > 0 && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Button variant="primary" size="sm" onClick={() => onReparto(enPartesIguales(reparto, T))}>
            Repartir ${fmt(T)} entre {reparto.length}
          </Button>
          <Button variant="outline" size="sm" onClick={() => onReparto(aProrrata(reparto, rubros, T))}>
            …o a prorrata de lo que pesa cada uno
          </Button>
          <span style={{ fontSize: 10.5, color: colors.muted, flexBasis: "100%" }}>…o escribí el % o el monto de cada uno.</span>
        </div>
      )}

      {/* LO QUE FALTA REPARTIR, Y A DÓNDE VA. */}
      {reparto.length > 0 && T > 0 && falta >= 0.005 && sobra === 0 && (
        <div className="resto-del-reparto" style={{ fontSize: 11, color: colors.inkSoft, lineHeight: 1.45 }}>
          {aDondeVaElResto
            ? <>Los <strong>${fmt(falta)}</strong> que faltan van a <strong>{aDondeVaElResto}</strong>, el destino de la orden.</>
            : <>Los <strong>${fmt(falta)}</strong> que faltan quedan sin asignar en el control.</>}
        </div>
      )}

      <div style={{ display: "grid", gap: 6 }}>
        <div>
          <label style={lbl}>RUBROS DE LA AGRUPACIÓN</label>
          <select aria-label="Agrupación para elegir rubros" value={agrupacion} onChange={e => setAgrupacion(e.target.value)}
            style={{ ...mini, padding: "5px 7px", fontSize: 11.5 }}>
            {delContrato.map(a => <option key={a.id} value={String(a.id)}>{nombreAct(a)}</option>)}
            {deOrdenes.length > 0 && (
              <optgroup label="Órdenes de cambio">
                {deOrdenes.map(a => <option key={a.id} value={String(a.id)}>{nombreAct(a)}</option>)}
              </optgroup>
            )}
          </select>
        </div>
        {deLaAgrupacion.length > 1 && (
          <button onClick={() => onReparto(marcarTodos(reparto, deLaAgrupacion.map(r => r.id)))}
            style={{ justifySelf: "start", background: "none", border: "none", color: colors.brand, fontSize: 11.5,
              cursor: "pointer", fontFamily: colors.font, padding: 0 }}>
            Marcar los {deLaAgrupacion.length} rubros
          </button>
        )}
        <div style={{ border: `1px solid ${colors.border}`, borderRadius: 6, maxHeight: 180, overflowY: "auto", background: "#fff" }}>
          {!deLaAgrupacion.length && <div style={{ fontSize: 11, color: colors.muted, padding: "7px 10px" }}>Esta agrupación no tiene rubros.</div>}
          {deLaAgrupacion.map(r => {
            const puesto = reparto.some(x => Number(x.id) === Number(r.id));
            return (
              <div key={r.id} className="rubro-para-marcar" onClick={() => onReparto(marcar(reparto, r.id))}
                style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 10px", cursor: "pointer",
                  borderBottom: `1px solid ${colors.neutralSoft}`, background: puesto ? colors.brandSoft : "transparent" }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
                  border: `1.5px solid ${puesto ? colors.brand : colors.border}`, background: puesto ? colors.brand : "transparent" }}>
                  {puesto && <Check size={9} color="#fff" />}
                </span>
                <span style={{ color: colors.muted, fontSize: 10.5, width: 28, flexShrink: 0 }}>{r.numero}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {r.descripcion}
                </span>
                <span style={{ fontSize: 10.5, color: colors.muted, flexShrink: 0 }}>${fmt(r.total_base)}</span>
              </div>
            );
          })}
        </div>
      </div>

      <button onClick={() => { onReparto([]); setAbierto(false); }}
        style={{ justifySelf: "start", background: "none", border: "none", color: colors.muted, fontSize: 11,
          cursor: "pointer", fontFamily: colors.font, padding: 0, textDecoration: "underline" }}>
        No repartir: {aDondeVaElResto ? `todo a ${aDondeVaElResto}` : "dejarla sin asignar"}
      </button>
    </div>
  );
}
