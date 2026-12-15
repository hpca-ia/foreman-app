import { useEffect, useState, useCallback, useMemo } from "react";
import { Plus, Trash2, Pencil } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { fmt } from "./calculos";
import { CLASES_FONDO, FORMAS, nombreDeLaClase, cargarFondos, guardarFondo, borrarFondo, estadoDeCaja, porPlanilla,
  cargarPrestamos, cargarContrapartes } from "./fondos";
import { prestamosDelProyecto, cuentaDePrestamos, movimientosDePrestamos } from "./cuentasDePrestamos.js";
import PrestamosDeLaCaja from "./PrestamosDeLaCaja";
import PersonalDelProyecto from "./PersonalDelProyecto";
import { personalDelProyecto } from "../oficina/gastosYSueldos.js";
import { supabase } from "../../lib/supabase";
import { deudaDelProyecto } from "./deudaDeLaBase";
import { deudaPorProveedor, totalesDeLaDeuda } from "./deudaPorProveedor.js";

// La caja del proyecto: con qué plata se está haciendo la obra.
//
// Arriba el estado —cuánto entró, cuánto se gastó, cuánto queda—; abajo, corte
// por corte, para contestar "¿en qué momento nos quedamos cortos?". Y al final
// lo único que se carga a mano: los anticipos.
//
// Los gastos no se escriben acá a propósito. Son las facturas del control, y
// escribirlos de nuevo sería tener dos listas que se contradicen.

const VACIO = { clase: "anticipo", concepto: "", monto: "", fecha: "", forma_pago: "transferencia", documento: "" };

