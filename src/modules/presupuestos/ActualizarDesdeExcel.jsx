import { useEffect, useMemo, useRef, useState } from "react";
import { X, FileSpreadsheet, Check, Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { reconocerExcel, recordarFormato, hojasDelLibro } from "../../lib/leerExcelPresupuesto";
import { interpretarPresupuesto, interpretarVariasHojas } from "../controlObra/leerPresupuesto";
import { guardarOriginal } from "../../lib/archivosPresupuesto";
import { etiquetaUnidad } from "../../lib/unidades";
import {
  renglonesDeLaLectura, compararConElPresupuesto, eleccionesDeEntrada, efectoEnPlata, efectoDeLaFila, entraAlgo,
  planDeLaVersion, cuadreDeLaLectura, etiquetaDeVersion, conLosCapitulosDelPresupuesto, dichoDeLoQueEntro, capitulosQueNoEstan,
} from "./versionesDelExcel";
import { esExcelDeForeman, leerExcelDeForeman } from "./leerExcelDeForeman";

// ACTUALIZAR UN PRESUPUESTO DESDE UNA VERSIÓN NUEVA DE SU EXCEL.
//
// Hernán, 28/11/2026: «quiero poder hacer que vuelva a leer otra versión y se
// actualicen rubros, cantidades y precios e ingresen nuevos rubros...
// verificar diferencias, aceptarlas y así ir construyendo el presupuesto».
// Qué cambia lo decide versionesDelExcel.js; acá se elige el Excel, se ve el
// cuadre, se marca qué entra y se aplica.
//
// EL EXCEL QUE EXPORTÓ FOREMAN (Hernán, 29/12/2026: exportó, modificó y volvió
// a subir; salieron once avisos y todo como nuevo: «es el mismo presupuesto
// exportado por ti a Excel»). Ese formato se reconoce y lo lee
// leerExcelDeForeman.js, sin NOVA y sin adivinar. Y si el libro trae varias
// hojas con un presupuesto cada una —la exportada y una copia modificada—, se
// pregunta cuál: sumarlas daba el doble y nada coincidía. Los rubros los escribe el
// presupuesto (onAplicar), que sabe de capítulos y de orden.

const n = v => Number(v) || 0;
const plata = v => n(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cant = v => n(v).toLocaleString("es-EC", { maximumFractionDigits: 2 });
const signo = v => (v > 0 ? "+" : v < 0 ? "−" : "") + plata(Math.abs(v));
const linda = s => { const t = String(s || "").trim(); return t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; };
const mostrar = (campo, v) => (campo === "precio" ? `$${plata(v)}` : campo === "cantidad" ? cant(v) : campo === "unidad" ? etiquetaUnidad(v) || "—" : linda(v));
const NOMBRE = { cantidad: "cantidad", precio: "precio", unidad: "unidad", capitulo: "capítulo" };
const NO_ESTAN = "Están en el presupuesto y no en este Excel";

const boton = { border: "1.5px solid var(--border)", background: "#fff", borderRadius: 8, padding: "8px 13px", fontSize: 13, fontWeight: 600, color: "var(--ink-soft)", cursor: "pointer", fontFamily: "var(--font)" };
const botonPri = { ...boton, background: "var(--brand)", borderColor: "var(--brand)", color: "#fff" };
const caja = { background: "#fff", border: "1px solid var(--border)", borderRadius: 12, padding: "12px 14px", marginBottom: 10 };
const rot = { fontSize: 10.5, fontWeight: 700, letterSpacing: 0.6, color: "var(--muted)", textTransform: "uppercase", marginBottom: 8 };

export default function ActualizarDesdeExcel({ presupuesto, items = [], currentUser, onCerrar, onAplicar }) {
  const [paso, setPaso] = useState("elegir");          // elegir | leyendo | hoja | revisar | aplicando | listo
  const [hojas, setHojas] = useState(null);            // { propias: [{ nombre, filas, rubros, suma }], otras: [nombre] } si el libro trae varias de FOREMAN
  const [fuentes, setFuentes] = useState(null);        // [{ id, nombre, trae, versiones: [...] }]
  const [elegida, setElegida] = useState("nueva");     // id de fuente | "nueva"
  const [trae, setTrae] = useState(null);              // para la primera versión
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [lectura, setLectura] = useState(null);        // { r, cuadre, lineas, filas, mapa }
  const [elecciones, setElecciones] = useState([]);
  const [visto, setVisto] = useState(false);           // vio que no cuadra y sigue
  const [hecho, setHecho] = useState(null);
  const inputRef = useRef(null);

  // Los Excel de este presupuesto: los suyos y los que traen sus rubros (una
  // «Nueva versión» del presupuesto copia los rubros con su Excel).
  useEffect(() => {
    let vivo = true;
    (async () => {
      const deItems = [...new Set(items.map(i => i.fuente_id).filter(v => v != null).map(String))];
      const { data: suyas, error: e } = await supabase.from("presupuesto_fuentes").select("id,nombre,trae,presupuesto_id,created_at").eq("presupuesto_id", presupuesto.id);
      if (e) { if (vivo) { setFuentes([]); if (/presupuesto_fuentes|schema cache|does not exist/i.test(e.message)) setError("Para actualizar desde Excel falta correr la migración 205 en Supabase."); } return; }
      const faltan = deItems.filter(id => !(suyas || []).some(f => String(f.id) === id));
      const { data: otras } = faltan.length ? await supabase.from("presupuesto_fuentes").select("id,nombre,trae,presupuesto_id,created_at").in("id", faltan) : { data: [] };
      const todas = [...(suyas || []), ...(otras || [])];
      const { data: versiones } = todas.length
        ? await supabase.from("presupuesto_fuente_versiones").select("id,fuente_id,numero,archivo,created_at,resumen,no_aceptados").in("fuente_id", todas.map(f => f.id)).order("numero")
        : { data: [] };
      if (!vivo) return;
      const lista = todas.map(f => ({ ...f, versiones: (versiones || []).filter(v => String(v.fuente_id) === String(f.id)) }));
      setFuentes(lista);
      if (lista.length) setElegida(String(lista[lista.length - 1].id));
    })();
    return () => { vivo = false; };
  }, [presupuesto.id, items]);

  const fuente = fuentes?.find(f => String(f.id) === String(elegida)) || null;
  // El Excel que exporta FOREMAN trae el precio final, se haya elegido lo que sea.
  const traeAhora = lectura?.deForeman ? "final" : fuente ? fuente.trae : trae;
  const numero = fuente ? Math.max(0, ...fuente.versiones.map(v => n(v.numero))) + 1 : 1;
  const etiqueta = etiquetaDeVersion(numero);

  async function leer(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/\.(xlsx|xls|xlsm|csv)$/i.test(file.name)) { setError("Tiene que ser un Excel (.xlsx, .xls o .csv)."); return; }
    setArchivo(file); setError(""); setPaso("leyendo"); setMensaje("Abriendo el Excel…");
    const ctrl = new AbortController();
    const reloj = setTimeout(() => ctrl.abort(), 5 * 60 * 1000);
    try {
      // ¿Lo exportó FOREMAN? Entonces no hay nada que reconocer.
      const XLSX = await import("xlsx");
      const todas = hojasDelLibro(XLSX, XLSX.read(await file.arrayBuffer(), { type: "array" }));
      const propias = todas.filter(h => esExcelDeForeman(h.filas));
      if (propias.length) {
        const otras = todas.filter(h => !propias.includes(h)).map(h => h.nombre);
        if (propias.length === 1) compararLaHoja(propias[0], { otras });
        else {
          setHojas({ otras, propias: propias.map(h => { const r = leerExcelDeForeman(h.filas); return { nombre: h.nombre, filas: h.filas, rubros: r.rubros.length, suma: r.sumaRubros }; }) });
          setPaso("hoja");
        }
        clearTimeout(reloj);
        return;
      }
      const lec = await reconocerExcel(file, { signal: ctrl.signal, onPaso: setMensaje });
      setMensaje("Leyendo los renglones…");
      // Igual que «Desde Excel»: cada hoja con su total, y los renglones sin
      // precio también, porque un presupuesto a medio armar los tiene.
      const r = (lec.hojas || []).length > 1
        ? interpretarVariasHojas(lec.hojas.map(h => ({ ...h, mapa: lec.mapa })), { conPendientes: true })
        : interpretarPresupuesto(lec.filas, lec.mapa, { conPendientes: true });
      const nombresDeHojas = [...(lec.hojas || []).map(h => h.nombre), ...(lec.afueraHojas || [])];
      const lineas = renglonesDeLaLectura(r, { hojas: nombresDeHojas });
      if (lineas.length < 1) throw new Error("No salió ningún rubro de este Excel. Si es la primera vez que se lee este formato, probá crear un presupuesto «Desde Excel» para corregir sus columnas.");
      const yaNo = (fuente?.versiones || []).flatMap(v => (Array.isArray(v.no_aceptados) ? v.no_aceptados : []));
      const comp = compararConElPresupuesto({ items, fuenteId: fuente?.id ?? null, lineas, trae: traeAhora, yaNo });
      setLectura({ r, lec, lineas, comp, cuadre: cuadreDeLaLectura(r, { afuera: lec.afueraHojas || [] }) });
      setElecciones(eleccionesDeEntrada(comp.filas));
      setVisto(false);
      setPaso("revisar");
    } catch (err) {
      setError(err.name === "AbortError" ? "La lectura pasó de cinco minutos y se cortó." : (err.message || String(err)));
      setPaso("elegir");
    }
    clearTimeout(reloj);
  }

  // Una hoja exportada por FOREMAN, comparada con el presupuesto.
  function compararLaHoja(h, { otras = [], deVarias = 0 } = {}) {
    setError("");
    const r = leerExcelDeForeman(h.filas);
    const nombres = [...(presupuesto.capitulos || []).map(c => c?.nombre), ...items.map(i => i.capitulo)];
    const lineas = conLosCapitulosDelPresupuesto(renglonesDeLaLectura(r, { hojas: [h.nombre] }), nombres);
    if (lineas.length < 1) { setError(`No salió ningún rubro de la hoja «${h.nombre}».`); setPaso(deVarias ? "hoja" : "elegir"); return; }
    const comp = compararConElPresupuesto({ items, lineas, deForeman: true, conOpcionales: r.conOpcionales, capitulos: presupuesto.capitulos || [] });
    setLectura({ r, lec: { filas: h.filas }, lineas, comp, deForeman: true, hoja: h.nombre, deVarias,
      cuadre: { ...cuadreDeLaLectura(r, { afuera: otras }), hojas: [] } });
    setElecciones(eleccionesDeEntrada(comp.filas));
    setVisto(false);
    setPaso("revisar");
  }

  const filas = lectura?.comp.filas || [];
  const plataAhora = useMemo(() => efectoEnPlata(filas, elecciones, traeAhora, items), [filas, elecciones, traeAhora, items]);
  const visibles = filas.map((f, k) => ({ f, k })).filter(x => x.f.tipo !== "igual");
  const cuenta = t => visibles.filter(x => x.f.tipo === t).length;
  const marcadas = visibles.filter(({ f, k }) => entraAlgo(f, elecciones[k])).length;
  const bloqueadoPorCuadre = lectura && !lectura.cuadre.ok && !visto;

  const cambiar = (k, cambio) => setElecciones(es => es.map((e, i) => (i === k ? cambio(e) : e)));
  // Donde el Excel y FOREMAN no coinciden, todos de una vez. La primera vez que
  // un presupuesto ya armado se liga a su Excel no se sabe qué se puso a mano,
  // y todo lo distinto choca: elegir uno por uno serían decenas de toques.
  const choques = filas.reduce((t, f) => t + (f.campos || []).filter(c => c.choque).length, 0);
  const todosLosChoques = v => setElecciones(es => es.map((e, k) => {
    const cs = (filas[k]?.campos || []).filter(c => c.choque);
    return cs.length ? { ...e, campos: Object.fromEntries(cs.map(c => [c.campo, v])) } : e;
  }));

  async function aceptar() {
    if (!lectura || bloqueadoPorCuadre) return;
    setPaso("aplicando"); setError("");
    let fuenteId = fuente?.id ?? null, creada = false;
    try {
      // El Excel que exportó FOREMAN no es la versión de un Excel ajeno: es el
      // presupuesto mismo, ida y vuelta. No abre un Excel en la lista ni liga
      // los rubros a ese archivo; queda guardado en Archivos.
      if (lectura.deForeman) {
        const plan = planDeLaVersion({ filas, elecciones, trae: "final", sinLigar: true });
        const fallo = await onAplicar(plan);
        if (fallo) throw new Error(fallo);
        const g = await guardarOriginal(presupuesto.id, archivo, "presupuesto", currentUser);
        setHecho({ ...plan.resumen, noAceptados: 0, deForeman: true, etiqueta: "se actualizó con el Excel de FOREMAN", antes: plataAhora.antes, despues: plataAhora.despues, sinArchivo: !g.archivo, sinVersion: null });
        setPaso("listo");
        return;
      }
      if (!fuenteId) {
        const nombre = archivo.name.replace(/\.[^.]+$/, "");
        const { data, error: e } = await supabase.from("presupuesto_fuentes")
          .insert({ presupuesto_id: presupuesto.id, nombre, trae: traeAhora, created_by: currentUser?.id ?? null }).select().single();
        if (e) throw new Error(/presupuesto_fuentes|schema cache/i.test(e.message) ? "Falta correr la migración 205 en Supabase." : e.message);
        fuenteId = data.id; creada = true;
      }
      const plan = planDeLaVersion({ filas, elecciones, fuenteId, trae: traeAhora, etiqueta });
      const fallo = await onAplicar(plan);
      if (fallo) {
        if (creada) await supabase.from("presupuesto_fuentes").delete().eq("id", fuenteId);
        throw new Error(fallo);
      }
      // El Excel queda en Archivos, y la versión con lo que se aceptó y lo que no.
      const g = await guardarOriginal(presupuesto.id, archivo, "presupuesto", currentUser);
      const { error: eV } = await supabase.from("presupuesto_fuente_versiones").insert({
        fuente_id: fuenteId, numero, archivo: archivo.name, archivo_id: g.archivo?.id ?? null,
        leida_por: currentUser?.id ?? null, leida_por_nombre: currentUser?.name || currentUser?.nombre || null,
        resumen: { ...plan.resumen, antes: plataAhora.antes, despues: plataAhora.despues },
        no_aceptados: plan.noAceptados,
      });
      await recordarFormato({ filas: lectura.lec.filas, mapa: lectura.r.mapa, archivo: archivo.name, usuarioId: currentUser?.id });
      setHecho({ ...plan.resumen, etiqueta, antes: plataAhora.antes, despues: plataAhora.despues, sinArchivo: !g.archivo, sinVersion: eV?.message || null });
      setPaso("listo");
    } catch (err) {
      setError(err.message || String(err));
      setPaso("revisar");
    }
  }

  // ── Pantallas ──
  const cabeza = (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", borderBottom: "1px solid var(--border)", background: "#fff" }}>
      <FileSpreadsheet size={18} color="var(--brand)" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Actualizar desde Excel</div>
        <div style={{ fontSize: 12, color: "var(--ink-soft)" }}>{presupuesto.nombre}{archivo ? ` · ${archivo.name}` : ""}</div>
      </div>
      <button onClick={onCerrar} disabled={paso === "aplicando"} aria-label="Cerrar" style={{ ...boton, padding: 6, display: "flex" }}><X size={16} /></button>
    </div>
  );

  let cuerpo = null, pie = null;
  if (paso === "elegir" || paso === "leyendo") {
    const primera = !fuente;
    cuerpo = (
      <div style={{ padding: 18 }}>
        <div style={{ fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.5, marginBottom: 14 }}>
          Subí el Excel y FOREMAN lo compara con este presupuesto, rubro por rubro: qué cambia, qué entra y qué ya no viene.
          Nada se escribe hasta que aceptes. Lo que agregaste a mano o salió de una cotización no se toca.
        </div>
        {fuentes === null && <div style={{ fontSize: 13, color: "var(--muted)" }}>Buscando los Excel de este presupuesto…</div>}
        {fuentes?.length > 0 && (
          <div style={caja}>
            <div style={rot}>¿De qué Excel es?</div>
            {fuentes.map(f => (
              <label key={f.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", cursor: "pointer", borderTop: "1px solid var(--neutral-soft)" }}>
                <input type="radio" name="fuente" checked={String(elegida) === String(f.id)} onChange={() => setElegida(String(f.id))} style={{ marginTop: 3 }} />
                <span style={{ fontSize: 13 }}><strong>Una versión nueva de «{f.nombre}»</strong>
                  <span style={{ display: "block", color: "var(--ink-soft)", fontSize: 12 }}>
                    {f.versiones.length ? `Van ${f.versiones.length} ${f.versiones.length === 1 ? "versión" : "versiones"}; la última, «${f.versiones[f.versiones.length - 1].archivo}».` : "Todavía sin versiones."}
                    {" "}Sus precios son {f.trae === "costo" ? "costo: FOREMAN les suma tu utilidad" : "precio final"}.
                  </span></span>
              </label>
            ))}
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", cursor: "pointer", borderTop: "1px solid var(--neutral-soft)" }}>
              <input type="radio" name="fuente" checked={elegida === "nueva"} onChange={() => setElegida("nueva")} style={{ marginTop: 3 }} />
              <span style={{ fontSize: 13 }}><strong>Otro Excel</strong><span style={{ display: "block", color: "var(--ink-soft)", fontSize: 12 }}>La primera versión de un Excel que todavía no alimenta este presupuesto.</span></span>
            </label>
          </div>
        )}
        {primera && fuentes !== null && (
          <div style={caja}>
            <div style={rot}>Los precios de este Excel son</div>
            {[["costo", "Costo", "Lo que le cuesta a la oficina. FOREMAN les suma tu utilidad, y en las versiones siguientes cambia el costo y tu utilidad se mantiene."],
              ["final", "Precio final", "Lo que paga el cliente, con la utilidad adentro. Entran tal cual."]].map(([v, t, d]) => (
              <label key={v} className={`trae-${v}`} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", cursor: "pointer", borderTop: "1px solid var(--neutral-soft)" }}>
                <input type="radio" name="trae" checked={trae === v} onChange={() => setTrae(v)} style={{ marginTop: 3 }} />
                <span style={{ fontSize: 13 }}><strong>{t}</strong><span style={{ display: "block", color: "var(--ink-soft)", fontSize: 12 }}>{d}</span></span>
              </label>
            ))}
            <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>Se pregunta una sola vez: las versiones siguientes de este Excel lo recuerdan.</div>
          </div>
        )}
        {error && <div style={{ ...caja, background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)", fontSize: 13 }}>{error}</div>}
        {paso === "leyendo" && <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--brand)" }}><Loader2 size={15} className="girando" /> {mensaje}</div>}
      </div>
    );
    pie = (
      <>
        <div style={{ flex: 1, fontSize: 12, color: "var(--muted)" }}>{primera && !trae && fuentes !== null ? "Primero decí si los precios son costo o precio final." : ""}</div>
        <input ref={inputRef} type="file" accept=".xlsx,.xls,.xlsm,.csv" onChange={leer} style={{ display: "none" }} />
        <button className="elegir-el-excel" onClick={() => inputRef.current?.click()} disabled={paso === "leyendo" || fuentes === null || (primera && !trae)}
          style={{ ...botonPri, opacity: paso === "leyendo" || fuentes === null || (primera && !trae) ? 0.5 : 1 }}>
          {paso === "leyendo" ? "Leyendo…" : "Elegir el Excel"}
        </button>
      </>
    );
  } else if (paso === "hoja" && hojas) {
    cuerpo = (
      <div className="elegir-la-hoja" style={{ padding: 18 }}>
        <div style={{ fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.5, marginBottom: 14 }}>
          Este Excel trae <strong>{hojas.propias.length} hojas</strong> con un presupuesto cada una. Se compara una sola: ¿cuál?
        </div>
        {error && <div style={{ ...caja, background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)", fontSize: 13 }}>{error}</div>}
        {hojas.propias.map(h => (
          <button key={h.nombre} className="hoja-del-libro" onClick={() => compararLaHoja(h, { otras: hojas.otras, deVarias: hojas.propias.length })}
            style={{ ...caja, display: "flex", width: "100%", alignItems: "center", gap: 12, textAlign: "left", cursor: "pointer", fontFamily: "var(--font)" }}>
            <FileSpreadsheet size={18} color="var(--brand)" style={{ flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: "block", fontSize: 14 }}>{h.nombre}</strong>
              <span style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>{h.rubros} {h.rubros === 1 ? "rubro" : "rubros"} · suman ${plata(h.suma)} sin IVA</span>
            </span>
            <span style={{ ...botonPri, flexShrink: 0 }}>Comparar esta</span>
          </button>
        ))}
        {hojas.otras.length > 0 && <div style={{ fontSize: 12, color: "var(--muted)" }}>Las demás hojas del libro no son un presupuesto de FOREMAN: {hojas.otras.map(h => `«${h}»`).join(", ")}.</div>}
      </div>
    );
    pie = <><div style={{ flex: 1 }} /><button onClick={() => { setHojas(null); setArchivo(null); setPaso("elegir"); }} style={boton}>Elegir otro Excel</button></>;
  } else if (paso === "revisar" || paso === "aplicando") {
    const { cuadre, comp } = lectura;
    const deForeman = !!lectura.deForeman;
    const faltan = visibles.filter(x => x.f.tipo === "falta");
    const faltanMarcados = faltan.filter(x => elecciones[x.k]?.si).length;
    const marcarLosQueFaltan = si => setElecciones(es => es.map((e, k) => (filas[k]?.tipo === "falta" ? { ...e, si } : e)));
    // Un capítulo del Excel que el presupuesto no tiene abre uno nuevo, al
    // final: se dice en su título, antes de aceptar.
    const capsNuevos = capitulosQueNoEstan(lectura.lineas, [...(presupuesto.capitulos || []).map(c => c?.nombre), ...items.map(i => i.capitulo)]);
    // Agrupado por capítulo, en el orden del Excel; lo que ya no viene, al final.
    const grupos = new Map();
    for (const x of visibles) {
      const cap = x.f.tipo === "quitado" ? `Ya no vienen en el Excel` : x.f.tipo === "falta" ? NO_ESTAN : (x.f.linea?.capitulo || "");
      if (!grupos.has(cap)) grupos.set(cap, []);
      grupos.get(cap).push(x);
    }
    cuerpo = (
      <div style={{ padding: "14px 18px 18px" }}>
        <div className={`cuadre-del-excel ${cuadre.ok ? "cuadra" : "no-cuadra"}`} style={caja}>
          <div style={rot}>{deForeman ? "Lo que se leyó" : "Antes de comparar: ¿cuadra el Excel?"}</div>
          <div style={{ fontSize: 13, lineHeight: 1.5 }}>
            Se leyeron <strong>{lectura.lineas.length} renglones</strong>{cuadre.hojas.length > 1 ? ` en ${cuadre.hojas.length} hojas (${cuadre.hojas.map(h => linda(h.nombre)).join(", ")})` : ""}{deForeman && lectura.deVarias ? <> de la hoja <strong>«{lectura.hoja}»</strong></> : null}.
            {deForeman && lectura.deVarias > 0 && <button className="otra-hoja" disabled={paso === "aplicando"} onClick={() => setPaso("hoja")} style={{ ...boton, padding: "3px 9px", fontSize: 12, marginLeft: 8 }}>Comparar otra hoja</button>}
            {!deForeman && cuadre.afuera.length > 0 && <span style={{ color: "var(--ink-soft)" }}> No se leyeron, por tener otro formato: {cuadre.afuera.map(h => `«${h}»`).join(", ")}.</span>}
          </div>
          {deForeman
            ? (
              <div className="es-de-foreman" style={{ marginTop: 6 }}>
                <div style={{ fontSize: 13, color: "var(--success)", display: "flex", gap: 6, alignItems: "center" }}><Check size={14} /> Es un Excel exportado por FOREMAN: se leyó renglón por renglón, con sus precios finales.</div>
                {(lectura.r.notas || []).map((x, i) => (
                  <div key={i} className="nota-del-excel" style={{ fontSize: 12.5, color: "var(--warning)", background: "var(--warning-soft)", border: "1px solid var(--warning-border)", borderRadius: 8, padding: "6px 9px", marginTop: 6, lineHeight: 1.45 }}>
                    {x.texto}
                    {x.filas.length > 0 && <div style={{ color: "var(--ink-soft)", fontSize: 11.5, marginTop: 2 }}>{x.filas.map(f => linda(String(f.texto || "").slice(0, 60))).join(" — ")}</div>}
                  </div>
                ))}
              </div>
            )
            : cuadre.ok
            ? <div style={{ fontSize: 13, color: "var(--success)", marginTop: 6, display: "flex", gap: 6, alignItems: "center" }}><Check size={14} /> Las sumas del Excel dan lo que el Excel dice.</div>
            : (
              <div style={{ marginTop: 8 }}>
                {cuadre.errores.map((e, i) => (
                  <div key={i} style={{ fontSize: 12.5, color: "var(--danger)", background: "var(--danger-soft)", border: "1px solid var(--danger-border)", borderRadius: 8, padding: "6px 9px", marginBottom: 6, lineHeight: 1.45 }}>
                    {e.hoja ? <strong>{linda(e.hoja)}: </strong> : null}{e.texto}
                    {e.filas.length > 0 && <div style={{ color: "var(--ink-soft)", fontSize: 11.5, marginTop: 2 }}>{e.filas.map(f => `fila ${f.fila}${f.texto ? ` · ${String(f.texto).slice(0, 70)}` : ""}`).join(" — ")}</div>}
                  </div>
                ))}
                <label className="vi-que-no-cuadra" style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, cursor: "pointer", marginTop: 4 }}>
                  <input type="checkbox" checked={visto} onChange={e => setVisto(e.target.checked)} />
                  Lo vi: seguir con lo que dice el Excel.
                </label>
              </div>
            )}
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "4px 0 8px" }}>
          {[["cambia", "cambian"], ["nuevo", "nuevos"], ["quitado", "ya no vienen"], ...(faltan.length ? [["falta", "no están en el Excel"]] : [])].map(([t, l]) => (
            <div key={t} className={`cuantos-${t}`} style={{ border: "1.5px solid var(--border)", borderRadius: 10, padding: "6px 11px", fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)", background: "#fff" }}>
              <b style={{ fontSize: 16, color: "var(--ink)", marginRight: 5 }}>{cuenta(t)}</b>{l}</div>
          ))}
          <div className="cuantos-iguales" style={{ border: "1.5px solid var(--border)", borderRadius: 10, padding: "6px 11px", fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)", background: "#fff" }}>
            <b style={{ fontSize: 16, color: "var(--ink)", marginRight: 5 }}>{comp.iguales}</b>iguales</div>
        </div>
        <div style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.5, marginBottom: 10 }}>
          {comp.sinTocar > 0 && <>{comp.sinTocar} {comp.sinTocar === 1 ? "rubro del presupuesto no está" : "rubros del presupuesto no están"} en este Excel: no se tocan. </>}
          {comp.deOtroExcel > 0 && <>{comp.deOtroExcel} {comp.deOtroExcel === 1 ? "es" : "son"} de otro Excel. </>}
          {comp.yaDijisteQueNo > 0 && <>{comp.yaDijisteQueNo} {comp.yaDijisteQueNo === 1 ? "renglón nuevo ya lo habías" : "renglones nuevos ya los habías"} dejado afuera y vienen igual: no se vuelven a preguntar. </>}
          {deForeman
            ? <>Viene marcado lo que cambia y lo que entra: desmarcá lo que no quieras.{faltan.length > 0 && <> Lo que está en el presupuesto y no en el Excel va al final, sin marcar.</>}</>
            : <>Viene todo marcado; donde el Excel y FOREMAN no coinciden, elegís cuál queda, y queda anotado debajo del rubro.</>}
        </div>
        {error && <div style={{ ...caja, background: "var(--danger-soft)", borderColor: "var(--danger-border)", color: "var(--danger)", fontSize: 13 }}>{error}</div>}
        {choques > 0 && (
          <div className="todos-los-choques" style={{ ...caja, background: "var(--warning-soft)", borderColor: "var(--warning-border)", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 220, fontSize: 12.5, color: "var(--warning)", lineHeight: 1.45 }}>
              En {choques} {choques === 1 ? "valor" : "valores"} el Excel y FOREMAN no coinciden. De entrada queda lo de FOREMAN; se puede elegir en cada uno, o en todos:
            </div>
            <button className="todos-del-excel" disabled={paso === "aplicando"} onClick={() => todosLosChoques("excel")} style={boton}>Todos del Excel</button>
            <button className="todos-de-foreman" disabled={paso === "aplicando"} onClick={() => todosLosChoques("foreman")} style={boton}>Todos de FOREMAN</button>
          </div>
        )}
        {!visibles.length && <div style={{ ...caja, fontSize: 13 }}>El Excel dice lo mismo que el presupuesto. Igual se puede guardar la versión, para que quede en la historia.</div>}

        {[...grupos.entries()].map(([cap, xs]) => (
          <div key={cap} className="grupo-de-cambios" style={{ background: "#fff", border: "1px solid var(--border)", borderRadius: 12, marginBottom: 10, overflow: "hidden" }}>
            <div style={{ padding: "8px 12px", background: "var(--bg)", borderBottom: "1px solid var(--border)", fontSize: 12.5, fontWeight: 700 }}>
              {linda(cap)}
              {capsNuevos.has(cap) && <span className="capitulo-nuevo" style={{ display: "inline-block", marginLeft: 8, fontSize: 11.5, fontWeight: 700, color: "var(--brand)", background: "var(--brand-soft)", borderRadius: 6, padding: "2px 7px" }}>Capítulo nuevo: no está en el presupuesto, entra al final</span>}
            </div>
            {cap === NO_ESTAN && (
              <div className="los-que-no-estan" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "9px 12px", fontSize: 12.5, color: "var(--ink-soft)", lineHeight: 1.45 }}>
                <span style={{ flex: 1, minWidth: 220 }}>
                  {faltan.length === 1 ? "Este rubro está" : `Estos ${faltan.length} rubros están`} en el presupuesto y no en el Excel: o se {faltan.length === 1 ? "borró" : "borraron"} en el Excel, o se {faltan.length === 1 ? "agregó" : "agregaron"} en FOREMAN después de exportarlo.
                  {" "}<strong style={{ color: "var(--ink)" }}>{faltan.length === 1 ? "Queda como está" : "Quedan como están"}, salvo {faltan.length === 1 ? "que lo marques" : "los que marques"} para quitar.</strong>
                </span>
                <button className="marcar-los-que-faltan" disabled={paso === "aplicando"} onClick={() => marcarLosQueFaltan(faltanMarcados < faltan.length)} style={boton}>
                  {faltanMarcados < faltan.length ? (faltan.length === 1 ? "Marcarlo para quitar" : `Marcar los ${faltan.length} para quitar`) : (faltan.length === 1 ? "Desmarcarlo" : "Desmarcar todos")}
                </button>
              </div>
            )}
            {xs.map(({ f, k }) => <Fila key={k} f={f} e={elecciones[k] || {}} trae={traeAhora} onCambiar={c => cambiar(k, c)} deshabilitado={paso === "aplicando"} />)}
          </div>
        ))}
      </div>
    );
    pie = (
      <>
        {/* SI NO CUADRA, SE DICE ACÁ, AL LADO DEL BOTÓN. Hernán, 28/11/2026, desde
            el iPad: «salen todas las notas y alertas pero de ahí no puedo
            ingresarlo». El porqué estaba en el título del botón —que en el iPad
            no se ve— y la casilla, arriba de todo, debajo de los errores. */}
        {!lectura.cuadre.ok && (
          <label className="vi-que-no-cuadra-abajo" style={{ flexBasis: "100%", display: "flex", gap: 9, alignItems: "center", cursor: "pointer", fontSize: 13,
            background: visto ? "var(--bg)" : "var(--danger-soft)", border: `1px solid ${visto ? "var(--border)" : "var(--danger-border)"}`, borderRadius: 9, padding: "8px 10px",
            color: visto ? "var(--ink-soft)" : "var(--danger)" }}>
            <input type="checkbox" checked={visto} onChange={e => setVisto(e.target.checked)} disabled={paso === "aplicando"} style={{ width: 20, height: 20, flexShrink: 0 }} />
            <span><strong>El Excel no cuadra</strong> ({lectura.cuadre.errores.length} {lectura.cuadre.errores.length === 1 ? "aviso" : "avisos"} arriba). Lo vi: seguir con lo que dice el Excel.</span>
          </label>
        )}
        <div className="lo-que-queda" style={{ flex: 1, minWidth: 200, fontSize: 12.5, color: "var(--ink-soft)", lineHeight: 1.4 }}>
          <strong style={{ color: "var(--ink)" }}>{marcadas} de {visibles.length}</strong> marcados · los rubros quedan en <strong style={{ color: "var(--ink)" }}>${plata(plataAhora.despues)}</strong> sin IVA ({signo(plataAhora.mueve)})
        </div>
        <button onClick={() => setElecciones(es => es.map((e, k) => (filas[k]?.tipo === "igual" || filas[k]?.tipo === "falta" ? e : { ...e, si: true })))} disabled={paso === "aplicando"} style={boton}>Marcar todo</button>
        <button className="aceptar-la-version" onClick={aceptar} disabled={paso === "aplicando" || bloqueadoPorCuadre}
          style={{ ...botonPri, opacity: paso === "aplicando" || bloqueadoPorCuadre ? 0.5 : 1 }}>
          {paso === "aplicando" ? "Aplicando…" : visibles.length ? "Aceptar lo marcado" : "Guardar la versión"}
        </button>
      </>
    );
  } else if (paso === "listo") {
    cuerpo = (
      <div style={{ padding: 18 }}>
        <div className="version-aceptada" style={{ ...caja, background: "var(--success-soft)", borderColor: "var(--success-border)", fontSize: 13.5, lineHeight: 1.55 }}>
          <strong style={{ color: "var(--success)" }}>Listo: {hecho.etiqueta}.</strong>{" "}
          {hecho.deForeman ? <span className="lo-que-entro">{dichoDeLoQueEntro(hecho).entro}</span> : <>
          Entraron {hecho.aceptados} {hecho.aceptados === 1 ? "cambio" : "cambios"}
          {hecho.noAceptados ? ` y ${hecho.noAceptados} ${hecho.noAceptados === 1 ? "quedó anotado" : "quedaron anotados"} como no aceptado${hecho.noAceptados === 1 ? "" : "s"}` : ""}.
          </>}
          {" "}Los rubros pasaron de ${plata(hecho.antes)} a ${plata(hecho.despues)} sin IVA.
          {hecho.choques ? ` Donde no coincidían, la nota de cuál quedó está debajo de cada rubro.` : ""}
        </div>
        {hecho.deForeman && dichoDeLoQueEntro(hecho).afuera && (
          <div className="lo-que-quedo-afuera" style={{ ...caja, background: "var(--warning-soft)", borderColor: "var(--warning-border)", color: "var(--warning)", fontSize: 13.5, lineHeight: 1.55 }}>
            <strong>{dichoDeLoQueEntro(hecho).afuera}</strong>{" "}
            Si los querías, volvé a subir el mismo Excel y dejalos marcados: lo que ya entró no se repite.
          </div>
        )}
        {hecho.sinArchivo && <div style={{ fontSize: 12.5, color: "var(--warning)" }}>El Excel no se pudo guardar en Archivos; los cambios sí entraron.</div>}
        {hecho.sinVersion && <div style={{ fontSize: 12.5, color: "var(--warning)" }}>No se pudo anotar la versión: {hecho.sinVersion}</div>}
      </div>
    );
    pie = <><div style={{ flex: 1 }} /><button onClick={onCerrar} style={botonPri}>Cerrar</button></>;
  }

  return (
    <div className="actualizar-desde-excel" style={{ position: "fixed", inset: 0, background: "rgba(17,24,39,0.35)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <div style={{ background: "var(--bg)", borderRadius: 14, width: "100%", maxWidth: 980, maxHeight: "94vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 20px 60px rgba(17,24,39,0.18)", fontFamily: "var(--font)" }}>
        {cabeza}
        <div style={{ overflowY: "auto", WebkitOverflowScrolling: "touch", flex: 1 }}>{cuerpo}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "10px 18px", borderTop: "1px solid var(--border)", background: "#fff" }}>{pie}</div>
      </div>
    </div>
  );
}

