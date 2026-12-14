// DOS O TRES COTIZACIONES LADO A LADO, EN DIFERENCIAS.
//
// Hernán, 11/12/2026: «Puedo comparar las dos… o tres, escoger ítems de cada
// una y enviar eso a orden de compra a que se gestione». Las cuentas están en
// cotizacionesLadoALado.js y lo que se escribe en la base, en
// variasCotizacionesEnLaBase.js. Acá: la matriz, tocar a quién se le compra
// cada fila, y los dos caminos de lo elegido —compararlo con el presupuesto y
// mandarlo a Órdenes de compra—.
//
// SE GUARDA SOLO. Cada toque queda guardado; no hay un «Guardar».
//
// LA CANTIDAD DE LO ELEGIDO SE CORRIGE, Y SE VE CUÁNTO SE LE PIDE A CADA UNO.
// Hernán, 13/12/2026: «a la elegida poder ajustar cantidades, unos proveedores
// envían más o menos cantidad que la realidad» y «ver total de lo que se está
// pidiendo de cada uno de los proveedores». La casilla sale en la fila elegida;
// lo que decía el papel queda al lado y con un toque se vuelve a eso. El total
// de cada uno va debajo de su nombre y, con su IVA, al pie de su columna.

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { ArrowLeft, Check, FileText, Send, Trash2 } from "lucide-react";
import { colors } from "../../theme/colors";
import { plata } from "../compras/porRenglones.js";
import { nombreParaOtra } from "../presupuestos/matrizDeCotizaciones.js";
import { calcular } from "../presupuestos/calculadora.js";
import {
  MAXIMO, papelesDe, siguienteId, matrizDe, filasDe, dondeUbicar, elegirEn, elegidosVigentes, loElegido,
  dichoDelMonto, porMandar, ordenViva, planillaDeLoElegido, nombreDeLaPlanilla,
  seAjusta, cantidadCorregida, comoSePide, ponerCantidad, separarDeLaFila, volverAJuntar, dondeEstaba,
} from "./cotizacionesLadoALado.js";
import {
  leerParaComparar, agregarPapel, borrarPapel, guardarComparacion, enlacesDePapeles, estadosDeOrdenes, mandarAOrden,
  nombreDelEstado, codigoODC,
} from "./variasCotizacionesEnLaBase.js";
import { cotizacionesDeCompras, bajarCotizacion } from "./cotizacionesDeCompras.js";

const cantidad = v => Number(v || 0).toLocaleString("es-EC", { maximumFractionDigits: 2 });
/** El subtotal y el IVA de lo que se pide. Con la cotización entera, los de su papel. `iva` null: no se sabe o no lleva. */
function desglose({ cuenta, papel }) {
  if (cuenta.parcial) return { subtotal: cuenta.subtotal, iva: cuenta.iva, pct: cuenta.pct };
  const iva = Number(papel.totales?.iva) || 0, total = Number(cuenta.total) || 0;
  return iva > 0 ? { subtotal: total - iva, iva, pct: null } : { subtotal: total, iva: null, pct: null };
}
const llevaIva = e => desglose(e).iva > 0;
const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11, color: colors.brand, textDecoration: "underline" };

/**
 * LA CANTIDAD QUE SE LE PIDE, en la fila elegida. El total se rehace mientras
 * se escribe y se guarda al salir. También acepta una cuenta: «28+42», cuando
 * un proveedor partió en dos lo que otro puso junto. Vacía vuelve a la del papel.
 */
function CantidadAPedir({ valor, unidad, quien, disabled, onCambio, onSalir }) {
  const escrito = v => Number(v || 0).toLocaleString("es-EC", { maximumFractionDigits: 4, useGrouping: false });
  const [texto, setTexto] = useState(null);
  const leida = t => (String(t).trim() === "" ? null : calcular(t)?.valor);
  return (
    <label className="cantidad-a-pedir" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 5, fontSize: 10.5, color: colors.inkSoft, padding: "3px 6px 0" }}>
      pedir
      <input value={texto ?? escrito(valor)} inputMode="decimal" disabled={disabled} aria-label={`Cantidad a pedirle a ${quien}`}
        onFocus={e => e.target.select()}
        onChange={e => {
          const t = e.target.value; setTexto(t);
          const v = leida(t);
          // Cero o a medio escribir todavía no es una cantidad: se espera a que termine.
          if (v === null || v > 0) onCambio(v);
        }}
        onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }}
        onBlur={() => { const v = texto == null ? undefined : leida(texto); setTexto(null); onSalir(v === 0); }}
        style={{ width: 58, textAlign: "right", fontFamily: colors.font, fontSize: 12.5, fontWeight: 700, color: colors.ink, background: "#fff",
          border: `1px solid ${colors.brand}`, borderRadius: colors.radiusSm, padding: "4px 6px", fontVariantNumeric: "tabular-nums" }} />
      {unidad}
    </label>
  );
}

