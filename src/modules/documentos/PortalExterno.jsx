import { useState, useEffect, useCallback } from "react";
import { Download, Eye, FileText, Box, Image as Foto, MessageSquare, Send } from "lucide-react";
import { colors } from "../../theme/colors";
import { ESTADOS, EMISIONES, pesoDice } from "./reglas";

// LA PÁGINA DE ALGUIEN DE AFUERA: un consultor, un contratista.
//
// Se abre con su enlace (…/?docs=LLAVE), sin cuenta ni PIN. Ve los documentos
// que se le eligieron, en su revisión vigente, los descarga y los comenta. No
// ve nada más de FOREMAN: todo lo que aparece acá lo entrega el servidor
// después de comprobar la llave (api/_externo.js).
//
// Hernán, 1/12/2026: «los externos solo ven archivos elegidos»; «Ing. Pérez
// puede verlo, comentarlos»; «deben poder ver comentarios de planos».

const ICONO = { cad: Box, imagen: Foto };
const fecha = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "numeric" }) : "");
const fechaHora = f => (f ? new Date(f).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const TONO = { success: colors.success, warning: colors.warning, info: colors.brand, muted: colors.muted };

async function pedir(llave, cuerpo) {
  try {
    const r = await fetch("/api/documentos?hace=externo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ llave, ...cuerpo }) });
    const d = await r.json().catch(() => ({}));
    return r.ok ? d : { error: d.error || "No se pudo abrir. Probá de nuevo en un momento." };
  } catch {
    return { error: "No hay conexión. Probá de nuevo." };
  }
}

const boton = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "7px 11px", fontSize: 12.5, fontWeight: 600, color: colors.ink, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 6 };

export default function PortalExterno({ token }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [avisos, setAvisos] = useState({});
  const [abriendo, setAbriendo] = useState(null);
  const [textos, setTextos] = useState({});
  const [enviando, setEnviando] = useState(null);

  const cargar = useCallback(async () => {
    const d = await pedir(token, { que: "ver" });
    if (d.error) { setError(d.error); return; }
    setDatos(d);
  }, [token]);
  useEffect(() => { document.title = "Documentos · FOREMAN"; cargar(); }, [cargar]);

  // El aviso de cada documento sale al lado de sus botones: arriba de la
  // página, quien está mirando el cuarto documento no lo ve.
  const avisar = (documento, texto) => setAvisos(v => ({ ...v, [documento.id]: texto }));

  async function abrir(documento, cual, bajar) {
    if (abriendo) return;
    avisar(documento, ""); setAbriendo(`${documento.id}-${cual}-${bajar ? "b" : "v"}`);
    // Para ver, la pestaña se abre YA, en el mismo toque, y después se la manda
    // al archivo: si se abre cuando llega la respuesta, el navegador la bloquea.
    // Sin «noopener»: con eso el navegador abre la pestaña pero no deja
    // mandarla a ningún lado, y queda en blanco (1/12/2026).
    const pestana = bajar ? null : window.open("", "_blank");
    const d = await pedir(token, { que: "archivo", documentoId: documento.id, cual, bajar });
    setAbriendo(null);
    if (d.error) { if (pestana) pestana.close(); avisar(documento, d.error); return; }
    if (bajar) {
      // Un enlace con «descargar»: baja el archivo sin sacar a la persona de la página.
      const a = document.createElement("a");
      a.href = d.url; a.download = d.nombre || ""; a.rel = "noreferrer";
      document.body.appendChild(a); a.click(); a.remove();
      return;
    }
    if (pestana) { try { pestana.opener = null; } catch { /* no importa */ } pestana.location.href = d.url; }
    else window.location.href = d.url;   // el navegador no dejó abrir otra pestaña: se abre en esta
  }

  async function comentar(documento) {
    const texto = (textos[documento.id] || "").trim();
    if (!texto || enviando) return;
    setEnviando(documento.id); avisar(documento, "");
    const d = await pedir(token, { que: "comentar", documentoId: documento.id, texto });
    setEnviando(null);
    if (d.error) { avisar(documento, d.error); return; }
    setTextos(t => ({ ...t, [documento.id]: "" }));
    setDatos(v => ({ ...v, documentos: v.documentos.map(x => (x.id === documento.id ? { ...x, comentarios: [...x.comentarios, d.comentario] } : x)) }));
  }

  const marco = hijo => (
    <div style={{ minHeight: "100vh", background: colors.bg, fontFamily: colors.font, padding: "22px 14px 50px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, color: colors.brand, marginBottom: 10 }}>FOREMAN · DOCUMENTOS</div>
        {hijo}
      </div>
    </div>
  );

  if (error) return marco(<div role="alert" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 22, fontSize: 14, color: colors.ink, lineHeight: 1.6 }}>{error}</div>);
  if (!datos) return marco(<div style={{ color: colors.muted, fontSize: 13, padding: "40px 0", textAlign: "center" }}>Cargando…</div>);

  return marco(
    <div className="portal-externo">
      <div style={{ fontSize: 21, fontWeight: 700, color: colors.ink }}>{datos.proyecto}</div>
      <div style={{ fontSize: 12.5, color: colors.inkSoft, margin: "3px 0 16px", lineHeight: 1.5 }}>
        Para {datos.quien.nombre}{datos.quien.empresa ? ` · ${datos.quien.empresa}` : ""}.
        {datos.quien.vence_el ? ` Este enlace vale hasta el ${fecha(`${datos.quien.vence_el}T12:00:00`)}.` : ""} Es personal: no lo reenvíes.
      </div>

      {!datos.documentos.length && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 22, fontSize: 13, color: colors.muted, textAlign: "center" }}>Todavía no te compartieron ningún documento.</div>
      )}

      {datos.documentos.map(d => {
        const r = d.revision;
        const Icono = ICONO[r?.archivo?.tipo] || FileText;
        const estado = r ? ESTADOS[r.estado] : null;
        return (
          <div key={d.id} className="documento-del-externo" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              {r?.miniatura
                ? <img src={r.miniatura} alt="" style={{ width: 92, height: 92, objectFit: "cover", objectPosition: "top", borderRadius: 8, border: `1px solid ${colors.border}`, flexShrink: 0 }} />
                : <div style={{ width: 92, height: 92, borderRadius: 8, background: colors.neutralSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icono size={26} color={colors.muted} /></div>}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: colors.brand }}>{d.codigo}</div>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: colors.ink, lineHeight: 1.3 }}>{d.titulo}</div>
                <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>{d.disciplina}</div>
                {r ? (
                  <>
                    <div style={{ fontSize: 12.5, color: colors.ink, marginTop: 7 }}>
                      <b>Rev. {r.revision}</b> · <span style={{ color: TONO[estado?.tono] || colors.inkSoft, fontWeight: 600 }}>{estado?.dice || r.estado}</span> · {EMISIONES[r.emision]?.corto} · {fecha(r.fecha)}
                    </div>
                    {r.nota && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 3, lineHeight: 1.5 }}>{r.nota}</div>}
                    <div style={{ fontSize: 11, color: colors.muted, marginTop: 3 }}>{r.archivo?.nombre}{r.archivo?.tamano ? ` · ${pesoDice(r.archivo.tamano)}` : ""}</div>
                    <div style={{ display: "flex", gap: 6, marginTop: 9, flexWrap: "wrap" }}>
                      {(r.tienePdf || ["pdf", "imagen"].includes(r.archivo?.tipo)) && (
                        <button style={boton} disabled={!!abriendo} onClick={() => abrir(d, r.tienePdf ? "pdf" : "original", false)}><Eye size={13} /> {abriendo === `${d.id}-${r.tienePdf ? "pdf" : "original"}-v` ? "Abriendo…" : "Ver"}</button>
                      )}
                      <button style={boton} disabled={!!abriendo} onClick={() => abrir(d, "original", true)}><Download size={13} /> {abriendo === `${d.id}-original-b` ? "Descargando…" : r.tienePdf ? "Descargar el original" : "Descargar"}</button>
                      {r.tienePdf && <button style={boton} disabled={!!abriendo} onClick={() => abrir(d, "pdf", true)}><Download size={13} /> {abriendo === `${d.id}-pdf-b` ? "Descargando…" : "Descargar el PDF"}</button>}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: 12.5, color: colors.muted, marginTop: 7 }}>Todavía no tiene una revisión compartida.</div>
                )}
              </div>
            </div>

            {avisos[d.id] && <div role="alert" style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "8px 11px", marginTop: 10, lineHeight: 1.5 }}>{avisos[d.id]}</div>}

            <div className="comentarios" style={{ marginTop: 13, paddingTop: 11, borderTop: `1px solid ${colors.neutralSoft}` }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 6, display: "flex", alignItems: "center", gap: 5 }}>
                <MessageSquare size={12} /> COMENTARIOS{d.comentarios.length ? ` · ${d.comentarios.length}` : ""}
              </div>
              {d.comentarios.map(c => (
                <div key={c.id} className="comentario" style={{ background: c.mio ? colors.brandSoft : colors.bg, borderRadius: 8, padding: "7px 10px", marginBottom: 6 }}>
                  <div style={{ fontSize: 11, color: colors.inkSoft, marginBottom: 2 }}>
                    <b>{c.mio ? "Vos" : c.autor}</b>{c.deAfuera || c.mio ? "" : " · equipo del proyecto"}{c.revision ? ` · sobre la rev. ${c.revision}` : ""} · {fechaHora(c.fecha)}
                  </div>
                  <div style={{ fontSize: 13, color: colors.ink, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{c.texto}</div>
                </div>
              ))}
              <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
                <textarea aria-label={`Comentario sobre ${d.codigo}`} rows={2} value={textos[d.id] || ""} onChange={e => setTextos(t => ({ ...t, [d.id]: e.target.value }))}
                  placeholder="Escribí tu comentario u observación…" maxLength={4000}
                  style={{ flex: 1, border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 13, fontFamily: colors.font, resize: "vertical", background: "#fff", color: colors.ink }} />
                <button style={{ ...boton, background: colors.brand, color: "#fff", border: "none", opacity: (textos[d.id] || "").trim() && !enviando ? 1 : 0.5 }}
                  disabled={!(textos[d.id] || "").trim() || !!enviando} onClick={() => comentar(d)}>
                  <Send size={13} /> {enviando === d.id ? "Enviando…" : "Enviar"}
                </button>
              </div>
            </div>
          </div>
        );
      })}

      <div style={{ fontSize: 11, color: colors.muted, marginTop: 18, lineHeight: 1.6 }}>
        Se muestra siempre la revisión vigente de cada documento. Lo que comentes lo ve el equipo del proyecto y quienes tengan acceso a ese mismo documento.
      </div>
    </div>
  );
}
