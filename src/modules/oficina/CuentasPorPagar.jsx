import { useMemo, useRef, useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "../controlObra/calculos";
import { Confirmar } from "../controlObra/PiezasDelPrestamo";
import { leerDocumentoDeCompra } from "../compras/leerProforma";
import { anularPago, alAprobar, alPedir, avisar, borrarDeuda, borrarGasto, devolverDeuda, guardarDeuda, guardarGasto, subirPapel } from "./oficina";
import { origenParaOtroMonto } from "./repartoDeOficina.js";
import { apruebaOficina, gruposDeGastos } from "./gastosYSueldos.js";
import {
  VER_POR, comoQuedaLaDeuda, conceptoDelAbono, deudasConSaldo, elProyectoDeForeman, juntarDeudas, loQueCompletaLaDeuda, problemaDelAbono,
  problemaParaAprobarElAbono, totalDeLasDeudas,
} from "./deudasDeOficina.js";
import { mini, lbl, tabla, columnas, enlace, Titulo, useEscribir, useSeGuardaSolo, DeDondeSePaga, textoDelOrigen, BotonDeArchivo, VerPapel } from "./piezasDeOficina";
import { FilaDeGasto } from "./GastosDeOficina";
import { PagosHechos } from "./PagarDeOficina";
import TraerDeUnProyecto from "./TraerDeUnProyecto";

// CUENTAS POR PAGAR: lo que quedó debiéndose de proyectos que ya cerraron.
//
// Hernán, 14/12/2026: «pagos pendientes de proyectos antiguos que se quedan
// rezagados o a crédito… ingresados manualmente o trasladados de proyectos activos
// ya cerrando. Son gastos que poco a poco se van pagando».
//
// Las asume HCARQ. Cada abono hace el camino de un gasto de la oficina: se pide,
// el Director lo aprueba y dice de dónde se paga, y se marca pagado.

const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function CuentasPorPagar({ datos, cuentas, nombreDe, currentUser, onCambio, hoy }) {
  const [abierta, setAbierta] = useState(null);       // el id de la deuda que se está llenando, o "nueva"
  const [trayendo, setTrayendo] = useState(false);
  const [viendo, setViendo] = useState(null);
  const [abono, setAbono] = useState(null);           // { deuda, id }: el abono que se está llenando; sin id, uno nuevo
  const [pagando, setPagando] = useState(null);
  const [por, setPor] = useState("acreedor");
  const [ver, setVer] = useState({});
  const { error, setError, guardando, escribir } = useEscribir(onCambio);
  const aprueba = apruebaOficina(currentUser);

  const vistas = useMemo(() => deudasConSaldo({ deudas: datos.deudas, gastos: datos.gastos, nombreDe, hoy }), [datos.deudas, datos.gastos, nombreDe, hoy]);
  const total = totalDeLasDeudas(vistas);
  const de = estado => vistas.filter(d => d.estado === estado);
  const abonos = useMemo(() => gruposDeGastos(datos.gastos.filter(g => g.deuda_id != null)), [datos.gastos]);
  const acreedores = useMemo(() => [...new Set([...datos.deudas.map(d => d.acreedor), ...datos.gastos.map(g => g.proveedor)].filter(Boolean))], [datos.deudas, datos.gastos]);
  const proyectos = useMemo(() => [...new Set([...datos.deudas.map(d => d.proyecto), ...datos.nombres.map(p => p.nombre)].filter(Boolean))], [datos.deudas, datos.nombres]);

  const abrir = campos => { setError(""); setAbierta(null); setTrayendo(false); setAbono(null); setPagando(null); campos(); };
  const cerrarYTraer = cerrar => async () => { cerrar(); await onCambio?.(); };
  const mover = (gasto, campos, aviso) => escribir(() => guardarGasto(gasto.id, campos, currentUser), () => { setAbono(null); if (aviso) avisar("gasto", gasto.id); });
  const comun = { currentUser, aprueba, cuentas, proyectos: datos.proyectos, nombreDe, guardando, mover, onCambio };

  const formularioDe = deuda => (
    <FormularioDeDeuda key={deuda?.id || "nueva"} deuda={deuda} acreedores={acreedores} proyectos={proyectos} nombres={datos.nombres} currentUser={currentUser} guardando={guardando}
      onCambio={onCambio} onCerrar={cerrarYTraer(() => setAbierta(null))} />
  );
  const enFila = (d, agrupada) => (
    <div key={d.id}>
      {abierta === d.id ? formularioDe(d) : (
        <FilaDeDeuda deuda={d} por={agrupada ? por : null} {...comun} viendo={viendo === d.id} abonando={!!abono && !abono.id && abono.deuda === d.id}
          pagos={datos.pagos.filter(p => d.abonos.some(a => Number(a.id) === Number(p.gasto_id)))}
          onVer={() => setViendo(v => (v === d.id ? null : d.id))}
          onAbonar={() => abrir(() => setAbono({ deuda: d.id }))} onNoAbonar={cerrarYTraer(() => setAbono(null))}
          onCorregir={() => abrir(() => setAbierta(d.id))}
          onAnular={() => escribir(() => guardarDeuda(d.id, { anulada_at: new Date().toISOString(), anulada_por: currentUser?.id ?? null, anulada_nombre: currentUser?.name || null }, currentUser))}
          onBorrar={() => escribir(() => borrarDeuda(d.id))}
          onDevolver={() => escribir(() => devolverDeuda(d, currentUser))}
          onAnularPago={id => escribir(() => anularPago(id, currentUser))} />
      )}
    </div>
  );
  const enAbono = g => {
    const deuda = vistas.find(d => Number(d.id) === Number(g.deuda_id));
    return abono?.id === g.id && deuda ? (
      <FormularioDeAbono key={g.id} deuda={deuda} abono={g} {...comun} onCerrar={cerrarYTraer(() => setAbono(null))} />
    ) : (
      <FilaDeGasto key={g.id} gasto={g} {...comun} hoy={hoy} pagos={[]} pagando={pagando === g.id} extra={comoQuedaLaDeuda(deuda, g)}
        onAbrir={() => abrir(() => setAbono({ deuda: g.deuda_id, id: g.id }))}
        onPagar={() => abrir(() => setPagando(g.id))} onPagado={cerrarYTraer(() => setPagando(null))} onNoPagar={() => setPagando(null)}
        onBorrar={() => escribir(() => borrarGasto(g.id))} />
    );
  };
  const lista = (items, fila) => <div style={tabla}>{items.map((x, i) => <div key={x.id} style={{ borderTop: i ? `1px solid ${colors.border}` : "none" }}>{fila(x)}</div>)}</div>;
  const grupo = (titulo, items, fila) => items.length > 0 && <div style={{ marginBottom: 16 }}><Titulo texto={`${titulo} (${items.length})`} />{lista(items, fila)}</div>;
  const plegado = (clave, titulo, items) => items.length > 0 && (
    <div style={{ marginBottom: 10 }}>
      <button type="button" onClick={() => setVer(v => ({ ...v, [clave]: !v[clave] }))} style={enlace}>{ver[clave] ? `Esconder ${titulo}` : `Ver ${titulo} (${items.length})`}</button>
      {ver[clave] && lista(items, d => enFila(d, false))}
    </div>
  );
  const grupos = juntarDeudas(de("debe"), por);

  return (
    <div className="cuentas-por-pagar">
      <Titulo texto="Cuentas por pagar" boton={abierta === "nueva" ? null : "Nueva deuda"} onClick={() => abrir(() => setAbierta("nueva"))}>
        {!trayendo && <Button variant="outline" size="sm" onClick={() => abrir(() => setTrayendo(true))}><ArrowLeftRight size={13} /> Traer de un proyecto</Button>}
      </Titulo>
      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}
      {abierta === "nueva" && <div style={{ ...tabla, marginBottom: 16 }}>{formularioDe(null)}</div>}
      {trayendo && <TraerDeUnProyecto proyectos={datos.proyectos} currentUser={currentUser} onListo={cerrarYTraer(() => setTrayendo(false))} onCerrar={() => setTrayendo(false)} />}

      {total.cuantas > 0 && (
        <div className="por-pagar-resumen" style={{ display: "flex", gap: 22, flexWrap: "wrap", background: colors.bg, borderRadius: colors.radiusMd, padding: "11px 14px", marginBottom: 14 }}>
          <Dato titulo="SE DEBE" valor={total.saldo} color={colors.danger} />
          {total.vencido > 0.005 && <Dato titulo="YA VENCIDO" valor={total.vencido} color={colors.warning} />}
          {total.enCamino > 0.005 && <Dato titulo="ABONOS SIN PAGAR TODAVÍA" valor={total.enCamino} />}
        </div>
      )}
      {!vistas.length && abierta !== "nueva" && !trayendo && (
        <div style={{ fontSize: 12, color: colors.muted, padding: "4px 0 14px", lineHeight: 1.5 }}>
          Acá va lo que quedó debiéndose de proyectos que ya cerraron. «Nueva deuda» es para los antiguos, que no están en FOREMAN; «Traer de un proyecto», para uno que está cerrando.
        </div>
      )}

      {grupo("Abonos por aprobar", abonos.porAprobar, enAbono)}
      {grupo("Abonos por pagar", abonos.porPagar, enAbono)}
      {grupo("Abonos sin pedir", abonos.sinPedir, enAbono)}
      {grupo("Sin terminar de llenar", de("incompleta"), d => enFila(d, false))}

      {grupos.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 8, fontSize: 11.5, color: colors.muted }}>
            Juntar por
            {VER_POR.map(([id, texto]) => (
              <button key={id} type="button" aria-pressed={por === id} onClick={() => setPor(id)}
                style={{ border: `1px solid ${por === id ? colors.brand : colors.border}`, background: por === id ? colors.brand : colors.surface, color: por === id ? "#fff" : colors.inkSoft,
                  borderRadius: 14, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>{texto}</button>
            ))}
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {grupos.map(g => (
              <div key={g.clave} className="grupo-de-deudas" style={tabla}>
                {g.deudas.length > 1 && (
                  <div style={{ display: "flex", gap: 10, padding: "9px 12px", background: colors.bg, fontSize: 13, fontWeight: 700, color: colors.ink }}>
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{g.nombre}</span><span>${fmt(g.saldo)}</span>
                  </div>
                )}
                {g.deudas.map((d, i) => <div key={d.id} style={{ borderTop: i || g.deudas.length > 1 ? `1px solid ${colors.border}` : "none" }}>{enFila(d, g.deudas.length > 1)}</div>)}
              </div>
            ))}
          </div>
        </div>
      )}
      {plegado("saldadas", "las saldadas", de("saldada"))}
      {plegado("anuladas", "las que se sacaron", de("anulada"))}
    </div>
  );
}

