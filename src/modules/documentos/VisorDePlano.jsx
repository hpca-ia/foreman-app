import { useState, useEffect, useRef, useCallback } from "react";
import { X, MapPin, Plus, Minus, Maximize2, ChevronLeft, ChevronRight } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { abrirPlano } from "./dibujoDePlano";
import { cargarPines, marcarEnElPlano, moverPin } from "./datos";
import { pinesQueSeVen, numeros, puntoEn, esToque, zoomEntre, desplazamientoAl, COLOR_DEL_PIN } from "./pines";
import ObservacionNueva from "./ObservacionNueva";
import TarjetaDeObservacion from "./TarjetaDeObservacion";

// EL PLANO, CON SUS OBSERVACIONES (módulo 2a del CDE).
//
// Hernán, 9/12/2026, al aprobar el diseño: una observación de obra se marca
// tocando el plano. Acá se abre una revisión a pantalla completa, con zoom
// —con los dedos en el iPad, o con los botones—, y cada observación es un pin
// con el color de su estado: rojo abierta, naranja en proceso, azul resuelta,
// verde verificada. Las anuladas no se ven.
//
// En la revisión vigente se puede marcar una nueva: «Marcar una observación» y
// tocar el punto. En una anterior solo se miran: es historia.

const chico = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", cursor: "pointer", display: "inline-flex", alignItems: "center", color: colors.inkSoft };

