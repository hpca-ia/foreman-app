import { useEffect, useRef, useState } from "react";
import { colors } from "../../theme/colors";
import { abrirArchivo } from "../../lib/archivos";
import * as datos from "./datos";
import { sePuedeTraer, estadoDeLaCotizacion, dichoDeLoTraido } from "./renglonesDesdeCotizaciones";
import { Boton, Caja } from "./piezas";

// LAS COTIZACIONES DE SUS ÓRDENES DE COMPRA, EN EL CONTRATO (Hernán,
// 29/12/2026: «los ítems de las cotizaciones deben llenarse como parte del
// contrato»).
//
// Cada orden de compra de este contratista —las de sus anticipos y las
// aprobadas a su nombre en el proyecto— con su cotización al lado: se ve el
// papel y sus renglones pasan al contrato con un toque. La que nadie leyó
// todavía la lee NOVA acá mismo, y se revisa antes de agregarla.
//
// Si no hay ninguna, no se muestra nada: el contrato se escribe como siempre.

export default function CotizacionesDelContrato({ contrato, rubrosObra = [], firma = "", leyendo = null, onTraidas, onLeer, onAviso }) {
  const [lista, setLista] = useState([]);
  const [ocupado, setOcupado] = useState(null);
  const pedido = useRef(0);

  useEffect(() => {
    if (!contrato?.id) return undefined;
    const yo = ++pedido.current;
    datos.cotizacionesDelContrato(contrato).then(r => {
      // Si mientras tanto se pidió otra vez, esta respuesta ya es vieja.
      if (yo === pedido.current) setLista(r.cotizaciones || []);
    });
    return undefined;
    // `firma` cambia cuando cambia algo que mueve esta lista: el proveedor, sus anticipos o los renglones.
  }, [contrato?.id, firma]);

  if (!lista.length) return null;

  const traer = async c => {
    if (ocupado) return;
    setOcupado(c.papel.id);
    try {
      const r = await datos.traerCotizaciones(contrato.id, [c], rubrosObra);
      if (r.error) { onAviso?.(r.error); return; }
      await onTraidas?.(r.yaEstaban ? "Esos renglones ya estaban en el contrato." : dichoDeLoTraido(r.traidas));
    } finally { setOcupado(null); }
  };

  return (
    <Caja titulo="COTIZACIONES DE SUS ÓRDENES DE COMPRA" extra="lo que se le aprobó a este contratista en el proyecto: sus renglones son los del contrato">
      <div className="liq-cotizaciones">
        {lista.map(c => {
          const n = c.renglones.length;
          const listo = !!c.yaEstan;
          return (
            <div key={c.ordenId} className="liq-cotizacion" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
              <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                <div style={{ fontSize: 14, color: colors.ink }}>
                  <b>Orden de compra {c.ordenId}</b>
                  {c.descripcion && <span style={{ color: colors.inkSoft }}> · {c.descripcion.length > 80 ? `${c.descripcion.slice(0, 80)}…` : c.descripcion}</span>}
                </div>
                <div style={{ fontSize: 12.5, marginTop: 2, color: listo ? colors.success : c.varias ? colors.warning : colors.inkSoft }}>
                  {listo ? "✓ " : ""}{estadoDeLaCotizacion(c)}
                </div>
              </div>
              {c.papel?.ruta && (
                <Boton tono="borde" chico onClick={() => abrirArchivo(c.papel.ruta, { nombre: c.papel.nombre })}>Ver el papel</Boton>
              )}
              {sePuedeTraer(c) && (
                <Boton tono="brand" chico ocupado={ocupado === c.papel.id} apagado={!!ocupado && ocupado !== c.papel.id} onClick={() => traer(c)}>
                  {n === 1 ? "Traer su renglón al contrato" : `Traer sus ${n} renglones al contrato`}
                </Boton>
              )}
              {c.papel && !c.leida && !listo && (
                <Boton tono="brand" chico apagado={!!leyendo} onClick={() => onLeer?.(c)}>
                  {leyendo === c.papel.id ? "NOVA la está leyendo, abajo" : "Que NOVA la lea"}
                </Boton>
              )}
            </div>
          );
        })}
      </div>
    </Caja>
  );
}
