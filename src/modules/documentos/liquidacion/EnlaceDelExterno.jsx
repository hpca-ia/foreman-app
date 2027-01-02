import { useState, useEffect, useCallback } from "react";
import { X, Copy, Check, UserPlus } from "lucide-react";
import { colors } from "../../../theme/colors";
import { cargarEnlaces, mostrarContrato, dejarLlenar, otroExterno, enlaceDelExterno, activarAcceso, cambiarVencimiento } from "./datosDelEnlace";
import { tituloDelContrato, enlaceDice, ultimaAperturaDice, venceEnTreintaDias, extenderHasta } from "./reglasDelEnlace";
import { puedeLlenarDice } from "./reglasDeLlenar";

// «ENLACE DEL EXTERNO», EN LA PLANILLA DE LIQUIDACIÓN (CDE)
//
// Hernán, 26/12/2026: «En Dodne está el módulo de liquidaciones ? Está pueden
// verla residente y también exterinos si compartimos un link.»
//
// Desde la planilla, el Director o quien da el visto de la oficina elige a qué
// Externo se le muestra ESTE CONTRATO. Los Externos son los mismos de
// Documentos: si la persona ya tiene enlace en el proyecto, se usa ese, y en su
// misma página le aparecen las planillas; si no, acá mismo se le crea uno, que
// nace con 30 días.
//
// Quien abre el enlace ve el contrato y sus planillas ya enviadas, y las baja
// en PDF. No cambia nada. Se le deja de mostrar con un toque.
//
// «DEJAR QUE LLENE LAS PLANILLAS» (Hernán, 29/12/2026: «Aceso de porveedores a
// la planilla para su llenado») es un permiso aparte, de ese Externo en este
// contrato, que nace apagado. Con él, por su enlace escribe el período, las
// cantidades, los trabajos adicionales y sus respaldos, y la envía a revisión:
// la planilla sigue en borrador y la revisa el equipo. Se le quita con un toque.
//
// UN ENLACE APARTE, SOLO DE LIQUIDACIONES (Hernán, 31/12/2026: «hay porveedores
// que oslo deberina poder ingresar a liquidaciones y no al resto del cde […] Al
// CDE pueden entrar clientes. El ingreso a liquidaciones deberia ser unico»).
// Desde la migración 531 los enlaces de acá ya NO son los de Documentos: el
// que se crea en este panel abre las planillas y nada del CDE, y los Externos
// del CDE no salen en esta lista. Como ese enlace tampoco aparece en Documentos
// → Externos, se extiende y se desactiva acá. Extender es un botón («30 días»,
// como en el punch list) y no un casillero de fecha: en el iPad el casillero
// de fecha del sistema da problemas. El que ya veía este contrato y además es
// del CDE sale marcado, para separarlo. En una base sin la 531 el panel sale
// como antes.