function Dato({ titulo, valor, color }) {
  return (
    <div>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>{titulo}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: color || colors.ink }}>${fmt(valor)}</div>
    </div>
  );
}

// ── UNA DEUDA ───────────────────────────────────────────────────────────────

/** @param por  si va adentro de un grupo, por qué se juntó: eso ya lo dice el título y no se repite */
function FilaDeDeuda({ deuda: d, por, viendo, abonando, pagos, aprueba, cuentas, proyectos, nombreDe, currentUser, guardando, mover, onCambio, onVer, onAbonar, onNoAbonar, onCorregir,
  onAnular, onBorrar, onDevolver, onAnularPago }) {
  const [preguntando, setPreguntando] = useState(null);      // "anular" | "borrar" | "devolver"
  const vino = !!d.factura_id;
  const partes = [por !== "acreedor" && d.acreedor, por !== "proyecto" && d.proyectoTexto, d.concepto].filter(Boolean);
  // Adentro de un proveedor lo que distingue una deuda de otra es qué es; suelta, a quién se le debe.
  const titulo = (por === "acreedor" ? d.concepto || d.proyectoTexto : partes[0]) || "Sin nombre todavía";
  const detalle = [...partes.filter(x => x !== titulo), d.numero && `N° ${d.numero}`, d.fecha && `desde el ${dia(d.fecha)}`].filter(Boolean).join(" · ");
  const viva = d.estado === "debe" || d.estado === "incompleta";
  const si = hacer => async () => { if (await hacer()) setPreguntando(null); };
  const abonoDe = p => d.abonos.find(a => Number(a.id) === Number(p.gasto_id));

  return (
    <div className="oficina-deuda" data-deuda={d.id} style={{ padding: "11px 12px", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere" }}>{titulo}</div>
          {detalle && <div style={{ fontSize: 11, color: colors.muted, lineHeight: 1.45, overflowWrap: "anywhere" }}>{detalle}</div>}
          {d.vence && d.estado === "debe" && <div style={{ fontSize: 11, color: d.vencida ? colors.danger : colors.muted, fontWeight: d.vencida ? 600 : 400 }}>{d.vencida ? "Venció" : "Vence"} el {dia(d.vence)}</div>}
        </div>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: d.estado === "anulada" ? colors.muted : colors.ink }}>
            {!(d.monto > 0) ? "Falta cuánto se debe" : d.estado === "saldada" ? "Saldada" : `$${fmt(d.saldo)}`}
          </div>
          {d.estado === "saldada" ? <div style={{ fontSize: 11, color: colors.muted }}>eran ${fmt(d.monto)}</div>
            : d.pagado > 0.005 && <div style={{ fontSize: 11, color: colors.muted }}>de ${fmt(d.monto)} · pagados ${fmt(d.pagado)}</div>}
          {d.enCamino > 0.005 && <div style={{ fontSize: 11, color: colors.warning }}>hay ${fmt(d.enCamino)} en un abono sin pagar</div>}
        </div>
      </div>

      {abonando ? (
        <FormularioDeAbono deuda={d} abono={null} {...{ aprueba, cuentas, proyectos, currentUser, guardando, mover, onCambio }} onCerrar={onNoAbonar} />
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center" }}>
          {d.estado === "debe" && d.libre > 0.005 && <Button size="sm" onClick={onAbonar} disabled={guardando}>Abonar</Button>}
          {d.estado === "incompleta" && <Button variant="outline" size="sm" onClick={onCorregir}>Completar</Button>}
          <button type="button" onClick={onVer} style={enlace}>{viendo ? "Esconder" : pagos.length ? `Ver los abonos (${pagos.filter(p => !p.anulado_at).length})` : "Ver"}</button>
        </div>
      )}

      {viendo && (
        <div className="detalle-de-la-deuda" style={{ display: "grid", gap: 8 }}>
          {(d.nota || d.ruc || d.papeles?.length > 0 || vino || d.anulada_at) && (
            <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 }}>
              {d.nota && <div>{d.nota}</div>}
              {d.ruc && <div>RUC {d.ruc}</div>}
              {vino && <div>Pasó de {d.proyectoTexto || "un proyecto"} el {dia(d.created_at)}{d.creado_nombre ? ` · ${d.creado_nombre}` : ""}</div>}
              {d.anulada_at && <div>{d.anulada_nota || "Se anuló"} el {dia(d.anulada_at)}{d.anulada_nombre ? ` · ${d.anulada_nombre}` : ""}</div>}
              {d.papeles?.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: "0 12px" }}>{d.papeles.map(p => <VerPapel key={p.ruta} {...p} />)}</div>}
            </div>
          )}
          <PagosHechos pagos={pagos} guardando={guardando} onAnular={onAnularPago}
            detalle={p => (p.anulado_at ? "Abono anulado" : `Salió de ${textoDelOrigen(abonoDe(p)?.origen, { nombreDe, cuentas }) || "la oficina"}`)} />
          {!pagos.length && <div style={{ fontSize: 11.5, color: colors.muted }}>Todavía no tiene ningún abono pagado.</div>}
          {d.estado !== "anulada" && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 14px" }}>
              <button type="button" onClick={onCorregir} style={enlace}>Corregir</button>
              {viva && vino && <button type="button" onClick={() => setPreguntando("devolver")} style={{ ...enlace, color: colors.muted }}>Devolver al proyecto</button>}
              {viva && !vino && <button type="button" onClick={() => setPreguntando(d.estado === "incompleta" && !d.abonos.length ? "borrar" : "anular")} style={{ ...enlace, color: colors.muted }}>
                {d.estado === "incompleta" && !d.abonos.length ? "Borrar" : "Anular"}</button>}
            </div>
          )}
        </div>
      )}
      {preguntando === "borrar" && <Confirmar texto="¿Borrar esta deuda?" ocupado={guardando} onSi={si(onBorrar)} onNo={() => setPreguntando(null)} />}
      {preguntando === "anular" && <Confirmar texto={`¿Anular esta deuda con ${d.acreedor || "este proveedor"}? Deja de sumar, y queda en «las que se sacaron».`} si="Sí, anular" ocupado={guardando} onSi={si(onAnular)} onNo={() => setPreguntando(null)} />}
      {preguntando === "devolver" && <Confirmar texto={`¿Devolverla a ${d.proyectoTexto || "su proyecto"}? El proyecto vuelve a deber $${fmt(d.traido || d.monto)} y sale de acá.`} si="Sí, devolver" ocupado={guardando} onSi={si(onDevolver)} onNo={() => setPreguntando(null)} />}
    </div>
  );
}

