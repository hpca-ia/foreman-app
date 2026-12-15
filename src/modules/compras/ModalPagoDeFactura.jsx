import { useCallback, useEffect, useState } from "react";
import { X, Paperclip } from "lucide-react";
import { colors } from "../../theme/colors";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import PagosAutorizados from "../controlObra/PagosAutorizadosDeLaFactura";
import { autorizadosDeLaFactura, nombreDeLaFactura, plata } from "../controlObra/pagosAutorizados.js";
import {
  facturaParaAutorizar, pedirPagoAutorizado, resolverPagoAutorizado, cerrarAutorizadosPagados,
} from "../controlObra/pagosAutorizadosEnLaBase.js";
import { registrarPago, FORMAS_PAGO, estadoDe } from "../controlObra/pagos";

// EL PAGO DE UNA FACTURA SIN ORDEN DE COMPRA, ABIERTO DESDE LA LISTA DE
// ÓRDENES (Hernán, 10/12/2026: eligió «fila en Órdenes de compra»). La factura
// se cargó directo al control y no tiene orden: acá se le da el visto al pago
// y compras lo registra, sin ir a Proveedores. No se crea ninguna orden.

const c2 = v => Math.round((Number(v) || 0) * 100) / 100;
const hoy = () => new Date().toISOString().split("T")[0];
// Sin nota de crédito: pagar con un vale se hace en Proveedores, donde se ve cuál.
const FORMAS = FORMAS_PAGO.filter(f => f !== "nota de crédito");

/**
 * @param pago   la fila de la lista (pagoSinOrden): { facturaId, leadId, proveedor, obra }
 * @param users  el equipo: { id, role }
 */
