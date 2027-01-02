import { useEffect, useRef, useState } from "react";
import { colors } from "../../theme/colors";
import { Boton, CampoTexto } from "../liquidaciones/piezas";
import { ANEXOS_QUE_VAN, porQueNoVa, esPdfGuardado } from "./cotizacionSimple.js";
import { subirAnexoDeCotizacion, guardarAnexoDeCotizacion, quitarAnexoDeCotizacion, enlacesDeAnexos } from "./cotizacionSimpleEnLaBase.js";

// LOS ANEXOS DE LA COTIZACIÓN SIMPLE: la foto referencial o el plano.
//
// Hernán, 02/01/2027: «Quiero en las cotizaciones simples poner anexos, eso
// para que envíe al cliente una foto referencial o un plano».
//
// Son fotos o PDF. Salen detrás de la cotización, en el mismo PDF: así le
// llegan al cliente por correo y por WhatsApp sin mandar nada aparte. Cada uno
// lleva escrito qué es, y eso sale como título de su hoja.

const rotulo = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 3 };
const cuando = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }) : "");

/**
 * @param c         la cotización, con sus `anexos`
 * @param editable  se pueden agregar, describir y quitar (mientras el cliente no haya contestado)
 * @param guardar   (trabajo) lo corre, vuelve a leer la cotización y dice si algo falló; los botones de la ficha lo esperan
 * @param onAviso   ({ tono, texto }) para decir por qué un archivo no va
 */
export default function AnexosDeCotizacion({ c, editable = false, currentUser = null, guardar, onAviso }) {
  const anexos = [...(c.anexos || [])].sort((a, b) => (Number(a.orden) || 0) - (Number(b.orden) || 0) || Number(a.id) - Number(b.id));
  const [enlaces, setEnlaces] = useState({});
  const [subiendo, setSubiendo] = useState("");
  const [porQuitar, setPorQuitar] = useState(null);
  const casillero = useRef(null);

  // Los enlaces para verlos: se piden de nuevo solo cuando cambia la lista.
  const lista = useRef(anexos);
  useEffect(() => { lista.current = anexos; });
  const cuales = anexos.map(a => a.id).join(",");
  useEffect(() => {
    let vivo = true;
    if (!cuales) { setEnlaces({}); return undefined; }
    enlacesDeAnexos(lista.current).then(m => { if (vivo) setEnlaces(m); }, () => {});
    return () => { vivo = false; };
  }, [cuales]);

  const subir = async archivos => {
    const elegidos = [...(archivos || [])];
    if (!elegidos.length || subiendo) return;
    let orden = anexos.reduce((m, a) => Math.max(m, Number(a.orden) || 0), 0), noFue = "";
    for (const archivo of elegidos) {
      const noVa = porQueNoVa(archivo);
      if (noVa) { noFue = noVa; continue; }
      setSubiendo(archivo.name || "el archivo");
      await guardar(() => subirAnexoDeCotizacion(c, archivo, currentUser, ++orden));
    }
    setSubiendo("");
    if (casillero.current) casillero.current.value = "";
    if (noFue) onAviso?.({ tono: "ojo", texto: noFue });
  };

  if (!anexos.length && !editable) return null;
  return (
    <div className="anexos-de-la-cotizacion" style={{ marginTop: 12 }}>
      <div style={rotulo}>ANEXOS · salen detrás de la cotización, en el mismo PDF{anexos.length ? ` · ${anexos.length}` : ""}</div>
      {anexos.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
          {anexos.map((a, i) => {
            const enlace = enlaces[a.id], pdf = esPdfGuardado(a);
            return (
              <div key={a.id} className="anexo-de-la-cotizacion" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", background: colors.surface,
                border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 8 }}>
                <a href={enlace || undefined} target="_blank" rel="noopener noreferrer" title={enlace ? "Abrirlo" : "Cargando…"}
                  style={{ flex: "0 0 auto", width: 116, height: 84, display: "flex", alignItems: "center", justifyContent: "center", background: colors.bg,
                    border: `1px solid ${colors.border}`, borderRadius: 6, overflow: "hidden", textDecoration: "none", color: colors.inkSoft, fontSize: 13, fontWeight: 700 }}>
                  {/* La foto, entera en su cuadro: nunca recortada. */}
                  {pdf || !enlace ? (pdf ? "PDF" : "…") : <img src={enlace} alt={a.descripcion || a.nombre || `Anexo ${i + 1}`} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }} />}
                </a>
                <div style={{ flex: "1 1 220px", minWidth: 180 }}>
                  <div style={{ fontSize: 12, color: colors.muted, marginBottom: 2 }}>Anexo {i + 1}{pdf ? " · PDF: van todas sus hojas" : " · foto"}</div>
                  <CampoTexto valor={a.descripcion} deshabilitado={!editable} placeholder="Qué es: foto referencial, plano de…" ariaLabel={`Qué es el anexo ${i + 1}`}
                    onGuardar={v => guardar(() => guardarAnexoDeCotizacion(a.id, v))} />
                  <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 3, overflowWrap: "anywhere" }}>
                    {[a.nombre, a.autor_nombre, cuando(a.created_at)].filter(Boolean).join(" · ")}
                  </div>
                </div>
                {editable && (porQuitar === a.id
                  ? <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <Boton tono="mal" chico onClick={async () => { setPorQuitar(null); await guardar(() => quitarAnexoDeCotizacion(a)); }}>Sí, quitar</Boton>
                    <Boton tono="borde" chico onClick={() => setPorQuitar(null)}>No</Boton>
                  </span>
                  : <Boton tono="borde" chico onClick={() => setPorQuitar(a.id)}>Quitar</Boton>)}
              </div>
            );
          })}
        </div>
      )}
      {editable && <>
        <input ref={casillero} type="file" accept={ANEXOS_QUE_VAN} multiple style={{ display: "none" }} aria-label="Elegir la foto o el plano del anexo"
          onChange={e => subir(e.target.files)} />
        <Boton tono="borde" ocupado={!!subiendo} onClick={() => casillero.current?.click()}>{subiendo ? `Subiendo ${subiendo}…` : "+ Agregar foto o plano"}</Boton>
        <span style={{ fontSize: 11.5, color: colors.muted, marginLeft: 8 }}>Fotos (JPG o PNG) o PDF.</span>
      </>}
    </div>
  );
}