// ── LLENAR UNA DEUDA ────────────────────────────────────────────────────────

const CAMPOS = ["acreedor", "ruc", "proyecto", "concepto", "numero", "fecha", "vence", "nota"];
const alFormulario = d => ({ ...Object.fromEntries(CAMPOS.map(k => [k, d?.[k] || ""])), monto: d?.monto > 0 ? String(Number(d.monto)) : "", papeles: d?.papeles || [] });
const aNumero = v => (Number(v) > 0 ? Math.round(Number(v) * 100) / 100 : null);
/** Lo escrito, como lo quiere la base: vacío es nada, menos el acreedor, que siempre es un texto. */
const paraLaBase = campos => Object.fromEntries(Object.entries(campos).map(([k, v]) => [k,
  k === "monto" ? aNumero(v) : typeof v !== "string" ? v : k === "acreedor" ? v.trim() : v.trim() || null]));

function FormularioDeDeuda({ deuda, acreedores, proyectos, nombres, currentUser, guardando, onCerrar, onCambio }) {
  const [form, setForm] = useState(() => alFormulario(deuda));
  const actual = useRef(form);
  const id = useRef(deuda?.id || null);
  const [leyendo, setLeyendo] = useState("");
  const [delPapel, setDelPapel] = useState(null);
  const [falta, setFalta] = useState("");
  const vino = !!deuda?.factura_id;
  const { anotar, soltar, error } = useSeGuardaSolo(async campos => {
    const r = await guardarDeuda(id.current, paraLaBase(campos), currentUser);
    if (r.id) id.current = r.id;
    return r;
  }, onCambio);
  const pon = campos => {
    setFalta("");
    actual.current = { ...actual.current, ...campos };
    setForm(actual.current);
    // Si el proyecto escrito es uno de FOREMAN, queda atado a él y no solo a su nombre.
    anotar("proyecto" in campos && !vino ? { ...campos, lead_id: elProyectoDeForeman(campos.proyecto, nombres) } : campos);
  };
  const campo = k => ({ value: form[k], onChange: e => pon({ [k]: e.target.value }), onBlur: soltar, style: mini });

  async function subir(archivo) {
    setLeyendo("Subiendo…"); setFalta("");
    const papel = await subirPapel("deudas", archivo);
    if (papel.error) { setLeyendo(""); setFalta(papel.error); return; }
    pon({ papeles: [...actual.current.papeles, papel] });
    soltar();
    setLeyendo("NOVA está leyendo el papel…");
    const leido = await leerDocumentoDeCompra(archivo).catch(() => ({ error: "NOVA no pudo leerlo." }));
    setLeyendo(leido.error ? "El papel quedó guardado. NOVA no pudo leerlo: completá los datos a mano." : "");
    if (leido.error) return;
    pon(loQueCompletaLaDeuda(actual.current, leido)); soltar();
    setDelPapel(aNumero(leido.monto));
  }

  return (
    <div className="oficina-deuda-form" style={{ padding: 12, display: "grid", gap: 10, background: colors.bg }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center" }}>
        <BotonDeArchivo texto="Subir la factura" onArchivo={subir} ocupado={/^(Subiendo|NOVA está)/.test(leyendo)} />
        {form.papeles.map(p => <VerPapel key={p.ruta} {...p} onQuitar={() => { pon({ papeles: actual.current.papeles.filter(x => x.ruta !== p.ruta) }); soltar(); }} />)}
        <span style={{ fontSize: 11.5, color: colors.muted }}>{leyendo || (form.papeles.length ? "" : "Si la tenés. NOVA la lee y llena lo que esté en blanco.")}</span>
      </div>
      <div style={columnas(180)}>
        <div>
          <label style={lbl}>A QUIÉN SE LE DEBE</label>
          <input aria-label="A quién se le debe" list="oficina-acreedores" {...campo("acreedor")} />
          <datalist id="oficina-acreedores">{acreedores.map(c => <option key={c} value={c} />)}</datalist>
        </div>
        <div>
          <label style={lbl}>CUÁNTO SE DEBE HOY (US$)</label>
          <input aria-label="Cuánto se debe" type="number" inputMode="decimal" step="0.01" min="0" placeholder="Lo que falta pagar" {...campo("monto")} />
          {delPapel > 0 && aNumero(form.monto) == null && (
            <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 3 }}>El papel dice ${fmt(delPapel)}.{" "}
              <button type="button" onClick={() => { pon({ monto: String(delPapel) }); soltar(); }} style={{ ...enlace, padding: 0, fontSize: 11.5 }}>Se debe todo</button></div>
          )}
        </div>
        {!vino && (
          <div>
            <label style={lbl}>DE QUÉ PROYECTO QUEDÓ</label>
            <input aria-label="De qué proyecto quedó" list="oficina-de-que-proyecto" placeholder="Aunque no esté en FOREMAN" {...campo("proyecto")} />
            <datalist id="oficina-de-que-proyecto">{proyectos.map(c => <option key={c} value={c} />)}</datalist>
          </div>
        )}
      </div>
      <div style={columnas(140)}>
        <div><label style={lbl}>QUÉ ES</label><input aria-label="Qué se debe" placeholder="Ej: carpintería, saldo" {...campo("concepto")} /></div>
        <div><label style={lbl}>SE DEBE DESDE</label><input aria-label="Desde cuándo se debe" type="date" {...campo("fecha")} /></div>
        <div><label style={lbl}>VENCE (OPCIONAL)</label><input aria-label="Cuándo vence" type="date" {...campo("vence")} /></div>
        <div><label style={lbl}>N° DE FACTURA</label><input aria-label="Número de factura de la deuda" {...campo("numero")} /></div>
        <div><label style={lbl}>RUC</label><input aria-label="RUC del acreedor" inputMode="numeric" {...campo("ruc")} /></div>
      </div>
      <div><label style={lbl}>NOTA (OPCIONAL)</label><input aria-label="Nota de la deuda" placeholder="Ej: quedamos en pagarle $200 por mes" {...campo("nota")} /></div>
      {(falta || error) && <div style={{ fontSize: 12, color: colors.danger }}>{falta || error}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <Button size="sm" onClick={async () => { if (!(await soltar())) onCerrar(); }} disabled={guardando}>Listo</Button>
        <span style={{ fontSize: 11, color: colors.muted }}>Se guarda solo.</span>
      </div>
    </div>
  );
}

