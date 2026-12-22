import { useState, useEffect, useCallback, useMemo } from "react";
import { colors } from "../../theme/colors";
import * as datos from "./datos";
import { plata, periodoCorto, estadoDe, leTocaA, meToca, pagadaEnParte, GRUPOS, estaEn, contarGrupos, grupoInicial } from "./reglas";
import { Chip, Caja, Boton, th, td, num } from "./piezas";
import FichaContrato from "./FichaContrato";
import FichaPlanilla from "./FichaPlanilla";

// LIQUIDACIONES A PROVEEDORES (fase 1a, plan aprobado por Hernán el 20/12/2026
// y dibujos el 22/12/2026). Las planillas de liquidación de cada proveedor o
// subcontratista, contra su contrato: lo ejecutado en el período, con el
// anticipo y la garantía, y su recorrido de aprobación. Las planillas del
// Control de Obra no cambian.
//
// Solo lo ve quien tiene el permiso «liquidaciones.ver», que nace apagado para
// todos. La base también lo comprueba (migración 237).

export default function ModuloLiquidaciones({ currentUser, puede, nivelProyecto }) {
  const [proyectos, setProyectos] = useState([]);
  const [proyecto, setProyecto] = useState("todos");
  const [planillas, setPlanillas] = useState([]);
  const [contratos, setContratos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [solapa, setSolapa] = useState("planillas");
  const [grupo, setGrupo] = useState(null);
  const [abierto, setAbierto] = useState(null); // { tipo: "contrato" | "planilla", id }
  const [eligeProyecto, setEligeProyecto] = useState(false); // para un contrato nuevo, con varios proyectos
  const [eligePlanilla, setEligePlanilla] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    datos.cargarProyectos().then(r => {
      setProyectos((r.proyectos || []).filter(p => !nivelProyecto || !!nivelProyecto(p.id)));
      if (r.error) setError(r.error);
    });
  }, [nivelProyecto]);

  const visibles = useMemo(() => (proyecto === "todos" ? proyectos : proyectos.filter(p => String(p.id) === String(proyecto))), [proyectos, proyecto]);
  const obraIds = useMemo(() => visibles.map(p => p.obra_id).filter(Boolean), [visibles]);
  const proyectoDeObra = useMemo(() => new Map(proyectos.map(p => [Number(p.obra_id), p])), [proyectos]);

  const cargar = useCallback(async () => {
    if (!obraIds.length) { setPlanillas([]); setContratos([]); setCargando(false); return; }
    const [r1, r2] = await Promise.all([datos.cargarResumen(obraIds), datos.cargarContratos(obraIds)]);
    setPlanillas(r1.planillas || []);
    setContratos(r2.contratos || []);
    setError(r1.error || r2.error || "");
    setCargando(false);
  }, [obraIds]);
  useEffect(() => { cargar(); }, [cargar]);

  const cuenta = useMemo(() => contarGrupos(planillas, currentUser, puede), [planillas, currentUser, puede]);
  const elGrupo = grupo || grupoInicial(planillas, currentUser, puede);
  const enLista = planillas.filter(p => estaEn(elGrupo, p, currentUser, puede));
  const vigentes = contratos.filter(k => k.estado === "vigente");
  const editable = obraId => {
    const p = proyectoDeObra.get(Number(obraId));
    return !nivelProyecto || (p && nivelProyecto(p.id) === "editar");
  };

  const nombreDe = obraId => proyectoDeObra.get(Number(obraId))?.nombre || "";
  if (abierto?.tipo === "contrato") {
    // Sin id es un contrato nuevo: la hoja se abre vacía y el contrato se crea solo.
    return <FichaContrato key={abierto.id || `nuevo-${abierto.obraId}`} id={abierto.id || null} obraNueva={abierto.obraId || null}
      puede={puede} proyectoDe={nombreDe} onVolver={() => { setAbierto(null); cargar(); }} onCambio={cargar}
      onAbrirPlanilla={id => setAbierto({ tipo: "planilla", id })} />;
  }
  if (abierto?.tipo === "planilla") {
    return <FichaPlanilla id={abierto.id} currentUser={currentUser} puede={puede}
      proyectoDe={nombreDe} onVolver={() => { setAbierto(null); cargar(); }}
      onCambio={cargar} onAbrirContrato={id => setAbierto({ tipo: "contrato", id })} />;
  }

  // Un contrato nuevo se abre ya a pantalla completa en su proyecto. Si se ven
  // varios proyectos, primero se elige cuál (con botones: nada desplegable).
  const conProyectos = proyectos.filter(p => p.obra_id && editable(p.obra_id));
  const delFiltro = visibles.filter(p => p.obra_id && editable(p.obra_id));
  const nuevoContrato = () => {
    setAviso(""); setEligePlanilla(false);
    if (delFiltro.length === 1) { setAbierto({ tipo: "contrato", id: null, obraId: delFiltro[0].obra_id }); return; }
    if (!conProyectos.length) { setAviso("No tenés ningún proyecto donde cargar un contrato."); return; }
    setEligeProyecto(true);
  };

  const crearPlanilla = async k => {
    const r = await datos.nuevaPlanilla(k.id);
    if (r.error) { setAviso(r.error); return; }
    setEligePlanilla(false);
    setAbierto({ tipo: "planilla", id: r.planilla.id });
  };


  return (
    <div style={{ fontFamily: colors.font, color: colors.ink }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 19, fontWeight: 700 }}>Liquidaciones</div>
          <div style={{ fontSize: 12.5, color: colors.inkSoft }}>Las planillas de liquidación de cada proveedor o subcontratista. Solo las ve quien tiene el permiso.</div>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <select value={proyecto} onChange={e => { setProyecto(e.target.value); setGrupo(null); }}
            style={{ border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12, fontFamily: colors.font, background: colors.surface }}>
            <option value="todos">Todos los proyectos</option>
            {proyectos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
          <Boton tono="borde" onClick={nuevoContrato}>+ Nuevo contrato</Boton>
          <Boton tono="brand" apagado={!vigentes.length} onClick={() => {
            if (!vigentes.length) { setAviso("Primero hace falta un contrato: la planilla se arma con sus rubros."); return; }
            setAviso(""); setEligeProyecto(false); setEligePlanilla(true);
          }}>+ Nueva planilla de liquidación</Boton>
        </div>
      </div>

      {aviso && (
        <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, color: "#7c3d06", borderRadius: 8, padding: "8px 12px", fontSize: 12.5, marginBottom: 10, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span>{aviso}</span><button type="button" onClick={() => setAviso("")} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted }}>×</button>
        </div>
      )}
      {error && <div style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, color: colors.danger, borderRadius: 8, padding: "8px 12px", fontSize: 12.5, marginBottom: 10 }}>{error}</div>}

      {eligeProyecto && (
        <Caja titulo="¿DE QUÉ PROYECTO ES EL CONTRATO?">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(delFiltro.length ? delFiltro : conProyectos).map(p => (
              <Boton key={p.id} tono="borde" onClick={() => { setEligeProyecto(false); setAbierto({ tipo: "contrato", id: null, obraId: p.obra_id }); }}>{p.nombre}</Boton>
            ))}
            <Boton tono="borde" chico onClick={() => setEligeProyecto(false)} style={{ alignSelf: "center" }}>Cancelar</Boton>
          </div>
        </Caja>
      )}

      {eligePlanilla && (
        <Caja titulo="¿DE QUÉ CONTRATO ES LA PLANILLA?" sinRelleno>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {vigentes.map(k => (
                <tr key={k.id} onClick={() => crearPlanilla(k)} style={{ cursor: "pointer" }}>
                  <td style={td}><b>{k.proveedor_nombre}</b></td>
                  <td style={td}>{k.codigo} · {k.objeto || "sin objeto"}</td>
                  <td style={{ ...td, color: colors.inkSoft }}>{proyectoDeObra.get(Number(k.obra_id))?.nombre || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ padding: "8px 14px" }}><Boton tono="borde" chico onClick={() => setEligePlanilla(false)}>Cancelar</Boton></div>
        </Caja>
      )}

      <div style={{ display: "flex", gap: 4, borderBottom: `1px solid ${colors.border}`, marginBottom: 12 }}>
        {[["planillas", "Planillas de liquidación"], ["contratos", `Contratos (${contratos.length})`]].map(([id, t]) => (
          <button key={id} type="button" onClick={() => setSolapa(id)}
            style={{ border: "none", background: "none", padding: "8px 12px", fontSize: 13, fontWeight: 600, fontFamily: colors.font, cursor: "pointer",
              color: solapa === id ? colors.brand : colors.inkSoft, borderBottom: `2px solid ${solapa === id ? colors.brand : "transparent"}`, marginBottom: -1 }}>{t}</button>
        ))}
      </div>

      {cargando ? <div style={{ padding: 40, color: colors.muted, textAlign: "center", fontSize: 13 }}>Cargando…</div>
        : solapa === "planillas" ? (
          <>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              {GRUPOS.map(g => (
                <Chip key={g.id} tono={g.tono} activo={elGrupo === g.id} onClick={() => setGrupo(g.id)} style={{ fontSize: 12, padding: "4px 11px" }}>
                  {g.texto} · {cuenta[g.id] || 0}
                </Chip>
              ))}
            </div>
            <Caja sinRelleno>
              {!enLista.length ? (
                <div style={{ padding: 30, color: colors.muted, textAlign: "center", fontSize: 13 }}>
                  {planillas.length ? "No hay planillas en este grupo." : contratos.length ? "Todavía no hay planillas de liquidación." : "Todavía no hay contratos. Empezá por «+ Nuevo contrato»."}
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead><tr>
                      <th style={th}>PROVEEDOR</th><th style={th}>CONTRATO</th><th style={th}>PLANILLA</th><th style={th}>PERÍODO</th>
                      <th style={{ ...th, ...num }}>VALOR SIN IVA</th><th style={{ ...th, ...num }}>TOTAL A PAGAR</th><th style={th}>ESTADO</th><th style={th}>LE TOCA A</th>
                    </tr></thead>
                    <tbody>
                      {enLista.map(p => {
                        const e = estadoDe(p);
                        const mia = meToca(p, currentUser, puede);
                        return (
                          <tr key={p.planilla_id} onClick={() => setAbierto({ tipo: "planilla", id: p.planilla_id })}
                            style={{ cursor: "pointer", background: mia ? "#FFFBF4" : "transparent" }}>
                            <td style={td}><b>{p.proveedor_nombre}</b>
                              {proyecto === "todos" && <div style={{ fontSize: 11, color: colors.muted }}>{proyectoDeObra.get(Number(p.obra_id))?.nombre || ""}</div>}
                            </td>
                            <td style={td}>{p.codigo} · {p.objeto}{p.sin_anticipo && <span style={{ color: colors.muted }}> · sin anticipo</span>}</td>
                            <td style={td}>N° {p.numero}{p.es_final && <> <Chip tono="brand">final</Chip></>}</td>
                            <td style={td}>{periodoCorto(p.desde, p.hasta)}</td>
                            <td style={{ ...td, ...num }}>{plata(p.base)}</td>
                            <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(p.total_a_pagar)}</td>
                            <td style={td}>
                              <Chip tono={e.tono}>{e.texto}</Chip>
                              {p.observada_texto && p.estado === "borrador" && <div style={{ fontSize: 11, color: colors.inkSoft }}>«{String(p.observada_texto).slice(0, 60)}»</div>}
                              {pagadaEnParte(p) && <div style={{ fontSize: 11, color: colors.inkSoft }}>{plata(p.pagado)} · el saldo de {plata(p.saldo_paso)} pasa a la N° {p.numero + 1}</div>}
                              {p.estado === "pagada" && (p.pago_tr || p.pago_fecha) && <div style={{ fontSize: 11, color: colors.inkSoft }}>{[p.pago_tr ? `TR ${p.pago_tr}` : null, p.pago_fecha ? periodoCorto(p.pago_fecha, null) : null].filter(Boolean).join(" · ")}</div>}
                              {p.estado === "pagada" && !p.pago_factura_id && <div style={{ marginTop: 3 }}><Chip tono="ambar">falta la factura</Chip></div>}
                              {(p.pasan > 0 || p.adicionales > 0) && (
                                <div style={{ display: "flex", gap: 4, marginTop: 3, flexWrap: "wrap" }}>
                                  {p.pasan > 0 && <Chip tono="mal">{p.pasan} pasa{p.pasan === 1 ? "" : "n"} lo contratado</Chip>}
                                  {p.adicionales > 0 && <Chip tono="ambar">{p.adicionales} adicional{p.adicionales === 1 ? "" : "es"}</Chip>}
                                </div>
                              )}
                            </td>
                            <td style={td}>{leTocaA(p) ? <>{leTocaA(p)}{mia ? <b> (vos)</b> : ""}</> : <span style={{ color: colors.muted }}>—</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Caja>
            <div style={{ fontSize: 11.5, color: colors.inkSoft }}>
              Cada una se llama «Planilla de liquidación N° …». Las del Control de Obra no cambian. «Total a pagar» es lo de la última línea de tu formato.
            </div>
          </>
        ) : (
          <Caja sinRelleno>
            {!contratos.length ? (
              <div style={{ padding: 30, color: colors.muted, textAlign: "center", fontSize: 13 }}>Todavía no hay contratos. Empezá por «+ Nuevo contrato».</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>CÓDIGO</th><th style={th}>PROVEEDOR</th><th style={th}>OBJETO</th><th style={th}>PROYECTO</th><th style={th}>ESTADO</th></tr></thead>
                <tbody>
                  {contratos.map(k => (
                    <tr key={k.id} onClick={() => setAbierto({ tipo: "contrato", id: k.id })} style={{ cursor: "pointer" }}>
                      <td style={td}><b>{k.codigo}</b></td>
                      <td style={td}>{k.proveedor_nombre}</td>
                      <td style={td}>{k.objeto || <span style={{ color: colors.muted }}>—</span>}</td>
                      <td style={{ ...td, color: colors.inkSoft }}>{proyectoDeObra.get(Number(k.obra_id))?.nombre || ""}</td>
                      <td style={td}><Chip tono={k.estado === "vigente" ? "ok" : "gris"}>{k.estado === "vigente" ? "Vigente" : k.estado === "terminado" ? "Terminado" : "Anulado"}</Chip></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Caja>
        )}
    </div>
  );
}
