import { useState, useEffect, useCallback, useRef } from "react";
import { colors } from "../../theme/colors";
import { Chip, Boton, CampoTexto, CampoNumero, CampoFecha, th, td, num } from "../liquidaciones/piezas";
import { mostrarPdf } from "../../lib/abrirPdf";
import {
  plata, pct, estadoDe, codigoDe, totales, totalDeLinea, valeHasta, vencida, fechaLarga, queFalta, queFaltaParaElCorreo,
  quePuede, nombreDelPdf, tituloDelEnvio, mensajeDelEnvio, lineasQueValen, gananciaDe, anexosParaElPdf,
} from "./cotizacionSimple.js";
import {
  SIN_244, cargarCotizaciones, crearCotizacion, guardarCotizacion, agregarLineaDeCotizacion, guardarLineaDeCotizacion,
  borrarLineaDeCotizacion, borrarCotizacion, anotarEnvio, anotarRespuesta, guardarNotaDeLaRespuesta, deshacerRespuesta, estiloDeLaOficina,
  pasarAOrdenDeCambio, enlaceDelPdf, mandarPorCorreo, enlacesDeAnexos, SIN_249,
} from "./cotizacionSimpleEnLaBase.js";
import AnexosDeCotizacion from "./AnexosDeCotizacion";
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
//
// Hernán, 02/01/2027: lleva ANEXOS (la foto referencial o el plano, detrás de
// la cotización en el mismo PDF) y el COSTO de cada línea, que es de la oficina
// y no sale en ningún papel: al pasar a orden de cambio va a cada partida.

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

const LINEA_VACIA = { descripcion: "", unidad: "", cantidad: null, precio_unitario: null, costo_unitario: null };
const algoEscrito = x => !!String(x.descripcion || "").trim() || !!String(x.unidad || "").trim() || x.cantidad != null || x.precio_unitario != null || x.costo_unitario != null;

/**
 * LA FILA VACÍA DEL FINAL, CON TODAS SUS CASILLAS (Hernán, 29/12/2026: «no se
 * puede llenar ni unidad ni cantidad»). Antes mostraba solo la descripción, y
 * las demás casillas aparecían recién al salir de ella: quien seguía escribiendo
 * no tenía dónde poner la cantidad. Ahora se llena de corrido, como una línea
 * más, y la línea nace al salir de la fila con todo lo que tenga escrito.
 *
 * Enter y Tab pasan a la casilla que sigue; en el precio, guardan la línea y
 * dejan el cursor en la descripción de la siguiente. La fila se vacía en el
 * momento, sin esperar a la base, para que se pueda seguir escribiendo.
 */
