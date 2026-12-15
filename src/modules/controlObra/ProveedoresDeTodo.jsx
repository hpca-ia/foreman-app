import { useState, useEffect, useMemo, useRef } from "react";
import { ArrowLeft, Search, X, FileText, ChevronRight, ChevronDown } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Traza from "../../components/Traza";
import { conTraza } from "../../lib/origenes";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { abrirArchivo } from "../../lib/archivos";
import { fmt } from "./calculos";
import { CLASES_DOC } from "./pagos";
import { esACuenta } from "../compras/anticipos";
import PendientesDeFactura from "./PendientesDeFactura";
import {
  deudaPorProveedor, totalesDeLaDeuda, TIPOS_DE_DEUDA, esDelTipo, deLaObra, buscarCuentas, porObra, queEs, AVISOS_DE_LA_DEUDA,
  pendientesDeFactura,
} from "./deudaPorProveedor.js";

// TODOS LOS PROVEEDORES, DE TODAS LAS OBRAS: LO QUE LES DEBEMOS, CON FACTURA Y SIN FACTURA.
//
// Adentro de una obra, la pestaña Proveedores contesta "¿cuánto le debo acá?".
// Esta junta todas: cuánto le debemos a cada proveedor y cuánto le compramos,
// sumando los proyectos.
//
// Hernán, 15/12/2026: «Arriba: Total que debemos | Con factura | Sin factura
// (anticipo o proforma). Por proveedor: total de OC, pagado, deuda con factura,
// deuda sin factura y deuda total. Al abrir un proveedor: detalle por OC y
// proyecto, con sus anticipos, pagos y facturas. Filtros por proyecto,
// proveedor y tipo de deuda».
//
// La cuenta NO se hace acá: la hace la base, orden por orden, una sola vez para
// todas las pantallas (deuda_con_proveedores, migración 225). Acá se junta por
// proveedor y se muestra.

const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "2-digit" }) : "");
const ETIQUETAS = Object.fromEntries(Object.entries(CLASES_DOC).map(([k, v]) => [k, v.label]));
const n = v => Number(v) || 0;
const FALTA_225 = "Falta correr la migración 225 en la base: sin ella no se puede calcular lo que se debe a los proveedores.";

