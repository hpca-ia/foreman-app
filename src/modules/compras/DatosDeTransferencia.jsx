import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { colors } from "../../theme/colors";
import { CAMPOS, ENTREGA, VACIA, paraElFormulario, hayDatos, sonIguales, esCorreo, correoDelProveedor, enUnaLinea, loQuePaso, loQueFalta } from "./transferencia.js";
import { esExpediente } from "./expedienteDelProveedor.js";
import { hayTransferencias, transferenciaDe, guardarTransferencia, buscarLosDelProveedor, buscarElLugarDelProyecto, avisarAlProveedor } from "./transferenciaEnLaBase.js";

// PARA EL PROVEEDOR, en la orden de compra: su expediente, a dónde entrega, con
// quién se habla y a qué cuenta se le transfiere (Hernán, 13 y 14/12/2026).
// Los datos los pone quien pide o compras, se guardan solos al salir de cada
// casillero, y con el correo puesto FOREMAN le manda la orden y el comprobante
// de cada pago. Las reglas, en transferencia.js.
//
// SIEMPRE ABIERTO. Al principio los casilleros estaban detrás de un botón gris
// a mitad de la ventana: en dos días de uso nadie cargó ninguno, y Hernán pidió
// «no olvides poner el correo y datos bancarios en las órdenes».

/**
 * Lo que la ventana de la orden necesita saber y hacer con esos datos.
 *
 * @param solicitud  la orden en la base, o null si todavía no existe
 * @param proveedor  de quién es, para ofrecer los de su última orden
 * @param leadId     de qué proyecto, para ofrecer a dónde se entregó la última
 */
export function useTransferencia({ solicitud, proveedor = "", ruc = "", leadId = null, quien }) {
  const id = solicitud?.id ?? null;
  // null: todavía no se sabe. false: la base no tiene la migración 220 y no se muestra nada.
  const [hay, setHay] = useState(null);
  // La base ya tiene el lugar de entrega (221).
  const [conEntrega, setConEntrega] = useState(false);
  const [lugar, setLugar] = useState(null);
  const [form, setForm] = useState(VACIA);
  const [fila, setFila] = useState(null);
  const [avisos, setAvisos] = useState([]);
  const [sugerida, setSugerida] = useState(null);
  const [estado, setEstado] = useState({ guardando: false, error: "" });
  // Lo último escrito y lo último guardado, para guardar al cerrar la ventana.
  const ahora = useRef({ form: VACIA, fila: null, solicitud: null, hay: null });
  ahora.current = { ...ahora.current, form, solicitud, quien, hay, conEntrega };
  const enCurso = useRef(null);

  useEffect(() => {
    let vivo = true;
    hayTransferencias().then(r => { if (vivo) { setConEntrega(r.entrega); setHay(r.hay); } }, () => { if (vivo) setHay(false); });
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    if (!id || !hay) return undefined;
    let vivo = true;
    transferenciaDe(id).then(r => {
      if (!vivo || r.error) return;
      // Lo que ya se escribió acá no se pisa con lo que llega de la base.
      const tocado = !sonIguales(ahora.current.form, ahora.current.fila);
      ahora.current.fila = r.fila;
      setFila(r.fila); setAvisos(r.avisos);
      if (!tocado) setForm(paraElFormulario(r.fila));
    }, () => {});
    return () => { vivo = false; };
  }, [id, hay]);

  // LOS DE SU ÚLTIMA ORDEN, si esta no tiene ninguno. Se ofrecen, no se ponen solos.
  const vacia = !hayDatos(form);
  useEffect(() => {
    if (!hay || !vacia) { setSugerida(null); return undefined; }
    let vivo = true;
    const t = setTimeout(() => {
      buscarLosDelProveedor({ proveedor, ruc, excepto: id }).then(r => { if (vivo) setSugerida(r); }, () => {});
    }, 400);
    return () => { vivo = false; clearTimeout(t); };
  }, [hay, vacia, proveedor, ruc, id]);

  // Y EL LUGAR DE LA ÚLTIMA ORDEN DE ESE PROYECTO, si esta no lo tiene.
  const sinLugar = !String(form.entrega || "").trim();
  useEffect(() => {
    if (!conEntrega || !sinLugar || !leadId) { setLugar(null); return undefined; }
    let vivo = true;
    buscarElLugarDelProyecto({ leadId, excepto: id }).then(r => { if (vivo) setLugar(r); }, () => {});
    return () => { vivo = false; };
  }, [conEntrega, sinLugar, leadId, id]);

  /** Guardar lo escrito. @returns null, o el error. `sol`: la orden recién creada. */
  const guardar = useCallback(async (sol = null, datos = null) => {
    // De a uno: dos guardados a la vez dejarían dos renglones en el historial.
    if (enCurso.current) await enCurso.current;
    const a = ahora.current, orden = sol || a.solicitud, escrito = datos || a.form;
    if (!a.hay || !orden?.id || sonIguales(escrito, a.fila)) return null;
    setEstado({ guardando: true, error: "" });
    const trabajo = guardarTransferencia(orden, escrito, a.fila, a.quien, { conEntrega: a.conEntrega }).catch(e => ({ error: e.message }));
    enCurso.current = trabajo;
    const r = await trabajo;
    enCurso.current = null;
    if (!r.error) { ahora.current.fila = r.fila; setFila(r.fila); }
    setEstado({ guardando: false, error: r.error || "" });
    return r.error || null;
  }, []);

  // CERRAR GUARDA: la ventana se puede cerrar con el cursor todavía en un casillero.
  useEffect(() => () => { guardar(); }, [guardar]);

  const usar = async () => {
    if (!sugerida) return;
    // Lo suyo. El lugar de entrega es de esta obra: queda el que haya.
    const datos = { ...paraElFormulario(sugerida.fila), entrega: ahora.current.form.entrega };
    setForm(datos);
    await guardar(null, datos);
  };
  const usarElLugar = async () => {
    if (!lugar) return;
    const datos = { ...ahora.current.form, entrega: lugar.entrega };
    setForm(datos);
    await guardar(null, datos);
  };

  /**
   * Mandarle al proveedor este comprobante. Guarda antes lo que esté escrito:
   * el correo que vale es el que se está viendo.
   * @returns { tono, texto } | null si no hay a quién mandárselo
   */
  const avisar = async (adjuntoId, sol = null) => {
    const noGuardo = await guardar(sol);
    if (noGuardo) return { tono: "mal", texto: `No se guardaron los datos de la transferencia: ${noGuardo}` };
    if (!ahora.current.hay || !correoDelProveedor(ahora.current.form)) return null;
    const r = await avisarAlProveedor({ adjuntoId });
    const orden = sol || ahora.current.solicitud;
    if (orden?.id) await transferenciaDe(orden.id).then(x => { if (!x.error) setAvisos(x.avisos); }, () => {});
    return loQuePaso(r);
  };

  /** Volver a leer lo que ya se le mandó. */
  const releer = async () => { if (id) await transferenciaDe(id).then(x => { if (!x.error) setAvisos(x.avisos); }, () => {}); };

  return {
    releer, hay: hay === true, conEntrega, lugar, usarElLugar, form, fila, avisos, sugerida, estado, correo: hay ? correoDelProveedor(form) : "",
    cambiar: (k, v) => setForm(f => ({ ...f, [k]: v })), guardar, usar, avisar,
    avisoDe: papel => avisos.find(a => a.papel === papel) || null,
  };
}

