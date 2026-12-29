import { useState, useEffect, useCallback, useRef } from "react";
import { Search, FileText, ChevronLeft, Ruler } from "lucide-react";
import { colors } from "../../../theme/colors";
import { inputStyle } from "../../../components/ui/Input";
import { enlacesDeVistas } from "../../documentos/datos";
import { archivoParaDibujar } from "../../observaciones/planos/dibujoDePlano";
import { pelado } from "../../../lib/buscarRubros";
import { enlace } from "../partes";
import { cargarPlanosParaMarcar } from "./datosDelPlano";
import { planosParaMarcar, marcadoDice, versionViejaDice } from "./medicion";
import { pasandoDice } from "./versiones";
import PlanoDeMateriales from "./PlanoDeMateriales";

// DÓNDE VA CADA MATERIAL: SE ELIGE EL PLANO.
//
// Hernán, 17/12/2026: «la aprobación de materiales debería tener un pdf plano
// donde se pueda señalar en dónde va tal material?», y sobre de quién es el
// plano: «el plano es un pdf mío». Son los que ya están en Documentos: acá no
// se sube nada. Están los que tienen un PDF o una imagen, con lo que cada uno
// ya tiene marcado y en cuántas hojas tiene la escala.
//
// Si se llega desde la ficha de un material —«Ver en el plano»—, se abre
// directo ese plano, en esa hoja, con ese material ya elegido; y al cerrarlo
// se vuelve a la ficha.

const porCodigo = (a, b) => String(a.documento.codigo || "").localeCompare(String(b.documento.codigo || ""), "es", { numeric: true });
const vacio = { textAlign: "center", color: colors.muted, padding: "34px 20px", fontSize: 13, lineHeight: 1.6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd };
const mismo = (a, b) => a != null && b != null && String(a) === String(b);

/**
 * @param leadId         el proyecto
 * @param volverA        a dónde se vuelve, dicho: el nombre del proyecto, o el código del material si se llegó desde su ficha
 * @param puede          si esta persona puede marcar (entra al proyecto)
 * @param verAnteriores  si su cargo ve las versiones anteriores de un documento
 * @param pedido         null, o { documentoId, hoja, materialId }: lo que se abre de entrada
 * @param onCerrar       (huboCambio) => void
 */
