import { useState, useEffect, useRef } from "react";
import { ThumbsUp, Mail, MessageCircle, Check, AlertTriangle, Paperclip, X, Send, FileText, CalendarClock } from "lucide-react";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import { pedirAprobacion, avisarDelPedido, enlaceDelClienteDe, enviarParaAprobar, whatsappDeForeman, pedidosDelPunto } from "./proyecto";
import { involucradosDe, agregarALaFicha } from "./involucrados";
import { personaDeLaFicha } from "../controlObra/directorioDelProyecto.js";
import { aQuienAvisar, mensajeDelPedido, enlaceDeWhatsApp, paraWhatsApp, PLAZOS, plazoDe, queSePide, archivosDelPedido } from "./aprobaciones.js";
import { hoyISO, sumarDias } from "./pipeline";
import { cuantosDice, porQueNoEntra, pesoLegible } from "./archivosDelCliente.js";
import EnlaceDelCliente from "../observaciones/EnlaceDelCliente";

// PEDIRLE AL CLIENTE QUE APRUEBE UN PUNTO, Y AVISARLE.
//
// Hernán, 17/11/2026: «cada vez que se solicite una aprobación FOREMAN manda
// un mensaje al cliente, por WhatsApp y correo». El botón pedía la aprobación
// y nada más: quedaba esperando en un enlace que el cliente no sabía que tenía
// que abrir.
//
// Ahora pedir es una ventana corta: dice qué va a ver —sus archivos—, a quién
// se le avisa, y pide y avisa de una vez. EL CORREO SALE SOLO. POR WHATSAPP el
// número de FOREMAN todavía no está configurado, así que se arma el mensaje
// con su enlace y se abre el WhatsApp de quien lo pide, para que toque enviar.
//
// RES BG no tenía cargado ni el correo ni el teléfono del cliente —la pestaña
// «Gente» estaba vacía, y de los 21 clientes de la base ninguno tiene correo—.
// Por eso, si no hay a quién avisarle, se lo carga acá mismo y queda en «Gente».
//
// También sirve para avisarle de nuevo de un pedido que sigue esperando.
//
// Y PARA ENVIAR ALGO NUEVO, DE UNA VEZ (modo «enviar»). Hernán, 18/11/2026,
// con todo publicado: «¿desde dónde envío presupuestos, planos, documentos
// para aprobar?». Había que agregar el punto, mostrárselo, subirle el archivo
// y pedirle la aprobación, en dos lugares. Desde la pestaña «Aprobaciones» la
// misma ventana pregunta qué tiene que aprobar y qué archivos lleva, y hace
// los cuatro pasos seguidos; el punto queda en el checklist.
//
// Y LA FECHA LÍMITE. El mismo día: «¿hay cómo poner una fecha límite en que el
// cliente debe aprobar?». Se elige acá, de un toque —tres días, una semana,
// dos— o el día que sea; va en el correo, en el WhatsApp y en su enlace. Si no
// se elige, no tiene plazo. Cuando se pasa y no contestó, queda marcada como
// vencida y se avisa en el tablero y en el correo de la mañana.
//
// Y QUÉ ARCHIVO TIENE QUE APROBAR. Hernán, 19/11/2026, con FOGA: «cada vez que
// se sube un archivo se puede pedir aprobación de ese archivo nuevo, el
// anterior ya se aprobó... no lo anterior que ya estaba». El pedido era del
// punto entero, con todos sus archivos. Ahora, si el punto tiene más de uno,
// se tilda cuáles: salen tildados los nuevos —los que no aprobó todavía— y los
// que ya aprobó dicen cuándo. El cliente ve «Lo apruebo» delante de esos, el
// correo nombra esos, y en el registro quedan esos.
//
// Y CON COPIA A QUIEN LO MANDA. Hernán, 9/12/2026, por la liquidación: a veces
// prefería mandar el papel desde su propio correo, para tenerlo ahí. Una
// casilla pone a quien lo pide con copia; lo que el cliente conteste al correo
// ya le llegaba a él. Y `deEntrada` deja abrir esta misma ventana desde otra
// pantalla con todo ya escrito y el archivo ya elegido: así se manda la
// liquidación desde «Presupuesto con órdenes», sin un camino aparte.
//
// Y EL ENLACE SE PRENDE ACÁ MISMO. Las tres obras de Control tenían el enlace
// del cliente apagado (9/12/2026): la ventana decía «prendelo al pie del
// checklist» y no dejaba hacer nada más, y al pie del checklist el control ni
// aparece mientras no haya algo a la vista del cliente. Ahora está acá, el
// mismo de siempre, que dice qué va a ver el cliente; al prenderlo, la ventana
// sigue con lo que ya estaba escrito.

const chico = { ...inputStyle, padding: "5px 8px", fontSize: 12 };
const linea = { display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.ink, cursor: "pointer" };
const boton = fuerte => ({
  display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", fontFamily: colors.font, fontSize: 12, fontWeight: 600,
  border: `1px solid ${fuerte ? colors.ink : colors.border}`, background: fuerte ? colors.ink : "#fff",
  color: fuerte ? "#fff" : colors.inkSoft, borderRadius: 8, padding: "6px 12px",
});
const VACIA = { nombre: "", email: "", telefono: "" };

