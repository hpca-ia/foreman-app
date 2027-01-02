import { useCallback, useEffect, useRef, useState } from "react";
import { colors } from "../../theme/colors";
import { Boton, CampoTexto } from "../liquidaciones/piezas";
import { porQueNoSeGuarda, esImagen, SIN_249 } from "./aceptacionDeLaOrden.js";
import { aceptacionesDe, subirAceptacion, guardarNotaDeAceptacion, quitarAceptacion, enlacesDeAceptaciones } from "./aceptacionDeLaOrdenEnLaBase.js";

// LA ACEPTACIÓN DEL CLIENTE, EN LA ORDEN DE CAMBIO.
//
// Hernán, 02/01/2027: «se puede en la orden adjuntar la aceptación formal por
// correo o cualquier medio… como anexo». El correo, la captura o el papel
// firmado con que el cliente dijo que sí, guardado con la orden. No sale en su
// PDF ni se le manda a nadie.

const cuando = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Guayaquil" }) : "");

/**
 * @param orden        la orden de cambio
 * @param puedeEditar  quien mira puede armar órdenes: adjunta y quita, en cualquier estado de la orden
 */
export default function AceptacionDelCliente({ orden, puedeEditar = false, currentUser = null }) {
  const [lista, setLista] = useState(null);
  const [sinTabla, setSinTabla] = useState(false);
  const [enlaces, setEnlaces] = useState({});
  const [subiendo, setSubiendo] = useState("");
  const [porQuitar, setPorQuitar] = useState(null);
  const [dicho, setDicho] = useState("");
  const casillero = useRef(null);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const ordenId = orden?.id;
  const cargar = useCallback(async () => {
    if (!ordenId) return;
    const r = await aceptacionesDe(ordenId);
    if (!vivo.current) return;
    setSinTabla(!!r.sinTabla);
    if (r.error) { setDicho(r.error); return; }
    setLista(r.aceptaciones);
    const m = await enlacesDeAceptaciones(r.aceptaciones);
    if (vivo.current) setEnlaces(m);
  }, [ordenId]);
  useEffect(() => { cargar().catch(() => {}); }, [cargar]);

  const subir = async archivos => {
    const elegidos = [...(archivos || [])];
    if (!elegidos.length || subiendo) return;
    setDicho("");
    let noFue = "";
    for (const archivo of elegidos) {
      const noVa = porQueNoSeGuarda(archivo);
      if (noVa) { noFue = noVa; continue; }
      setSubiendo(archivo.name || "el archivo");
      const r = await subirAceptacion(orden, archivo, currentUser);
      if (r.error) noFue = r.error;
    }
    if (casillero.current) casillero.current.value = "";
    await cargar();
    if (!vivo.current) return;
    setSubiendo("");
    setDicho(noFue);
  };
  const quitar = async a => {
    setPorQuitar(null); setDicho("");
    const r = await quitarAceptacion(a);
    if (r.error && vivo.current) setDicho(r.error);
    await cargar();
  };

  if (sinTabla) return puedeEditar ? <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 9 }}>{SIN_249}</div> : null;
  if (!lista || (!lista.length && !puedeEditar)) return null;
  return (
    <div className="aceptacion-del-cliente" style={{ marginBottom: 9 }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4 }}>
        ACEPTACIÓN DEL CLIENTE{lista.length ? ` · ${lista.length}` : ""} · queda con la orden, no sale en el PDF
      </div>
      {lista.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 6 }}>
          {lista.map(a => {
            const enlace = enlaces[a.id];
            return (
              <div key={a.id} className="papel-de-aceptacion" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", background: colors.bg,
                border: `1px solid ${colors.border}`, borderRadius: 8, padding: 7 }}>
                <a href={enlace || undefined} target="_blank" rel="noopener noreferrer" title={enlace ? "Abrirlo" : "Cargando…"}
                  style={{ flex: "0 0 auto", width: 92, height: 68, display: "flex", alignItems: "center", justifyContent: "center", background: colors.surface,
                    border: `1px solid ${colors.border}`, borderRadius: 6, overflow: "hidden", textDecoration: "none", color: colors.inkSoft, fontSize: 12, fontWeight: 700 }}>
                  {/* La captura, entera en su cuadro: nunca recortada. */}
                  {enlace && esImagen(a)
                    ? <img src={enlace} alt={a.nota || a.nombre || "Aceptación del cliente"} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }} />
                    : (String(a.nombre || "").match(/\.([A-Za-z0-9]{1,5})$/)?.[1] || "archivo").toUpperCase()}
                </a>
                <div style={{ flex: "1 1 200px", minWidth: 160 }}>
                  <CampoTexto valor={a.nota} deshabilitado={!puedeEditar} placeholder="Cómo llegó: por correo el…, captura de WhatsApp…" ariaLabel="Cómo llegó la aceptación"
                    onGuardar={async v => { const r = await guardarNotaDeAceptacion(a.id, v); if (r.error) setDicho(r.error); await cargar(); return r; }} />
                  <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 3, overflowWrap: "anywhere" }}>
                    {enlace ? <a href={enlace} target="_blank" rel="noopener noreferrer" style={{ color: colors.brand }}>{a.nombre || "Abrir"}</a> : a.nombre}
                    {[a.autor_nombre && ` · la adjuntó ${a.autor_nombre}`, a.created_at && ` el ${cuando(a.created_at)}`].filter(Boolean).join("")}
                  </div>
                </div>
                {puedeEditar && (porQuitar === a.id
                  ? <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <Boton tono="mal" chico onClick={() => quitar(a)}>Sí, quitar</Boton>
                    <Boton tono="borde" chico onClick={() => setPorQuitar(null)}>No</Boton>
                  </span>
                  : <Boton tono="borde" chico onClick={() => setPorQuitar(a.id)}>Quitar</Boton>)}
              </div>
            );
          })}
        </div>
      )}
      {puedeEditar && <>
        <input ref={casillero} type="file" multiple style={{ display: "none" }} aria-label="Elegir el archivo con la aceptación del cliente"
          onChange={e => subir(e.target.files)} />
        <Boton tono="borde" chico ocupado={!!subiendo} onClick={() => casillero.current?.click()}>
          {subiendo ? `Subiendo ${subiendo}…` : "+ Adjuntar la aceptación del cliente"}
        </Boton>
        <span style={{ fontSize: 10.5, color: colors.muted, marginLeft: 8 }}>El correo, una captura o el papel firmado.</span>
      </>}
      {dicho && <div role="alert" style={{ fontSize: 12, fontWeight: 600, color: colors.danger, marginTop: 5 }}>{dicho}</div>}
    </div>
  );
}
