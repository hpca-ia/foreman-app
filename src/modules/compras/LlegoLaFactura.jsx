import { Sparkles, Check } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { CLASES_DOC } from "../controlObra/pagos";
import LoQueDijoElSri from "./LoQueDijoElSri";
import FechaEnLetras from "../../components/FechaEnLetras";
import { diferenciaConLoAprobado } from "./facturaManda.js";

// LLEGÓ LA FACTURA DE UNA COMPRA QUE YA SE HIZO (Hernán, 8/12/2026: «cuando es
// factura puede ir directo a control, como en caja chica»).
//
// NOVA leyó el papel. Acá se ve lo que leyó, se corrige si hace falta y se
// carga: no entra nada al control sin que alguien lo haya mirado. Y se dice
// qué va a pasar con lo que la orden ya tenía allá.

const plata = v => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Lo que puede ser el papel definitivo de una compra. */
const DEFINITIVOS = ["factura", "nota_venta", "recibo"];

/**
 * @param datos      { clase, proveedor, ruc, numero, fecha, total }
 * @param onDatos    (datos) => lo que se corrigió
 * @param leyendo    NOVA todavía está leyendo
 * @param aviso      lo que no se pudo leer
 * @param sri        lo que contestó el SRI con el número de autorización (sriDelPapel.js), o null
 * @param enControl  lo que la orden ya tiene en el control: { clase, total, aCuenta } o null
 * @param pagado     lo ya pagado de la orden
 * @param aprobado   lo que se aprobó (la cotización), para decir la diferencia con la factura
 * @param ocupado    la ventana está guardando algo
 * @param children   los renglones de la factura, cada uno a su rubro, y el reparto
 */
export default function LlegoLaFactura({ datos, onDatos, leyendo = false, aviso = "", sri = null, enControl = null, pagado = 0, aprobado = null, ocupado = false, onCargar, onCancelar, mini = {}, children = null }) {
  const pone = campos => onDatos?.({ ...datos, ...campos });
  // La orden ya tiene su factura definitiva: esta no la reemplaza.
  const yaTiene = !!enControl && !enControl.aCuenta;
  const eraQue = enControl?.clase === "anticipo" ? "el anticipo" : enControl?.clase === "proforma" ? "la proforma" : "el documento";
  // LA FACTURA MANDA, Y SE DICE CUÁNTO CAMBIÓ (Hernán, 25/12/2026): no frena.
  const diferencia = yaTiene ? null : diferenciaConLoAprobado({ antes: aprobado, total: datos?.total });
  return (
    <div className="llego-la-factura" style={{ background: colors.brandSoft, borderRadius: colors.radiusMd, padding: 10, display: "grid", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 700, color: colors.brand }}>
        <Sparkles size={14} /> {leyendo ? "NOVA está leyendo la factura…" : "La factura: revisá lo que leyó NOVA y cargala al control"}
      </div>
      {!leyendo && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 130px", gap: 8 }}>
            <input value={datos.proveedor || ""} onChange={ev => pone({ proveedor: ev.target.value })} placeholder="¿De quién es la factura?" style={mini} />
            <input value={datos.ruc || ""} onChange={ev => pone({ ruc: ev.target.value })} placeholder="RUC" style={mini} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "120px 1fr 130px 120px", gap: 8 }}>
            <select value={DEFINITIVOS.includes(datos.clase) ? datos.clase : "factura"} onChange={ev => pone({ clase: ev.target.value })} style={mini}>
              {DEFINITIVOS.map(id => <option key={id} value={id}>{CLASES_DOC[id].label}</option>)}
            </select>
            <input value={datos.numero || ""} onChange={ev => pone({ numero: ev.target.value })} placeholder="N° del documento" style={mini} />
            <input type="date" value={datos.fecha || ""} onChange={ev => pone({ fecha: ev.target.value })} style={mini} />
            <input type="number" step="0.01" value={datos.total ?? ""} onChange={ev => pone({ total: ev.target.value })} placeholder="Total" style={mini} />
          </div>
          <FechaEnLetras fecha={datos.fecha} onCambiar={f => pone({ fecha: f })} />
          {aviso && <div style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45 }}>{aviso}</div>}
          {sri && <LoQueDijoElSri respuesta={sri} />}
          {diferencia && (
            <div className="diferencia-con-lo-aprobado" role="alert" style={{ fontSize: 11.5, fontWeight: 600, color: colors.warning, background: colors.warningSoft, borderRadius: 6, padding: "6px 8px", lineHeight: 1.45 }}>
              {diferencia.texto}
            </div>
          )}
          <div className="que-pasa-en-el-control" style={{ fontSize: 11.5, color: colors.ink, lineHeight: 1.5 }}>
            {enControl?.aCuenta
              ? <>En el control, {eraQue} de <strong>{plata(enControl.total)}</strong> pasa a ser esta factura. {pagado > 0.005 ? `Lo ya pagado, ${plata(pagado)}, queda como abono` : "No se carga un documento más"}
                {Number(datos.total) > 0 && pagado > 0.005 ? <>, y Proveedores va a mostrar que se deben <strong>{plata(Math.max(0, Number(datos.total) - pagado))}</strong>.</> : "."}</>
              : enControl
                ? "Esta orden ya tiene su factura en el control. Si llegó otra factura de la misma compra, cargala en el control de obra."
                : "Entra al control contra el rubro de la orden, y Proveedores la cuenta como una deuda hasta que se pague."}
          </div>
          {/* Antes de cargar se ve a qué rubro va cada renglón (Hernán, 11/12/2026). */}
          {!yaTiene && children}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {!yaTiene && (
              <Button className="cargar-la-factura" variant="primary" size="sm" disabled={ocupado} onClick={onCargar}>
                <Check size={12} /> Cargar al control
              </Button>
            )}
            <Button variant="outline" size="sm" disabled={ocupado} onClick={onCancelar}>{yaTiene ? "Cerrar" : "Ahora no"}</Button>
          </div>
        </>
      )}
    </div>
  );
}
