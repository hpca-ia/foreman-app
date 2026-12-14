import { useCallback, useEffect, useRef, useState } from "react";
import { Banknote, Check, Copy } from "lucide-react";
import { colors } from "../../theme/colors";
import { CAMPOS, VACIA, paraElFormulario, hayDatos, sonIguales, esCorreo, correoDelProveedor, enUnaLinea, loQuePaso } from "./transferencia.js";
import { esExpediente } from "./expedienteDelProveedor.js";
import { hayTransferencias, transferenciaDe, guardarTransferencia, buscarLosDelProveedor, avisarAlProveedor } from "./transferenciaEnLaBase.js";

// LOS DATOS PARA LA TRANSFERENCIA, en la orden de compra (Hernán, 13/12/2026).
// Los pone quien pide o compras, se guardan solos al salir de cada casillero,
// y con el correo puesto FOREMAN le manda al proveedor el comprobante de cada
// pago. Las reglas, en transferencia.js.

/**
 * Lo que la ventana de la orden necesita saber y hacer con esos datos.
 *
 * @param solicitud  la orden en la base, o null si todavía no existe
 * @param proveedor  de quién es, para ofrecer los de su última orden
 */
export function useTransferencia({ solicitud, proveedor = "", ruc = "", quien }) {
  const id = solicitud?.id ?? null;
  // null: todavía no se sabe. false: la base no tiene la migración 220 y no se muestra nada.
  const [hay, setHay] = useState(null);
  const [form, setForm] = useState(VACIA);
  const [fila, setFila] = useState(null);
  const [avisos, setAvisos] = useState([]);
  const [sugerida, setSugerida] = useState(null);
  const [estado, setEstado] = useState({ guardando: false, error: "" });
  // Lo último escrito y lo último guardado, para guardar al cerrar la ventana.
  const ahora = useRef({ form: VACIA, fila: null, solicitud: null, hay: null });
  ahora.current = { ...ahora.current, form, solicitud, quien, hay };
  const enCurso = useRef(null);

  useEffect(() => {
    let vivo = true;
    hayTransferencias().then(si => { if (vivo) setHay(si); }, () => { if (vivo) setHay(false); });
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

  /** Guardar lo escrito. @returns null, o el error. `sol`: la orden recién creada. */
  const guardar = useCallback(async (sol = null, datos = null) => {
    // De a uno: dos guardados a la vez dejarían dos renglones en el historial.
    if (enCurso.current) await enCurso.current;
    const a = ahora.current, orden = sol || a.solicitud, escrito = datos || a.form;
    if (!a.hay || !orden?.id || sonIguales(escrito, a.fila)) return null;
    setEstado({ guardando: true, error: "" });
    const trabajo = guardarTransferencia(orden, escrito, a.fila, a.quien).catch(e => ({ error: e.message }));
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
    const datos = paraElFormulario(sugerida.fila);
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
    releer, hay: hay === true, form, fila, avisos, sugerida, estado, correo: hay ? correoDelProveedor(form) : "",
    cambiar: (k, v) => setForm(f => ({ ...f, [k]: v })), guardar, usar, avisar,
    avisoDe: papel => avisos.find(a => a.papel === papel) || null,
  };
}

const fechaCorta = x => (x ? new Date(x).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }) : "");

/**
 * @param edita   quien mira puede escribirlos; si no, los lee
 * @param papeles los comprobantes que ya se ven en la orden: lo mandado con
 *                otro papel —desde Proveedores— se cuenta acá
 */
export default function DatosDeTransferencia({ t, edita, papeles = [], lbl, mini }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState("");
  if (!t.hay) return null;
  const tiene = hayDatos(t.form);
  if (!tiene && !edita) return null;

  const copiar = async (k, valor) => {
    try { await navigator.clipboard.writeText(valor); setCopiado(k); setTimeout(() => setCopiado(""), 2000); } catch { /* sin portapapeles se lee de la pantalla */ }
  };
  const malCorreo = !!String(t.form.correo || "").trim() && !esCorreo(t.form.correo);
  const deOtroLado = t.avisos.filter(a => a.estado === "enviado" && !papeles.includes(a.papel) && !esExpediente(a.papel));
  const ofrece = edita && !tiene && t.sugerida;

  return (
    <div className="datos-de-transferencia">
      <label style={lbl}>DATOS PARA LA TRANSFERENCIA</label>
      {ofrece && (
        <div className="los-de-la-ultima-orden" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: colors.brandSoft, borderRadius: 8, padding: "8px 10px", marginBottom: 6 }}>
          <span style={{ flex: 1, minWidth: 180, fontSize: 11.5, color: colors.brand, lineHeight: 1.45, overflowWrap: "anywhere" }}>
            En la orden N° {t.sugerida.solicitudId} de este proveedor: {enUnaLinea(t.sugerida.fila)}
          </span>
          <button type="button" className="usar-los-de-antes" onClick={t.usar}
            style={{ background: "#fff", border: `1px solid ${colors.brand}`, color: colors.brand, borderRadius: 7, padding: "5px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
            Usar estos
          </button>
        </div>
      )}
      {!tiene && !abierto ? (
        <button type="button" className="agregar-transferencia" onClick={() => setAbierto(true)}
          style={{ width: "100%", background: colors.bg, border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "9px", color: colors.inkSoft,
            fontSize: 12, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <Banknote size={13} /> Agregar banco, cuenta y correo del proveedor
        </button>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
          {CAMPOS.filter(c => edita || String(t.form[c.k] || "").trim()).map(c => {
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
          })}
        </div>
      )}
      {malCorreo && <div className="correo-incompleto" style={{ fontSize: 11, color: colors.warning, marginTop: 4 }}>Ese correo está incompleto: así no le llega ningún comprobante.</div>}
      {t.estado.error && <div className="transferencia-sin-guardar" style={{ fontSize: 11, color: colors.danger, marginTop: 4 }}>No se guardó: {t.estado.error}</div>}
      {(tiene || abierto) && (
        <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 4, lineHeight: 1.5 }}>
          {t.correo ? `Cuando se registre un pago con su comprobante, FOREMAN se lo manda a ${t.correo}.`
            : "Con el correo puesto, FOREMAN le manda al proveedor el comprobante de cada pago."}
          {t.fila?.actualizado_nombre ? ` Los puso ${t.fila.actualizado_nombre}${t.fila.updated_at ? ` el ${fechaCorta(t.fila.updated_at)}` : ""}.` : ""}
        </div>
      )}
      {deOtroLado.map(a => (
        <div key={a.id} className="mandado-desde-proveedores" style={{ fontSize: 11, color: colors.success, marginTop: 3 }}>
          Desde Proveedores se le mandó un comprobante{Number(a.monto) > 0 ? ` por $${Number(a.monto).toFixed(2)}` : ""} a {a.correo} el {fechaCorta(a.enviado_at)}.
        </div>
      ))}
    </div>
  );
}
