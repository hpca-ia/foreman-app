import { useState, useEffect, useRef, useCallback } from "react";
import { X, Trash2, DoorOpen } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { inputStyle } from "../../../components/ui/Input";
import { cantidadDeTexto, fechaYHora } from "../reglas";
import { TIPOS, colorDe, cuentaDe, medidaDice, metrosDice, faltaDice } from "./medicion";

// LA MARCA ELEGIDA: qué es, su cuenta, y lo que se le puede hacer.
//
// EL ALTO DE UNA PARED SE ESCRIBE: no sale de un plano en planta. Se guarda
// solo, al dejar de escribir y al salir del casillero; si lo escrito no es un
// número no se guarda —ni se quita el que estaba—, y se dice.
//
// PUERTAS, VENTANAS Y HUECOS NO SE DESCUENTAN SOLOS. Desde acá se marca uno:
// un tramo sobre la pared con su alto, o un hueco adentro de la zona.
//
// Borrar pide confirmar: una marca borrada se lleva sus descuentos.

const NOMBRES = { pared: ["puerta", "ventana"], zona: ["hueco", "ducto"] };
const chip = elegido => ({ border: `1px solid ${elegido ? colors.brand : colors.border}`, background: elegido ? colors.brand : "#fff", color: elegido ? "#fff" : colors.inkSoft,
  borderRadius: 14, padding: "3px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font });

/**
 * @param marca        la elegida
 * @param descuentos   las que descuentan de ella
 * @param padre        si ella es un descuento, la marca de la que descuenta
 * @param escala       la de la hoja
 * @param altoSugerido el último alto que se escribió (de una pared, o de un descuento), para repetirlo con un toque
 * @param seCorrige    si está puesta la herramienta «Elegir»: solo con ella se arrastra una punta
 * @param onCambiar    (cambio: { alto } | { nombre }) => void
 */
export default function TarjetaDeMarca({ marca, material = {}, descuentos = [], padre = null, escala = null, puede = false, altoSugerido = null, seCorrige = true,
  onCambiar, onDescontar, onBorrar, onCerrar }) {
  const esDescuento = marca.descuenta_de != null;
  const llevaAlto = marca.tipo === "pared";
  const [alto, setAlto] = useState(marca.alto == null ? "" : metrosDice(marca.alto));
  const [nombre, setNombre] = useState(marca.nombre || "");
  const [porBorrar, setPorBorrar] = useState(false);
  const reloj = useRef(null);
  const pendiente = useRef(null);
  const guardado = useRef(marca.alto);
  guardado.current = marca.alto;

  const guardarAlto = useCallback(texto => {
    clearTimeout(reloj.current);
    pendiente.current = null;
    const t = String(texto ?? "").trim();
    const valor = t ? cantidadDeTexto(t) : null;
    // Lo que no es un número no se guarda ni borra el alto que estaba.
    if (t && (valor == null || !(valor > 0))) return;
    if ((valor ?? null) === (guardado.current ?? null)) return;
    onCambiar?.({ alto: valor });
  }, [onCambiar]);
  const escribirAlto = t => {
    setAlto(t);
    pendiente.current = t;
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => guardarAlto(t), 800);
  };
  // Al cerrar la tarjeta, lo que quedó a medio escribir se guarda igual.
  useEffect(() => () => { if (pendiente.current != null) guardarAlto(pendiente.current); }, [guardarAlto]);

  const altoEscrito = alto.trim() ? cantidadDeTexto(alto.trim()) : null;
  const altoMal = !!alto.trim() && (altoEscrito == null || !(altoEscrito > 0));
  const c = esDescuento ? null : cuentaDe(marca, descuentos, escala);
  const color = colorDe(material);
  const ponerNombre = n => { setNombre(n); if ((n.trim() || null) !== (marca.nombre || null)) onCambiar?.({ nombre: n.trim() || null }); };

  return (
    <div className="tarjeta-de-marca" style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
        <span style={{ width: 12, height: 12, borderRadius: "50%", background: esDescuento ? "#C2410C" : color, flexShrink: 0, marginTop: 4 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: colors.brand }}>
            {material.codigo} · {esDescuento ? `DESCUENTO DE ${marca.tipo === "pared" ? "LA PARED" : "LA ZONA"}` : (TIPOS[marca.tipo]?.dice || "").toUpperCase()}
          </div>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere" }}>{material.nombre}</div>
        </div>
        <button aria-label="Cerrar la tarjeta" onClick={onCerrar} style={{ background: "none", border: "none", cursor: "pointer", color: colors.inkSoft, display: "flex", padding: 4 }}><X size={16} /></button>
      </div>

      {/* La cuenta, como la guardó la base. */}
      {!esDescuento && (
        <div className="la-cuenta" style={{ marginTop: 8, background: colors.bg, borderRadius: 8, padding: "8px 10px" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 12, color: c.falta ? colors.warning : colors.inkSoft, lineHeight: 1.5 }}>
              {[c.cuenta, faltaDice(c.falta)].filter(Boolean).join(" · ") || (marca.tipo === "punto" ? "Una unidad" : marca.tipo === "linea" ? "A lo largo" : "Superficie")}
            </span>
            <span style={{ fontSize: 15, fontWeight: 700, color: c.neto == null ? colors.muted : colors.ink, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{c.neto == null ? "sin medir" : medidaDice(c.neto, c.unidad)}</span>
          </div>
          {c.descuentos.map(d => <div key={d.id} style={{ fontSize: 11.5, color: d.falta ? colors.warning : "#C2410C", lineHeight: 1.5 }}>{d.dice}</div>)}
        </div>
      )}
      {esDescuento && (
        <div className="la-cuenta" style={{ marginTop: 8, background: colors.bg, borderRadius: 8, padding: "8px 10px", fontSize: 12, color: colors.inkSoft, lineHeight: 1.5 }}>
          {marca.medida != null
            ? <>Descuenta <b style={{ color: colors.ink }}>{medidaDice(marca.medida, TIPOS[marca.tipo]?.unidad)}</b>{marca.tipo === "pared" ? `: ${metrosDice(marca.largo)} × ${metrosDice(marca.alto)}` : ""}.</>
            : marca.tipo === "pared" && marca.largo != null ? `Mide ${metrosDice(marca.largo)} m de largo. Falta el alto: todavía no descuenta.`
            : "Sin medir: a esta hoja le falta la escala. Todavía no descuenta."}
          {padre && <div style={{ fontSize: 11, color: colors.muted }}>Se descuenta de {marca.tipo === "pared" ? "la pared" : "la zona"} de {material.codigo}{padre.medida != null ? `, que mide ${medidaDice(padre.medida, TIPOS[padre.tipo]?.unidad)}` : ""}.</div>}
        </div>
      )}

      {llevaAlto && (
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 9 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: colors.inkSoft }} htmlFor={`alto-${marca.id}`}>{esDescuento ? "Alto del descuento" : "Alto de la pared"}</label>
          {puede ? (
            <>
              <input id={`alto-${marca.id}`} aria-label={esDescuento ? "Alto del descuento, en metros" : "Alto de la pared, en metros"} inputMode="decimal" value={alto} placeholder="2,40"
                onChange={e => escribirAlto(e.target.value)} onBlur={() => { if (pendiente.current != null) guardarAlto(pendiente.current); }}
                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); guardarAlto(alto); e.currentTarget.blur(); } }}
                style={{ ...inputStyle, width: 84, padding: "6px 9px", fontSize: 14, fontWeight: 700 }} />
              <span style={{ fontSize: 12, color: colors.inkSoft }}>m</span>
              {altoMal && <span role="status" style={{ fontSize: 11.5, color: colors.warning }}>eso no es un alto: va solo el número, y no se guarda</span>}
              {!altoMal && marca.alto == null && !alto.trim() && altoSugerido != null && (
                <button className="mismo-alto" onClick={() => { setAlto(metrosDice(altoSugerido)); guardarAlto(metrosDice(altoSugerido)); }} style={chip(false)}>{metrosDice(altoSugerido)} m, como {esDescuento ? "el anterior" : "la anterior"}</button>
              )}
            </>
          ) : <b style={{ fontSize: 13, color: colors.ink }}>{marca.alto == null ? "sin escribir" : `${metrosDice(marca.alto)} m`}</b>}
          {!altoMal && marca.alto == null && !alto.trim() && <span style={{ flexBasis: "100%", fontSize: 11, color: colors.muted }}>Se escribe: no sale de un plano en planta. Se guarda solo.</span>}
        </div>
      )}

      {esDescuento && puede && (
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 9 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: colors.inkSoft }}>Qué es</span>
          {(NOMBRES[marca.tipo] || []).map(n => <button key={n} aria-pressed={nombre.trim().toLowerCase() === n} onClick={() => ponerNombre(n)} style={chip(nombre.trim().toLowerCase() === n)}>{n}</button>)}
          <input aria-label="Qué es lo que se descuenta" value={nombre} maxLength={60} placeholder="otro…" onChange={e => setNombre(e.target.value)} onBlur={e => ponerNombre(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
            style={{ ...inputStyle, width: 120, padding: "5px 9px", fontSize: 12 }} />
        </div>
      )}

      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 11 }}>
        {puede && !esDescuento && (marca.tipo === "pared" || marca.tipo === "zona") && (
          <Button variant="outline" size="sm" onClick={onDescontar}><DoorOpen size={13} /> {marca.tipo === "pared" ? "Descontar una puerta o una ventana" : "Descontar un hueco"}</Button>
        )}
        {puede && !porBorrar && <Button variant="secondary" size="sm" onClick={() => setPorBorrar(true)}><Trash2 size={13} /> Borrar</Button>}
        {puede && porBorrar && (
          <span role="alertdialog" aria-label="Confirmar el borrado" style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 12, color: colors.danger, fontWeight: 600 }}>
            {descuentos.length ? `¿Borrarla, con ${descuentos.length === 1 ? "su descuento" : `sus ${descuentos.length} descuentos`}?` : "¿Borrar esta marca?"}
            <Button variant="danger" size="sm" onClick={onBorrar}>Sí, borrar</Button>
            <Button variant="secondary" size="sm" onClick={() => setPorBorrar(false)}>No</Button>
          </span>
        )}
        <span style={{ marginLeft: "auto", fontSize: 10.5, color: colors.muted, textAlign: "right", lineHeight: 1.4 }}>
          {[marca.creada_nombre && `La marcó ${marca.creada_nombre}`, marca.created_at && fechaYHora(marca.created_at)].filter(Boolean).join(" · ")}
        </span>
      </div>
      {puede && !porBorrar && (
        <div className="como-se-corrige" style={{ fontSize: 10.5, color: colors.muted, marginTop: 6 }}>
          {marca.tipo === "punto" ? "Para moverlo" : "Para corregirla"}, {seCorrige ? "" : "tocá «Elegir» y "}{marca.tipo === "punto" ? "arrastralo en el plano" : "arrastrá una de sus puntas en el plano"}.
        </div>
      )}
    </div>
  );
}
