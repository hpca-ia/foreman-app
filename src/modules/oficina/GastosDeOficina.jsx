import { useMemo, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "../controlObra/calculos";
import { Confirmar } from "../controlObra/PiezasDelPrestamo";
import { leerDocumentoDeCompra } from "../compras/leerProforma";
import { guardarGasto, borrarGasto, subirPapel, anularPago, avisar, alPedir, alAprobar } from "./oficina";
import { origenParaOtroMonto } from "./repartoDeOficina.js";
import {
  CATEGORIAS, ESTADOS_GASTO, apruebaOficina, gruposDeGastos, problemaDelGasto, problemaParaAprobar, loQueCompletaElPapel, conceptoDelGasto,
} from "./gastosYSueldos.js";
import { mini, lbl, tabla, columnas, enlace, icono, Estado, Titulo, Aviso, useEscribir, useSeGuardaSolo, DeDondeSePaga, textoDelOrigen, BotonDeArchivo, VerPapel } from "./piezasDeOficina";
import PagarDeOficina, { PagosHechos } from "./PagarDeOficina";

// LOS GASTOS GENERALES: el arriendo, la luz, el contador.
//
// El camino: se pide, el Director lo aprueba y dice de dónde se paga, y se paga.
// El costo es siempre de la oficina: si lo paga un proyecto, queda un préstamo de
// ese proyecto a la cuenta central. No tiene nada que ver con Órdenes de compra.

export default function GastosDeOficina({ datos, cuentas, nombreDe, currentUser, onCambio, hoy }) {
  const [abierto, setAbierto] = useState(null);        // el id del que se está llenando, o "nuevo"
  const [pagando, setPagando] = useState(null);
  const [ver, setVer] = useState({});
  const { error, setError, guardando, escribir } = useEscribir(onCambio);
  const aprueba = apruebaOficina(currentUser);
  const g = useMemo(() => gruposDeGastos(datos.gastos), [datos.gastos]);
  const proveedores = useMemo(() => [...new Set(datos.gastos.map(x => x.proveedor).filter(Boolean))], [datos.gastos]);
  const categorias = useMemo(() => [...new Set([...CATEGORIAS, ...datos.gastos.map(x => x.categoria).filter(Boolean)])], [datos.gastos]);

  const mover = (gasto, campos, aviso) => escribir(() => guardarGasto(gasto.id, campos, currentUser), () => { setAbierto(null); if (aviso) avisar("gasto", gasto.id); });

  const comun = { currentUser, aprueba, cuentas, proyectos: datos.proyectos, nombreDe, guardando, mover, onCambio };
  const enFila = gasto => (abierto === gasto.id ? (
    <FormularioDeGasto key={gasto.id} gasto={gasto} {...comun} categorias={categorias} proveedores={proveedores}
      onCerrar={async () => { setAbierto(null); await onCambio?.(); }} />
  ) : (
    <FilaDeGasto key={gasto.id} gasto={gasto} {...comun} pagando={pagando === gasto.id} hoy={hoy}
      pagos={datos.pagos.filter(p => Number(p.gasto_id) === Number(gasto.id))}
      onAbrir={() => { setError(""); setPagando(null); setAbierto(gasto.id); }}
      onPagar={() => { setError(""); setPagando(gasto.id); }}
      onPagado={async () => { setPagando(null); await onCambio?.(); }} onNoPagar={() => setPagando(null)}
      onBorrar={() => escribir(() => borrarGasto(gasto.id))}
      onAnularPago={id => escribir(() => anularPago(id, currentUser))} />
  ));
  const grupo = (titulo, lista) => lista.length > 0 && (
    <div style={{ marginBottom: 16 }}>
      <Titulo texto={`${titulo} (${lista.length})`} />
      <div style={tabla}>{lista.map((x, i) => <div key={x.id} style={{ borderTop: i ? `1px solid ${colors.border}` : "none" }}>{enFila(x)}</div>)}</div>
    </div>
  );
  const plegado = (clave, titulo, lista) => lista.length > 0 && (
    <div style={{ marginBottom: 10 }}>
      <button type="button" onClick={() => setVer(v => ({ ...v, [clave]: !v[clave] }))} style={enlace}>{ver[clave] ? `Esconder ${titulo}` : `Ver ${titulo} (${lista.length})`}</button>
      {ver[clave] && <div style={tabla}>{lista.map((x, i) => <div key={x.id} style={{ borderTop: i ? `1px solid ${colors.border}` : "none" }}>{enFila(x)}</div>)}</div>}
    </div>
  );
  const nada = !g.sinPedir.length && !g.porAprobar.length && !g.porPagar.length;

  return (
    <div className="oficina-gastos">
      <Titulo texto="Gastos generales" boton={abierto === "nuevo" ? null : "Nuevo gasto"} onClick={() => { setError(""); setPagando(null); setAbierto("nuevo"); }} />
      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}
      {abierto === "nuevo" && (
        <div style={{ ...tabla, marginBottom: 16 }}>
          <FormularioDeGasto gasto={null} {...comun} categorias={categorias} proveedores={proveedores} onCerrar={async () => { setAbierto(null); await onCambio?.(); }} />
        </div>
      )}
      {nada && abierto !== "nuevo" && (
        <div style={{ fontSize: 12, color: colors.muted, padding: "4px 0 14px", lineHeight: 1.5 }}>
          No hay ninguno pendiente. Acá van el arriendo, la luz, el contador: lo que es de la oficina y no de una obra.
        </div>
      )}
      {grupo("Por aprobar", g.porAprobar)}
      {grupo("Por pagar", g.porPagar)}
      {grupo("Sin pedir", g.sinPedir)}
      {plegado("pagados", "los pagados", g.pagados)}
      {plegado("anulados", "los anulados", g.anulados)}
    </div>
  );
}

