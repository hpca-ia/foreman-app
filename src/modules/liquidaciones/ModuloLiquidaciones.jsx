import { useState, useEffect, useCallback, useMemo } from "react";
import { colors } from "../../theme/colors";
import CampoProveedor from "../../components/CampoProveedor";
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
  const [nuevo, setNuevo] = useState(null);     // el formulario de contrato nuevo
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

  if (abierto?.tipo === "contrato") {
    return <FichaContrato id={abierto.id} puede={puede} onVolver={() => { setAbierto(null); cargar(); }} onCambio={cargar}
      onAbrirPlanilla={id => setAbierto({ tipo: "planilla", id })} />;
  }
  if (abierto?.tipo === "planilla") {
    return <FichaPlanilla id={abierto.id} currentUser={currentUser} puede={puede}
      proyectoDe={obraId => proyectoDeObra.get(Number(obraId))?.nombre || ""} onVolver={() => { setAbierto(null); cargar(); }}
      onCambio={cargar} onAbrirContrato={id => setAbierto({ tipo: "contrato", id })} />;
  }

  const crearContrato = async () => {
    const obraId = nuevo.obraId || (visibles.length === 1 ? visibles[0].obra_id : null);
    if (!obraId) { setAviso("Elegí el proyecto del contrato."); return; }
    if (!String(nuevo.proveedor || "").trim()) { setAviso("Falta el proveedor."); return; }
    setNuevo(n => ({ ...n, ocupado: true }));
    const r = await datos.nuevoContrato({ obraId, proveedor: nuevo.proveedor, ruc: nuevo.ruc, objeto: nuevo.objeto, fecha: nuevo.fecha });
    if (r.error) { setAviso(r.error); setNuevo(n => ({ ...n, ocupado: false })); return; }
    setNuevo(null); setAviso("");
    setAbierto({ tipo: "contrato", id: r.contrato.id });
  };

  const crearPlanilla = async k => {
    const r = await datos.nuevaPlanilla(k.id);
    if (r.error) { setAviso(r.error); return; }
    setEligePlanilla(false);
    setAbierto({ tipo: "planilla", id: r.planilla.id });
  };

  const campo = { border: `1px solid ${colors.border}`, borderRadius: 8, padding: "7px 9px", fontSize: 13, fontFamily: colors.font, width: "100%", boxSizing: "border-box" };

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
          <Boton tono="borde" onClick={() => { setAviso(""); setEligePlanilla(false); setNuevo({ obraId: visibles.length === 1 ? visibles[0].obra_id : "", proveedor: "", ruc: "", objeto: "", fecha: "" }); }}>+ Nuevo contrato</Boton>
          <Boton tono="brand" apagado={!vigentes.length} onClick={() => {
            if (!vigentes.length) { setAviso("Primero hace falta un contrato: la planilla se arma con sus rubros."); return; }
            setAviso(""); setNuevo(null); setEligePlanilla(true);
          }}>+ Nueva planilla de liquidación</Boton>
        </div>
      </div>

      {aviso && (
        <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, color: "#7c3d06", borderRadius: 8, padding: "8px 12px", fontSize: 12.5, marginBottom: 10, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span>{aviso}</span><button type="button" onClick={() => setAviso("")} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted }}>×</button>
        </div>
      )}
      {error && <div style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, color: colors.danger, borderRadius: 8, padding: "8px 12px", fontSize: 12.5, marginBottom: 10 }}>{error}</div>}

      {nuevo && (
        <Caja titulo="CONTRATO NUEVO">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            <label style={{ fontSize: 11.5, color: colors.inkSoft }}>Proyecto
              <select value={nuevo.obraId} onChange={e => setNuevo(n => ({ ...n, obraId: e.target.value }))} style={campo}>
                <option value="">Elegí el proyecto</option>
                {proyectos.filter(p => editable(p.obra_id)).map(p => <option key={p.id} value={p.obra_id}>{p.nombre}</option>)}
              </select>
            </label>
            <label style={{ fontSize: 11.5, color: colors.inkSoft }}>Proveedor
              <CampoProveedor valor={nuevo.proveedor} onChange={v => setNuevo(n => ({ ...n, proveedor: v }))}
                ruc={nuevo.ruc} onRuc={v => setNuevo(n => ({ ...n, ruc: v }))} registrar={false} estilo={campo} />
            </label>
            <label style={{ fontSize: 11.5, color: colors.inkSoft }}>RUC
              <input value={nuevo.ruc} onChange={e => setNuevo(n => ({ ...n, ruc: e.target.value }))} style={campo} />
            </label>
            <label style={{ fontSize: 11.5, color: colors.inkSoft }}>Objeto
              <input value={nuevo.objeto} placeholder="Qué se contrata" onChange={e => setNuevo(n => ({ ...n, objeto: e.target.value }))} style={campo} />
            </label>
            <label style={{ fontSize: 11.5, color: colors.inkSoft }}>Fecha del contrato
              <input type="date" value={nuevo.fecha} onChange={e => setNuevo(n => ({ ...n, fecha: e.target.value }))} style={campo} />
            </label>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
            <Boton tono="brand" ocupado={nuevo.ocupado} onClick={crearContrato}>Crear el contrato</Boton>
            <Boton tono="borde" onClick={() => setNuevo(null)}>Cancelar</Boton>
            <span style={{ fontSize: 11.5, color: colors.inkSoft }}>El código (CT-01, CT-02…) sale solo. El anticipo, la garantía y los rubros se cargan adentro.</span>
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
