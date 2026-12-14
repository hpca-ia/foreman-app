import { useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Undo2 } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "../controlObra/calculos";
import { FORMAS, guardarPrestamo, borrarPrestamo, guardarDevolucion, borrarDevolucion, subirRespaldo } from "../controlObra/fondos";
import { problemaDeLaDevolucion, personasConocidas } from "../controlObra/cuentasDePrestamos.js";
import { FormularioDeDevolucion, ElegirRespaldo, VerRespaldo, Confirmar } from "../controlObra/PiezasDelPrestamo";
import {
  CENTRAL, DIAS_DE_ALERTA, ESTADOS, PRESTAMO_DE_OFICINA_VACIO, saldosNetos,
  prestamoAlFormulario, problemaDelPrestamoDeOficina, filaDelPrestamoDeOficina,
} from "./prestamosInternos.js";

// QUIÉN LE DEBE A QUIÉN.
//
// Arriba, los saldos netos: lo que queda después de cruzar lo que cada uno le
// prestó al otro. Abajo, los préstamos de a uno, con sus abonos. Un préstamo
// con un proyecto es el mismo que se ve en la caja de ese proyecto.

const mini = { ...inputStyle, padding: "7px 9px", fontSize: 12.5 };
const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };
const icono = { background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 4 };
const columnas = ancho => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit,minmax(${ancho}px,1fr))`, gap: 8 });
const enDias = d => (d === 0 ? "de hoy" : d === 1 ? "1 día" : `${d} días`);
const COLOR_ESTADO = { vigente: colors.inkSoft, parcial: colors.warning, cancelado: colors.success };

export default function PrestamosDeOficina({ vistos = [], proyectos = [], personas = [], cuentas = [], currentUser, onCambio, hoy }) {
  const [form, setForm] = useState(null);
  const [archivo, setArchivo] = useState(null);
  const [dev, setDev] = useState(null);
  const [porBorrar, setPorBorrar] = useState(null);
  const [verCancelados, setVerCancelados] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const netos = useMemo(() => saldosNetos(vistos), [vistos]);
  const enAlerta = vistos.filter(p => p.alerta);
  const vivos = vistos.filter(p => !p.saldado);
  const cancelados = vistos.filter(p => p.saldado);
  const pon = campos => { setError(""); setForm(f => ({ ...f, ...campos })); };

  function cerrarTodo() { setForm(null); setDev(null); setPorBorrar(null); setArchivo(null); setError(""); }
  function abrir(p = null) { cerrarTodo(); setForm(p ? prestamoAlFormulario(p) : { ...PRESTAMO_DE_OFICINA_VACIO, fecha: hoy }); }

  /** Corre lo que escribe en la base y deja la pantalla al día, o dice qué pasó. */
  async function escribir(hacer) {
    setGuardando(true); setError("");
    const err = await hacer();
    setGuardando(false);
    if (err) { setError(err); return; }
    cerrarTodo(); onCambio?.();
  }

  function guardar() {
    const actual = form.id ? vistos.find(p => p.id === form.id) : null;
    const problema = problemaDelPrestamoDeOficina(form, actual?.devuelto || 0);
    if (problema) { setError(problema); return; }
    escribir(async () => {
      const papel = await subirRespaldo(archivo, form);
      return papel.error || guardarPrestamo(filaDelPrestamoDeOficina({ ...form, ...papel.campos }), form.id, currentUser);
    });
  }

  function abrirDevolucion(p, d = null) {
    cerrarTodo();
    setDev(d
      ? { id: d.id, prestamo_id: p.id, fecha: d.fecha || hoy, monto: String(d.monto), forma_pago: d.forma_pago || "transferencia", documento: d.documento || "", cuenta_id: d.cuenta_id ? String(d.cuenta_id) : "" }
      : { prestamo_id: p.id, fecha: hoy, monto: String(p.falta), forma_pago: "transferencia", documento: "", cuenta_id: "" });
  }
  function guardarDev() {
    const problema = problemaDeLaDevolucion(vistos.find(x => x.id === dev.prestamo_id), dev);
    if (problema) { setError(problema); return; }
    escribir(() => guardarDevolucion(dev, currentUser));
  }
  const borrar = () => escribir(() => (porBorrar.tipo === "prestamo" ? borrarPrestamo(porBorrar.id) : borrarDevolucion(porBorrar.id)));

  const fila = (p, i) => (
    <FilaDePrestamo key={p.id} p={p} primero={i === 0} cuentas={cuentas} dev={dev} setDev={setDev} porBorrar={porBorrar} guardando={guardando}
      onCorregir={() => abrir(p)} onDevolver={d => abrirDevolucion(p, d)} onGuardarDev={guardarDev} onCerrar={cerrarTodo}
      onPreguntar={que => { cerrarTodo(); setPorBorrar(que); }} onBorrar={borrar} />
  );
  const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" };

  return (
    <div>
      {enAlerta.length > 0 && (
        <div className="prestamos-en-alerta" style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`,
          borderRadius: colors.radiusMd, padding: "9px 12px", marginBottom: 14, lineHeight: 1.5 }}>
          <strong>{enAlerta.length === 1 ? "Un préstamo lleva" : `${enAlerta.length} préstamos llevan`} más de {DIAS_DE_ALERTA} días sin abono:</strong>{" "}
          {enAlerta.map(p => `${p.a.nombre} le debe $${fmt(p.falta)} a ${p.de.nombre} (${p.dias} días)`).join("; ")}.
        </div>
      )}

      <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink, marginBottom: 6 }}>Quién le debe a quién</div>
      {netos.saldos.length ? <Matriz {...netos} /> : (
        <div style={{ fontSize: 12, color: colors.muted, marginBottom: 18 }}>
          {vivos.length ? "Lo que se prestaron entre ellos se compensa: en neto nadie debe nada." : "Nadie debe nada."}
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink }}>Los préstamos</div>
        {!form && <Button variant="outline" size="sm" onClick={() => abrir()}><Plus size={13} /> Anotar préstamo</Button>}
      </div>

      {form && (
        <FormularioDePrestamo form={form} pon={pon} archivo={archivo} onArchivo={setArchivo} proyectos={proyectos} cuentas={cuentas}
          nombres={personasConocidas(personas)} guardando={guardando} onGuardar={guardar} onCancelar={cerrarTodo} />
      )}
      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}

      {vivos.length > 0 ? <div style={caja}>{vivos.map(fila)}</div>
        : !form && <div style={{ fontSize: 12, color: colors.muted, padding: "4px 0" }}>Ninguno por devolver.</div>}

      {cancelados.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <button type="button" onClick={() => setVerCancelados(v => !v)} style={{ background: "none", border: "none", padding: "6px 0", cursor: "pointer",
            color: colors.brand, fontSize: 12, fontWeight: 600, fontFamily: colors.font }}>
            {verCancelados ? "Esconder los cancelados" : `Ver los cancelados (${cancelados.length})`}
          </button>
          {verCancelados && <div style={caja}>{cancelados.map(fila)}</div>}
        </div>
      )}
    </div>
  );
}