// ── UNO DE LA LISTA ─────────────────────────────────────────────────────────

/**
 * También es la fila de un abono de Cuentas por pagar: hace el mismo camino.
 * @param extra  una línea más debajo del nombre: en un abono, cómo queda la deuda
 */
export function FilaDeGasto({ gasto: g, extra = "", aprueba, cuentas, proyectos, nombreDe, currentUser, guardando, mover, hoy, pagos, pagando, onAbrir, onPagar, onPagado, onNoPagar, onBorrar, onAnularPago }) {
  const [origen, setOrigen] = useState(g.origen || []);
  const [preguntando, setPreguntando] = useState(null);       // "borrar" | "anular" | "devolver"
  const [nota, setNota] = useState("");
  const [falta, setFalta] = useState("");
  const decide = aprueba && g.estado === "pedido";
  const vivo = ["pedido", "aprobado"].includes(g.estado);
  const detalle = [g.categoria, g.proveedor, g.numero && `N° ${g.numero}`, g.fecha, g.pedido_nombre && `lo pidió ${g.pedido_nombre}`].filter(Boolean).join(" · ");

  const aprobar = () => {
    const mal = problemaParaAprobar(g, origen);
    if (mal) { setFalta(mal); return; }
    mover(g, { origen, devuelto_nota: null, ...alAprobar(currentUser) }, true);
  };

  return (
    <div className="oficina-gasto" data-gasto={g.id} style={{ padding: "11px 12px", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>{g.concepto || "Sin nombre todavía"}</div>
          {detalle && <div style={{ fontSize: 11, color: colors.muted, lineHeight: 1.45 }}>{detalle}</div>}
          {extra && <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45 }}>{extra}</div>}
          {g.nota && <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45 }}>{g.nota}</div>}
          {(g.papeles || []).length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: "0 12px" }}>{g.papeles.map(p => <VerPapel key={p.ruta} {...p} />)}</div>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink }}>{g.monto ? `$${fmt(g.monto)}` : "Falta el monto"}</div>
          {g.estado !== "pedido" || !aprueba ? <Estado estado={g.estado} texto={ESTADOS_GASTO[g.estado]} /> : null}
        </div>
      </div>
      {g.estado === "devuelto" && g.devuelto_nota && <Aviso>Lo devolvieron: {g.devuelto_nota}</Aviso>}
      {["aprobado", "pagado"].includes(g.estado) && (
        <div style={{ fontSize: 12, color: colors.inkSoft }}>{g.estado === "pagado" ? "Se pagó de" : "Se paga de"} <strong style={{ color: colors.ink }}>{textoDelOrigen(g.origen, { nombreDe, cuentas })}</strong></div>
      )}
      {decide && (
        <div style={{ maxWidth: 420 }}>
          <label style={lbl}>DE DÓNDE SE PAGA</label>
          <DeDondeSePaga monto={g.monto} origen={origen} onCambio={o => { setFalta(""); setOrigen(o); }} cuentas={cuentas} proyectos={proyectos} />
        </div>
      )}
      {falta && <div style={{ fontSize: 12, color: colors.danger }}>{falta}</div>}

      {pagando ? (
        <PagarDeOficina que={{ gasto_id: g.id }} partidas={[{ monto: g.monto, dedicacion: [], origen: g.origen }]} concepto={conceptoDelGasto(g)} hoy={hoy}
          quien={currentUser} nombreDe={nombreDe} cuentas={cuentas} onListo={onPagado} onCancelar={onNoPagar} />
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center" }}>
          {decide && <Button size="sm" onClick={aprobar} disabled={guardando}>Aprobar</Button>}
          {decide && <Button variant="outline" size="sm" onClick={() => setPreguntando("devolver")} disabled={guardando}>Devolver</Button>}
          {g.estado === "aprobado" && <Button size="sm" onClick={onPagar} disabled={guardando}>Marcar pagado</Button>}
          {["borrador", "devuelto"].includes(g.estado) && <Button variant="outline" size="sm" onClick={onAbrir}>Completar y pedir</Button>}
          {g.estado === "pedido" && <button type="button" onClick={onAbrir} style={enlace}>Corregir</button>}
          {g.estado === "aprobado" && <button type="button" onClick={() => mover(g, { estado: "pedido" })} style={enlace}>Volver a revisarlo</button>}
          {vivo && <button type="button" onClick={() => setPreguntando("anular")} style={{ ...enlace, color: colors.muted }}>Anular</button>}
          {["borrador", "devuelto"].includes(g.estado) && <button type="button" onClick={() => setPreguntando("borrar")} title="Borrar" aria-label="Borrar el gasto" style={icono}><Trash2 size={13} /></button>}
        </div>
      )}
      {preguntando === "borrar" && <Confirmar texto={`¿Borrar «${g.concepto || "este gasto"}»?`} ocupado={guardando} onSi={onBorrar} onNo={() => setPreguntando(null)} />}
      {preguntando === "anular" && <Confirmar texto={`¿Anular «${g.concepto}»?${g.deuda_id ? " La deuda queda como estaba." : " Queda en la lista de los anulados."}`} si="Sí, anular" ocupado={guardando} onSi={() => mover(g, { estado: "anulado" })} onNo={() => setPreguntando(null)} />}
      {preguntando === "devolver" && (
        <div style={{ display: "grid", gap: 8 }}>
          <label style={{ ...lbl, marginBottom: 0 }}>QUÉ FALTA O QUÉ HAY QUE CAMBIAR</label>
          <textarea aria-label="Por qué se devuelve" rows={2} value={nota} onChange={e => setNota(e.target.value)} style={{ ...mini, resize: "vertical" }} />
          <div style={{ display: "flex", gap: 8 }}>
            <Button size="sm" disabled={guardando} onClick={() => mover(g, { estado: "devuelto", devuelto_nota: nota.trim() || null }, true)}>Devolver</Button>
            <Button variant="outline" size="sm" onClick={() => setPreguntando(null)}>Cancelar</Button>
          </div>
        </div>
      )}
      <PagosHechos pagos={pagos} guardando={guardando} onAnular={onAnularPago} detalle={p => (p.anulado_at ? "Pago anulado" : "Pagado")} />
    </div>
  );
}

