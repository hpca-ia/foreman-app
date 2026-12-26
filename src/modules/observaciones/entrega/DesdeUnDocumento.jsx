import { useCallback, useEffect, useRef, useState, lazy, Suspense } from "react";
import { ChevronDown, ChevronRight, FileText, Plus, X } from "lucide-react";
import { colors } from "../../../theme/colors";
import { FOTO_ENTERA } from "./fotoEntera";
import Button from "../../../components/ui/Button";
import NovaMark from "../../../components/NovaMark";
import { abrirArchivo, enlacesArchivos } from "../../../lib/archivos";
import {
  SIN_520, etiquetasDe, documentoDice, paginasDicen, hayQueComparar, resumenDelBorrador, fraseDelBorrador, fraseDeRepetidos, FILTROS, pasaElFiltro,
  porLugar, deDondeSalio, estabaRepetido, pasarDice,
} from "./reglasDeDocumentos";
import { faltanSusFotos, fraseDeLasFotos, fotosDice } from "./reglasDeFotos";
import {
  cargarDeLaLista, subirDocumento, quitarDocumento, leerDocumento, compararLoLeido, cambiarLeido, separarLeido, pasarALaLista, descartarBorrador, quitarFotoDelBorrador,
} from "./datosDeDocumentos";
import { traerFotosDelDocumento } from "./datosDeFotos";

const PaginaDelDocumento = lazy(() => import("./PaginaDelDocumento"));

// EL PUNCH LIST DESDE UN DOCUMENTO, CON NOVA (Hernán, 22/12/2026: «me gustaría
// subir documentos, que NOVA los organice y de ahí fechas y acuerdos las
// organizo manualmente… es para no ingresar todo de manera manual»).
//
// Tres pasos, en un solo lugar:
//
//   1. SUBIR los documentos —el del cliente, el de la oficina—: PDF o fotos.
//      Quedan en los archivos del proyecto.
//   2. LEER CON NOVA: separa cada observación, le pone el lugar que diga el
//      documento y anota de qué página salió. Si una está en los dos
//      documentos, queda una sola vez, y se avisa. Después trae LAS FOTOS del
//      documento a cada punto —todas las que tenga— («no se importaron las
//      fotografías…», 22/12/2026): se ven en el borrador y se puede sacar la
//      que no sea. A un documento leído antes, «Traer las fotos».
//   3. REVISAR el borrador y PASARLO a la lista. Hasta ahí no hay ningún
//      punto nuevo y el cliente no ve nada.
//
// Es UNA sola lista: no se separa de quién es cada punto («los dos listados se
// pueden unir, no es necesario que los dividas»).
//
// EL BORRADOR SE GUARDA SOLO: cada corrección va a la base al salir del
// casillero, y «Seguir después» no pierde nada. Mientras esté cerrado, una
// línea avisa que hay un borrador sin pasar.
//
// NOVA no pone fechas, horarios, responsables ni comentarios: eso se completa
// a mano, en la matriz o en la ficha de cada punto.

const chico = { fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 };
const rotulo = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };
const enlace = { background: "none", border: "none", padding: 0, color: colors.brand, fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font };
const casillero = { border: `1px solid ${colors.border}`, borderRadius: 8, padding: "7px 9px", fontSize: 13, fontFamily: colors.font, color: colors.ink, width: "100%", boxSizing: "border-box", background: "#fff" };
const ficha = puesta => ({
  border: `1px solid ${puesta ? colors.brand : colors.border}`, background: puesta ? colors.brand : "#fff", color: puesta ? "#fff" : colors.inkSoft,
  borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap",
});
const sello = { display: "inline-block", fontSize: 10.5, fontWeight: 700, color: colors.brand, background: colors.brandSoft, border: "none", borderRadius: 5, padding: "2px 7px", fontFamily: colors.font, whiteSpace: "nowrap" };

