import { useState, useRef, useMemo } from "react";
import { colors } from "../../theme/colors";
import { fmt } from "./calculos";

// LO QUE EL PROVEEDOR COTIZÓ Y NO LIQUIDÓ, NO SE EJECUTÓ.
//
// Hernán, 8/12/2026: «hay rubros que no se ejecutaron, que deberían estar en 0
// si comparás también con la cotización. En esta liquidación no se borran
// rubros no ejecutados.» Un rubro que nadie midió se liquida por lo vigente:
// los que el proveedor cotizó y no trae en su liquidación se seguían cobrando
// enteros.
//
// Acá están los rubros del presupuesto contra los que no va ningún renglón de
// la liquidación. Cuáles son de este proveedor no lo dice la liquidación: lo
// dice su cotización —se la vuelve a leer, o el presupuesto ya lo tiene
// anotado si se armó eligiendo de la comparativa— o lo marca quien revisa. Lo
// marcado queda con 0 ejecutado; lo que no, sigue como está, porque puede ser
// trabajo de otro.

const VERDE = "#0F766E";
const AMBAR = "#B45309";
const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, color: colors.brand, textDecoration: "underline" };
const boton = { cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, fontWeight: 600, borderRadius: 6, padding: "3px 10px",
  border: `1px solid ${colors.border}`, background: "#fff", color: colors.ink };
const pastilla = (texto, color, fondo) => (
  <span style={{ marginLeft: 6, fontSize: 9.5, fontWeight: 700, borderRadius: 9, padding: "1px 6px", color, background: fondo, whiteSpace: "nowrap" }}>{texto}</span>
);

/**
 * @param faltan        los renglones del presupuesto que no vienen en la liquidación (noVienen)
 * @param marcados      { [clave]: true }: los que quedan con 0 ejecutado
 * @param onMarcar      (claves, sí o no)
 * @param ejecutado     lo medido hasta hoy
 * @param tocados       los capítulos donde la liquidación sí trae algún rubro
 * @param cotizo        { [clave]: proveedor }, de los rubros que el presupuesto tiene anotados
 * @param guardadas     las cotizaciones guardadas con el presupuesto
 * @param comparacion   { leyendo, claves: Set o null, nombre, enElPresupuesto, error }
 * @param onComparar    (una de las guardadas, o un archivo)
 */
