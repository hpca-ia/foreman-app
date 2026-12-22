import { useState, useEffect, useRef, useCallback } from "react";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import { cantidadDelMaterial, cantidadParaGuardar, cambioLaCantidad, noEsCantidad, notaSinCantidad, cantidadDice, origenDice, diferenciaDice, rubrosDice, fechaYHora } from "./reglas";
import { anotarCantidad } from "./datos";
import { titulo } from "./partes";

// LA CANTIDAD FINAL DE UN MATERIAL, Y LA DEL PRESUPUESTO AL LADO.
//
// Hernán, 17/12/2026: «la del presupuesto no es siempre la final, esta es la
// final y que se ejecuta, el presupuesto siempre es referencial».
//
// LA FINAL la escribe quien ya la tiene medida, con su unidad; queda quién la
// escribió y cuándo. (Que salga del plano o de Revit llega con las entregas
// que siguen: son las otras dos partes de donde puede salir.)
//
// LA DEL PRESUPUESTO se lee del rubro, cada vez, y va al lado como referencia.
// NINGUNA PISA A LA OTRA: escribir la final no cambia el presupuesto.
//
// SE GUARDA SOLA: al dejar de escribir, al salir del casillero y al cerrar la
// ficha. Con un número y sin unidad todavía no se guarda, y se dice. Si lo
// escrito no es una cantidad tampoco se guarda —ni se quita la que estaba—, y
// se dice. Se quita solo dejando el casillero vacío. La nota de dónde sale es
// de la cantidad: sola, sin el número, no se guarda, y también se dice.
//
// Acá no se estima nada. Si el material no tiene cantidad final, no se muestra
// ninguna; y la diferencia con el presupuesto solo se dice cuando las dos
// llevan la misma unidad.

/**
 * @param referencia      lo que devuelve reglas.referenciaDe
 * @param conPresupuesto  si se pudo leer el presupuesto de la obra: sin él, de cada rubro va solo el nombre
 * @param sinLeer         el presupuesto existe pero NO SE PUDO LEER: se dice, para que no parezca que el rubro ya no está
 * @param puede           si esta persona la puede escribir
 * @param onGuardada      material => void
 */