// ── LLENAR UNO ──────────────────────────────────────────────────────────────

const alFormulario = g => ({
  concepto: g?.concepto || "", categoria: g?.categoria || "", proveedor: g?.proveedor || "", ruc: g?.ruc || "", numero: g?.numero || "",
  fecha: g?.fecha || "", monto: g?.monto != null ? String(Number(g.monto)) : "", nota: g?.nota || "", papeles: g?.papeles || [], origen: g?.origen || [],
});
/** Lo escrito, como lo quiere la base: vacío es nada, y un monto en cero todavía no es un monto. */
const paraLaBase = campos => Object.fromEntries(Object.entries(campos).map(([k, v]) => [k,
  k === "concepto" || Array.isArray(v) ? v : k === "monto" ? (Number(v) > 0 ? Math.round(Number(v) * 100) / 100 : null) : String(v ?? "").trim() || null]));

function FormularioDeGasto({ gasto, aprueba, cuentas, proyectos, categorias, proveedores, currentUser, guardando, mover, onCerrar, onCambio }) {
  const [form, setForm] = useState(() => alFormulario(gasto));
  const actual = useRef(form);
  const id = useRef(gasto?.id || null);
  const [leyendo, setLeyendo] = useState("");
  const [falta, setFalta] = useState("");
  const { anotar, soltar, error } = useSeGuardaSolo(async campos => {
    const r = await guardarGasto(id.current, paraLaBase(campos), currentUser);
    if (r.id) id.current = r.id;
    return r;
  }, onCambio);
  const pon = campos => {
    setFalta("");
    // Cambiar el monto lleva con él lo ya elegido de dónde se paga.
    if ("monto" in campos && actual.current.origen.length) campos = { ...campos, origen: origenParaOtroMonto(actual.current.origen, campos.monto) };
    actual.current = { ...actual.current, ...campos };
    setForm(actual.current); anotar(campos);
  };
  const campo = k => ({ value: form[k], onChange: e => pon({ [k]: e.target.value }), onBlur: soltar, style: mini });

  async function subir(archivo) {
    setLeyendo("Subiendo…"); setFalta("");
    const papel = await subirPapel("gastos", archivo);
    if (papel.error) { setLeyendo(""); setFalta(papel.error); return; }
    pon({ papeles: [...actual.current.papeles, papel] });
    soltar();
    setLeyendo("NOVA está leyendo el papel…");
    const leido = await leerDocumentoDeCompra(archivo).catch(() => ({ error: "NOVA no pudo leerlo." }));
    setLeyendo(leido.error ? "El papel quedó guardado. NOVA no pudo leerlo: completá los datos a mano." : "");
    if (!leido.error) { pon(loQueCompletaElPapel(actual.current, leido)); soltar(); }
  }
  async function seguir(aprobando) {
    const f = actual.current;
    const mal = aprobando ? problemaParaAprobar(f) : problemaDelGasto(f);
    if (mal) { setFalta(mal); return; }
    if (await soltar()) return;
    mover({ id: id.current }, aprobando ? { devuelto_nota: null, ...alPedir(currentUser), ...alAprobar(currentUser) } : { devuelto_nota: null, ...alPedir(currentUser) }, true);
  }

  const yaPedido = gasto?.estado === "pedido";
  return (
    <div className="oficina-gasto-form" style={{ padding: 12, display: "grid", gap: 10, background: colors.bg }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center" }}>
        <BotonDeArchivo texto="Subir factura o cotización" onArchivo={subir} ocupado={/^(Subiendo|NOVA está)/.test(leyendo)} />
        {form.papeles.map(p => <VerPapel key={p.ruta} {...p} onQuitar={() => { pon({ papeles: actual.current.papeles.filter(x => x.ruta !== p.ruta) }); soltar(); }} />)}
        <span style={{ fontSize: 11.5, color: colors.muted }}>{leyendo || (form.papeles.length ? "" : "NOVA la lee y llena lo que esté en blanco.")}</span>
      </div>
      <div style={columnas(170)}>
        <div><label style={lbl}>QUÉ ES</label><input aria-label="Qué es" placeholder="Ej: arriendo de diciembre" {...campo("concepto")} /></div>
        <div>
          <label style={lbl}>MONTO (US$)</label>
          <input aria-label="Monto del gasto" type="number" inputMode="decimal" step="0.01" min="0" placeholder="Con IVA" {...campo("monto")} />
        </div>
        <div>
          <label style={lbl}>CATEGORÍA</label>
          <input aria-label="Categoría" list="oficina-categorias" {...campo("categoria")} />
          <datalist id="oficina-categorias">{categorias.map(c => <option key={c} value={c} />)}</datalist>
        </div>
      </div>
      <div style={columnas(140)}>
        <div>
          <label style={lbl}>PROVEEDOR</label>
          <input aria-label="Proveedor" list="oficina-proveedores" {...campo("proveedor")} />
          <datalist id="oficina-proveedores">{proveedores.map(c => <option key={c} value={c} />)}</datalist>
        </div>
        <div><label style={lbl}>RUC</label><input aria-label="RUC" inputMode="numeric" {...campo("ruc")} /></div>
        <div><label style={lbl}>N° DE FACTURA</label><input aria-label="Número de factura" {...campo("numero")} /></div>
        <div><label style={lbl}>FECHA</label><input aria-label="Fecha del gasto" type="date" {...campo("fecha")} /></div>
      </div>
      <div><label style={lbl}>NOTA (OPCIONAL)</label><input aria-label="Nota" {...campo("nota")} /></div>
      {aprueba && (
        <div style={{ maxWidth: 420 }}>
          <label style={lbl}>DE DÓNDE SE PAGA</label>
          <DeDondeSePaga monto={form.monto} origen={form.origen} cuentas={cuentas} proyectos={proyectos} onCambio={o => { pon({ origen: o }); soltar(); }} />
        </div>
      )}
      {(falta || error) && <div style={{ fontSize: 12, color: colors.danger }}>{falta || error}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {aprueba && <Button size="sm" onClick={() => seguir(true)} disabled={guardando}>Aprobar</Button>}
        {!aprueba && !yaPedido && <Button size="sm" onClick={() => seguir(false)} disabled={guardando}>Pedir aprobación</Button>}
        <Button variant="outline" size="sm" onClick={async () => { if (!(await soltar())) onCerrar(); }} disabled={guardando}>Cerrar</Button>
        <span style={{ fontSize: 11, color: colors.muted }}>Se guarda solo.</span>
      </div>
    </div>
  );
}
