import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { Download, Eye, FileText, Box, Image as Foto, MessageSquare, Send, Upload } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import { ESTADOS, EMISIONES, pesoDice, porQueNoEntra } from "./reglas";

// LA PÁGINA DE ALGUIEN DE AFUERA: un consultor, un contratista.
//
// Se abre con su enlace (…/?docs=LLAVE), sin cuenta ni PIN. Ve los documentos
// que se le eligieron, en su revisión vigente, los descarga y los comenta. No
// ve nada más de FOREMAN: todo lo que aparece acá lo entrega el servidor
// después de comprobar la llave (api/_externo.js).
//
// Hernán, 1/12/2026: «los externos solo ven archivos elegidos»; «Ing. Pérez
// puede verlo, comentarlos»; «deben poder ver comentarios de planos».
//
// Desde el 16/12/2026, por este mismo enlace ve también las listas de entrega
// (el punch list) donde tiene puntos a cargo: van arriba de sus documentos, y
// se cargan recién cuando hay alguna.

const ListaDelExterno = lazy(() => import("../observaciones/entrega/ListaDelExterno"));
// Desde el 26/12/2026, también el contrato de Liquidaciones que el equipo le
// mostró, con sus planillas ya enviadas. Se carga recién cuando hay alguno.
const PlanillasDelExterno = lazy(() => import("./liquidacion/PlanillasDelExterno"));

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

// En qué quedó lo que subió el externo.
const SUBIDO = {
  recibido: { dice: "Esperando revisión", color: colors.warning },
  aceptado: { dice: "Aceptado", color: colors.success },
  devuelto: { dice: "Devuelto", color: colors.danger },
};

const boton = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "7px 11px", fontSize: 12.5, fontWeight: 600, color: colors.ink, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 6 };