/** Un renglón de lo que cambia, con su marca, o con los dos valores si chocan. */
function Fila({ f, e, trae, onCambiar, deshabilitado }) {
  const sale = f.tipo === "quitado" || f.tipo === "falta";   // un rubro del presupuesto que puede quitarse
  const titulo = sale ? f.item.descripcion : f.linea.descripcion;
  const tag = f.tipo === "cambia" ? ["Cambia", "var(--warning)", "var(--warning-soft)"] : f.tipo === "nuevo" ? ["Nuevo", "var(--brand)", "var(--brand-soft)"]
    : f.tipo === "falta" ? ["No está en el Excel", "var(--ink-soft)", "var(--bg)"] : ["Ya no viene", "var(--danger)", "var(--danger-soft)"];
  const simples = (f.campos || []).filter(c => !c.choque);
  const choques = (f.campos || []).filter(c => c.choque);
  const tieneMarca = f.tipo !== "cambia" || simples.length > 0;
  const si = !!e.si;
  return (
    <div className={`cambio-de-rubro cambio-${f.tipo}${choques.length ? " con-choque" : ""}`} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px", borderTop: "1px solid var(--neutral-soft)", opacity: tieneMarca && !si && !choques.length ? 0.55 : 1 }}>
      {tieneMarca ? (
        <button className="marca-del-cambio" disabled={deshabilitado} onClick={() => onCambiar(x => ({ ...x, si: !x.si }))} aria-pressed={si}
          style={{ flex: "0 0 auto", width: 30, height: 30, borderRadius: 8, border: `2px solid ${si ? (sale ? "var(--danger)" : "var(--brand)") : "var(--border)"}`, background: si ? (sale ? "var(--danger)" : "var(--brand)") : "#fff", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}>
          {si ? <Check size={16} /> : null}
        </button>
      ) : <div style={{ flex: "0 0 auto", width: 30 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.35 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: tag[1], background: tag[2], borderRadius: 20, padding: "1px 8px", marginRight: 6 }}>{tag[0]}</span>
          {linda(titulo)}
        </div>
        {f.tipo === "nuevo" && <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 3 }}>{cant(f.linea.cantidad)} {etiquetaUnidad(f.linea.unidad)} × ${plata(f.linea.precio)}{f.linea.pendiente ? " · sin precio todavía" : ""}</div>}
        {sale && <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 3 }}>{f.tipo === "falta" && f.item.capitulo ? `${linda(f.item.capitulo)} · ` : ""}{cant(f.item.cantidad)} {etiquetaUnidad(f.item.unidad)} × ${plata(f.item.precio_unitario)} · {si ? <b>se quita</b> : <b>se queda</b>}</div>}
        {simples.length > 0 && (
          <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 3 }}>
            {simples.map(c => <span key={c.campo} style={{ marginRight: 10 }}>{NOMBRE[c.campo]} <span style={{ textDecoration: "line-through", color: "var(--muted)" }}>{mostrar(c.campo, c.foreman)}</span> → <b style={{ color: "var(--ink)" }}>{mostrar(c.campo, c.excel)}</b></span>)}
          </div>
        )}
        {choques.map(c => {
          const cual = e.campos?.[c.campo] || "foreman";
          const opcion = (v, rotulo, valor) => (
            <button key={v} className={`queda-${v}`} disabled={deshabilitado} aria-pressed={cual === v}
              onClick={() => onCambiar(x => ({ ...x, campos: { ...(x.campos || {}), [c.campo]: v } }))}
              style={{ border: `1.5px solid ${cual === v ? "var(--brand)" : "var(--border)"}`, background: cual === v ? "var(--brand-soft)" : "#fff", color: cual === v ? "var(--brand)" : "var(--ink-soft)",
                borderRadius: 8, padding: "5px 10px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "var(--font)", textAlign: "left" }}>
              {cual === v ? "✓ " : ""}{rotulo}: <b>{mostrar(c.campo, valor)}</b>
            </button>
          );
          return (
            <div key={c.campo} className="choque" style={{ marginTop: 6, background: "var(--warning-soft)", border: "1px solid var(--warning-border)", borderRadius: 8, padding: "7px 9px" }}>
              <div style={{ fontSize: 12, color: "var(--warning)", marginBottom: 5 }}>El {NOMBRE[c.campo]} no coincide: ¿cuál queda?</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {opcion("foreman", "El de FOREMAN", c.foreman)}
                {opcion("excel", "El del Excel", c.excel)}
              </div>
            </div>
          );
        })}
      </div>
      <div className="cuanto-mueve" style={{ flex: "0 0 auto", minWidth: 86, textAlign: "right", fontSize: 12.5, fontWeight: 700, fontVariantNumeric: "tabular-nums",
        color: entraAlgo(f, e) ? "var(--ink)" : "var(--muted)", textDecoration: entraAlgo(f, e) ? "none" : "line-through" }}>
        {(() => { const m = efectoDeLaFila(f, entraAlgo(f, e) ? e : { si: true, campos: Object.fromEntries((f.campos || []).map(c => [c.campo, "excel"])) }, trae); return m ? signo(m) : ""; })()}
      </div>
    </div>
  );
}