export default function DondeVa({ leadId, volverA = "", quien, puede = false, verAnteriores = true, pedido = null, onCerrar }) {
  const [datos, setDatos] = useState(null);
  const [miniaturas, setMiniaturas] = useState({});
  const [buscar, setBuscar] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [noEsta, setNoEsta] = useState(false);
  const huboCambio = useRef(false);
  // Se llegó desde la ficha de un material a UN plano: se abre directo, y al cerrarlo se vuelve a la ficha.
  const documentoPedido = pedido?.documentoId ?? null;
  const [directo, setDirecto] = useState(documentoPedido != null);

  const cargar = useCallback(async () => {
    const d = await cargarPlanosParaMarcar(leadId);
    setDatos(d);
    if (!d.error) enlacesDeVistas(d.documentos.map(x => x.vigente).filter(Boolean)).then(m => setMiniaturas(m || {})).catch(() => {});
    return d;
  }, [leadId]);

  useEffect(() => {
    let sigue = true;
    cargar().then(d => {
      if (!sigue || documentoPedido == null) return;
      const doc = (d.documentos || []).find(x => mismo(x.id, documentoPedido));
      if (doc) { setAbierto(doc); return; }
      // No está entre los planos que esta persona ve: queda la lista.
      setDirecto(false); setNoEsta(!d.error);
    });
    return () => { sigue = false; };
  }, [cargar, documentoPedido]);

  function alCerrarElPlano(hubo) {
    if (hubo) huboCambio.current = true;
    if (directo) { onCerrar?.(huboCambio.current); return; }
    setAbierto(null);
    cargar();
  }

  const planos = datos && !datos.error ? planosParaMarcar(datos.documentos, datos.marcas, datos.escalas) : [];
  // Los planos cuyo marcado se está pasando a una versión nueva y todavía no se aplicó (migración 529): a cuál.
  const pasandoA = d => {
    const p = (datos?.pasadas || []).find(x => mismo(x.documento_id, d.id));
    return p ? (d.revisiones || []).find(r => mismo(r.id, p.a_revision_id))?.revision ?? "nueva" : null;
  };
  const dibujables = planos.filter(p => archivoParaDibujar(p.revision));
  const q = pelado(buscar.trim());
  const vistos = dibujables.filter(p => !q || pelado(`${p.documento.codigo} ${p.documento.titulo}`).includes(q)).sort(porCodigo);
  const sinPdf = planos.length - dibujables.length;
  // Mientras se abre el plano pedido desde la ficha no se muestra la lista: sería un parpadeo.

  return (
    <div className="donde-va" style={{ fontFamily: colors.font }}>
      {!directo && (
        <>
          <button type="button" style={{ ...enlace, marginBottom: 3 }} onClick={() => onCerrar?.(huboCambio.current)}><ChevronLeft size={13} style={{ verticalAlign: -2 }} /> {volverA || "Materiales"}</button>
          <div style={{ fontSize: 20, fontWeight: 700, color: colors.ink }}>Dónde va cada material</div>
          <div style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.5, margin: "3px 0 12px", maxWidth: 720 }}>
            Elegí el plano. Ahí marcás dónde va cada material, y FOREMAN lo mide con la escala que le des a la hoja: las zonas y las paredes en m², las líneas en metros y los puntos por unidad.
            Los planos son los que están en Documentos, en su versión más actual.
          </div>

          {noEsta && <div role="status" style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, borderRadius: 8, padding: "7px 10px", marginBottom: 9 }}>Ese plano no está entre los que tu cargo ve en Documentos.</div>}
          {datos?.error && <div role="alert" className="sin-donde-va" style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 13, marginBottom: 9 }}>{datos.error}</div>}
          {!datos && <div style={{ fontSize: 12, color: colors.inkSoft, padding: 12 }}>Cargando…</div>}
          {datos && !datos.error && !planos.length && (
            <div className="sin-planos" style={vacio}>Este proyecto todavía no tiene planos.<br />Se suben en Documentos; acá se marca dónde va cada material.</div>
          )}
          {datos && !datos.error && !!planos.length && !dibujables.length && (
            <div className="sin-planos" style={vacio}>Ningún documento de este proyecto tiene un PDF o una imagen para marcar.<br />Un CAD se marca con su PDF al lado.</div>
          )}

          {!!dibujables.length && (
            <div style={{ position: "relative", marginBottom: 10, maxWidth: 720 }}>
              <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: colors.muted }} />
              <input aria-label="Buscar un plano" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar por código o nombre…" style={{ ...inputStyle, paddingLeft: 30, background: "#fff" }} />
            </div>
          )}
          {!!dibujables.length && !vistos.length && <div style={{ fontSize: 12, color: colors.inkSoft, padding: "6px 2px" }}>Ningún plano dice «{buscar.trim()}».</div>}

          <div style={{ maxWidth: 720 }}>
            {vistos.map(p => {
              const d = p.documento;
              const mini = miniaturas[d.vigente?.id];
              return (
                <button key={d.id} className="plano-para-marcar" onClick={() => { setNoEsta(false); setAbierto(d); }}
                  style={{ display: "flex", gap: 10, alignItems: "center", width: "100%", textAlign: "left", background: colors.surface, border: `1px solid ${colors.border}`,
                    borderRadius: colors.radiusMd, padding: 8, cursor: "pointer", fontFamily: colors.font, marginBottom: 6 }}>
                  {/* La miniatura va entera en su cuadro, sin recortar. */}
                  {mini
                    ? <img src={mini} alt="" style={{ width: 56, height: 42, objectFit: "contain", borderRadius: 5, border: `1px solid ${colors.border}`, flexShrink: 0, background: "#fff" }} />
                    : <span style={{ width: 56, height: 42, borderRadius: 5, background: colors.neutralSoft, color: colors.muted, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><FileText size={18} /></span>}
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 11, fontWeight: 700, color: colors.brand }}>{d.codigo} · rev. {p.revision?.revision}</span>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.titulo}</span>
                    <span className="lo-que-tiene" style={{ display: "block", fontSize: 10.5, color: p.marcas ? colors.inkSoft : colors.muted, marginTop: 1 }}>
                      {marcadoDice(p.marcas, p.materiales)}
                      {p.hojasConEscala > 0 && <> · <Ruler size={10} style={{ verticalAlign: -1 }} /> escala en {p.hojasConEscala === 1 ? "1 hoja" : `${p.hojasConEscala} hojas`}</>}
                    </span>
                    {p.vieja && pasandoA(d) == null && <span className="version-vieja" style={{ display: "block", fontSize: 10.5, color: colors.warning, fontWeight: 600, marginTop: 1 }}>{versionViejaDice(p.revision?.revision, p.vigente?.revision, Number(p.vigente?.id) > Number(p.revision?.id))}</span>}
                    {pasandoA(d) != null && <span className="pasandose" style={{ display: "block", fontSize: 10.5, color: colors.warning, fontWeight: 600, marginTop: 1 }}>{pasandoDice(pasandoA(d))}</span>}
                  </span>
                </button>
              );
            })}
          </div>

          {sinPdf > 0 && !!dibujables.length && (
            <div style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>
              {sinPdf === 1 ? "Un documento no aparece porque no tiene" : `${sinPdf} documentos no aparecen porque no tienen`} un PDF ni una imagen para marcar.
            </div>
          )}
        </>
      )}
      {directo && !abierto && <div style={{ color: colors.muted, fontSize: 13, padding: "30px 0", textAlign: "center" }}>Abriendo el plano…</div>}

      {abierto && (
        <PlanoDeMateriales key={abierto.id} documento={abierto} leadId={leadId} quien={quien} puede={puede} verAnteriores={verAnteriores}
          materialInicial={pedido?.materialId ?? null} hojaInicial={directo ? pedido?.hoja || 1 : 1} onCerrar={alCerrarElPlano} />
      )}
    </div>
  );
}