const hoyEnEcuador = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);
const rotulo = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5 };
const boton = { background: colors.surface, border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "7px 11px", fontSize: 12.5, fontWeight: 600, color: colors.inkSoft, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" };
const fuerte = { ...boton, background: colors.brand, color: "#fff", border: `1.5px solid ${colors.brand}` };
const casillero = { border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 14, fontFamily: colors.font, color: colors.ink, background: "#fff", width: "100%", boxSizing: "border-box" };

export default function EnlaceDelExterno({ contrato, currentUser, onCerrar }) {
  const [datos, setDatos] = useState(null); // { proyecto, accesos }
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(null); // el id del enlace que se está guardando, o "nuevo"
  const [copiado, setCopiado] = useState(null);
  const [nuevo, setNuevo] = useState(null); // { nombre, email, venceEl }
  const hoy = hoyEnEcuador();

  // Por el número del contrato y el de su obra: si la planilla de atrás se recarga, el panel no vuelve a pedir todo.
  const contratoId = contrato.id, obraId = contrato.obra_id;
  const cargar = useCallback(async () => {
    const r = await cargarEnlaces({ id: contratoId, obra_id: obraId });
    if (r.error) { setError(r.error); return; }
    setError(""); setDatos(r);
  }, [contratoId, obraId]);
  useEffect(() => { cargar(); }, [cargar]);

  const mostrar = async (a, ve) => {
    if (ocupado) return;
    if (!ve && typeof window !== "undefined" && !window.confirm(`¿Dejar de mostrarle este contrato a ${a.nombre}? ${datos?.con531 && !a.delCde ? "Su enlace sigue sirviendo para los otros contratos que se le muestren." : "Su enlace sigue abriendo lo demás que ya veía."}`)) return;
    setOcupado(a.id); setAviso("");
    const e = await mostrarContrato(contrato.id, a.id, ve);
    if (e) setAviso(e);
    await cargar();
    setOcupado(null);
  };

  const llenar = async (a, si) => {
    if (ocupado) return;
    setOcupado(`ll${a.id}`); setAviso("");
    const e = await dejarLlenar(contrato.id, a.id, si);
    if (e) setAviso(e);
    await cargar();
    setOcupado(null);
  };

  // Extender y desactivar, de un enlace solo de Liquidaciones. Extender lo deja con 30 días desde hoy, y nunca lo acorta.
  const extender = async a => {
    const venceEl = extenderHasta(a, hoy);
    if (ocupado || !venceEl) return;
    setOcupado(`f${a.id}`); setAviso("");
    const e = await cambiarVencimiento(a.id, venceEl);
    if (e) setAviso(e);
    await cargar();
    setOcupado(null);
  };

  const activar = async (a, activo) => {
    if (ocupado) return;
    if (!activo && typeof window !== "undefined" && !window.confirm(`¿Desactivar el enlace de ${a.nombre}? Deja de abrir en el acto. Se vuelve a activar cuando quieras, y es el mismo enlace.`)) return;
    setOcupado(`ac${a.id}`); setAviso("");
    const e = await activarAcceso(a.id, activo);
    if (e) setAviso(e);
    await cargar();
    setOcupado(null);
  };

  const copiar = async a => {
    const enlace = enlaceDelExterno(a);
    try { await navigator.clipboard.writeText(enlace); setCopiado(a.id); setTimeout(() => setCopiado(c => (c === a.id ? null : c)), 2500); }
    catch { setAviso(`No se pudo copiar solo. El enlace es: ${enlace}`); }
  };

  const crear = async () => {
    if (ocupado || !nuevo) return;
    if (!nuevo.nombre.trim()) { setAviso("Falta el nombre del Externo."); return; }
    setOcupado("nuevo"); setAviso("");
    const r = await otroExterno({ proyecto: datos.proyecto, contratoId: contrato.id, nombre: nuevo.nombre, email: nuevo.email, venceEl: nuevo.venceEl || null, quien: currentUser, soloLiquidaciones: datos.con531 });
    if (r.error) setAviso(r.error);
    if (r.acceso) setNuevo(null);
    await cargar();
    setOcupado(null);
  };

  return (
    <div role="dialog" aria-label="Enlace del Externo" className="enlace-del-externo"
      style={{ position: "fixed", inset: 0, zIndex: 400, background: "rgba(15, 23, 42, 0.45)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "24px 12px", overflowY: "auto" }}
      onClick={e => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div style={{ background: colors.surface, borderRadius: 14, width: "100%", maxWidth: 560, padding: "16px 16px 18px", fontFamily: colors.font, boxShadow: "0 18px 50px rgba(15, 23, 42, 0.25)" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={rotulo}>ENLACE DEL EXTERNO</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: colors.ink, marginTop: 2, overflowWrap: "anywhere" }}>Contrato {tituloDelContrato(contrato)}</div>
          </div>
          <button type="button" style={boton} onClick={onCerrar}><X size={14} /> Cerrar</button>
        </div>
        <div style={{ fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.5, margin: "8px 0 12px" }}>
          Quien abra el enlace ve <b>este contrato y sus planillas ya enviadas</b>, y las baja en PDF. Una planilla en borrador le sale solo como «en preparación». No ve nada más de Liquidaciones y no puede cambiar nada, salvo que le dejes llenar las planillas.
          {datos?.con531 && <span className="enlace-aparte"> Es un enlace aparte, <b>solo de Liquidaciones</b>: no abre documentos ni el punch list del CDE.</span>}
        </div>

        {error && <div role="alert" style={{ fontSize: 13, color: colors.danger, background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 8, padding: "9px 11px", lineHeight: 1.5 }}>{error}</div>}
        {aviso && <div role="alert" style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5, overflowWrap: "anywhere" }}>{aviso}</div>}
        {!datos && !error && <div style={{ fontSize: 13, color: colors.muted, padding: "14px 0" }}>Cargando…</div>}

        {datos && (
          <>
            <div style={{ ...rotulo, marginBottom: 6 }}>¿A QUIÉN?</div>
            {!datos.accesos.length && <div style={{ fontSize: 12.5, color: colors.muted, marginBottom: 10 }}>{datos.con531 ? `Todavía no hay ningún enlace de Liquidaciones en ${datos.proyecto.nombre}. Se crea con «Otro Externo…».` : `Todavía no hay ningún Externo con enlace en ${datos.proyecto.nombre}.`}</div>}
            {datos.accesos.map(a => {
              const enlace = enlaceDice(a, hoy);
              return (
                <div key={a.id} className="externo-del-enlace" data-ve={a.ve ? "si" : "no"}
                  style={{ border: `1px solid ${a.ve ? colors.successBorder : colors.border}`, background: a.ve ? colors.successSoft : colors.surface, borderRadius: 10, padding: "10px 12px", marginBottom: 8 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 14.5, fontWeight: 700, color: colors.ink, overflowWrap: "anywhere" }}>{a.nombre}{a.empresa ? ` · ${a.empresa}` : ""}</span>
                    {a.ve && <span style={{ fontSize: 11, fontWeight: 700, color: colors.success }}>VE ESTE CONTRATO</span>}
                    {a.ve && a.llena && <span className="puede-llenar" style={{ fontSize: 11, fontWeight: 700, color: colors.warning }}>PUEDE LLENAR LAS PLANILLAS</span>}
                  </div>
                  <div style={{ fontSize: 12, color: enlace.vale ? colors.muted : colors.warning, marginTop: 2 }}>{enlace.dice}</div>
                  {a.ve && <div style={{ fontSize: 12, color: colors.muted, marginTop: 1 }}>{ultimaAperturaDice(a)}</div>}
                  <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 8 }}>
                    {a.ve ? (
                      <>
                        <button type="button" style={fuerte} onClick={() => copiar(a)}>{copiado === a.id ? <><Check size={13} /> Copiado</> : <><Copy size={13} /> Copiar el enlace</>}</button>
                        <button type="button" style={boton} disabled={!!ocupado} onClick={() => mostrar(a, false)}>{ocupado === a.id ? "Guardando…" : "Dejar de mostrarle este contrato"}</button>
                      </>
                    ) : (
                      <button type="button" style={boton} disabled={!!ocupado} onClick={() => mostrar(a, true)}>{ocupado === a.id ? "Guardando…" : "Mostrarle este contrato"}</button>
                    )}
                  </div>
                  {a.ve && !enlace.vale && <div style={{ fontSize: 11.5, color: colors.warning, marginTop: 6, lineHeight: 1.45 }}>{datos.con531 && !a.delCde ? "Con el enlace así no puede abrir nada. Extendelo o activalo acá abajo." : "Con el enlace así no puede abrir nada. Se le cambia la fecha o se activa en Documentos → Externos."}</div>}
                  {a.delCde && (
                    <div className="enlace-del-cde" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "7px 9px", marginTop: 8, lineHeight: 1.45 }}>
                      Este enlace es del CDE: además de este contrato abre documentos o el punch list. Para separarlo, creale un enlace con «Otro Externo…» y dejá de mostrarle el contrato por este.
                    </div>
                  )}
                  {a.ve && datos.con530 && (
                    <div className="dejar-llenar" style={{ marginTop: 9, paddingTop: 9, borderTop: `1px dashed ${colors.border}` }}>
                      <button type="button" style={boton} disabled={!!ocupado} onClick={() => llenar(a, !a.llena)}>
                        {ocupado === `ll${a.id}` ? "Guardando…" : a.llena ? "Que solo las vea" : "Dejar que llene las planillas"}
                      </button>
                      <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 5, lineHeight: 1.45 }}>
                        {a.llena
                          ? `${puedeLlenarDice(a)}. Escribe el período, las cantidades, los trabajos adicionales y sus respaldos, y la envía a revisión. No aprueba nada: te llega en borrador para revisarla.`
                          : "Con eso, por su enlace escribe el período, las cantidades, los trabajos adicionales y sus respaldos, y la envía a revisión. No aprueba nada: te llega en borrador para revisarla."}
                      </div>
                    </div>
                  )}
                  {a.ve && datos.con531 && !a.delCde && (
                    <div className="fecha-del-enlace" style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 9, paddingTop: 9, borderTop: `1px dashed ${colors.border}` }}>
                      {extenderHasta(a, hoy) && (
                        <button type="button" style={boton} disabled={!!ocupado} onClick={() => extender(a)}>
                          {ocupado === `f${a.id}` ? "Guardando…" : "Extender su enlace 30 días"}
                        </button>
                      )}
                      <button type="button" style={boton} disabled={!!ocupado} onClick={() => activar(a, !!a.cortado_at)}>
                        {ocupado === `ac${a.id}` ? "Guardando…" : a.cortado_at ? "Activar el enlace" : "Desactivar el enlace"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {!nuevo ? (
              <button type="button" style={{ ...boton, marginTop: 4 }} onClick={() => { setAviso(""); setNuevo({ nombre: contrato.proveedor_nombre || "", email: "", venceEl: venceEnTreintaDias(hoy) }); }}>
                <UserPlus size={13} /> Otro Externo…
              </button>
            ) : (
              <div className="otro-externo" style={{ border: `1px dashed ${colors.border}`, borderRadius: 10, padding: "11px 12px", marginTop: 4 }}>
                <div style={{ ...rotulo, marginBottom: 7 }}>OTRO EXTERNO</div>
                <label style={{ display: "block", fontSize: 12, color: colors.inkSoft, marginBottom: 8 }}>Nombre
                  <input style={{ ...casillero, marginTop: 3 }} value={nuevo.nombre} onChange={e => setNuevo({ ...nuevo, nombre: e.target.value })} placeholder="La persona o la empresa" />
                </label>
                <label style={{ display: "block", fontSize: 12, color: colors.inkSoft, marginBottom: 8 }}>Correo (opcional)
                  <input type="email" style={{ ...casillero, marginTop: 3 }} value={nuevo.email} onChange={e => setNuevo({ ...nuevo, email: e.target.value })} placeholder="No se le manda nada: queda anotado" />
                </label>
                <label style={{ display: "block", fontSize: 12, color: colors.inkSoft, marginBottom: 10 }}>Vale hasta
                  {/* La caja corta: en el iPad el casillero de fecha del sistema se sale de su columna. */}
                  <span style={{ display: "block", overflow: "hidden", maxWidth: 190, marginTop: 3 }}>
                    <input type="date" style={casillero} value={nuevo.venceEl || ""} onChange={e => setNuevo({ ...nuevo, venceEl: e.target.value })} />
                  </span>
                </label>
                <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                  <button type="button" style={fuerte} disabled={!!ocupado} onClick={crear}>{ocupado === "nuevo" ? "Creando…" : "Crear el enlace y mostrarle el contrato"}</button>
                  <button type="button" style={boton} disabled={!!ocupado} onClick={() => setNuevo(null)}>Cancelar</button>
                </div>
                <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 7, lineHeight: 1.45 }}>{datos.con531
                  ? "Nace con 30 días y es solo de Liquidaciones: abre las planillas y nada del CDE. No aparece en Documentos → Externos: se extiende y se desactiva acá."
                  : "Nace con 30 días. Queda también en Documentos → Externos, donde se le cambia la fecha o se desactiva."}</div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
