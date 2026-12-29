import { useState, useEffect } from "react";
import { ChevronRight, MapPin } from "lucide-react";
import { colors } from "../../../theme/colors";
import Button from "../../../components/ui/Button";
import { cargarDondeEsta } from "./datosDelPlano";
import { dondeEsta, sumaDe, medidaDice, versionViejaDice } from "./medicion";

// EN LA FICHA DE UN MATERIAL: DÓNDE ESTÁ MARCADO, Y CUÁNTO SUMA.
//
// La medida en el plano es la suma de todo lo marcado de ese material, en
// todas sus hojas. Acá va hoja por hoja, con lo que suma cada una, para que la
// cuenta se pueda seguir; tocando una se abre el plano en esa hoja.
//
// Lo que no tiene medida —una hoja sin escala, una pared sin alto— se dice:
// no se le inventa un número. Y si lo marcado está sobre una versión del plano
// que ya no es la vigente, se avisa: nada cambia solo.

const chico = { fontSize: 11, color: colors.muted, lineHeight: 1.45 };

/**
 * @param material  con `medido`, `medido_unidad` y `medido_sin_medir` (migración 528)
 * @param puede     si esta persona puede marcar
 * @param onAbrir   ({ documentoId, hoja } | {}) => void: abre ese plano, o la lista para elegir uno
 * @param arriba    lo que va encima: el título «MEDIDA EN EL PLANO» y lo que suma
 */
export default function MedidoEnElPlano({ material, puede = false, onAbrir, arriba = null }) {
  const [datos, setDatos] = useState(null);
  const id = material.id;
  // Si cambia lo medido (se marcó en otra pestaña), se vuelve a leer.
  const medido = material.medido;
  useEffect(() => {
    let sigue = true;
    cargarDondeEsta(id).then(d => { if (sigue) setDatos(d); });
    return () => { sigue = false; };
  }, [id, medido]);

  // Sin la migración 528 en esta base, de esto no se muestra nada. Mientras se lee, solo lo que ya se sabe del material.
  if (!datos || datos.sinTablas) return material.medido != null ? <div className="medido-en-el-plano">{arriba}</div> : null;
  const hojas = dondeEsta(datos.marcas, datos.documentos);
  const visto = sumaDe(datos.marcas);
  const total = material.medido == null ? null : Number(material.medido);
  // Lo que suman las hojas que esta persona ve tiene que dar lo medido; si no da, hay marcas en un plano que su cargo no ve.
  const noSeVeTodo = total != null && visto.total !== total;
  const anulado = material.estado === "anulado";

  return (
    <div className="medido-en-el-plano">
      {arriba}
      <div style={{ height: 6 }} />
      {datos.error && <div role="status" style={{ ...chico, color: colors.warning }}>{datos.error}</div>}

      {!datos.error && !hojas.length && total == null && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ ...chico, flex: "1 1 180px" }}>Todavía no está marcado en ningún plano. Marcándolo, FOREMAN lo mide: zonas y paredes en m², líneas en metros, puntos por unidad.</span>
          {puede && !anulado && onAbrir && <Button variant="outline" size="sm" onClick={() => onAbrir({})}><MapPin size={13} /> Marcar dónde va</Button>}
        </div>
      )}

      {!!hojas.length && (
        <div className="hojas-del-material" style={{ border: `1px solid ${colors.border}`, borderRadius: 8, overflow: "hidden", background: "#fff" }}>
          {hojas.map(h => {
            const d = datos.documentos[h.documento_id] || {};
            const sinMedida = h.total == null;
            return (
              <button key={`${h.documento_id}-${h.hoja}`} className="hoja-del-material" disabled={!onAbrir || anulado} onClick={() => onAbrir?.({ documentoId: h.documento_id, hoja: h.hoja })}
                style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", textAlign: "left", background: "transparent", border: "none", borderBottom: `1px solid ${colors.neutralSoft}`,
                  padding: "7px 10px", cursor: onAbrir && !anulado ? "pointer" : "default", fontFamily: colors.font }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 12, color: colors.ink, lineHeight: 1.4, overflowWrap: "anywhere" }}>
                    <b style={{ color: colors.brand }}>{h.codigo || "Plano"}</b>{d.marcada ? ` · rev. ${d.marcada}` : ""} · hoja {h.hoja}{h.titulo ? ` · ${h.titulo}` : ""}
                  </span>
                  <span style={{ display: "block", ...chico }}>
                    {h.marcas === 1 ? "1 marca" : `${h.marcas} marcas`}
                    {h.sinMedir > 0 && <span style={{ color: colors.warning }}> · {h.sinMedir === 1 ? "1 sin medir" : `${h.sinMedir} sin medir`}: falta la escala de la hoja o el alto de una pared</span>}
                  </span>
                  {d.vieja && <span className="version-vieja" style={{ display: "block", ...chico, color: colors.warning, fontWeight: 600 }}>{versionViejaDice(d.marcada, d.vigente, d.esNueva)}</span>}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: sinMedida ? colors.muted : colors.ink, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{sinMedida ? "sin medir" : medidaDice(h.total, h.unidad)}</span>
                {onAbrir && !anulado && <ChevronRight size={14} color={colors.muted} style={{ flexShrink: 0 }} />}
              </button>
            );
          })}
          {hojas.length > 1 && visto.total != null && (
            <div className="suma-de-las-hojas" style={{ display: "flex", gap: 8, alignItems: "baseline", padding: "6px 10px", fontSize: 12, fontWeight: 700, color: colors.ink, background: colors.bg }}>
              <span style={{ flex: 1 }}>Suman</span>
              <span style={{ fontVariantNumeric: "tabular-nums", paddingRight: onAbrir && !anulado ? 22 : 0 }}>{medidaDice(visto.total, visto.unidad)}</span>
            </div>
          )}
        </div>
      )}

      {noSeVeTodo && (
        <div className="no-se-ve-todo" role="status" style={{ ...chico, color: colors.warning, marginTop: 5 }}>
          En total tiene medido {medidaDice(total, material.medido_unidad)}: parte está marcada en un plano que tu cargo no ve en Documentos.
        </div>
      )}
      {!!hojas.length && puede && !anulado && onAbrir && (
        <div style={{ marginTop: 7 }}>
          <Button variant="outline" size="sm" onClick={() => onAbrir({})}><MapPin size={13} /> Marcar en otro plano</Button>
        </div>
      )}
    </div>
  );
}
