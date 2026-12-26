import { useState } from "react";
import { Trash2, Split, Search } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "../controlObra/calculos";
import {
  estadoDelReparto, enPartesIguales, aProrrata, porcentajeDe, montoDelPorcentaje,
} from "./repartoDeLaCompra.js";

// EN QUÉ RUBROS DEL CONTROL ENTRA LA FACTURA DE LA ORDEN.
//
// Hernán, 4/12/2026: repartir desde la orden, sin ir al control. Las mismas
// maneras que el control: partes iguales, a prorrata de lo que pesa cada
// rubro, porcentaje o monto. Sin reparto, todo va al destino de la orden.

// LOS RUBROS SE ELIGEN EN EL PRESUPUESTO AL COSTADO, no en una lista desplegable
// de agrupaciones (Hernán, 12/12/2026): `onElegirEnPresupuesto` lo abre, y cada
// toque en un rubro lo suma o lo saca del reparto.
//
// Una línea puede ser la adición de una orden de cambio por aprobar (tipo
// «linea»), si un renglón de la factura va ahí: `partidas` dice su nombre.
export default function RepartoEntreRubros({ total, rubros = [], destino = {}, imputado = "",
  reparto = [], onReparto, desdeRenglones = false, mini = {}, onElegirEnPresupuesto = null, eligiendo = false, partidas = {} }) {
  const [abierto, setAbierto] = useState(reparto.length > 0);

  const T = Number(total) || 0;
  const { repartido, falta, sobra, cuadrado } = estadoDelReparto(reparto, T);
  const nombreDe = x => (x?.tipo === "linea"
    ? { numero: "", descripcion: partidas[x.id] || "Una orden de cambio por aprobar", porAprobar: true }
    : rubros.find(r => Number(r.id) === Number(x?.id)));
  const aDondeVaElResto = imputado || null;
  const esAgrupacion = !destino.obra_rubro_id && !!destino.obra_actividad_id;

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
        <Button variant="outline" size="sm" onClick={() => { setAbierto(true); onElegirEnPresupuesto?.(); }}>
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
        const r = nombreDe(x);
        return (
          <div key={`${x.tipo || "rubro"}-${x.id}`} className={r?.porAprobar ? "linea-del-reparto por-aprobar" : "linea-del-reparto"}
            style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 11.5, color: r?.porAprobar ? colors.warning : colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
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

      <Button variant={eligiendo ? "primary" : "outline"} size="sm" className="elegir-rubros-del-reparto"
        onClick={() => onElegirEnPresupuesto?.()} style={{ justifySelf: "start" }}>
        <Search size={12} /> {eligiendo ? "Tocá los rubros en el presupuesto"
          : reparto.length ? "Sumar o sacar rubros en el presupuesto" : "Elegir los rubros en el presupuesto"}
      </Button>

      <button onClick={() => { onReparto([]); setAbierto(false); }}
        style={{ justifySelf: "start", background: "none", border: "none", color: colors.muted, fontSize: 11,
          cursor: "pointer", fontFamily: colors.font, padding: 0, textDecoration: "underline" }}>
        No repartir: {aDondeVaElResto ? `todo a ${aDondeVaElResto}` : "dejarla sin asignar"}
      </button>
    </div>
  );
}