const fechaCorta = x => (x ? new Date(x).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }) : "");

const enSuCaja = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: colors.brandSoft, borderRadius: 8, padding: "7px 10px" };

/** «En la orden N° 80 …: …», y el botón para usarlo. Se ofrece; no se llena solo. */
function Ofrecido({ clase, boton, onUsar, children }) {
  return (
    <div className={clase} style={enSuCaja}>
      <span style={{ flex: 1, minWidth: 180, fontSize: 11.5, color: colors.brand, lineHeight: 1.45, overflowWrap: "anywhere" }}>{children}</span>
      <button type="button" className={boton} onClick={onUsar}
        style={{ background: "#fff", border: `1px solid ${colors.brand}`, color: colors.brand, borderRadius: 7, padding: "5px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
        {clase === "el-lugar-de-antes" ? "Usar este" : "Usar estos"}
      </button>
    </div>
  );
}

/**
 * @param edita      quien mira puede escribirlos; si no, los lee
 * @param papeles    los comprobantes que ya se ven en la orden: lo mandado con
 *                   otro papel —desde Proveedores— se cuenta acá
 * @param expediente el botón de su expediente, si la orden ya está aprobada
 * @param servicio   un servicio no se entrega en ningún lado: no se reclama el lugar
 */
export default function DatosDeTransferencia({ t, edita, papeles = [], expediente = null, servicio = false, lbl, mini }) {
  const [copiado, setCopiado] = useState("");
  const tiene = hayDatos(t.form), lugar = String(t.form.entrega || "").trim();
  const losVe = t.hay && (edita || tiene || !!lugar);
  if (!losVe && !expediente) return null;

  const copiar = async (k, valor) => {
    try { await navigator.clipboard.writeText(valor); setCopiado(k); setTimeout(() => setCopiado(""), 2000); } catch { /* sin portapapeles se lee de la pantalla */ }
  };
  const malCorreo = !!String(t.form.correo || "").trim() && !esCorreo(t.form.correo);
  const deOtroLado = t.avisos.filter(a => a.estado === "enviado" && !papeles.includes(a.papel) && !esExpediente(a.papel));
  // Se reclama con la orden ya aprobada, que es cuando hay algo que mandarle.
  const falta = losVe && edita && expediente && !malCorreo ? loQueFalta(t.form, { pideEntrega: t.conEntrega && !servicio }) : "";

  const campo = c => {
    const valor = t.form[c.k] || "";
    return (
      <div key={c.k} style={{ minWidth: 0 }}>
        <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 2 }}>{c.etiqueta}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {edita ? (
            <input className={`transferencia-${c.k}`} type={c.tipo || "text"} value={valor} placeholder={c.ejemplo} aria-label={c.etiqueta}
              autoComplete="off" autoCapitalize={c.tipo === "email" ? "none" : undefined}
              onChange={e => t.cambiar(c.k, e.target.value)} onBlur={() => t.guardar()} style={{ ...mini, flex: 1, minWidth: 0 }} />
          ) : (
            <span className={`transferencia-${c.k}`} style={{ flex: 1, minWidth: 0, fontSize: 13, color: colors.ink, overflowWrap: "anywhere" }}>{valor}</span>
          )}
          {c.seCopia && valor.trim() && (
            <button type="button" onClick={() => copiar(c.k, valor.trim())} aria-label={`Copiar ${c.etiqueta.toLowerCase()}`} title="Copiar"
              style={{ background: "none", border: "none", color: copiado === c.k ? colors.success : colors.muted, cursor: "pointer", display: "flex", padding: 6, flexShrink: 0 }}>
              {copiado === c.k ? <Check size={14} /> : <Copy size={14} />}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="datos-de-transferencia" style={{ display: "grid", gap: 8, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "10px 12px" }}>
      <label style={{ ...lbl, marginBottom: 0 }}>PARA EL PROVEEDOR</label>
      {expediente}
      {falta && <div className="falta-para-mandarle" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 8, padding: "7px 10px", lineHeight: 1.45 }}>{falta}</div>}
      {losVe && (<>
        {t.conEntrega && (edita || lugar) && campo(ENTREGA)}
        {edita && t.conEntrega && !lugar && t.lugar && (
          <Ofrecido clase="el-lugar-de-antes" boton="usar-el-lugar-de-antes" onUsar={t.usarElLugar}>
            En la orden N° {t.lugar.solicitudId} de este proyecto: {t.lugar.entrega}
          </Ofrecido>
        )}
        {edita && !tiene && t.sugerida && (
          <Ofrecido clase="los-de-la-ultima-orden" boton="usar-los-de-antes" onUsar={t.usar}>
            En la orden N° {t.sugerida.solicitudId} de este proveedor: {enUnaLinea(t.sugerida.fila)}
          </Ofrecido>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
          {["correo", "contacto", "banco", "cuenta", "identificacion"].map(k => CAMPOS.find(c => c.k === k))
            .filter(c => edita || String(t.form[c.k] || "").trim()).map(campo)}
        </div>
        {malCorreo && <div className="correo-incompleto" style={{ fontSize: 11, color: colors.warning }}>Ese correo está incompleto: así no le llega nada.</div>}
        {t.estado.error && <div className="transferencia-sin-guardar" style={{ fontSize: 11, color: colors.danger }}>No se guardó: {t.estado.error}</div>}
        <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.5 }}>
          {t.correo ? `Cuando se registre un pago con su comprobante, FOREMAN se lo manda a ${t.correo}.`
            : "Con el correo puesto, FOREMAN le manda al proveedor el comprobante de cada pago."}
          {t.fila?.actualizado_nombre ? ` Los puso ${t.fila.actualizado_nombre}${t.fila.updated_at ? ` el ${fechaCorta(t.fila.updated_at)}` : ""}.` : ""}
        </div>
      </>)}
      {deOtroLado.map(a => (
        <div key={a.id} className="mandado-desde-proveedores" style={{ fontSize: 11, color: colors.success }}>
          Desde Proveedores se le mandó un comprobante{Number(a.monto) > 0 ? ` por $${Number(a.monto).toFixed(2)}` : ""} a {a.correo} el {fechaCorta(a.enviado_at)}.
        </div>
      ))}
    </div>
  );
}
