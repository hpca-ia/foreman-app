import { useState } from "react";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import RenglonParaDecidir from "./RenglonParaDecidir";
import { porQue } from "./ContratoContraCotizacion";
import { decisionesPara, queNoSePaga } from "./cuentaDiferencias.js";
import { opcionesPara, papelDeLaLinea, cambioDesdeQueSeLeyo } from "./opcionesDeLaOrden.js";
import { porQueNoEsEseRubro } from "./desconfiarDeNova.js";
import { grupoDe, rubrosDe } from "./variosRubros.js";

// UN RENGLÓN YA GUARDADO: LA MISMA TARJETA, Y LO DEMÁS PLEGADO.
//
// Lo que casi siempre hace falta son las cuatro opciones. Lo otro —negárselo al
// proveedor, decir que ya estaba incluido, ponerle un precio, anotar algo— está
// en «más», para que no compita con lo que se decide.

/** Los rubros de la línea que siguen en el contrato. */
export const rubrosDeLaLinea = (l, rubros) => grupoDe(rubrosDe(l), rubros).rubros;

/** El aviso de que ese rubro no parece ser el suyo, o null. En un reemplazo son dos trabajos distintos a propósito. */
export function dudaDeLaLinea(l, rubros, lineas) {
  const suyos = rubrosDeLaLinea(l, rubros);
  if (suyos.length !== 1 || l.decision === "reemplaza" || l.orden_cambio_id || !l.texto_papel) return null;
  return porQueNoEsEseRubro(papelDeLaLinea(l), suyos[0], lineas.filter(o => o.id !== l.id && o.decision !== "reemplaza"));
}

/** Qué pasó con un renglón que no va a la orden: { que, porque, falta }. */
export function comoQuedo(l, rubros, pct) {
  const suyos = rubrosDeLaLinea(l, rubros);
  const cual = suyos.map(r => r.numero).filter(x => x != null && x !== "").join(", ");
  if (l.decision === "no_se_paga") {
    return { que: "No se le paga al proveedor", porque: `$${fmt(l.monto)}, ${queNoSePaga(l)}.`, falta: String(l.nota || "").trim() ? null : "Falta escribir por qué." };
  }
  if (l.decision === "incluido") return { que: `Ya estaba incluido${cual ? ` en el rubro ${cual}` : ""}`, porque: "No se le paga aparte al proveedor." };
  if (!suyos.length) return { que: "Lo pagamos nosotros", porque: `Cuesta $${fmt(l.monto_papel ?? l.monto)}. Sin un rubro del que salga, no cuenta en Beneficios.` };
  const papel = papelDeLaLinea(l);
  const o = papel && opcionesPara(papel, suyos, { pct }).find(x => x.id === "mantiene");
  return { que: `Se mantiene ${suyos.length > 1 ? "lo contratado en los rubros" : "el rubro"} ${cual}`.trim(), porque: o ? porQue(o, { rubros: suyos, unidad: suyos[0].unidad }) : "" };
}

const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.muted, textDecoration: "underline" };

/**
 * @param acciones { elegir(opcion), marcar(decision), buscarRubro(), usarLoDeHoy(), precio(valor), precioDeOtroRubro(), nota(texto) }
 * @param buscando null, "otro" o "precio"
 */
