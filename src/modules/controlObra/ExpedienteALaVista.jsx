// EL EXPEDIENTE DE LA TR, A LA VISTA mientras se reasigna (Hernán, 26/12/2026,
// en «Revisar la TR»: «no son las facturas que deseo ver, es el expediente, a
// ver en qué se asignó en control y poder editar»).
//
// Arriba, las hojas de su historia —con «Lo que dice el papel y a dónde se
// asignó»—, que se vuelven a armar cada vez que se guarda algo. Debajo, los
// papeles del expediente, que se traen una sola vez por TR. «Abrir aparte» es
// el PDF entero de siempre, con los papeles detrás.
//
// AGRANDAR Y ACHICAR (Hernán, 26/12/2026: «es muy pequeño, se puede hacer zoom
// in y out con el zoom o pinch»). FOREMAN no deja agrandar la página entera
// (index.html), así que el zoom es de esta columna: con «−» y «+», o
// pellizcando en el iPad o en el trackpad. Se acuerda del último.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { colors } from "../../theme/colors";
import { resumenDelExpediente } from "../../lib/expedienteDeTR";
import { hojasDelPdf } from "../../lib/hojasDePdf";
import { enlacesArchivos, tipoDelPapel, abrirArchivo } from "../../lib/archivos";
import { esBaseDePruebas } from "../../lib/supabase";
import HojasDelPdf from "../../components/HojasDelPdf";
import BotonExpediente from "../../components/BotonExpediente";

// Varios cambios seguidos arman el expediente una sola vez.
const ESPERA = 700;
// Las hojas se dibujan más anchas que un papel común, para que agrandadas se lean nítidas.
const ANCHO_DEL_EXPEDIENTE = 2400;

// EL ZOOM: del ancho de la columna (1) a cuatro veces.
const ZOOM_MIN = 1, ZOOM_MAX = 4;
const PASOS = [1, 1.25, 1.5, 2, 2.5, 3, 4];
const GUARDADO = "foreman.zoomDelExpediente";
export const acotarZoom = z => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round((Number(z) || 1) * 100) / 100));
/** El paso siguiente (+1) o el anterior (−1) desde un zoom cualquiera. */
export function pasoDeZoom(z, sentido) {
  return sentido > 0 ? PASOS.find(p => p > z + 0.001) ?? ZOOM_MAX : [...PASOS].reverse().find(p => p < z - 0.001) ?? ZOOM_MIN;
}
function zoomGuardado() {
  try { return acotarZoom(window.localStorage.getItem(GUARDADO) || 1); } catch { return 1; }
}

/** Las hojas del PDF armado, como imágenes. */
async function dibujar(doc) {
  const url = URL.createObjectURL(doc.output("blob"));
  const hojas = [];
  try {
    await hojasDelPdf(url, { onHoja: h => hojas.push(h), ancho: ANCHO_DEL_EXPEDIENTE });
  } finally {
    URL.revokeObjectURL(url);
  }
  return hojas;
}

const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, color: colors.brand, textDecoration: "underline" };

/**
 * @param tr        el número de la TR
 * @param version   sube cada vez que se guarda algo: el expediente se vuelve a armar
 * @param onArmado  ({ noCuadra, papeles }) => void, cada vez que se arma: lo que
 *   falta o no cuadra (la lista de Alertas) y sus papeles, para la columna de
 *   la derecha de «Revisar la TR» (26/12/2026). Sale de la misma consulta.
 *   Cada papel lleva `url`: sin saberse todavía (undefined), su enlace, o null
 *   si no se pudo traer —en la base de pruebas, que no tiene los archivos—.
 */