export default function VisorDePlano({ lead, documento, revision, esVigente = false, users = [], quien, entra = false, editable = false, onCerrar, onCambio }) {
  const [plano, setPlano] = useState(null);
  const [dibujo, setDibujo] = useState(null);
  const [hoja, setHoja] = useState(1);
  const [aviso, setAviso] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pines, setPines] = useState([]);
  const [soloPendientes, setSoloPendientes] = useState(false);
  // null | "marcar" | { mover: pin }
  const [modo, setModo] = useState(null);
  const [nuevo, setNuevo] = useState(null);
  const [elegido, setElegido] = useState(null);
  const marco = useRef(null);
  const lienzo = useRef(null);
  const zoomRef = useRef(1);
  const punteros = useRef(new Map());
  const gesto = useRef({ pellizco: null, huboPellizco: false });

  // El plano se abre una vez por revisión: se dibuja de nuevo solo al cambiar de hoja.
  const revisionRef = useRef(revision);
  revisionRef.current = revision;
  const revisionId = revision.id;
  useEffect(() => {
    let sigue = true;
    let abierto = null;
    setPlano(null); setDibujo(null); setAviso(""); setHoja(1);
    abrirPlano(revisionRef.current).then(p => {
      if (!sigue) { p.cerrar?.(); return; }
      if (p.error) { setAviso(p.error); return; }
      abierto = p; setPlano(p);
    });
    return () => { sigue = false; abierto?.cerrar?.(); };
  }, [revisionId]);

  useEffect(() => {
    if (!plano) return undefined;
    let sigue = true;
    setDibujo(null);
    plano.hoja(hoja).then(d => { if (sigue) setDibujo(d); }).catch(() => { if (sigue) setAviso("No se pudo dibujar esta hoja."); });
    return () => { sigue = false; };
  }, [plano, hoja]);

  const documentoId = documento.id;
  const cargar = useCallback(async () => {
    const r = await cargarPines(documentoId);
    if (r.error) setAviso(r.sinTablas ? "Falta correr la migración 511 del CDE." : r.error);
    setPines(r.pines);
  }, [documentoId]);
  useEffect(() => { cargar(); }, [cargar]);

  // Mientras el plano está abierto, la página de atrás no se mueve.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = antes; };
  }, []);

  const hojas = plano?.hojas || 1;
  const visibles = pinesQueSeVen(pines, { revisionId, hoja, soloPendientes });
  const todos = pinesQueSeVen(pines, { revisionId });
  const pendientes = pinesQueSeVen(pines, { revisionId, soloPendientes: true });
  const numero = numeros(pines, revisionId);
  const pinElegido = pines.find(p => p.id === elegido) || null;

  // ── El zoom ──
  function acercar(valor, centro) {
    const m = marco.current;
    const viejo = zoomRef.current;
    const z = zoomEntre(valor);
    if (z === viejo) return;
    zoomRef.current = z;
    setZoom(z);
    if (!m) return;
    const r = m.getBoundingClientRect();
    const cx = centro ? centro.x - r.left : m.clientWidth / 2;
    const cy = centro ? centro.y - r.top : m.clientHeight / 2;
    const d = desplazamientoAl({ viejo, nuevo: z, scrollLeft: m.scrollLeft, scrollTop: m.scrollTop, cx, cy });
    requestAnimationFrame(() => { m.scrollLeft = d.left; m.scrollTop = d.top; });
  }
  const ajustar = () => { zoomRef.current = 1; setZoom(1); if (marco.current) { marco.current.scrollLeft = 0; marco.current.scrollTop = 0; } };

  // ── Los dedos: un toque marca o elige; dos dedos acercan. Arrastrar con uno lo hace el navegador. ──
  function alApoyar(e) {
    if (!punteros.current.size) gesto.current = { pellizco: null, huboPellizco: false };
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: Date.now() });
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      gesto.current = { pellizco: { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: zoomRef.current }, huboPellizco: true };
    }
  }
  function alMover(e) {
    const p = punteros.current.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    const g = gesto.current.pellizco;
    if (g && punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      acercar(g.z0 * Math.hypot(a.x - b.x, a.y - b.y) / g.d0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }
  function alSoltar(e) {
    const p = punteros.current.get(e.pointerId);
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) gesto.current.pellizco = null;
    if (!p || gesto.current.huboPellizco || punteros.current.size) return;
    if (e.target?.closest?.(".pin")) return;
    if (!esToque({ x: p.x0, y: p.y0, t: p.t0 }, { x: e.clientX, y: e.clientY, t: Date.now() })) return;
    tocarPlano(e.clientX, e.clientY);
  }
  const alCancelar = e => { punteros.current.delete(e.pointerId); if (punteros.current.size < 2) gesto.current.pellizco = null; };

  async function tocarPlano(cx, cy) {
    const punto = puntoEn(lienzo.current?.getBoundingClientRect(), cx, cy);
    if (!punto) return;
    if (modo === "marcar") { setNuevo(punto); setModo(null); setElegido(null); return; }
    if (modo?.mover) {
      const pin = modo.mover;
      const e = await moverPin(pin, { hoja, ...punto });
      setModo(null);
      if (e) { setAviso(e); return; }
      await cargar();
      setElegido(pin.id);
      return;
    }
    setElegido(null);
  }

  async function guardarNueva({ datos, gente, foto }) {
    const r = await marcarEnElPlano({ lead, documento, revision, hoja, hojas, x: nuevo.x, y: nuevo.y, datos, gente, foto, quien });
    if (r.error) return r.error;
    setNuevo(null);
    await cargar();
    setElegido(r.pin.id);
    if (r.aviso) setAviso(r.aviso);
    onCambio?.();
    return null;
  }

  // Escape: primero cierra lo que está abierto adentro; después, el plano.
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    const alTeclear = ev => {
      if (ev.key !== "Escape") return;
      if (nuevo) setNuevo(null); else if (modo) setModo(null); else if (elegido) setElegido(null); else cerrarRef.current?.();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [nuevo, modo, elegido]);

  const chip = (activo, dice, alTocar) => (
    <button onClick={alTocar} aria-pressed={activo}
      style={{ border: `1px solid ${activo ? colors.brand : colors.border}`, background: activo ? colors.brand : "#fff", color: activo ? "#fff" : colors.inkSoft,
        borderRadius: 16, padding: "4px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>{dice}</button>
  );
  const puedeMover = pin => esVigente && pin.revision_id === revisionId && (editable || String(pin.creado_por) === String(quien?.id));

  return (
    <div className="visor-de-plano" role="dialog" aria-label={`${documento.codigo} rev. ${revision.revision}`}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#2b302d", display: "flex", flexDirection: "column", fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" onClick={onCerrar}><X size={13} /> Cerrar</Button>
        <div style={{ flex: 1, minWidth: 150 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: colors.brand }}>{documento.codigo} · rev. {revision.revision}{esVigente ? "" : " · no es la vigente"}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{documento.titulo}</div>
        </div>
        {chip(!soloPendientes, `Todas · ${todos.length}`, () => setSoloPendientes(false))}
        {chip(soloPendientes, `Pendientes · ${pendientes.length}`, () => setSoloPendientes(true))}
        {hojas > 1 && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <button aria-label="Hoja anterior" style={chico} disabled={hoja <= 1} onClick={() => setHoja(h => Math.max(1, h - 1))}><ChevronLeft size={14} /></button>
            <span style={{ fontSize: 12, color: colors.inkSoft, whiteSpace: "nowrap" }}>Hoja {hoja} de {hojas}</span>
            <button aria-label="Hoja siguiente" style={chico} disabled={hoja >= hojas} onClick={() => setHoja(h => Math.min(hojas, h + 1))}><ChevronRight size={14} /></button>
          </span>
        )}
        <span style={{ display: "inline-flex", gap: 4 }}>
          <button aria-label="Alejar" style={chico} onClick={() => acercar(zoomRef.current / 1.4)}><Minus size={14} /></button>
          <button aria-label="Acercar" style={chico} onClick={() => acercar(zoomRef.current * 1.4)}><Plus size={14} /></button>
          <button aria-label="Ver la hoja entera" style={chico} onClick={ajustar}><Maximize2 size={14} /></button>
        </span>
        {esVigente && entra && (
          <Button variant="primary" size="sm" aria-pressed={modo === "marcar"} disabled={!dibujo}
            onClick={() => { setModo(m => (m === "marcar" ? null : "marcar")); setElegido(null); setNuevo(null); }}>
            <MapPin size={13} /> {modo === "marcar" ? "Tocá el plano…" : "Marcar una observación"}
          </Button>
        )}
      </div>

      {(modo || aviso) && (
        <div role="status" style={{ background: modo ? colors.brandSoft : colors.warningSoft, color: modo ? colors.brand : colors.warning, fontSize: 12.5, padding: "7px 12px", display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{modo === "marcar" ? "Tocá el punto del plano donde está lo que observaste." : modo?.mover ? `Tocá el lugar nuevo del pin ${numero[modo.mover.id]}.` : aviso}</span>
          {modo && <button onClick={() => setModo(null)} style={{ background: "none", border: "none", color: "inherit", fontWeight: 700, cursor: "pointer", fontFamily: colors.font }}>Cancelar</button>}
          {!modo && <button aria-label="Cerrar el aviso" onClick={() => setAviso("")} style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", display: "flex" }}><X size={13} /></button>}
        </div>
      )}

      <div ref={marco} className="marco-del-plano" onPointerDown={alApoyar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alCancelar}
        style={{ flex: 1, overflow: "auto", touchAction: "pan-x pan-y", position: "relative", cursor: modo ? "crosshair" : "default" }}>
        {!dibujo && <div style={{ color: "#e5e7e3", padding: "60px 20px", textAlign: "center", fontSize: 13 }}>{aviso && !plano ? aviso : "Dibujando el plano…"}</div>}
        {dibujo && (
          <div ref={lienzo} className="lienzo-del-plano" style={{ position: "relative", width: `${zoom * 100}%`, margin: "0 auto" }}>
            <img src={dibujo.src} alt={`${documento.codigo}, hoja ${hoja}`} draggable={false} style={{ width: "100%", display: "block", userSelect: "none", WebkitUserSelect: "none" }} />
            {visibles.map(p => (
              <button key={p.id} className="pin" aria-label={`Observación ${numero[p.id]}: ${p.observacion?.titulo || ""}`}
                onClick={ev => { ev.stopPropagation(); if (!modo) { setElegido(p.id); setNuevo(null); } }}
                style={{ position: "absolute", left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: "translate(-50%, -50%)", width: elegido === p.id ? 32 : 26, height: elegido === p.id ? 32 : 26,
                  borderRadius: "50%", background: COLOR_DEL_PIN[p.observacion?.estado] || "#666", color: "#fff", border: `${elegido === p.id ? 3 : 2}px solid #fff`,
                  boxShadow: "0 1px 5px rgba(0,0,0,.5)", fontSize: 11, fontWeight: 700, cursor: "pointer", padding: 0, fontFamily: colors.font }}>
                {numero[p.id]}
              </button>
            ))}
            {nuevo && <div className="pin-nuevo" style={{ position: "absolute", left: `${nuevo.x * 100}%`, top: `${nuevo.y * 100}%`, transform: "translate(-50%, -50%)", width: 28, height: 28, borderRadius: "50%", border: "3px dashed #fff", background: "rgba(192,57,43,.65)", pointerEvents: "none" }} />}
          </div>
        )}
      </div>

      {(nuevo || pinElegido) && (
        <div className="panel-del-plano" style={{ position: "absolute", right: 10, bottom: 10, left: 10, maxWidth: 560, marginLeft: "auto", maxHeight: "52%", overflow: "auto",
          background: colors.surface, borderRadius: 12, boxShadow: "0 8px 28px rgba(0,0,0,.4)", padding: 14 }}>
          {nuevo && <ObservacionNueva lead={lead} users={users} onGuardar={guardarNueva} onCancelar={() => setNuevo(null)} />}
          {!nuevo && pinElegido && (
            <TarjetaDeObservacion key={pinElegido.id} pin={pinElegido} numero={numero[pinElegido.id] || "·"} quien={quien} entra={entra} editable={editable}
              puedeMover={puedeMover(pinElegido)} onMover={pin => { setModo({ mover: pin }); setElegido(null); }}
              onCambio={async () => { await cargar(); onCambio?.(); }} onCerrar={() => setElegido(null)} />
          )}
        </div>
      )}
    </div>
  );
}
