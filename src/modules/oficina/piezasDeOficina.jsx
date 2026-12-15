import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Paperclip, X } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { abrirArchivo } from "../../lib/archivos";
import { fmt } from "../controlObra/calculos";
import { claveDelOrigen, esOtro, origenDeLaClave, problemaDelOrigen, problemaDeLaDedicacion, sumaDelPct } from "./repartoDeOficina.js";

// Lo que se repite en Gastos y en Sueldos: de dónde se paga, a quién le
// corresponde y los papeles.

export const mini = { ...inputStyle, padding: "7px 9px", fontSize: 12.5 };
export const lbl = { fontSize: 10, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };
export const tabla = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" };
export const columnas = ancho => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit,minmax(${ancho}px,1fr))`, gap: 8 });
export const enlace = { background: "none", border: "none", padding: "4px 0", cursor: "pointer", color: colors.brand, fontSize: 12, fontWeight: 600, fontFamily: colors.font };
export const icono = { background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 4 };

const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;

export const COLOR_ESTADO = {
  borrador: colors.muted, "sin armar": colors.muted, devuelto: colors.warning, pedido: colors.warning, "con pendientes": colors.warning, aprobado: colors.brand, pagado: colors.success, anulado: colors.muted,
};

export function Estado({ estado, texto }) {
  return <span className="oficina-estado" style={{ fontSize: 11.5, fontWeight: 700, color: COLOR_ESTADO[estado] || colors.inkSoft }}>{texto}</span>;
}

export function Titulo({ texto, boton, onClick, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 0 8px", flexWrap: "wrap" }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink }}>{texto}</div>
      {boton && <Button variant="outline" size="sm" onClick={onClick}><Plus size={13} /> {boton}</Button>}
      {children}
    </div>
  );
}

export function Aviso({ children, tono = "warning" }) {
  return (
    <div style={{ fontSize: 12, color: colors[tono], background: colors[`${tono}Soft`], borderRadius: colors.radiusMd, padding: "8px 11px", lineHeight: 1.5 }}>
      {children}
    </div>
  );
}

/** Guardar algo y traer todo de nuevo: si la base dice que no, queda el porqué. */
export function useEscribir(onCambio) {
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  async function escribir(hacer, despues) {
    setGuardando(true); setError("");
    const r = await hacer();
    setGuardando(false);
    const mal = typeof r === "string" ? r : r?.error;
    if (mal) { setError(mal); return false; }
    despues?.();
    await onCambio?.();
    return true;
  }
  return { error, setError, guardando, escribir };
}

/**
 * Un formulario que se guarda solo: al salir de cada casillero, al cerrarlo y al
 * cambiar de pantalla. En el iPad tocar un botón no siempre suelta el casillero,
 * así que lo que quedó sin guardar se guarda también al desarmarse.
 *
 * @param guardar  async (campos) => { error } | null
 * @param alSalir  si se guardó cuando ya no estaba en pantalla: para traer de nuevo
 */
export function useSeGuardaSolo(guardar, alSalir) {
  const sucio = useRef({});
  const cola = useRef(Promise.resolve(null));
  const hacer = useRef(guardar);
  hacer.current = guardar;
  const salir = useRef(alSalir);
  salir.current = alSalir;
  const [error, setError] = useState("");
  const vivo = useRef(true);

  const soltar = useCallback(() => {
    const campos = sucio.current;
    if (Object.keys(campos).length) {
      sucio.current = {};
      // De a uno y en orden: dos casilleros seguidos de algo nuevo no crean dos.
      cola.current = cola.current.then(async () => {
        const r = await hacer.current(campos);
        const mal = r?.error || null;
        // Lo que no se guardó vuelve a quedar pendiente, sin pisar lo escrito después.
        if (mal) sucio.current = { ...campos, ...sucio.current };
        if (vivo.current) setError(mal || ""); else if (!mal) salir.current?.();
        return mal;
      });
    }
    return cola.current;
  }, []);
  const anotar = useCallback(campos => { sucio.current = { ...sucio.current, ...campos }; }, []);

  useEffect(() => { vivo.current = true; return () => { vivo.current = false; soltar(); }; }, [soltar]);
  return { anotar, soltar, error };
}

// ── DE DÓNDE SE PAGA ────────────────────────────────────────────────────────

const filasDe = (origen = []) => (origen.length ? origen.map(o => ({ clave: claveDelOrigen(o), monto: String(o.monto ?? ""), otro: o.otro ?? "" })) : [{ clave: "", monto: "", otro: "" }]);
const huella = (origen = []) => (origen || []).map(o => `${claveDelOrigen(o)}=${Math.round(n(o.monto) * 100)}${esOtro(o) ? `=${o.otro}` : ""}`).join("|");
const origenDeFilas = (filas, monto) => (filas.length === 1
  ? (filas[0].clave ? [origenDeLaClave(filas[0].clave, r2(monto), filas[0].otro)] : [])
  : filas.filter(f => f.clave).map(f => origenDeLaClave(f.clave, r2(f.monto), f.otro)));

/**
 * Las cuentas de HCARQ y los proyectos, para elegir uno. Sin cuentas cargadas, la
 * central a secas. Con `aMano`, también «Otro»: plata que no está en FOREMAN.
 */
export function OpcionesDeOrigen({ cuentas = [], proyectos = [], elegida = "", aMano = false }) {
  const activas = cuentas.filter(c => c.activa || `cuenta:${c.id}` === elegida);
  return (
    <>
      <option value="">Elegir…</option>
      <optgroup label="HCARQ">
        {activas.map(c => <option key={c.id} value={`cuenta:${c.id}`}>{c.texto}</option>)}
        {(!activas.length || elegida === "central") && <option value="central">Cuenta central (HCARQ)</option>}
      </optgroup>
      <optgroup label="Proyectos">
        {proyectos.map(p => <option key={p.id} value={`proyecto:${p.id}`}>{p.nombre}</option>)}
      </optgroup>
      {(aMano || elegida === "otro") && (
        <optgroup label="Fuera de FOREMAN">
          <option value="otro">Otro (escribir a mano)</option>
        </optgroup>
      )}
    </>
  );
}

/**
 * Elegir de dónde sale la plata: un solo lugar, o repartido entre varios.
 * Con dos, al escribir uno el otro se completa con lo que falta. Con `aMano`,
 * también «Otro», y al lado se escribe de dónde sale.
 */
export function DeDondeSePaga({ monto, origen = [], onCambio, cuentas, proyectos, de = "", aMano = false }) {
  const [filas, setFilas] = useState(() => filasDe(origen));
  const ultimo = useRef(huella(origen));
  useEffect(() => {
    if (huella(origen) !== ultimo.current) { ultimo.current = huella(origen); setFilas(filasDe(origen)); }
  }, [origen]);

  const emitir = nuevas => {
    setFilas(nuevas);
    const o = origenDeFilas(nuevas, monto);
    ultimo.current = huella(o);
    onCambio(o);
  };
  const conOtro = filas.length > 1;
  const elegir = (i, clave) => emitir(filas.map((f, k) => (k === i ? { ...f, clave } : f)));
  const nombrar = (i, otro) => setFilas(filas.map((f, k) => (k === i ? { ...f, otro } : f)));
  const hayOtro = filas.some(f => f.clave === "otro");
  const escribir = (i, texto) => setFilas(filas.map((f, k) => {
    if (k === i) return { ...f, monto: texto };
    return filas.length === 2 ? { ...f, monto: texto === "" ? "" : String(Math.max(0, r2(n(monto) - n(texto)))) } : f;
  }));
  const repartir = () => setFilas([...(conOtro ? filas : [{ ...filas[0], monto: "" }]), { clave: "", monto: "", otro: "" }]);
  const quitar = i => emitir(filas.filter((_, k) => k !== i));
  const sinNombre = filas.some(f => f.clave === "otro" && !String(f.otro || "").trim());
  const problema = conOtro ? problemaDelOrigen(origenDeFilas(filas, monto), monto) : sinNombre ? "Falta escribir de dónde sale." : null;
  const sufijo = de ? ` de ${de}` : "";

  return (
    <div className="de-donde-se-paga" style={{ display: "grid", gap: 6 }}>
      {filas.map((f, i) => (
        <div key={i} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          <select aria-label={`De dónde se paga${sufijo}${conOtro ? ` ${i + 1}` : ""}`} value={f.clave} onChange={e => elegir(i, e.target.value)} style={{ ...mini, flex: "1 1 150px", minWidth: 0 }}>
            <OpcionesDeOrigen cuentas={cuentas} proyectos={proyectos} elegida={f.clave} aMano={aMano} />
          </select>
          {f.clave === "otro" && (
            <input aria-label={`De dónde sale${sufijo}${conOtro ? ` ${i + 1}` : ""}`} value={f.otro} placeholder="Ej.: lo que quedó de un proyecto viejo"
              onChange={e => nombrar(i, e.target.value)} onBlur={() => emitir(filas)} style={{ ...mini, flex: "1 1 150px", minWidth: 0 }} />
          )}
          {conOtro && (
            <input aria-label={`Cuánto sale${sufijo} ${i + 1}`} type="number" inputMode="decimal" step="0.01" min="0" value={f.monto} placeholder="US$"
              onChange={e => escribir(i, e.target.value)} onBlur={() => emitir(filas)} style={{ ...mini, width: 96, flexShrink: 0, textAlign: "right" }} />
          )}
          {conOtro && <button type="button" onClick={() => quitar(i)} aria-label={`Quitar el lugar ${i + 1}${sufijo}`} title="Quitar" style={icono}><X size={13} /></button>}
        </div>
      ))}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {(conOtro || filas[0].clave) && <button type="button" onClick={repartir} style={{ ...enlace, fontSize: 11.5, padding: 0 }}>{conOtro ? "Agregar otro" : "Repartir entre varios"}</button>}
        {problema && <span style={{ fontSize: 11.5, color: colors.warning }}>{problema}</span>}
      </div>
      {hayOtro && <div style={{ fontSize: 11, color: colors.muted, lineHeight: 1.4 }}>Lo de «Otro» no baja ninguna caja de FOREMAN ni arma préstamo.</div>}
    </div>
  );
}

/** Un origen ya guardado, en palabras. */
export function textoDelOrigen(origen = [], { nombreDe, cuentas = [] }) {
  const uno = o => (esOtro(o) ? `${String(o.otro || "").trim() || "Otro"} (fuera de FOREMAN)`
    : o.lead_id ? nombreDe(o.lead_id) || "un proyecto" : cuentas.find(c => n(c.id) === n(o.cuenta_id))?.texto || "Cuenta central (HCARQ)");
  if (!origen?.length) return "";
  return origen.length === 1 ? uno(origen[0]) : origen.map(o => `${uno(o)} $${fmt(o.monto)}`).join(" y ");
}

// ── A QUIÉN LE CORRESPONDE ──────────────────────────────────────────────────

const filasDeDedicacion = (d = []) => d.map(x => ({ lead_id: x.lead_id ? String(x.lead_id) : "", pct: String(x.pct ?? "") }));
const dedicacionDeFilas = filas => filas.filter(f => f.lead_id && n(f.pct) > 0).map(f => ({ lead_id: Number(f.lead_id), pct: r2(f.pct) }));

/** El % de cada proyecto. Lo que falta para 100 es oficina, y se dice. */
export function Dedicacion({ dedicacion = [], onCambio, proyectos = [], sinObra = [], de = "" }) {
  const [filas, setFilas] = useState(() => filasDeDedicacion(dedicacion));
  const emitir = nuevas => { setFilas(nuevas); if (!problemaDeLaDedicacion(dedicacionDeFilas(nuevas))) onCambio(dedicacionDeFilas(nuevas)); };
  const pon = (i, campos) => filas.map((f, k) => (k === i ? { ...f, ...campos } : f));
  const suma = sumaDelPct(filas);
  const sufijo = de ? ` de ${de}` : "";
  return (
    <div className="oficina-dedicacion" style={{ display: "grid", gap: 6 }}>
      {filas.map((f, i) => (
        <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <select aria-label={`Proyecto ${i + 1}${sufijo}`} value={f.lead_id} onChange={e => emitir(pon(i, { lead_id: e.target.value }))} style={{ ...mini, flex: "1 1 150px", minWidth: 0 }}>
            <option value="">Elegir proyecto…</option>
            <optgroup label="Con obra">{proyectos.map(p => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}</optgroup>
            {sinObra.length > 0 && <optgroup label="Todavía sin obra">{sinObra.map(p => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}</optgroup>}
          </select>
          <input aria-label={`Porcentaje ${i + 1}${sufijo}`} type="number" inputMode="decimal" min="0" max="100" step="any" value={f.pct} placeholder="%"
            onChange={e => setFilas(pon(i, { pct: e.target.value }))} onBlur={() => emitir(filas)} style={{ ...mini, width: 70, flexShrink: 0, textAlign: "right" }} />
          <span style={{ fontSize: 12, color: colors.muted }}>%</span>
          <button type="button" onClick={() => emitir(filas.filter((_, k) => k !== i))} aria-label={`Quitar el proyecto ${i + 1}${sufijo}`} title="Quitar" style={icono}><X size={13} /></button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={() => setFilas([...filas, { lead_id: "", pct: "" }])} style={{ ...enlace, fontSize: 11.5, padding: 0 }}>Agregar proyecto</button>
        <span style={{ fontSize: 11.5, color: suma > 100 ? colors.danger : colors.muted }}>
          {suma > 100 ? `Suman ${suma} %: no puede pasar de 100.` : `Oficina ${r2(100 - suma)} %`}
        </span>
      </div>
    </div>
  );
}

/** «Obra Norte 60 % · Oficina 40 %» */
export function textoDeLaDedicacion(dedicacion = [], nombreDe) {
  const oficina = r2(100 - sumaDelPct(dedicacion));
  return [...(dedicacion || []).map(d => `${nombreDe(d.lead_id) || "un proyecto"} ${n(d.pct)} %`), oficina > 0 && `Oficina ${oficina} %`].filter(Boolean).join(" · ");
}

// ── LOS PAPELES ─────────────────────────────────────────────────────────────

export function BotonDeArchivo({ texto, etiqueta, onArchivo, ocupado }) {
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 10px", fontSize: 11.5, fontWeight: 600, color: colors.inkSoft,
      background: colors.surface, border: `1.5px solid ${colors.border}`, borderRadius: colors.radiusSm, cursor: ocupado ? "default" : "pointer", opacity: ocupado ? 0.6 : 1 }}>
      <Paperclip size={12} /> {texto}
      <input aria-label={etiqueta || texto} type="file" accept="image/*,.pdf" disabled={ocupado} style={{ display: "none" }}
        onChange={e => { const f = e.target.files?.[0]; if (f) onArchivo(f); e.target.value = ""; }} />
    </label>
  );
}

export function VerPapel({ ruta, nombre, texto, onQuitar }) {
  if (!ruta) return null;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 2, maxWidth: "100%" }}>
      <button type="button" onClick={() => abrirArchivo(ruta, { nombre: nombre || "" })}
        style={{ ...enlace, fontSize: 11.5, padding: "2px 0", display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0 }}>
        <Paperclip size={11} style={{ flexShrink: 0 }} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 230 }}>{texto || nombre || "Ver el papel"}</span>
      </button>
      {onQuitar && <button type="button" onClick={onQuitar} aria-label={`Quitar ${nombre || "el papel"}`} title="Quitar" style={icono}><X size={12} /></button>}
    </span>
  );
}