function LineaNueva({ fila, onAgregar, conCosto = false }) {
  const [vuelta, setVuelta] = useState(0);
  const [b, setB] = useState(LINEA_VACIA);
  const escrito = useRef(LINEA_VACIA);
  const seguirAca = useRef(false);
  const tr = useRef(null);
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);
  const poner = cambios => { escrito.current = { ...escrito.current, ...cambios }; setB(escrito.current); return {}; };
  const vaciar = (a = LINEA_VACIA) => { escrito.current = a; setB(a); setVuelta(n => n + 1); };
  const crear = async (seguir = false) => {
    const x = escrito.current;
    if (!algoEscrito(x)) return;
    if (seguir) seguirAca.current = true;
    vaciar();
    let r;
    try { r = await onAgregar({ descripcion: x.descripcion, unidad: String(x.unidad || "").trim() || null, cantidad: x.cantidad, precio_unitario: x.precio_unitario,
      ...(conCosto && x.costo_unitario != null ? { costo_unitario: x.costo_unitario } : {}) }); }
    catch { r = { error: true }; }
    // Si no se pudo guardar, lo escrito vuelve a la fila (salvo que ya se haya escrito otra cosa).
    if (r?.error && vivo.current && !algoEscrito(escrito.current)) vaciar(x);
  };
  useEffect(() => {
    if (!seguirAca.current) return;
    seguirAca.current = false;
    tr.current?.querySelector("input")?.focus();
  }, [vuelta]);
  const alSalir = e => {
    const fila = e.currentTarget;
    if (fila.contains(e.relatedTarget)) return;
    // Se mira un instante después dónde quedó el cursor: en el iPad el aviso no
    // siempre dice a qué casilla se pasó, y al cambiar de ventana el cursor
    // sigue en la casilla (ahí no hay que guardar nada todavía).
    setTimeout(() => { if (vivo.current && !fila.contains(document.activeElement)) crear(); }, 0);
  };
  const alTeclear = e => {
    const esEnter = e.key === "Enter", esTab = e.key === "Tab" && !e.shiftKey;
    if (!esEnter && !esTab) return;
    const casillas = [...e.currentTarget.querySelectorAll("input")];
    const i = casillas.indexOf(e.target);
    if (i < 0) return;
    if (i < casillas.length - 1) {
      // Enter, como Tab: a la casilla que sigue.
      if (esEnter) { e.preventDefault(); e.stopPropagation(); casillas[i + 1].focus(); }
      return;
    }
    if (!algoEscrito(escrito.current) && !String(e.target.value || "").trim()) return;
    e.preventDefault();
    e.stopPropagation();
    e.target.blur();      // la casilla anota lo suyo
    crear(true);
  };
  return (
    <tr ref={tr} className="linea-nueva" onBlur={alSalir} onKeyDownCapture={alTeclear}>
      <td style={{ ...td, color: colors.muted }}>+</td>
      <td style={{ ...td, minWidth: 200 }}><CampoTexto key={`d${vuelta}`} valor={b.descripcion} placeholder="Línea nueva: qué se cotiza" ariaLabel="Descripción de la línea nueva"
        celda={{ fila, col: "d" }} onGuardar={async v => poner({ descripcion: v })} /></td>
      <td style={td}><CampoTexto key={`u${vuelta}`} valor={b.unidad} placeholder="u" ariaLabel="Unidad de la línea nueva"
        celda={{ fila, col: "u" }} onGuardar={async v => poner({ unidad: v })} /></td>
      <td style={{ ...td, ...num }}><CampoNumero key={`c${vuelta}`} valor={b.cantidad} permitirVacio ancho={84} placeholder="1" ariaLabel="Cantidad de la línea nueva"
        celda={{ fila, col: "c" }} onGuardar={async v => poner({ cantidad: v })} /></td>
      {conCosto && <td style={{ ...td, ...num }}><CampoNumero key={`k${vuelta}`} valor={b.costo_unitario} permitirVacio ancho={92} placeholder="costo" ariaLabel="Costo unitario de la línea nueva"
        celda={{ fila, col: "k" }} onGuardar={async v => poner({ costo_unitario: v })} /></td>}
      <td style={{ ...td, ...num }}><CampoNumero key={`p${vuelta}`} valor={b.precio_unitario} permitirVacio ancho={96} placeholder="0,00" ariaLabel="Precio unitario de la línea nueva"
        celda={{ fila, col: "p" }} onGuardar={async v => poner({ precio_unitario: v })} /></td>
      <td style={td} colSpan={2} />
    </tr>
  );
}