export default function CantidadFinal({ material, referencia, conPresupuesto = true, sinLeer = false, puede = false, quien, onGuardada }) {
  const unidadPropuesta = referencia.sumas.length === 1 ? referencia.sumas[0].unidad : "";
  const [f, setF] = useState(() => cantidadDelMaterial(material, unidadPropuesta));
  const [guardado, setGuardado] = useState("");
  const alDia = useRef(material);
  const reloj = useRef(null);
  const pendiente = useRef(null);
  const cola = useRef(Promise.resolve());

  // Si el material cambia por otro lado (se anuló, se presentó), se sigue desde lo último.
  useEffect(() => { alDia.current = material; }, [material]);
  // La unidad del presupuesto llega después de abrir: se propone si todavía no hay ninguna escrita.
  useEffect(() => { if (unidadPropuesta) setF(x => (x.unidad || x.cantidad ? x : { ...x, unidad: unidadPropuesta })); }, [unidadPropuesta]);

  const guardar = useCallback(escrito => {
    pendiente.current = null;
    clearTimeout(reloj.current);
    cola.current = cola.current.then(async () => {
      const m = alDia.current;
      if (!m || !cambioLaCantidad(m, escrito)) return;
      setGuardado("Guardando…");
      const r = await anotarCantidad(m, cantidadParaGuardar(escrito), quien);
      if (r.error) { setGuardado(r.error); return; }
      alDia.current = r.material;
      setGuardado("Guardado");
      onGuardada?.(r.material);
    });
  }, [quien, onGuardada]);

  const escribir = cambio => {
    const escrito = { ...f, ...cambio };
    setF(escrito); setGuardado("");
    pendiente.current = escrito;
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => guardar(escrito), 900);
  };
  const soltar = () => { if (pendiente.current) guardar(pendiente.current); };
  // Al cerrar la ficha, lo que quedó a medio escribir se guarda igual.
  useEffect(() => () => { if (pendiente.current) guardar(pendiente.current); }, [guardar]);

  const aGuardar = cantidadParaGuardar(f);
  const faltaUnidad = aGuardar.cantidad != null && !aGuardar.unidad;
  const noSeEntiende = noEsCantidad(f);
  const faltaLaCantidad = notaSinCantidad(f);
  const diferencia = diferenciaDice(material, referencia);
  const hayFinal = material.cantidad_final != null;

  return (
    <div className="cantidad-final" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 10 }}>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div className="la-final" style={{ flex: "1 1 280px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <span style={{ ...titulo, color: colors.brand }}>LA CANTIDAD FINAL · LA QUE SE EJECUTA</span>
            <span role="status" style={{ marginLeft: "auto", fontSize: 11, color: guardado && !/^Guard/.test(guardado) ? colors.danger : colors.muted }}>{guardado}</span>
          </div>
          {puede ? (
            <>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                <input aria-label="Cantidad final" inputMode="decimal" value={f.cantidad} placeholder="¿Cuánto?" onChange={e => escribir({ cantidad: e.target.value })} onBlur={soltar}
                  style={{ ...inputStyle, width: 120, fontSize: 15, fontWeight: 700 }} />
                <input aria-label="Unidad de la cantidad final" value={f.unidad} maxLength={20} placeholder="m², u, m…" onChange={e => escribir({ unidad: e.target.value })} onBlur={soltar}
                  style={{ ...inputStyle, width: 88 }} />
                <span className="se-entendio" style={{ fontSize: 11.5, color: faltaUnidad || noSeEntiende || faltaLaCantidad ? colors.warning : colors.inkSoft }}>
                  {noSeEntiende ? "eso no es una cantidad: va solo el número, y no se guarda"
                    : faltaUnidad ? "falta la unidad: todavía no se guarda"
                    : faltaLaCantidad ? "falta la cantidad: la nota sola no se guarda"
                    : aGuardar.cantidad != null ? cantidadDice(aGuardar.cantidad, aGuardar.unidad) : ""}
                </span>
              </div>
              <input aria-label="De dónde sale la cantidad final" value={f.nota} maxLength={500} placeholder="De dónde sale (si aplica): medida en obra, del plano A-201…" onChange={e => escribir({ nota: e.target.value })} onBlur={soltar}
                style={{ ...inputStyle, marginTop: 6 }} />
            </>
          ) : (
            <div style={{ fontSize: 17, fontWeight: 700, color: hayFinal ? colors.ink : colors.muted, marginTop: 5 }}>
              {hayFinal ? cantidadDice(material.cantidad_final, material.cantidad_unidad) : "Todavía sin cantidad final"}
              {hayFinal && material.cantidad_nota && <div style={{ fontSize: 12, fontWeight: 400, color: colors.inkSoft, marginTop: 2 }}>{material.cantidad_nota}</div>}
            </div>
          )}
          <div className="de-donde-salio" style={{ fontSize: 11, color: colors.muted, marginTop: 6, lineHeight: 1.5 }}>
            {hayFinal
              ? <>{origenDice(material)}{material.cantidad_at ? ` · ${fechaYHora(material.cantidad_at)}` : ""}</>
              : puede ? "La escribe quien ya la tiene medida. Se guarda sola." : ""}
          </div>
        </div>

        <div className="la-del-presupuesto" style={{ flex: "1 1 240px", minWidth: 0, background: colors.bg, borderRadius: 8, padding: "9px 11px" }}>
          <div style={titulo}>REFERENCIA · LA DEL PRESUPUESTO</div>
          {!referencia.rubros.length && <div style={{ fontSize: 12, color: colors.muted, marginTop: 5, lineHeight: 1.5 }}>Este material no tiene rubro: no hay cantidad del presupuesto que mostrar.</div>}
          {sinLeer && !!referencia.rubros.length && <div role="status" className="presupuesto-sin-leer" style={{ fontSize: 11.5, color: colors.warning, marginTop: 5, lineHeight: 1.5 }}>No se pudo leer el presupuesto: por ahora no se muestra su cantidad. Cerrá el material y volvé a abrirlo en un momento.</div>}
          {referencia.rubros.map(r => (
            <div key={r.id} className="rubro-de-referencia" style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: 12, color: colors.inkSoft, lineHeight: 1.5, marginTop: 4 }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><b style={{ color: colors.ink }}>{r.numero}</b> {r.nombre}</span>
              <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", color: r.cantidad == null ? colors.muted : colors.ink, fontWeight: r.cantidad == null ? 400 : 600 }}>
                {!conPresupuesto ? "" : !r.esta ? "ya no está en el presupuesto" : r.cantidad == null ? "sin cantidad" : cantidadDice(r.cantidad, r.unidad)}
              </span>
            </div>
          ))}
          {referencia.rubros.length > 1 && referencia.sumas.map(s => s.numeros.length > 1 && (
            <div key={s.unidad} className="suma-de-referencia" style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: 12, color: colors.ink, fontWeight: 700, borderTop: `1px solid ${colors.border}`, marginTop: 5, paddingTop: 4 }}>
              <span style={{ flex: 1, minWidth: 0 }}>Suman, {rubrosDice(s.numeros)}</span>
              <span style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{cantidadDice(s.cantidad, s.unidad)}</span>
            </div>
          ))}
          {diferencia && <div className="diferencia" style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 6, fontWeight: 600 }}>Contra el presupuesto, {diferencia}.</div>}
          {!!referencia.rubros.length && !sinLeer && (
            <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 6, lineHeight: 1.45 }}>
              Es la cantidad del rubro, no la de este material: si otro material comparte el rubro, muestra la misma. No se cambia desde acá.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
