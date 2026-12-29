import { useState, useEffect, useRef } from "react";
import { colors } from "../../theme/colors";
import * as datos from "./datos";
import { plata, cantidad } from "./reglas";
import { Boton, th, td, num } from "./piezas";
import { rubrosDeLaLectura } from "./renglonesDesdeCotizaciones";

// NOVA LEE LA OFERTA DEL PROVEEDOR y propone los rubros del contrato (plan de
// la fase 1a, aprobado el 20/12/2026: «NOVA la lee y se corrige a mano»).
//
// Es el MISMO lector de las cotizaciones de la orden de cambio y de
// Diferencias (controlObra/cotizacionesOrden.js): un papel da lo mismo entre
// por donde entre, y la aritmética del papel —cantidad × unitario = total, la
// suma da el subtotal— es la que dice si la lectura se puede creer.
//
// No guarda nada hasta que se toca «Agregar». Lo que se agrega queda en la
// tabla de rubros como cualquier otro, para corregirlo a mano.
//
// TAMBIÉN LEE LA COTIZACIÓN DE UNA ORDEN DE COMPRA (Hernán, 29/12/2026: «los
// ítems de las cotizaciones deben llenarse como parte del contrato»). Con
// `papel` lee ese papel en vez de la oferta subida al contrato, arranca solo
// —ya se tocó «Que NOVA la lea»— y lo que se agrega queda anotado como venido
// de esa cotización. En la orden no se escribe nada: sus renglones y lo que
// ahí se aprobó quedan como están.

const tipoDe = nombre => (/\.pdf$/i.test(nombre) ? "application/pdf" : /\.png$/i.test(nombre) ? "image/png"
  : /\.(jpe?g)$/i.test(nombre) ? "image/jpeg" : /\.webp$/i.test(nombre) ? "image/webp" : "");

