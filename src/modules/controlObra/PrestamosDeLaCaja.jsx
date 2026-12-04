import { useState } from "react";
import { Plus, Trash2, Pencil, Undo2 } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { FORMAS, guardarPrestamo, borrarPrestamo, guardarDevolucion, borrarDevolucion } from "./fondos";
import {
  PRESTAMO_VACIO, alFormulario, filaDelPrestamo, problemaDelPrestamo, problemaDeLaDevolucion,
  tituloDelPrestamo, estadoDelPrestamo, personasConocidas,
} from "./cuentasDePrestamos.js";

// LOS PRÉSTAMOS DE LA CAJA DEL PROYECTO.
//
// Hernán, 4/12/2026: que la caja muestre cuando un proyecto le presta a otro,
// a un socio o al director: la entrada, la salida y lo que falta devolver.
// Uno entre dos proyectos se anota una vez y aparece en las dos cajas.
//
// Con una persona va solo su nombre, sea quien sea (Hernán, 4/12/2026: «solo
// llenado de nombre, sea socio, director, amigo, familia, no importa»).

const hoy = () => new Date().toISOString().slice(0, 10);

export default function PrestamosDeLaCaja({ leadId, vistos = [], proyectos = [], personas = [], puedeEditar,
  currentUser, onCambio, sinTabla = false }) {
  const [form, setForm] = useState(null);
  const [dev, setDev] = useState(null);
  const [porBorrar, setPorBorrar] = useState(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const otros = proyectos.filter(p => Number(p.id) !== Number(leadId));
  const nombres = personasConocidas(personas);
  const nombreDe = id => proyectos.find(p => Number(p.id) === Number(id))?.nombre || "otro proyecto";

  const mini = { ...inputStyle, padding: "7px 9px", fontSize: 12.5 };
  const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };
  const icono = { background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 2 };
  const pon = campos => setForm(f => ({ ...f, ...campos }));

  function abrir(p = null) {
    setDev(null); setPorBorrar(null); setError("");
    setForm(p ? alFormulario(p) : { ...PRESTAMO_VACIO, fecha: hoy() });
  }

  async function guardar() {
    const actual = form.id ? vistos.find(p => p.id === form.id) : null;
    const problema = problemaDelPrestamo(form, leadId, actual?.devuelto || 0);
    if (problema) { setError(problema); return; }
    setGuardando(true); setError("");
    const err = await guardarPrestamo(filaDelPrestamo(form, leadId), form.id, currentUser);
    setGuardando(false);
    if (err) { setError(err); return; }
    setForm(null); onCambio?.();
  }

  function abrirDevolucion(p, d = null) {
    setForm(null); setPorBorrar(null); setError("");
    setDev(d
      ? { id: d.id, prestamo_id: p.id, fecha: d.fecha || hoy(), monto: String(d.monto), forma_pago: d.forma_pago || "transferencia", documento: d.documento || "" }
      : { prestamo_id: p.id, fecha: hoy(), monto: String(p.falta), forma_pago: "transferencia", documento: "" });
  }

  async function guardarDev() {
    const p = vistos.find(x => x.id === dev.prestamo_id);
    const problema = problemaDeLaDevolucion(p, dev);
    if (problema) { setError(problema); return; }
    setGuardando(true); setError("");
    const err = await guardarDevolucion(dev, currentUser);
    setGuardando(false);
    if (err) { setError(err); return; }
    setDev(null); onCambio?.();
  }

  async function borrar() {
    setGuardando(true); setError("");
    const err = porBorrar.tipo === "prestamo" ? await borrarPrestamo(porBorrar.id) : await borrarDevolucion(porBorrar.id);
    setGuardando(false);
    if (err) { setError(err); return; }
    setPorBorrar(null); onCambio?.();
  }

  const presta = form?.lado === "presta";
  const otroElegido = form?.con === "proyecto" && form.otro_lead_id ? nombreDe(form.otro_lead_id) : null;

  return (
    <div className="caja-prestamos" style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink }}>Préstamos</div>
        {puedeEditar && !sinTabla && !form && (
          <Button variant="outline" size="sm" onClick={() => abrir()}>
            <Plus size={13} /> Anotar préstamo
          </Button>
        )}
      </div>
      <div style={{ fontSize: 10.5, color: colors.muted, marginBottom: 8, lineHeight: 1.5 }}>
        Con otro proyecto o con una persona, con su nombre. Uno entre dos proyectos se anota una sola vez y aparece en las dos cajas.
      </div>

      {sinTabla && (
        <div style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`,
          borderRadius: colors.radiusMd, padding: "9px 12px", marginBottom: 8 }}>
          Falta correr la migración 211 para anotar préstamos.
        </div>
      )}

      {form && (
        <div className="caja-prestamo-form" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 10, display: "grid", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8 }}>
            <div>
              <label style={lbl}>ESTE PROYECTO</label>
              <select aria-label="Este proyecto" value={form.lado} onChange={e => pon({ lado: e.target.value })} style={mini}>
                <option value="recibe">Recibió un préstamo</option>
                <option value="presta">Prestó</option>
              </select>
            </div>
            <div>
              <label style={lbl}>{presta ? "A QUIÉN" : "DE QUIÉN"}</label>
              <select aria-label="Con quién" value={form.con} onChange={e => pon({ con: e.target.value })} style={mini}>
                <option value="proyecto">Otro proyecto</option>
                <option value="persona">Una persona</option>
              </select>
            </div>
            {form.con === "proyecto" ? (
              <div>
                <label style={lbl}>{presta ? "A QUÉ PROYECTO" : "DE QUÉ PROYECTO"}</label>
                <select aria-label="Proyecto" value={form.otro_lead_id} onChange={e => pon({ otro_lead_id: e.target.value })} style={mini}>
                  <option value="">Elegir…</option>
                  {otros.map(p => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}
                </select>
              </div>
            ) : (
              <div>
                <label style={lbl}>NOMBRE</label>
                <input aria-label="Nombre" value={form.persona} onChange={e => pon({ persona: e.target.value })}
                  list="caja-personas" placeholder={presta ? "Nombre de quien lo recibió" : "Nombre de quien prestó"} style={mini} />
                <datalist id="caja-personas">{nombres.map(x => <option key={x} value={x} />)}</datalist>
              </div>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8 }}>
            <div>
              <label style={lbl}>FECHA</label>
              <input aria-label="Fecha" type="date" value={form.fecha || ""} onChange={e => pon({ fecha: e.target.value })} style={mini} />
            </div>
            <div>
              <label style={lbl}>MONTO (US$)</label>
              <input aria-label="Monto" type="number" step="0.01" min="0" value={form.monto} onChange={e => pon({ monto: e.target.value })} style={mini} />
            </div>
            <div>
              <label style={lbl}>INTERÉS ACORDADO (US$)</label>
              <input aria-label="Interés" type="number" step="0.01" min="0" value={form.interes} onChange={e => pon({ interes: e.target.value })}
                placeholder="Vacío si no lleva" style={mini} />
            </div>
            <div>
              <label style={lbl}>CÓMO</label>
              <select aria-label="Cómo" value={form.forma_pago || ""} onChange={e => pon({ forma_pago: e.target.value })} style={mini}>
                {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 8 }}>
            <div>
              <label style={lbl}>PARA QUÉ (OPCIONAL)</label>
              <input aria-label="Para qué" value={form.concepto} onChange={e => pon({ concepto: e.target.value })}
                placeholder="Ej: para pagar la planilla" style={mini} />
            </div>
            <div>
              <label style={lbl}>COMPROBANTE</label>
              <input aria-label="Comprobante" value={form.documento} onChange={e => pon({ documento: e.target.value })}
                placeholder="N° de cheque o transferencia" style={mini} />
            </div>
          </div>
          {otroElegido && (
            <div style={{ fontSize: 11, color: colors.inkSoft, lineHeight: 1.45 }}>
              Aparece también en la caja de <strong>{otroElegido}</strong>, como {presta ? "una entrada y una deuda" : "una salida y una plata por cobrar"}.
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="primary" size="sm" onClick={guardar} disabled={guardando}>Guardar</Button>
            <Button variant="outline" size="sm" onClick={() => { setForm(null); setError(""); }}>Cancelar</Button>
          </div>
        </div>
      )}

      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}

      {!vistos.length ? (
        !sinTabla && !form && <div style={{ fontSize: 12, color: colors.muted, padding: "4px 0 2px" }}>Ninguno anotado.</div>
      ) : (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
          {vistos.map((p, i) => {
            const detalle = [p.fecha, p.forma_pago, p.documento, p.concepto, p.creado_nombre].filter(Boolean).join(" · ");
            const borrandoEste = porBorrar?.tipo === "prestamo" && porBorrar.id === p.id;
            return (
              <div key={p.id} className="caja-prestamo" style={{ borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", padding: "9px 10px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", alignItems: "center" }}>
                  <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                    <div style={{ color: colors.ink, fontWeight: 600, fontSize: 12.5 }}>{tituloDelPrestamo(p)}</div>
                    <div style={{ fontSize: 10.5, color: colors.muted }}>{detalle}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: p.presta ? colors.danger : colors.success }}>
                      {p.presta ? "−" : "+"}${fmt(p.monto)}
                    </div>
                    {Number(p.interes) > 0 && <div style={{ fontSize: 10.5, color: colors.muted }}>más ${fmt(p.interes)} de interés</div>}
                  </div>
                  <div style={{ textAlign: "right", minWidth: 150 }}>
                    <div className="caja-prestamo-estado" style={{ fontWeight: 700, fontSize: 12, color: p.saldado ? colors.success : colors.warning }}>
                      {estadoDelPrestamo(p)}
                    </div>
                    {p.devuelto > 0 && !p.saldado && (
                      <div style={{ fontSize: 10.5, color: colors.muted }}>Devuelto ${fmt(p.devuelto)} de ${fmt(p.total)}</div>
                    )}
                  </div>
                  {puedeEditar && (
                    <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
                      {!p.saldado && (
                        <Button variant="outline" size="sm" onClick={() => abrirDevolucion(p)}>
                          <Undo2 size={12} /> Anotar devolución
                        </Button>
                      )}
                      <button onClick={() => abrir(p)} title="Corregir" aria-label="Corregir el préstamo" style={icono}><Pencil size={12} /></button>
                      <button onClick={() => { setForm(null); setDev(null); setError(""); setPorBorrar({ tipo: "prestamo", id: p.id }); }}
                        title="Borrar" aria-label="Borrar el préstamo" style={icono}><Trash2 size={12} /></button>
                    </span>
                  )}
                </div>

                {p.devoluciones.map(d => (
                  <div key={d.id} className="caja-devolucion" style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center",
                    margin: "6px 0 0 12px", paddingLeft: 10, borderLeft: `2px solid ${colors.neutralSoft}`, fontSize: 11.5 }}>
                    <span style={{ flex: "1 1 180px", color: colors.inkSoft }}>
                      Devolución · {[d.fecha, d.forma_pago, d.documento].filter(Boolean).join(" · ")}
                    </span>
                    <span style={{ fontWeight: 600, color: p.presta ? colors.success : colors.danger }}>
                      {p.presta ? "+" : "−"}${fmt(d.monto)}
                    </span>
                    {puedeEditar && (
                      <span style={{ display: "flex", gap: 4 }}>
                        <button onClick={() => abrirDevolucion(p, d)} title="Corregir" aria-label="Corregir la devolución" style={icono}><Pencil size={11} /></button>
                        <button onClick={() => { setForm(null); setDev(null); setError(""); setPorBorrar({ tipo: "devolucion", id: d.id }); }}
                          title="Borrar" aria-label="Borrar la devolución" style={icono}><Trash2 size={11} /></button>
                      </span>
                    )}
                    {porBorrar?.tipo === "devolucion" && porBorrar.id === d.id && (
                      <Confirmar texto="¿Borrar esta devolución?" onSi={borrar} onNo={() => setPorBorrar(null)} ocupado={guardando} />
                    )}
                  </div>
                ))}

                {dev?.prestamo_id === p.id && (
                  <div className="caja-devolucion-form" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 10, marginTop: 8, display: "grid", gap: 8 }}>
                    <div style={{ fontSize: 11.5, color: colors.inkSoft }}>
                      {p.presta ? `Lo que devolvió ${p.contraparte}` : `Lo que se le devolvió a ${p.contraparte}`}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
                      <div>
                        <label style={lbl}>FECHA</label>
                        <input aria-label="Fecha de la devolución" type="date" value={dev.fecha} onChange={e => setDev(x => ({ ...x, fecha: e.target.value }))} style={mini} />
                      </div>
                      <div>
                        <label style={lbl}>MONTO (US$)</label>
                        <input aria-label="Monto de la devolución" type="number" step="0.01" min="0" value={dev.monto}
                          onChange={e => setDev(x => ({ ...x, monto: e.target.value }))} style={mini} />
                      </div>
                      <div>
                        <label style={lbl}>CÓMO</label>
                        <select aria-label="Cómo se devolvió" value={dev.forma_pago} onChange={e => setDev(x => ({ ...x, forma_pago: e.target.value }))} style={mini}>
                          {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
                        </select>
                      </div>
                      <div>
                        <label style={lbl}>COMPROBANTE</label>
                        <input aria-label="Comprobante de la devolución" value={dev.documento} onChange={e => setDev(x => ({ ...x, documento: e.target.value }))}
                          placeholder="N° de cheque o transferencia" style={mini} />
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <Button variant="primary" size="sm" onClick={guardarDev} disabled={guardando}>Guardar</Button>
                      <Button variant="outline" size="sm" onClick={() => { setDev(null); setError(""); }}>Cancelar</Button>
                    </div>
                  </div>
                )}

                {borrandoEste && (
                  <div style={{ marginTop: 8 }}>
                    <Confirmar ocupado={guardando} onSi={borrar} onNo={() => setPorBorrar(null)}
                      texto={`¿Borrar este préstamo${p.devoluciones.length ? ` y ${p.devoluciones.length === 1 ? "su devolución" : `sus ${p.devoluciones.length} devoluciones`}` : ""}?${p.conProyecto ? ` También sale de la caja de ${p.contraparte}.` : ""}`} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Confirmar({ texto, onSi, onNo, ocupado }) {
  return (
    <div className="caja-confirmar" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 12, color: colors.danger,
      background: colors.dangerSoft || colors.warningSoft, borderRadius: colors.radiusMd, padding: "7px 10px", flexBasis: "100%" }}>
      <span style={{ flex: "1 1 200px" }}>{texto}</span>
      <Button variant="outline" size="sm" onClick={onSi} disabled={ocupado}>Sí, borrar</Button>
      <Button variant="outline" size="sm" onClick={onNo}>No</Button>
    </div>
  );
}