export default function PortalExterno({ token }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [avisos, setAvisos] = useState({});
  const [abriendo, setAbriendo] = useState(null);
  const [textos, setTextos] = useState({});
  const [enviando, setEnviando] = useState(null);
  // Con una planilla de liquidación abierta, lo demás de la página se guarda: queda como estaba al volver.
  const [enPlanilla, setEnPlanilla] = useState(false);

  // Subir: { [documentoId | "nuevo"]: { archivo, nota, titulo } } y cuál está subiendo.
  const [subidas, setSubidas] = useState({});
  const [subiendo, setSubiendo] = useState(null);

  const cargar = useCallback(async () => {
    const d = await pedir(token, { que: "ver" });
    if (d.error) { setError(d.error); return; }
    setDatos(d);
    // Quien entra solo por su lista de entrega, o solo por sus planillas, no tiene que leer «Documentos» en la pestaña.
    const hay = [(d.documentos || []).length && "Documentos", (d.entregas || []).length && "Lista de entrega", (d.liquidaciones || []).length && "Planillas de liquidación"].filter(Boolean);
    // Y quien entra por un enlace solo de Liquidaciones (migración 531) tampoco lo lee cuando todavía no tiene ninguna planilla.
    if (hay.length) document.title = hay.length === 1 ? `${hay[0]} · FOREMAN` : "FOREMAN";
    else if (d.solo_liquidaciones) document.title = "Planillas de liquidación · FOREMAN";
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

  const ponerSubida = (clave, cambio) => setSubidas(v => ({ ...v, [clave]: cambio ? { nota: "", titulo: "", archivo: null, ...v[clave], ...cambio } : undefined }));

  // Subir un archivo: una actualización de `documento`, o uno nuevo si no hay documento.
  // El archivo va directo al depósito con un permiso de un solo uso que da el
  // servidor; después se le avisa que terminó, y queda en Recibidos.
  async function subir(documento) {
    const clave = documento ? documento.id : "nuevo";
    const s = subidas[clave];
    if (!s?.archivo || subiendo) return;
    const donde = documento || { id: "nuevo" };
    if (!documento && !s.titulo.trim()) { avisar(donde, "Falta decir qué es el archivo."); return; }
    const noEntra = porQueNoEntra(s.archivo, datos.topeMb);
    if (noEntra) { avisar(donde, noEntra); return; }
    avisar(donde, ""); setSubiendo(clave);
    const comun = { nombre: s.archivo.name, tamano: s.archivo.size };
    const permiso = await pedir(token, { que: "subir-permiso", ...comun });
    if (permiso.error) { setSubiendo(null); avisar(donde, permiso.error); return; }
    const { error } = await supabase.storage.from("task-files").uploadToSignedUrl(permiso.ruta, permiso.token, s.archivo);
    if (error) { setSubiendo(null); avisar(donde, "El archivo no terminó de subir. Revisá la conexión y probá de nuevo."); return; }
    const listo = await pedir(token, { que: "subir-listo", ruta: permiso.ruta, documentoId: documento?.id ?? null, titulo: s.titulo, nota: s.nota, ...comun });
    setSubiendo(null);
    if (listo.error) { avisar(donde, listo.error); return; }
    ponerSubida(clave, null);
    if (listo.subido) setDatos(v => ({ ...v, subidos: [listo.subido, ...(v.subidos || [])] }));
    avisar(donde, "Listo, subió. El equipo lo revisa y te avisa: mientras tanto, la revisión vigente no cambia.");
  }

  // La cajita para elegir el archivo y escribir la nota.
  const cajaDeSubida = (documento) => {
    const clave = documento ? documento.id : "nuevo";
    const s = subidas[clave];
    if (!s) return null;
    return (
      <div className="caja-de-subida" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 10 }}>
        {!documento && (
          <input aria-label="Qué es el archivo" value={s.titulo} onChange={e => ponerSubida(clave, { titulo: e.target.value })} placeholder="¿Qué es? «Memoria de cálculo», «Detalle de anclajes»…"
            style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 13, fontFamily: colors.font, marginBottom: 7 }} />
        )}
        <label style={{ ...boton, width: "100%", boxSizing: "border-box", justifyContent: "center", borderStyle: "dashed", padding: "10px" }}>
          <Upload size={14} /> {s.archivo ? `${s.archivo.name} · ${pesoDice(s.archivo.size)}` : "Elegir el archivo"}
          <input aria-label={`Archivo para ${documento?.codigo || "un documento nuevo"}`} type="file" style={{ display: "none" }}
            onChange={e => { const f = e.target.files?.[0] || null; e.target.value = ""; if (f) ponerSubida(clave, { archivo: f }); }} />
        </label>
        <textarea aria-label={`Nota para ${documento?.codigo || "un documento nuevo"}`} rows={2} value={s.nota} onChange={e => ponerSubida(clave, { nota: e.target.value })} maxLength={2000}
          placeholder="¿Qué cambió o qué es? (opcional)" style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 10px", fontSize: 13, fontFamily: colors.font, resize: "vertical", marginTop: 7 }} />
        <div style={{ display: "flex", gap: 6, marginTop: 7, alignItems: "center", flexWrap: "wrap" }}>
          <button style={{ ...boton, background: colors.brand, color: "#fff", border: "none", opacity: s.archivo && !subiendo ? 1 : 0.5 }} disabled={!s.archivo || !!subiendo} onClick={() => subir(documento)}>
            <Upload size={13} /> {subiendo === clave ? "Subiendo…" : "Subir"}
          </button>
          <button style={boton} disabled={!!subiendo} onClick={() => ponerSubida(clave, null)}>Cancelar</button>
          <span style={{ fontSize: 11, color: colors.muted }}>Hasta {datos.topeMb} MB. No reemplaza nada hasta que el equipo lo acepte.</span>
        </div>
      </div>
    );
  };

  // Qué trae este enlace: si es una sola cosa, el encabezado la nombra.
  const queHay = [datos?.documentos?.length && "DOCUMENTOS", datos?.entregas?.length && "LISTA DE ENTREGA", datos?.liquidaciones?.length && "PLANILLAS DE LIQUIDACIÓN"].filter(Boolean);

  const marco = hijo => (
    <div style={{ minHeight: "100vh", background: colors.bg, fontFamily: colors.font, padding: "22px 14px 50px" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.6, color: colors.brand, marginBottom: 10 }}>
          {queHay.length === 1 ? `FOREMAN · ${queHay[0]}` : queHay.length ? "FOREMAN" : datos?.solo_liquidaciones ? "FOREMAN · PLANILLAS DE LIQUIDACIÓN" : "FOREMAN · DOCUMENTOS"}
        </div>
        {hijo}
      </div>
    </div>
  );

  if (error) return marco(<div role="alert" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 22, fontSize: 14, color: colors.ink, lineHeight: 1.6 }}>{error}</div>);
  if (!datos) return marco(<div style={{ color: colors.muted, fontSize: 13, padding: "40px 0", textAlign: "center" }}>Cargando…</div>);

  // Las listas de entrega donde tiene puntos a cargo: si hay, van primero.
  const conListas = (datos.entregas || []).length > 0;
  // El contrato de Liquidaciones que le mostraron, con sus planillas: va después de las listas.
  const conPlanillas = (datos.liquidaciones || []).length > 0;
  // El enlace del proveedor, que es solo de Liquidaciones (migración 531): acá no se habla de documentos.
  const soloPlanillas = datos.solo_liquidaciones === true;
  const loDemas = { display: enPlanilla ? "none" : undefined };

  return marco(
    <div className="portal-externo">
      <div style={loDemas}>
      <div style={{ fontSize: 21, fontWeight: 700, color: colors.ink }}>{datos.proyecto}</div>
      <div style={{ fontSize: 12.5, color: colors.inkSoft, margin: "3px 0 16px", lineHeight: 1.5 }}>
        Para {datos.quien.nombre}{datos.quien.empresa ? ` · ${datos.quien.empresa}` : ""}.
        {datos.quien.vence_el ? ` Este enlace vale hasta el ${fecha(`${datos.quien.vence_el}T12:00:00`)}.` : ""} Es personal: no lo reenvíes.
      </div>

      {conListas && (
        <Suspense fallback={<div style={{ color: colors.muted, fontSize: 13, padding: "14px 0" }}>Cargando la lista…</div>}>
          <ListaDelExterno entregas={datos.entregas} pedir={cuerpo => pedir(token, cuerpo)} />
        </Suspense>
      )}
      </div>

      {conPlanillas && (
        <Suspense fallback={<div style={{ color: colors.muted, fontSize: 13, padding: "14px 0" }}>Cargando las planillas…</div>}>
          <PlanillasDelExterno liquidaciones={datos.liquidaciones} pedir={cuerpo => pedir(token, cuerpo)} proyecto={datos.proyecto} onAbierta={setEnPlanilla} />
        </Suspense>
      )}

      <div style={loDemas}>
      {(conListas || conPlanillas) && datos.documentos.length > 0 && <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, margin: "4px 0 8px" }}>DOCUMENTOS</div>}

      {!datos.documentos.length && !conListas && !conPlanillas && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 22, fontSize: 13, color: colors.muted, textAlign: "center" }}>{soloPlanillas ? "Todavía no hay ninguna planilla para ver. Cuando haya una, aparece acá, en este mismo enlace." : datos.quien.puede_subir ? "Todavía no te compartieron ningún documento para ver. Podés subir los tuyos acá abajo." : "Todavía no te compartieron ningún documento."}</div>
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
                    {r.otraEnPreparacion && <div style={{ fontSize: 12, color: colors.warning, marginTop: 3 }}>Hay una revisión más nueva en preparación. Esta es la última que se compartió.</div>}
                    <div style={{ fontSize: 11, color: colors.muted, marginTop: 3 }}>{r.archivo?.nombre}{r.archivo?.tamano ? ` · ${pesoDice(r.archivo.tamano)}` : ""}</div>
                    <div style={{ display: "flex", gap: 6, marginTop: 9, flexWrap: "wrap" }}>
                      {(r.tienePdf || ["pdf", "imagen"].includes(r.archivo?.tipo)) && (
                        <button style={boton} disabled={!!abriendo} onClick={() => abrir(d, r.tienePdf ? "pdf" : "original", false)}><Eye size={13} /> {abriendo === `${d.id}-${r.tienePdf ? "pdf" : "original"}-v` ? "Abriendo…" : "Ver"}</button>
                      )}
                      <button style={boton} disabled={!!abriendo} onClick={() => abrir(d, "original", true)}><Download size={13} /> {abriendo === `${d.id}-original-b` ? "Descargando…" : r.tienePdf ? "Descargar el original" : "Descargar"}</button>
                      {r.tienePdf && <button style={boton} disabled={!!abriendo} onClick={() => abrir(d, "pdf", true)}><Download size={13} /> {abriendo === `${d.id}-pdf-b` ? "Descargando…" : "Descargar el PDF"}</button>}
                      {datos.quien.puede_subir && !subidas[d.id] && <button style={boton} onClick={() => ponerSubida(d.id, {})}><Upload size={13} /> Subir una actualización</button>}
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 12.5, color: colors.muted, marginTop: 7, lineHeight: 1.5 }}>El archivo todavía no está disponible: el equipo del proyecto lo está preparando. Podés dejar un comentario acá abajo.</div>
                    {datos.quien.puede_subir && !subidas[d.id] && <button style={{ ...boton, marginTop: 8 }} onClick={() => ponerSubida(d.id, {})}><Upload size={13} /> Subir una actualización</button>}
                  </>
                )}
              </div>
            </div>

            {cajaDeSubida(d)}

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

      {datos.quien.puede_subir && (
        <div className="subir-nuevo" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink }}>¿Tenés otro documento para entregar?</div>
          <div style={{ fontSize: 12, color: colors.muted, margin: "2px 0 9px", lineHeight: 1.5 }}>Subilo acá. El equipo lo recibe, lo revisa y le pone su código.</div>
          {!subidas.nuevo && <button style={boton} onClick={() => ponerSubida("nuevo", {})}><Upload size={13} /> Subir un documento nuevo</button>}
          {cajaDeSubida(null)}
          {avisos.nuevo && <div role="alert" style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: 8, padding: "8px 11px", marginTop: 10, lineHeight: 1.5 }}>{avisos.nuevo}</div>}
        </div>
      )}

      {!!(datos.subidos || []).length && (
        <div className="lo-que-subiste" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 14, marginBottom: 12 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 6 }}>LO QUE SUBISTE</div>
          {datos.subidos.map(x => (
            <div key={x.id} className="subido" style={{ padding: "7px 0", borderTop: `1px solid ${colors.neutralSoft}`, fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
              <b>{x.de}</b> · {x.nombre}{x.tamano ? ` · ${pesoDice(x.tamano)}` : ""} · <span style={{ color: SUBIDO[x.estado]?.color, fontWeight: 600 }}>{SUBIDO[x.estado]?.dice || x.estado}</span>
              <span style={{ color: colors.muted }}> · {fechaHora(x.fecha)}</span>
              {x.estado === "devuelto" && x.motivo && <div style={{ color: colors.danger }}>Motivo: {x.motivo}</div>}
            </div>
          ))}
        </div>
      )}

      {!soloPlanillas && (datos.documentos.length > 0 || (!conListas && !conPlanillas)) && (
        <div style={{ fontSize: 11, color: colors.muted, marginTop: 18, lineHeight: 1.6 }}>
          Se muestra siempre la revisión vigente de cada documento. Lo que comentes lo ve el equipo del proyecto y quienes tengan acceso a ese mismo documento.
        </div>
      )}
      </div>
    </div>
  );
}
