import { useState } from "react";
import { totalesPresupuesto } from "./presupuestos/honorarios";
import { planDeLlenado } from "./presupuestos/llenarBase";
import { divisionDe, hojaDe, seccionDe } from "./presupuestos/cotizacionDividida";
import { cantidadCotizada, cotizadoEnCero } from "./presupuestos/cantidadCotizada";
import { planDeSueltos } from "./presupuestos/sueltosEnSuCapitulo";

// La cotización de un proveedor, antes de meterla al presupuesto: a qué
// capítulo va, con cuánta utilidad, y si sus precios quedan en la base de
// rubros. Eso último se elige: una cotización de prueba, o de un proveedor que
// no se quiere tener de referencia, no tiene por qué contar.
//
// Si el presupuesto ya tiene rubros, hay dos caminos: llenar esos rubros con
// los precios del proveedor (NOVA dice cuál es cuál, y acá se corrige) o
// agregar la cotización como capítulo aparte.
//
// Y antes de aplicarla, el total: lo que NOVA leyó contra lo que dice la
// cotización. Si no cuadra, falta un rubro o se leyó mal un precio, y eso hay
// que verlo acá —con la cotización en la mano— y no cuando el presupuesto ya
// salió al cliente.
//
// CON SUS CAPÍTULOS Y SUBCAPÍTULOS (Hernán, 2/12/2026: «no las leyó como
// subcapítulos… están en dos hojas y no las divide»). Si la cotización viene
// dividida —en hojas, en secciones, o en las dos—, acá se ve cómo, y se elige:
// con su división, cada hoja a un capítulo del presupuesto y cada sección a un
// subcapítulo, o toda junta en un capítulo, como siempre.

const n = v => Number(v) || 0;
const r2 = v => Math.round(v * 100) / 100;

// Proformas con dos precios: uno por rubro (P.V.P. y con descuento) o un
// descuento general al final. Se guardan los dos en cada rubro para poder
// cambiar de opinión sin volver a leer el documento.
function conDosPrecios(result) {
  const lista = result.rubros?.filter(r => r.descripcion?.trim()) || [];
  const porRubro = lista.some(r => r.precio_pvp != null && r.precio_descuento != null && n(r.precio_pvp) !== n(r.precio_descuento));
  const pct = !porRubro && n(result.descuento_pct) > 0 ? n(result.descuento_pct) : null;
  const rubros = lista.map(r => {
    if (porRubro && r.precio_pvp != null && r.precio_descuento != null) return { ...r, _pvp: n(r.precio_pvp), _desc: n(r.precio_descuento) };
    if (pct != null) return { ...r, _pvp: n(r.precio_unitario), _desc: r2(n(r.precio_unitario) * (1 - pct / 100)) };
    return r;
  });
  return { rubros, dos: porRubro || pct != null, pctGeneral: pct };
}

