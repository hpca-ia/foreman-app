import { useState, useEffect, useCallback, useRef } from "react";
import { colors } from "../../theme/colors";
import { Chip, Boton, CampoTexto, CampoNumero, CampoFecha, th, td, num } from "../liquidaciones/piezas";
import { mostrarPdf } from "../../lib/abrirPdf";
import {
  plata, pct, estadoDe, codigoDe, totales, totalDeLinea, valeHasta, vencida, fechaLarga, queFalta, queFaltaParaElCorreo,
  quePuede, nombreDelPdf, tituloDelEnvio, mensajeDelEnvio, lineasQueValen,
} from "./cotizacionSimple.js";
import {
  SIN_244, cargarCotizaciones, crearCotizacion, guardarCotizacion, agregarLineaDeCotizacion, guardarLineaDeCotizacion,
  borrarLineaDeCotizacion, borrarCotizacion, anotarEnvio, anotarRespuesta, guardarNotaDeLaRespuesta, deshacerRespuesta,
  pasarAOrdenDeCambio, enlaceDelPdf, mandarPorCorreo,
} from "./cotizacionSimpleEnLaBase.js";
import { codigoDe as codigoDeLaOrden } from "./nombreOrden";

// LAS COTIZACIONES SIMPLES DEL PROYECTO, junto a sus órdenes de cambio.
//
// Hernán, 29/12/2026: «hay veces que se debe mandar cotizaciones muy simples.
// No es un presupuesto sino algo de pocas líneas… algo más pequeño adentro de
// cada proyecto. Luego esa misma aprobada puede pasar a una orden de cambio».
//
// Pocas líneas, su total y un PDF de una hoja. Se guarda sola, casilla por
// casilla. Cuando el cliente dice que sí se anota acá, a mano, y con un toque
// pasa a orden de cambio con las mismas líneas. Si dice que no, queda anotado
// y no gastó un número de orden de cambio ni tocó el control.

const cuando = f => (f ? new Date(f).toLocaleDateString("es-EC", { day: "numeric", month: "long", timeZone: "America/Guayaquil" }) : "");

/** ¿El aparato sabe compartir un archivo? El iPad y el teléfono sí: así va el PDF mismo a WhatsApp. */
function dejaCompartir(archivo) {
  try { return typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [archivo] }); }
  catch { return false; }
}
/** ¿Es una computadora? Sin pantalla táctil y sin nombre de teléfono. El iPad se presenta como Mac, pero es táctil. */
function enComputadora() {
  if (typeof navigator === "undefined") return false;
  return !(Number(navigator.maxTouchPoints) > 0) && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}
const enlaceDeWhatsapp = (texto, computadora) => `${computadora ? "whatsapp://send?text=" : "https://wa.me/?text="}${encodeURIComponent(texto)}`;

const rotulo = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 3 };
const TONO_DEL_AVISO = { mal: colors.danger, ojo: colors.warning, ok: colors.success };

function Dato({ titulo, ancho = 160, crece = false, children }) {
  return (
    <label style={{ display: "block", flex: crece ? "2 1 260px" : `1 1 ${ancho}px`, minWidth: Math.min(ancho, 150), maxWidth: crece ? "none" : ancho + 80 }}>
      <div style={rotulo}>{titulo}</div>
      {children}
    </label>
  );
}

/** La fila vacía del final: al escribir qué es y salir de la casilla, nace la línea. */
function LineaNueva({ onAgregar }) {
  const [vuelta, setVuelta] = useState(0);
  return (
    <tr className="linea-nueva">
      <td style={{ ...td, color: colors.muted }}>+</td>
      <td style={td} colSpan={5}>
        <CampoTexto key={vuelta} valor="" placeholder="Escribí qué se cotiza y salí de la casilla: se agrega la línea" ariaLabel="Línea nueva"
          onGuardar={async v => { if (v) { await onAgregar(v); setVuelta(n => n + 1); } }} />
      </td>
      <td style={td} />
    </tr>
  );
}