export default function PanelFondos({ obra, planillas = [], facturas = [], currentUser, puede }) {
  const [fondos, setFondos] = useState([]);
  // Los pagos a proveedores: son la plata que de verdad salió. Sin esto la
  // caja contaba las facturas, y una factura de veinte mil con un anticipo de
  // cinco pagado no sacó veinte mil de ningún lado.
  const [pagos, setPagos] = useState([]);
  const [sinTabla, setSinTabla] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  // Los préstamos con otro proyecto o con una persona (migración 211).
  const [prestamos, setPrestamos] = useState({ prestamos: [], devoluciones: [], sinTabla: false });
  const [contrapartes, setContrapartes] = useState({ proyectos: [], personas: [] });

  // La plata del proyecto la mueve quien registra facturas; el resto la mira.
  const puedeEditar = puede ? puede("facturas.registrar") : true;

  const cargar = useCallback(async () => {
    setCargando(true);
    const [{ fondos: f, sinTabla: falta }, pr] = await Promise.all([cargarFondos(obra.lead_id), cargarPrestamos(obra.lead_id)]);
    setFondos(f); setSinTabla(falta); setPrestamos(pr);
    if (!pr.sinTabla) {
      const ids = pr.prestamos.flatMap(p => [p.presta_lead_id, p.recibe_lead_id]);
      cargarContrapartes(ids).then(setContrapartes);
    }
    // LOS PAGOS SE PIDEN POR LAS FACTURAS DE ESTA PANTALLA, no por obra_id.
    //
    // Es el mismo conjunto, pero atado a lo que la pantalla de verdad está
    // sumando. Un pago cargado por un camino que no le puso `obra_id` —y los
    // hay— existía en Proveedores y no acá, y entonces las dos pantallas
    // decían cosas distintas sobre la misma plata sin ninguna manera de saber
    // cuál tenía razón.
    const ids = facturas.map(f => f.id).filter(Boolean);
    if (ids.length) {
      // `nota_credito_id` viene porque un pago hecho con un vale no movió plata:
      // la caja no lo cuenta como salida.
      const { data: ps } = await supabase.from("obra_pagos").select("factura_id,monto,fecha,nota_credito_id").in("factura_id", ids);
      setPagos(ps || []);
    } else setPagos([]);
    setCargando(false);
  }, [obra.lead_id, facturas]);
  useEffect(() => { cargar(); }, [cargar]);

  // Cada préstamo, visto desde este proyecto: quién es la otra punta, cuánto
  // se devolvió y cuánto falta.
  const vistos = useMemo(() => {
    const nombres = new Map(contrapartes.proyectos.map(p => [p.id, p.nombre]));
    return prestamosDelProyecto({ leadId: obra.lead_id, prestamos: prestamos.prestamos,
      devoluciones: prestamos.devoluciones, nombreDe: id => nombres.get(id) });
  }, [obra.lead_id, prestamos, contrapartes]);
  // LO QUE SE DEBE A LOS PROVEEDORES, de la base (migración 225): la misma
  // cuenta que Proveedores, con las órdenes compradas que todavía no tienen
  // factura. Sin la 225 queda la de antes, documento por documento.
  const [deuda, setDeuda] = useState(null);
  useEffect(() => {
    let vivo = true;
    deudaDelProyecto(obra.lead_id).then(r => {
      if (vivo) setDeuda(r.error ? null : totalesDeLaDeuda(deudaPorProveedor(r.filas)));
    }, () => { if (vivo) setDeuda(null); });
    return () => { vivo = false; };
  }, [obra.lead_id, facturas]);
  const caja = estadoDeCaja({ fondos, facturas, pagos, prestamos: cuentaDePrestamos(vistos), deuda });
  const desglose = caja.porPagarConFactura != null
    ? [caja.porPagarConFactura > 0.005 && `con factura $${fmt(caja.porPagarConFactura)}`, caja.porPagarSinFactura > 0.005 && `sin factura $${fmt(caja.porPagarSinFactura)}`].filter(Boolean).join(" · ")
    : "";
  // LOS SUELDOS DE LA OFICINA QUE SON DE ESTE PROYECTO, aparte de lo devuelto:
  // los dos salen de la caja, pero uno es trabajo y el otro es plata que vuelve.
  const personal = personalDelProyecto({ leadId: obra.lead_id, fondos, prestamos: prestamos.prestamos });
  const enPersonal = personal.reduce((t, x) => t + x.costo, 0);
  // El corte por planilla cuenta toda la plata que entró y salió, también la
  // de los préstamos.
  const cortes = porPlanilla({ planillas, facturas, fondos: [...fondos, ...movimientosDePrestamos(vistos)], pagos });

  async function guardar() {
    if (!form.concepto?.trim() && !form.monto) { setError("Falta el monto."); return; }
    setGuardando(true); setError("");
    const err = await guardarFondo({ ...form, lead_id: obra.lead_id, obra_id: obra.id }, currentUser);
    setGuardando(false);
    if (err) { setError(err); return; }
    setForm(null); cargar();
  }

  async function quitar(f) {
    if (!window.confirm(`¿Borrar "${f.concepto}" de $${fmt(Math.abs(f.monto))}?`)) return;
    const err = await borrarFondo(f.id);
    if (err) { setError(err); return; }
    cargar();
  }

  if (!obra.lead_id) {
    return (
      <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 14 }}>
        Esta obra no está colgada de ningún proyecto, y la caja es del proyecto. Enganchala primero desde Control de Obra.
      </div>
    );
  }
  if (sinTabla) {
    return (
      <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 14 }}>
        Falta correr la migración 068 en Supabase para usar la caja del proyecto.
      </div>
    );
  }

  const mini = { ...inputStyle, padding: "7px 9px", fontSize: 12.5 };
  const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };
  const celda = { padding: "8px 10px", fontSize: 12.5, borderTop: `1px solid ${colors.neutralSoft}` };

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10, marginBottom: 16 }}>
        <Tarjeta label="Recibido del cliente" valor={caja.entrado} />
        <Tarjeta label={caja.seLlevanPagos ? "Pagado" : "Gastado en obra"} valor={caja.gastado} color={colors.ink} />
        {enPersonal > 0.005 && <Tarjeta label="Sueldos de oficina" valor={enPersonal} color={colors.ink} />}
        {caja.salido - enPersonal > 0.005 && <Tarjeta label="Devuelto o traspasado" valor={caja.salido - enPersonal} color={colors.ink} />}
        {caja.prestamosEntra > 0.005 && <Tarjeta label="Entró por préstamos" valor={caja.prestamosEntra} />}
        {caja.prestamosSale > 0.005 && <Tarjeta label="Salió por préstamos" valor={caja.prestamosSale} color={colors.ink} />}
        <Tarjeta label="Queda en caja" valor={caja.saldo} color={caja.saldo < 0 ? colors.danger : colors.success} />
        {/* LA DEUDA, APARTE Y A LA VISTA.
            Lo facturado que todavía no se pagó no salió de la caja —por eso no
            mueve el saldo— pero existe y hay que verlo: es lo que va a salir.
            Mezclarlo con el saldo daba un número que no es el de ninguna
            cuenta, ni la del banco ni la de los proveedores. */}
        {caja.porPagar > 0 && (
          <Tarjeta label="Por pagar a proveedores" valor={caja.porPagar} color={colors.warning} nota={desglose} />
        )}
        {caja.aOficina > 0.005 && <Tarjeta label="Pasó a Oficina" valor={caja.aOficina} color={colors.inkSoft} />}
        {/* LOS PRÉSTAMOS, COMO LA DEUDA CON LOS PROVEEDORES: aparte y a la
            vista. Lo que el proyecto debe ya tiene dueño; lo que le deben
            todavía está en otra caja. */}
        {caja.debe > 0.005 && <Tarjeta label="Préstamos por devolver" valor={caja.debe} color={colors.warning} />}
        {caja.leDeben > 0.005 && <Tarjeta label="Le deben por préstamos" valor={caja.leDeben} color={colors.inkSoft} />}
        {/* EL VALE, DONDE SE VE LA PLATA. Es plata nuestra guardada en la casa
            del proveedor: no está en la caja y tampoco se perdió. Antes se
            restaba de la deuda, que es el único lugar donde no es. */}
        {caja.credito > 0.005 && (
          <Tarjeta label="Crédito a favor" valor={caja.credito} color={colors.success} />
        )}
      </div>

      {/* LO QUE QUEDA Y LO QUE YA TIENE DUEÑO.
          "Pagado" es lo que salió del banco —el anticipo incluido, porque
          salió— y lo que se debe todavía no salió: está en la caja y ya está
          comprometido. Con el saldo a secas delante se decide gastar plata
          que ya está gastada. */}
      {(caja.porPagar > 0.005 || caja.debe > 0.005 || caja.leDeben > 0.005) && (
        <div className="caja-libre" style={{ fontSize: 12, color: colors.inkSoft, background: colors.bg, border: `1px solid ${colors.border}`,
          borderRadius: colors.radiusMd, padding: "9px 12px", marginTop: -6, marginBottom: 12, lineHeight: 1.55 }}>
          {(caja.porPagar > 0.005 || caja.debe > 0.005) && <>
            De los <strong>${fmt(caja.saldo)}</strong> que quedan en caja,{" "}
            {caja.porPagar > 0.005 && <><strong style={{ color: colors.warning }}>${fmt(caja.porPagar)}</strong> ya
              están comprometidos con proveedores —{desglose ? `${desglose}, todavía sin pagar` : "facturas recibidas y todavía sin pagar"}—</>}
            {caja.porPagar > 0.005 && caja.debe > 0.005 && " y "}
            {caja.debe > 0.005 && <><strong style={{ color: colors.warning }}>${fmt(caja.debe)}</strong> son préstamos por devolver</>}.{" "}
          </>}
          Libre para comprometer:{" "}
          <strong style={{ color: caja.libre < 0 ? colors.danger : colors.success }}>${fmt(caja.libre)}</strong>.
          {caja.leDeben > 0.005 && <> Lo que le deben al proyecto por préstamos, <strong>${fmt(caja.leDeben)}</strong>, no se cuenta hasta que vuelva.</>}
          {caja.anticipado > 0.005 && <> Lo pagado incluye <strong>${fmt(caja.anticipado)}</strong> de anticipos: esa plata ya salió, aunque su factura no haya llegado.</>}
        </div>
      )}

      {caja.seLlevanPagos && (
        <div style={{ fontSize: 11, color: colors.muted, marginTop: -8, marginBottom: 12, lineHeight: 1.45 }}>
          La caja cuenta <strong>lo que salió</strong>, no lo facturado: una factura de la que se pagó un
          anticipo sacó el anticipo, y el resto es deuda. El costo documentado de la obra
          es <strong>${fmt(caja.facturado)}</strong>
          {caja.anticipado > 0.005 && <>, de los cuales <strong>${fmt(caja.anticipado)}</strong> son anticipos todavía sin factura</>}.
          {caja.aOficina > 0.005 && <> De eso, <strong>${fmt(caja.aOficina)}</strong> pasaron a Oficina: los paga HCARQ y no salen de esta caja.</>}
          {caja.credito > 0.005 && <> Las notas de crédito no son deuda ni gasto: son <strong>${fmt(caja.credito)}</strong> a favor, y se usan en una compra.</>}
        </div>
      )}

      {caja.saldo < 0 && (
        <div style={{ fontSize: 12, color: colors.danger, background: colors.dangerSoft || colors.warningSoft,
          border: `1px solid ${colors.danger}`, borderRadius: colors.radiusMd, padding: "9px 12px", marginBottom: 14 }}>
          Salieron ${fmt(-caja.saldo)} más de lo que entró. O falta registrar un anticipo recibido,
          o el proyecto se está financiando con plata de otro lado: si es un préstamo, anotalo en «Préstamos».
        </div>
      )}

      {/* Corte por corte: dónde se quedó corta la caja. */}
      {cortes.length > 0 && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden", marginBottom: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(130px,1.6fr) 1fr 1fr 1fr 1fr", gap: 8, padding: "8px 10px",
            background: colors.bg, fontSize: 9, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>
            <span>PLANILLA</span>
            <span style={{ textAlign: "right" }}>GASTO</span>
            <span style={{ textAlign: "right" }}>ACUMULADO</span>
            <span style={{ textAlign: "right" }}>RECIBIDO</span>
            <span style={{ textAlign: "right" }}>SALDO</span>
          </div>
          {cortes.map(c => (
            <div key={c.id} style={{ display: "grid", gridTemplateColumns: "minmax(130px,1.6fr) 1fr 1fr 1fr 1fr", gap: 8, ...celda }}>
              <span style={{ color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.nombre}</span>
              <span style={{ textAlign: "right" }}>${fmt(c.gasto)}</span>
              <span style={{ textAlign: "right", color: colors.muted }}>${fmt(c.acumulado)}</span>
              <span style={{ textAlign: "right", color: colors.muted }}>${fmt(c.recibido)}</span>
              <span style={{ textAlign: "right", fontWeight: 600, color: c.saldo < 0 ? colors.danger : colors.success }}>${fmt(c.saldo)}</span>
            </div>
          ))}
        </div>
      )}

      <PrestamosDeLaCaja leadId={obra.lead_id} vistos={vistos} proyectos={contrapartes.proyectos} personas={contrapartes.personas}
        puedeEditar={puedeEditar} currentUser={currentUser} onCambio={cargar} sinTabla={prestamos.sinTabla} />
      {prestamos.error && <div style={{ color: colors.danger, fontSize: 12, margin: "-10px 0 12px" }}>No se pudieron leer los préstamos: {prestamos.error}</div>}

      <PersonalDelProyecto meses={personal} />

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink }}>Lo que entró y salió de la caja</div>
        {puedeEditar && !form && (
          <Button variant="outline" size="sm" onClick={() => setForm({ ...VACIO, fecha: new Date().toISOString().slice(0, 10) })}>
            <Plus size={13} /> Anotar
          </Button>
        )}
      </div>
      <div style={{ fontSize: 10.5, color: colors.muted, marginBottom: 8, lineHeight: 1.5 }}>
        Los gastos no van acá: son las facturas del control de obra, y se restan solas. Acá va de dónde salió la plata.
        Los préstamos van arriba, en «Préstamos», para que quede a la vista lo que falta devolver.
      </div>

      {form && (
        <div style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 12, marginBottom: 12, display: "grid", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8 }}>
            <div>
              <label style={lbl}>QUÉ ES</label>
              <select value={form.clase} onChange={e => setForm(f => ({ ...f, clase: e.target.value }))} style={mini}>
                {CLASES_FONDO.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>FECHA</label>
              <input type="date" value={form.fecha || ""} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))} style={mini} />
            </div>
            <div>
              <label style={lbl}>MONTO (US$)</label>
              <input type="number" step="0.01" min="0" value={form.monto} onChange={e => setForm(f => ({ ...f, monto: e.target.value }))}
                placeholder="Siempre en positivo" style={mini} />
            </div>
            <div>
              <label style={lbl}>CÓMO</label>
              <select value={form.forma_pago || ""} onChange={e => setForm(f => ({ ...f, forma_pago: e.target.value }))} style={mini}>
                {FORMAS.map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 8 }}>
            <div>
              <label style={lbl}>CONCEPTO</label>
              <input value={form.concepto} onChange={e => setForm(f => ({ ...f, concepto: e.target.value }))}
                placeholder="Ej: anticipo 30% contrato" style={mini} />
            </div>
            <div>
              <label style={lbl}>COMPROBANTE</label>
              <input value={form.documento || ""} onChange={e => setForm(f => ({ ...f, documento: e.target.value }))}
                placeholder="N° de cheque o transferencia" style={mini} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="primary" size="sm" onClick={guardar} disabled={guardando}>Guardar</Button>
            <Button variant="outline" size="sm" onClick={() => { setForm(null); setError(""); }}>Cancelar</Button>
          </div>
        </div>
      )}

      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}

      {cargando ? (
        <div style={{ color: colors.muted, fontSize: 12.5, padding: "20px 0", textAlign: "center" }}>Cargando…</div>
      ) : !fondos.length ? (
        <div style={{ color: colors.muted, fontSize: 12.5, padding: "26px 14px", textAlign: "center",
          background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          Todavía no se anotó ningún anticipo. Sin eso, el saldo de caja es todo lo gastado en negativo.
        </div>
      ) : (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
          {fondos.map(f => {
            const entra = Number(f.monto) > 0;
            return (
              <div key={f.id} style={{ display: "grid", gridTemplateColumns: "minmax(140px,2fr) minmax(90px,1fr) 110px auto", gap: 8, alignItems: "center", ...celda }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ color: colors.ink, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {f.concepto}
                  </div>
                  <div style={{ fontSize: 10.5, color: colors.muted }}>
                    {nombreDeLaClase(f.clase)}{f.documento ? ` · ${f.documento}` : ""}{f.creado_nombre ? ` · ${f.creado_nombre}` : ""}
                  </div>
                </div>
                <span style={{ fontSize: 11.5, color: colors.muted }}>{f.fecha}</span>
                <span style={{ textAlign: "right", fontWeight: 700, color: entra ? colors.success : colors.danger }}>
                  {entra ? "+" : "−"}${fmt(Math.abs(f.monto))}
                </span>
                <span style={{ display: "flex", gap: 4 }}>
                  {/* Lo que anotó un pago de Oficina se corrige allá, anulándolo. */}
                  {f.oficina_pago_id ? <span style={{ fontSize: 10.5, color: colors.muted }}>Se anotó solo</span> : puedeEditar && (
                    <>
                      <button onClick={() => setForm({ ...f, monto: Math.abs(f.monto) })} title="Corregir"
                        style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 2 }}>
                        <Pencil size={12} />
                      </button>
                      <button onClick={() => quitar(f)} title="Borrar"
                        style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 2 }}>
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Tarjeta({ label, valor, color, nota = "" }) {
  return (
    <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "10px 12px" }}>
      <div style={{ fontSize: 9.5, color: colors.muted, fontWeight: 700, letterSpacing: 0.4 }}>{label.toUpperCase()}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color: color || colors.ink, marginTop: 2 }}>${fmt(valor)}</div>
      {nota && <div className="nota-de-la-tarjeta" style={{ fontSize: 10.5, color: colors.inkSoft, marginTop: 2 }}>{nota}</div>}
    </div>
  );
}
