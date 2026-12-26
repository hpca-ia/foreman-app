// EL EXPEDIENTE DE LA TR, A LA VISTA mientras se reasigna (Hernán, 26/12/2026,
// en «Revisar la TR»: «no son las facturas que deseo ver, es el expediente, a
// ver en qué se asignó en control y poder editar»).
//
// Arriba, las hojas de su historia —con «Lo que dice el papel y a dónde se
// asignó»—, que se vuelven a armar cada vez que se guarda algo. Debajo, los
// papeles del expediente, que se traen una sola vez por TR. «Abrir aparte» es
// el PDF entero de siempre, con los papeles detrás.
import { useEffect, useRef, useState } from "react";
import { colors } from "../../theme/colors";
import { resumenDelExpediente } from "../../lib/expedienteDeTR";
import { hojasDelPdf } from "../../lib/hojasDePdf";
import { enlacesArchivos, tipoDelPapel, abrirArchivo } from "../../lib/archivos";
import { esBaseDePruebas } from "../../lib/supabase";
import HojasDelPdf from "../../components/HojasDelPdf";
import BotonExpediente from "../../components/BotonExpediente";

// Varios cambios seguidos arman el expediente una sola vez.
const ESPERA = 700;

/** Las hojas del PDF armado, como imágenes. */
async function dibujar(doc) {
  const url = URL.createObjectURL(doc.output("blob"));
  const hojas = [];
  try {
    await hojasDelPdf(url, { onHoja: h => hojas.push(h) });
  } finally {
    URL.revokeObjectURL(url);
  }
  return hojas;
}

const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, color: colors.brand, textDecoration: "underline" };

/**
 * @param tr       el número de la TR
 * @param version  sube cada vez que se guarda algo: el expediente se vuelve a armar
 */
export default function ExpedienteALaVista({ tr, version = 0 }) {
  const [hojas, setHojas] = useState([]);
  const [estado, setEstado] = useState("armando");      // armando | listo | vacio | error
  const [actualizando, setActualizando] = useState(false);
  const [noSeActualizo, setNoSeActualizo] = useState(false);
  const [papeles, setPapeles] = useState(null);          // [{ titulo, ruta, url, tipo }]
  const [grande, setGrande] = useState(null);
  const deTr = useRef(null);       // la TR que se está mostrando
  const papelesDe = useRef(null);  // la TR de los papeles que ya se trajeron

  useEffect(() => {
    if (!(Number(tr) > 0)) return undefined;
    let vivo = true;
    const otra = deTr.current !== tr;
    deTr.current = tr;
    if (otra) {
      setHojas([]); setEstado("armando"); setPapeles(null); setGrande(null); setNoSeActualizo(false);
      papelesDe.current = null;
    }
    const t = setTimeout(async () => {
      if (!otra) setActualizando(true);
      try {
        const r = await resumenDelExpediente(tr);
        if (!vivo) return;
        if (r.vacio) { setHojas([]); setEstado("vacio"); return; }
        const hs = await dibujar(r.doc);
        if (!vivo) return;
        // Las hojas viejas quedan hasta que las nuevas están listas: no salta.
        setHojas(hs); setEstado("listo"); setNoSeActualizo(false);
        if (papelesDe.current !== tr) {
          const urls = await enlacesArchivos(r.papeles.map(p => p.ruta)).catch(() => []);
          if (!vivo) return;
          papelesDe.current = tr;
          setPapeles(r.papeles.map((p, i) => ({ ...p, url: urls[i] || null, tipo: tipoDelPapel("", p.ruta) })));
        }
      } catch {
        if (!vivo) return;
        if (otra) setEstado("error"); else setNoSeActualizo(true);
      } finally {
        if (vivo) setActualizando(false);
      }
    }, otra ? 0 : ESPERA);
    return () => { vivo = false; clearTimeout(t); };
  }, [tr, version]);

  if (!(Number(tr) > 0)) return <Nota>Este documento no tiene número de TR, así que no tiene expediente.</Nota>;
  return (
    <div className="expediente-a-la-vista">
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", background: colors.surface, borderBottom: `1px solid ${colors.border}`, position: "sticky", top: 0, zIndex: 1 }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: colors.ink, flex: 1, minWidth: 0 }}>
          El expediente de la TR{tr}
          {actualizando && <span className="expediente-actualizando" style={{ fontWeight: 400, color: colors.muted }}> · actualizando…</span>}
          {noSeActualizo && <span style={{ fontWeight: 400, color: colors.danger }}> · no se pudo actualizar: lo guardado sí quedó</span>}
        </span>
        <BotonExpediente tr={tr} texto="abrir aparte, con sus papeles" />
      </div>
      {estado === "armando" && <Nota>Armando el expediente…</Nota>}
      {estado === "vacio" && <Nota>No encontré nada de la TR{tr}.</Nota>}
      {estado === "error" && <Nota>No se pudo armar el expediente acá. Probá con «abrir aparte».</Nota>}
      {hojas.map(h => (
        <div key={h.numero} style={{ overflow: "auto", WebkitOverflowScrolling: "touch" }}>
          <img className="hoja-del-expediente" src={h.src} alt={`Hoja ${h.numero} de ${h.de} del expediente`}
            onClick={() => setGrande(g => (g === h.numero ? null : h.numero))}
            title={grande === h.numero ? "Tocá para verla entera" : "Tocá para agrandarla"}
            style={{ display: "block", margin: "8px auto", width: grande === h.numero ? "200%" : "calc(100% - 16px)", maxWidth: "none",
              cursor: grande === h.numero ? "zoom-out" : "zoom-in", borderRadius: 4, boxShadow: `0 0 0 1px ${colors.border}`, background: "#fff" }} />
        </div>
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
  );
}

function Nota({ children }) {
  return <div style={{ padding: "10px 14px", fontSize: 12, color: colors.inkSoft }}>{children}</div>;
}
