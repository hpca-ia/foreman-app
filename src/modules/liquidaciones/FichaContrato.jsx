import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { colors } from "../../theme/colors";
import { abrirArchivo } from "../../lib/archivos";
import PresupuestoFlotante from "../../components/PresupuestoFlotante";
import * as datos from "./datos";
import { plata, cantidad, pct, fechaLarga, estadoDe, pagadaEnParte } from "./reglas";
import { Chip, Caja, CampoNumero, CampoTexto, CampoFecha, Boton, Renglon, th, td, num } from "./piezas";
import RegistrarPago from "./RegistrarPago";
import LeerOferta from "./LeerOferta";

// EL CONTRATO DEL PROVEEDOR: lo que se contrató, a qué precio, con qué
// anticipo y qué garantía. Es la base de todas sus planillas de liquidación.
// El anticipo y la garantía son opcionales (Hernán, 21/12/2026: «Garantía es
// opcional así mismo no siempre se da anticipo»).
//
// Todo se guarda al salir de cada casilla. Lo que ya entró en una planilla
// enviada no cambia: el precio de ese rubro, el anticipo, la garantía y el IVA.
// La base lo impide aunque se intente por fuera de esta pantalla (migración 237).

export default function FichaContrato({ id, puede, onVolver, onAbrirPlanilla, onCambio }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [rubrosObra, setRubrosObra] = useState([]);
  const [eligiendo, setEligiendo] = useState(null); // el rubro del contrato
  const [busca, setBusca] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [borrando, setBorrando] = useState(false);
  const [pagandoAnticipo, setPagandoAnticipo] = useState(false);
  const [leyendoOferta, setLeyendoOferta] = useState(false);
  const subir = useRef(null);

  const cargar = useCallback(async () => {
    const r = await datos.cargarContrato(id);
    if (r.error) { setError(r.error); return; }
    setError(""); setD(r.contrato);
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);
  const obraId = d?.contrato?.obra_id;
  useEffect(() => { if (obraId) datos.rubrosDeLaObra(obraId).then(setRubrosObra); }, [obraId]);
  const porIdObra = useMemo(() => new Map(rubrosObra.map(r => [Number(r.id), r])), [rubrosObra]);

  if (error && !d) return <div style={{ padding: 30, color: colors.danger, fontSize: 13 }}>{error} <Boton tono="borde" chico onClick={onVolver}>Volver</Boton></div>;
  if (!d) return <div style={{ padding: 40, color: colors.muted, textAlign: "center", fontSize: 13 }}>Cargando…</div>;

  const k = d.contrato;
  const enUso = !!d.en_uso;
  const rubros = d.rubros || [];
  const planillas = d.planillas || [];
  const aprobadas = planillas.filter(p => ["revisada_oficina", "aprobada_fiscalizador", "lista_para_pago", "pagada"].includes(p.estado));
  const nros = aprobadas.map(p => p.numero);
  const deCuales = nros.length ? ` · planilla${nros.length === 1 ? "" : "s"} ${nros.length === 1 ? nros[0] : `${nros.slice(0, -1).join(", ")} y ${nros[nros.length - 1]}`}` : "";
  const total = Number(d.total) || 0;
  const liquidado = Number(d.liquidado) || 0;
  const hayBorrador = planillas.some(p => p.estado === "borrador");
  const hayFinal = planillas.some(p => p.es_final);
  const ultimoOrden = rubros.reduce((m, r) => Math.max(m, Number(r.orden) || 0), 0);
  const nroRubro = (() => { let i = 0; const m = {}; rubros.forEach(r => { if (!r.es_titulo) m[r.id] = ++i; }); return m; })();

  const hecho = async (r, dicho = "") => {
    if (r?.error) { setAviso(r.error); return r; }
    setAviso(dicho);
    await cargar();
    onCambio?.();
    return r;
  };
  const conCandado = async (que, fn) => { setOcupado(que); try { return await fn(); } finally { setOcupado(""); } };
  const guardar = async cambios => hecho(await datos.guardarContrato(k.id, cambios));

  const nuevaPlanilla = async () => {
    if (!rubros.some(r => !r.es_titulo)) { setAviso("Primero cargá los rubros del contrato."); return; }
    if (hayBorrador) { setAviso("Este contrato ya tiene una planilla en borrador: terminá esa primero."); return; }
    if (hayFinal) { setAviso("Este contrato ya tiene su planilla final."); return; }
    await conCandado("planilla", async () => {
      const r = await datos.nuevaPlanilla(k.id);
      if (r.error) { setAviso(r.error); return; }
      onCambio?.();
      onAbrirPlanilla(r.planilla.id);
    });
  };

  const subirOferta = async e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await conCandado("oferta", async () => {
      const r = await hecho(await datos.subirOferta(k.id, file), "Oferta guardada.");
      if (!r?.error && !enUso) setLeyendoOferta(true);
    });
  };

  const mover = async (r, paso) => {
    const lista = [...rubros].sort((a, b) => a.orden - b.orden || a.id - b.id);
    const i = lista.findIndex(x => x.id === r.id);
    const otro = lista[i + paso];
    if (!otro) return;
    const a = otro.orden === r.orden ? r.orden + paso : otro.orden;
    const r1 = await datos.guardarRubro(r.id, { orden: a });
    if (r1.error) { setAviso(r1.error); return; }
    await hecho(await datos.guardarRubro(otro.id, { orden: r.orden }));
  };

  // Una función y no un componente: así sus casillas no se rearman (y no pierden
  // el cursor) cada vez que se guarda otra.
  const porcentaje = (campo, texto, sinTexto) => {
    const v = k[campo];
    const sin = v == null;
    return (
      <div key={campo} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: `1px solid ${colors.neutralSoft}`, flexWrap: "wrap" }}>
        <span style={{ width: 150, fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>{texto}</span>
        {enUso ? (
          <span style={{ fontSize: 13, fontWeight: 600 }}>{sin ? sinTexto : pct(v)}</span>
        ) : (
          <>
            {!sin && <CampoNumero valor={v} decimales={3} ancho={64} ariaLabel={texto} onGuardar={async x => guardar({ [campo]: x })} />}
            {!sin && <span style={{ fontSize: 12 }}>%</span>}
            {campo !== "iva_pct" && (
              <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 12, cursor: "pointer" }}>
                <input type="checkbox" checked={sin} onChange={async e => guardar({ [campo]: e.target.checked ? null : campo === "anticipo_pct" ? 30 : 5 })} />
                {sinTexto}
              </label>
            )}
          </>
        )}
        {campo === "anticipo_pct" && !sin && <span style={{ fontSize: 12, color: colors.inkSoft }}>· {plata(d.anticipo_total)}</span>}
        {campo === "garantia_pct" && !sin && <span style={{ fontSize: 12, color: colors.inkSoft }}>de cada planilla, sin IVA</span>}
      </div>
    );
  };

  return (
    <div style={{ fontFamily: colors.font, color: colors.ink }}>
      <input ref={subir} type="file" hidden onChange={subirOferta} />
      <div style={{ fontSize: 12, color: colors.inkSoft, marginBottom: 6 }}>
        <button type="button" onClick={onVolver} style={{ border: "none", background: "none", padding: 0, color: colors.brand, cursor: "pointer", fontFamily: colors.font, fontSize: 12 }}>← Liquidaciones</button>
        {" › "}<b>{k.codigo}</b>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <div style={{ fontSize: 19, fontWeight: 700 }}>{k.codigo} · {k.objeto || <span style={{ color: colors.muted }}>sin objeto</span>}</div>
          <div style={{ fontSize: 12, color: colors.inkSoft }}>{k.proveedor_nombre}{k.proveedor_ruc ? ` · RUC ${k.proveedor_ruc}` : ""} · <Chip tono={k.estado === "vigente" ? "ok" : "gris"}>{k.estado === "vigente" ? "Vigente" : k.estado === "terminado" ? "Terminado" : "Anulado"}</Chip></div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "flex-start" }}>
          <Boton tono="brand" apagado={hayBorrador || hayFinal || !rubros.some(r => !r.es_titulo)} ocupado={ocupado === "planilla"} onClick={nuevaPlanilla}>+ Nueva planilla de liquidación</Boton>
        </div>
      </div>
      {aviso && (
        <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, color: "#7c3d06", borderRadius: 8, padding: "8px 12px", fontSize: 12.5, marginBottom: 10, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span>{aviso}</span><button type="button" onClick={() => setAviso("")} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted }}>×</button>
        </div>
      )}

      <div className="liq-dos">
        <div style={{ minWidth: 0 }}>
          <Caja>
            {[
              ["PROVEEDOR", <CampoTexto valor={k.proveedor_nombre} negrita ariaLabel="Proveedor" onGuardar={async v => v ? guardar({ proveedor_nombre: v }) : setAviso("El proveedor no puede quedar vacío.")} />],
              ["RUC", <CampoTexto valor={k.proveedor_ruc} ancho={160} ariaLabel="RUC" onGuardar={async v => guardar({ proveedor_ruc: v || null })} />],
              ["OBJETO", <CampoTexto valor={k.objeto} ariaLabel="Objeto del contrato" placeholder="Qué se contrata" onGuardar={async v => guardar({ objeto: v || null })} />],
              ["CÓDIGO", <CampoTexto valor={k.codigo} ancho={90} ariaLabel="Código" onGuardar={async v => v ? guardar({ codigo: v }) : setAviso("El código no puede quedar vacío.")} />],
              ["FECHA DEL CONTRATO", <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}><CampoFecha valor={k.fecha} ariaLabel="Fecha del contrato" onGuardar={async v => guardar({ fecha: v })} />{k.fecha && <span style={{ fontSize: 12, color: colors.inkSoft }}>{fechaLarga(k.fecha)}</span>}</span>],
            ].map(([t, campo]) => (
              <div key={t} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: `1px solid ${colors.neutralSoft}` }}>
                <span style={{ width: 150, flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>{t}</span>
                <div style={{ flex: 1, minWidth: 0 }}>{campo}</div>
              </div>
            ))}
            {porcentaje("anticipo_pct", "ANTICIPO", "sin anticipo")}
            {porcentaje("garantia_pct", "FONDO DE GARANTÍA", "sin garantía")}
            {porcentaje("iva_pct", "IVA", "")}
            <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 8 }}>
              {enUso
                ? "El anticipo, la garantía y el IVA ya no cambian: este contrato tiene planillas enviadas."
                : "El anticipo y la garantía son opcionales. Cuando se envíe la primera planilla, ya no cambian."}
            </div>
            <div style={{ marginTop: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }}>
              {k.oferta_path ? (
                <>
                  <span>📄 {k.oferta_nombre || "Oferta del proveedor"}</span>
                  <Boton tono="borde" chico onClick={() => abrirArchivo(k.oferta_path, { nombre: k.oferta_nombre })}>Ver el papel</Boton>
                  <Boton tono="borde" chico ocupado={ocupado === "oferta"} onClick={() => subir.current?.click()}>Subir otra</Boton>
                  {!enUso && !leyendoOferta && <Boton tono="brand" chico onClick={() => setLeyendoOferta(true)}>Leer los rubros con NOVA</Boton>}
                </>
              ) : (
                <Boton tono="borde" chico ocupado={ocupado === "oferta"} onClick={() => subir.current?.click()}>Subir la oferta del proveedor</Boton>
              )}
            </div>
          </Caja>

          {leyendoOferta && !enUso && k.oferta_path && (
            <LeerOferta contrato={k} rubrosObra={rubrosObra} ultimoOrden={ultimoOrden} onCancelar={() => setLeyendoOferta(false)}
              onListo={async n => { setLeyendoOferta(false); await hecho({}, `Se agregaron ${n} ${n === 1 ? "rubro" : "rubros"} de la oferta. Revisalos en la tabla.`); }} />
          )}
          <Caja titulo="RUBROS DEL CONTRATO" sinRelleno>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr>
                  <th style={th}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={th}>UND</th><th style={{ ...th, ...num }}>CONTRATADO</th>
                  <th style={{ ...th, ...num }}>P. UNITARIO</th><th style={{ ...th, ...num }}>TOTAL</th><th style={th}>RUBRO DEL PRESUPUESTO</th>
                  <th style={{ ...th, ...num }}>LIQUIDADO</th><th style={{ ...th, ...num }}>SALDO</th><th style={th} />
                </tr></thead>
                <tbody>
                  {rubros.map((r, i) => {
                    const obra = porIdObra.get(Number(r.obra_rubro_id));
                    const flechas = (
                      <span style={{ display: "inline-flex", gap: 2, whiteSpace: "nowrap" }}>
                        <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(r, -1)} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 11 }}>▲</button>
                        <button type="button" aria-label="Bajar" disabled={i === rubros.length - 1} onClick={() => mover(r, 1)} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 11 }}>▼</button>
                        {!r.en_uso && <button type="button" aria-label="Quitar" onClick={async () => hecho(await datos.borrarRubro(r.id))} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 14 }}>×</button>}
                      </span>
                    );
                    if (r.es_titulo) {
                      return (
                        <tr key={r.id}>
                          <td style={{ ...td, background: colors.bg }} />
                          <td colSpan={8} style={{ ...td, background: colors.bg }}>
                            <CampoTexto valor={r.descripcion} negrita ariaLabel="Título" onGuardar={async v => hecho(await datos.guardarRubro(r.id, { descripcion: v || "TÍTULO" }))} />
                          </td>
                          <td style={{ ...td, background: colors.bg }}>{flechas}</td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={r.id}>
                        <td style={td}>{nroRubro[r.id]}</td>
                        <td style={{ ...td, minWidth: 180 }}><CampoTexto valor={r.descripcion} placeholder="Qué se contrata" ariaLabel="Descripción del rubro"
                          onGuardar={async v => hecho(await datos.guardarRubro(r.id, { descripcion: v }))} /></td>
                        <td style={td}><CampoTexto valor={r.unidad} ancho={48} placeholder="m²" ariaLabel="Unidad" onGuardar={async v => hecho(await datos.guardarRubro(r.id, { unidad: v || null }))} /></td>
                        <td style={{ ...td, ...num }}><CampoNumero valor={r.cantidad} ariaLabel="Cantidad contratada" onGuardar={async v => hecho(await datos.guardarRubro(r.id, { cantidad: v }))} /></td>
                        <td style={{ ...td, ...num }}>{r.en_uso
                          ? <span title="Ya entró en una planilla enviada: su precio no cambia">{plata(r.precio_unitario)}</span>
                          : <CampoNumero valor={r.precio_unitario} ariaLabel="Precio unitario" onGuardar={async v => hecho(await datos.guardarRubro(r.id, { precio_unitario: v }))} />}</td>
                        <td style={{ ...td, ...num }}>{plata(r.total)}</td>
                        <td style={td}>
                          <button type="button" onClick={() => { setBusca(""); setEligiendo(r); }}
                            style={{ border: "none", borderRadius: 6, padding: "2px 7px", fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, textAlign: "left",
                              color: r.obra_rubro_id ? colors.brand : colors.danger, background: r.obra_rubro_id ? colors.brandSoft : colors.dangerSoft }}>
                            {r.obra_rubro_id ? `${obra?.numero ?? obra?.codigo ?? "·"} ${String(obra?.descripcion || "").slice(0, 32)}` : "Elegir"}
                          </button>
                        </td>
                        <td style={{ ...td, ...num }}>{cantidad(r.liquidado)}</td>
                        <td style={{ ...td, ...num, color: Number(r.saldo) < 0 ? colors.danger : colors.ink, fontWeight: Number(r.saldo) < 0 ? 700 : 400 }}>{cantidad(r.saldo)}</td>
                        <td style={td}>{flechas}</td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td colSpan={5} style={{ ...td, borderTop: `1.5px solid ${colors.border}` }}>
                      <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                        <Boton tono="borde" chico onClick={async () => hecho(await datos.agregarRubro(k.id, { orden: ultimoOrden + 1 }))}>+ Rubro</Boton>
                        <Boton tono="borde" chico onClick={async () => hecho(await datos.agregarRubro(k.id, { orden: ultimoOrden + 1, esTitulo: true }))}>+ Título</Boton>
                      </span>
                    </td>
                    <td style={{ ...td, ...num, fontWeight: 800, borderTop: `1.5px solid ${colors.border}` }}>{plata(total)}</td>
                    <td colSpan={4} style={{ ...td, fontSize: 11.5, color: colors.inkSoft, borderTop: `1.5px solid ${colors.border}` }}>El rubro del presupuesto se elige en el panel del costado.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Caja>
          <div style={{ fontSize: 11.5, color: colors.inkSoft, margin: "-4px 0 12px" }}>
            «Liquidado» suma solo las planillas aprobadas. Todo se guarda solo al salir de cada casilla.
          </div>

          {!planillas.length && (
            !borrando ? (
              <button type="button" onClick={() => setBorrando(true)} style={{ border: "none", background: "none", padding: 0, color: colors.danger, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>Borrar este contrato</button>
            ) : (
              <div style={{ fontSize: 12, background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 8, padding: 8, maxWidth: 420 }}>
                Se borra el contrato {k.codigo} con sus rubros. No tiene planillas. No se puede deshacer.
                <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                  <Boton tono="mal" chico ocupado={ocupado === "borrar"} onClick={async () => conCandado("borrar", async () => {
                    const r = await datos.borrarContrato(k.id);
                    if (r.error) { setAviso(r.error); setBorrando(false); return; }
                    onCambio?.(); onVolver();
                  })}>Sí, borrarlo</Boton>
                  <Boton tono="borde" chico onClick={() => setBorrando(false)}>No</Boton>
                </div>
              </div>
            )
          )}
        </div>

        <div>
          {k.anticipo_pct != null && (
            <Caja titulo="ANTICIPO">
              <Renglon texto={`${pct(k.anticipo_pct)} del contrato`} valor={plata(d.anticipo_total)} />
              {k.anticipo_pagado != null && (
                <Renglon texto={["Pagado", k.anticipo_tr ? `TR ${k.anticipo_tr}` : null, k.anticipo_fecha ? fechaLarga(k.anticipo_fecha) : null].filter(Boolean).join(" · ")}
                  valor={plata(k.anticipo_pagado)} />
              )}
              <Renglon texto={`Amortizado${deCuales}`} valor={plata(-d.amortizado)} />
              <Renglon texto="Por amortizar" valor={plata(Number(d.anticipo_total) - Number(d.amortizado))} raya />
              <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 6 }}>
                Cada planilla descuenta el {pct(k.anticipo_pct)} hasta que no quede anticipo. Si queda menos, descuenta solo lo que queda.
              </div>
              {puede?.("liquidaciones.aprobar") && (pagandoAnticipo ? (
                <div style={{ marginTop: 10 }}>
                  <RegistrarPago contratoId={k.id} sugerido={d.anticipo_total} texto="Registrar el pago del anticipo"
                    antes={k.anticipo_pagado != null ? { monto: k.anticipo_pagado, fecha: k.anticipo_fecha, referencia: k.anticipo_referencia, facturaId: k.anticipo_factura_id } : null}
                    onCancelar={() => setPagandoAnticipo(false)}
                    onRegistrar={async pago => { const r = await datos.pagarAnticipo(k.id, pago); if (!r.error) { setPagandoAnticipo(false); await hecho(r, "Pago del anticipo registrado."); } return r; }} />
                </div>
              ) : (
                <Boton tono="borde" chico onClick={() => setPagandoAnticipo(true)} style={{ marginTop: 8 }}>
                  {k.anticipo_pagado == null ? "Registrar el pago del anticipo" : "Corregir el pago del anticipo"}
                </Boton>
              ))}
            </Caja>
          )}
          {k.garantia_pct != null && (
            <Caja titulo="FONDO DE GARANTÍA">
              <Renglon texto={`Retenido${deCuales}`} valor={plata(d.garantia_retenida)} />
              <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 6 }}>{pct(k.garantia_pct)} de cada planilla, sin IVA. Se devuelve en la planilla final.</div>
            </Caja>
          )}
          <Caja titulo="PLANILLAS DE ESTE CONTRATO" sinRelleno>
            {!planillas.length ? (
              <div style={{ padding: "0 14px 12px", fontSize: 12, color: colors.muted }}>Todavía no hay planillas.</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>N°</th><th style={{ ...th, ...num }}>A PAGAR</th><th style={th}>ESTADO</th></tr></thead>
                <tbody>
                  {planillas.map(p => {
                    const e = estadoDe(p);
                    return (
                      <tr key={p.planilla_id} onClick={() => onAbrirPlanilla(p.planilla_id)} style={{ cursor: "pointer" }}>
                        <td style={td}><b>{p.numero}</b>{p.es_final ? " final" : ""}</td>
                        <td style={{ ...td, ...num }}>{plata(p.total_a_pagar)}</td>
                        <td style={td}><Chip tono={e.tono}>{e.texto}</Chip>
                          {pagadaEnParte(p) && <div style={{ fontSize: 11, color: colors.inkSoft }}>{plata(p.pagado)} · el saldo de {plata(Number(p.total_a_pagar) - Number(p.pagado))} pasa a la siguiente</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Caja>
          <Caja>
            <Renglon texto="Contrato" valor={plata(total)} />
            <Renglon texto="Liquidado y aprobado" valor={`${plata(liquidado)}${total > 0 ? ` (${Math.round(liquidado / total * 100)} %)` : ""}`} />
            <Renglon texto="Saldo del contrato" valor={plata(total - liquidado)} raya />
          </Caja>
        </div>
      </div>

      {eligiendo && (
        <PresupuestoFlotante rubros={rubrosObra} busca={busca} onBusca={setBusca}
          eligiendo={{ texto: `¿A qué rubro del presupuesto corresponde «${String(eligiendo.descripcion || "este rubro").slice(0, 60)}»?` }}
          elegido={eligiendo.obra_rubro_id ? `rubro:${eligiendo.obra_rubro_id}` : null}
          onElegir={async r => { const cual = eligiendo; setEligiendo(null); await hecho(await datos.guardarRubro(cual.id, { obra_rubro_id: r.id })); }}
          onCerrar={() => setEligiendo(null)} />
      )}
    </div>
  );
}