export default function VariasCotizaciones({ analisis, obra, currentUser, nacenAprobadas = false, avisoInicial = "", onCambio, onVolver, onCompararConPresupuesto }) {
  const [a, setA] = useState(analisis);
  const [estados, setEstados] = useState({});
  const [enlaces, setEnlaces] = useState({});
  const [leyendo, setLeyendo] = useState("");
  const [mandando, setMandando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState(avisoInicial || "");
  const [deCompras, setDeCompras] = useState(null);
  // Borrar una cotización: { id, borrando }. Se pregunta en su misma columna.
  const [porBorrar, setPorBorrar] = useState(null);
  // Los guardados van en fila: dos toques seguidos no se pisan al llegar.
  const cola = useRef(Promise.resolve());
  // Una cantidad recién escrita, por guardar: { id, papeles, reloj }.
  const porGuardar = useRef(null);

  useEffect(() => { setA(analisis); }, [analisis]);
  const papeles = papelesDe(a);
  const matriz = useMemo(() => matrizDe(papeles), [papeles]);
  const elegidos = useMemo(() => elegidosVigentes(matriz, a?.elegidos || {}), [matriz, a?.elegidos]);
  const filas = filasDe(matriz);
  const lo = useMemo(() => loElegido({ matriz, elegidos, papeles }), [matriz, elegidos, papeles]);
  const faltan = porMandar(lo, estados);

  const refrescarOrdenes = useCallback(async ps => { setEstados(await estadosDeOrdenes(ps)); }, []);
  useEffect(() => {
    const ps = papelesDe(analisis);
    refrescarOrdenes(ps);
    enlacesDePapeles(ps).then(setEnlaces, () => {});
  }, [analisis, refrescarOrdenes]);

  const papelDe = id => papeles.find(p => String(p.id) === String(id));
  // EL PAPEL QUE YA TIENE SU ORDEN NO SE TOCA: lo elegido de él está en esa orden.
  const cerrado = papel => !!papel && ordenViva(papel, estados);
  const enSuOrden = papel => `${codigoODC(papel.orden.solicitud_id)}, «${nombreDelEstado(estados[papel.orden.solicitud_id])}»`;

  function guardar(campos) {
    // Lo que se guarda ahora ya trae las cantidades escritas: la espera no puede pisarlo después.
    if (campos.papeles && porGuardar.current) { clearTimeout(porGuardar.current.reloj); porGuardar.current = null; }
    cola.current = cola.current.then(async () => {
      const r = await guardarComparacion(a.id, campos);
      if (r.error) setError(r.error);
      return r;
    });
    return cola.current;
  }

  // LA CANTIDAD: en la pantalla al instante, en la base un momento después o al salir de la casilla.
  function guardarLoEscrito() {
    const p = porGuardar.current;
    if (!p) return cola.current;
    clearTimeout(p.reloj); porGuardar.current = null;
    cola.current = cola.current.then(async () => {
      const r = await guardarComparacion(p.id, { papeles: p.papeles });
      if (r.error) setError(r.error);
      return r;
    });
    return cola.current;
  }
  const alSalir = useRef(null);
  alSalir.current = guardarLoEscrito;
  useEffect(() => () => { alSalir.current?.(); }, []);

  function corregir(papelId, k, valor) {
    const nuevos = ponerCantidad(papeles, papelId, k, valor);
    setError(""); setAviso("");
    setA(x => ({ ...x, papeles: nuevos }));
    if (porGuardar.current) clearTimeout(porGuardar.current.reloj);
    porGuardar.current = { id: a.id, papeles: nuevos, reloj: setTimeout(() => alSalir.current?.(), 900) };
  }

  function tocar(papelId, que) {
    if (mandando || leyendo) return;
    setError(""); setAviso("");
    const papel = papelDe(papelId);
    if (cerrado(papel)) { setAviso(`Lo de ${papel.proveedor} ya está en la orden ${enSuOrden(papel)}. Para cambiarlo, anulá esa orden en Órdenes de compra.`); return; }
    const deQuien = que.fila ? papelDe(elegidos[que.fila]) : null;
    if (cerrado(deQuien)) { setAviso(`Esa fila ya está en la orden ${enSuOrden(deQuien)} de ${deQuien.proveedor}. Para cambiarla, anulá esa orden en Órdenes de compra.`); return; }
    const nuevo = { ...elegirEn(matriz, elegidos, papelId, que) };
    // «Elegir todo» no le saca a una orden que ya salió las filas que tiene.
    for (const [f, id] of Object.entries(elegidos)) if (cerrado(papelDe(id))) nuevo[f] = id;
    setA(x => ({ ...x, elegidos: nuevo }));
    guardar({ elegidos: nuevo });
  }

  // SEPARAR DOS RENGLONES QUE NOVA PUSO EN LA MISMA FILA, o volver a juntarlos.
  // Hernán, 13/12/2026: «puede que no estén bien, por lo que quiero poder sacar
  // del emparejamiento y que vayan por sí solos».
  function moverDeFila(cambio, dicho) {
    if (mandando || leyendo || !cambio) return;
    setError(""); setAviso(dicho);
    setA(x => ({ ...x, papeles: cambio.papeles, elegidos: cambio.elegidos }));
    guardar({ papeles: cambio.papeles, elegidos: cambio.elegidos });
  }
  const separar = (papelId, c) => moverDeFila(separarDeLaFila(papeles, elegidos, papelId, c.renglon),
    `«${c.descripcion}» quedó en su propia fila: ya no se compara con lo de la otra cotización, y se elige por su cuenta.`);
  const juntar = (papelId, c, fila) => moverDeFila(volverAJuntar(papeles, elegidos, papelId, c.renglon),
    `«${c.descripcion}» volvió a la fila de «${fila.descripcion}», donde la había puesto NOVA.`);

  async function renombrar(papel, nombre) {
    const limpio = String(nombre || "").trim();
    if (!limpio || limpio === papel.proveedor || cerrado(papel)) return;
    const nuevos = papeles.map(p => (p.id === papel.id ? { ...p, proveedor: limpio, sinProveedor: false } : p));
    setA(x => ({ ...x, papeles: nuevos }));
    const r = await guardar({ papeles: nuevos });
    if (r?.analisis) { setA(x => ({ ...x, titulo: r.analisis.titulo })); onCambio?.(); }
  }

  // OTRA COTIZACIÓN: NOVA la lee y pone cada renglón en la fila de lo mismo.
  async function agregar(file, origen = {}, nombreDeCompras = "") {
    setLeyendo("leyendo"); setError(""); setAviso("");
    guardarLoEscrito();
    const leida = await leerParaComparar(file, dondeUbicar(matriz), p => setLeyendo(String(p || "leyendo").replace(/…$/, "")));
    if (leida.error) { setLeyendo(""); setError(`${file.name}: ${leida.error}`); return; }
    const leido = String(nombreDeCompras || "").trim() || leida.proveedor || file.name.replace(/\.[a-z0-9]+$/i, "");
    const papel = {
      id: siguienteId(papeles), proveedor: nombreParaOtra(leido, papeles),
      ...(String(nombreDeCompras || "").trim() || leida.proveedor ? {} : { sinProveedor: true }),
      renglones: leida.renglones, totales: leida.totales, ...(leida.incompleta ? { incompleta: true } : {}), ...origen,
    };
    const r = await agregarPapel({ analisis: a, papel, archivo: file });
    setLeyendo("");
    if (r.error) { setError(r.error); return; }
    setA(x => ({ ...x, papeles: r.analisis.papeles, titulo: r.analisis.titulo }));
    enlacesDePapeles(r.analisis.papeles).then(setEnlaces, () => {});
    onCambio?.();
    const suya = matrizDe(r.analisis.papeles).empresas.find(e => String(e.id) === String(papel.id));
    const juntos = (suya?.renglones || []).filter(x => x.vivas?.[0] && !String(x.vivas[0]).startsWith(`c${papel.id}-`)).length;
    const total = suya?.renglones?.length || 0;
    setAviso(`${papel.proveedor}: ${total} ${total === 1 ? "renglón leído" : "renglones leídos"}, ${plata(suya?.cotizado)}. `
      + (juntos ? `NOVA puso ${juntos} en la fila de lo mismo que cotizaron las otras` : "NOVA no encontró nada igual a lo que cotizaron las otras")
      + (total - juntos > 0 ? `; ${total - juntos} ${total - juntos === 1 ? "quedó en su propia fila" : "quedaron en filas propias"}.` : ".")
      + (leida.incompleta ? " OJO: la cotización es muy larga y NOVA no llegó al final: revisá el final contra el papel." : "")
      // Si dos renglones quedaron juntos y no son lo mismo, se separan en su celda.
      + (juntos ? " Si alguno no es lo mismo, tocá «separar» en su celda." : "")
      + (leida.quienLeyo ? ` ${leida.quienLeyo}` : ""));
  }

  // BORRAR UNA COTIZACIÓN. Las otras, y lo elegido de ellas, quedan como están.
  async function borrar(papel) {
    if (ocupado) return;
    setPorBorrar({ id: papel.id, borrando: true }); setError(""); setAviso("");
    await guardarLoEscrito();
    const tenia = Object.values(elegidos).some(id => String(id) === String(papel.id));
    const r = await borrarPapel({ analisis: a, papelId: papel.id });
    setPorBorrar(null);
    if (r.error) { setError(r.error); return; }
    setA(x => ({ ...x, papeles: r.analisis.papeles, elegidos: r.analisis.elegidos, titulo: r.analisis.titulo }));
    setAviso(`Se borró la cotización de ${papel.proveedor}${tenia ? ", con lo que habías elegido de ella" : ""}.`);
    onCambio?.();
  }

  async function verLasDeCompras() {
    if (deCompras) { setDeCompras(null); return; }
    setError("");
    const r = await cotizacionesDeCompras(obra);
    if (r.error) { setError(r.error); return; }
    const yaEstan = new Set(papeles.map(p => p.adjunto_id).filter(x => x != null).map(Number));
    setDeCompras((r.cotizaciones || []).filter(c => !yaEstan.has(Number(c.id))));
  }
  async function traer(c) {
    setDeCompras(null); setError(""); setAviso("");
    setLeyendo("trayendo el archivo del pedido");
    const r = await bajarCotizacion(c);
    if (r.error) { setLeyendo(""); setError(r.error); return; }
    await agregar(r.file, { adjunto_id: c.id, solicitud_id: c.pedidoId }, c.proveedor);
  }

  // MANDAR LO ELEGIDO: una orden por proveedor. La más grande primero, por si
  // dos cotizaciones vienen de la misma orden: esa orden se queda con la mayor.
  async function mandar() {
    if (mandando || !faltan.length) return;
    setMandando(true); setError(""); setAviso("");
    await guardarLoEscrito();
    const hechas = [], problemas = [];
    let ps = papeles;
    const tomadas = new Set(Object.entries(estados).filter(([, e]) => e !== "anulada" && e !== "no-esta").map(([id]) => Number(id)));
    const enOrden = [...faltan].sort((x, y) => (Number(y.cuenta.total) || 0) - (Number(x.cuenta.total) || 0));
    for (const e of enOrden) {
      const otros = papeles.filter(p => p.id !== e.papel.id).map(p => p.proveedor).filter(Boolean);
      const r = await mandarAOrden({ obra, titulo: a.titulo, elegido: e, otros, quien: currentUser, nacenAprobadas, tomadas });
      const suya = r.solicitud || r.yaSeManeja;
      if (suya) {
        ps = ps.map(p => (p.id === e.papel.id
          ? { ...p, orden: { solicitud_id: suya.id, at: new Date().toISOString(), renglones: e.ks, ...(r.nueva ? { nueva: true } : {}) } } : p));
        const g = await guardarComparacion(a.id, { papeles: ps });
        if (g.error) problemas.push(`No quedó anotado que lo de ${e.papel.proveedor} está en la orden N° ${suya.id}: ${g.error}`);
      }
      if (r.yaSeManeja) {
        problemas.push(`${e.papel.proveedor}: la orden N° ${r.yaSeManeja.id} ya está «${nombreDelEstado(r.yaSeManeja.estado)}» con esta cotización; lo de ${e.papel.proveedor} se maneja desde esa orden.`);
      } else if (r.error) {
        problemas.push(`${e.papel.proveedor}: ${r.error}`);
      } else {
        hechas.push(`${codigoODC(r.solicitud.id)} a ${e.papel.proveedor}, por ${plata(e.cuenta.total)}`
          + (r.nueva ? "" : " (la orden de donde vino su cotización)"));
      }
    }
    setA(x => ({ ...x, papeles: ps }));
    await refrescarOrdenes(ps);
    setMandando(false);
    onCambio?.();
    if (hechas.length) {
      setAviso(`${hechas.length === 1 ? "Quedó la orden" : `Quedaron ${hechas.length} órdenes`}: ${hechas.join("; ")}. `
        + (nacenAprobadas ? "Están aprobadas: le llegaron a compras para gestionarlas." : "Esperan el visto en «Por aprobar», con lo elegido ya marcado."));
    }
    if (problemas.length) setError(problemas.join(" "));
  }

  async function compararConPresupuesto() {
    if (!lo.length) return;
    setError("");
    try {
      const XLSX = await import("xlsx");
      const hoja = XLSX.utils.aoa_to_sheet(planillaDeLoElegido({ matriz, elegidos: lo }));
      const libro = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(libro, hoja, "Lo elegido");
      const datos = XLSX.write(libro, { type: "array", bookType: "xlsx" });
      onCompararConPresupuesto?.(new File([datos], nombreDeLaPlanilla(lo), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    } catch (ex) { setError(`No se pudo armar la planilla de lo elegido: ${ex?.message || ex}`); }
  }

  const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "10px 12px", marginBottom: 10 };
  const th = { textAlign: "left", verticalAlign: "top", padding: "7px 9px", borderBottom: `1px solid ${colors.border}`, background: colors.bg, fontWeight: 600 };
  const td = { verticalAlign: "top", padding: "5px 7px", borderBottom: `1px solid ${colors.neutralSoft}` };
  const pieDeTabla = { ...td, textAlign: "right", background: colors.bg, borderTop: `2px solid ${colors.border}`, borderBottom: "none",
    padding: "8px 13px", lineHeight: 1.5, fontVariantNumeric: "tabular-nums" };
  const sinElegir = filas.filter(f => elegidos[f.clave] == null).length;
  const totalDeTodo = lo.reduce((t, e) => t + (Number(e.cuenta.total) || 0), 0);
  const ocupado = mandando || !!leyendo || !!porBorrar?.borrando;

  return (
    <div className="varias-cotizaciones" style={{ fontFamily: colors.font }}>
      <button onClick={onVolver} style={{ ...enlace, display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, textDecoration: "none", marginBottom: 8 }}>
        <ArrowLeft size={13} /> Volver a la lista
      </button>
      <div style={{ fontSize: 15, fontWeight: 700, color: colors.ink }}>{a.titulo || "Cotizaciones"}</div>
      <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5, margin: "3px 0 10px" }}>
        Cada fila es el mismo trabajo en los papeles; cada columna, un proveedor. <strong>Tocá en cada fila el precio del que se lo comprás</strong>,
        o «Elegir todo» para todo lo que cotizó uno. Si la cantidad no es la real, corregila en la fila elegida. El que dio un solo total va por su total, en su propia fila.
        Lo elegido de cada proveedor sale como una orden de compra.
      </div>

      {papeles.length > 0 && <div style={{ overflowX: "auto", border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, marginBottom: 10, background: colors.surface }}>
        <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 240 + 160 * papeles.length, fontSize: 11.5 }}>
          <thead>
            <tr>
              <th style={{ ...th, minWidth: 200 }}>Lo cotizado</th>
              {matriz.empresas.map(emp => {
                const papel = papelDe(emp.id);
                const suyas = filas.filter(f => f.celdas[emp.id]);
                const todo = suyas.length > 0 && suyas.every(f => String(elegidos[f.clave]) === String(emp.id));
                const suyo = lo.find(e => e.papel.id === papel.id);
                return (
                  <th key={emp.id} className="columna-del-proveedor" data-papel={emp.id} style={{ ...th, minWidth: 150 }}>
                    {/* El nombre se cambia escribiendo encima; uno largo se parte en dos líneas. */}
                    <textarea className="nombre-del-proveedor" defaultValue={papel.proveedor} key={`${papel.id}-${papel.proveedor}`} rows={2}
                      disabled={cerrado(papel) || ocupado} title="El nombre se cambia escribiendo encima"
                      onBlur={e => renombrar(papel, e.target.value.replace(/\s+/g, " "))}
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }}
                      style={{ width: "100%", border: "none", borderBottom: `1px dashed ${colors.border}`, background: "transparent", resize: "none",
                        fontFamily: colors.font, fontSize: 12, fontWeight: 700, color: colors.ink, padding: "1px 0", lineHeight: 1.3 }} />
                    <div style={{ fontSize: 10.5, color: colors.muted, fontWeight: 400, marginTop: 2 }}>
                      cotizó {plata(emp.cotizado)}{Number(papel.totales?.iva) > 0 ? " + IVA" : ""}{emp.descuento > 0 ? ` · con su descuento de ${cantidad(emp.descuento)} % ya restado` : ""}
                    </div>
                    {suyo && (
                      <div className="se-le-pide" style={{ fontSize: 11.5, color: colors.brand, fontWeight: 700, margin: "2px 0", fontVariantNumeric: "tabular-nums" }}>
                        se le pide {plata(suyo.cuenta.total)}{llevaIva(suyo) ? " con IVA" : ""}
                      </div>
                    )}
                    {enlaces[papel.id] && <a href={enlaces[papel.id]} target="_blank" rel="noreferrer" style={{ fontSize: 10.5, color: colors.brand, fontWeight: 400 }}>ver el papel</a>}
                    {papel.incompleta && <div style={{ fontSize: 10.5, color: colors.warning, fontWeight: 400 }}>NOVA no llegó al final de este papel: revisalo</div>}
                    {cerrado(papel)
                      ? <div className="orden-del-papel" style={{ fontSize: 10.5, color: colors.success, fontWeight: 700, marginTop: 3 }}>En la orden {enSuOrden(papel)}</div>
                      : (
                        <button className="elegir-todo" onClick={() => tocar(emp.id, { todo: true })} disabled={ocupado}
                          style={{ ...enlace, fontSize: 10.5, marginTop: 3, display: "block" }}>
                          {todo ? "Soltar todo" : "Elegir todo"}
                        </button>
                      )}
                    {!cerrado(papel) && (String(porBorrar?.id) !== String(papel.id) ? (
                      <button className="borrar-cotizacion" onClick={() => setPorBorrar({ id: papel.id })} disabled={ocupado}
                        style={{ ...enlace, fontSize: 10.5, marginTop: 5, color: colors.muted, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Trash2 size={11} /> Borrar
                      </button>
                    ) : (
                      <div className="confirmar-borrar" role="alert" style={{ marginTop: 6, padding: "6px 8px", border: `1px solid ${colors.danger}`, borderRadius: colors.radiusSm,
                        background: "#fff", fontSize: 10.5, fontWeight: 400, color: colors.ink, lineHeight: 1.45 }}>
                        ¿Borrar esta cotización? Se va con su archivo{suyo ? " y con lo que elegiste de ella" : ""}, y no se puede deshacer.
                        {papel.adjunto_id != null ? " La que está en Órdenes de compra queda." : ""}
                        <div style={{ display: "flex", gap: 12, marginTop: 5 }}>
                          <button className="si-borrar" onClick={() => borrar(papel)} disabled={ocupado} style={{ ...enlace, fontSize: 11.5, fontWeight: 700, color: colors.danger }}>
                            {porBorrar.borrando ? "Borrando…" : "Sí, borrar"}
                          </button>
                          <button className="no-borrar" onClick={() => setPorBorrar(null)} disabled={ocupado} style={{ ...enlace, fontSize: 11.5 }}>No</button>
                        </div>
                      </div>
                    ))}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filas.map(f => (
              <tr key={f.clave} className="fila-de-la-matriz" data-fila={f.clave}>
                <td style={{ ...td, color: colors.ink, lineHeight: 1.35 }}>
                  {f.descripcion}
                  <div style={{ fontSize: 10.5, color: colors.muted }}>
                    {f.suma ? "un solo total por lo que cotizó" : `${cantidad(f.cantidad)} ${f.unidad || ""}`.trim()}
                  </div>
                </td>
                {matriz.empresas.map(emp => {
                  const c = f.celdas[emp.id];
                  if (!c) return <td key={emp.id} style={{ ...td, color: colors.border, textAlign: "center" }}>—</td>;
                  const elegida = String(elegidos[f.clave]) === String(emp.id);
                  const menor = String(f.menor) === String(emp.id);
                  // LO QUE SE PIDE de esta fila: con la cantidad corregida, si la tiene. Sin elegir, lo que cotizó.
                  const r = emp.renglones.find(x => x.k === c.renglon);
                  const corregida = elegida ? cantidadCorregida(r) : null;
                  const pide = corregida == null ? null : comoSePide(r);
                  const trabada = cerrado(papelDe(emp.id));
                  // Con una orden ya salida de esta fila, la fila no se desarma.
                  const filaTrabada = Object.keys(f.celdas).some(id => cerrado(papelDe(id)));
                  const acompañada = c.tipo === "rubro" && Object.keys(f.celdas).length > 1;
                  const estaba = filaTrabada ? null : dondeEstaba(matriz, papeles, emp.id, c.renglon);
                  return (
                    <td key={emp.id} style={td}>
                      <button className="celda" data-fila={f.clave} data-papel={emp.id} aria-pressed={elegida} onClick={() => tocar(emp.id, { fila: f.clave })}
                        disabled={ocupado}
                        style={{ width: "100%", textAlign: "right", cursor: ocupado ? "wait" : "pointer", fontFamily: colors.font,
                          border: `1px solid ${elegida ? colors.brand : "transparent"}`, borderRadius: colors.radiusSm,
                          background: elegida ? colors.brandSoft : "transparent", padding: "4px 6px" }}>
                        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 4, fontWeight: 700, color: colors.ink, fontVariantNumeric: "tabular-nums" }}>
                          {elegida && <Check size={12} color={colors.brand} />}{plata(pide ? pide.total : c.total)}
                        </div>
                        {(c.tipo === "rubro" || pide) && (
                          <div style={{ fontSize: 10, color: colors.muted, fontVariantNumeric: "tabular-nums" }}>
                            {cantidad(pide ? pide.cantidad : c.cantidad)} × {plata(pide ? pide.precio_unitario : c.unitario)}{!pide && c.otraCantidad ? " · otra cantidad" : ""}
                          </div>
                        )}
                        {menor && <div style={{ fontSize: 10, color: colors.success, fontWeight: 700 }}>el menor</div>}
                      </button>
                      {/* Afuera del botón: escribir la cantidad no puede soltar la fila. */}
                      {elegida && !trabada && seAjusta(r, c.tipo === "suma") && (
                        <CantidadAPedir valor={pide ? pide.cantidad : c.cantidad} unidad={c.unidad} quien={papelDe(emp.id).proveedor} disabled={ocupado}
                          onCambio={v => corregir(emp.id, c.renglon, v)}
                          onSalir={enCero => {
                            guardarLoEscrito();
                            if (!enCero) return;
                            tocar(emp.id, { fila: f.clave });
                            setAviso(`Con cantidad 0 no se le pide: «${c.descripcion}» quedó sin elegir.`);
                          }} />
                      )}
                      {/* NO ES LO MISMO QUE LO DE AL LADO: a su propia fila. Y de vuelta. */}
                      {acompañada && !filaTrabada && (
                        <button className="separar-de-la-fila" disabled={ocupado} onClick={() => separar(emp.id, c)}
                          title="No es lo mismo que cotizó la otra: va en su propia fila y se elige por su cuenta"
                          style={{ ...enlace, fontSize: 10, display: "block", marginLeft: "auto", padding: "2px 6px 0" }}>separar: no es lo mismo</button>
                      )}
                      {estaba && (
                        <button className="volver-a-juntar" disabled={ocupado} onClick={() => juntar(emp.id, c, estaba)}
                          title={`NOVA la había puesto en la fila de «${estaba.descripcion}»`}
                          style={{ ...enlace, fontSize: 10, display: "block", marginLeft: "auto", padding: "2px 6px 0" }}>volver a juntar</button>
                      )}
                      {pide && (
                        <div className="lo-del-papel" style={{ textAlign: "right", fontSize: 10, color: colors.warning, padding: "2px 6px 0", lineHeight: 1.4 }}>
                          su papel dice {cantidad(c.cantidad)} · {plata(c.total)}
                          {!trabada && (
                            <button className="volver-al-papel" disabled={ocupado} onClick={() => { corregir(emp.id, c.renglon, null); guardarLoEscrito(); }}
                              style={{ ...enlace, fontSize: 10, display: "block", marginLeft: "auto" }}>volver a {cantidad(c.cantidad)}</button>
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!filas.length && (
              <tr><td colSpan={1 + papeles.length} style={{ ...td, color: colors.muted }}>Ninguna cotización tiene renglones leídos.</td></tr>
            )}
          </tbody>
          {/* CUÁNTO SE LE PIDE A CADA UNO, debajo de su columna y con su IVA. */}
          {lo.length > 0 && (
            <tfoot>
              <tr className="lo-que-se-pide">
                <td style={{ ...pieDeTabla, textAlign: "left" }}>
                  <div style={{ fontWeight: 700, color: colors.ink }}>Lo que se le pide a cada uno</div>
                  <div style={{ color: colors.inkSoft }}>Entre todos: <strong style={{ color: colors.ink }}>{plata(totalDeTodo)}</strong></div>
                </td>
                {papeles.map(p => {
                  const e = lo.find(x => x.papel.id === p.id);
                  if (!e) return <td key={p.id} className="pedido-a" data-papel={p.id} style={{ ...pieDeTabla, color: colors.muted }}>nada</td>;
                  const { subtotal, iva, pct } = desglose(e);
                  return (
                    <td key={p.id} className="pedido-a" data-papel={p.id} style={pieDeTabla}>
                      <div style={{ fontSize: 10.5, color: colors.muted }}>{e.ks.length} de {e.n} {e.n === 1 ? "renglón" : "renglones"}</div>
                      {iva != null && <div style={{ color: colors.inkSoft }}>{plata(subtotal)}</div>}
                      {iva != null && <div style={{ color: colors.inkSoft }}>+ IVA{pct ? ` ${pct} %` : ""} {plata(iva)}</div>}
                      <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink }}>{e.sinPrecio ? "sin monto" : plata(e.cuenta.total)}</div>
                      {String(e.cuenta.comoVa).startsWith("sin-repartir") && <div style={{ fontSize: 10, color: colors.warning }}>sin IVA: ver abajo</div>}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>}

      {papeles.length < MAXIMO && (
        <div style={{ marginBottom: 10 }}>
          <label style={{ ...caja, display: "flex", alignItems: "center", justifyContent: "center", gap: 7, marginBottom: 4,
            cursor: ocupado ? "wait" : "pointer", borderStyle: "dashed", color: colors.inkSoft, fontSize: 12.5 }}>
            <input type="file" className="agregar-cotizacion" accept="image/*,.pdf,.xlsx,.xlsm,.xls,.csv" style={{ display: "none" }} disabled={ocupado}
              onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) agregar(file); }} />
            <FileText size={14} />
            {leyendo ? `NOVA está leyendo… ${leyendo === "leyendo" ? "" : leyendo}`
              : `Agregar ${["la primera", "la segunda", "la tercera"][papeles.length]} cotización (PDF, foto o Excel)`}
          </label>
          <button onClick={verLasDeCompras} disabled={ocupado} style={enlace}>
            {deCompras ? "ocultar las cotizaciones de Órdenes de compra" : "o traerla de un pedido de Órdenes de compra"}
          </button>
          {deCompras && (deCompras.length ? (
            <div style={{ marginTop: 6, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
              {deCompras.map(c => (
                <button key={c.id} className="traer-de-compras" onClick={() => traer(c)} disabled={ocupado}
                  style={{ display: "flex", gap: 10, alignItems: "baseline", width: "100%", textAlign: "left", background: "none", border: "none",
                    borderTop: `1px solid ${colors.neutralSoft}`, padding: "7px 12px", cursor: "pointer", fontFamily: colors.font, flexWrap: "wrap" }}>
                  <span style={{ flex: 1, minWidth: 180, fontSize: 12.5, color: colors.ink }}>{c.pedido || "Pedido sin descripción"}</span>
                  <span style={{ fontSize: 10.5, color: colors.muted }}>{c.fecha}{c.proveedor ? ` · ${c.proveedor}` : ""} · {c.nombre}</span>
                  <span style={{ fontSize: 11, color: colors.brand, fontWeight: 700, whiteSpace: "nowrap" }}>agregar esta →</span>
                </button>
              ))}
            </div>
          ) : <div style={{ marginTop: 6, fontSize: 11.5, color: colors.muted }}>No hay otra cotización adjunta a los pedidos de esta obra.</div>)}
        </div>
      )}

      <div className="lo-elegido" style={{ ...caja, borderLeft: `3px solid ${lo.length ? colors.brand : colors.border}` }}>
        <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 5 }}>LO ELEGIDO</div>
        {!lo.length ? (
          <div style={{ fontSize: 11.5, color: colors.muted }}>Todavía nada. Tocá en cada fila el precio del proveedor al que se lo comprás.</div>
        ) : (
          <>
            {lo.map(e => (
              <div key={e.papel.id} className="elegido-de" data-papel={e.papel.id} style={{ fontSize: 12, color: colors.ink, lineHeight: 1.5, marginBottom: 3 }}>
                <strong>{e.papel.proveedor}</strong>: {e.todos ? "toda su cotización" : `${e.ks.length} de ${e.n} renglones`} · {e.sinPrecio ? "sin monto: no se manda" : dichoDelMonto(e.cuenta)}
                {e.ajustados.length > 0 && <span className="cuantas-corregidas" style={{ color: colors.warning }}> · {e.ajustados.length === 1 ? "1 cantidad corregida" : `${e.ajustados.length} cantidades corregidas`}</span>}
                {cerrado(e.papel) && <span style={{ color: colors.success }}> · en la orden {enSuOrden(e.papel)}</span>}
              </div>
            ))}
            <div style={{ fontSize: 12, color: colors.ink, marginTop: 5 }}>
              Entre {lo.length === 1 ? "esa orden" : `las ${lo.length} órdenes`}: <strong>{plata(totalDeTodo)}</strong>
              {sinElegir > 0 && <span style={{ color: colors.muted }}> · {sinElegir} {sinElegir === 1 ? "fila queda sin elegir: no se compra" : "filas quedan sin elegir: no se compran"}</span>}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 9 }}>
              <button className="mandar-a-ordenes" onClick={mandar} disabled={ocupado || !faltan.length}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "none", borderRadius: colors.radiusSm, padding: "7px 13px",
                  background: faltan.length ? colors.brand : colors.border, color: "#fff", fontFamily: colors.font, fontSize: 12, fontWeight: 700,
                  cursor: ocupado ? "wait" : faltan.length ? "pointer" : "default" }}>
                <Send size={13} />
                {mandando ? "Creando las órdenes…"
                  : faltan.length ? `Mandar a Órdenes de compra: ${faltan.length === 1 ? "1 orden" : `${faltan.length} órdenes`}`
                    : "Ya está todo en Órdenes de compra"}
              </button>
              <button className="comparar-con-presupuesto" onClick={compararConPresupuesto} disabled={ocupado}
                style={{ border: `1px solid ${colors.brand}`, borderRadius: colors.radiusSm, padding: "7px 13px", background: "#fff",
                  color: colors.brand, fontFamily: colors.font, fontSize: 12, fontWeight: 700, cursor: ocupado ? "wait" : "pointer" }}>
                Comparar lo elegido con el presupuesto
              </button>
            </div>
            {faltan.length > 0 && (
              <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 5, lineHeight: 1.45 }}>
                Una orden por proveedor, con su cotización adjunta y sus renglones: lo elegido aprobado, lo demás afuera.{" "}
                {nacenAprobadas ? "Las mandás vos: nacen aprobadas y le llegan a compras." : "Esperan el visto en «Por aprobar», con lo elegido ya marcado."}
              </div>
            )}
          </>
        )}
      </div>

      {error && <div className="error-de-la-comparacion" style={{ fontSize: 12, color: colors.danger, marginBottom: 10, lineHeight: 1.5 }}>{error}</div>}
      {aviso && <div className="aviso-de-la-comparacion" style={{ fontSize: 12, color: colors.success, marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}
    </div>
  );
}
