import { useEffect, useState } from "react";
import { hojasDelPdf, TOPE_DE_HOJAS } from "../lib/hojasDePdf";

// UN PDF, A LA VISTA EN CUALQUIER APARATO: sus hojas dibujadas como imágenes,
// una debajo de la otra (Hernán, 28/11/2026, en el iPad: «debo poder ver la
// factura al momento de reasignar»). Tocar una hoja la agranda para leer un
// precio; tocarla otra vez la vuelve a su tamaño.

export default function HojasDelPdf({ url, oscuro = false, alto = null, onAbrirAparte = null }) {
  const [hojas, setHojas] = useState([]);
  const [total, setTotal] = useState(0);
  const [estado, setEstado] = useState("leyendo");   // leyendo | listo | error
  const [grande, setGrande] = useState(null);

  useEffect(() => {
    if (!url) return undefined;
    let vivo = true;
    setHojas([]); setTotal(0); setEstado("leyendo"); setGrande(null);
    hojasDelPdf(url, { sigue: () => vivo, onHoja: h => { if (vivo) { setHojas(hs => [...hs, h]); setTotal(h.de); } } })
      .then(r => { if (vivo) { setTotal(r.total); setEstado("listo"); } }, () => { if (vivo) setEstado("error"); });
    return () => { vivo = false; };
  }, [url]);

  const tinta = oscuro ? "rgba(255,255,255,.75)" : "var(--muted)";
  return (
    <div className="hojas-del-pdf" style={{ flex: 1, minWidth: 0, width: "100%", maxHeight: alto || "none", overflow: "auto", WebkitOverflowScrolling: "touch", background: oscuro ? "transparent" : "#fff" }}>
      {hojas.map(h => (
        <div key={h.numero} style={{ overflow: "auto", WebkitOverflowScrolling: "touch" }}>
          <img className="hoja-del-pdf" src={h.src} alt={`Hoja ${h.numero} de ${h.de}`} onClick={() => setGrande(g => (g === h.numero ? null : h.numero))}
            title={grande === h.numero ? "Tocá para verla entera" : "Tocá para agrandarla"}
            style={{ display: "block", margin: "0 auto 8px", width: grande === h.numero ? "200%" : "100%", maxWidth: "none",
              cursor: grande === h.numero ? "zoom-out" : "zoom-in", borderRadius: 4, boxShadow: oscuro ? "none" : "0 0 0 1px var(--border)" }} />
        </div>
      ))}
      {estado === "leyendo" && (
        <div style={{ padding: 14, fontSize: 12, color: tinta, textAlign: "center" }}>
          {hojas.length ? `Dibujando la hoja ${hojas.length + 1} de ${total}…` : "Abriendo el PDF…"}
        </div>
      )}
      {estado === "listo" && total > hojas.length && (
        <div style={{ padding: 10, fontSize: 11.5, color: tinta, textAlign: "center" }}>
          Se muestran las primeras {TOPE_DE_HOJAS} hojas de {total}.{onAbrirAparte ? " Para verlo entero, " : ""}
          {onAbrirAparte && <button onClick={onAbrirAparte} style={{ background: "none", border: "none", padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", fontSize: "inherit" }}>abrilo aparte</button>}
        </div>
      )}
      {estado === "error" && (
        <div className="pdf-no-se-pudo" role="alert" style={{ padding: 14, fontSize: 12.5, color: oscuro ? "#fff" : "var(--danger)", textAlign: "center", lineHeight: 1.6 }}>
          No se pudo dibujar este PDF acá.
          {onAbrirAparte && <> <button onClick={onAbrirAparte} style={{ background: "none", border: "none", padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", fontSize: "inherit" }}>Abrilo aparte</button> o descargalo.</>}
        </div>
      )}
    </div>
  );
}