/** Un punto del borrador, abierto para corregirlo. Se guarda al salir de cada casillero, al dejar de escribir un momento y también si se cierra con algo escrito. */
function Corrigiendo({ fila, onGuardar, onListo }) {
  const [titulo, setTitulo] = useState(fila.titulo || "");
  const [ubicacion, setUbicacion] = useState(fila.ubicacion || "");
  const [detalle, setDetalle] = useState(fila.detalle || "");
  // Lo último guardado y lo que hay escrito ahora: con eso se sabe qué cambió.
  const estado = useRef({ guardado: { titulo: fila.titulo || "", ubicacion: fila.ubicacion || "", detalle: fila.detalle || "" } });
  estado.current.actual = { titulo, ubicacion, detalle };
  estado.current.onGuardar = onGuardar;
  const guardar = useCallback(() => {
    const { guardado, actual, onGuardar: avisar } = estado.current;
    const cambios = {};
    for (const campo of ["titulo", "ubicacion", "detalle"]) {
      if (actual[campo].trim() !== guardado[campo].trim()) cambios[campo] = actual[campo];
    }
    // Sin texto no se guarda: queda el que tenía.
    if ("titulo" in cambios && !cambios.titulo.trim()) delete cambios.titulo;
    if (!Object.keys(cambios).length) return;
    estado.current.guardado = { ...guardado, ...cambios };
    avisar(cambios);
  }, []);
  // Al dejar de escribir un momento también se guarda, sin esperar a salir del casillero.
  useEffect(() => {
    const pausa = setTimeout(guardar, 1500);
    return () => clearTimeout(pausa);
  }, [titulo, ubicacion, detalle, guardar]);
  // Cerrar guarda: si se sale con algo a medio escribir, no se pierde.
  useEffect(() => guardar, [guardar]);
  return (
    <div style={{ display: "grid", gap: 6, flex: 1, minWidth: 0 }}>
      <input autoFocus value={titulo} onChange={e => setTitulo(e.target.value)} onBlur={guardar} maxLength={500} placeholder="¿Qué falta?" aria-label="Qué falta" style={casillero} />
      <input value={ubicacion} onChange={e => setUbicacion(e.target.value)} onBlur={guardar} maxLength={200} placeholder="¿Dónde? Como dice el documento" aria-label="Dónde" style={casillero} />
      <textarea value={detalle} onChange={e => setDetalle(e.target.value)} onBlur={guardar} maxLength={4000} rows={2} placeholder="Detalle (si hace falta)" aria-label="Detalle" style={{ ...casillero, resize: "vertical" }} />
      <div><button onClick={onListo} style={enlace}>Listo</button></div>
    </div>
  );
}

/**
 * @param recorrido    la lista de entrega: { id, lead_id, fecha, cerrada_at }
 * @param abierto      si se ve entero; cerrado, solo avisa que hay algo sin pasar
 * @param puedeAnotar  anota puntos en este proyecto: sube documentos, los lee y los pasa a la lista
 * @param onPasaron    los puntos ya están en la lista: hay que volver a cargarla
 * @param onDocumentos cambió la lista de documentos
 * @param onCompletar  ir a la matriz, donde se completan la fecha, el horario, quién lo arregla y el comentario
 * @param onFotos      llegaron fotos a puntos que ya están en la lista: hay que volver a cargarla
 */