export default function ProveedoresDeTodo({ obras = [], nombreDeObra, onVolver, onAbrirOrden = null, onAbrirPapel = null }) {
  const [filas, setFilas] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [descripciones, setDescripciones] = useState(new Map());
  const [cargando, setCargando] = useState(true);
  const [problema, setProblema] = useState("");
  const [texto, setTexto] = useState("");
  const [obra, setObra] = useState(null);             // null = todos los proyectos
  const [tipo, setTipo] = useState("todo");
  const [hoja, setHoja] = useState("deuda");          // deuda | pendientes
  const [abierto, setAbierto] = useState(null);       // clave del proveedor
  const [filaAbierta, setFilaAbierta] = useState(null);

  const ids = useMemo(() => obras.map(o => o.id), [obras]);
  const obrasRef = useRef(obras);
  obrasRef.current = obras;

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true); setProblema("");
      if (!ids.length) { setFilas([]); setFacturas([]); setPagos([]); setCargando(false); return; }
      const [deuda, { data: fs }, { data: ps }, { data: pls }] = await Promise.all([
        supabase.rpc("deuda_con_proveedores", { p_obras: ids }),
        supabase.from("obra_facturas").select("*").in("obra_id", ids),
        supabase.from("obra_pagos").select("id,factura_id,monto,fecha,forma,nota_credito_id").in("obra_id", ids),
        supabase.from("planillas").select("id,numero,nombre,estado").in("obra_id", ids),
      ]);
      if (!vivo) return;
      if (deuda.error) {
        const m = deuda.error.message || "";
        setProblema(/deuda_con_proveedores|does not exist|schema cache|PGRST202/i.test(m + (deuda.error.code || "")) ? FALTA_225 : `No se pudo calcular lo que se debe: ${m}`);
      }
      const lasFilas = deuda.data || [];
      // Sin las anuladas: no son compras a nadie (migración 204).
      const cuentan = (fs || []).filter(x => !x.anulada_at);
      setFilas(lasFilas); setFacturas(cuentan); setPagos(ps || []); setCargando(false);
      // Después de mostrar: lo que se compró en cada orden, y la traza de cada papel.
      // Si falla, la lista queda como estaba.
      const deOrdenes = [...new Set(lasFilas.map(f => f.solicitud_id).filter(x => x != null))];
      if (deOrdenes.length) {
        supabase.from("compras_solicitudes").select("id,descripcion").in("id", deOrdenes)
          .then(({ data }) => { if (vivo) setDescripciones(new Map((data || []).map(s => [Number(s.id), s.descripcion || ""]))); }, () => {});
      }
      const leadPorObra = {};
      obrasRef.current.forEach(o => { leadPorObra[o.id] = o.lead_id; });
      conTraza(cuentan, null, pls || [], leadPorObra).then(con => { if (vivo) setFacturas(con); }, () => {});
    })();
    return () => { vivo = false; };
  }, [ids]);

  // Los totales de arriba siguen al proyecto y al proveedor buscado; el tipo de
  // deuda solo elige qué cuentas y qué filas se ven abajo.
  const cuentas = useMemo(() => buscarCuentas(deudaPorProveedor(deLaObra(filas, obra)), texto), [filas, obra, texto]);
  const totales = totalesDeLaDeuda(cuentas);
  const vistas = cuentas.filter(c => esDelTipo(c, tipo));
  const papel = useMemo(() => new Map(facturas.map(f => [Number(f.id), f])), [facturas]);
  const pagosDe = useMemo(() => {
    const m = new Map();
    pagos.forEach(p => { const k = Number(p.factura_id); m.set(k, [...(m.get(k) || []), p]); });
    return m;
  }, [pagos]);
  const nombre = id => (id == null ? "Sin proyecto" : nombreDeObra(Number(id)) || "Obra");
  // Los pendientes siguen al proyecto y al proveedor buscado, igual que la deuda.
  const pendientes = useMemo(() => {
    const deEsos = new Set(cuentas.flatMap(c => c.filas));
    return pendientesDeFactura(deLaObra(filas, obra).filter(f => deEsos.has(f)), id => papel.get(Number(id))?.tr ?? null);
  }, [filas, obra, cuentas, papel]);
  // Un papel sin orden se busca en las facturas de su obra por su TR; si no
  // tiene, por su número; y si tampoco, por el proveedor.
  const abrirPapel = onAbrirPapel && (p => {
    const d = papel.get(Number(p.facturaId));
    const tr = d?.tr ? `TR${d.tr}` : "";
    onAbrirPapel(p.obraId, tr || d?.numero_factura || p.proveedor);
  });

  return (
    <div style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <Button variant="secondary" size="sm" onClick={onVolver}><ArrowLeft size={13} /> Obras</Button>
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>Proveedores</div>
          <div style={{ fontSize: 11, color: colors.muted }}>
            Lo que les debemos y lo que les compramos, en {obras.length} {obras.length === 1 ? "obra" : "obras"}
          </div>
        </div>
      </div>

      {problema && (
        <div className="problema-de-la-deuda" style={{ fontSize: 12.5, color: colors.danger, background: colors.dangerSoft || colors.bg, borderRadius: colors.radiusMd, padding: "10px 12px", marginBottom: 12 }}>
          {problema}
        </div>
      )}

      <div className="hojas-de-proveedores" style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        {[["deuda", "Lo que debemos"], ["pendientes", `Pendientes de factura${pendientes.length ? ` (${pendientes.length})` : ""}`]].map(([id, label]) => (
          <button key={id} onClick={() => setHoja(id)} aria-pressed={hoja === id}
            style={{ fontSize: 12.5, fontWeight: 600, fontFamily: colors.font, padding: "7px 12px", borderRadius: colors.radiusMd, cursor: "pointer",
              border: `1px solid ${hoja === id ? colors.brand : colors.border}`, background: hoja === id ? colors.brand : colors.surface, color: hoja === id ? colors.surface : colors.inkSoft }}>
            {label}
          </button>
        ))}
      </div>

      {hoja === "deuda" && <div className="totales-de-la-deuda" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: "11px 14px", marginBottom: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
          <Dato titulo="TOTAL QUE DEBEMOS" valor={totales.deuda} grande color={totales.deuda > 0.005 ? colors.danger : colors.muted} />
          <Dato titulo="CON FACTURA" valor={totales.conFactura} grande />
          <Dato titulo="SIN FACTURA" nota="anticipo, proforma o pago a cuenta" valor={totales.sinFactura} grande color={totales.sinFactura > 0.005 ? colors.warning : colors.ink} />
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 10, paddingTop: 9, borderTop: `1px solid ${colors.neutralSoft}` }}>
          <Dato titulo="PROVEEDORES" valor={totales.proveedores} moneda={false} />
          <Dato titulo="COMPRADO" valor={totales.comprado} />
          <Dato titulo="PAGADO" valor={totales.pagado} color={colors.success} nota={totales.retenido > 0.005 ? `$${fmt(totales.retenido)} en retenciones` : null} />
          {totales.aOficina > 0.005 && <Dato titulo="PASÓ A OFICINA" valor={totales.aOficina} color={colors.inkSoft} />}
          {totales.aFavor > 0.005 && <Dato titulo="A FAVOR" nota="no resta de la deuda" valor={totales.aFavor} color={colors.success} />}
          {totales.sinComprar > 0.005 && <Dato titulo="APROBADO SIN COMPRAR" nota="no es deuda todavía" valor={totales.sinComprar} color={colors.inkSoft} />}
        </div>
      </div>}

      <div className="filtros-de-la-deuda" style={{ display: "flex", flexDirection: "column", gap: 7, marginBottom: 12 }}>
        <Chips etiqueta="Proyecto" opciones={[{ id: null, label: "Todos" }, ...obras.map(o => ({ id: o.id, label: nombreDeObra(o.id) || o.nombre || "Obra" }))]}
          elegido={obra} onElegir={setObra} />
        {hoja === "deuda" && <Chips etiqueta="Deuda" opciones={TIPOS_DE_DEUDA} elegido={tipo} onElegir={setTipo} />}
        <div style={{ ...inputStyle, display: "flex", alignItems: "center", gap: 6 }}>
          <Search size={13} color={colors.muted} />
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Buscar proveedor por nombre o RUC…" aria-label="Buscar proveedor"
            style={{ border: "none", outline: "none", background: "transparent", fontSize: 12.5, fontFamily: colors.font, color: colors.ink, flex: 1, minWidth: 0 }} />
          {texto && <button onClick={() => setTexto("")} aria-label="Borrar la búsqueda" style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 0 }}><X size={13} /></button>}
        </div>
      </div>

      {cargando ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Juntando lo de todas las obras…</div>
      ) : hoja === "pendientes" ? (
        <PendientesDeFactura lista={pendientes} nombreDeObra={id => nombre(id)} onAbrirOrden={onAbrirOrden} onAbrirPapel={abrirPapel} />
      ) : !vistas.length ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 20px", fontSize: 13, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          {!filas.length ? "Todavía no hay compras ni facturas cargadas." : "Ningún proveedor con esos filtros."}
        </div>
      ) : vistas.map(c => {
        const esta = abierto === c.clave;
        const ordenes = c.filas.filter(f => f.tipo === "orden").length;
        return (
          <div key={c.clave} className="cuenta-del-proveedor" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "11px 13px", marginBottom: 8 }}>
            <div onClick={() => setAbierto(esta ? null : c.clave)} style={{ cursor: "pointer" }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                {esta ? <ChevronDown size={14} color={colors.muted} style={{ marginTop: 2 }} /> : <ChevronRight size={14} color={colors.muted} style={{ marginTop: 2 }} />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="nombre-del-proveedor" style={{ fontSize: 13.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere" }}>{c.nombre}</div>
                  <div style={{ fontSize: 10.5, color: colors.muted }}>
                    {c.ruc || "sin RUC"} · {c.obras.length} {c.obras.length === 1 ? "obra" : "obras"}
                    {ordenes > 0 && ` · ${ordenes} ${ordenes === 1 ? "orden de compra" : "órdenes de compra"}`}
                    {c.alertas > 0 && <span style={{ color: colors.warning }}> · {c.alertas === 1 ? "1 aviso" : `${c.alertas} avisos`}</span>}
                  </div>
                </div>
              </div>
              <div className="cifras-del-proveedor" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(92px, 1fr))", gap: 8, marginTop: 8, paddingLeft: 22 }}>
                <Cifra titulo="Comprado" valor={c.comprado} />
                <Cifra titulo="Pagado" valor={c.pagado} color={colors.success} />
                <Cifra titulo="Con factura" valor={c.conFactura} />
                <Cifra titulo="Sin factura" valor={c.sinFactura} color={c.sinFactura > 0.005 ? colors.warning : undefined} />
                <Cifra titulo="Deuda" valor={c.deuda} fuerte color={c.deuda > 0.005 ? colors.danger : colors.success} vacio="al día" />
              </div>
              {(c.aFavor > 0.005 || c.sinComprar > 0.005 || c.aOficina > 0.005) && (
                <div style={{ fontSize: 10.5, color: colors.inkSoft, marginTop: 5, paddingLeft: 22 }}>
                  {[c.aFavor > 0.005 && <span key="f" style={{ color: colors.success }}>${fmt(c.aFavor)} a favor</span>,
                    c.sinComprar > 0.005 && <span key="s">${fmt(c.sinComprar)} aprobados sin comprar</span>,
                    c.aOficina > 0.005 && <span key="o">${fmt(c.aOficina)} pasaron a Oficina</span>]
                    .filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x]))}
                </div>
              )}
            </div>

            {esta && (
              <div style={{ marginTop: 9, paddingTop: 4, borderTop: `1px solid ${colors.neutralSoft}` }}>
                {tipo !== "todo" && (
                  <div style={{ fontSize: 10.5, color: colors.muted, padding: "5px 0" }}>
                    Se ve solo lo de «{TIPOS_DE_DEUDA.find(t => t.id === tipo)?.label}».
                  </div>
                )}
                {porObra(c.filas.filter(f => esDelTipo(f, tipo))).map(g => (
                  <div key={`${c.clave}-${g.obraId}`} className="proyecto-del-proveedor">
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "7px 0 3px", fontSize: 11, fontWeight: 700, color: colors.inkSoft, letterSpacing: 0.2 }}>
                      <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{nombre(g.obraId).toUpperCase()}</span>
                      {g.deuda > 0.005 && <span style={{ color: colors.danger, whiteSpace: "nowrap" }}>debemos ${fmt(g.deuda)}</span>}
                    </div>
                    {g.filas.map(f => {
                      const k = `${f.tipo}-${f.solicitud_id ?? f.factura_id}`;
                      return (
                        <Partida key={k} f={f} abierta={filaAbierta === k} onAbrir={() => setFilaAbierta(filaAbierta === k ? null : k)}
                          descripcion={f.solicitud_id != null ? descripciones.get(Number(f.solicitud_id)) : null} papel={papel} pagosDe={pagosDe} />
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Una orden de compra, o un papel sin orden: lo que vale, lo pagado, lo que se debe y, abierta, sus papeles y sus pagos. */
function Partida({ f, abierta, onAbrir, descripcion, papel, pagosDe }) {
  const docs = (f.documentos || []).map(id => papel.get(Number(id))).filter(Boolean);
  const suelto = f.tipo !== "orden" ? papel.get(Number(f.factura_id)) : null;
  const detalle = f.tipo === "orden" ? descripcion
    : suelto ? `${suelto.numero_factura ? `${suelto.numero_factura} · ` : ""}${suelto.detalle || ""}` : "";
  const deuda = n(f.deuda), con = n(f.con_factura), sin = n(f.sin_factura);
  return (
    <div className="partida" style={{ padding: "6px 0 6px 10px", borderTop: `1px solid ${colors.neutralSoft}` }}>
      <div onClick={onAbrir} style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", cursor: "pointer", fontSize: 11.5 }}>
        {abierta ? <ChevronDown size={11} color={colors.muted} /> : <ChevronRight size={11} color={colors.muted} />}
        <span style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 0.3, color: f.tipo === "orden" ? colors.brand || colors.ink : colors.muted }}>
          {queEs(f, ETIQUETAS).toUpperCase()}
        </span>
        <span style={{ flex: 1, minWidth: 120, color: colors.inkSoft, overflowWrap: "anywhere" }}>
          {detalle || ""}{detalle ? " · " : ""}{dia(f.fecha)}{f.dias != null ? ` · hace ${f.dias} ${f.dias === 1 ? "día" : "días"}` : ""}
        </span>
        <span style={{ color: colors.ink, whiteSpace: "nowrap" }}>${fmt(f.valor)}</span>
        {n(f.pagado) > 0.005 && (
          <span style={{ color: colors.success, whiteSpace: "nowrap" }}>
            pagado ${fmt(f.pagado)}{n(f.retenido) > 0.005 && <span style={{ color: colors.inkSoft }}> (retenido ${fmt(f.retenido)})</span>}
          </span>
        )}
        {deuda > 0.005 ? (
          <span style={{ color: colors.danger, fontWeight: 600, whiteSpace: "nowrap" }}>
            debemos ${fmt(deuda)}
            <span style={{ fontWeight: 400, color: colors.inkSoft }}>
              {con > 0.005 && sin > 0.005 ? ` (con factura $${fmt(con)} · sin factura $${fmt(sin)})` : sin > 0.005 ? " sin factura" : " con factura"}
            </span>
          </span>
        ) : n(f.sin_comprar) > 0.005 ? (
          <span style={{ color: colors.inkSoft, whiteSpace: "nowrap" }}>sin comprar</span>
        ) : n(f.a_favor) > 0.005 ? (
          <span style={{ color: colors.success, whiteSpace: "nowrap" }}>${fmt(f.a_favor)} a favor</span>
        ) : (
          <span style={{ color: colors.muted, whiteSpace: "nowrap" }}>al día</span>
        )}
      </div>
      {f.alerta && AVISOS_DE_LA_DEUDA[f.alerta] && (
        <div style={{ fontSize: 10.5, color: colors.warning, paddingLeft: 19, marginTop: 2 }}>{AVISOS_DE_LA_DEUDA[f.alerta]}</div>
      )}
      {abierta && (
        <div className="papeles-de-la-partida" style={{ paddingLeft: 19, marginTop: 4 }}>
          {!docs.length && (
            <div style={{ fontSize: 11, color: colors.muted, padding: "2px 0" }}>
              {f.tipo === "orden" ? "Todavía no tiene ningún papel en el control." : "No se encontró el papel."}
            </div>
          )}
          {docs.map(d => {
            const suyos = (pagosDe.get(Number(d.id)) || []).slice().sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")));
            return (
              <div key={d.id} style={{ padding: "3px 0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 11 }}>
                  <span style={{ color: colors.muted, minWidth: 58 }}>{dia(d.fecha)}</span>
                  <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>
                    {/* Cargado como factura pero sin número, sin RUC y sin clave: es un pago a cuenta, no la factura. */}
                    {(d.clase === "factura" && esACuenta(d) ? "Pago a cuenta" : ETIQUETAS[d.clase] || "Documento").toUpperCase()}
                  </span>
                  <span style={{ flex: 1, minWidth: 100, color: colors.inkSoft, overflowWrap: "anywhere" }}>
                    {d.numero_factura || "sin número"}{d.detalle ? ` · ${d.detalle}` : ""}
                    {d._traza && <Traza t={d._traza} estilo={{ marginLeft: 6, verticalAlign: "middle" }} />}
                  </span>
                  {d.archivo_url && (
                    <button onClick={() => abrirArchivo(d.archivo_url, { nombre: d.archivo_nombre })} title={d.archivo_nombre || "Ver el respaldo"}
                      style={{ background: "none", border: "none", color: colors.inkSoft, cursor: "pointer", display: "flex", padding: 0 }}>
                      <FileText size={13} />
                    </button>
                  )}
                  <span style={{ fontWeight: 600, color: colors.ink }}>${fmt(d.total)}</span>
                </div>
                {suyos.map(p => (
                  <div key={p.id} style={{ display: "flex", gap: 8, fontSize: 10.5, color: colors.inkSoft, padding: "1px 0 1px 66px", flexWrap: "wrap" }}>
                    <span>{dia(p.fecha)}</span>
                    <span>pago · {p.forma || "sin forma"}</span>
                    <span style={{ color: colors.success, fontWeight: 600 }}>${fmt(p.monto)}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Chips({ etiqueta, opciones, elegido, onElegir }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
      <span style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, minWidth: 62 }}>{etiqueta.toUpperCase()}</span>
      {opciones.map(o => {
        const si = String(o.id) === String(elegido);
        return (
          <button key={String(o.id)} onClick={() => onElegir(o.id)} aria-pressed={si}
            style={{ fontSize: 11.5, fontFamily: colors.font, padding: "4px 9px", borderRadius: 999, cursor: "pointer",
              border: `1px solid ${si ? colors.ink : colors.border}`, background: si ? colors.ink : colors.surface, color: si ? colors.surface : colors.inkSoft }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Dato({ titulo, valor, color, nota, grande = false, moneda = true }) {
  return (
    <div>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>{titulo}</div>
      <div style={{ fontSize: grande ? 19 : 14, fontWeight: 700, color: color || colors.ink }}>{moneda ? `$${fmt(valor)}` : valor}</div>
      {nota && <div style={{ fontSize: 10, color: colors.muted }}>{nota}</div>}
    </div>
  );
}

function Cifra({ titulo, valor, color, fuerte = false, vacio = null }) {
  const cero = !(Math.abs(n(valor)) > 0.005);
  return (
    <div>
      <div style={{ fontSize: 9.5, color: colors.muted }}>{titulo}</div>
      <div style={{ fontSize: fuerte ? 13.5 : 12.5, fontWeight: fuerte ? 700 : 600, color: cero ? colors.muted : color || colors.ink, whiteSpace: "nowrap" }}>
        {cero && vacio ? vacio : `$${fmt(valor)}`}
      </div>
    </div>
  );
}