export default function ModalPagoDeFactura({ pago, currentUser, puede, users = [], onCerrar, onCambio }) {
  const [datos, setDatos] = useState(undefined);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [pagando, setPagando] = useState(false);
  const [form, setForm] = useState({ monto: "", fecha: hoy(), forma: "transferencia", referencia: "", archivo: null });

  const apruebo = !!puede?.("compras.aprobar");
  const pagoYo = apruebo || !!puede?.("compras.gestionar");

  const cargar = useCallback(async () => { setDatos(await facturaParaAutorizar(pago.facturaId)); }, [pago.facturaId]);
  useEffect(() => { cargar(); }, [cargar]);

  const factura = datos?.factura || null;
  const pagadoYa = c2((datos?.pagos || []).reduce((t, p) => t + (Number(p.monto) || 0), 0));
  const cuenta = factura ? estadoDe(factura, pagadoYa) : null;
  const saldo = cuenta?.saldo || 0, enOficina = cuenta?.estado === "a_oficina";
  const res = datos ? autorizadosDeLaFactura({ filas: datos.filas, pagos: datos.pagos, enOficina }) : null;

  // Quién da el visto y quién paga: la misma regla que en la orden de compra.
  const director = users.find(u => u.role === "owner");
  const paraAprobar = users.find(u => u.role === "gerente")?.id || director?.id || null;
  const equipo = { aprueba: apruebo, paraAprobar, paraPagar: users.find(u => u.role === "assistant")?.id || paraAprobar, leadId: pago.leadId ?? null };

  const hecho = async r => {
    setOcupado(false);
    await cargar();
    if (r?.error) { setAviso(r.error); return false; }
    onCambio?.();
    return true;
  };
  const pedir = async p => { setOcupado(true); setAviso(""); return hecho(await pedirPagoAutorizado(factura, p, currentUser, equipo)); };
  const resolver = async (a, decision) => {
    const fila = (datos?.filas || []).find(f => f.id === a.id);
    if (!fila) return false;
    setOcupado(true); setAviso("");
    return hecho(await resolverPagoAutorizado(factura, fila, decision, currentUser, equipo));
  };

  const monto = c2(form.monto);
  // Más de lo que falta no se carga desde acá: eso se mira en Proveedores, con la cuenta entera a la vista.
  const deMas = monto > saldo + 0.005;
  const guardarPago = async () => {
    setOcupado(true); setAviso("");
    const r = await registrarPago(factura, form, currentUser);
    if (r.error) { setOcupado(false); setAviso(r.error); return; }
    // La tarea de «Pagar…» que se acaba de cumplir se cierra sola.
    if (!datos.sinTabla) await cerrarAutorizadosPagados(factura.id);
    setPagando(false);
    await hecho(null);
    if (r.aviso) setAviso(r.aviso);
  };

  return (
    <Modal maxWidth={520} enteraEnTelefono>
      <div className="pago-de-factura-sin-orden">
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.4, color: colors.muted }}>PAGO DE UNA FACTURA SIN ORDEN DE COMPRA</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>{pago.proveedor}</div>
            <div style={{ fontSize: 12, color: colors.inkSoft }}>
              {factura ? nombreDeLaFactura(factura) : ""}{Number(factura?.tr) > 0 ? ` · TR${Number(factura.tr)}` : ""}
              {pago.obra?.nombre ? ` · ${pago.obra.nombre}` : ""}
            </div>
          </div>
          <button aria-label="Cerrar" onClick={onCerrar}
            style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, padding: 2 }}><X size={18} /></button>
        </div>

        {datos === undefined ? (
          <div style={{ fontSize: 12.5, color: colors.muted, padding: "20px 0" }}>Cargando…</div>
        ) : !factura ? (
          <div style={{ fontSize: 12.5, color: colors.warning, padding: "12px 0" }}>Esta factura ya no está en el control de obra: alguien la anuló o la borró.</div>
        ) : (
          <>
            <div className="cuenta-de-la-factura" style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.5, marginBottom: 10 }}>
              Total {plata(factura.total)} · pagado {plata(pagadoYa)}
              {saldo > 0.005 ? <> · faltan <strong style={{ color: colors.ink }}>{plata(saldo)}</strong></> : enOficina ? ` · ${plata(cuenta.aOficina)} pasaron a Oficina, a «Cuentas por pagar»` : " · está pagada entera"}.
              {" "}Se cargó directo al control de obra: no tiene orden de compra. Lo de acá se ve también en Proveedores.
            </div>

            <PagosAutorizados res={res} saldo={saldo} apruebo={apruebo} puedePedir={pagoYo && saldo > 0.005}
              ocupado={ocupado} onPedir={pedir} onResolver={resolver} />

            {/* Se paga lo que tiene el visto: lo que todavía lo espera no se paga desde acá. */}
            {pagoYo && saldo > 0.005 && res?.porPagar > 0.005 && (
              pagando ? (
                <div className="registrar-el-pago" style={{ background: colors.bg, borderRadius: 8, padding: 8, marginTop: 8, display: "grid", gap: 6 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    <input className="monto-del-pago" type="number" step="0.01" autoFocus value={form.monto} placeholder={`Hasta ${plata(saldo)}`}
                      onChange={e => setForm(f => ({ ...f, monto: e.target.value }))} style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                    <input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))}
                      style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr", gap: 6 }}>
                    <select value={form.forma} onChange={e => setForm(f => ({ ...f, forma: e.target.value }))}
                      style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }}>
                      {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
                    </select>
                    <input value={form.referencia} onChange={e => setForm(f => ({ ...f, referencia: e.target.value }))}
                      placeholder="N° de cheque o comprobante" style={{ ...inputStyle, padding: "6px 8px", fontSize: 12 }} />
                  </div>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", fontSize: 11.5, color: form.archivo ? colors.ink : colors.inkSoft,
                    border: `1px dashed ${colors.border}`, borderRadius: 7, padding: "5px 9px", background: "#fff" }}>
                    <Paperclip size={12} /> {form.archivo ? form.archivo.name : "Adjuntar el comprobante: la transferencia o la foto del cheque (opcional)"}
                    <input type="file" accept="image/*,application/pdf" style={{ display: "none" }}
                      onChange={e => { const archivo = e.target.files?.[0] || null; e.target.value = ""; setForm(f => ({ ...f, archivo })); }} />
                  </label>
                  {deMas && (
                    <div style={{ fontSize: 11, color: colors.warning }}>
                      A esta factura le faltan {plata(saldo)}: desde acá no se paga más que eso. Si de verdad se pagó más, cargalo en Proveedores.
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 6 }}>
                    <Button variant="primary" size="sm" disabled={ocupado || !(monto > 0) || deMas} onClick={guardarPago}>Guardar pago</Button>
                    <Button variant="secondary" size="sm" onClick={() => setPagando(false)}>Cancelar</Button>
                  </div>
                </div>
              ) : (
                // Con un pago autorizado por pagar, el monto viene puesto: es lo que compras tiene que pagar.
                <Button variant="primary" size="sm" style={{ marginTop: 8 }}
                  onClick={() => { setPagando(true); setForm({ monto: String(res.porPagar), fecha: hoy(), forma: "transferencia", referencia: "", archivo: null }); }}>
                  Registrar el pago
                </Button>
              )
            )}
          </>
        )}

        {aviso && <div className="aviso-del-pago" style={{ fontSize: 11.5, color: colors.danger, marginTop: 8 }}>{aviso}</div>}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
          <Button variant="secondary" size="md" onClick={onCerrar}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  );
}