function Ficha({ c, proyecto, puedeEditar, ordenes, currentUser, onCambio, onVerOrden, onPasada, onBorrada }) {
  const [ocupado, setOcupado] = useState("");
  const [dicho, setDicho] = useState(null);
  const [porBorrar, setPorBorrar] = useState(false);
  // El PDF listo para WhatsApp en una computadora: el enlace y el botón de bajarlo.
  const [listo, setListo] = useState(null);
  const puede = quePuede(c, puedeEditar);
  const t = totales(c.lineas, c.iva_pct);
  const conIva = Number(c.iva_pct) > 0;
  const hasta = valeHasta(c);
  const orden = c.orden_cambio_id ? ordenes.find(o => Number(o.id) === Number(c.orden_cambio_id)) : null;

  const hecho = async (r, bien = null) => {
    if (r?.error) { setDicho({ tono: "mal", texto: r.error }); return r; }
    await onCambio();
    if (bien) setDicho({ tono: "ok", texto: bien });
    return r || {};
  };
  const hacer = async (clave, trabajo) => {
    if (ocupado) return;
    setDicho(null); setOcupado(clave);
    try { await trabajo(); } catch (e) { setDicho({ tono: "mal", texto: `No se pudo: ${e?.message || "error"}` }); }
    setOcupado("");
  };
  const armar = async () => {
    const { pdfDeCotizacionSimple } = await import("./pdfCotizacionSimple.js");
    return pdfDeCotizacionSimple({ cotizacion: c, lineas: c.lineas, proyecto });
  };
  const nombre = nombreDelPdf(c, proyecto);

  const verPdf = () => hacer("pdf", async () => {
    const falta = queFalta(c, c.lineas);
    if (falta) { setDicho({ tono: "ojo", texto: falta }); return; }
    const como = mostrarPdf(await armar(), nombre);
    if (como === "bajado") setDicho({ tono: "ok", texto: "El PDF se descargó: buscalo en Descargas." });
  });
  const porCorreo = () => hacer("correo", async () => {
    const falta = queFaltaParaElCorreo(c, c.lineas);
    if (falta) { setDicho({ tono: "ojo", texto: falta }); return; }
    const r = await mandarPorCorreo(c, await armar(), nombre);
    if (r.error) { setDicho({ tono: r.vistaPrevia ? "ojo" : "mal", texto: r.vistaPrevia ? "Estás en PRUEBAS: acá no sale ningún correo. En el FOREMAN de verdad se manda con el PDF adjunto." : r.error }); return; }
    await hecho({}, `Se mandó a ${r.correo}, con el PDF adjunto. Si responde, te llega a tu correo.`);
  });
  const porWhatsapp = () => hacer("whatsapp", async () => {
    setListo(null);
    const falta = queFalta(c, c.lineas);
    if (falta) { setDicho({ tono: "ojo", texto: falta }); return; }
    const doc = await armar();
    const titulo = tituloDelEnvio(c, proyecto), texto = mensajeDelEnvio(c, c.lineas, proyecto);
    const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
    if (!enComputadora() && dejaCompartir(archivo)) {
      try {
        await navigator.share({ files: [archivo], title: titulo, text: texto });
        await hecho(await anotarEnvio(c.id, "WhatsApp"), "Quedó anotada como enviada.");
        return;
      } catch (e) { if (e?.name === "AbortError") return; /* si no se pudo compartir, queda el enlace */ }
    }
    // En una computadora WhatsApp no recibe archivos de una página: va el mensaje con un enlace al PDF.
    const e = await enlaceDelPdf(c, doc);
    setListo({ doc, texto: e.url ? `${texto}\nPDF: ${e.url}` : texto, vence: e.vence || null, sinEnlace: e.error || "", computadora: enComputadora() });
  });
  const seAbrioWhatsapp = async () => { await hecho(await anotarEnvio(c.id, "WhatsApp"), "Quedó anotada como enviada."); };
  const responder = aprobo => hacer(aprobo ? "si" : "no", async () => {
    if (aprobo) { const falta = queFalta(c, c.lineas); if (falta) { setDicho({ tono: "ojo", texto: falta }); return; } }
    await hecho(await anotarRespuesta(c.id, aprobo, { quien: currentUser }),
      aprobo ? "Anotado: el cliente la aprobó. Ya puede pasar a orden de cambio." : "Anotado: el cliente no la aprobó. No toca el control ni gasta un número de orden de cambio.");
  });
  const pasar = () => hacer("pasar", async () => {
    const r = await pasarAOrdenDeCambio(c, currentUser);
    if (r.error) { setDicho({ tono: "mal", texto: r.error }); return; }
    await onCambio();
    await onPasada?.(r.orden);
    setDicho({ tono: "ok", texto: `Se creó la orden de cambio ${r.codigo}, en borrador, con las mismas líneas. Completala y aprobala como siempre: recién ahí entra al control.` });
  });

  const lineas = c.lineas || [];
  return (
    <div className="ficha-de-cotizacion" style={{ borderTop: `1px solid ${colors.border}`, padding: "12px 14px 14px", background: colors.bg }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <Dato titulo="TÍTULO: DE QUÉ ES" crece>
          <CampoTexto valor={c.titulo} deshabilitado={!puede.editar} negrita placeholder="Por ejemplo: mesón adicional en la cocina" ariaLabel="Título de la cotización"
            onGuardar={async v => hecho(await guardarCotizacion(c.id, { titulo: v }))} />
        </Dato>
        <Dato titulo="PARA QUIÉN" ancho={200}>
          <CampoTexto valor={c.para_quien} deshabilitado={!puede.editar} placeholder="El cliente" ariaLabel="Para quién"
            onGuardar={async v => hecho(await guardarCotizacion(c.id, { para_quien: v || null }))} />
        </Dato>
        <Dato titulo="CORREO" ancho={220}>
          <CampoTexto valor={c.para_correo} deshabilitado={!puede.editar} placeholder="Para mandársela por correo" ariaLabel="Correo del cliente"
            onGuardar={async v => hecho(await guardarCotizacion(c.id, { para_correo: v || null }))} />
        </Dato>
        <Dato titulo="FECHA" ancho={170}>
          {/* En una caja que corta: en el iPad la casilla de fecha se sale de su columna. */}
          {puede.editar
            ? <div style={{ overflow: "hidden", maxWidth: 170 }}>
              <CampoFecha valor={c.fecha} ariaLabel="Fecha de la cotización"
                onGuardar={async v => (v ? hecho(await guardarCotizacion(c.id, { fecha: v })) : {})} />
            </div>
            : <div style={{ fontSize: 14, color: colors.ink, padding: "4px 0" }}>{fechaLarga(c.fecha)}</div>}
        </Dato>
        <Dato titulo="VALE (DÍAS)" ancho={100}>
          <CampoNumero valor={c.validez_dias} deshabilitado={!puede.editar} decimales={0} ancho={80} ariaLabel="Días de validez"
            onGuardar={async v => hecho(await guardarCotizacion(c.id, { validez_dias: Math.max(0, Math.min(365, Math.round(v))) }))} />
        </Dato>
        <Dato titulo="IVA %" ancho={100}>
          <CampoNumero valor={c.iva_pct} deshabilitado={!puede.editar} ancho={80} ariaLabel="IVA"
            onGuardar={async v => hecho(await guardarCotizacion(c.id, { iva_pct: Math.max(0, Math.min(100, v)) }))} />
        </Dato>
      </div>

      <div style={{ overflowX: "auto", background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
          <thead><tr>
            <th style={{ ...th, width: 26 }}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={{ ...th, width: 70 }}>UND</th>
            <th style={{ ...th, ...num, width: 96 }}>CANTIDAD</th><th style={{ ...th, ...num, width: 108 }}>P. UNITARIO</th>
            <th style={{ ...th, ...num, width: 92 }}>TOTAL</th><th style={{ ...th, width: 34 }} />
          </tr></thead>
          <tbody>
            {lineas.map((l, i) => (
              <tr key={l.id} className="linea-de-cotizacion">
                <td style={{ ...td, color: colors.muted }}>{i + 1}</td>
                <td style={{ ...td, minWidth: 200 }}><CampoTexto valor={l.descripcion} deshabilitado={!puede.editar} ariaLabel="Descripción" celda={{ fila: i, col: "d" }}
                  onGuardar={async v => hecho(await guardarLineaDeCotizacion(l.id, { descripcion: v }))} /></td>
                <td style={td}><CampoTexto valor={l.unidad} deshabilitado={!puede.editar} placeholder="u" ariaLabel="Unidad" celda={{ fila: i, col: "u" }}
                  onGuardar={async v => hecho(await guardarLineaDeCotizacion(l.id, { unidad: v || null }))} /></td>
                <td style={{ ...td, ...num }}><CampoNumero valor={l.cantidad} deshabilitado={!puede.editar} ancho={84} ariaLabel="Cantidad" celda={{ fila: i, col: "c" }}
                  onGuardar={async v => hecho(await guardarLineaDeCotizacion(l.id, { cantidad: v }))} /></td>
                <td style={{ ...td, ...num }}><CampoNumero valor={l.precio_unitario} deshabilitado={!puede.editar} ancho={96} ariaLabel="Precio unitario" celda={{ fila: i, col: "p" }}
                  onGuardar={async v => hecho(await guardarLineaDeCotizacion(l.id, { precio_unitario: v }))} /></td>
                <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(totalDeLinea(l))}</td>
                <td style={td}>{puede.editar && (
                  <button type="button" aria-label={`Quitar la línea ${i + 1}`} onClick={async () => hecho(await borrarLineaDeCotizacion(l.id))}
                    style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 17, padding: 6 }}>×</button>
                )}</td>
              </tr>
            ))}
            {puede.editar && <LineaNueva onAgregar={async v => hecho(await agregarLineaDeCotizacion(c.id, { descripcion: v }, lineas.length + 1))} />}
            {!lineas.length && !puede.editar && <tr><td colSpan={7} style={{ ...td, color: colors.muted }}>Sin líneas.</td></tr>}
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start", marginTop: 12 }}>
        <div style={{ flex: "2 1 300px", minWidth: 240 }}>
          <div style={rotulo}>NOTA · sale en el PDF</div>
          <CampoTexto valor={c.nota} deshabilitado={!puede.editar} multilinea placeholder="Plazo de entrega, forma de pago, lo que no incluye…" ariaLabel="Nota de la cotización"
            onGuardar={async v => hecho(await guardarCotizacion(c.id, { nota: v || null }))} />
        </div>
        <div className="total-de-la-cotizacion" style={{ flex: "1 1 220px", minWidth: 200, maxWidth: 300, marginLeft: "auto", fontSize: 14 }}>
          {conIva && <>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", color: colors.inkSoft }}><span>Subtotal</span><span style={num}>{plata(t.subtotal)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", color: colors.inkSoft }}><span>IVA {pct(c.iva_pct)}</span><span style={num}>{plata(t.iva)}</span></div>
          </>}
          <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0 3px", borderTop: `2px solid ${colors.ink}`, fontWeight: 800, fontSize: 16 }}>
            <span>Total</span><span style={num}>{plata(t.total)}</span>
          </div>
          {!conIva && <div style={{ fontSize: 12, color: colors.muted }}>Los precios no incluyen IVA.</div>}
          {hasta && <div style={{ fontSize: 12, color: vencida(c) ? colors.danger : colors.muted, marginTop: 2 }}>Vale hasta el {fechaLarga(hasta)}{vencida(c) ? ": ya venció" : ""}.</div>}
        </div>
      </div>

      {/* En qué está, con quién y cuándo. */}
      <div className="estado-de-la-cotizacion" style={{ marginTop: 12, fontSize: 13, color: colors.inkSoft, lineHeight: 1.6 }}>
        {c.enviada_at && <div>Se mandó el {cuando(c.enviada_at)}{c.enviada_a ? ` · ${c.enviada_a === "WhatsApp" ? "por WhatsApp" : `a ${c.enviada_a}`}` : ""}.</div>}
        {(c.estado === "aprobada" || c.estado === "no_aprobada") && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span>{c.estado === "aprobada" ? "El cliente la aprobó" : "El cliente no la aprobó"}{c.resuelta_at ? ` · anotado el ${cuando(c.resuelta_at)}` : ""}{c.resuelta_nombre ? ` por ${c.resuelta_nombre}` : ""}.</span>
            <span style={{ flex: "1 1 240px", minWidth: 200, maxWidth: 420 }}>
              <CampoTexto valor={c.resuelta_nota} deshabilitado={!puedeEditar} placeholder="Cómo lo dijo: por WhatsApp, en la reunión del…" ariaLabel="Nota de la respuesta"
                onGuardar={async v => hecho(await guardarNotaDeLaRespuesta(c.id, v))} />
            </span>
          </div>
        )}
        {c.orden_cambio_id && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span>Ya pasó a la orden de cambio <strong>{orden ? codigoDeLaOrden(orden) : ""}</strong>{orden ? ` (${orden.estado === "aprobada" ? "aprobada: ya cuenta en el control" : orden.estado === "enviada" ? "enviada" : orden.estado === "rechazada" ? "rechazada" : "en borrador"})` : ""}.</span>
            {orden && onVerOrden && <Boton tono="borde" chico onClick={() => onVerOrden(orden.id)}>Ver la orden</Boton>}
          </div>
        )}
      </div>

      {puedeEditar && (
        <div className="acciones-de-la-cotizacion" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
          <Boton tono="borde" ocupado={ocupado === "pdf"} onClick={verPdf}>{ocupado === "pdf" ? "Armando…" : "Ver el PDF"}</Boton>
          {puede.mandar && <>
            <Boton tono="brand" ocupado={ocupado === "correo"} apagado={!!queFaltaParaElCorreo(c, lineas)} onClick={porCorreo}>{ocupado === "correo" ? "Mandando…" : "Mandar por correo"}</Boton>
            <Boton tono="brand" ocupado={ocupado === "whatsapp"} apagado={!!queFalta(c, lineas)} onClick={porWhatsapp}>{ocupado === "whatsapp" ? "Armando el PDF…" : "Mandar por WhatsApp"}</Boton>
          </>}
          {puede.responder && <>
            <span style={{ width: 1, alignSelf: "stretch", background: colors.border, margin: "0 2px" }} />
            <Boton tono="ok" ocupado={ocupado === "si"} apagado={!!queFalta(c, lineas)} onClick={() => responder(true)}>El cliente aprobó</Boton>
            <Boton tono="borde" ocupado={ocupado === "no"} onClick={() => responder(false)}>No la aprobó</Boton>
          </>}
          {puede.pasar && <Boton tono="ok" ocupado={ocupado === "pasar"} onClick={pasar}>{ocupado === "pasar" ? "Pasando…" : "Pasar a orden de cambio"}</Boton>}
          {puede.deshacer && <Boton tono="borde" ocupado={ocupado === "deshacer"} onClick={() => hacer("deshacer", async () => { await hecho(await deshacerRespuesta(c), "Volvió a esperar la respuesta del cliente."); })}>Deshacer la respuesta</Boton>}
          {puede.borrar && (porBorrar
            ? <>
              <Boton tono="mal" ocupado={ocupado === "borrar"} onClick={() => hacer("borrar", async () => { const r = await borrarCotizacion(c.id); if (r.error) setDicho({ tono: "mal", texto: r.error }); else await onBorrada(); })}>Sí, borrar este borrador</Boton>
              <Boton tono="borde" onClick={() => setPorBorrar(false)}>No borrar</Boton>
            </>
            : <Boton tono="borde" onClick={() => setPorBorrar(true)} style={{ marginLeft: "auto" }}>Borrar</Boton>)}
        </div>
      )}

      {listo && (
        <div className="whatsapp-listo" style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 13, color: colors.inkSoft }}>
          <a href={enlaceDeWhatsapp(listo.texto, listo.computadora)} target={listo.computadora ? undefined : "_blank"} rel="noopener noreferrer" onClick={seAbrioWhatsapp}
            style={{ display: "inline-block", background: colors.success, color: "#fff", borderRadius: 8, padding: "9px 14px", fontWeight: 600, fontSize: 13.5, textDecoration: "none" }}>
            Abrir WhatsApp con el mensaje
          </a>
          <Boton tono="borde" onClick={() => { try { listo.doc.save(nombre); } catch { setDicho({ tono: "mal", texto: "No se pudo descargar el PDF." }); } }}>Descargar el PDF</Boton>
          <span style={{ flex: "1 1 260px" }}>
            {listo.sinEnlace
              ? `No se pudo armar el enlace al PDF (${listo.sinEnlace}): descargalo y adjuntalo en WhatsApp.`
              : `El mensaje lleva el total y un enlace al PDF, que se abre sin cuenta hasta el ${listo.vence ? listo.vence.toLocaleDateString("es-EC", { day: "numeric", month: "long" }) : ""}. Elegí el chat del cliente y mandalo.`}
          </span>
        </div>
      )}
      {dicho && <div role="status" className="aviso-de-la-cotizacion" style={{ marginTop: 10, fontSize: 13, fontWeight: 600, color: TONO_DEL_AVISO[dicho.tono] || colors.inkSoft }}>{dicho.texto}</div>}
    </div>
  );
}

