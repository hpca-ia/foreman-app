import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { colors } from "../../theme/colors";
import { listarOriginales } from "../../lib/archivosPresupuesto";
import { enlaceArchivo } from "../../lib/archivos";
import { cargarLector } from "../../lib/hojasDePdf";
import { leerFotosDelPdf } from "./leerFotosDelPdf.js";
import { renglonesConFoto, emparejarFotos, dichoDeLasFotos } from "./fotosDeLaCotizacion.js";

// ELEGIR DE QUÉ DOCUMENTO SALEN LAS FOTOS DEL ANEXO.
//
// Hernán, 30/12/2026: «podría escoger cuál es el documento a sacar fotos y
// descripción y ahí lo organices en la exportación».
//
// Acá se listan los PDF guardados en el presupuesto —las cotizaciones y lo que
// se haya subido a mano—, se marca de cuáles salen las fotos y se dice cuántos
// rubros quedaron con la suya. Qué es una foto y de qué rubro es lo decide
// fotosDeLaCotizacion.js; el dibujo en el papel, anexoEnElPdf.js.
//
// Lo marcado se guarda con el presupuesto, como todo lo de esta pantalla. Las
// fotos no se guardan: se sacan del documento cada vez, así el anexo sale
// siempre con las descripciones como estén ese día.