export default function ExpedienteALaVista({ tr, version = 0, onArmado = null }) {
  const [hojas, setHojas] = useState([]);
  const [estado, setEstado] = useState("armando");      // armando | listo | vacio | error
  const [actualizando, setActualizando] = useState(false);
  const [noSeActualizo, setNoSeActualizo] = useState(false);
  const [papeles, setPapeles] = useState(null);          // [{ titulo, ruta, url, tipo }]
  const [zoom, setZoom] = useState(zoomGuardado);
  const zoomHoy = useRef(zoom);
  const ancla = useRef(null);      // el punto que queda quieto al cambiar el zoom
  const area = useRef(null);       // lo que se desliza
  const deTr = useRef(null);       // la TR que se está mostrando
  const papelesDe = useRef(null);  // la TR y las rutas de los papeles que ya se trajeron
  const avisar = useRef(onArmado);
  avisar.current = onArmado;
  const enlaceDe = useRef(new Map());   // ruta → enlace o null, de los papeles ya traídos

  useEffect(() => {
    if (!(Number(tr) > 0)) return undefined;
    let vivo = true;
    const otra = deTr.current !== tr;
    deTr.current = tr;
    if (otra) {
      setHojas([]); setEstado("armando"); setPapeles(null); setNoSeActualizo(false);
      papelesDe.current = null;
    }
    const t = setTimeout(async () => {
      if (!otra) setActualizando(true);
      try {
        const r = await resumenDelExpediente(tr);
        if (!vivo) return;
        const cuales = `${tr}|${(r.papeles || []).map(p => p.ruta).join("\n")}`;
        const yaTraidos = papelesDe.current === cuales;
        const conEnlace = () => (r.papeles || []).map(p => ({ ...p, url: enlaceDe.current.has(p.ruta) ? enlaceDe.current.get(p.ruta) : undefined }));
        if (!yaTraidos) enlaceDe.current = new Map();
        avisar.current?.({ tr, noCuadra: r.noCuadra || [], papeles: conEnlace() });
        if (r.vacio) { setHojas([]); setEstado("vacio"); return; }
        const hs = await dibujar(r.doc);
        if (!vivo) return;
        // Las hojas viejas quedan hasta que las nuevas están listas: no salta.
        setHojas(hs); setEstado("listo"); setNoSeActualizo(false);
        // Se vuelven a traer solo si cambiaron: un papel que se subió recién.
        if (!yaTraidos) {
          const urls = await enlacesArchivos(r.papeles.map(p => p.ruta)).catch(() => []);
          if (!vivo) return;
          papelesDe.current = cuales;
          enlaceDe.current = new Map(r.papeles.map((p, i) => [p.ruta, urls[i] || null]));
          avisar.current?.({ tr, noCuadra: r.noCuadra || [], papeles: conEnlace() });
          setPapeles(r.papeles.map((p, i) => ({ ...p, url: urls[i] || null, tipo: tipoDelPapel("", p.ruta) })));
        }
      } catch {
        if (!vivo) return;
        avisar.current?.({ tr, error: true });
        if (otra) setEstado("error"); else setNoSeActualizo(true);
      } finally {
        if (vivo) setActualizando(false);
      }
    }, otra ? 0 : ESPERA);
    return () => { vivo = false; clearTimeout(t); };
  }, [tr, version]);

  // Cambiar el zoom dejando quieto el punto que se pellizca (o el centro, con los botones).
  function zoomA(z, punto = null) {
    const el = area.current;
    const nuevo = acotarZoom(z), antes = zoomHoy.current;
    if (nuevo === antes) return;
    const r = el ? el.getBoundingClientRect() : null;
    const conPunto = punto && r && Number.isFinite(punto.x) && Number.isFinite(punto.y);
    const x = conPunto ? punto.x - r.left : (el?.clientWidth || 0) / 2;
    const y = conPunto ? punto.y - r.top : (el?.clientHeight || 0) / 2;
    ancla.current = { x, y, razon: nuevo / antes, left: el?.scrollLeft || 0, top: el?.scrollTop || 0 };
    zoomHoy.current = nuevo;
    setZoom(nuevo);
  }
  useLayoutEffect(() => {
    const el = area.current, a = ancla.current;
    ancla.current = null;
    if (el && a) {
      el.scrollLeft = Math.max(0, (a.left + a.x) * a.razon - a.x);
      el.scrollTop = Math.max(0, (a.top + a.y) * a.razon - a.y);
    }
    try { window.localStorage.setItem(GUARDADO, String(zoom)); } catch { /* sin dónde guardarlo, no se recuerda */ }
  }, [zoom]);
  // PELLIZCAR: en el iPad y en Safari, con sus «gestos»; en los demás, con dos
  // dedos; y en el trackpad de Chrome llega como la rueda con Control.
  useEffect(() => {
    const el = area.current;
    if (!el) return undefined;
    let z0 = 1, d0 = 0;
    const conGestos = "ongesturestart" in window;
    const empieza = e => { e.preventDefault(); z0 = zoomHoy.current; };
    const cambia = e => { e.preventDefault(); zoomA(z0 * e.scale, { x: e.clientX, y: e.clientY }); };
    const distancia = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const tocan = e => { if (e.touches.length === 2) { d0 = distancia(e.touches); z0 = zoomHoy.current; } };
    const mueven = e => {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();
      zoomA(z0 * distancia(e.touches) / d0, { x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 });
    };
    const sueltan = e => { if (e.touches.length < 2) d0 = 0; };
    const rueda = e => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoomA(zoomHoy.current * Math.exp(-e.deltaY * 0.01), { x: e.clientX, y: e.clientY });
    };
    if (conGestos) {
      el.addEventListener("gesturestart", empieza, { passive: false });
      el.addEventListener("gesturechange", cambia, { passive: false });
    } else {
      el.addEventListener("touchstart", tocan, { passive: true });
      el.addEventListener("touchmove", mueven, { passive: false });
      el.addEventListener("touchend", sueltan);
    }
    el.addEventListener("wheel", rueda, { passive: false });
    return () => {
      el.removeEventListener("gesturestart", empieza);
      el.removeEventListener("gesturechange", cambia);
      el.removeEventListener("touchstart", tocan);
      el.removeEventListener("touchmove", mueven);
      el.removeEventListener("touchend", sueltan);
      el.removeEventListener("wheel", rueda);
    };
  }, [tr]);

  if (!(Number(tr) > 0)) return <Nota>Este documento no tiene número de TR, así que no tiene expediente.</Nota>;
  return (
    <div className="expediente-a-la-vista" style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "7px 12px", background: colors.surface, borderBottom: `1px solid ${colors.border}` }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: colors.ink, flex: "1 1 160px", minWidth: 0 }}>
          El expediente de la TR{tr}
          {actualizando && <span className="expediente-actualizando" style={{ fontWeight: 400, color: colors.muted }}> · actualizando…</span>}
          {noSeActualizo && <span style={{ fontWeight: 400, color: colors.danger }}> · no se pudo actualizar: lo guardado sí quedó</span>}
        </span>
        <span className="zoom-del-expediente" title="También se agranda pellizcando" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <button className="achicar-expediente" onClick={() => zoomA(pasoDeZoom(zoomHoy.current, -1))} disabled={zoom <= ZOOM_MIN}
            aria-label="Achicar" style={botonZoom(zoom <= ZOOM_MIN)}><ZoomOut size={14} /></button>
          <button className="zoom-al-ancho" onClick={() => zoomA(1)} disabled={zoom === 1} title="Volver al ancho de la columna"
            style={{ ...enlace, minWidth: 40, textAlign: "center", textDecoration: zoom === 1 ? "none" : "underline", color: zoom === 1 ? colors.inkSoft : colors.brand, cursor: zoom === 1 ? "default" : "pointer" }}>
            {Math.round(zoom * 100)}%
          </button>
          <button className="agrandar-expediente" onClick={() => zoomA(pasoDeZoom(zoomHoy.current, 1))} disabled={zoom >= ZOOM_MAX}
            aria-label="Agrandar" style={botonZoom(zoom >= ZOOM_MAX)}><ZoomIn size={14} /></button>
        </span>
        <BotonExpediente tr={tr} texto="abrir aparte, con sus papeles" />
      </div>
      <div ref={area} className="expediente-con-zoom" style={{ flex: 1, minHeight: 0, overflow: "auto", WebkitOverflowScrolling: "touch", touchAction: "pan-x pan-y" }}>
      <div className="lo-que-se-agranda" style={{ width: `${zoom * 100}%` }}>
      {estado === "armando" && <Nota>Armando el expediente…</Nota>}
      {estado === "vacio" && <Nota>No encontré nada de la TR{tr}.</Nota>}
      {estado === "error" && <Nota>No se pudo armar el expediente acá. Probá con «abrir aparte».</Nota>}
      {hojas.map(h => (
        <img key={h.numero} className="hoja-del-expediente" src={h.src} alt={`Hoja ${h.numero} de ${h.de} del expediente`}
          style={{ display: "block", margin: "8px auto", width: "calc(100% - 16px)", maxWidth: "none",
            borderRadius: 4, boxShadow: `0 0 0 1px ${colors.border}`, background: "#fff" }} />
      ))}

      {estado === "listo" && !papeles && <Nota>Trayendo los papeles…</Nota>}
      {papeles && !papeles.length && <Nota>Esta TR no tiene papeles subidos.</Nota>}
      {papeles && papeles.length > 0 && (
        <div className="papeles-del-expediente" style={{ padding: "4px 0 12px" }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: colors.ink, padding: "8px 12px 4px" }}>
            Los papeles del expediente · {papeles.length}
          </div>
          {papeles.map((p, i) => (
            <div key={`${p.ruta}-${i}`} className="papel-del-expediente" style={{ margin: "0 8px 10px", background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: 6, overflow: "hidden" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", fontSize: 11.5, color: colors.ink }}>
                <span style={{ flex: 1, minWidth: 0 }}>{p.titulo}</span>
                {p.url && <button onClick={() => abrirArchivo(p.ruta, { nombre: p.titulo, aparte: true })} style={enlace}>abrir aparte</button>}
              </div>
              {!p.url && <Nota>{esBaseDePruebas
                ? "No está en la base de pruebas, que no tiene los archivos: se ve en el FOREMAN de verdad."
                : "No se pudo traer este papel."}</Nota>}
              {p.url && p.tipo === "imagen" && <img src={p.url} alt={p.titulo} style={{ display: "block", width: "100%", objectFit: "contain", background: "#fff" }} />}
              {p.url && p.tipo === "pdf" && <HojasDelPdf url={p.url} onAbrirAparte={() => abrirArchivo(p.ruta, { nombre: p.titulo, aparte: true })} />}
              {p.url && !["imagen", "pdf"].includes(p.tipo) && <Nota>Este archivo no se puede mostrar acá: tocá «abrir aparte».</Nota>}
            </div>
          ))}
        </div>
      )}
      </div>
      </div>
    </div>
  );
}

const botonZoom = apagado => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", width: 26, height: 24, borderRadius: 5,
  border: `1px solid ${colors.border}`, background: colors.surface, color: apagado ? colors.muted : colors.brand,
  cursor: apagado ? "default" : "pointer", opacity: apagado ? 0.6 : 1, padding: 0,
});

function Nota({ children }) {
  return <div style={{ padding: "10px 14px", fontSize: 12, color: colors.inkSoft }}>{children}</div>;
}