/**
 * @param item         el punto, como lo ve la lista. En modo «enviar» todavía
 *                     no existe: lo crea la ventana
 * @param modo         "pedir": pedirle la aprobación y avisarle · "avisar":
 *                     ya se le pidió y sigue esperando; solo avisarle ·
 *                     "enviar": algo nuevo —se escribe qué es y se eligen sus
 *                     archivos—, que queda como punto del checklist
 * @param archivos     lo que el cliente tiene para mirar en ese punto
 * @param descripcion  lo escrito para él sobre el punto: queda en el pedido
 * @param etapas       las etapas del tipo del proyecto, para elegir en cuál
 *                     queda lo que se envía; `etapaId` es la del proyecto
 * @param plazo        en modo «avisar», la fecha límite que ya tiene el
 *                     pedido: va en el mensaje. En los otros se elige acá
 * @param onCambio     se llama cuando algo cambió, para volver a leer
 * @param onEnviado    se llama solo cuando el pedido quedó hecho, con
 *                     { titulo, enviadoA }: para que la pantalla que abrió
 *                     la ventana diga qué pasó
 * @param deEntrada    en modo «enviar», lo que ya viene escrito y elegido:
 *                     { encabezado, titulo, palabras, archivos: [File], copia,
 *                     adjuntar }. `copia` deja tildada la copia a quien lo
 *                     manda; `adjuntar` pega los archivos en el correo
 */