const loDelSaldo = s => `${enDias(s.dias)}${s.cuantos > 1 ? ` · ${s.cuantos} préstamos` : ""}`;

/**
 * Una fila por quien debe y una columna por a quién. En el teléfono la tabla no
 * entra y lo de la derecha quedaba escondido: ahí va lo mismo en frases.
 */
function Matriz({ saldos, deudores, acreedores }) {
  const de = new Map(saldos.map(s => [`${s.deudor.clave}|${s.acreedor.clave}`, s]));
  const th = { padding: "8px 10px", fontSize: 11, fontWeight: 600, color: colors.inkSoft, textAlign: "right", background: colors.bg, verticalAlign: "bottom", minWidth: 110 };
  const td = { padding: "8px 10px", fontSize: 12.5, borderTop: `1px solid ${colors.neutralSoft}`, textAlign: "right", verticalAlign: "top" };
  const marco = { border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, background: colors.surface, marginBottom: 18 };
  return (
    <>
    <div className="saldos-en-frases" style={marco}>
      {saldos.map((s, i) => (
        <div key={`${s.deudor.clave}|${s.acreedor.clave}`} style={{ padding: "9px 12px", borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", fontSize: 12.5, color: colors.ink, lineHeight: 1.45 }}>
          <strong>{s.deudor.nombre}</strong> le debe <strong>${fmt(s.monto)}</strong> a <strong>{s.acreedor.nombre}</strong>
          <div style={{ fontSize: 10.5, color: s.alerta ? colors.warning : colors.muted, fontWeight: s.alerta ? 700 : 400 }}>{loDelSaldo(s)}</div>
        </div>
      ))}
    </div>
    <div className="saldos-en-tabla" style={{ ...marco, overflowX: "auto" }}>
      <table className="matriz-de-prestamos" style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: "left" }}>Debe ↓ &nbsp;·&nbsp; le debe a →</th>
            {acreedores.map(a => <th key={a.clave} style={th}>{a.nombre}</th>)}
          </tr>
        </thead>
        <tbody>
          {deudores.map(d => (
            <tr key={d.clave}>
              <td style={{ ...td, textAlign: "left", fontWeight: 600, color: colors.ink, minWidth: 130 }}>{d.nombre}</td>
              {acreedores.map(a => {
                const s = de.get(`${d.clave}|${a.clave}`);
                if (!s) return <td key={a.clave} style={{ ...td, color: colors.muted }}>—</td>;
                return (
                  <td key={a.clave} style={td} data-saldo={`${d.clave}|${a.clave}`}>
                    <div style={{ fontWeight: 700, color: colors.ink }}>${fmt(s.monto)}</div>
                    <div style={{ fontSize: 10.5, color: s.alerta ? colors.warning : colors.muted, fontWeight: s.alerta ? 700 : 400 }}>
                      {loDelSaldo(s)}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

function ElegirParte({ etiqueta, valor, onElegir, proyectos }) {
  return (
    <div>
      <label style={lbl}>{etiqueta.toUpperCase()}</label>
      <select aria-label={etiqueta} value={valor} onChange={e => onElegir(e.target.value)} style={mini}>
        <option value="">Elegir…</option>
        <option value="central">{CENTRAL}</option>
        <option value="persona">Una persona, con su nombre</option>
        <optgroup label="Proyectos">
          {proyectos.map(p => <option key={p.id} value={`proyecto:${p.id}`}>{p.nombre}</option>)}
        </optgroup>
      </select>
    </div>
  );
}

function ElegirCuenta({ etiqueta, valor, onElegir, cuentas }) {
  return (
    <div>
      <label style={lbl}>{etiqueta.toUpperCase()} (OPCIONAL)</label>
      <select aria-label={etiqueta} value={valor} onChange={e => onElegir(e.target.value)} style={mini}>
        <option value="">Sin indicar</option>
        {cuentas.filter(c => c.activa || String(c.id) === String(valor)).map(c => <option key={c.id} value={String(c.id)}>{c.texto}</option>)}
      </select>
    </div>
  );
}

function FormularioDePrestamo({ form, pon, archivo, onArchivo, proyectos, cuentas, nombres, guardando, onGuardar, onCancelar }) {
  const conPersona = form.presta === "persona" || form.recibe === "persona";
  return (
    <div className="oficina-prestamo-form" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 10, display: "grid", gap: 8 }}>
      <div style={columnas(180)}>
        <ElegirParte etiqueta="Quién presta" valor={form.presta} onElegir={v => pon({ presta: v })} proyectos={proyectos} />
        <ElegirParte etiqueta="Quién recibe" valor={form.recibe} onElegir={v => pon({ recibe: v })} proyectos={proyectos} />
        {conPersona && (
          <div>
            <label style={lbl}>NOMBRE DE LA PERSONA</label>
            <input aria-label="Nombre de la persona" value={form.persona} onChange={e => pon({ persona: e.target.value })}
              list="oficina-personas" placeholder="El director, un socio, un externo…" style={mini} />
            <datalist id="oficina-personas">{nombres.map(x => <option key={x} value={x} />)}</datalist>
          </div>
        )}
      </div>
      <div style={columnas(130)}>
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
          <select aria-label="Cómo" value={form.forma_pago} onChange={e => pon({ forma_pago: e.target.value })} style={mini}>
            {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
        </div>
      </div>
      {cuentas.length > 0 && (form.presta !== "persona" || form.recibe !== "persona") && (
        <div style={columnas(180)}>
          {form.presta !== "persona" && <ElegirCuenta etiqueta="Cuenta de salida" valor={form.cuenta_salida_id} onElegir={v => pon({ cuenta_salida_id: v })} cuentas={cuentas} />}
          {form.recibe !== "persona" && <ElegirCuenta etiqueta="Cuenta de entrada" valor={form.cuenta_entrada_id} onElegir={v => pon({ cuenta_entrada_id: v })} cuentas={cuentas} />}
        </div>
      )}
      <div style={columnas(180)}>
        <div>
          <label style={lbl}>MOTIVO (OPCIONAL)</label>
          <input aria-label="Motivo" value={form.concepto} onChange={e => pon({ concepto: e.target.value })} placeholder="Ej: para pagar la planilla" style={mini} />
        </div>
        <div>
          <label style={lbl}>COMPROBANTE</label>
          <input aria-label="Comprobante" value={form.documento} onChange={e => pon({ documento: e.target.value })} placeholder="N° de cheque o transferencia" style={mini} />
        </div>
      </div>
      <ElegirRespaldo form={form} pon={pon} archivo={archivo} onArchivo={onArchivo} />
      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="primary" size="sm" onClick={onGuardar} disabled={guardando}>Guardar</Button>
        <Button variant="outline" size="sm" onClick={onCancelar}>Cancelar</Button>
      </div>
    </div>
  );
}

function FilaDePrestamo({ p, primero, cuentas, dev, setDev, porBorrar, guardando, onCorregir, onDevolver, onGuardarDev, onCerrar, onPreguntar, onBorrar }) {
  const cuenta = id => cuentas.find(c => Number(c.id) === Number(id))?.texto;
  const sale = cuenta(p.cuenta_salida_id), entra = cuenta(p.cuenta_entrada_id);
  const detalle = [p.fecha, p.forma_pago, p.documento, p.concepto, sale && `sale de ${sale}`, entra && `entra a ${entra}`, p.oficina_pago_id ? "se anotó solo con el pago" : p.creado_nombre].filter(Boolean).join(" · ");
  const abonos = p.devoluciones.length;
  return (
    <div className="oficina-prestamo" data-prestamo={p.id} style={{ borderTop: primero ? "none" : `1px solid ${colors.neutralSoft}`, padding: "10px 12px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", alignItems: "center" }}>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <div style={{ color: colors.ink, fontWeight: 600, fontSize: 12.5 }}>{p.de.nombre} → {p.a.nombre}</div>
          <div style={{ fontSize: 10.5, color: colors.muted }}>{detalle}</div>
          <VerRespaldo prestamo={p} />
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, color: colors.ink }}>${fmt(p.monto)}</div>
          {Number(p.interes) > 0 && <div style={{ fontSize: 10.5, color: colors.muted }}>más ${fmt(p.interes)} de interés</div>}
        </div>
        <div style={{ textAlign: "right", minWidth: 120 }}>
          <div className="oficina-prestamo-estado" style={{ fontWeight: 700, fontSize: 12, color: COLOR_ESTADO[p.estado] }}>{ESTADOS[p.estado]}</div>
          {!p.saldado && <div style={{ fontSize: 11, color: colors.inkSoft }}>Falta ${fmt(p.falta)}</div>}
          {!p.saldado && (
            <div style={{ fontSize: 10.5, color: p.alerta ? colors.warning : colors.muted, fontWeight: p.alerta ? 700 : 400 }}>
              {enDias(p.dias)}{p.dias > 0 ? (abonos ? " desde el último abono" : " sin abonos") : ""}
            </div>
          )}
        </div>
        <span style={{ display: "flex", gap: 4, alignItems: "center" }}>
          {!p.saldado && <Button variant="outline" size="sm" onClick={() => onDevolver()}><Undo2 size={12} /> Anotar abono</Button>}
          {!p.oficina_pago_id && <button onClick={onCorregir} title="Corregir" aria-label="Corregir el préstamo" style={icono}><Pencil size={13} /></button>}
          {!p.oficina_pago_id && <button onClick={() => onPreguntar({ tipo: "prestamo", id: p.id })} title="Borrar" aria-label="Borrar el préstamo" style={icono}><Trash2 size={13} /></button>}
        </span>
      </div>

      {p.devoluciones.map(d => (
        <div key={d.id} className="oficina-abono" style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center",
          margin: "6px 0 0 12px", paddingLeft: 10, borderLeft: `2px solid ${colors.neutralSoft}`, fontSize: 11.5 }}>
          <span style={{ flex: "1 1 180px", color: colors.inkSoft }}>Abono · {[d.fecha, d.forma_pago, d.documento, cuenta(d.cuenta_id)].filter(Boolean).join(" · ")}</span>
          <span style={{ fontWeight: 600, color: colors.ink }}>${fmt(d.monto)}</span>
          <span style={{ display: "flex", gap: 4 }}>
            <button onClick={() => onDevolver(d)} title="Corregir" aria-label="Corregir el abono" style={icono}><Pencil size={12} /></button>
            <button onClick={() => onPreguntar({ tipo: "devolucion", id: d.id })} title="Borrar" aria-label="Borrar el abono" style={icono}><Trash2 size={12} /></button>
          </span>
          {porBorrar?.tipo === "devolucion" && porBorrar.id === d.id && <Confirmar texto="¿Borrar este abono?" onSi={onBorrar} onNo={onCerrar} ocupado={guardando} />}
        </div>
      ))}

      {dev?.prestamo_id === p.id && (
        <FormularioDeDevolucion dev={dev} pon={campos => setDev(x => ({ ...x, ...campos }))} guardando={guardando}
          cuentas={cuentas.length ? cuentas.filter(c => c.activa || String(c.id) === String(dev.cuenta_id)) : null}
          titulo={`Lo que ${p.a.nombre} le devolvió a ${p.de.nombre}`} onGuardar={onGuardarDev} onCancelar={onCerrar} />
      )}
      {porBorrar?.tipo === "prestamo" && porBorrar.id === p.id && (
        <div style={{ marginTop: 8 }}>
          <Confirmar ocupado={guardando} onSi={onBorrar} onNo={onCerrar} texto={textoDeBorrar(p, abonos)} />
        </div>
      )}
    </div>
  );
}

function textoDeBorrar(p, abonos) {
  const deCaja = [p.de, p.a].filter(x => x.tipo === "proyecto").map(x => x.nombre);
  return `¿Borrar este préstamo${abonos ? ` y ${abonos === 1 ? "su abono" : `sus ${abonos} abonos`}` : ""}?`
    + (deCaja.length ? ` También sale de la caja de ${deCaja.join(" y de ")}.` : "");
}
