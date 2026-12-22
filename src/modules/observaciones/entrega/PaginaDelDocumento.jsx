import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { enlaceArchivo, abrirArchivo } from "../../../lib/archivos";
import { abrirDocumento } from "./paginasDelDocumento";
import { etiquetasDe } from "./reglasDeDocumentos";

// LA PÁGINA DE DONDE SALIÓ UN PUNTO.
//
// Cada punto que NOVA leyó de un documento guarda de qué página salió. Acá se
// abre esa página, encima de lo que se estaba mirando: se puede pasar a la de
// antes y a la que sigue, y abrir el documento entero con el visor de siempre.
// Se dibuja una página por vez: un PDF de treinta hojas no hace esperar por
// las treinta.

const boton = {
  display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(255,255,255,.12)", border: "none", color: "#fff",
  borderRadius: 8, padding: "8px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", flexShrink: 0, whiteSpace: "nowrap",
};

/**
 * @param documento  el de la lista, con su archivo: { nombre, paginas, archivo: { storage_path } }
 * @param pagina     la que se abre (si no se sabe, la primera)
 * @param etiqueta   «PDF 1»; si no viene, sale de `documentos` (los de la lista, en su orden)
 */
export default function PaginaDelDocumento({ documento, documentos = null, pagina = 1, etiqueta: dada = "", onCerrar }) {
  const etiqueta = dada || (documentos && documento ? etiquetasDe(documentos)[documento.id] || "" : "");
  const [n, setN] = useState(Math.max(1, Number(pagina) || 1));
  const [total, setTotal] = useState(Number(documento?.paginas) || 1);
  const [doc, setDoc] = useState(null);
  const [src, setSrc] = useState("");
  const [dibujando, setDibujando] = useState(true);
  const [error, setError] = useState(false);
  const [grande, setGrande] = useState(false);
  const ruta = documento?.archivo?.storage_path || "";
  const nombre = documento?.nombre || "";

  // El documento se abre una sola vez; después se le pide cada página.
  useEffect(() => {
    let vivo = true, suyo = null;
    setDoc(null); setSrc(""); setError(false); setDibujando(true);
    (async () => {
      const url = ruta ? await enlaceArchivo(ruta, 3600) : null;
      const abierto = url ? await abrirDocumento(url, nombre) : { error: true };
      if (!vivo) { abierto.cerrar?.(); return; }
      if (abierto.error) { setError(true); setDibujando(false); return; }
      suyo = abierto;
      setTotal(abierto.paginas);
      setN(x => Math.max(1, Math.min(abierto.paginas, x)));
      setDoc(abierto);
    })();
    return () => { vivo = false; suyo?.cerrar?.(); };
  }, [ruta, nombre]);

  useEffect(() => {
    if (!doc) return undefined;
    let vivo = true;
    setDibujando(true); setGrande(false);
    doc.pagina(n, 1600).then(
      h => { if (vivo) { setSrc(h.src); setDibujando(false); } },
      () => { if (vivo) { setError(true); setDibujando(false); } });
    return () => { vivo = false; };
  }, [doc, n]);

  useEffect(() => {
    const tecla = e => {
      if (e.key === "Escape") onCerrar?.();
      if (e.key === "ArrowLeft") setN(x => Math.max(1, x - 1));
      if (e.key === "ArrowRight") setN(x => Math.min(total, x + 1));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar, total]);

  return (
    <div className="pagina-del-documento" role="dialog" aria-label={`${etiqueta || "Documento"}, página ${n}`}
      style={{ position: "fixed", inset: 0, zIndex: 1200, background: "#111827", display: "flex", flexDirection: "column", fontFamily: "'Inter', sans-serif" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 140, color: "#fff", fontSize: 13, fontWeight: 600, overflowWrap: "anywhere" }}>
          {etiqueta ? `${etiqueta} · ` : ""}página {n} de {total}
          <div style={{ fontSize: 11, fontWeight: 400, opacity: 0.7 }}>{documento?.nombre}</div>
        </div>
        {total > 1 && (
          <>
            <button onClick={() => setN(x => Math.max(1, x - 1))} disabled={n <= 1} aria-label="Página anterior" style={{ ...boton, opacity: n <= 1 ? 0.4 : 1 }}><ChevronLeft size={15} /></button>
            <button onClick={() => setN(x => Math.min(total, x + 1))} disabled={n >= total} aria-label="Página siguiente" style={{ ...boton, opacity: n >= total ? 0.4 : 1 }}><ChevronRight size={15} /></button>
          </>
        )}
        {ruta && (
          <button onClick={() => { onCerrar?.(); abrirArchivo(ruta, { nombre: documento?.nombre }); }} style={boton}>
            <ExternalLink size={14} /> El documento entero
          </button>
        )}
        <button onClick={onCerrar} style={boton}><X size={15} /> Cerrar</button>
      </div>
      <div style={{ flex: 1, overflow: "auto", WebkitOverflowScrolling: "touch", padding: "0 10px 14px" }}>
        {src && (
          <img src={src} alt={`Página ${n} de ${total}`} onClick={() => setGrande(g => !g)} title={grande ? "Tocá para verla entera" : "Tocá para agrandarla"}
            style={{ display: "block", margin: "0 auto", width: grande ? "200%" : "100%", maxWidth: grande ? "none" : 980, borderRadius: 4, background: "#fff",
              cursor: grande ? "zoom-out" : "zoom-in", opacity: dibujando ? 0.5 : 1 }} />
        )}
        {dibujando && !src && !error && <div style={{ color: "rgba(255,255,255,.75)", fontSize: 12.5, textAlign: "center", padding: 30 }}>Abriendo la página…</div>}
        {error && (
          <div role="alert" style={{ color: "#fff", fontSize: 13, textAlign: "center", padding: 30, lineHeight: 1.6 }}>
            No se pudo dibujar esta página acá. Probá con «El documento entero».
          </div>
        )}
      </div>
    </div>
  );
}