export default function PedirAprobacion({ lead, item = null, modo = "pedir", archivos = [], descripcion = "", etapas = [], etapaId = null, plazo = null, users = [], currentUser, onCambio, onCerrar, deEntrada = null, onEnviado = null }) {
  // HASTA CUÁNDO TIENE PARA APROBAR. Vacío es sin fecha límite.
  const [hasta, setHasta] = useState(modo === "avisar" ? String(plazo || "").slice(0, 10) : "");
  const hoy = hoyISO();
  // LO QUE SE ENVÍA, en modo «enviar»: qué es, unas palabras, sus archivos y
  // en qué etapa del checklist queda. `creado` es el punto, una vez que nació.
  const [que, setQue] = useState(deEntrada?.titulo || "");
  const [paraEl, setParaEl] = useState(deEntrada?.palabras || "");
  const [etapa, setEtapa] = useState(etapaId || "");
  const [adjuntos, setAdjuntos] = useState(() => [...(deEntrada?.archivos || [])]);
  const [noEntran, setNoEntran] = useState([]);
  const [encima, setEncima] = useState(false);
  const [creado, setCreado] = useState(null);
  const elegir = useRef(null);
  const punto = creado || item;
  const sumarArchivos = lista => {
    const nuevos = [...(lista || [])];
    setNoEntran(nuevos.map(porQueNoEntra).filter(Boolean));
    setAdjuntos(v => [...v, ...nuevos.filter(f => !porQueNoEntra(f) && !v.some(x => x.name === f.name && x.size === f.size))]);
    setDijo("");
  };
  // QUÉ ARCHIVOS SE LE PIDEN. `historia` es lo que dice el registro del punto:
  // cuáles ya aprobó y cuáles lleva el pedido que sigue esperando.
  const [pide, setPide] = useState(() => new Set(archivos.map(a => Number(a.id))));
  const [historia, setHistoria] = useState({ aprobados: {}, abierto: null });
  const [gente, setGente] = useState(null);
  // ¿EL WHATSAPP DE FOREMAN YA ESTÁ CONFIGURADO EN META? (Hernán, 18/11/2026:
  // «es importante ya integrar WhatsApp».) Si lo está, a quien tenga celular
  // cargado le sale solo, desde el número de FOREMAN, junto con el correo. Si
  // no, queda como antes: el botón que abre el WhatsApp de quien lo pide.
  const [wa, setWa] = useState(false);
  // undefined mientras se lee; null si el enlace del cliente está apagado.
  const [enlace, setEnlace] = useState(undefined);
  const [elegidos, setElegidos] = useState(() => new Set());
  const [otro, setOtro] = useState("");
  const [mensaje, setMensaje] = useState("");
  // CON COPIA A QUIEN LO MANDA, si tiene correo cargado en FOREMAN.
  const miCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(currentUser?.email || "").trim()) ? String(currentUser.email).trim().toLowerCase() : "";
  const [copia, setCopia] = useState(!!deEntrada?.copia);
  // Cargar al cliente acá mismo, si no hay a quién avisarle.
  const [nueva, setNueva] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [dijo, setDijo] = useState("");
  // Lo que pasó: { pedido, enviadoA, noSalio }
  const [hecho, setHecho] = useState(modo === "avisar" ? { pedido: false } : null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const [{ personas }, url, numero, filas] = await Promise.all([involucradosDe(lead.id).catch(() => ({ personas: [] })), enlaceDelClienteDe(lead.id), whatsappDeForeman(),
        item?.id != null && archivos.length > 1 ? pedidosDelPunto(item.id) : []]);
      if (!vivo) return;
      // Tildados, los archivos nuevos: los que ya aprobó quedan a la vista, sin tildar.
      const q = queSePide(archivos, filas);
      setHistoria(q);
      setPide(new Set(q.tildados));
      const lista = aQuienAvisar(personas, users);
      setGente(lista);
      setEnlace(url);
      setWa(numero.configurado);
      // El cliente, ya tildado: es a quien se le pide. Con el WhatsApp de
      // FOREMAN andando, también el que solo tiene celular.
      setElegidos(new Set(lista.filter(p => p.esCliente && (p.email || (numero.configurado && p.whatsapp))).map(p => p.clave)));
      // Sin nadie a quien avisarle, se abre dónde cargarlo, con el contacto del proyecto.
      if (!lista.length) setNueva({ ...VACIA, nombre: String(lead.contacto || "").trim() });
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line
  }, [lead.id]);

  const tildar = clave => setElegidos(v => { const a = new Set(v); a.has(clave) ? a.delete(clave) : a.add(clave); return a; });
  const otros = String(otro || "").split(/[,;\s]+/).map(c => c.trim().toLowerCase()).filter(Boolean);
  // El nombre viene escrito del contacto del proyecto: lo que cuenta como
  // «cargó a alguien» es que le haya puesto un correo o un WhatsApp. Si no,
  // «Pedir sin avisar» tiene que poder pedir igual.
  const conDatos = nueva && (nueva.email.trim() || nueva.telefono.trim());

  // Si se escribió a alguien nuevo, entra a «Gente» y a la lista. @returns la persona, null, o { error }
  async function cargarLaNueva() {
    if (!conDatos) return null;
    if (!nueva.email.trim() && !paraWhatsApp(nueva.telefono)) return { error: "Para avisarle hace falta su correo o su WhatsApp (un celular, con sus diez dígitos)." };
    const r = personaDeLaFicha({ ...nueva, rol: "cliente" }, lead.id);
    if (r.error) return { error: r.error };
    const e = await agregarALaFicha(r.fila);
    if (e) return { error: `No se pudo guardar a ${r.fila.nombre}: ${e}` };
    const p = { clave: r.fila.email || `nueva-${r.fila.nombre}`, nombre: r.fila.nombre, rol: "cliente", email: r.fila.email || "", whatsapp: paraWhatsApp(r.fila.telefono), esCliente: true };
    setGente(g => [p, ...(g || [])]);
    setElegidos(v => new Set([...v, p.clave]));
    setNueva(null);
    return p;
  }

  async function hacer(conAviso) {
    setDijo("");
    if (modo === "enviar" && !hecho && !que.trim()) { setDijo("Escribí qué tiene que aprobar: «Plano de cocina», «Presupuesto rev. 2»…"); return; }
    setOcupado(true);
    try {
      const sumada = await cargarLaNueva();
      if (sumada?.error) { setDijo(sumada.error); return; }
      const todos = sumada ? [sumada, ...(gente || [])] : gente || [];
      const claves = sumada ? new Set([...elegidos, sumada.clave]) : elegidos;
      const correos = [...new Set([...todos.filter(p => claves.has(p.clave) && p.email).map(p => p.email), ...otros])];
      // Por WhatsApp, a los elegidos que tienen celular: solo si el número de FOREMAN ya manda.
      const whatsapps = wa ? todos.filter(p => claves.has(p.clave) && p.whatsapp).map(p => ({ nombre: p.nombre, telefono: p.whatsapp })) : [];
      if (conAviso && !correos.length && !whatsapps.length) {
        setDijo(wa ? "Elegí a quién avisarle, o cargá su correo o su WhatsApp."
          : `Elegí a quién avisarle por correo, o escribí su correo. Si no tenés su correo, tocá «${modo === "enviar" ? "Enviar" : "Pedir"} sin avisar» y escribile por WhatsApp.`);
        return;
      }

      let pedido = false, el = punto, noSubieron = [], aviso = "";
      if (modo === "pedir" && !hecho) {
        if (archivos.length && !losQuePide.length) { setDijo("Tildá qué archivo tiene que aprobar."); return; }
        const e = await pedirAprobacion(item, true, currentUser, { descripcion, hasta: hasta || null, archivos: soloAlgunos ? losQuePide.map(a => a.id) : null });
        // «Quedó pedido, pero…» no frena: el pedido está hecho, y se dice.
        if (e && !/^Quedó pedido/.test(e)) { setDijo(e); return; }
        if (e) aviso = e;
        pedido = true;
      }
      // Lo nuevo: nace el punto, se le muestra, se le suben los archivos y se le pide.
      if (modo === "enviar" && !hecho) {
        const r = await enviarParaAprobar({ lead, titulo: que, descripcion: paraEl, etapaId: etapa || null, archivos: adjuntos, quien: currentUser, hasta: hasta || null });
        if (r.error && !r.item) { setDijo(r.error); return; }
        setCreado(r.item);
        // Quedó el punto, pero sin pedirle nada: no subió el archivo, o falló el pedido.
        if (r.error || r.sinPedir) {
          setHecho({ pedido: false, sinPedir: true, motivo: r.error || "", errores: r.errores || [] });
          await onCambio?.();
          return;
        }
        el = r.item; pedido = true; noSubieron = r.errores || []; aviso = r.aviso || "";
      }
      let enviadoA = [], noSalio = "", porWhatsApp = [], copiaA = "", pegados = [];
      if (conAviso) {
        const r = await avisarDelPedido({ item: el, correos, whatsapps, mensaje, quien: currentUser, copia: copia && !!miCorreo, adjuntar: !!deEntrada?.adjuntar });
        porWhatsApp = r.porWhatsApp || [];
        // Lo de cada WhatsApp se dice en su renglón; acá, lo del correo o lo que frenó todo.
        if (r.error) noSalio = correos.length || !porWhatsApp.length ? r.error : "";
        else { enviadoA = r.enviadoA; noSalio = r.correoError || ""; copiaA = r.copiaA || ""; pegados = r.adjuntos || []; }
      }
      setHecho({ pedido, enviadoA, copiaA, pegados, noSalio, porWhatsApp, sinCorreo: !correos.length, errores: noSubieron, aviso });
      if (pedido) onEnviado?.({ titulo: el?.texto || que, enviadoA });
      await onCambio?.();
    } finally { setOcupado(false); }
  }

  const cargando = gente === null || enlace === undefined;
  const sinEnlace = !cargando && !enlace;
  const conWhatsApp = (gente || []).filter(p => p.whatsapp);
  // A quién ya le escribió FOREMAN: a esos no hace falta escribirles desde el WhatsApp de uno.
  const yaLesLlego = new Set((hecho?.porWhatsApp || []).filter(w => w.ok).map(w => w.telefono));
  const aMano = conWhatsApp.filter(p => !yaLesLlego.has(p.whatsapp));
  const seAvisa = p => !!p.email || (wa && !!p.whatsapp);
  const yaEsta = !!hecho && (modo !== "avisar" || hecho.enviadoA || hecho.noSalio);
  const nombreDeEtapa = id => etapas.find(e => e.id === id)?.nombre || "";
  // LOS ARCHIVOS DE ESTE PEDIDO. Al pedir, los tildados; al avisar de nuevo,
  // los que lleva el pedido que sigue esperando.
  const losQuePide = modo === "avisar" ? archivosDelPedido(archivos, historia.abierto).archivos : archivos.filter(a => pide.has(Number(a.id)));
  const soloAlgunos = losQuePide.length > 0 && losQuePide.length < archivos.length;
  const tildarArchivo = id => { setDijo(""); setPide(v => { const a = new Set(v); a.has(id) ? a.delete(id) : a.add(id); return a; }); };
  const fechaCorta = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }); };

  return (
    <div className="pedir-la-aprobacion"
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, padding: 16 }}>
      <div onClick={e => e.stopPropagation()}
        style={{ background: "#fff", borderRadius: colors.radiusMd, padding: 16, width: 430, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 12px 40px rgba(15,23,42,0.2)" }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: colors.ink, lineHeight: 1.35, overflowWrap: "anywhere" }}>
          {modo === "enviar" ? (deEntrada?.encabezado || "Enviarle algo al cliente para que lo apruebe")
            : <>{modo === "avisar" ? "Avisarle al cliente que tiene para aprobar" : "Pedirle al cliente que apruebe"} «{item.texto}»</>}
        </div>

        {/* Qué va a mirar. Pedir una aprobación sin nada que revisar es raro: se dice. */}
        {modo !== "enviar" && (
          <div className="que-va-a-aprobar" style={{ fontSize: 11.5, lineHeight: 1.5, marginTop: 4, color: archivos.length ? colors.inkSoft : colors.warning }}>
            {soloAlgunos
              ? <>Se le pide aprobar <strong style={{ color: colors.ink }}>{losQuePide.map(a => `«${a.nombre}»`).join(", ")}</strong>: en su enlace «Lo apruebo» y «Tengo una observación» van con {losQuePide.length === 1 ? "ese archivo" : "esos archivos"}. Lo demás del punto lo sigue viendo, aparte.</>
              : archivos.length
              ? <>En su enlace va a ver este punto con <strong style={{ color: colors.ink }}>{cuantosDice(archivos)}</strong>, y debajo «Lo apruebo» y «Tengo una observación».</>
              : <><AlertTriangle size={11} style={{ verticalAlign: "-1px", marginRight: 3 }} />Este punto todavía no tiene fotos ni archivos para el cliente: va a aprobar solo el título. Si tiene que revisar un plano o un presupuesto, cerrá esto y subilo antes.</>}
          </div>
        )}

        {/* QUÉ ARCHIVO TIENE QUE APROBAR, si el punto tiene más de uno. */}
        {modo === "pedir" && !hecho && archivos.length > 1 && (
          <div className="que-archivos-aprueba" style={{ marginTop: 10 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 5 }}>
              <Paperclip size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />¿QUÉ TIENE QUE APROBAR?
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              {archivos.map(a => (
                <label key={a.id} className="archivo-a-aprobar" style={linea}>
                  <input type="checkbox" checked={pide.has(Number(a.id))} onChange={() => tildarArchivo(Number(a.id))} />
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    {a.nombre}
                    {a.id in historia.aprobados
                      ? <span className="ya-aprobado" style={{ color: colors.success }}> · ya lo aprobó{fechaCorta(historia.aprobados[a.id]) ? ` el ${fechaCorta(historia.aprobados[a.id])}` : ""}</span>
                      : Object.keys(historia.aprobados).length > 0 && <span style={{ color: colors.brand, fontWeight: 600 }}> · nuevo</span>}
                  </span>
                </label>
              ))}
            </div>
            <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45, marginTop: 4 }}>
              Aprueba solo lo tildado, y eso queda en el registro. Lo que ya aprobó sigue aprobado: no se le vuelve a preguntar.
            </div>
          </div>
        )}

        {/* LO QUE SE ENVÍA: qué es, sus archivos y dónde queda. */}
        {modo === "enviar" && !yaEsta && (
          <div className="lo-que-se-envia" style={{ display: "grid", gap: 6, marginTop: 8 }}>
            <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 }}>
              {deEntrada?.encabezado ? "" : "Un plano, un presupuesto, un documento. "}Queda como un punto del checklist del proyecto y el cliente lo ve en su enlace, con «Lo apruebo» y «Tengo una observación».
            </div>
            <input value={que} autoFocus aria-label="Qué tiene que aprobar" placeholder="¿Qué tiene que aprobar? Ej: Plano de cocina, Presupuesto rev. 2"
              onChange={e => { setDijo(""); setQue(e.target.value); }} style={{ ...chico, width: "100%", boxSizing: "border-box", fontSize: 13 }} />
            {deEntrada?.descripcionLarga ? (
              <div className="descripcion-de-lo-trabajado">
                <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, margin: "2px 0 4px" }}>DESCRIPCIÓN DE LO TRABAJADO</div>
                <textarea value={paraEl} aria-label="Descripción de lo trabajado" rows={Math.min(10, Math.max(4, paraEl.split("\n").length + 1))}
                  placeholder="Qué se trabajó en este presupuesto, para que el cliente lo considere"
                  onChange={e => setParaEl(e.target.value)}
                  style={{ ...chico, width: "100%", boxSizing: "border-box", resize: "vertical", lineHeight: 1.45 }} />
                <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45, marginTop: 3 }}>
                  Va en el correo y queda en su enlace, junto al PDF. Es un borrador armado con lo que dice el papel: corregilo o escribí lo tuyo.
                </div>
              </div>
            ) : (
              <input value={paraEl} aria-label="Unas palabras sobre lo que se envía" placeholder="Unas palabras para él sobre qué es (opcional)"
                onChange={e => setParaEl(e.target.value)} style={{ ...chico, width: "100%", boxSizing: "border-box" }} />
            )}
            <div className="archivos-a-enviar"
              onDragOver={e => { e.preventDefault(); setEncima(true); }} onDragLeave={() => setEncima(false)}
              onDrop={e => { e.preventDefault(); setEncima(false); sumarArchivos(e.dataTransfer?.files); }}
              style={{ border: `1px dashed ${encima ? colors.brand : colors.border}`, background: encima ? colors.brandSoft : colors.bg, borderRadius: colors.radiusSm, padding: "8px 10px", display: "grid", gap: 6 }}>
              {adjuntos.length > 0 && (
                <div style={{ display: "grid", gap: 4 }}>
                  {adjuntos.map((f, i) => (
                    <div key={`${f.name}-${i}`} className="archivo-elegido" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.ink, minWidth: 0 }}>
                      <FileText size={12} color={colors.muted} style={{ flexShrink: 0 }} />
                      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span>
                      <span style={{ color: colors.muted, fontSize: 11, flexShrink: 0 }}>{pesoLegible(f.size)}</span>
                      <button className="quitar-elegido" aria-label={`Quitar ${f.name}`} onClick={() => setAdjuntos(v => v.filter((_, k) => k !== i))}
                        style={{ background: "none", border: "none", padding: 2, cursor: "pointer", color: colors.muted, display: "flex", flexShrink: 0 }}><X size={12} /></button>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <button className="elegir-archivos" onClick={() => elegir.current?.click()}
                  style={{ ...boton(false), borderColor: colors.brand, color: colors.brand, borderStyle: "dashed" }}>
                  <Paperclip size={12} /> {adjuntos.length ? "Elegir más archivos" : "Elegir los archivos"}
                </button>
                <input ref={elegir} type="file" multiple style={{ display: "none" }} aria-label="Archivos para aprobar"
                  onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ""; sumarArchivos(f); }} />
                <span style={{ fontSize: 10.5, color: adjuntos.length ? colors.muted : colors.warning, lineHeight: 1.4, flex: "1 1 160px", minWidth: 0 }}>
                  {adjuntos.length ? `Va a revisar ${adjuntos.length === 1 ? "1 archivo" : `${adjuntos.length} archivos`}. Podés arrastrar más acá.`
                    : "Sin archivos va a aprobar solo el título. Elegilos o arrastralos acá."}
                </span>
              </div>
              {noEntran.length > 0 && (
                <div role="alert" style={{ fontSize: 10.5, color: colors.danger, lineHeight: 1.45 }}>{noEntran.map((e, i) => <div key={i}>{e}</div>)}</div>
              )}
            </div>
            {etapas.length > 0 && (
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: colors.muted, flexWrap: "wrap" }}>
                En el checklist queda en la etapa
                <select value={etapa} aria-label="En qué etapa queda" onChange={e => setEtapa(e.target.value)}
                  style={{ ...chico, width: "auto", padding: "2px 6px", fontSize: 11.5, cursor: "pointer" }}>
                  {etapas.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
                  <option value="">Sin etapa</option>
                </select>
                a tu cargo.
              </label>
            )}
          </div>
        )}

        {cargando && <div style={{ fontSize: 12, color: colors.muted, marginTop: 12 }}>Leyendo la gente del proyecto…</div>}

        {sinEnlace && (
          <div className="sin-enlace" style={{ marginTop: 10 }}>
            <div role="alert" style={{ fontSize: 12, color: colors.danger, lineHeight: 1.5, marginBottom: 8 }}>
              El enlace del cliente está apagado: sin él no tiene dónde aprobar. Prendelo acá y seguís con el envío.
            </div>
            <EnlaceDelCliente lead={lead} onCambio={async () => setEnlace(await enlaceDelClienteDe(lead.id))} />
          </div>
        )}

        {!cargando && !sinEnlace && !yaEsta && (
          <>
            {/* HASTA CUÁNDO TIENE. Al avisar de nuevo no se cambia acá: se cambia en el punto. */}
            {modo !== "avisar" && (
              <div className="plazo-para-aprobar" style={{ marginTop: 12 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 5 }}>
                  <CalendarClock size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />¿HASTA CUÁNDO TIENE PARA APROBAR?
                </div>
                <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
                  {PLAZOS.map(p => {
                    const f = sumarDias(hoy, p.dias);
                    const activo = hasta === f;
                    return (
                      <button key={p.dias} aria-pressed={activo} onClick={() => setHasta(activo ? "" : f)}
                        style={{ ...boton(false), padding: "3px 10px", fontSize: 11, borderRadius: 14, borderColor: activo ? colors.brand : colors.border,
                          background: activo ? colors.brandSoft : "#fff", color: activo ? colors.brand : colors.inkSoft }}>{p.label}</button>
                    );
                  })}
                  <input type="date" value={hasta} min={hoy} aria-label="Hasta qué día tiene para aprobar" onChange={e => setHasta(e.target.value)}
                    style={{ ...chico, width: 132, padding: "2px 6px", fontSize: 11.5 }} />
                  {hasta && <button className="sin-plazo" onClick={() => setHasta("")} style={{ ...boton(false), padding: "3px 10px", fontSize: 11, borderRadius: 14 }}>Sin fecha límite</button>}
                </div>
                <div className="que-plazo" style={{ fontSize: 10.5, color: hasta ? colors.inkSoft : colors.muted, lineHeight: 1.45, marginTop: 4 }}>
                  {hasta
                    ? `${plazoDe(hasta, hoy).frase}. Lo ve en su enlace, en el correo y en el WhatsApp. Si se pasa sin contestar, queda como vencida y te aviso en el tablero y en el correo de la mañana.`
                    : "Sin fecha límite: queda esperando hasta que conteste. Con una fecha, él la ve, y si se pasa te aviso."}
                </div>
              </div>
            )}

            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, margin: "12px 0 5px" }}>
              <Mail size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />{wa ? "AVISARLE POR CORREO Y WHATSAPP" : "AVISARLE POR CORREO"}
            </div>
            <div style={{ display: "grid", gap: 4 }}>
              {gente.map(p => (
                <label key={p.clave} className="a-quien-avisar" style={{ ...linea, opacity: seAvisa(p) ? 1 : 0.55 }}
                  title={p.email || (wa ? "No tiene correo cargado: le llega por WhatsApp" : "No tiene correo cargado: se le avisa por WhatsApp")}>
                  <input type="checkbox" disabled={!seAvisa(p)} checked={elegidos.has(p.clave) && seAvisa(p)} onChange={() => tildar(p.clave)} />
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    {p.nombre} <span style={{ color: colors.muted }}>· {[p.rol, p.email || "sin correo", p.whatsapp ? "con WhatsApp" : ""].filter(Boolean).join(" · ")}</span>
                  </span>
                </label>
              ))}
              {!gente.length && !nueva && <div style={{ fontSize: 11.5, color: colors.muted }}>Este proyecto no tiene cargado al cliente.</div>}
            </div>

            {/* CARGAR AL CLIENTE ACÁ MISMO. Queda en la pestaña «Gente». */}
            {nueva ? (
              <div className="cargar-al-cliente" style={{ background: colors.bg, border: `1px solid ${colors.border}`, borderRadius: colors.radiusSm, padding: "8px 10px", marginTop: 6, display: "grid", gap: 5 }}>
                <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45 }}>
                  {gente.length ? "Otra persona a la que avisarle." : "Este proyecto todavía no tiene cargado al cliente: escribilo acá y queda guardado en la pestaña «Gente»."}
                </div>
                <input value={nueva.nombre} aria-label="Nombre del cliente" placeholder="Nombre" onChange={e => { setDijo(""); setNueva(n => ({ ...n, nombre: e.target.value })); }} style={chico} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
                  <input value={nueva.email} aria-label="Correo del cliente" placeholder="Correo" onChange={e => { setDijo(""); setNueva(n => ({ ...n, email: e.target.value })); }} style={{ ...chico, minWidth: 0 }} />
                  <input value={nueva.telefono} aria-label="WhatsApp del cliente" placeholder="WhatsApp (celular)" onChange={e => { setDijo(""); setNueva(n => ({ ...n, telefono: e.target.value })); }} style={{ ...chico, minWidth: 0 }} />
                </div>
              </div>
            ) : (
              <button className="sumar-a-alguien" onClick={() => setNueva(VACIA)}
                style={{ background: "none", border: "none", padding: 0, marginTop: 6, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, fontWeight: 600, color: colors.brand }}>
                + Avisarle a alguien que no está en la lista
              </button>
            )}

            <input value={otro} aria-label="Otro correo" placeholder="Otro correo (o varios, separados por coma)"
              onChange={e => { setDijo(""); setOtro(e.target.value); }} style={{ ...chico, width: "100%", boxSizing: "border-box", marginTop: 7 }} />
            <textarea value={mensaje} rows={2} aria-label="Unas líneas para él" placeholder="Unas líneas para él, arriba del correo (opcional)"
              onChange={e => setMensaje(e.target.value)}
              style={{ ...chico, width: "100%", boxSizing: "border-box", marginTop: 5, resize: "vertical", lineHeight: 1.4 }} />
            {miCorreo && (
              <label className="con-copia-a-mi" style={{ ...linea, marginTop: 6 }}>
                <input type="checkbox" checked={copia} onChange={e => setCopia(e.target.checked)} />
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>Mandarme una copia a mi correo <span style={{ color: colors.muted }}>· {miCorreo}</span></span>
              </label>
            )}
            <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45, marginTop: 5 }}>
              El correo le dice qué tiene que revisar y lleva el botón «Ver y aprobar» a su enlace.{deEntrada?.adjuntar ? " El PDF va también adjunto en el correo." : ""}
              {miCorreo ? " Si contesta el correo, la respuesta te llega a tu correo." : ""} Queda anotado a quién se le avisó.{" "}
              {wa
                ? "Por WhatsApp le llega desde el número de FOREMAN a quien tenga celular cargado, con qué tiene que aprobar, hasta cuándo y el mismo botón. Las líneas de arriba van solo en el correo."
                : `Por WhatsApp no sale solo todavía: después de ${modo === "enviar" ? "enviar" : "pedir"} te dejo el mensaje listo para mandarlo desde tu WhatsApp.`}
            </div>
          </>
        )}

        {/* LO QUE PASÓ, y el WhatsApp con el mensaje ya escrito. */}
        {!cargando && !sinEnlace && hecho && (
          <div className="pedido-hecho" style={{ marginTop: 12, display: "grid", gap: 6 }}>
            {hecho.pedido && modo !== "enviar" && (
              <div role="status" style={{ fontSize: 12.5, color: colors.success, fontWeight: 600 }}>
                <Check size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />Pedido. En su enlace ya tiene «Lo apruebo» y «Tengo una observación».
              </div>
            )}
            {hecho.pedido && modo === "enviar" && (
              <div className="enviado" role="status" style={{ fontSize: 12.5, color: colors.success, fontWeight: 600, lineHeight: 1.45, overflowWrap: "anywhere" }}>
                <Check size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />Enviado «{punto?.texto}»
                {adjuntos.length - (hecho.errores?.length || 0) > 0 ? `, con ${adjuntos.length - (hecho.errores?.length || 0) === 1 ? "1 archivo" : `${adjuntos.length - (hecho.errores?.length || 0)} archivos`}` : ""}.
                <div style={{ color: colors.inkSoft, fontWeight: 400 }}>
                  El cliente ya lo tiene en su enlace para aprobar. Quedó en el checklist{nombreDeEtapa(punto?.etapa_id) ? `, en ${nombreDeEtapa(punto.etapa_id)}` : ""}, y lo que conteste aparece acá.
                </div>
              </div>
            )}
            {/* Quedó el punto, pero no se le pidió nada: se dice qué falló y por dónde se sigue. */}
            {hecho.sinPedir && (
              <div className="sin-pedir" role="alert" style={{ fontSize: 12, color: colors.danger, lineHeight: 1.5, overflowWrap: "anywhere" }}>
                «{punto?.texto}» quedó en el checklist, pero <strong>no se le pidió la aprobación</strong>:{" "}
                {hecho.motivo || "no se pudo subir lo que tenía que revisar."}
                {(hecho.errores || []).map((e, i) => <div key={i}>{e}</div>)}
                <div style={{ color: colors.inkSoft }}>Abrí ese punto en «El proyecto», subí el archivo y tocá «Pedirle que lo apruebe».</div>
              </div>
            )}
            {hecho.pedido && hasta && !hecho.aviso && (
              <div className="plazo-puesto" role="status" style={{ fontSize: 12, color: colors.ink, lineHeight: 1.45 }}>
                <CalendarClock size={12} color={colors.brand} style={{ verticalAlign: "-2px", marginRight: 4 }} />{plazoDe(hasta, hoy).frase}.
              </div>
            )}
            {hecho.aviso && <div className="aviso-del-pedido" role="alert" style={{ fontSize: 11.5, color: colors.warning, lineHeight: 1.45 }}>{hecho.aviso}</div>}
            {hecho.pedido && (hecho.errores || []).length > 0 && (
              <div className="no-subieron" role="alert" style={{ fontSize: 11.5, color: colors.danger, lineHeight: 1.45, overflowWrap: "anywhere" }}>
                {hecho.errores.map((e, i) => <div key={i}>{e}</div>)}
              </div>
            )}
            {hecho.enviadoA?.length > 0 && (
              <div className="correo-enviado" role="status" style={{ fontSize: 12, color: colors.ink, lineHeight: 1.45, overflowWrap: "anywhere" }}>
                <Mail size={12} color={colors.success} style={{ verticalAlign: "-2px", marginRight: 4 }} />Correo enviado a {hecho.enviadoA.join(", ")}
                {hecho.copiaA ? `, con copia a ${hecho.copiaA}` : ""}{hecho.pegados?.length ? `, con ${hecho.pegados.length === 1 ? "el archivo adjunto" : `${hecho.pegados.length} archivos adjuntos`}` : ""}.
              </div>
            )}
            {hecho.noSalio && (
              <div className="correo-no-salio" role="alert" style={{ fontSize: 12, color: colors.danger, lineHeight: 1.45 }}>
                {hecho.sinCorreo ? (hecho.pedido ? "El pedido quedó hecho, pero no se le pudo avisar: " : "No se le pudo avisar: ")
                  : hecho.pedido ? "El pedido quedó hecho, pero el correo no salió: " : "El correo no salió: "}{hecho.noSalio}
              </div>
            )}
            {/* LO QUE SALIÓ DESDE EL NÚMERO DE FOREMAN, y a quién no. */}
            {yaLesLlego.size > 0 && (
              <div className="whatsapp-enviado" role="status" style={{ fontSize: 12, color: colors.ink, lineHeight: 1.45, overflowWrap: "anywhere" }}>
                <MessageCircle size={12} color={colors.success} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                WhatsApp enviado a {hecho.porWhatsApp.filter(w => w.ok).map(w => w.nombre || w.telefono).join(", ")}, desde el número de FOREMAN.
                <span style={{ color: colors.muted }}> En «Aprobaciones» se ve si le llegó y si lo leyó.</span>
              </div>
            )}
            {(hecho.porWhatsApp || []).filter(w => !w.ok).map((w, i) => (
              <div key={i} className="whatsapp-no-salio" role="alert" style={{ fontSize: 12, color: colors.danger, lineHeight: 1.45, overflowWrap: "anywhere" }}>
                A {w.nombre || w.telefono} no le salió el WhatsApp: {w.error}
              </div>
            ))}
            {!hecho.sinPedir && (!wa || aMano.length > 0) && (
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginTop: 4 }}>
              <MessageCircle size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />{wa ? "ESCRIBIRLE DESDE TU WHATSAPP" : "AVISARLE POR WHATSAPP"}
            </div>
            )}
            {hecho.sinPedir || !punto || (wa && !aMano.length) ? null : aMano.length > 0 ? (
              <>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {aMano.map(p => (
                    <a key={p.clave} className="por-whatsapp" target="_blank" rel="noreferrer"
                      href={enlaceDeWhatsApp(p.whatsapp, mensajeDelPedido({ nombre: p.nombre, proyecto: lead.nombre, punto: punto.texto, enlace, hasta: hecho.aviso ? null : hasta }))}
                      style={{ ...boton(false), textDecoration: "none", borderColor: colors.success, color: colors.success }}>
                      <MessageCircle size={12} /> WhatsApp a {p.nombre}
                    </a>
                  ))}
                </div>
                <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
                  Se abre tu WhatsApp con el mensaje y su enlace ya escritos: revisalo y tocá enviar. Sale de tu número, no de FOREMAN.
                </div>
              </>
            ) : (
              <div className="sin-whatsapp" style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.45 }}>
                Nadie de este proyecto tiene WhatsApp cargado. Se carga en la pestaña «Gente», y la próxima vez aparece acá el botón.
              </div>
            )}
          </div>
        )}

        {dijo && <div role="alert" style={{ fontSize: 11.5, color: colors.danger, lineHeight: 1.45, marginTop: 8 }}>{dijo}</div>}

        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          {!cargando && !sinEnlace && !yaEsta && (
            <>
              <button className="pedir-y-avisar" disabled={ocupado} onClick={() => hacer(true)} style={boton(true)}>
                {modo === "avisar" ? <Mail size={12} /> : modo === "enviar" ? <Send size={12} /> : <ThumbsUp size={12} />}{" "}
                {ocupado ? (modo === "enviar" && adjuntos.length ? "Subiendo y enviando…" : "Un momento…")
                  : wa ? (modo === "avisar" ? "Avisarle" : modo === "enviar" ? "Enviar y avisarle" : "Pedir y avisarle")
                    : modo === "avisar" ? "Avisarle por correo" : modo === "enviar" ? "Enviar y avisarle por correo" : "Pedir y avisarle por correo"}
              </button>
              {modo !== "avisar" && (
                <button className="pedir-sin-avisar" disabled={ocupado} onClick={() => hacer(false)} style={boton(false)}>{modo === "enviar" ? "Enviar sin avisar" : "Pedir sin avisar"}</button>
              )}
            </>
          )}
          <button className="cerrar-pedido" onClick={onCerrar} style={boton(false)}>{yaEsta ? "Listo" : modo === "avisar" ? "Cerrar" : "Cancelar"}</button>
        </div>
      </div>
    </div>
  );
}