/**
 * @param obra         la obra del proyecto
 * @param proyecto     su nombre, como en toda la app
 * @param ivaDeLaObra  el IVA con que nace una cotización nueva
 * @param ordenes      las órdenes de cambio del proyecto, para decir en cuál quedó cada una
 * @param puedeEditar  quien mira puede armar órdenes de cambio
 * @param onVerOrden   (id) abre esa orden de cambio, más abajo
 * @param onPasada     async (orden) la lista de órdenes vuelve a leerse y se abre la nueva
 */
export default function CotizacionesSimples({ obra, proyecto = "", ivaDeLaObra = 0, ordenes = [], currentUser = null, puedeEditar = false, onVerOrden, onPasada }) {
  const [cotizaciones, setCotizaciones] = useState([]);
  const [sinTabla, setSinTabla] = useState(false);
  const [abierta, setAbierta] = useState(null);
  const [creando, setCreando] = useState(false);
  const [aviso, setAviso] = useState("");
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const cargar = useCallback(async () => {
    if (!obra?.id) return;
    const r = await cargarCotizaciones(obra.id);
    if (!vivo.current) return;
    setSinTabla(!!r.sinTabla);
    if (r.error) setAviso(r.error); else setCotizaciones(r.cotizaciones || []);
  }, [obra?.id]);
  useEffect(() => { cargar(); }, [cargar]);

  const nueva = async () => {
    if (creando) return;
    setCreando(true); setAviso("");
    const r = await crearCotizacion(obra.id, { ivaPct: Number(ivaDeLaObra) > 0 ? Number(ivaDeLaObra) : 15, quien: currentUser });
    if (r.error) setAviso(r.error);
    else { await cargar(); setAbierta(r.cotizacion.id); }
    setCreando(false);
  };

  // Sin la migración, la pantalla de órdenes sigue igual: solo se le avisa a quien puede armarlas.
  if (sinTabla) return puedeEditar ? <div style={{ fontSize: 11.5, color: colors.muted, margin: "6px 0 10px" }}>{SIN_244}</div> : null;
  if (!cotizaciones.length && !puedeEditar) return null;

  return (
    <div className="cotizaciones-simples" style={{ fontFamily: colors.font, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, background: colors.surface, margin: "10px 0 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "10px 14px" }}>
        <div style={{ flex: 1, minWidth: 220 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>Cotizaciones simples</div>
          <div style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.5 }}>
            Pocas líneas con su precio, para mandarle al cliente antes de armar una orden de cambio. Aprobada, pasa a orden de cambio con las mismas líneas.
          </div>
        </div>
        {puedeEditar && <Boton tono="borde" ocupado={creando} onClick={nueva}>{creando ? "Creando…" : "+ Cotización simple"}</Boton>}
      </div>
      {aviso && <div role="alert" style={{ padding: "0 14px 10px", fontSize: 13, fontWeight: 600, color: colors.danger }}>{aviso}</div>}
      {cotizaciones.map(c => {
        const e = estadoDe(c), t = totales(c.lineas, c.iva_pct), n = lineasQueValen(c.lineas).length;
        const orden = c.orden_cambio_id ? ordenes.find(o => Number(o.id) === Number(c.orden_cambio_id)) : null;
        const esta = Number(abierta) === Number(c.id);
        return (
          <div key={c.id} className="cotizacion-simple" style={{ borderTop: `1px solid ${colors.border}` }}>
            <button type="button" aria-expanded={esta} onClick={() => setAbierta(esta ? null : c.id)}
              style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "10px 14px", border: "none", background: esta ? colors.bg : "none",
                cursor: "pointer", textAlign: "left", fontFamily: colors.font, fontSize: 14, color: colors.ink }}>
              <span style={{ color: colors.muted, width: 12 }}>{esta ? "▾" : "▸"}</span>
              <strong style={{ whiteSpace: "nowrap" }}>{codigoDe(c)}</strong>
              <span style={{ flex: "1 1 200px", minWidth: 140 }}>{c.titulo || <span style={{ color: colors.muted }}>Sin título todavía</span>}{c.para_quien ? <span style={{ color: colors.muted }}> · {c.para_quien}</span> : null}</span>
              <span style={{ color: colors.muted, fontSize: 12.5, whiteSpace: "nowrap" }}>{n} {n === 1 ? "línea" : "líneas"}</span>
              <strong style={{ ...num, minWidth: 90 }}>{plata(t.total)}</strong>
              <Chip tono={e.tono}>{e.texto}</Chip>
              {vencida(c) && <Chip tono="mal">venció</Chip>}
              {c.orden_cambio_id && <Chip tono="brand">→ {orden ? codigoDeLaOrden(orden) : "orden de cambio"}</Chip>}
            </button>
            {esta && <Ficha c={c} proyecto={proyecto} puedeEditar={puedeEditar} ordenes={ordenes} currentUser={currentUser}
              onCambio={cargar} onVerOrden={onVerOrden} onPasada={onPasada} onBorrada={async () => { setAbierta(null); await cargar(); }} />}
          </div>
        );
      })}
    </div>
  );
}