export default function CotizacionPanel({ result, clientes, capitulosActivos, presupuesto, base = [], onCancelar, onImportar, fmt }) {
  // "" = capítulo nuevo con el nombre de abajo; si no, uno que ya existe.
  const [destino, setDestino] = useState("");
  const [capNuevo, setCapNuevo] = useState(result.proveedor || "COTIZACIÓN PROVEEDOR");
  const capNombre = destino || capNuevo.trim();
  const [utilidadGlobal, setUtilidadGlobal] = useState(0);
  const [lectura] = useState(() => conDosPrecios(result));
  const [rubros, setRubros] = useState(lectura.rubros);
  // Con dos precios nada se aplica hasta elegir cuál: PVP o con descuento.
  const [precioElegido, setPrecioElegido] = useState(null);
  const [guardarBD, setGuardarBD] = useState(true);
  const [proveedor, setProveedor] = useState(result.proveedor || "");
  const [clienteNombre, setClienteNombre] = useState("");
  const [fecha, setFecha] = useState(new Date().getFullYear().toString());
  const [revisado, setRevisado] = useState(false);
  // "llenar": cada precio a su rubro del presupuesto. "capitulo": todo aparte.
  const [modo, setModo] = useState(() => (lectura.rubros.some(r => r.base_id != null) ? "llenar" : "capitulo"));
  const llenar = modo === "llenar" && base.length > 0;
  const [agregarSueltos, setAgregarSueltos] = useState(false);

  // ── Cómo viene dividida, y a dónde va cada hoja ──
  // Se cuenta sobre los rubros que quedan: si se quita el último de una
  // sección, esa sección deja de existir.
  const division = divisionDe(rubros);
  const [entrada, setEntrada] = useState("dividida");
  const dividida = !llenar && division.hay && entrada === "dividida";
  // De cada hoja: un capítulo que ya está (`existente`) o el nombre de uno nuevo.
  const [destinos, setDestinos] = useState({});
  const nombrePorDefecto = h => (division.hojas.length > 1
    ? h.nombre || result.proveedor || "COTIZACIÓN PROVEEDOR"
    : result.proveedor || h.nombre || "COTIZACIÓN PROVEEDOR");
  const destinoDe = h => destinos[h.nombre] ?? { existente: "", nuevo: nombrePorDefecto(h) };
  const ponerDestino = (h, cambio) => setDestinos(d => ({ ...d, [h.nombre]: { ...destinoDe(h), ...cambio } }));
  const capituloDe = h => { const d = destinoDe(h); return d.existente || String(d.nuevo || "").trim(); };
  const capitulosDeEntrada = [...new Set(division.hojas.map(capituloDe).filter(Boolean))];

  const final = r => r.precio_unitario_final ?? n(r.precio_unitario) * (1 + n(r.utilidad_pct) / 100);

  function aplicarUtilidadGlobal(pct) {
    setUtilidadGlobal(pct);
    setRubros(prev => prev.map(r => ({ ...r, utilidad_pct: pct, precio_unitario_final: n(r.precio_unitario) * (1 + pct / 100) })));
  }
  // Corregir lo que NOVA leyó mal: cantidad, precio o utilidad de una fila.
  function cambiar(idx, campo, valor) {
    setRubros(prev => prev.map((r, i) => {
      if (i !== idx) return r;
      const u = { ...r, [campo]: valor };
      u.precio_unitario_final = n(u.precio_unitario) * (1 + n(u.utilidad_pct) / 100);
      return u;
    }));
    setRevisado(false);
  }
  function quitar(idx) { setRubros(prev => prev.filter((_, i) => i !== idx)); setRevisado(false); }
  function elegirPrecio(tipo) {
    setPrecioElegido(tipo);
    setRubros(prev => prev.map(r => {
      if (r._pvp == null) return r;
      const p = tipo === "pvp" ? r._pvp : r._desc;
      return { ...r, precio_unitario: p, precio_unitario_final: p * (1 + n(r.utilidad_pct) / 100) };
    }));
    setRevisado(false);
  }
  const totalOpcion = tipo => r2(rubros.reduce((s, r) => s + cantidadCotizada(r.cantidad) * (r._pvp == null ? n(r.precio_unitario) : tipo === "pvp" ? r._pvp : r._desc), 0));

  // ── La verificación ──
  const leido = r2(rubros.reduce((s, r) => s + cantidadCotizada(r.cantidad) * n(r.precio_unitario), 0));
  const conUtilidad = r2(rubros.reduce((s, r) => s + cantidadCotizada(r.cantidad) * final(r), 0));
  const subEscrito = result.subtotal != null ? n(result.subtotal) : null;
  const restaDescuento = lectura.pctGeneral != null && precioElegido === "descuento" && subEscrito;
  const subDoc = restaDescuento
    ? r2(result.descuento_monto != null ? subEscrito - n(result.descuento_monto) : subEscrito * (1 - lectura.pctGeneral / 100))
    : subEscrito;
  const totDoc = result.total != null ? n(result.total) : null;
  const ivaDoc = result.iva != null ? n(result.iva) : null;
  const tolerancia = x => Math.max(1, Math.abs(x) * 0.001);
  let chequeo;
  // Si se eligió el PVP y la proforma suma con descuento, la diferencia es el
  // descuento, no un rubro perdido: se dice así y no se frena.
  const pvpContraDescuento = ref => lectura.dos && precioElegido === "pvp" && ref && Math.abs(totalOpcion("descuento") - ref) <= tolerancia(ref);
  if (subDoc) {
    const dif = r2(leido - subDoc);
    chequeo = { cuadra: Math.abs(dif) <= tolerancia(subDoc), contra: restaDescuento ? "el subtotal de la cotización menos su descuento" : "el subtotal de la cotización", valor: subDoc, dif };
    if (!chequeo.cuadra && pvpContraDescuento(subDoc)) chequeo = { ...chequeo, cuadra: true, nota: `La proforma suma $${fmt(subDoc)} con su descuento; tomaste el PVP, así que los $${fmt(dif)} de diferencia son el descuento.` };
    else if (!chequeo.cuadra && lectura.pctGeneral != null && precioElegido === "pvp" && Math.abs(leido - subEscrito) <= tolerancia(subEscrito)) chequeo = { ...chequeo, cuadra: true };
  } else if (totDoc) {
    const dif = r2(leido - totDoc);
    const sinIva = ivaDoc != null ? totDoc - ivaDoc : null;
    if (Math.abs(dif) <= tolerancia(totDoc)) chequeo = { cuadra: true, contra: "el total de la cotización", valor: totDoc, dif };
    else if (sinIva != null && Math.abs(leido - sinIva) <= tolerancia(sinIva)) chequeo = { cuadra: true, contra: "el total sin IVA de la cotización", valor: r2(sinIva), dif: r2(leido - sinIva) };
    else if (Math.abs(leido * 1.15 - totDoc) <= tolerancia(totDoc)) chequeo = { cuadra: true, contra: "el total de la cotización, que incluye 15% de IVA", valor: totDoc, dif: 0 };
    else chequeo = { cuadra: false, contra: "el total de la cotización", valor: totDoc, dif };
  } else {
    chequeo = { cuadra: null };
  }
  const falta = chequeo.cuadra === false && !revisado;
  // Los que traen precio y la cantidad escrita en 0: no suman, y se dice cuáles.
  const enCero = rubros.filter(cotizadoEnCero);

  // ── Llenar el presupuesto ──
  const plan = planDeLlenado(rubros.map((r, i) => ({ ...r, precio: final(r), _i: i })), base);
  const cambioDe = new Map(plan.cambios.map(c => [c.id, c]));
  const baseDe = new Map(base.map(b => [b.id, b]));
  const repetido = id => plan.repetidos.includes(id);
  const totalSueltos = r2(plan.sueltos.reduce((s, r) => s + cantidadCotizada(r.cantidad) * final(r), 0));
  // A DÓNDE VA CADA UNO DE LOS QUE NO ESTÁN: a su capítulo, como viene en el papel, y no todos
  // mezclados en uno (Hernán, 7/12/2026). La cuenta está en presupuestos/sueltosEnSuCapitulo.js.
  const sueltos = planDeSueltos({ sueltos: plan.sueltos, capitulos: capitulosActivos || [], resto: capNombre });
  const destinoDelSuelto = new Map(sueltos.filas.map(f => [f.rubro._i, f]));
  const entra = llenar ? r2(plan.entra + (agregarSueltos ? totalSueltos : 0)) : conUtilidad;
  // Entrando dividida, cada hoja dice su capítulo más abajo: este no hace falta. Y al llenar,
  // el capítulo se pregunta solo por los que no traen título: los demás ya tienen el suyo.
  const haceFaltaCapitulo = !dividida && (!llenar || (agregarSueltos && sueltos.sinTitulo > 0));

  // ── Cómo queda el presupuesto ──
  const totalCon = sub => totalesPresupuesto(sub, presupuesto || {}).total;
  const subAntes = n(presupuesto?.subtotal);
  const subDespues = r2(subAntes + entra);

  const faltaProveedor = guardarBD && !proveedor.trim();
  const sinCapitulo = !capNombre;
  const bloqueo = lectura.dos && !precioElegido ? "Elige qué precio tomar: PVP o con descuento"
    : faltaProveedor ? "Escribe quién cotiza para guardarlo en la base"
    : haceFaltaCapitulo && sinCapitulo ? "Ponle nombre al capítulo"
    : dividida && division.hojas.some(h => !capituloDe(h)) ? "Ponle nombre al capítulo de cada hoja"
    : falta ? "Revisa la diferencia del total para continuar"
    : !rubros.length ? "No quedan rubros para importar"
    : llenar && plan.repetidos.length ? "Dos renglones apuntan al mismo rubro del presupuesto: deja uno"
    : llenar && !plan.cambios.length && !(agregarSueltos && plan.sueltos.length) ? "Ningún renglón tiene su rubro del presupuesto: elígelos en la tabla" : null;

  const iS = { background: "var(--bg)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--ink)", padding: "5px 8px", fontSize: 12, fontFamily: "var(--font)", outline: "none" };
  const numS = { ...iS, textAlign: "right", padding: "3px 6px", boxSizing: "border-box", width: "100%" };

  return (
    <div style={{ background: "var(--success-soft)", border: "1.5px solid var(--success-border)", borderRadius: 12, padding: 16, marginBottom: 14, fontFamily: "var(--font)" }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--success)", marginBottom: 12 }}>✓ NOVA encontró {rubros.length} rubros — revisa antes de aplicarla</div>

      {lectura.dos && (
        <div style={{ background: "#fff", border: `1.5px solid ${precioElegido ? "var(--border)" : "var(--warning-border)"}`, borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink)", marginBottom: 2 }}>
            {lectura.pctGeneral != null ? `Esta proforma trae un descuento general del ${lectura.pctGeneral} %.` : "Esta proforma trae dos precios por rubro."} ¿Cuál tomo?
          </div>
          <div style={{ fontSize: 11, color: "var(--muted)", marginBottom: 8 }}>Se aplica a todos los rubros; después puedes corregir uno por uno en la tabla.</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
            {[["pvp", "PVP", "Precio de lista, sin descuento"], ["descuento", "Con descuento", lectura.pctGeneral != null ? `Con el ${lectura.pctGeneral} % aplicado a cada precio` : "El precio neto de la proforma"]].map(([id, label, ayuda]) => (
              <button key={id} onClick={() => elegirPrecio(id)}
                style={{ textAlign: "left", cursor: "pointer", fontFamily: "var(--font)", borderRadius: 8, padding: "8px 10px",
                  border: `1.5px solid ${precioElegido === id ? "var(--ink)" : "var(--border)"}`, background: precioElegido === id ? "var(--neutral-soft)" : "#fff" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{label} · ${fmt(totalOpcion(id))}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{ayuda}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {base.length > 0 && (
        <div style={{ background: "#fff", border: "1.5px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink)", marginBottom: 8 }}>¿Qué hago con esta cotización?</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
            {[["llenar", "Llenar el presupuesto", `NOVA reconoció ${rubros.filter(r => r.base_id != null).length} de ${rubros.length} en tus rubros: el precio va a cada uno`],
              ["capitulo", "Agregar como capítulo", "Los rubros de la cotización entran aparte, tal como vienen"]].map(([id, label, ayuda]) => (
              <button key={id} onClick={() => setModo(id)}
                style={{ textAlign: "left", cursor: "pointer", fontFamily: "var(--font)", borderRadius: 8, padding: "8px 10px",
                  border: `1.5px solid ${modo === id ? "var(--ink)" : "var(--border)"}`, background: modo === id ? "var(--neutral-soft)" : "#fff" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{label}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{ayuda}</div>
              </button>
            ))}
          </div>
          {llenar && (
            <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 8 }}>
              Se escribe solo el precio. La descripción y la cantidad de tu presupuesto no se tocan; la cantidad cotizada entra únicamente donde el rubro no tiene ninguna.
            </div>
          )}
          {llenar && plan.sueltos.length > 0 && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, cursor: "pointer", fontSize: 12, color: "var(--ink)" }}>
              <input type="checkbox" checked={agregarSueltos} onChange={e => setAgregarSueltos(e.target.checked)} />
              {plan.sueltos.length === 1 ? "Hay 1 renglón que no está" : `Hay ${plan.sueltos.length} renglones que no están`} en tu presupuesto (${fmt(totalSueltos)}): agregar{plan.sueltos.length === 1 ? "lo" : "los"}
              {sueltos.conTitulo === 0 ? " en un capítulo" : plan.sueltos.length === 1 ? " en su capítulo" : ", cada uno en su capítulo"}
            </label>
          )}
          {/* CADA UNO EN SU CAPÍTULO, COMO VIENE EN EL PAPEL. Antes de aplicar se ve a dónde va cada grupo. */}
          {llenar && agregarSueltos && sueltos.conTitulo > 0 && (
            <div className="sueltos-por-capitulo" style={{ fontSize: 11, color: "var(--ink-soft)", margin: "6px 0 0 22px", lineHeight: 1.6 }}>
              {sueltos.grupos.map(g => (
                <div key={g.capitulo} className="grupo-de-sueltos" data-capitulo={g.capitulo} data-nuevo={g.nuevo ? "si" : "no"}>
                  <strong style={{ color: "var(--ink)" }}>{g.capitulo}</strong>
                  {" · "}{g.rubros.length === 1 ? "1 renglón" : `${g.rubros.length} renglones`}
                  {" · "}${fmt(r2(g.rubros.reduce((t, r) => t + cantidadCotizada(r.cantidad) * final(r), 0)))}
                  {" · "}{g.nuevo ? <span style={{ color: "var(--warning)" }}>capítulo nuevo, entra al final</span> : "al final de ese capítulo, que ya tenés"}
                  {g.sinTitulo > 0 && <span style={{ color: "var(--muted)" }}> · {g.sinTitulo === g.rubros.length ? "no traen título en la cotización" : `${g.sinTitulo} no ${g.sinTitulo === 1 ? "trae" : "traen"} título`}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!llenar && division.hay && (
        <div className="division-de-la-cotizacion" style={{ background: "#fff", border: "1.5px solid var(--border)", borderRadius: 8, padding: 12, marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink)", marginBottom: 8 }}>Esta cotización viene dividida. ¿Cómo entra?</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
            {[["dividida", "Con sus subcapítulos", division.hojas.length > 1 ? "Cada hoja a un capítulo y cada sección a un subcapítulo" : "Cada sección entra como un subcapítulo de su capítulo"],
              ["junta", "Todo junto", "Todos los rubros en un solo capítulo, sin subcapítulos"]].map(([id, label, ayuda]) => (
              <button key={id} className={`entra-${id}`} onClick={() => setEntrada(id)}
                style={{ textAlign: "left", cursor: "pointer", fontFamily: "var(--font)", borderRadius: 8, padding: "8px 10px",
                  border: `1.5px solid ${entrada === id ? "var(--ink)" : "var(--border)"}`, background: entrada === id ? "var(--neutral-soft)" : "#fff" }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>{label}</div>
                <div style={{ fontSize: 11, color: "var(--muted)" }}>{ayuda}</div>
              </button>
            ))}
          </div>
          {dividida && division.hojas.map(h => {
            const d = destinoDe(h);
            return (
              <div key={h.nombre} className="destino-de-la-hoja" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0 0", marginTop: 8, borderTop: "1px solid var(--neutral-soft)" }}>
                <span style={{ flex: "1 1 240px", minWidth: 0, fontSize: 12, color: "var(--ink)", overflowWrap: "anywhere" }}>
                  {h.nombre ? <>Hoja <strong>{h.nombre}</strong></> : <strong>{division.hojas.length > 1 ? "Sin hoja" : "La cotización"}</strong>}
                  <span style={{ color: "var(--muted)" }}> · {h.secciones.length === 1 ? "1 sección" : `${h.secciones.length} secciones`} · {h.rubros === 1 ? "1 rubro" : `${h.rubros} rubros`}
                    {h.sueltos > 0 && h.secciones.length > 0 ? ` (${h.sueltos} sin sección: ${h.sueltos === 1 ? "queda suelto" : "quedan sueltos"} en el capítulo)` : ""}</span>
                </span>
                <span style={{ fontSize: 11, color: "var(--ink-soft)" }}>va al capítulo</span>
                <select value={d.existente} onChange={e => ponerDestino(h, { existente: e.target.value })} style={{ ...iS, maxWidth: 240 }}>
                  <option value="">Capítulo nuevo…</option>
                  {capitulosActivos.map(c => <option key={c.nombre} value={c.nombre}>{c.orden}. {c.nombre}</option>)}
                </select>
                {!d.existente && <input value={d.nuevo} onChange={e => ponerDestino(h, { nuevo: e.target.value })} placeholder="Nombre del capítulo nuevo"
                  style={{ ...iS, flex: "1 1 180px", minWidth: 0, borderColor: String(d.nuevo || "").trim() ? undefined : "var(--warning-border)" }} />}
              </div>
            );
          })}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginBottom: 12 }}>
        {haceFaltaCapitulo && <div>
          <label style={{ fontSize: 11, color: "var(--ink-soft)", display: "block", marginBottom: 3 }}>{!llenar ? "A qué capítulo va" : sueltos.conTitulo > 0 ? "A qué capítulo van los que no traen título" : "A qué capítulo van los que no están"}</label>
          <select value={destino} onChange={e => setDestino(e.target.value)} style={{ ...iS, width: "100%", boxSizing: "border-box", marginBottom: destino ? 0 : 6 }}>
            <option value="">Capítulo nuevo…</option>
            {capitulosActivos.map(c => <option key={c.nombre} value={c.nombre}>{c.orden}. {c.nombre}</option>)}
          </select>
          {!destino && <input value={capNuevo} onChange={e => setCapNuevo(e.target.value)} placeholder="Nombre del capítulo nuevo" style={{ ...iS, width: "100%", boxSizing: "border-box" }} />}
        </div>}
        <div>
          <label style={{ fontSize: 11, color: "var(--ink-soft)", display: "block", marginBottom: 3 }}>Utilidad global a todos los rubros (%)</label>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="number" className="num-limpio" value={utilidadGlobal} onChange={e => setUtilidadGlobal(e.target.value)} style={{ ...iS, width: 70 }} />
            <button onClick={() => aplicarUtilidadGlobal(n(utilidadGlobal))} style={{ background: "var(--success)", border: "none", borderRadius: 6, padding: "5px 10px", color: "#fff", fontSize: 11, cursor: "pointer", fontWeight: 600, whiteSpace: "nowrap" }}>Aplicar %</button>
          </div>
        </div>
      </div>

      {/* Rubros, corregibles: NOVA a veces lee mal un número */}
      <div className="pres-tabla" style={{ maxHeight: 260, overflowY: "auto", marginBottom: 12, border: "1px solid var(--success-border)", borderRadius: 8, background: "#fff" }}>
        <table style={{ width: "100%", minWidth: llenar ? 980 : 720, borderCollapse: "collapse", fontSize: 11, tableLayout: "fixed" }}>
          <colgroup><col />{llenar && <col style={{ width: 280 }} />}<col style={{ width: 56 }} /><col style={{ width: 72 }} /><col style={{ width: 88 }} /><col style={{ width: 60 }} /><col style={{ width: 88 }} /><col style={{ width: 96 }} /><col style={{ width: 28 }} /></colgroup>
          <thead><tr style={{ background: "var(--success-soft)" }}>
            {[[llenar ? "En la cotización" : "Descripción", "left"], ...(llenar ? [["Rubro del presupuesto", "left"]] : []), ["Unidad", "left"], ["Cant", "right"], ["P.Original", "right"], ["Util%", "right"], ["P.Final", "right"], ["Total", "right"], ["", ""]].map(([h, al]) => (
              <th key={h || "x"} style={{ padding: "5px 8px", textAlign: al || "left", color: "var(--success)", fontWeight: 600, borderBottom: "1px solid var(--success-border)", whiteSpace: "nowrap" }}>{h}</th>
            ))}
          </tr></thead>
          <tbody>
            {rubros.map((r, i) => { const b = llenar && r.base_id != null ? baseDe.get(r.base_id) : null; const c = b && !repetido(b.id) ? cambioDe.get(b.id) : null; return (
              <tr key={i} style={{ borderBottom: "1px solid var(--success-soft)" }}>
                <td style={{ padding: "4px 8px", color: "var(--ink)", overflowWrap: "anywhere" }}>
                  {r.descripcion}
                  {/* De qué hoja y sección lo leyó NOVA: es a donde va a entrar. */}
                  {division.hay && (hojaDe(r) || seccionDe(r)) && (
                    <div className="de-donde-sale" style={{ fontSize: 10, color: "var(--muted)", marginTop: 1 }}>{[hojaDe(r), seccionDe(r)].filter(Boolean).join(" › ")}</div>
                  )}
                </td>
                {llenar && (
                  <td style={{ padding: "4px 6px" }}>
                    <select value={r.base_id ?? ""} onChange={e => cambiar(i, "base_id", base.find(x => String(x.id) === e.target.value)?.id ?? null)}
                      style={{ ...iS, width: "100%", boxSizing: "border-box", padding: "3px 4px", fontSize: 11, borderColor: b && repetido(b.id) ? "var(--danger-border)" : !b ? "var(--warning-border)" : undefined }}>
                      <option value="">— No está en el presupuesto —</option>
                      {base.map(x => <option key={x.id} value={x.id}>{x.numero} {x.descripcion}</option>)}
                    </select>
                    {b && repetido(b.id) && <div style={{ fontSize: 10, color: "var(--danger)", marginTop: 2 }}>Otro renglón apunta a este mismo rubro</div>}
                    {!b && agregarSueltos && destinoDelSuelto.get(i) && (
                      <div className="destino-del-suelto" style={{ fontSize: 10, color: "var(--ink-soft)", marginTop: 2 }}>
                        Entra en: {destinoDelSuelto.get(i).capitulo}{sueltos.nuevos.includes(destinoDelSuelto.get(i).capitulo) ? " (capítulo nuevo)" : ""}
                      </div>
                    )}
                    {c && n(r.cantidad) > 0 && b.cantidad > 0 && n(r.cantidad) !== b.cantidad && <div style={{ fontSize: 10, color: "var(--warning)", marginTop: 2 }}>Tu presupuesto dice {b.cantidad} {b.unidad}; cotizó {n(r.cantidad)}. Queda {b.cantidad}.</div>}
                    {c && c.precioAntes > 0 && <div style={{ fontSize: 10, color: "var(--warning)", marginTop: 2 }}>Ya tenía precio: ${fmt(c.precioAntes)}. Se reemplaza.</div>}
                  </td>
                )}
                <td style={{ padding: "4px 8px", color: "var(--ink-soft)" }}>{r.unidad}</td>
                <td style={{ padding: "4px 6px" }}><input type="number" className="num-limpio" value={r.cantidad ?? 1} onChange={e => cambiar(i, "cantidad", e.target.value)}
                  title={cotizadoEnCero(r) ? "La cotización trae este renglón con la cantidad en 0: no suma" : undefined}
                  style={cotizadoEnCero(r) ? { ...numS, borderColor: "var(--warning)", color: "var(--warning)" } : numS} /></td>
                <td style={{ padding: "4px 6px" }}><input type="number" className="num-limpio" value={r.precio_unitario ?? 0} onChange={e => cambiar(i, "precio_unitario", e.target.value)} style={numS} /></td>
                <td style={{ padding: "4px 6px" }}><input type="number" className="num-limpio" value={r.utilidad_pct || 0} onChange={e => cambiar(i, "utilidad_pct", e.target.value)} style={numS} /></td>
                <td style={{ padding: "4px 8px", fontWeight: 600, color: "var(--success)", textAlign: "right", whiteSpace: "nowrap" }}>${fmt(final(r))}</td>
                <td style={{ padding: "4px 8px", fontWeight: 600, color: "var(--ink)", textAlign: "right", whiteSpace: "nowrap" }}>${fmt(c ? c.total : cantidadCotizada(r.cantidad) * final(r))}</td>
                <td style={{ padding: "4px 2px", textAlign: "center" }}>
                  <button onClick={() => quitar(i)} title="Quitar este rubro" style={{ background: "none", border: "none", color: "var(--danger)", cursor: "pointer", fontSize: 13, padding: 0 }}>✕</button>
                </td>
              </tr>
            ); })}
          </tbody>
        </table>
      </div>

      {/* El total, antes de aplicarla */}
      <div style={{ background: "#fff", border: `1.5px solid ${chequeo.cuadra === false ? "var(--warning-border)" : "var(--border)"}`, borderRadius: 8, padding: 12, marginBottom: 12, fontSize: 12, color: "var(--ink-soft)" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--ink)", letterSpacing: 0.3, marginBottom: 6 }}>VERIFICACIÓN DEL TOTAL</div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span>NOVA leyó {rubros.length} rubros por</span><strong style={{ color: "var(--ink)" }}>${fmt(leido)}</strong></div>
        {enCero.length > 0 && (
          <div className="cotizados-en-cero" style={{ color: "var(--warning)", marginTop: 4 }}>
            {enCero.length === 1 ? "1 renglón trae precio pero la cantidad en 0" : `${enCero.length} renglones traen precio pero la cantidad en 0`} en la cotización: no {enCero.length === 1 ? "suma" : "suman"}.
            {" "}Si {enCero.length === 1 ? "va" : "alguno va"}, poné su cantidad en la tabla de arriba.
          </div>
        )}
        {chequeo.cuadra === null && (
          <div style={{ color: "var(--muted)", marginTop: 4 }}>La cotización no trae un total escrito que se pueda comparar. Revísalo contra el documento.</div>
        )}
        {chequeo.cuadra !== null && (
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 2 }}>
            <span>Contra {chequeo.contra}</span><strong style={{ color: "var(--ink)" }}>${fmt(chequeo.valor)}</strong>
          </div>
        )}
        {chequeo.cuadra === true && <div style={{ color: "var(--success)", fontWeight: 600, marginTop: 4 }}>✓ {chequeo.nota || "Cuadra: se leyeron todos los rubros."}</div>}
        {chequeo.cuadra === false && (
          <div style={{ marginTop: 6 }}>
            <div style={{ color: "var(--warning)", fontWeight: 600 }}>
              ⚠ No cuadra: {chequeo.dif < 0 ? `faltan $${fmt(-chequeo.dif)}` : `sobran $${fmt(chequeo.dif)}`}. Puede faltar un rubro o haber un precio mal leído — corrígelo arriba.
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, cursor: "pointer", color: "var(--ink)" }}>
              <input type="checkbox" checked={revisado} onChange={e => setRevisado(e.target.checked)} />
              Lo revisé con la cotización en la mano: importar igual
            </label>
          </div>
        )}
        <div style={{ borderTop: "1px solid var(--neutral-soft)", marginTop: 8, paddingTop: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span>{llenar ? `Lo que entra al presupuesto: ${plan.cambios.length} ${plan.cambios.length === 1 ? "rubro lleno" : "rubros llenos"}, con tus cantidades${agregarSueltos && plan.sueltos.length ? `, y ${plan.sueltos.length} en capítulo` : ""}` : `Lo que entra al presupuesto${conUtilidad !== leido ? " (con tu utilidad)" : ""}`}</span><strong style={{ color: "var(--success)" }}>${fmt(entra)}</strong></div>
          {presupuesto && (
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 2 }}>
              <span>El total del presupuesto pasa de</span>
              <strong style={{ color: "var(--ink)" }}>${fmt(totalCon(subAntes))} → ${fmt(totalCon(subDespues))}</strong>
            </div>
          )}
        </div>
      </div>

      {/* Guardar en BD */}
      <div style={{ background: "#fff", border: "1px solid var(--border)", borderRadius: 8, padding: 10, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: guardarBD ? 10 : 0 }}>
          <input type="checkbox" id="guardar-bd" checked={guardarBD} onChange={e => setGuardarBD(e.target.checked)} style={{ cursor: "pointer" }} />
          <label htmlFor="guardar-bd" style={{ fontSize: 12, color: "var(--ink-soft)", cursor: "pointer", fontWeight: 500 }}>Guardar estos precios en la base de rubros <span style={{ fontWeight: 400, color: "var(--muted)" }}>· quedan como precio de proveedor, al costo</span></label>
        </div>
        {guardarBD && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, marginTop: 8 }}>
            <div>
              <label style={{ fontSize: 10, color: faltaProveedor ? "var(--warning)" : "var(--ink-soft)", display: "block", marginBottom: 2 }}>Proveedor *</label>
              <input value={proveedor} onChange={e => setProveedor(e.target.value)} placeholder="Quién cotiza" style={{ ...iS, width: "100%", boxSizing: "border-box", borderColor: faltaProveedor ? "var(--warning-border)" : undefined }} />
            </div>
            <div>
              <label style={{ fontSize: 10, color: "var(--ink-soft)", display: "block", marginBottom: 2 }}>Cliente de referencia</label>
              <select value={clienteNombre} onChange={e => setClienteNombre(e.target.value)} style={{ ...iS, width: "100%", boxSizing: "border-box" }}>
                <option value="">Sin cliente</option>
                {clientes.map(c => <option key={c.id} value={c.nombre}>{c.nombre}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 10, color: "var(--ink-soft)", display: "block", marginBottom: 2 }}>Año</label>
              <input value={fecha} onChange={e => setFecha(e.target.value)} placeholder="2025" style={{ ...iS, width: "100%", boxSizing: "border-box" }} />
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={onCancelar} style={{ flex: 1, background: "#fff", border: "1px solid var(--border)", borderRadius: 8, padding: 10, color: "var(--ink-soft)", fontSize: 12, cursor: "pointer" }}>Cancelar</button>
        <button className="aplicar-la-cotizacion" onClick={() => onImportar(rubros, capNombre, utilidadGlobal, guardarBD, proveedor.trim(), clienteNombre, fecha,
          llenar ? { cambios: plan.cambios, sueltos: agregarSueltos ? plan.sueltos : [] } : null,
          dividida ? { destinos: Object.fromEntries(division.hojas.map(h => [h.nombre, capituloDe(h)])) } : null)} disabled={!!bloqueo}
          style={{ flex: 2, background: bloqueo ? "var(--neutral-soft)" : "var(--success)", border: "none", borderRadius: 8, padding: 10, color: bloqueo ? "var(--muted)" : "#fff", fontSize: 13, fontWeight: 600, cursor: bloqueo ? "default" : "pointer" }}>
          {bloqueo || (llenar ? `✓ Llenar ${plan.cambios.length} ${plan.cambios.length === 1 ? "rubro" : "rubros"} del presupuesto · $${fmt(entra)}`
            : dividida ? `✓ Aplicar ${rubros.length} rubros en ${capitulosDeEntrada.length === 1 ? "1 capítulo" : `${capitulosDeEntrada.length} capítulos`}, con sus subcapítulos · $${fmt(conUtilidad)}`
            : `✓ Aplicar ${rubros.length} rubros ${destino ? `a ${destino}` : "al presupuesto"} · $${fmt(conUtilidad)}`)}
        </button>
      </div>
    </div>
  );
}