// ── ABONAR ──────────────────────────────────────────────────────────────────

/** @param abono  el que se está corrigiendo, o null si es uno nuevo */
function FormularioDeAbono({ deuda, abono, aprueba, cuentas, proyectos, currentUser, guardando, mover, onCerrar, onCambio }) {
  const [form, setForm] = useState(() => ({ monto: abono?.monto > 0 ? String(Number(abono.monto)) : "", nota: abono?.nota || "", origen: abono?.origen || [] }));
  const actual = useRef(form);
  const id = useRef(abono?.id || null);
  const [falta, setFalta] = useState("");
  // Lo que este mismo abono ya tenía pedido no se cuenta otra vez.
  const suyo = ["pedido", "aprobado"].includes(abono?.estado) ? Number(abono.monto) || 0 : 0;
  const hasta = Math.round((deuda.libre + suyo) * 100) / 100;
  const { anotar, soltar, error } = useSeGuardaSolo(async campos => {
    const r = await guardarGasto(id.current, { ...paraLaBase(campos), ...(id.current ? {} : { deuda_id: deuda.id, concepto: conceptoDelAbono(deuda) }) }, currentUser);
    if (r.id) id.current = r.id;
    return r;
  }, onCambio);
  const pon = campos => {
    setFalta("");
    if ("monto" in campos && actual.current.origen.length) campos = { ...campos, origen: origenParaOtroMonto(actual.current.origen, campos.monto) };
    actual.current = { ...actual.current, ...campos };
    setForm(actual.current); anotar(campos);
  };
  async function seguir() {
    const f = actual.current;
    const mal = aprueba ? problemaParaAprobarElAbono(deuda, f, f.origen, suyo) : problemaDelAbono(deuda, f.monto, suyo);
    if (mal) { setFalta(mal); return; }
    if (await soltar()) return;
    mover({ id: id.current }, { devuelto_nota: null, ...alPedir(currentUser), ...(aprueba ? alAprobar(currentUser) : {}) }, true);
  }
  const todo = hasta > 0.005 && aNumero(form.monto) !== hasta;

  return (
    <div className="oficina-abono-form" style={{ padding: 12, display: "grid", gap: 10, background: colors.bg, borderRadius: colors.radiusMd }}>
      <div style={{ ...columnas(190), alignItems: "start" }}>
        <div>
          <label style={lbl}>CUÁNTO SE ABONA (US$)</label>
          <input aria-label="Cuánto se abona" type="number" inputMode="decimal" step="0.01" min="0" autoFocus value={form.monto} onChange={e => pon({ monto: e.target.value })} onBlur={soltar} style={mini} />
          {todo && <button type="button" onClick={() => { pon({ monto: String(hasta) }); soltar(); }} style={{ ...enlace, fontSize: 11.5, padding: "3px 0 0" }}>Todo lo que falta: ${fmt(hasta)}</button>}
        </div>
        {aprueba && (
          <div>
            <label style={lbl}>DE DÓNDE SE PAGA</label>
            <DeDondeSePaga monto={form.monto} origen={form.origen} cuentas={cuentas} proyectos={proyectos} onCambio={o => { pon({ origen: o }); soltar(); }} />
          </div>
        )}
        <div><label style={lbl}>NOTA (OPCIONAL)</label><input aria-label="Nota del abono" value={form.nota} onChange={e => pon({ nota: e.target.value })} onBlur={soltar} style={mini} /></div>
      </div>
      {(falta || error) && <div style={{ fontSize: 12, color: colors.danger }}>{falta || error}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {(aprueba || abono?.estado !== "pedido") && <Button size="sm" onClick={seguir} disabled={guardando}>{aprueba ? "Aprobar" : "Pedir aprobación"}</Button>}
        <Button variant="outline" size="sm" onClick={async () => { if (!(await soltar())) onCerrar(); }} disabled={guardando}>Cerrar</Button>
        <span style={{ fontSize: 11, color: colors.muted }}>{aprueba ? "Aprobado, queda por pagar." : "Se guarda solo."}</span>
      </div>
    </div>
  );
}