const esPdf = a => /\.pdf$/i.test(a?.nombre || "");
const fecha = v => { const d = new Date(v); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit" }); };

/**
 * @param elegidos    ids de los documentos marcados
 * @param onElegir    (ids) => …
 * @param onFotos     (Map de id de rubro → imagen, o null) — tiene que ser estable (un setState)
 * @param onLeyendo   (bool) — ídem
 * @param noSale      el formato no lleva anexo (para cotizar)
 */
export default function AnexoDeFotos({ presupuestoId, items = [], elegidos = [], onElegir, onFotos, onLeyendo, noSale = false, seccion = {}, etiqueta = {} }) {
  const [papeles, setPapeles] = useState(null);     // null: buscando
  const [leidos, setLeidos] = useState({});         // id → { renglones } | { error }
  const pidiendo = useRef(new Set());
  const dicho = useRef("");

  useEffect(() => {
    let vivo = true;
    listarOriginales(presupuestoId).then(r => {
      if (vivo) setPapeles((r.archivos || []).filter(a => a.tipo !== "presupuesto" && a.ruta && !a.soltado_at && esPdf(a)));
    });
    return () => { vivo = false; };
  }, [presupuestoId]);

  const marcados = useMemo(() => (papeles || []).filter(a => elegidos.some(id => String(id) === String(a.id))), [papeles, elegidos]);

  // Cada documento marcado se lee una sola vez.
  useEffect(() => {
    marcados.forEach(a => {
      if (leidos[a.id] || pidiendo.current.has(a.id)) return;
      pidiendo.current.add(a.id);
      (async () => {
        try {
          const url = await enlaceArchivo(a.ruta);
          if (!url) throw new Error("no se pudo abrir el archivo guardado");
          const { paginas } = await leerFotosDelPdf(await cargarLector(), { url });
          setLeidos(l => ({ ...l, [a.id]: { renglones: renglonesConFoto(paginas) } }));
        } catch (e) {
          setLeidos(l => ({ ...l, [a.id]: { error: e?.message || "no se pudo leer" } }));
        } finally { pidiendo.current.delete(a.id); }
      })();
    });
  }, [marcados, leidos]);

  const leyendo = marcados.some(a => !leidos[a.id]);
  const resultado = useMemo(() => {
    const listos = marcados.filter(a => leidos[a.id]?.renglones);
    const renglones = listos.flatMap(a => leidos[a.id].renglones);
    const { pares, sobran } = emparejarFotos({ items, renglones });
    const fotos = new Map();
    pares.forEach(p => { if (p.renglon?.imagen) fotos.set(p.item.id, p.renglon.imagen); });
    return {
      fotos, documentos: listos.length, imagenes: renglones.length, rubros: fotos.size, sobran,
      firma: `${listos.map(a => a.id).join(",")}|${pares.map(p => `${p.item.id}:${p.indice}`).join(",")}`,
    };
  }, [marcados, leidos, items]);

  // Al documento se le avisa solo cuando cambió qué foto va con qué rubro.
  useEffect(() => {
    const firma = noSale ? "no sale" : resultado.firma;
    if (dicho.current === firma) return;
    dicho.current = firma;
    onFotos?.(noSale || !resultado.fotos.size ? null : resultado.fotos);
  }, [resultado, noSale, onFotos]);
  useEffect(() => { onLeyendo?.(leyendo); }, [leyendo, onLeyendo]);

  const marcar = (a, si) => {
    const sin = elegidos.filter(id => String(id) !== String(a.id));
    onElegir?.(si ? [...sin, a.id] : sin);
  };
  const fallidos = marcados.filter(a => leidos[a.id]?.error);
  const d = resultado.documentos ? dichoDeLasFotos({ documentos: resultado.documentos, fotos: resultado.imagenes, rubros: resultado.rubros, sobran: resultado.sobran }) : null;

  return (
    <div style={seccion} className="exportar-anexo">
      <div style={etiqueta}>ANEXO CON FOTOS DE LO COTIZADO</div>
      {papeles === null ? (
        <div style={{ fontSize: 12, color: colors.muted }}>Buscando los documentos de este presupuesto…</div>
      ) : !papeles.length ? (
        <div className="anexo-sin-papeles" style={{ fontSize: 12, color: colors.muted, lineHeight: 1.45 }}>
          Este presupuesto no tiene ningún PDF guardado. Cuando subas una cotización en PDF que traiga fotos, acá vas a poder elegirla para que sus fotos salgan al final del documento.
        </div>
      ) : (
        <>
          <div style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.45, marginBottom: 8 }}>
            Elegí de qué documento salen las fotos. Van al final del PDF, cada una con el número y la descripción de su rubro. <strong>No sale ningún precio ni el nombre del proveedor.</strong>
          </div>
          <div style={{ display: "grid", gap: 5 }}>
            {papeles.map(a => {
              const si = marcados.includes(a);
              return (
                <label key={a.id} className="anexo-papel" style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12, color: si ? colors.ink : colors.muted,
                  background: colors.bg, borderRadius: colors.radiusSm, padding: "7px 9px", cursor: "pointer", lineHeight: 1.4, minWidth: 0 }}>
                  <input type="checkbox" checked={si} onChange={e => marcar(a, e.target.checked)} style={{ marginTop: 2 }} />
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    <strong>{a.nombre}</strong>
                    <span style={{ color: colors.muted }}> · {a.tipo === "cotizacion" ? "cotización" : "archivo"}{fecha(a.created_at) ? ` · ${fecha(a.created_at)}` : ""}</span>
                    {si && !leidos[a.id] && <span style={{ color: colors.muted }}> · <Loader2 size={11} /> sacando las fotos…</span>}
                  </span>
                </label>
              );
            })}
          </div>
          {fallidos.map(a => (
            <div key={a.id} className="anexo-error" style={{ fontSize: 12, color: colors.danger, marginTop: 7, lineHeight: 1.4 }}>
              No se pudo leer «{a.nombre}»: {leidos[a.id].error}. El documento sale sin sus fotos.
            </div>
          ))}
          {d && !leyendo && (
            <div className={d.bien ? "anexo-bien" : "anexo-nada"} style={{ fontSize: 12, marginTop: 8, lineHeight: 1.45, borderRadius: colors.radiusSm, padding: "7px 9px",
              background: d.bien ? colors.neutralSoft : "#FEF3C7", color: d.bien ? colors.ink : "#92400E" }}>
              {noSale ? "En el formato para cotizar el anexo no sale: es para el cliente." : d.texto}
              {!noSale && d.bien && " Sale en el PDF; el Excel no lo lleva."}
            </div>
          )}
        </>
      )}
    </div>
  );
}
