import Presupuesto from "../modules/controlObra/PanelPresupuesto";

// EL PRESUPUESTO AL COSTADO, PARA LAS PANTALLAS SIN LUGAR PARA UNA COLUMNA.
//
// Hernán, 12/12/2026: «siempre que se debe escoger algo del presupuesto que
// aparezca de esa manera, es mejor que un drop-down». En la orden de compra y
// en la factura del control el presupuesto es una columna de la ventana. Caja
// chica y la liquidación de proveedor son pantallas armadas de otra manera:
// ahí flota a la derecha, encima, y se cierra con «ocultar». En el teléfono
// sale abajo y fijo, como en las otras (tokens.css).
//
// Recibe lo mismo que el panel (controlObra/PanelPresupuesto.jsx).
export default function PresupuestoFlotante(props) {
  return (
    <div className="presupuesto-al-costado presupuesto-flotante" role="dialog" aria-label="El presupuesto">
      <Presupuesto {...props} />
    </div>
  );
}