export default function LeerOferta({ contrato, rubrosObra = [], ultimoOrden = 0, papel = null, onListo, onCancelar }) {
  const [paso, setPaso] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState("");
  const [lectura, setLectura] = useState(null);
  const [filas, setFilas] = useState([]);
  const [fuera, setFuera] = useState(() => new Set());
  const [guardando, setGuardando] = useState(false);
  const porId = new Map(rubrosObra.map(r => [Number(r.id), r]));

  const leer = async () => {
    setLeyendo(true); setError(""); setPaso("bajando el papel");
    try {
      const b = await datos.bajarArchivo(papel ? papel.ruta : contrato.oferta_path);
      if (b.error) { setError(papel ? "No se pudo abrir el papel de esa cotización: puede que el archivo ya no esté guardado. Subilo de nuevo en su orden de compra, o escribí los renglones a mano." : b.error); return; }
      const nombre = (papel ? papel.nombre : contrato.oferta_nombre) || "oferta";
      const file = new File([b.blob], nombre, { type: tipoDe(nombre) || b.blob.type || "" });
      setPaso("NOVA está leyendo");
      const { leerConNova } = await import("../controlObra/cotizacionesOrden");
      const l = await leerConNova(file, rubrosObra, p => setPaso(p ? `NOVA está leyendo · ${p}` : "NOVA está leyendo"));
      const f = rubrosDeLaLectura(l.items || [], rubrosObra);
      if (!f.length) { setError("NOVA no encontró renglones en el papel. Cargá los rubros a mano."); return; }
      setLectura(l); setFilas(f); setFuera(new Set());
    } catch (e) {
      setError(e?.message || "No se pudo leer la oferta.");
    } finally {
      setLeyendo(false); setPaso("");
    }
  };

  // La cotización de una orden se lee apenas se abre: ya se tocó «Que NOVA la lea».
  const arranco = useRef(false);
  useEffect(() => {
    if (!papel || arranco.current) return;
    arranco.current = true;
    leer();
  }, []);

  const elegidas = filas.filter(f => !fuera.has(f.clave));
  const agregar = async () => {
    if (!elegidas.length) { setError("No hay renglones elegidos."); return; }
    setGuardando(true);
    const r = await datos.agregarRubros(contrato.id, elegidas.map((f, i) => ({
      orden: ultimoOrden + 1 + i, descripcion: f.descripcion, unidad: f.unidad, cantidad: f.cantidad,
      precio_unitario: f.precio_unitario, obra_rubro_id: f.obra_rubro_id, cotizacion_adjunto_id: papel?.adjuntoId || null,
    })));
    setGuardando(false);
    if (r.error) { setError(r.error); return; }
    onListo?.(elegidas.length);
  };

  const c = lectura?.cuadre;
  const total = elegidas.reduce((s, f) => s + Math.round(f.cantidad * f.precio_unitario * 100) / 100, 0);

  return (
    <div style={{ border: `1.5px solid ${colors.brand}`, borderRadius: 10, padding: 12, margin: "0 0 12px", background: "#fff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>{papel ? `NOVA LEE LA COTIZACIÓN · ${papel.titulo || papel.nombre || ""}` : `NOVA LEE LA OFERTA · ${contrato.oferta_nombre || "oferta del proveedor"}`}</div>
        <button type="button" onClick={onCancelar} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 12, fontFamily: colors.font }}>Cerrar</button>
      </div>

      {!lectura && (
        <div style={{ marginTop: 8, fontSize: 12.5 }}>
          <div style={{ color: colors.inkSoft, marginBottom: 8 }}>NOVA pasa los renglones del papel a rubros del contrato, con su cantidad y su precio sin IVA. Antes de agregarlos se revisan acá.</div>
          <Boton tono="brand" chico ocupado={leyendo} onClick={leer}>{leyendo ? (paso || "Leyendo…") : papel ? "Leer la cotización" : "Leer la oferta"}</Boton>
        </div>
      )}

      {error && <div style={{ marginTop: 8, fontSize: 12.5, color: colors.danger }}>{error}</div>}

      {lectura && (
        <>
          <div style={{ marginTop: 8, fontSize: 12.5, color: c?.cuadra ? colors.success : colors.danger }}>
            {c == null
              ? "El papel no trae subtotal al pie: no hay contra qué comprobar la lectura. Revisá cada renglón."
              : c.cuadra
                ? `La suma de los renglones da el subtotal del papel (${plata(c.subtotal)}).`
                : `No cuadra: los renglones suman ${plata(c.suma)} y el papel dice ${plata(c.subtotal)}. Revisá antes de agregar.`}
            {Number(lectura.descuento) > 0 && <span style={{ color: colors.inkSoft }}> El papel trae un descuento de {plata(lectura.descuento)} que no entra en los rubros: si va en el contrato, se baja a mano en los precios.</span>}
          </div>
          <div style={{ overflowX: "auto", marginTop: 8 }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>
                <th style={th} /><th style={th}>DESCRIPCIÓN, COMO DICE EL PAPEL</th><th style={th}>UND</th><th style={{ ...th, ...num }}>CANTIDAD</th>
                <th style={{ ...th, ...num }}>P. UNITARIO</th><th style={{ ...th, ...num }}>TOTAL</th><th style={th}>RUBRO DEL PRESUPUESTO</th>
              </tr></thead>
              <tbody>
                {filas.map(f => {
                  const sale = fuera.has(f.clave);
                  const obra = porId.get(Number(f.obra_rubro_id));
                  return (
                    <tr key={f.clave} style={{ opacity: sale ? 0.45 : 1 }}>
                      <td style={td}><input type="checkbox" aria-label="Agregar este renglón" checked={!sale}
                        onChange={() => setFuera(s => { const n = new Set(s); if (n.has(f.clave)) n.delete(f.clave); else n.add(f.clave); return n; })} /></td>
                      <td style={{ ...td, minWidth: 200 }}>{f.descripcion}</td>
                      <td style={td}>{f.unidad || "—"}</td>
                      <td style={{ ...td, ...num }} title={f.global ? "El papel no dice la cantidad: va 1 por el valor del renglón" : undefined}>
                        {cantidad(f.cantidad)}{f.global && <span style={{ color: colors.muted }}> *</span>}
                      </td>
                      <td style={{ ...td, ...num }} title={f.calculado ? "El papel no trae el unitario: es el total dividido para la cantidad" : undefined}>
                        {plata(f.precio_unitario)}{f.calculado && <span style={{ color: colors.muted }}> ÷</span>}
                      </td>
                      <td style={{ ...td, ...num }}>{plata(f.monto)}</td>
                      <td style={{ ...td, fontSize: 11.5, color: obra ? colors.brand : colors.muted }}>
                        {obra ? `${obra.numero ?? obra.codigo ?? "·"} ${String(obra.descripcion || "").slice(0, 32)}` : "se elige después"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 11.5, color: colors.inkSoft }}>
              {filas.some(f => f.calculado) ? "÷: el papel no trae el unitario; es su total dividido para la cantidad. " : ""}
              {filas.some(f => f.global) ? "*: el papel no dice la cantidad; va 1 por el valor del renglón. " : ""}
              Lo que se agrega se corrige después en la tabla, como cualquier rubro.
            </span>
            <Boton tono="brand" ocupado={guardando} apagado={!elegidas.length} onClick={agregar}>
              Agregar {elegidas.length} {elegidas.length === 1 ? "rubro" : "rubros"} al contrato · {plata(total)}
            </Boton>
          </div>
        </>
      )}
    </div>
  );
}