function Ficha({ c, proyecto, puedeEditar, ordenes, currentUser, onCambio, onVerOrden, onPasada, onBorrada, sin249 = false }) {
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

  // SALIR DE UNA CASILLA GUARDA, Y ESO TARDA UN INSTANTE. Quien escribe el
  // precio y toca «Ver el PDF» no tiene por qué esperar: el botón espera a que
  // termine de guardarse y trabaja con lo último guardado, no con lo que había
  // en pantalla al tocar.
  const ultima = useRef(c);
  useEffect(() => { ultima.current = c; }, [c]);
  const enCurso = useRef(new Set());
  const hecho = async (r, bien = null) => {
    if (r?.error) { setDicho({ tono: "mal", texto: r.error }); return r; }
    const lista = await onCambio();
    const mia = (lista || []).find(x => Number(x.id) === Number(c.id));
    if (mia) ultima.current = mia;
    if (bien) setDicho({ tono: "ok", texto: bien });
    return r || {};
  };
  /** Guardar una casilla: se anota mientras dura, para que los botones la esperen. */
  const guardar = trabajo => {
    const promesa = (async () => {
      try { return await hecho(await trabajo()); }
      catch (e) { const error = `No se pudo guardar: ${e?.message || "error"}`; setDicho({ tono: "mal", texto: error }); return { error }; }
    })();
    enCurso.current.add(promesa);
    const fin = () => enCurso.current.delete(promesa);
    promesa.then(fin, fin);
    return promesa;
  };
  /** La cotización con lo último guardado. */
  const alDia = async () => {
    await new Promise(r => setTimeout(r, 0)); // que el «salir de la casilla» alcance a empezar
    while (enCurso.current.size) await Promise.allSettled([...enCurso.current]);
    return ultima.current;
  };
  const hacer = async (clave, trabajo) => {
    if (ocupado) return;
    setDicho(null); setOcupado(clave);
    try { await trabajo(); } catch (e) { setDicho({ tono: "mal", texto: `No se pudo: ${e?.message || "error"}` }); }
    setOcupado("");
  };
  /**
   * El PDF, con sus anexos detrás. `faltaron` dice cuáles no se pudieron abrir:
   * su hoja lo dice, y así no se le manda al cliente.
   */
  const armar = async k => {
    // Con el diseño de los presupuestos de la oficina: su logo, su texto y su firma.
    const [{ pdfDeCotizacionSimple }, estilo, enlaces] = await Promise.all([import("./pdfCotizacionSimple.js"), estiloDeLaOficina(), enlacesDeAnexos(k.anexos || [])]);
    const faltaron = [];
    const doc = await pdfDeCotizacionSimple({ cotizacion: k, lineas: k.lineas, proyecto, estilo,
      anexos: anexosParaElPdf(k.anexos || [], enlaces), onFalta: a => faltaron.push(a.que || a.titulo) });
    return { doc, faltaron };
  };
  const noAbrieron = faltaron => `No se pudo abrir ${faltaron.length === 1 ? `el anexo «${faltaron[0]}»` : `${faltaron.length} anexos (${faltaron.map(x => `«${x}»`).join(", ")})`}`;

  const verPdf = () => hacer("pdf", async () => {
    const k = await alDia();
    const falta = queFalta(k, k.lineas);
    if (falta) { setDicho({ tono: "ojo", texto: falta }); return; }
    const { doc, faltaron } = await armar(k);
    const como = mostrarPdf(doc, nombreDelPdf(k, proyecto));
    if (faltaron.length) setDicho({ tono: "ojo", texto: `${noAbrieron(faltaron)}: en el PDF su hoja lo dice. Quitalo y volvé a subirlo antes de mandarla.` });
    else if (como === "bajado") setDicho({ tono: "ok", texto: "El PDF se descargó: buscalo en Descargas." });
  });
  const porCorreo = () => hacer("correo", async () => {
    const k = await alDia();
    const falta = queFaltaParaElCorreo(k, k.lineas);
    if (falta) { setDicho({ tono: "ojo", texto: falta }); return; }
    const { doc, faltaron } = await armar(k);
    if (faltaron.length) { setDicho({ tono: "ojo", texto: `${noAbrieron(faltaron)}: no se mandó. Quitalo y volvé a subirlo.` }); return; }
    const r = await mandarPorCorreo(k, doc, nombreDelPdf(k, proyecto));
    if (r.error) { setDicho({ tono: r.vistaPrevia ? "ojo" : "mal", texto: r.vistaPrevia ? "Estás en PRUEBAS: acá no sale ningún correo. En el FOREMAN de verdad se manda con el PDF adjunto." : r.error }); return; }
    await hecho({}, r.comoFue === "enlace"
      ? `Se mandó a ${r.correo}. El PDF con sus anexos pesa mucho para ir adjunto: el correo lleva un botón para descargarlo, que vale 30 días. Si responde, te llega a tu correo.`
      : `Se mandó a ${r.correo}, con el PDF adjunto. Si responde, te llega a tu correo.`);
  });
  const porWhatsapp = () => hacer("whatsapp", async () => {
    setListo(null);
    const k = await alDia();
    const falta = queFalta(k, k.lineas);
    if (falta) { setDicho({ tono: "ojo", texto: falta }); return; }
    const { doc, faltaron } = await armar(k);
    if (faltaron.length) { setDicho({ tono: "ojo", texto: `${noAbrieron(faltaron)}: no se armó el envío. Quitalo y volvé a subirlo.` }); return; }
    const nombre = nombreDelPdf(k, proyecto);
    const titulo = tituloDelEnvio(k, proyecto), texto = mensajeDelEnvio(k, k.lineas, proyecto);
    const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
    if (!enComputadora() && dejaCompartir(archivo)) {
      try {
        await navigator.share({ files: [archivo], title: titulo, text: texto });
        await hecho(await anotarEnvio(c.id, "WhatsApp"), "Quedó anotada como enviada.");
        return;
      } catch (e) { if (e?.name === "AbortError") return; /* si no se pudo compartir, queda el enlace */ }
    }
    // En una computadora WhatsApp no recibe archivos de una página: va el mensaje con un enlace al PDF.
    const e = await enlaceDelPdf(k, doc);
    setListo({ doc, nombre, texto: e.url ? `${texto}\nPDF: ${e.url}` : texto, vence: e.vence || null, sinEnlace: e.error || "", computadora: enComputadora() });
  });
  const seAbrioWhatsapp = async () => { await hecho(await anotarEnvio(c.id, "WhatsApp"), "Quedó anotada como enviada."); };
  const responder = aprobo => hacer(aprobo ? "si" : "no", async () => {
    const k = await alDia();
    if (aprobo) { const falta = queFalta(k, k.lineas); if (falta) { setDicho({ tono: "ojo", texto: falta }); return; } }
    await hecho(await anotarRespuesta(c.id, aprobo, { quien: currentUser }),
      aprobo ? "Anotado: el cliente la aprobó. Ya puede pasar a orden de cambio." : "Anotado: el cliente no la aprobó. No toca el control ni gasta un número de orden de cambio.");
  });
  const pasar = () => hacer("pasar", async () => {
    const r = await pasarAOrdenDeCambio(await alDia(), currentUser);
    if (r.error) { setDicho({ tono: "mal", texto: r.error }); return; }
    await onCambio();
    await onPasada?.(r.orden);
    setDicho({ tono: "ok", texto: `Se creó la orden de cambio ${r.codigo}, en borrador, con las mismas líneas. Completala y aprobala como siempre: recién ahí entra al control.` });
  });

  const lineas = c.lineas || [];
  // El costo es de la oficina: lo ve quien arma las cotizaciones, y solo con la 249 corrida.
  const conCosto = puedeEditar && !sin249;
  const ganancia = conCosto ? gananciaDe(lineas) : null;
  return (
    <div className="ficha-de-cotizacion" style={{ borderTop: `1px solid ${colors.border}`, padding: "12px 14px 14px", background: colors.bg }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <Dato titulo="TÍTULO: DE QUÉ ES" crece>
          <CampoTexto valor={c.titulo} deshabilitado={!puede.editar} negrita placeholder="Por ejemplo: mesón adicional en la cocina" ariaLabel="Título de la cotización"
            onGuardar={v => guardar(() => guardarCotizacion(c.id, { titulo: v }))} />
        </Dato>
        <Dato titulo="PARA QUIÉN" ancho={200}>
          <CampoTexto valor={c.para_quien} deshabilitado={!puede.editar} placeholder="El cliente" ariaLabel="Para quién"
            onGuardar={v => guardar(() => guardarCotizacion(c.id, { para_quien: v || null }))} />
        </Dato>
        <Dato titulo="CORREO" ancho={220}>
          <CampoTexto valor={c.para_correo} deshabilitado={!puede.editar} placeholder="Para mandársela por correo" ariaLabel="Correo del cliente"
            onGuardar={v => guardar(() => guardarCotizacion(c.id, { para_correo: v || null }))} />
        </Dato>
        <Dato titulo="FECHA" ancho={170}>
          {/* En una caja que corta: en el iPad la casilla de fecha se sale de su columna. */}
          {puede.editar
            ? <div style={{ overflow: "hidden", maxWidth: 170 }}>
              <CampoFecha valor={c.fecha} ariaLabel="Fecha de la cotización"
                onGuardar={async v => (v ? guardar(() => guardarCotizacion(c.id, { fecha: v })) : {})} />
            </div>
            : <div style={{ fontSize: 14, color: colors.ink, padding: "4px 0" }}>{fechaLarga(c.fecha)}</div>}
        </Dato>
        <Dato titulo="VALE (DÍAS)" ancho={100}>
          <CampoNumero valor={c.validez_dias} deshabilitado={!puede.editar} decimales={0} ancho={80} ariaLabel="Días de validez"
            onGuardar={v => guardar(() => guardarCotizacion(c.id, { validez_dias: Math.max(0, Math.min(365, Math.round(v))) }))} />
        </Dato>
        <Dato titulo="IVA %" ancho={100}>
          <CampoNumero valor={c.iva_pct} deshabilitado={!puede.editar} ancho={80} ariaLabel="IVA"
            onGuardar={v => guardar(() => guardarCotizacion(c.id, { iva_pct: Math.max(0, Math.min(100, v)) }))} />
        </Dato>
      </div>

      <div style={{ overflowX: "auto", background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: conCosto ? 670 : 560 }}>
          <thead><tr>
            <th style={{ ...th, width: 26 }}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={{ ...th, width: 70 }}>UND</th>
            <th style={{ ...th, ...num, width: 96 }}>CANTIDAD</th>
            {conCosto && <th style={{ ...th, ...num, width: 104 }} title="Lo que le cuesta a la oficina cada unidad, sin IVA. No sale en el PDF ni en el correo.">COSTO U.</th>}
            <th style={{ ...th, ...num, width: 108 }}>P. UNITARIO</th>
            <th style={{ ...th, ...num, width: 92 }}>TOTAL</th><th style={{ ...th, width: 34 }} />
          </tr></thead>
          <tbody>
            {lineas.map((l, i) => (
              <tr key={l.id} className="linea-de-cotizacion">
                <td style={{ ...td, color: colors.muted }}>{i + 1}</td>
                <td style={{ ...td, minWidth: 200 }}><CampoTexto valor={l.descripcion} deshabilitado={!puede.editar} ariaLabel="Descripción" celda={{ fila: i, col: "d" }}
                  onGuardar={v => guardar(() => guardarLineaDeCotizacion(l.id, { descripcion: v }))} /></td>
                <td style={td}><CampoTexto valor={l.unidad} deshabilitado={!puede.editar} placeholder="u" ariaLabel="Unidad" celda={{ fila: i, col: "u" }}
                  onGuardar={v => guardar(() => guardarLineaDeCotizacion(l.id, { unidad: v || null }))} /></td>
                <td style={{ ...td, ...num }}><CampoNumero valor={l.cantidad} deshabilitado={!puede.editar} ancho={84} ariaLabel="Cantidad" celda={{ fila: i, col: "c" }}
                  onGuardar={v => guardar(() => guardarLineaDeCotizacion(l.id, { cantidad: v }))} /></td>
                {conCosto && <td style={{ ...td, ...num }}><CampoNumero valor={l.costo_unitario} deshabilitado={!puede.editar} permitirVacio ancho={92} placeholder="—" ariaLabel="Costo unitario" celda={{ fila: i, col: "k" }}
                  onGuardar={v => guardar(() => guardarLineaDeCotizacion(l.id, { costo_unitario: v }))} /></td>}
                <td style={{ ...td, ...num }}><CampoNumero valor={l.precio_unitario} deshabilitado={!puede.editar} ancho={96} ariaLabel="Precio unitario" celda={{ fila: i, col: "p" }}
                  onGuardar={v => guardar(() => guardarLineaDeCotizacion(l.id, { precio_unitario: v }))} /></td>
                <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(totalDeLinea(l))}</td>
                <td style={td}>{puede.editar && (
                  <button type="button" aria-label={`Quitar la línea ${i + 1}`} onClick={() => guardar(() => borrarLineaDeCotizacion(l.id))}
                    style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 17, padding: 6 }}>×</button>
                )}</td>
              </tr>
            ))}
            {puede.editar && <LineaNueva fila={lineas.length} conCosto={conCosto} onAgregar={linea => guardar(() => agregarLineaDeCotizacion(c.id, linea, lineas.length + 1))} />}
            {!lineas.length && !puede.editar && <tr><td colSpan={conCosto ? 8 : 7} style={{ ...td, color: colors.muted }}>Sin líneas.</td></tr>}
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start", marginTop: 12 }}>
        <div style={{ flex: "2 1 300px", minWidth: 240 }}>
          <div style={rotulo}>NOTA · sale en el PDF</div>
          <CampoTexto valor={c.nota} deshabilitado={!puede.editar} multilinea placeholder="Plazo de entrega, forma de pago, lo que no incluye…" ariaLabel="Nota de la cotización"
            onGuardar={v => guardar(() => guardarCotizacion(c.id, { nota: v || null }))} />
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
          {/* LO QUE DEJA, SOLO PARA LA OFICINA. No sale en el PDF ni en el correo.
              Con una línea sin costo no se dice una ganancia: se dice cuántas faltan. */}
          {ganancia && ganancia.lineas > 0 && (
            <div className="ganancia-de-la-cotizacion" style={{ marginTop: 10, padding: "8px 10px", border: `1px dashed ${colors.border}`, borderRadius: 8, fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.6 }}>
              <div style={{ ...rotulo, marginBottom: 2 }}>SOLO PARA LA OFICINA · no sale en el PDF</div>
              {ganancia.seSabe ? <>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span>Costo</span><span style={num}>{plata(ganancia.costo)}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: ganancia.ganancia < 0 ? colors.danger : colors.success }}>
                  <span>{ganancia.ganancia < 0 ? "Pérdida" : "Ganancia"}</span>
                  <span style={num}>{plata(Math.abs(ganancia.ganancia))}{ganancia.pct != null ? ` · ${pct(Math.abs(ganancia.pct))}` : ""}</span>
                </div>
                <div style={{ fontSize: 11.5, color: colors.muted }}>Sin IVA. El porcentaje es sobre lo cobrado. Al pasar a orden de cambio, el costo va a cada partida.</div>
              </> : ganancia.conCosto
                ? <div>Falta el costo de {ganancia.sinCosto} de {ganancia.lineas} líneas: con todas se ve la ganancia.</div>
                : <div>Escribí el costo de cada línea para ver la ganancia. Al pasar a orden de cambio, el costo va a cada partida.</div>}
            </div>
          )}
        </div>
      </div>

      {sin249
        ? puedeEditar && <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 10 }}>{SIN_249}</div>
        : <AnexosDeCotizacion c={c} editable={puede.editar} currentUser={currentUser} guardar={guardar} onAviso={setDicho} />}

      {/* En qué está, con quién y cuándo. */}
      <div className="estado-de-la-cotizacion" style={{ marginTop: 12, fontSize: 13, color: colors.inkSoft, lineHeight: 1.6 }}>
        {c.enviada_at && <div>Se mandó el {cuando(c.enviada_at)}{c.enviada_a ? ` · ${c.enviada_a === "WhatsApp" ? "por WhatsApp" : `a ${c.enviada_a}`}` : ""}.</div>}
        {(c.estado === "aprobada" || c.estado === "no_aprobada") && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span>{c.estado === "aprobada" ? "El cliente la aprobó" : "El cliente no la aprobó"}{c.resuelta_at ? ` · anotado el ${cuando(c.resuelta_at)}` : ""}{c.resuelta_nombre ? ` por ${c.resuelta_nombre}` : ""}.</span>
            <span style={{ flex: "1 1 240px", minWidth: 200, maxWidth: 420 }}>
              <CampoTexto valor={c.resuelta_nota} deshabilitado={!puedeEditar} placeholder="Cómo lo dijo: por WhatsApp, en la reunión del…" ariaLabel="Nota de la respuesta"
                onGuardar={v => guardar(() => guardarNotaDeLaRespuesta(c.id, v))} />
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
          <Boton tono="borde" onClick={() => { try { listo.doc.save(listo.nombre); } catch { setDicho({ tono: "mal", texto: "No se pudo descargar el PDF." }); } }}>Descargar el PDF</Boton>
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
  const [sin249, setSin249] = useState(false);
  const [abierta, setAbierta] = useState(null);
  const [creando, setCreando] = useState(false);
  const [aviso, setAviso] = useState("");
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  // Al llenar casilla por casilla salen varias lecturas seguidas. Si una vieja
  // llega después de una nueva, no la pisa: vale la que se pidió última.
  const pedido = useRef(0);
  const cargar = useCallback(async () => {
    if (!obra?.id) return null;
    const yo = ++pedido.current;
    const r = await cargarCotizaciones(obra.id);
    if (!vivo.current || yo !== pedido.current) return null;
    setSinTabla(!!r.sinTabla);
    setSin249(!!r.sin249);
    if (r.error) setAviso(r.error); else setCotizaciones(r.cotizaciones || []);
    return r.error ? null : r.cotizaciones || [];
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
              <span style={{ color: colors.muted, fontSize: 12.5, whiteSpace: "nowrap" }}>{n} {n === 1 ? "línea" : "líneas"}{(c.anexos || []).length ? ` · ${c.anexos.length} ${c.anexos.length === 1 ? "anexo" : "anexos"}` : ""}</span>
              <strong style={{ ...num, minWidth: 90 }}>{plata(t.total)}</strong>
              <Chip tono={e.tono}>{e.texto}</Chip>
              {vencida(c) && <Chip tono="mal">venció</Chip>}
              {c.orden_cambio_id && <Chip tono="brand">→ {orden ? codigoDeLaOrden(orden) : "orden de cambio"}</Chip>}
            </button>
            {esta && <Ficha c={c} proyecto={proyecto} puedeEditar={puedeEditar} ordenes={ordenes} currentUser={currentUser} sin249={sin249}
              onCambio={cargar} onVerOrden={onVerOrden} onPasada={onPasada} onBorrada={async () => { setAbierta(null); await cargar(); }} />}
          </div>
        );
      })}
    </div>
  );
}