export default function RenglonGuardado({ linea: l, lineas = [], rubros = [], pct = 0, ocupado = false, buscando = null, acciones }) {
  const suyos = rubrosDeLaLinea(l, rubros);
  const papel = papelDeLaLinea(l);
  const respuesta = l.decision === "no_se_paga" || l.decision === "incluido" ? l.decision : null;
  const [mas, setMas] = useState(!!respuesta || !!String(l.nota || "").trim() || Number(l.precio_unitario) > 0);
  const cambio = suyos.length === 1 ? cambioDesdeQueSeLeyo(l, suyos[0]) : null;
  if (!papel) {
    return (
      <div style={{ border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "8px 10px", marginBottom: 6, fontSize: 12, color: colors.ink }}>
        {l.descripcion}
        <div style={{ fontSize: 11, color: colors.warning, marginTop: 3 }}>Esta lectura es vieja y no guardó lo que decía el papel: volvé a subir la cotización para decidirlo.</div>
      </div>
    );
  }
  const respuestas = decisionesPara(l.hallazgo).filter(k => k === "no_se_paga" || k === "incluido");
  const conPrecio = papel.opcion === "nuevo" || papel.opcion === "reemplaza";
  const faltaElPorque = l.decision === "no_se_paga" && !String(l.nota || "").trim();
  const chip = activo => ({ border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brandSoft : "#fff", color: colors.ink,
    borderRadius: 20, padding: "4px 11px", fontSize: 11, cursor: ocupado ? "wait" : "pointer", fontFamily: colors.font, fontWeight: activo ? 700 : 400 });
  return (
    <RenglonParaDecidir
      // Si otra orden movió el rubro, los números son los de hoy y lo guardado es de antes: no se marca ninguna.
      papel={cambio ? { ...papel, opcion: null } : papel} rubros={suyos} duda={dudaDeLaLinea(l, rubros, lineas)} pct={pct}
      buscando={buscando === "otro" ? "otro" : null} onElegir={acciones.elegir} onBuscarRubro={acciones.buscarRubro}>
      {/* NO SE CAMBIA SOLO: la cotización puede ser más vieja que esa orden. */}
      {cambio && (
        <div className="cambio-desde-que-se-leyo" style={{ fontSize: 11, color: colors.warning, marginTop: 5, lineHeight: 1.5 }}>
          <strong>Otra orden movió este rubro después de leer la cotización.</strong>{" "}
          {cambio.hoy ? <>Quedó guardado con {fmt(l.cantidad)} {l.unidad || ""}; contra lo aprobado hoy son {fmt(cambio.hoy.cantidad)}.{" "}
            <button onClick={acciones.usarLoDeHoy} disabled={ocupado} style={{ ...enlace, color: colors.brand }}>usar lo de hoy</button></>
            : "Contra lo aprobado hoy ya no hay diferencia: si va a la orden, se cuenta dos veces."}
        </div>
      )}
      <div style={{ marginTop: 6 }}>
        <button className="mas-del-renglon" aria-expanded={mas} onClick={() => setMas(v => !v)} style={enlace}>
          {mas ? "menos" : `más: ${[respuestas.includes("no_se_paga") && "no se paga", respuestas.includes("incluido") && "ya estaba incluido",
            conPrecio && "precio", "nota"].filter(Boolean).join(", ")}`}
        </button>
        {mas && (
          <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 7, maxWidth: 560 }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {respuestas.includes("no_se_paga") && (
                <button aria-pressed={respuesta === "no_se_paga"} disabled={ocupado} style={chip(respuesta === "no_se_paga")}
                  onClick={() => acciones.marcar(respuesta === "no_se_paga" ? "pendiente" : "no_se_paga")}>No se le paga al proveedor</button>
              )}
              {respuestas.includes("incluido") && (
                <button aria-pressed={respuesta === "incluido"} disabled={ocupado} style={chip(respuesta === "incluido")}
                  onClick={() => acciones.marcar(respuesta === "incluido" ? "pendiente" : "incluido")}>Ya estaba incluido</button>
              )}
              {l.decision !== "pendiente" && !respuesta && (
                <button disabled={ocupado} onClick={() => acciones.marcar("pendiente")} style={enlace}>dejarlo sin decidir</button>
              )}
            </div>
            {conPrecio && (
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 11, color: colors.inkSoft }}>
                <span>Precio al cliente por {papel.unidad || "u"}</span>
                <input type="number" step="0.01" aria-label="precio al cliente" defaultValue={l.precio_unitario ?? ""} key={`p${l.id}-${l.precio_unitario ?? ""}`}
                  placeholder={`costo + ${Number(pct) || 0} %`}
                  onBlur={e => String(e.target.value) !== String(l.precio_unitario ?? "") && acciones.precio(e.target.value)}
                  style={{ ...inputStyle, padding: "3px 7px", fontSize: 11.5, width: 104, textAlign: "right" }} />
                <button onClick={acciones.precioDeOtroRubro} style={{ ...enlace, color: buscando === "precio" ? colors.brand : colors.muted }}>
                  {buscando === "precio" ? "elegí el rubro →" : "usar el de un rubro del contrato"}
                </button>
                {l.precio_de_rubro && <span style={{ color: colors.muted }}>es el del rubro {rubros.find(r => r.id === l.precio_de_rubro)?.numero ?? l.precio_de_rubro}</span>}
              </div>
            )}
            {/* EN «NO SE PAGA» LA NOTA ES EL RESPALDO: sale en el PDF cuando el proveedor lo reclame. */}
            <textarea id={`nota-dif-${l.id}`} rows={respuesta === "no_se_paga" ? 2 : 1} aria-label="nota" defaultValue={l.nota || ""} key={`n${l.id}-${l.nota || ""}`}
              placeholder={respuesta === "no_se_paga" ? "Por qué no se paga… (sale en el PDF como respaldo)" : "Anotar algo sobre este renglón…"}
              onBlur={e => acciones.nota(e.target.value)}
              style={{ width: "100%", padding: "5px 7px", fontSize: 11.5, fontFamily: colors.font, color: colors.ink, lineHeight: 1.45, resize: "vertical",
                border: `1px solid ${faltaElPorque ? colors.warning : colors.border}`, background: "#fff", borderRadius: colors.radiusSm, outline: "none", boxSizing: "border-box" }} />
            {faltaElPorque && <div style={{ fontSize: 10.5, color: colors.warning }}>Falta escribir por qué: sin la nota, el PDF no respalda nada.</div>}
          </div>
        )}
      </div>
    </RenglonParaDecidir>
  );
}
