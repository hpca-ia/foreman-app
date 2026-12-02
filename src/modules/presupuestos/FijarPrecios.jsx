import { useState } from "react";
import { X } from "lucide-react";
import Modal from "../../components/ui/Modal";
import { colors } from "../../theme/colors";
import { paraFijar } from "./precioYUtilidad";
import { numerosDePantalla } from "./subcapitulos";

// FIJAR PRECIOS.
//
// Hernán, 2/12/2026: los rubros que vienen de otros presupuestos traen en
// Util% un porcentaje que «no es una utilidad, es un ajuste de precio», y
// poner Util% en 0 les devuelve el precio viejo.
//
// Acá se ven todos los rubros que tienen un %, juntos y por capítulo, y se
// elige cuáles son ajustes. A esos se les fija el precio: el precio final
// queda igual, pasa a ser la base, y Util% queda en 0. El total no cambia.
//
// NO VIENE NINGUNO MARCADO. Cuál es ajuste y cuál es utilidad de verdad no se
// puede saber mirando el número: lo sabe quien armó el presupuesto.

const fmt = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = v => `${(Math.round((Number(v) || 0) * 100) / 100).toLocaleString("es-EC")} %`;

export default function FijarPrecios({ items, capitulos, onCerrar, onFijar }) {
  const { seFijan, conCosto, sinPrecio } = paraFijar(items);
  const [marcados, setMarcados] = useState([]);
  const [trabajando, setTrabajando] = useState(false);
  const vigentes = marcados.filter(id => seFijan.some(i => i.id === id));
  const esta = id => vigentes.includes(id);
  const poner = (ids, si) => setMarcados(m => { const sin = m.filter(x => !ids.includes(x)); return si ? [...sin, ...ids] : sin; });

  // Por capítulo y en el orden del presupuesto, con el número que tiene cada rubro en la pantalla.
  // Con subcapítulos el número es el de tres partes (4.1.1): sale de la misma cuenta que la pantalla.
  const dePantalla = numerosDePantalla(capitulos || [], items || []);
  const grupos = [...(capitulos || [])].sort((a, b) => a.orden - b.orden).map(c => {
    const delCap = (items || []).filter(i => i.capitulo === c.nombre).sort((a, b) => (!!a.extra - !!b.extra) || (a.orden - b.orden));
    return { cap: c, rubros: seFijan.filter(i => i.capitulo === c.nombre).map(i => ({ ...i, numero: dePantalla.get(i.id) || `${c.orden}.${delCap.findIndex(x => x.id === i.id) + 1}` })) };
  }).filter(g => g.rubros.length);
  const sueltos = seFijan.filter(i => !(capitulos || []).some(c => c.nombre === i.capitulo));
  if (sueltos.length) grupos.push({ cap: { nombre: "Sin capítulo", orden: "" }, rubros: sueltos.map(i => ({ ...i, numero: "" })) });

  const fijar = async () => {
    if (!vigentes.length || trabajando) return;
    setTrabajando(true);
    const bien = await onFijar(vigentes);
    setTrabajando(false);
    if (bien) onCerrar();
  };

  const casilla = { width: 16, height: 16, accentColor: colors.brand, cursor: "pointer", flexShrink: 0 };
  const suelto = { background: "none", border: "none", color: colors.brand, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, padding: 0 };

  return (
    <Modal maxWidth={720}>
      <div className="fijar-precios">
        <div style={{ display: "flex", alignItems: "flex-start", marginBottom: 8 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>Fijar precios</div>
          <button onClick={onCerrar} aria-label="Cerrar" style={{ marginLeft: "auto", background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex" }}><X size={18} /></button>
        </div>
        <div style={{ fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.55, marginBottom: 12 }}>
          Estos rubros tienen un <strong>Util%</strong>, o una base distinta de su precio. Si en alguno eso no es una utilidad sino un <strong>ajuste de precio</strong> que
          viene de otro presupuesto, marcalo y fijalo: su <strong>precio final queda igual</strong>, pasa a ser la base, y Util% queda en 0.
          El total del presupuesto no cambia. Los que dejes sin marcar siguen como están.
        </div>

        {seFijan.length === 0 ? (
          <div className="nada-que-fijar" style={{ fontSize: 13, color: colors.inkSoft, background: colors.neutralSoft, borderRadius: 10, padding: "14px 16px", marginBottom: 12 }}>
            No hay ningún rubro para fijar.
          </div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 8 }}>
              <span className="cuantos-marcados" style={{ fontSize: 12.5, color: colors.ink, fontWeight: 600 }}>{vigentes.length} de {seFijan.length} marcados</span>
              <button className="marcar-todos" onClick={() => poner(seFijan.map(i => i.id), true)} style={suelto}>Marcar todos</button>
              <button className="marcar-ninguno" onClick={() => setMarcados([])} style={suelto}>Ninguno</button>
            </div>
            <div style={{ border: `1px solid ${colors.border}`, borderRadius: 10, overflow: "hidden", marginBottom: 12 }}>
              <div style={{ maxHeight: "48vh", overflowY: "auto" }}>
                {grupos.map(g => {
                  const ids = g.rubros.map(i => i.id), todos = ids.every(esta);
                  return (
                    <div key={g.cap.nombre} className="grupo-de-fijar">
                      <label style={{ display: "flex", alignItems: "center", gap: 9, padding: "7px 12px", background: colors.brandSoft, fontSize: 12, fontWeight: 700, color: colors.brand, cursor: "pointer" }}>
                        <input type="checkbox" className="marcar-el-capitulo" checked={todos} onChange={() => poner(ids, !todos)} style={casilla} />
                        <span style={{ flex: 1, minWidth: 0 }}>{g.cap.orden ? `${g.cap.orden}. ` : ""}{g.cap.nombre}</span>
                        <span style={{ fontWeight: 500 }}>{g.rubros.length === 1 ? "1 rubro" : `${g.rubros.length} rubros`}</span>
                      </label>
                      {g.rubros.map(i => (
                        <label key={i.id} className="rubro-de-fijar" style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 12px", borderTop: `1px solid ${colors.neutralSoft}`, cursor: "pointer",
                          background: esta(i.id) ? "#F7FBFA" : "#fff" }}>
                          <input type="checkbox" checked={esta(i.id)} onChange={() => poner([i.id], !esta(i.id))} style={casilla} />
                          <span style={{ flex: "1 1 200px", minWidth: 0, fontSize: 12.5, color: colors.ink, lineHeight: 1.35 }}>
                            {i.numero && <span style={{ color: colors.muted, marginRight: 6 }}>{i.numero}</span>}{i.descripcion}
                          </span>
                          <span style={{ flexShrink: 0, textAlign: "right", fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.4, whiteSpace: "nowrap" }}>
                            <span style={{ display: "block" }}>{Number(i.precio_base) > 0 ? `base $${fmt(i.precio_base)}` : "sin base"} · <strong style={{ color: Number(i.utilidad_pct) < 0 ? colors.danger : colors.ink }}>{pct(i.utilidad_pct)}</strong></span>
                            <span style={{ display: "block" }}>precio final <strong style={{ color: colors.ink }}>${fmt(i.precio_unitario)}</strong></span>
                          </span>
                        </label>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {(conCosto > 0 || sinPrecio > 0) && (
          <div className="no-se-tocan" style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.5, marginBottom: 12 }}>
            No aparecen acá, y no se tocan:
            {conCosto > 0 && <> {conCosto === 1 ? "1 rubro" : `${conCosto} rubros`} con el costo de una cotización de proveedor (ahí el % sí es margen){sinPrecio > 0 ? ";" : "."}</>}
            {sinPrecio > 0 && <> {sinPrecio === 1 ? "1 rubro" : `${sinPrecio} rubros`} con el precio en 0.</>}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
          <button className="no-fijar" onClick={onCerrar}
            style={{ background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, padding: "8px 14px", color: colors.inkSoft, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
            {seFijan.length ? "Cancelar" : "Cerrar"}
          </button>
          {seFijan.length > 0 && (
            <button className="si-fijar" onClick={fijar} disabled={!vigentes.length || trabajando}
              style={{ background: vigentes.length ? colors.brand : colors.neutralSoft, border: "none", borderRadius: 8, padding: "8px 16px", color: vigentes.length ? "#fff" : colors.muted,
                fontSize: 13, fontWeight: 700, cursor: vigentes.length && !trabajando ? "pointer" : "default", fontFamily: colors.font }}>
              {trabajando ? "Fijando…" : vigentes.length === 0 ? "Fijar precios" : vigentes.length === 1 ? "Fijar el precio de 1 rubro" : `Fijar el precio de ${vigentes.length} rubros`}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
