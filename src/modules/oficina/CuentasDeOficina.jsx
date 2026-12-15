import { useMemo, useState } from "react";
import { Plus, Trash2, Pencil } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "../controlObra/calculos";
import { FORMAS } from "../controlObra/fondos";
import { estadoDeCaja } from "../controlObra/cajaDelProyecto.js";
import { prestamosDeLaCentral, cuentaDePrestamos } from "../controlObra/cuentasDePrestamos.js";
import { Confirmar } from "../controlObra/PiezasDelPrestamo";
import { guardarCuenta, guardarMovimiento, borrarMovimiento } from "./oficina";
import {
  CLASES_CENTRAL, MOVIMIENTO_VACIO, filaDelMovimiento, problemaDelMovimiento, problemaDeLaCuenta, filaDeLaCuenta,
} from "./cuentaCentral.js";
import { nombreDelMovimiento } from "./gastosYSueldos.js";

// LA CUENTA CENTRAL: cuánta plata tiene HCARQ y cuánta está libre.
//
// Es la misma cuenta que la caja de un proyecto. Lo que entra se anota a mano;
// los préstamos vienen solos de su solapa, y lo prestado a otros y lo recibido
// van aparte, cada uno con su número.

const mini = { ...inputStyle, padding: "7px 9px", fontSize: 12.5 };
const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };
const icono = { background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 4 };
const tabla = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" };
const renglon = i => ({ borderTop: i ? `1px solid ${colors.neutralSoft}` : "none", padding: "9px 12px", display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center" });
const columnas = ancho => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit,minmax(${ancho}px,1fr))`, gap: 8 });

export default function CuentasDeOficina({ datos, cuentas, nombreDe, currentUser, onCambio, hoy }) {
  const [cuenta, setCuenta] = useState(null);
  const [mov, setMov] = useState(null);
  const [porBorrar, setPorBorrar] = useState(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const { prestamos, devoluciones, movimientos } = datos;
  const caja = useMemo(() => estadoDeCaja({ fondos: movimientos, facturas: [], pagos: [],
    prestamos: cuentaDePrestamos(prestamosDeLaCentral({ prestamos, devoluciones, nombreDe })) }),
  [movimientos, prestamos, devoluciones, nombreDe]);

  // Con lo que se anota solo, sin haber dicho con cuánto arranca, tampoco hay un «queda».
  const conSaldo = movimientos.some(m => !m.oficina_pago_id);

  function cerrarTodo() { setCuenta(null); setMov(null); setPorBorrar(null); setError(""); }
  async function escribir(hacer) {
    setGuardando(true); setError("");
    const err = await hacer();
    setGuardando(false);
    if (err) { setError(err); return; }
    cerrarTodo(); onCambio?.();
  }
  function guardarLaCuenta() {
    const problema = problemaDeLaCuenta(cuenta);
    if (problema) { setError(problema); return; }
    escribir(() => guardarCuenta(filaDeLaCuenta(cuenta), cuenta.id, currentUser));
  }
  function guardarElMovimiento() {
    const problema = problemaDelMovimiento(mov);
    if (problema) { setError(problema); return; }
    escribir(() => guardarMovimiento(filaDelMovimiento(mov), mov.id, currentUser));
  }
  const textoDeCuenta = id => cuentas.find(c => Number(c.id) === Number(id))?.texto;
  const ponCuenta = campos => { setError(""); setCuenta(x => ({ ...x, ...campos })); };
  const ponMov = campos => { setError(""); setMov(x => ({ ...x, ...campos })); };

  return (
    <div>
      {/* Sin nada anotado no hay un «queda»: con los préstamos solos daría un
          número que no es el de ninguna cuenta. */}
      {!conSaldo ? (
        <div className="central-sin-saldo" style={{ fontSize: 12, color: colors.inkSoft, background: colors.surface, border: `1px solid ${colors.border}`,
          borderRadius: colors.radiusMd, padding: "12px 14px", marginBottom: 16, lineHeight: 1.5 }}>
          Para saber cuánto queda en la cuenta central, anotá primero con cuánto arranca: abajo, en «Lo que entró y salió».
        </div>
      ) : (
        <div className="central-resumen" style={{ ...columnas(150), gap: 10, marginBottom: 16 }}>
          <Tarjeta label="Entró" valor={caja.entrado} />
          {caja.salido > 0 && <Tarjeta label="Salió" valor={caja.salido} />}
          {caja.prestamosEntra > 0.005 && <Tarjeta label="Entró por préstamos" valor={caja.prestamosEntra} />}
          {caja.prestamosSale > 0.005 && <Tarjeta label="Salió por préstamos" valor={caja.prestamosSale} />}
          <Tarjeta label="Queda en la central" valor={caja.saldo} color={caja.saldo < 0 ? colors.danger : colors.success} />
          {caja.debe > 0.005 && <Tarjeta label="Recibido en préstamo, por devolver" valor={caja.debe} color={colors.warning} />}
          {caja.debe > 0.005 && <Tarjeta label="Libre" valor={caja.libre} color={caja.libre < 0 ? colors.danger : colors.success} />}
          {caja.leDeben > 0.005 && <Tarjeta label="Prestado a otros, por cobrar" valor={caja.leDeben} color={colors.inkSoft} />}
        </div>
      )}
      {conSaldo && caja.leDeben > 0.005 && (
        <div style={{ fontSize: 11, color: colors.muted, margin: "-8px 0 14px", lineHeight: 1.45 }}>
          Lo prestado a otros no se cuenta como disponible hasta que vuelva.
        </div>
      )}
      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}

      <Titulo texto="Cuentas bancarias" boton="Agregar cuenta" oculto={!!cuenta} onClick={() => { cerrarTodo(); setCuenta({ banco: "", nombre: "", ultimos4: "" }); }} />
      {cuenta && (
        <div className="oficina-cuenta-form" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 10, display: "grid", gap: 8 }}>
          <div style={columnas(150)}>
            <div>
              <label style={lbl}>BANCO</label>
              <input aria-label="Banco" value={cuenta.banco} onChange={e => ponCuenta({ banco: e.target.value })} style={mini} />
            </div>
            <div>
              <label style={lbl}>CÓMO LE DICEN (OPCIONAL)</label>
              <input aria-label="Nombre de la cuenta" value={cuenta.nombre} onChange={e => ponCuenta({ nombre: e.target.value })} placeholder="Ej: corriente" style={mini} />
            </div>
            <div>
              <label style={lbl}>ÚLTIMOS 4 NÚMEROS</label>
              <input aria-label="Últimos 4 números" inputMode="numeric" autoComplete="off" value={cuenta.ultimos4}
                onChange={e => ponCuenta({ ultimos4: e.target.value })} placeholder="No va el número entero" style={mini} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="primary" size="sm" onClick={guardarLaCuenta} disabled={guardando}>Guardar</Button>
            <Button variant="outline" size="sm" onClick={cerrarTodo}>Cancelar</Button>
          </div>
        </div>
      )}
      {cuentas.length ? (
        <div style={{ ...tabla, marginBottom: 18 }}>
          {cuentas.map((c, i) => (
            <div key={c.id} className="oficina-cuenta" style={renglon(i)}>
              <span style={{ flex: "1 1 180px", fontSize: 12.5, fontWeight: 600, color: c.activa ? colors.ink : colors.muted }}>
                {c.texto}{c.activa ? "" : " (ya no se usa)"}
              </span>
              <Button variant="outline" size="sm" disabled={guardando} onClick={() => escribir(() => guardarCuenta({ activa: !c.activa }, c.id, currentUser))}>
                {c.activa ? "Dejar de usar" : "Volver a usar"}
              </Button>
              <button onClick={() => { cerrarTodo(); setCuenta({ id: c.id, banco: c.banco || "", nombre: c.nombre || "", ultimos4: c.ultimos4 || "" }); }}
                title="Corregir" aria-label="Corregir la cuenta" style={icono}><Pencil size={13} /></button>
            </div>
          ))}
        </div>
      ) : !cuenta && <div style={{ fontSize: 12, color: colors.muted, marginBottom: 18 }}>Todavía no hay ninguna.</div>}

      <Titulo texto="Lo que entró y salió" boton="Anotar" oculto={!!mov}
        onClick={() => { cerrarTodo(); setMov({ ...MOVIMIENTO_VACIO, clase: conSaldo ? "honorarios" : "saldo_inicial", fecha: hoy }); }} />
      <div style={{ fontSize: 10.5, color: colors.muted, marginBottom: 8 }}>Los préstamos, los gastos, los sueldos y los abonos no van acá: se anotan en su solapa y se suman o restan solos.</div>
      {mov && (
        <div className="oficina-movimiento-form" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 10, display: "grid", gap: 8 }}>
          <div style={columnas(140)}>
            <div>
              <label style={lbl}>QUÉ ES</label>
              <select aria-label="Qué es" value={mov.clase} onChange={e => ponMov({ clase: e.target.value })} style={mini}>
                {CLASES_CENTRAL.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>FECHA</label>
              <input aria-label="Fecha del movimiento" type="date" value={mov.fecha} onChange={e => ponMov({ fecha: e.target.value })} style={mini} />
            </div>
            <div>
              <label style={lbl}>MONTO (US$)</label>
              <input aria-label="Monto del movimiento" type="number" step="0.01" min="0" value={mov.monto} onChange={e => ponMov({ monto: e.target.value })}
                placeholder="Siempre en positivo" style={mini} />
            </div>
            <div>
              <label style={lbl}>CÓMO</label>
              <select aria-label="Cómo fue" value={mov.forma_pago} onChange={e => ponMov({ forma_pago: e.target.value })} style={mini}>
                {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          </div>
          <div style={columnas(160)}>
            <div>
              <label style={lbl}>CONCEPTO</label>
              <input aria-label="Concepto" value={mov.concepto} onChange={e => ponMov({ concepto: e.target.value })} style={mini} />
            </div>
            {cuentas.length > 0 && (
              <div>
                <label style={lbl}>CUENTA (OPCIONAL)</label>
                <select aria-label="Cuenta" value={mov.cuenta_id} onChange={e => ponMov({ cuenta_id: e.target.value })} style={mini}>
                  <option value="">Sin indicar</option>
                  {cuentas.filter(c => c.activa || String(c.id) === String(mov.cuenta_id)).map(c => <option key={c.id} value={String(c.id)}>{c.texto}</option>)}
                </select>
              </div>
            )}
            <div>
              <label style={lbl}>COMPROBANTE</label>
              <input aria-label="Comprobante del movimiento" value={mov.documento} onChange={e => ponMov({ documento: e.target.value })} placeholder="N° de cheque o transferencia" style={mini} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="primary" size="sm" onClick={guardarElMovimiento} disabled={guardando}>Guardar</Button>
            <Button variant="outline" size="sm" onClick={cerrarTodo}>Cancelar</Button>
          </div>
        </div>
      )}
      {movimientos.length > 0 && (
        <div style={tabla}>
          {movimientos.map((m, i) => {
            const entra = Number(m.monto) > 0;
            return (
              <div key={m.id} className="oficina-movimiento" style={renglon(i)}>
                <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>{m.concepto}</div>
                  <div style={{ fontSize: 10.5, color: colors.muted }}>
                    {[m.fecha, nombreDelMovimiento(m.clase) !== m.concepto && nombreDelMovimiento(m.clase), textoDeCuenta(m.cuenta_id), m.forma_pago, m.documento, m.creado_nombre].filter(Boolean).join(" · ")}
                  </div>
                </div>
                <span style={{ fontWeight: 700, fontSize: 12.5, color: entra ? colors.success : colors.danger }}>{entra ? "+" : "−"}${fmt(Math.abs(m.monto))}</span>
                {/* Lo que anotó un pago de Gastos o de Sueldos se corrige allá, anulándolo. */}
                {m.oficina_pago_id ? <span style={{ fontSize: 10.5, color: colors.muted }}>Se anotó solo</span> : <span style={{ display: "flex", gap: 4 }}>
                  <button title="Corregir" aria-label="Corregir el movimiento" style={icono}
                    onClick={() => { cerrarTodo(); setMov({ id: m.id, clase: m.clase, concepto: m.concepto || "", monto: String(Math.abs(m.monto)), fecha: m.fecha || "",
                      cuenta_id: m.cuenta_id ? String(m.cuenta_id) : "", forma_pago: m.forma_pago || "transferencia", documento: m.documento || "" }); }}><Pencil size={13} /></button>
                  <button title="Borrar" aria-label="Borrar el movimiento" style={icono} onClick={() => { cerrarTodo(); setPorBorrar(m.id); }}><Trash2 size={13} /></button>
                </span>}
                {porBorrar === m.id && (
                  <Confirmar texto={`¿Borrar «${m.concepto}»?`} ocupado={guardando} onNo={cerrarTodo} onSi={() => escribir(() => borrarMovimiento(m.id))} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Titulo({ texto, boton, onClick, oculto }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink }}>{texto}</div>
      {!oculto && <Button variant="outline" size="sm" onClick={onClick}><Plus size={13} /> {boton}</Button>}
    </div>
  );
}

function Tarjeta({ label, valor, color }) {
  return (
    <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "10px 12px" }}>
      <div style={{ fontSize: 9.5, color: colors.muted, fontWeight: 700, letterSpacing: 0.4 }}>{label.toUpperCase()}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color: color || colors.ink, marginTop: 2 }}>${fmt(valor)}</div>
    </div>
  );
}