export default function RubrosQueNoVienen({ faltan = [], marcados = {}, onMarcar, ejecutado = {}, tocados = new Set(), cotizo = {},
  guardadas = [], comparacion = {}, onComparar }) {
  const [abiertos, setAbiertos] = useState({});
  const elegir = useRef(null);
  const enLaCotizacion = comparacion.claves || null;

  const capitulos = useMemo(() => {
    const out = [];
    for (const d of faltan) {
      let c = out.find(x => x.nombre === (d.capitulo || ""));
      if (!c) { c = { nombre: d.capitulo || "", filas: [] }; out.push(c); }
      c.filas.push(d);
    }
    return out;
  }, [faltan]);
  // Quién cotizó qué, de lo que no viene: para marcar de un toque lo de un proveedor.
  const proveedores = useMemo(() => {
    const por = new Map();
    for (const d of faltan) {
      const p = cotizo[String(d.clave)];
      if (p) por.set(p, [...(por.get(p) || []), String(d.clave)]);
    }
    return [...por.entries()];
  }, [faltan, cotizo]);

  if (!faltan.length) return null;
  const cuantos = faltan.filter(d => marcados[String(d.clave)]).length;
  const contratado = faltan.filter(d => marcados[String(d.clave)]).reduce((t, d) => t + Math.round(d.cantidad * d.precio * 100) / 100, 0);
  const leyendo = comparacion.leyendo || "";
  // De lo que trae la cotización, cuánto no viene en la liquidación.
  const cotizadosQueFaltan = enLaCotizacion ? faltan.filter(d => enLaCotizacion.has(String(d.clave))).length : 0;

  return (
    <div className="no-vienen" style={{ marginTop: 12, padding: "10px 12px", borderRadius: colors.radiusMd, border: `1px solid ${colors.border}`, background: colors.bg }}>
      <strong style={{ fontSize: 12.5, color: colors.ink }}>
        Del presupuesto, {faltan.length === 1 ? "un rubro no viene" : `${faltan.length} rubros no vienen`} en esta liquidación
      </strong>
      <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5, marginTop: 3 }}>
        Lo que este proveedor cotizó y no liquidó, no se ejecutó: marcalo y queda con <strong>0 ejecutado</strong>. Lo que es de
        otro proveedor dejalo sin marcar: sigue como está.
      </div>

      <div className="comparar-con-la-cotizacion" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8, fontSize: 11.5, color: colors.inkSoft }}>
        <span>{guardadas.length > 1
          ? `El presupuesto tiene ${guardadas.length} cotizaciones guardadas. Elegí la de este proveedor para comparar:`
          : enLaCotizacion ? "Comparar con otra cotización:" : "Comparar con la cotización del proveedor:"}</span>
        {guardadas.map(a => (
          <button key={a.id} disabled={!!leyendo} onClick={() => onComparar?.(a)} style={{ ...boton, opacity: leyendo ? 0.6 : 1 }}
            title="La cotización guardada con el presupuesto. NOVA la vuelve a leer.">{a.nombre}</button>
        ))}
        <input ref={elegir} type="file" accept=".pdf,.xlsx,.xlsm,.xls,image/*" style={{ display: "none" }} aria-label="Archivo de la cotización del proveedor"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onComparar?.(f); }} />
        <button disabled={!!leyendo} onClick={() => elegir.current?.click()} style={{ ...boton, opacity: leyendo ? 0.6 : 1 }}>
          {guardadas.length ? "otro archivo…" : "subir la cotización"}
        </button>
        {leyendo && (
          <span style={{ color: VERDE, fontWeight: 600 }}>
            {leyendo === "leyendo" ? `NOVA está leyendo «${comparacion.nombre || "la cotización"}». Puede tardar un minuto.` : leyendo}
          </span>
        )}
      </div>
      {comparacion.error && <div role="alert" style={{ fontSize: 11.5, color: colors.danger, marginTop: 4, lineHeight: 1.5 }}>{comparacion.error}</div>}
      {enLaCotizacion && (
        <div className="lo-que-dijo-la-cotizacion" style={{ fontSize: 11.5, marginTop: 5, lineHeight: 1.5, color: comparacion.enElPresupuesto ? VERDE : AMBAR, fontWeight: 600 }}>
          {comparacion.enElPresupuesto === 0
            ? `En «${comparacion.nombre}» NOVA no reconoció ningún rubro de este presupuesto: marcá a mano los que no se ejecutaron.`
            : `«${comparacion.nombre}» trae ${comparacion.enElPresupuesto === 1 ? "un rubro" : `${comparacion.enElPresupuesto} rubros`} de este presupuesto. `
              + (cotizadosQueFaltan === 0 ? "Todos vienen en la liquidación: no hay ninguno para dejar en 0."
                : `${cotizadosQueFaltan === 1 ? "Uno no viene en la liquidación y quedó marcado" : `${cotizadosQueFaltan} no vienen en la liquidación y quedaron marcados`} para ir a 0: mirá que sea así.`)}
        </div>
      )}
      {proveedores.length > 0 && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6, fontSize: 11.5, color: colors.inkSoft }}>
          <span>El presupuesto tiene anotado quién cotizó:</span>
          {proveedores.map(([p, claves]) => (
            <button key={p} onClick={() => onMarcar?.(claves, true)} style={boton}>
              {claves.length === 1 ? `marcar el de ${p}` : `marcar los ${claves.length} de ${p}`}
            </button>
          ))}
        </div>
      )}

      {capitulos.map(c => {
        const claves = c.filas.map(d => String(d.clave));
        const enCero = claves.filter(k => marcados[k]).length;
        // Abierto si la liquidación o la cotización traen algo de este capítulo. Que el
        // presupuesto diga quién cotizó un rubro no alcanza: puede ser otro proveedor.
        const conPista = c.filas.some(d => enLaCotizacion?.has(String(d.clave)));
        const abierto = abiertos[c.nombre] ?? (tocados.has(c.nombre) || enCero > 0 || conPista);
        return (
          <div key={c.nombre} className="capitulo-que-no-viene" style={{ marginTop: 8 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 11.5 }}>
              <button onClick={() => setAbiertos(a => ({ ...a, [c.nombre]: !abierto }))}
                style={{ ...enlace, color: colors.ink, fontWeight: 700, textDecoration: "none" }}>
                {abierto ? "▾" : "▸"} {c.nombre || "Sin capítulo"} · {c.filas.length} {c.filas.length === 1 ? "rubro" : "rubros"}
                {enCero > 0 && <span style={{ color: VERDE }}> · {enCero} en 0</span>}
              </button>
              {abierto && <button onClick={() => onMarcar?.(claves, true)} style={enlace}>marcar todos</button>}
              {abierto && enCero > 0 && <button onClick={() => onMarcar?.(claves, false)} style={{ ...enlace, color: colors.muted }}>ninguno</button>}
              {!abierto && !tocados.has(c.nombre) && <span style={{ color: colors.muted }}>la liquidación no trae nada de este capítulo</span>}
            </div>
            {abierto && c.filas.map(d => {
              const k = String(d.clave);
              const hoy = ejecutado[k] != null ? Number(ejecutado[k]) : null;
              const si = !!marcados[k];
              return (
                <label key={k} className={`rubro-que-no-viene${si ? " en-cero" : ""}`} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "4px 6px", marginTop: 2,
                  borderRadius: 6, cursor: "pointer", fontSize: 11.5, lineHeight: 1.45, color: colors.inkSoft, background: si ? "#F0FDFA" : "transparent" }}>
                  <input type="checkbox" checked={si} onChange={e => onMarcar?.([k], e.target.checked)} style={{ marginTop: 2 }}
                    aria-label={`No se ejecutó: ${d.descripcion}`} />
                  <span>
                    <span style={{ color: colors.ink }}>{d.numero} · {d.descripcion}</span>
                    {enLaCotizacion?.has(k) && pastilla("EN LA COTIZACIÓN", VERDE, "#CCFBF1")}
                    {cotizo[k] && pastilla(`COTIZÓ ${String(cotizo[k]).toUpperCase().slice(0, 28)}`, colors.inkSoft, colors.neutralSoft)}
                    <br />
                    contratado {fmt(d.cantidad)} {d.unidad} · ${fmt(Math.round(d.cantidad * d.precio * 100) / 100)}
                    {" · "}hoy {hoy == null ? "sin medir: se liquida por lo contratado" : `${fmt(hoy)} ejecutado`}
                    {si && <strong style={{ color: VERDE }}> → queda 0,00</strong>}
                  </span>
                </label>
              );
            })}
          </div>
        );
      })}

      {cuantos > 0 && (
        <div className="cuantos-en-cero" style={{ fontSize: 11.5, marginTop: 8, color: VERDE, fontWeight: 600 }}>
          {cuantos === 1 ? "Un rubro queda" : `${cuantos} rubros quedan`} con 0 ejecutado: ${fmt(Math.round(contratado * 100) / 100)} de lo contratado, sin IVA.
        </div>
      )}
    </div>
  );
}