export default function DesdeUnDocumento({ recorrido, quien = null, abierto = false, puedeAnotar = false, cerrada = false, onAbrir, onCerrar, onPasaron, onDocumentos, onCompletar, onFotos }) {
  const [datos, setDatos] = useState(null);          // { documentos, leidos }, o null mientras carga
  const [sinTablas, setSinTablas] = useState(false);
  const [aviso, setAviso] = useState("");
  const [haciendo, setHaciendo] = useState("");      // lo que se está haciendo: subiendo, leyendo, comparando
  const [paso, setPaso] = useState([]);              // lo que pasó en la última vuelta
  const [pasaron, setPasaron] = useState(0);         // cuántos puntos se acaban de pasar a la lista
  const [conFotos, setConFotos] = useState(false);   // …y si alguno llevaba una foto del documento
  const [filtro, setFiltro] = useState("todos");
  const [plegados, setPlegados] = useState({});
  const [corrigiendo, setCorrigiendo] = useState(null);
  const [descartando, setDescartando] = useState(false);
  const [viendo, setViendo] = useState(null);
  const [enlaces, setEnlaces] = useState({});        // { [ruta]: dirección } de las fotos del borrador
  const archivosRef = useRef(null);
  const enMano = useRef({});                         // los archivos recién subidos: se leen sin volver a bajarlos
  const vivo = useRef(true);
  const sigue = useRef(true);
  const lista = recorrido?.id;

  const recargar = useCallback(async () => {
    const r = await cargarDeLaLista(lista);
    if (!vivo.current) return null;
    if (r.error) { setAviso(r.error); return null; }
    setSinTablas(!!r.sinTablas);
    setDatos({ documentos: r.documentos, leidos: r.leidos });
    return r;
  }, [lista]);
  useEffect(() => {
    vivo.current = true; sigue.current = true;
    setDatos(null); setAviso(""); setPaso([]); setHaciendo(""); setCorrigiendo(null); setDescartando(false);
    recargar();
    // Al salir de la lista se para la lectura: lo ya guardado queda.
    return () => { vivo.current = false; };
  }, [recargar]);

  const documentos = datos?.documentos || [];
  const leidos = datos?.leidos || [];
  // Las fotos del borrador se muestran por un enlace que dura un rato: se piden solo las que faltan.
  const rutas = leidos.flatMap(f => (Array.isArray(f.fotos) ? f.fotos : []).map(x => x?.ruta).filter(Boolean)).join("|");
  useEffect(() => {
    const faltan = rutas ? rutas.split("|").filter(r => !enlaces[r]) : [];
    if (!faltan.length) return undefined;
    let sigo = true;
    enlacesArchivos(faltan).then(dir => {
      if (sigo) setEnlaces(e => ({ ...e, ...Object.fromEntries(faltan.map((r, i) => [r, dir[i]]).filter(x => x[1])) }));
    }, () => {});
    return () => { sigo = false; };
    // Solo cuando cambian las fotos del borrador: `enlaces` se lee, no se escucha.
    // eslint-disable-next-line
  }, [rutas]);
  const sinFotos = documentos.filter(faltanSusFotos);
  const etiquetas = etiquetasDe(documentos);
  const sinLeer = documentos.filter(d => !d.leido_at);
  const resumen = resumenDelBorrador(leidos, documentos);
  const ocupado = !!haciendo;

  async function subir(archivos) {
    if (!archivos.length || ocupado) return;
    setAviso(""); setPaso([]); setPasaron(0);
    const fallas = [];
    let n = 0;
    for (const archivo of archivos) {
      n += 1;
      setHaciendo(`Subiendo «${archivo.name}»${archivos.length > 1 ? ` (${n} de ${archivos.length})` : ""}…`);
      const r = await subirDocumento({ recorrido, archivo, quien, orden: n });
      if (r.error) fallas.push(r.error); else enMano.current[r.documento.id] = archivo;
      if (!vivo.current) return;
    }
    setHaciendo("");
    if (fallas.length) setAviso(fallas.join(" "));
    await recargar();
    onDocumentos?.();
  }

  async function quitar(documento) {
    if (ocupado) return;
    setAviso(""); setHaciendo(`Quitando «${documento.nombre}»…`);
    const r = await quitarDocumento(documento, quien);
    if (!vivo.current) return;
    setHaciendo("");
    if (r.error) setAviso(r.error);
    delete enMano.current[documento.id];
    await recargar();
    onDocumentos?.();
  }

  // Lo leído de más de un documento se compara, para que un punto que está en los dos quede una sola vez.
  async function comparar(dichos = []) {
    const fresco = await recargar();
    if (!fresco || !fresco.leidos.some(f => !f.comparado)) return dichos;
    if (hayQueComparar(fresco.leidos)) setHaciendo("NOVA está comparando los documentos, para no repetir lo que está en más de uno…");
    const r = await compararLoLeido(lista, { filas: fresco.leidos, etiquetas: etiquetasDe(fresco.documentos), quien });
    if (r.error) dichos.push(`${r.error} Puede haber puntos repetidos: tocá «Comparar ahora».`);
    return dichos;
  }

  async function leer() {
    if (ocupado || !sinLeer.length) return;
    sigue.current = true;
    setAviso(""); setPaso([]); setPasaron(0);
    const dichos = [];
    for (const documento of sinLeer) {
      const como = etiquetas[documento.id] || "el documento";
      setHaciendo(`NOVA está leyendo ${como}…`);
      const r = await leerDocumento(documento, {
        archivo: enMano.current[documento.id] || null, quien, seguir: () => vivo.current && sigue.current,
        onPaso: t => { if (vivo.current) setHaciendo(`NOVA está leyendo ${como}: ${t}…`); },
      });
      if (!vivo.current) return;
      if (r.parado) { dichos.push(`Se paró la lectura de ${como}: de ese documento no se guardó nada.`); break; }
      if (r.error) { setAviso(r.error); break; }
      const noLeidas = r.sinLeer?.length ? ` No se pudo leer ${paginasDicen(r.sinLeer)}: hay que mirarla a mano.` : "";
      if (r.vacio) { dichos.push(`NOVA no encontró observaciones en ${como} («${documento.nombre}»). Quedó sin leer: se puede quitar, o probar de nuevo.${noLeidas}`); continue; }
      dichos.push(`${como}: ${r.guardados === 1 ? "1 observación" : `${r.guardados} observaciones`}.${noLeidas}`);
      // Y sus fotos. Si esto falla, lo leído queda: las fotos se traen después, con «Traer las fotos».
      const f = await fotosDe(documento, como);
      if (!vivo.current) return;
      if (f.corta) { dichos.push(f.dice); break; }
      dichos.push(f.dice);
    }
    await comparar(dichos);
    if (!vivo.current) return;
    setHaciendo(""); setPaso(dichos);
    await recargar();
    onDocumentos?.();
  }

  // Las fotos de UN documento, a cada punto. Devuelve qué decir, y si hay que cortar ahí.
  async function fotosDe(documento, como) {
    setHaciendo(`NOVA está buscando las fotos de ${como}…`);
    const r = await traerFotosDelDocumento(documento, {
      archivo: enMano.current[documento.id] || null, quien, seguir: () => vivo.current && sigue.current,
      onPaso: t => { if (vivo.current) setHaciendo(`NOVA está buscando las fotos de ${como}: ${t}…`); },
    });
    if (r.parado) return { corta: true, dice: `Se paró la búsqueda de fotos de ${como}${r.fotos ? `: ya quedaron ${fotosDice(r.fotos)}` : ""}. Para seguir, tocá «Traer las fotos».` };
    if (r.error) return { corta: /sesión venció/i.test(r.error), dice: `Las fotos de ${como} no se trajeron: ${r.error} Se traen con «Traer las fotos», en el renglón del documento.` };
    return { dice: `${como}: ${fraseDeLasFotos(r)}`, fotos: r.fotos };
  }

  // «Traer las fotos» de un documento ya leído: también a los puntos que ya están en la lista.
  async function traerFotos(documento) {
    if (ocupado) return;
    sigue.current = true;
    setAviso(""); setPaso([]); setPasaron(0);
    const f = await fotosDe(documento, etiquetas[documento.id] || "el documento");
    if (!vivo.current) return;
    setHaciendo(""); setPaso([f.dice]);
    await recargar();
    onDocumentos?.();
    if (f.fotos) await onFotos?.();
  }

  async function quitarFoto(fila, ruta) {
    setDatos(d => (d ? { ...d, leidos: d.leidos.map(x => (x.id === fila.id ? { ...x, fotos: (x.fotos || []).filter(y => y.ruta !== ruta) } : x)) } : d));
    const r = await quitarFotoDelBorrador(fila.id, ruta, quien);
    if (!vivo.current) return;
    if (r.error) { setAviso(r.error); await recargar(); }
  }

  async function compararAhora() {
    if (ocupado) return;
    setAviso(""); setHaciendo("NOVA está comparando los documentos…");
    const dichos = await comparar([]);
    if (!vivo.current) return;
    setHaciendo(""); setPaso(dichos);
    await recargar();
  }

  // Un cambio en un punto del borrador: se ve enseguida y va a la base. Si la base no lo toma, se dice y se vuelve a lo que hay.
  async function cambiar(fila, cambios) {
    setDatos(d => (d ? { ...d, leidos: d.leidos.map(x => (x.id === fila.id ? { ...x, ...cambios, ...(cambios.revisado || "titulo" in cambios || "ubicacion" in cambios || "detalle" in cambios ? { dudoso: false, duda: null } : {}) } : x)) } : d));
    const r = await cambiarLeido(fila.id, cambios, quien);
    if (!vivo.current) return;
    if (r.error) { setAviso(r.error); await recargar(); }
  }

  async function hacer(dice, fn, despues) {
    if (ocupado) return;
    setAviso(""); setHaciendo(dice);
    const r = await fn();
    if (!vivo.current) return;
    setHaciendo("");
    if (r.error) { setAviso(r.error); await recargar(); return; }
    await despues?.(r);
  }

  const ver = (documentoId, pagina) => {
    const documento = documentos.find(d => String(d.id) === String(documentoId));
    if (documento) setViendo({ documento, pagina: pagina || 1, etiqueta: etiquetas[documento.id] || "" });
  };

  if (sinTablas) {
    return abierto ? <div role="alert" style={{ ...chico, color: colors.danger, marginBottom: 10 }}>{SIN_520} <button onClick={onCerrar} style={enlace}>Cerrar</button></div> : null;
  }

  // CERRADO: si quedó algo sin pasar, se avisa, con cómo seguir.
  if (!abierto) {
    // Lo que se quitó a mano sigue en el borrador, pero no insiste: se avisa solo por lo que falta hacer.
    const faltanFotos = puedeAnotar && !cerrada ? sinFotos.length : 0;
    if (!datos || (!resumen.marcados && !sinLeer.length && !haciendo && !faltanFotos)) return null;
    return (
      <div className="borrador-de-nova" style={{ display: "flex", alignItems: "center", gap: "4px 8px", flexWrap: "wrap", ...chico, background: colors.brandSoft, borderRadius: colors.radiusMd, padding: "7px 10px", marginBottom: 10 }}>
        <NovaMark size={15} />
        <span>
          {haciendo || (resumen.marcados
            ? `NOVA leyó ${resumen.marcados === 1 ? "1 punto" : `${resumen.marcados} puntos`} de ${resumen.documentos === 1 ? "un documento" : `${resumen.documentos} documentos`} que todavía ${resumen.marcados === 1 ? "no pasó" : "no pasaron"} a la lista.`
            : sinLeer.length ? `Hay ${sinLeer.length === 1 ? "un documento subido" : `${sinLeer.length} documentos subidos`} sin leer.`
              : `${sinFotos.length === 1 ? "Hay un documento leído" : `Hay ${sinFotos.length} documentos leídos`} del que todavía no se trajeron las fotos.`)}
        </span>
        <button onClick={onAbrir} style={enlace}>{resumen.marcados ? "Revisarlos" : sinLeer.length ? "Seguir" : "Traer las fotos"}</button>
      </div>
    );
  }

  const aLaVista = leidos.filter(f => pasaElFiltro(f, filtro));
  const grupos = porLugar(aLaVista);

  return (
    <div className="desde-un-documento" style={{ background: colors.surface, border: `1px solid ${colors.brand}`, borderRadius: colors.radiusMd, padding: 13, marginBottom: 12, fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <NovaMark size={16} />
        <span style={{ ...rotulo, color: colors.brand, flex: 1 }}>DESDE UN DOCUMENTO</span>
        <button onClick={onCerrar} aria-label="Cerrar" title="Seguir después: no se pierde nada" style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 2 }}><X size={15} /></button>
      </div>

      {!datos ? <div style={chico}>Cargando…</div> : (
        <>
          {/* 1. LOS DOCUMENTOS */}
          {documentos.map(d => (
            <div key={d.id} className="documento-de-la-lista" style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderTop: `1px solid ${colors.neutralSoft}`, flexWrap: "wrap" }}>
              <span style={sello}>{etiquetas[d.id]}</span>
              <button onClick={() => abrirArchivo(d.archivo?.storage_path, { nombre: d.nombre })} title="Abrir el documento"
                style={{ ...enlace, color: colors.ink, fontSize: 12.5, textAlign: "left", overflowWrap: "anywhere", flex: "1 1 160px", minWidth: 0 }}>
                <FileText size={12} style={{ verticalAlign: "-1px", marginRight: 4 }} />{d.nombre}
              </button>
              <span style={{ fontSize: 11, color: d.leido_at ? colors.muted : colors.warning }}>{documentoDice(d, leidos)}</span>
              {!d.leido_at && puedeAnotar && !ocupado && <button onClick={() => quitar(d)} style={{ ...enlace, color: colors.danger, fontWeight: 500 }}>quitar</button>}
              {faltanSusFotos(d) && puedeAnotar && !cerrada && !ocupado && <button className="traer-las-fotos" onClick={() => traerFotos(d)} title="Trae a cada punto las fotos que este documento tiene al lado de su observación" style={enlace}>Traer las fotos</button>}
            </div>
          ))}

          {puedeAnotar && !cerrada && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
              <Button variant="outline" size="sm" disabled={ocupado} onClick={() => archivosRef.current?.click()}>
                <Plus size={12} /> {documentos.length ? "Agregar otro documento" : "Elegir el documento"}
              </Button>
              {sinLeer.length > 0 && (
                <Button variant="primary" size="sm" disabled={ocupado} onClick={leer}>
                  Leer con NOVA{sinLeer.length > 1 ? ` los ${sinLeer.length}` : ""}
                </Button>
              )}
              <input ref={archivosRef} type="file" accept="application/pdf,image/*" multiple style={{ display: "none" }}
                onChange={ev => { const elegidos = [...(ev.target.files || [])]; ev.target.value = ""; subir(elegidos); }} />
            </div>
          )}
          {cerrada && <div style={{ ...chico, margin: "8px 0" }}>La lista está cerrada: para sumarle documentos o puntos, hay que volver a abrirla.</div>}

          {haciendo && (
            <div className="nova-leyendo" role="status" style={{ ...chico, color: colors.brand, background: colors.brandSoft, borderRadius: 8, padding: "7px 10px", marginBottom: 8, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: 1, minWidth: 160 }}>{haciendo}</span>
              {/^NOVA está (leyendo|buscando)/.test(haciendo) && <button onClick={() => { sigue.current = false; }} style={enlace}>Parar</button>}
            </div>
          )}
          {aviso && <div role="alert" style={{ ...chico, color: colors.danger, marginBottom: 8 }}>{aviso}</div>}
          {paso.length > 0 && (
            <div className="lo-que-paso" style={{ ...chico, background: colors.bg, borderRadius: 8, padding: "7px 10px", marginBottom: 8 }}>
              {paso.map((t, i) => <div key={i}>{t}</div>)}
            </div>
          )}
          {/* Recién pasados: lo que sigue es completar a mano la fecha, el horario, quién lo arregla y el comentario. */}
          {pasaron > 0 && (
            <div className="ya-pasaron" style={{ ...chico, color: colors.success, background: colors.successSoft, borderRadius: 8, padding: "8px 10px", marginBottom: 8, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: 1, minWidth: 180 }}>
                {pasaron === 1 ? "Pasó 1 punto" : `Pasaron ${pasaron} puntos`} al punch list{conFotos ? ", con sus fotos" : ""}. Falta completar a mano la fecha, el horario, quién lo arregla y el comentario.
              </span>
              {onCompletar && <Button variant="primary" size="sm" onClick={onCompletar}>Ir a la matriz</Button>}
            </div>
          )}

          {!documentos.length && (
            <div style={{ ...chico, marginBottom: 4 }}>
              Subí el documento con las observaciones —el del cliente, el tuyo, o los dos—: <strong>PDF o fotos</strong>. NOVA separa cada
              observación, le pone el lugar que diga el documento, anota de qué página salió y trae sus fotos.
            </div>
          )}
          {documentos.length > 0 && !leidos.length && (
            <div style={{ ...chico, color: colors.muted }}>
              Todos entran a una sola lista, sin separar de quién es cada punto. Si una observación está en más de un documento, queda una sola vez, y se avisa.
              NOVA no inventa fechas, horarios, responsables ni comentarios. Los documentos quedan en los archivos del proyecto.
            </div>
          )}

          {/* 2. EL BORRADOR */}
          {leidos.length > 0 && (
            <div className="borrador" style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${colors.border}` }}>
              <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 4 }}>
                <span style={{ ...sello, background: colors.warningSoft, color: colors.warning }}>BORRADOR · SE GUARDA SOLO</span>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>{fraseDelBorrador(resumen)}</span>
              </div>
              {fraseDeRepetidos(resumen) && <div style={chico}>{fraseDeRepetidos(resumen)}</div>}
              {hayQueComparar(leidos) && !ocupado && (
                <div className="sin-comparar" style={{ ...chico, color: colors.warning, marginTop: 4 }}>
                  Los documentos todavía no se compararon entre sí: puede haber puntos repetidos.{" "}
                  {puedeAnotar && <button onClick={compararAhora} style={enlace}>Comparar ahora</button>}
                </div>
              )}

              <div style={{ display: "flex", gap: 5, flexWrap: "wrap", margin: "8px 0" }}>
                {FILTROS.filter(f => f.id === "todos" || resumen.porFiltro[f.id] > 0).map(f => (
                  <button key={f.id} onClick={() => setFiltro(f.id)} aria-pressed={filtro === f.id} style={ficha(filtro === f.id)}>
                    {f.dice} <span style={{ opacity: 0.75, fontWeight: 400 }}>{resumen.porFiltro[f.id]}</span>
                  </button>
                ))}
              </div>

              {grupos.map(g => {
                const plegado = !!plegados[g.clave];
                return (
                  <div key={g.clave || "sin-lugar"} className="lugar-del-borrador" style={{ marginBottom: 6 }}>
                    <button onClick={() => setPlegados(p => ({ ...p, [g.clave]: !plegado }))} aria-expanded={!plegado}
                      style={{ display: "flex", alignItems: "center", gap: 5, width: "100%", background: colors.bg, border: "none", borderRadius: 7, padding: "5px 8px", cursor: "pointer", fontFamily: colors.font, textAlign: "left" }}>
                      {plegado ? <ChevronRight size={12} color={colors.muted} /> : <ChevronDown size={12} color={colors.muted} />}
                      <span style={{ ...rotulo, color: g.clave ? colors.inkSoft : colors.warning, flex: 1, textTransform: "uppercase" }}>{g.lugar || "Sin lugar en el documento"}</span>
                      <span style={{ fontSize: 11, color: colors.muted }}>{g.filas.length}</span>
                    </button>
                    {!plegado && g.filas.map(f => {
                      const va = f.incluido !== false;
                      const fuentes = deDondeSalio(f.fuentes, etiquetas);
                      return (
                        <div key={f.id} data-leido={f.id} style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "7px 4px", borderBottom: `1px solid ${colors.neutralSoft}` }}>
                          <input type="checkbox" checked={va} disabled={!puedeAnotar} onChange={() => cambiar(f, { incluido: !va })}
                            aria-label={va ? "Pasa a la lista" : "No pasa a la lista"} style={{ marginTop: 3, flexShrink: 0 }} />
                          {corrigiendo === f.id ? (
                            <Corrigiendo fila={f} onGuardar={cambios => cambiar(f, cambios)} onListo={() => setCorrigiendo(null)} />
                          ) : (
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: 13, color: va ? colors.ink : colors.muted, textDecoration: va ? "none" : "line-through", overflowWrap: "anywhere", lineHeight: 1.4 }}>{f.titulo}</div>
                              {f.detalle && <div style={{ fontSize: 11.5, color: colors.inkSoft, whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: 1 }}>{f.detalle}</div>}
                              {(f.fotos || []).length > 0 && (
                                <div className="fotos-del-borrador" style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 5 }}>
                                  {f.fotos.map(x => (
                                    <div key={x.ruta} style={{ position: "relative" }} title={x.aproximada ? "Salió de una página escaneada: el recorte es aproximado" : `De la página ${x.pagina}`}>
                                      {enlaces[x.ruta]
                                        ? <img src={enlaces[x.ruta]} alt={`Foto de la página ${x.pagina}`} onClick={() => abrirArchivo(x.ruta, { nombre: `Foto de la página ${x.pagina}.jpg` })}
                                            style={{ width: 74, height: 58, ...FOTO_ENTERA, borderRadius: 6, border: `1px solid ${x.aproximada ? colors.warning : colors.border}`, display: "block", cursor: "zoom-in" }} />
                                        : <div style={{ width: 74, height: 58, borderRadius: 6, background: colors.neutralSoft }} />}
                                      {puedeAnotar && (
                                        <button onClick={() => quitarFoto(f, x.ruta)} aria-label="Sacar esta foto del punto" title="No es de este punto: sacarla"
                                          style={{ position: "absolute", top: 2, right: 2, background: "rgba(17,24,39,0.7)", border: "none", borderRadius: 5, color: "#fff", cursor: "pointer", display: "flex", padding: 2 }}>
                                          <X size={10} />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {/* En un iPad no hay cartelito al pasar el dedo: se dice. */}
                              {(f.fotos || []).some(x => x.aproximada) && (
                                <div className="recorte-aproximado" style={{ fontSize: 11, color: colors.warning, marginTop: 3 }}>El recorte es aproximado: salió de una página escaneada. Tocá la foto para mirarla.</div>
                              )}
                              <div style={{ display: "flex", gap: "3px 6px", flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
                                {fuentes.map((x, i) => (
                                  <button key={i} onClick={() => ver(x.documentoId, x.pagina)} title="Abrir esa página del documento" style={{ ...sello, cursor: "pointer" }}>{x.dice}</button>
                                ))}
                                {puedeAnotar && (
                                  <span style={{ fontSize: 11.5, color: colors.muted }}>
                                    <button onClick={() => setCorrigiendo(f.id)} style={{ ...enlace, fontWeight: 500 }}>corregir</button>
                                    {" · "}
                                    <button onClick={() => cambiar(f, { incluido: !va })} style={{ ...enlace, fontWeight: 500, color: va ? colors.inkSoft : colors.brand }}>{va ? "quitar" : "volver a poner"}</button>
                                  </span>
                                )}
                              </div>
                              {estabaRepetido(f) && (
                                <div className="estaba-repetido" style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 3 }}>
                                  Estaba en {fuentes.length === 2 ? "los dos documentos" : "más de un documento"}: quedó una sola vez
                                  {puedeAnotar && <> · <button disabled={ocupado} onClick={() => hacer("Separando…", () => separarLeido(f.id, quien), recargar)} style={{ ...enlace, fontWeight: 500 }}>separar</button></>}
                                </div>
                              )}
                              {f.dudoso && (
                                <div className="para-revisar" style={{ fontSize: 11.5, color: colors.warning, marginTop: 3 }}>
                                  NOVA no está segura de haberlo leído bien{f.duda ? ` (${f.duda})` : ""}{fuentes[0]?.pagina ? `: mirá la página ${fuentes[0].pagina}.` : "."}
                                  {puedeAnotar && <> <button onClick={() => cambiar(f, { revisado: true })} style={{ ...enlace, fontWeight: 500 }}>Está bien</button></>}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
              {!aLaVista.length && <div style={{ ...chico, color: colors.muted, padding: "6px 0" }}>Ninguno con ese filtro.</div>}

              {puedeAnotar && (
                <div style={{ marginTop: 10 }}>
                  {descartando ? (
                    <div className="descartar-el-borrador" style={{ ...chico, background: colors.dangerSoft, borderRadius: 8, padding: "8px 10px", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <span style={{ flex: 1, minWidth: 180 }}>¿Descartar {leidos.length === 1 ? "el punto" : `los ${leidos.length} puntos`} del borrador? No se recuperan, ni sus fotos: habría que leer los documentos de nuevo. Lo que ya está en la lista no se toca.</span>
                      <Button variant="danger" size="sm" disabled={ocupado} onClick={() => hacer("Descartando…", () => descartarBorrador(lista, quien, leidos), async () => { setDescartando(false); await recargar(); onDocumentos?.(); })}>Sí, descartar</Button>
                      <Button variant="secondary" size="sm" onClick={() => setDescartando(false)}>No</Button>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                      <Button variant="primary" size="sm" disabled={ocupado || cerrada || !resumen.marcados}
                        onClick={() => hacer("Pasando los puntos a la lista…", () => { setConFotos(leidos.some(l => l.incluido && (l.fotos || []).length > 0)); return pasarALaLista(lista, quien); }, async r => {
                          setPaso([]); setPasaron(r.pasados);
                          setFiltro("todos");
                          await recargar();
                          await onPasaron?.();
                        })}>
                        {resumen.marcados ? pasarDice(resumen.marcados) : "No hay ninguno marcado"}
                      </Button>
                      <Button variant="secondary" size="sm" onClick={onCerrar}>Seguir después</Button>
                      <button disabled={ocupado} onClick={() => setDescartando(true)} style={{ ...enlace, color: colors.muted, fontWeight: 500, marginLeft: "auto" }}>Descartar el borrador</button>
                    </div>
                  )}
                  <div style={{ ...chico, color: colors.muted, marginTop: 6 }}>Hasta que los pases, no están en la lista y el cliente no ve nada.</div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {viendo && (
        <Suspense fallback={null}>
          <PaginaDelDocumento documento={viendo.documento} pagina={viendo.pagina} etiqueta={viendo.etiqueta} onCerrar={() => setViendo(null)} />
        </Suspense>
      )}
    </div>
  );
}
