import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { ChevronLeft, FileDown, Paperclip, Send, RotateCcw } from "lucide-react";
import { loadFromStorage, saveToStorage } from "../../lib/storage";
import { rolInfo } from "../../lib/roles";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { estadoDelAcceso } from "../documentos/reglas";
import { hoyEn, fechaCorta, fechaYHora, esFecha, esImagen, MEDIOS, RESPUESTAS, respuestaDice, presentacionDice, plazoDe, comoLlegoLaRespuesta, clienteDe, situacionDe,
  loTieneDice, referenciaDe, cantidadDice, loPresentado, firmaDeLaRespuesta, archivosDe, movimientoDice, quePuedeHacer, aQuienDe, porQueNoSePresenta, avisosAlPresentar, correoDelAviso, clienteDeLaPresentacion, clienteDeAntesDice,
  paraPresentar, borradorDesde, borradorLimpio, claveDeLaPresentacion, LO_ESCRITO_VACIO, claveDeLoEscrito, loEscritoPara, hayAlgoEscrito, tocoLaPresentacion, seAnotaDeOtro, porQueNoSeResponde, paraResponder,
  descripcionParaElCliente } from "./reglas";
import { cargarMaterial, cargarParaMateriales, renombrar, ponerRubros, marcarConCliente, cambiarFecha, cambiarRevisor, anular, presentar, responder, adjuntarVarios,
  enlacesDeArchivos, pedirleAlCliente, retirarElPedidoAlCliente, avisarElMaterial, SIN_REGISTRO } from "./datos";
import { titulo, etiqueta, enlace, caja, alCostado, TONO, TONO_DE_LA_RESPUESTA, TONO_DEL_CLIENTE, Insignia, Opciones, Archivos, ArchivosPorSubir, separarArchivos } from "./partes";
import Presentacion from "./Presentacion";
import CantidadFinal from "./CantidadFinal";

// El presupuesto al costado, el mismo de Órdenes de compra: se carga al abrirlo.
const Presupuesto = lazy(() => import("../controlObra/PanelPresupuesto"));

// UN MATERIAL, ENTERO: de qué rubro es, lo que se presentó, lo que contestó
// quien lo revisa, lo que contestó el cliente y su cantidad final.
//
// LAS CUATRO RESPUESTAS (el prompt del CDE: «aprobado, con observaciones,
// rechazado, reenviar»). La da acá quien lo revisa, si es del equipo. Si
// contestó por WhatsApp, por teléfono o mirando la muestra en la obra, la
// anota cualquiera del proyecto, y queda quién la dio, por dónde y quién la
// anotó.
//
// UNA RESPUESTA NO SE CORRIGE NI SE BORRA: si cambia algo, se presenta de
// nuevo —con el mismo número de material— y lo anterior queda a la vista, con
// su fecha y su firma.
//
// EL CLIENTE, solo en los materiales marcados «También lo aprueba el cliente»
// y recién después de la aprobación técnica. Se le pide con el pedido de
// aprobación que FOREMAN ya tiene; lo que contestó se lee de ese registro.
//
// LA CANTIDAD FINAL es la que se ejecuta; la del presupuesto va al lado, como
// referencia (Hernán, 17/12/2026). Ver CantidadFinal.jsx.
//
// Lo que se está escribiendo —una presentación, una respuesta— queda en este
// aparato hasta que se envía: cerrar la ficha no lo borra, y abrir o cerrar
// «Presentar» tampoco. Lo borra solo «Descartar», que pregunta antes.
//
// LA RESPUESTA A MEDIO ESCRIBIR ES DE UNA PRESENTACIÓN. Si mientras tanto se
// presentó de nuevo, la respuesta elegida no pasa a lo nuevo —nadie aprueba ni
// rechaza con un toque lo que no vio—: queda el texto, y se avisa. La base
// cuida lo mismo: responder, sumar un archivo y pedirle al cliente dicen sobre
// qué presentación son.

const diaDe = (momento, hoy) => (momento ? fechaCorta(hoyEn(new Date(momento)), hoy) : "");
const igual = (a, b) => String(a ?? "") === String(b ?? "");
const FALLO = "Algo falló a mitad de camino. Mirá cómo quedó y probá de nuevo.";
const numerito = { width: 22, height: 22, borderRadius: 11, background: colors.brand, color: "#fff", fontSize: 11, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };

export default function FichaDeMaterial({ materialId, proyectos = [], usuarios = [], quien, nivelDe = () => null, onVolver, onCambio, onDondeVa }) {
  const [datos, setDatos] = useState(null);
  const [delProyecto, setDelProyecto] = useState(null);
  const [error, setError] = useState("");
  const [enlaces, setEnlaces] = useState({});
  // null | "presentar" | "cliente" | "anular" | "fecha" | "revisor" | "nombre": lo que se está haciendo.
  const [panel, setPanel] = useState(null);
  const [b, setB] = useState(null);
  const [porSubir, setPorSubir] = useState([]);
  // Lo que se está respondiendo es de UNA presentación: se trae del aparato recién cuando se sabe cuál está en vigencia
  // (`deCual`). `eraDe` dice de cuál es lo escrito; mientras sea de otra (`deOtra`) se avisa, hasta que se toque el texto.
  const [escrito, setEscrito] = useState({ ...LO_ESCRITO_VACIO });
  const [deOtra, setDeOtra] = useState(false);
  const deCual = useRef(undefined);
  const eraDe = useRef(null);
  const loEscrito = useRef(escrito);
  loEscrito.current = escrito;
  const [adjuntos, setAdjuntos] = useState([]);
  const [motivo, setMotivo] = useState("");
  const [fechaNueva, setFechaNueva] = useState("");
  const [otro, setOtro] = useState({ para: "", paraNombre: "", paraEmpresa: "" });
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [alCliente, setAlCliente] = useState({ descripcion: "", hasta: "" });
  // Mientras el presupuesto está abierto al costado: los rubros tocados, que se guardan al cerrarlo.
  const [rubrosTocados, setRubrosTocados] = useState(null);
  const [buscaRubro, setBuscaRubro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const elegirArchivos = useRef(null);
  const destino = useRef(false);
  const sinGuardar = useRef(null);

  const leadId = datos?.material?.lead_id ?? null;
  const lead = leadId != null ? proyectos.find(p => String(p.id) === String(leadId)) || null : null;

  const cargar = useCallback(async () => {
    const r = await cargarMaterial(materialId);
    if (r.error) { setError(r.error); return null; }
    setDatos(r); setError("");
    // Las fotos se ven en chico. Las HEIC del iPhone no: fuera de Safari no se dibujan, y van por su nombre.
    enlacesDeArchivos(r.archivos.filter(a => esImagen(a) && !/\.hei[cf]$/i.test(a.nombre || ""))).then(setEnlaces).catch(() => {});
    return r;
  }, [materialId]);
  useEffect(() => { cargar(); }, [cargar]);

  // Lo del proyecto: los rubros con su cantidad del presupuesto, los externos y los proveedores.
  const obraId = lead?.obra_id ?? null;
  useEffect(() => {
    let sigue = true;
    if (leadId == null) return undefined;
    cargarParaMateriales({ id: leadId, obra_id: obraId }).then(d => { if (sigue) setDelProyecto(d); });
    return () => { sigue = false; };
  }, [leadId, obraId]);

  // La respuesta a medio escribir se trae cuando ya se sabe qué presentación está en vigencia, y se mira de nuevo si
  // cambia con la ficha abierta: la respuesta elegida para una NO pasa a la que sigue. El texto queda, y se avisa.
  const cargado = !!datos;
  const vigenteId = datos?.material?.presentacion_id ?? null;
  useEffect(() => {
    if (!cargado) return;
    const antes = deCual.current;
    if (antes !== undefined && igual(antes, vigenteId)) return;
    deCual.current = vigenteId;
    const guardado = antes === undefined ? loadFromStorage(claveDeLoEscrito(materialId, quien.id), null) : { ...loEscrito.current, de: eraDe.current };
    const r = loEscritoPara(guardado, vigenteId);
    // Lo que quedó de otra presentación sigue diciendo de cuál era: al volver a abrir la ficha se avisa de nuevo.
    eraDe.current = r.deOtra ? guardado?.de ?? null : vigenteId;
    setEscrito(r.escrito); setDeOtra(r.deOtra);
  }, [cargado, vigenteId, materialId, quien.id]);

  // Lo que se está escribiendo queda en el aparato en cada cambio, con la presentación de la que es.
  useEffect(() => {
    if (deCual.current === undefined) return; // todavía no se trajo lo guardado: no se pisa
    const clave = claveDeLoEscrito(materialId, quien.id);
    if (hayAlgoEscrito(escrito)) saveToStorage(clave, { ...escrito, de: deOtra ? eraDe.current : deCual.current });
    else try { localStorage.removeItem(clave); } catch { /* sin lugar donde guardar: se sigue igual */ }
  }, [escrito, deOtra, materialId, quien.id]);
  useEffect(() => { if (b) saveToStorage(claveDeLaPresentacion(materialId, quien.id), b); }, [b, materialId, quien.id]);

  // Al cerrar la ficha con el presupuesto abierto, los rubros tocados se guardan igual.
  useEffect(() => () => {
    const p = sinGuardar.current;
    if (p) ponerRubros(p.material, p.rubros, p.quien).then(() => p.avisar?.()).catch(() => {});
  }, []);

  if (error) {
    return (
      <div style={{ ...caja, fontFamily: colors.font }}>
        <button type="button" style={enlace} onClick={onVolver}><ChevronLeft size={13} style={{ verticalAlign: -2 }} /> Materiales</button>
        <div role="alert" style={{ fontSize: 13, color: colors.warning, marginTop: 10 }}>{error}</div>
      </div>
    );
  }
  if (!datos) return <div style={{ color: colors.muted, fontSize: 13, padding: "30px 0", textAlign: "center", fontFamily: colors.font }}>Cargando…</div>;

  const { material: m, rubros, presentaciones, archivos, movimientos, aprobaciones } = datos;
  const hoy = hoyEn();
  const nivel = nivelDe(m.lead_id);
  const vigente = presentaciones.find(p => String(p.id) === String(m.presentacion_id)) || null;
  const anteriores = presentaciones.filter(p => p !== vigente).sort((x, y) => Number(y.numero) - Number(x.numero));
  const cliente = clienteDe(m, aprobaciones);
  const situacion = situacionDe(m, cliente, hoy);
  const puede = quePuedeHacer(m, { usuarioId: quien.id, nivel, cliente, presentacion: vigente, presentaciones });
  const plazo = plazoDe(m, hoy);
  const llego = vigente ? comoLlegoLaRespuesta(vigente) : null;
  const tiene = loTieneDice(m, quien.id, cliente);
  const rubrosDeLaObra = delProyecto?.rubros || [];
  // La cantidad del presupuesto se lee también de los rubros que el control esconde por estar en $0: siguen en el presupuesto.
  const referencia = referenciaDe(rubros, delProyecto?.rubrosDeReferencia || rubrosDeLaObra);
  const sinLeerElPresupuesto = !!delProyecto?.sinPresupuesto;
  const externos = (delProyecto?.accesos || []).filter(a => estadoDelAcceso(a, hoy).vale);
  const opciones = { usuarios, accesos: externos };
  const aQuien = b ? aQuienDe(b, opciones) : null;
  const faltaPresentar = b ? porQueNoSePresenta(b, opciones) : "";
  const correo = correoDelAviso(aQuien, quien.id);
  const deOtro = seAnotaDeOtro(m, quien.id);
  const faltaResponder = escrito.respuesta ? porQueNoSeResponde(escrito, { material: m, usuarioId: quien.id }) : "";
  const otroRevisor = aQuienDe(otro, { usuarios: usuarios.filter(u => String(u.id) !== String(m.revisor_id)), accesos: externos.filter(a => String(a.id) !== String(m.acceso_id)) });
  const fechaDeAntes = m.fecha_limite ? String(m.fecha_limite).slice(0, 10) : "";
  const pedidoAbierto = cliente?.estado === "pendiente";
  const suyos = archivosDe(vigente, archivos);
  const tono = TONO[situacion.id] || TONO.otro;
  // Mientras se arma una presentación nueva no se responde la anterior: son dos cosas, de a una.
  const seResponde = m.estado === "en_revision" && puede.responder && panel !== "presentar";

  const abrirPanel = cual => { setAviso(""); setMotivo(""); setPanel(p => (p === cual ? null : cual)); };

  /** Una cosa por vez, y la ficha se suelta pase lo que pase: una falla a mitad de camino no la deja trabada. */
  async function hacer(accion) {
    if (ocupado) return null;
    setOcupado(true); setAviso("");
    let r;
    try { r = await accion(); } catch { r = { error: FALLO }; } finally { setOcupado(false); }
    if (r?.error) { setAviso(r.error); return null; }
    // Lo que se estaba por presentar sigue abierto: guardar otra cosa de la ficha no lo cierra.
    setPanel(p => (p === "presentar" ? p : null)); setMotivo("");
    await cargar(); onCambio?.();
    return r;
  }

  // ── Presentar, o presentar de nuevo ──
  // Abrirlo no borra nada: ni la respuesta que se estaba escribiendo ni los archivos ya elegidos para presentar.
  function empezarAPresentar() {
    const base = borradorDesde(m, vigente || {}, hoy);
    const guardado = loadFromStorage(claveDeLaPresentacion(m.id, quien.id), null);
    const limpio = guardado ? borradorLimpio(guardado) : null;
    // La fecha propuesta se calcula hoy: la de un borrador de la semana pasada ya no sirve.
    setB(limpio ? { ...base, ...limpio, fecha: limpio.fechaTocada ? limpio.fecha : base.fecha, leadId: String(m.lead_id), nombre: m.nombre, conCliente: !!m.con_cliente } : base);
    setAviso(""); setPanel("presentar");
  }
  // «Todavía no» lo cierra y deja todo como estaba: lo escrito, en el aparato, y los archivos elegidos. Lo borra solo «Descartar», que pregunta antes.
  function dejarDePresentar(descartar) {
    if (descartar) {
      // Se pregunta solo si hay algo que perder: algo cambiado respecto de lo que se propuso al abrirlo, o archivos ya elegidos.
      if ((tocoLaPresentacion(b, borradorDesde(m, vigente || {}, hoy)) || porSubir.length > 0) && !window.confirm("¿Descartar lo que ibas a presentar? No se puede recuperar.")) return;
      try { localStorage.removeItem(claveDeLaPresentacion(m.id, quien.id)); } catch { /* nada que borrar */ }
      setB(null); setPorSubir([]);
    }
    setPanel(null); setAviso("");
  }
  async function presentarAhora() {
    if (ocupado || faltaPresentar) return;
    setOcupado(true); setAviso("");
    try {
      // Lo que el cliente tenía pendiente era por lo presentado antes: se retira.
      const noSeRetiro = await retirarElPedidoAlCliente(m, quien);
      if (noSeRetiro) { setAviso(`No se pudo retirar el pedido que tiene el cliente: ${noSeRetiro}`); return; }
      const r = await presentar(m, paraPresentar(b, aQuien), quien);
      if (r.error) { setAviso(r.error); return; }
      let nota = "";
      if (porSubir.length) {
        const s = await adjuntarVarios({ ...m, estado: "en_revision", presentacion_id: r.presentacion.id, presentacion_numero: r.presentacion.numero }, porSubir, { quien });
        if (s.fallas.length) nota = `${s.fallas.join(" ")} Se puede volver a subir desde acá.`;
      }
      if (b.avisar && correo) {
        const a = await avisarElMaterial(m.id);
        // En PRUEBAS no sale ningún correo: se dice, para que nadie se quede esperándolo.
        if (!a.ok) nota += ` El correo de aviso no salió${a.motivo ? `: ${a.motivo}` : "."}`; else if (a.motivo) nota += ` ${a.motivo}`;
      }
      try { localStorage.removeItem(claveDeLaPresentacion(m.id, quien.id)); } catch { /* nada que borrar */ }
      setB(null); setPorSubir([]); setPanel(null);
      setAviso(nota.trim());
      await cargar(); onCambio?.();
    } catch { setAviso(FALLO); } finally { setOcupado(false); }
  }

  // ── Responder ──
  const elegirRespuesta = cual => { setAviso(""); setPanel(null); setEscrito(e => ({ ...LO_ESCRITO_VACIO, texto: e.texto, porDonde: e.porDonde, deNombre: e.deNombre, deEmpresa: e.deEmpresa, respuesta: cual })); };
  // Tocar el texto es hacerse cargo de lo escrito: desde ahí es de la presentación que está a la vista.
  const yaEsDeEsta = () => { eraDe.current = deCual.current; setDeOtra(false); };
  function descartarRespuesta() {
    if (escrito.texto.trim() && !window.confirm("¿Descartar lo escrito? No se puede recuperar.")) return;
    setEscrito({ ...LO_ESCRITO_VACIO }); setAdjuntos([]); yaEsDeEsta(); setAviso("");
  }
  async function responderAhora() {
    if (ocupado || faltaResponder) return;
    setOcupado(true); setAviso("");
    try {
      // La respuesta es sobre la presentación que está en la pantalla: si ya es otra, la base no la toma.
      const r = await responder(m, paraResponder(escrito, { material: m, usuarioId: quien.id }), quien);
      // Si no entró, lo escrito sigue ahí; y se trae cómo quedó el material, que puede haber cambiado.
      if (r.error) { setAviso(r.error); await cargar(); return; }
      let nota = "";
      if (adjuntos.length) {
        const s = await adjuntarVarios({ ...m, estado: escrito.respuesta }, adjuntos, { deLaRespuesta: true, quien });
        if (s.fallas.length) nota = `${s.fallas.join(" ")} Se puede volver a subir desde la respuesta.`;
      }
      setEscrito({ ...LO_ESCRITO_VACIO }); setAdjuntos([]); yaEsDeEsta();
      setAviso(nota);
      await cargar(); onCambio?.();
    } catch { setAviso(FALLO); } finally { setOcupado(false); }
  }

  // ── Archivos que se suman a lo ya guardado: a la presentación o a su respuesta ──
  const pedirArchivos = deLaRespuesta => { destino.current = !!deLaRespuesta; elegirArchivos.current?.click(); };
  async function subir(lista) {
    const { buenos, rechazos } = separarArchivos(lista);
    if (!buenos.length) { setAviso(rechazos.join(" ")); return; }
    setOcupado(true); setAviso("");
    try {
      const s = await adjuntarVarios(m, buenos, { deLaRespuesta: destino.current, quien });
      setAviso([...rechazos, ...s.fallas].join(" "));
      await cargar(); onCambio?.();
    } catch { setAviso(FALLO); } finally { setOcupado(false); }
  }

  // ── Los rubros: se tocan en el presupuesto, al costado, y se guardan al cerrarlo ──
  const idsDeAhora = rubros.map(r => String(r.obra_rubro_id));
  const abrirRubros = () => { setAviso(""); setRubrosTocados(idsDeAhora); };
  function tocarRubro(r) {
    const id = String(r.id);
    const lista = rubrosTocados.includes(id) ? rubrosTocados.filter(x => x !== id) : [...rubrosTocados, id];
    setRubrosTocados(lista);
    const cambio = [...lista].sort().join(",") !== [...idsDeAhora].sort().join(",");
    sinGuardar.current = cambio ? { material: m, rubros: lista, quien, avisar: onCambio } : null;
  }
  // Lo elegido se suelta recién cuando quedó guardado: si no se pudo, el presupuesto sigue abierto con lo tocado.
  async function cerrarRubros() {
    const p = sinGuardar.current;
    if (!p) { setRubrosTocados(null); return; }
    if (ocupado) { setAviso("Se está guardando otra cosa: esperá un momento y volvé a ocultar el presupuesto, que ahí se guardan los rubros."); return; }
    const r = await hacer(async () => {
      const x = await ponerRubros(m, p.rubros, quien);
      if (!x.error && sinGuardar.current === p) sinGuardar.current = null;
      return x;
    });
    if (r) setRubrosTocados(null);
  }

  // ── El cliente ──
  function empezarAPedirle() {
    setAlCliente({ descripcion: descripcionParaElCliente(vigente), hasta: "" });
    abrirPanel("cliente");
  }
  async function pedirle() {
    if (ocupado) return;
    setOcupado(true); setAviso("");
    try {
      const r = await pedirleAlCliente({ lead: lead || { id: m.lead_id, nombre: "" }, material: m, presentaciones, archivos, quien, hasta: esFecha(alCliente.hasta) ? alCliente.hasta : null, descripcion: alCliente.descripcion.trim() });
      // Si no salió, se trae cómo quedó: el material pudo cambiar mientras la ficha estaba abierta.
      if (r.error) { setAviso(r.error); await cargar(); return; }
      setPanel(null); setAviso(r.aviso || "");
      await cargar(); onCambio?.();
    } catch { setAviso(FALLO); } finally { setOcupado(false); }
  }

  async function anularlo() {
    if (!motivo.trim()) return;
    await hacer(async () => {
      const noSeRetiro = await retirarElPedidoAlCliente(m, quien);
      if (noSeRetiro) return { error: `No se pudo retirar el pedido que tiene el cliente: ${noSeRetiro}` };
      return anular(m, motivo.trim(), quien);
    });
  }

  async function constancia() {
    setAviso("");
    try {
      const { bajarConstanciaDeMaterial } = await import("./constanciaPdf");
      await bajarConstanciaDeMaterial({ material: m, rubros, presentaciones, archivos, referencia, cliente, aprobaciones, proyecto: lead?.nombre || "" });
    } catch { setAviso("No se pudo armar la constancia. Probá de nuevo."); }
  }

  const dato = (nombre, valor, abajo, extra) => (
    <div style={{ flex: "1 1 190px", minWidth: 0, background: colors.bg, borderRadius: 8, padding: "8px 10px" }}>
      <div style={titulo}>{nombre}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, marginTop: 2, lineHeight: 1.4, overflowWrap: "anywhere" }}>{valor}</div>
      {abajo && <div style={{ fontSize: 11, marginTop: 1, lineHeight: 1.4, color: colors.muted }}>{abajo}</div>}
      {extra}
    </div>
  );
  const cambiar = (alTocar, dice = "cambiar") => <button type="button" style={{ ...enlace, fontSize: 11, marginTop: 3 }} disabled={ocupado} onClick={alTocar}>{dice}</button>;

  const delRevisor = m.estado === "por_presentar" ? "Se elige al presentarlo"
    : m.revisor_id != null ? `${rolInfo(usuarios.find(u => String(u.id) === String(m.revisor_id))?.role).label} · del equipo`
    : ["externo", m.revisor_empresa].filter(Boolean).join(" · ");
  const delPlazo = m.estado === "en_revision"
    ? (plazo.tono ? <span style={{ color: plazo.tono === "vencida" ? colors.danger : colors.warning, fontWeight: 700 }}>{plazo.dice}</span> : plazo.dias != null ? `en ${plazo.dias} días` : "")
    : llego ? <>Respondió el {diaDe(vigente.respuesta_at, hoy)} · <span style={{ color: llego.tarde ? colors.warning : colors.success, fontWeight: 700 }}>{llego.dice}</span></> : "";
  const delCliente = !m.con_cliente ? "Alcanza con la revisión técnica"
    : !cliente || cliente.estado === "todavia_no" ? "Se le pide después de la revisión técnica"
    : cliente.estado === "falta_pedir" ? <span style={{ color: TONO_DEL_CLIENTE.color, fontWeight: 700 }}>{cliente.retirado ? "El pedido se retiró: falta pedírselo de nuevo" : "Falta pedirle la aprobación"}</span>
    : cliente.estado === "pendiente" ? <span style={{ color: TONO_DEL_CLIENTE.color, fontWeight: 700 }}>Todavía no contestó</span>
    : cliente.estado === "aprobado" ? <span style={{ color: colors.success, fontWeight: 700 }}>Lo aprobó el {diaDe(cliente.cuando, hoy)}</span>
    : <span style={{ color: TONO.observado.color, fontWeight: 700 }}>Lo observó el {diaDe(cliente.cuando, hoy)}</span>;

  const marcas = Object.fromEntries((rubrosTocados || []).map(id => [id, { texto: "elegido" }]));
  const debajo = Object.fromEntries(rubrosDeLaObra.filter(r => Number(r.cantidad) > 0).map(r => [r.id, { texto: `${cantidadDice(r.cantidad, r.unidad)} en el presupuesto` }]));

  /** Lo presentado en una presentación: los datos, la nota y los archivos. */
  const presentado = (p, losArchivos) => (
    <>
      {loPresentado(p).map(([k, v]) => (
        <div key={k} style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.55 }}><span style={{ ...titulo, marginRight: 7 }}>{k.toUpperCase()}</span>{v}</div>
      ))}
      {p.nota && <div className="nota-de-la-presentacion" style={{ fontSize: 13, color: colors.ink, lineHeight: 1.55, whiteSpace: "pre-wrap", margin: "5px 0", overflowWrap: "anywhere" }}>{p.nota}</div>}
      {!!losArchivos.length && <div style={{ marginTop: 6 }}><Archivos lista={losArchivos} enlaces={enlaces} /></div>}
      {!loPresentado(p).length && !p.nota && !losArchivos.length && <div style={{ fontSize: 12, color: colors.muted }}>Se presentó solo con el nombre: sin marca, sin ficha y sin fotos.</div>}
    </>
  );

  /** La respuesta de una presentación, con su firma. */
  const respuestaDe = (p, losArchivos, conAgregar) => {
    const t = TONO_DE_LA_RESPUESTA[p.respuesta] || TONO.otro;
    const como = comoLlegoLaRespuesta(p);
    return (
      <div className={`respuesta respuesta-${p.respuesta}`} style={{ border: `1.5px solid ${t.borde}`, background: t.fondo, borderRadius: 9, padding: "10px 12px", marginTop: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Insignia tono={{ color: "#fff", fondo: t.color }}>{respuestaDice(p.respuesta).toUpperCase()}</Insignia>
          <span style={{ fontSize: 11.5, color: colors.inkSoft }}>{fechaYHora(p.respuesta_at)}{como ? <> · <b style={{ color: como.tarde ? colors.warning : colors.success }}>{como.dice}</b></> : null}</span>
        </div>
        {p.respuesta_texto && <div className="texto-de-la-respuesta" style={{ fontSize: 13.5, color: colors.ink, lineHeight: 1.55, whiteSpace: "pre-wrap", margin: "6px 0 4px", overflowWrap: "anywhere" }}>{p.respuesta_texto}</div>}
        {!!losArchivos.length && <div style={{ margin: "6px 0" }}><Archivos lista={losArchivos} enlaces={enlaces} /></div>}
        <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 4, lineHeight: 1.5 }}>
          <span className="firma" style={{ fontWeight: 600 }}>{firmaDeLaRespuesta(p)}</span>
          {conAgregar && <> · <button type="button" style={enlace} disabled={ocupado} onClick={() => pedirArchivos(true)}><Paperclip size={11} style={{ verticalAlign: -1 }} /> Agregar un archivo</button></>}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div className="ficha-de-material" style={{ flex: "1 1 460px", minWidth: 0, fontFamily: colors.font }}>
        <input ref={elegirArchivos} type="file" multiple aria-label="Archivos para sumar" style={{ display: "none" }} onChange={e => { subir([...e.target.files]); e.target.value = ""; }} />

        <div style={caja}>
          <button type="button" style={enlace} onClick={onVolver}><ChevronLeft size={13} style={{ verticalAlign: -2 }} /> {lead ? `${lead.nombre} · ` : ""}Materiales</button>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 9 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: colors.brand }}>{m.codigo}</span>
            <Insignia tono={tono}>{situacion.dice.toUpperCase()}</Insignia>
            {situacion.vencido && <Insignia tono={{ color: colors.danger, fondo: colors.dangerSoft }}>{m.estado === "en_revision" ? "VENCIDO" : "PLAZO VENCIDO"}</Insignia>}
            {Number(m.presentacion_numero) > 1 && <span style={{ fontSize: 12, fontWeight: 600, color: colors.inkSoft }}>{presentacionDice(m.presentacion_numero)}</span>}
          </div>
          <div className="nombre-del-material" style={{ fontSize: 18, fontWeight: 700, color: m.estado === "anulado" ? colors.muted : colors.ink, lineHeight: 1.3, margin: "4px 0 2px", textDecoration: m.estado === "anulado" ? "line-through" : "none" }}>{m.nombre}</div>
          {vigente && !!loPresentado(vigente).length && (
            <div style={{ fontSize: 12, color: colors.muted, lineHeight: 1.5 }}>
              {[vigente.marca && `Marca ${vigente.marca}`, vigente.modelo && `modelo ${vigente.modelo}`, vigente.proveedor_nombre && `proveedor: ${vigente.proveedor_nombre}`].filter(Boolean).join(" · ")}
            </div>
          )}
          {puede.renombrar && panel !== "nombre" && <div>{cambiar(() => { setNombreNuevo(m.nombre); abrirPanel("nombre"); }, "corregir el nombre")}</div>}
          {panel === "nombre" && (
            <div className="corregir-nombre" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
              <input aria-label="Nombre del material" value={nombreNuevo} maxLength={200} disabled={ocupado} onChange={e => setNombreNuevo(e.target.value)} style={{ ...inputStyle, flex: "1 1 240px" }} />
              <Button variant="primary" size="md" disabled={ocupado || !nombreNuevo.trim() || nombreNuevo.trim() === m.nombre} onClick={() => hacer(() => renombrar(m, nombreNuevo.trim(), quien))}>Guardar el nombre</Button>
              <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>Dejarlo como está</Button>
            </div>
          )}

          {tiene.nombre && (
            <div className="quien-lo-tiene" role="status" style={{ fontSize: 12.5, lineHeight: 1.45, borderRadius: 8, padding: "7px 10px", margin: "10px 0 0",
              background: tiene.yo ? colors.brandSoft : colors.bg, color: tiene.yo ? colors.brand : colors.inkSoft }}>
              {tiene.yo ? <><b>Te toca a vos:</b> {tiene.nota}.</> : <>Lo tiene <b>{tiene.nombre}</b>{tiene.nota ? `: ${tiene.nota}` : ""}.</>}
            </div>
          )}
          {m.estado === "anulado" && (
            <div role="status" style={{ fontSize: 12.5, lineHeight: 1.45, borderRadius: 8, padding: "7px 10px", margin: "10px 0 0", background: colors.neutralSoft, color: colors.inkSoft }}>
              <b>Anulado</b> por {m.anulado_nombre || "—"} el {fechaYHora(m.anulado_at)}: {m.anulado_motivo}
            </div>
          )}

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            {dato("DE QUÉ RUBRO",
              referencia.rubros.length
                ? <>{referencia.rubros.map(r => <div key={r.id} className="rubro-del-material">{r.numero}{r.numero && r.nombre ? " · " : ""}{r.nombre}</div>)}</>
                : <span style={{ color: colors.muted, fontWeight: 500 }}>Sin rubro</span>,
              "",
              puede.rubros && !!rubrosDeLaObra.length && !rubrosTocados && cambiar(abrirRubros, referencia.rubros.length ? "cambiar en el presupuesto" : "elegir en el presupuesto"))}
            {dato("QUIÉN LO REVISA", m.revisor_nombre || <span style={{ color: colors.muted, fontWeight: 500 }}>Todavía nadie</span>, delRevisor,
              puede.cambiarRevisor && cambiar(() => { setOtro({ para: "", paraNombre: "", paraEmpresa: "" }); abrirPanel("revisor"); }))}
            {dato("PARA CUÁNDO", m.fecha_limite ? fechaCorta(m.fecha_limite, hoy) : <span style={{ color: colors.muted, fontWeight: 500 }}>—</span>, delPlazo,
              puede.cambiarFecha && cambiar(() => { setFechaNueva(fechaDeAntes); abrirPanel("fecha"); }))}
            {dato("EL CLIENTE",
              puede.conCliente
                ? <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input type="checkbox" aria-label="También lo aprueba el cliente" checked={!!m.con_cliente} disabled={ocupado} onChange={e => hacer(() => marcarConCliente(m, e.target.checked, quien))} />
                    También lo aprueba el cliente
                  </label>
                : m.con_cliente ? "También lo aprueba el cliente" : "No lo aprueba el cliente",
              delCliente)}
          </div>

          {panel === "fecha" && (
            <div className="cambiar-fecha" style={{ marginTop: 10, background: colors.bg, borderRadius: 8, padding: 10 }}>
              <span style={etiqueta}>¿Para cuándo se necesita la respuesta?</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <input type="date" aria-label="Fecha nueva" value={fechaNueva} disabled={ocupado} onChange={e => setFechaNueva(e.target.value)} style={{ ...inputStyle, width: 180, background: "#fff" }} />
                <Button variant="primary" size="md" disabled={ocupado || !esFecha(fechaNueva) || fechaNueva === fechaDeAntes} onClick={() => hacer(() => cambiarFecha(m, fechaNueva, quien))}>Cambiar la fecha</Button>
                <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>Dejarla como está</Button>
              </div>
            </div>
          )}
          {panel === "revisor" && (
            <div className="cambiar-revisor" style={{ marginTop: 10, background: colors.bg, borderRadius: 8, padding: 10 }}>
              <span style={etiqueta}>¿Quién lo revisa ahora?</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <select aria-label="Quién lo revisa ahora" value={otro.para} onChange={e => setOtro(o => ({ ...o, para: e.target.value }))} style={{ ...inputStyle, flex: "1 1 220px", background: "#fff" }}>
                  <option value="">Elegí…</option>
                  <optgroup label="Del equipo">{usuarios.filter(u => String(u.id) !== String(m.revisor_id)).map(u => <option key={u.id} value={`u:${u.id}`}>{u.name} · {rolInfo(u.role).label}</option>)}</optgroup>
                  {externos.some(a => String(a.id) !== String(m.acceso_id)) && (
                    <optgroup label="Externos con enlace en este proyecto">{externos.filter(a => String(a.id) !== String(m.acceso_id)).map(a => <option key={a.id} value={`x:${a.id}`}>{a.nombre}{a.empresa ? ` · ${a.empresa}` : ""}</option>)}</optgroup>
                  )}
                  <option value="otra">Otra persona, por su nombre…</option>
                </select>
                {otro.para === "otra" && (
                  <>
                    <input aria-label="Nombre" value={otro.paraNombre} maxLength={200} placeholder="Nombre" onChange={e => setOtro(o => ({ ...o, paraNombre: e.target.value }))} style={{ ...inputStyle, flex: "1 1 150px", background: "#fff" }} />
                    <input aria-label="Empresa" value={otro.paraEmpresa} maxLength={200} placeholder="Empresa (opcional)" onChange={e => setOtro(o => ({ ...o, paraEmpresa: e.target.value }))} style={{ ...inputStyle, flex: "1 1 150px", background: "#fff" }} />
                  </>
                )}
                <Button variant="primary" size="md" disabled={ocupado || !otroRevisor.nombre} onClick={() => hacer(() => cambiarRevisor(m, otroRevisor, quien))}>Cambiar</Button>
                <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>No cambiar</Button>
              </div>
            </div>
          )}
        </div>

        {/* ── La cantidad final, y la del presupuesto al lado ── */}
        {(m.estado !== "anulado" || m.cantidad_final != null || m.medido != null) && (
          <CantidadFinal key={`${m.id}-${m.estado === "anulado"}`} material={m} referencia={referencia} conPresupuesto={!!delProyecto && obraId != null && !sinLeerElPresupuesto} sinLeer={sinLeerElPresupuesto} puede={puede.cantidad} quien={quien}
            onDondeVa={onDondeVa ? pedido => onDondeVa(m, pedido) : undefined}
            onGuardada={nuevo => { setDatos(d => (d ? { ...d, material: { ...d.material, ...nuevo } } : d)); cargarMaterial(m.id).then(f => { if (!f.error) setDatos(d => (d ? { ...d, movimientos: f.movimientos } : d)); }); onCambio?.(); }} />
        )}

        {/* ── Lo presentado, y la respuesta de quien lo revisa ── */}
        {vigente && (
          <div className="lo-presentado" style={caja}>
            <div style={{ ...titulo, marginBottom: 6 }}>
              LO PRESENTADO · {presentacionDice(vigente.numero).toUpperCase()} · {diaDe(vigente.created_at, hoy).toUpperCase()}{vigente.presentado_nombre ? ` · ${vigente.presentado_nombre.toUpperCase()}` : ""}
            </div>
            {presentado(vigente, suyos.presentados)}
            {puede.adjuntarALaPresentacion && (
              <div style={{ marginTop: 7 }}><button type="button" style={enlace} disabled={ocupado} onClick={() => pedirArchivos(false)}><Paperclip size={11} style={{ verticalAlign: -1 }} /> Agregar la ficha, fotos u otros archivos</button></div>
            )}

            <div style={{ ...titulo, margin: "14px 0 0" }}>LA RESPUESTA DE QUIEN LO REVISA</div>
            {vigente.respuesta && respuestaDe(vigente, suyos.deLaRespuesta, puede.adjuntarALaRespuesta)}
            {vigente.respuesta && <div style={{ fontSize: 11, color: colors.muted, marginTop: 5 }}>No se corrige ni se borra: si cambia algo, se presenta de nuevo y esta queda a la vista.</div>}
            {m.estado === "en_revision" && !seResponde && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 6 }}>Todavía no respondió.</div>}
            {m.estado === "anulado" && !vigente.respuesta && <div style={{ fontSize: 12.5, color: colors.muted, marginTop: 6 }}>Se anuló antes de que llegara la respuesta.</div>}
            {seResponde && (
              <>
                <div style={{ fontSize: 12, color: colors.inkSoft, margin: "5px 0 8px", lineHeight: 1.5 }}>
                  {deOtro
                    ? <>Todavía no respondió. Si {m.revisor_nombre || "quien lo revisa"} contestó por WhatsApp, por teléfono o mirando la muestra en la obra, tocá lo que dijo y anotá por dónde llegó.</>
                    : "Te toca a vos. Tocá tu respuesta."}
                </div>
                {deOtra && (
                  <div role="note" className="de-otra-presentacion" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 7, padding: "6px 9px", marginBottom: 8, lineHeight: 1.5 }}>
                    Esto lo habías empezado a escribir para la presentación anterior, y después se presentó de nuevo. La respuesta que habías elegido no vale para esta: elegila otra vez. El texto quedó guardado: revisalo antes de guardar.
                    {!escrito.respuesta && <> <button type="button" style={enlace} disabled={ocupado} onClick={descartarRespuesta}>Descartar el texto</button></>}
                  </div>
                )}
                <div className="las-cuatro-respuestas" role="radiogroup" aria-label="La respuesta" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 8 }}>
                  {Object.entries(RESPUESTAS).map(([id, r]) => {
                    const t = TONO_DE_LA_RESPUESTA[id];
                    const elegida = escrito.respuesta === id;
                    return (
                      <button key={id} type="button" role="radio" aria-checked={elegida} disabled={ocupado} onClick={() => elegirRespuesta(id)}
                        style={{ textAlign: "left", border: `1.5px solid ${t.color}`, background: elegida ? t.fondo : "#fff", borderRadius: 9, padding: "9px 12px", cursor: "pointer", fontFamily: colors.font,
                          boxShadow: elegida ? `inset 0 0 0 1.5px ${t.color}` : "none" }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: t.color }}>{r.dice}</div>
                        <div style={{ fontSize: 11.5, color: colors.inkSoft, marginTop: 1, lineHeight: 1.4 }}>{r.quiere}</div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {seResponde && escrito.respuesta && (
              <div className="responder" style={{ border: `1.5px solid ${colors.brand}`, borderRadius: 9, padding: 12, marginTop: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, flex: 1 }}>{deOtro ? "La respuesta que llegó" : "Tu respuesta"}: {RESPUESTAS[escrito.respuesta].dice}</span>
                  <button type="button" style={{ ...enlace, color: colors.muted }} disabled={ocupado} onClick={descartarRespuesta}>Descartar</button>
                </div>
                {deOtro && (
                  <div style={{ background: colors.bg, borderRadius: 8, padding: 10, marginBottom: 8 }}>
                    <span style={etiqueta}>¿Por dónde llegó?</span>
                    <Opciones nombre="Por dónde llegó" valor={escrito.porDonde} opciones={MEDIOS.map(x => [x.id, x.dice])} onElegir={v => setEscrito(e => ({ ...e, porDonde: v }))} />
                    <span style={{ ...etiqueta, marginTop: 9 }}>¿Quién la dio? <span style={{ fontWeight: 400, color: colors.muted }}>(si no fue {m.revisor_nombre || "quien lo revisa"})</span></span>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <input aria-label="Quién la dio" value={escrito.deNombre} maxLength={200} placeholder={m.revisor_nombre || "Nombre"} onChange={e => setEscrito(x => ({ ...x, deNombre: e.target.value }))} style={{ ...inputStyle, flex: "1 1 160px", background: "#fff" }} />
                      <input aria-label="Empresa de quien la dio" value={escrito.deEmpresa} maxLength={200} placeholder="Empresa (opcional)" onChange={e => setEscrito(x => ({ ...x, deEmpresa: e.target.value }))} style={{ ...inputStyle, flex: "1 1 160px", background: "#fff" }} />
                    </div>
                  </div>
                )}
                <label style={{ display: "block", marginBottom: 8 }}>
                  <span style={etiqueta}>{RESPUESTAS[escrito.respuesta].pide || "Comentario"}{escrito.respuesta === "aprobado" && <span style={{ fontWeight: 400, color: colors.muted }}> (si aplica)</span>}</span>
                  <textarea aria-label="Texto de la respuesta" rows={3} value={escrito.texto} onChange={e => { yaEsDeEsta(); setEscrito(x => ({ ...x, texto: e.target.value })); }}
                    placeholder={deOtro ? "Tal como lo dijo, sin resumir." : ""} style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }} /></label>
                <div style={{ marginBottom: 8 }}>
                  <ArchivosPorSubir nombre="Archivos de la respuesta" boton={deOtro ? "Agregar la captura o el archivo" : "Agregar un archivo"} archivos={adjuntos} disabled={ocupado}
                    onSumar={(buenos, rechazos) => { if (buenos.length) setAdjuntos(a => [...a, ...buenos]); setAviso(rechazos.join(" ")); }}
                    onQuitar={i => setAdjuntos(a => a.filter((_, j) => j !== i))} />
                </div>
                <div style={{ fontSize: 11, color: colors.muted, marginBottom: 8, lineHeight: 1.5 }}>La respuesta no se corrige ni se borra: si cambia algo, se presenta de nuevo.</div>
                {faltaResponder && <div role="status" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{faltaResponder}</div>}
                <Button variant="primary" size="md" disabled={ocupado || !!faltaResponder} onClick={responderAhora}>{ocupado ? "Guardando…" : deOtro ? "Registrar la respuesta" : "Guardar mi respuesta"}</Button>
              </div>
            )}
          </div>
        )}

        {/* ── El cliente ── */}
        {datos.sinRegistro && m.con_cliente && <div role="status" className="sin-registro" style={{ fontSize: 12, color: colors.warning, background: colors.warningSoft, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{SIN_REGISTRO}</div>}
        {m.con_cliente && cliente && cliente.estado !== "todavia_no" && (
          <div className={`el-cliente cliente-${cliente.estado}`} style={caja}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={titulo}>EL CLIENTE</span>
              {cliente.estado === "aprobado" && <Insignia tono={{ color: "#fff", fondo: TONO_DEL_CLIENTE.color }}>LO APROBÓ</Insignia>}
              {cliente.estado === "observado" && <Insignia tono={{ color: "#fff", fondo: TONO.observado.color }}>LO OBSERVÓ</Insignia>}
              {cliente.estado === "pendiente" && <Insignia tono={TONO_DEL_CLIENTE}>TODAVÍA NO CONTESTÓ</Insignia>}
              {cliente.estado === "falta_pedir" && <Insignia tono={TONO_DEL_CLIENTE}>FALTA PEDÍRSELO</Insignia>}
            </div>
            <div style={{ fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.55, marginTop: 5 }}>
              {cliente.estado === "falta_pedir" && (cliente.retirado
                ? "El pedido que tenía se retiró. Ya tiene la aprobación de quien lo revisa: falta pedírselo de nuevo."
                : "Ya tiene la aprobación de quien lo revisa: falta pedirle la suya.")}
              {cliente.estado === "pendiente" && (
                <>Se le pidió{cliente.pedida_at ? ` el ${fechaYHora(cliente.pedida_at)}` : ""}{cliente.vence_el ? <>, con plazo hasta el <b style={{ color: situacion.vencido ? colors.danger : colors.ink }}>{fechaCorta(cliente.vence_el, hoy)}</b></> : ", sin fecha límite"}. Contesta desde su enlace.</>
              )}
              {(cliente.estado === "aprobado" || cliente.estado === "observado") && (
                <>
                  {cliente.nota && <div className="lo-que-dijo-el-cliente" style={{ fontSize: 13.5, color: colors.ink, whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginBottom: 3 }}>«{cliente.nota}»</div>}
                  <span>{fechaYHora(cliente.cuando)} · desde su enlace</span>
                  {cliente.estado === "observado" && <div style={{ marginTop: 4 }}>Se presenta de nuevo con lo que pidió, o se le vuelve a pedir si ya está resuelto.</div>}
                </>
              )}
            </div>
            {panel === "cliente" && (
              <div className="pedirle-al-cliente" style={{ background: colors.bg, borderRadius: 8, padding: 10, marginTop: 9 }}>
                <label style={{ display: "block", marginBottom: 8 }}><span style={etiqueta}>¿Qué se le dice? <span style={{ fontWeight: 400, color: colors.muted }}>(lo lee en su enlace)</span></span>
                  <textarea aria-label="Lo que se le dice al cliente" rows={3} value={alCliente.descripcion} onChange={e => setAlCliente(x => ({ ...x, descripcion: e.target.value }))} style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5, background: "#fff" }} /></label>
                <label style={{ display: "block", marginBottom: 8 }}><span style={etiqueta}>¿Hasta cuándo tiene para contestar? <span style={{ fontWeight: 400, color: colors.muted }}>(si aplica)</span></span>
                  <input type="date" aria-label="Hasta cuándo tiene el cliente" value={alCliente.hasta} onChange={e => setAlCliente(x => ({ ...x, hasta: e.target.value }))} style={{ ...inputStyle, width: 180, background: "#fff" }} /></label>
                <div style={{ fontSize: 11, color: colors.muted, marginBottom: 8, lineHeight: 1.5 }}>
                  Es el pedido de aprobación de siempre: entra un punto al checklist del proyecto con el número y el nombre del material, y el cliente ve en su enlace lo que le escribas acá
                  {suyos.presentados.length ? (suyos.presentados.length === 1 ? " y el archivo de esta presentación" : ` y los ${suyos.presentados.length} archivos de esta presentación`) : " (esta presentación no tiene archivos)"}.
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <Button variant="primary" size="md" disabled={ocupado} onClick={pedirle}><Send size={13} /> {ocupado ? "Pidiendo…" : "Pedirle la aprobación"}</Button>
                  <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>Todavía no</Button>
                </div>
              </div>
            )}
          </div>
        )}

        {situacion.id === "aprobado" && (
          <div className="aprobado-del-todo" role="status" style={{ fontSize: 13, fontWeight: 700, color: colors.success, background: colors.successSoft, border: `1px solid ${colors.successBorder}`, borderRadius: colors.radiusMd, padding: "10px 14px", marginBottom: 10 }}>
            {m.con_cliente ? "Aprobado por la revisión técnica y por el cliente." : "Aprobado por la revisión técnica. No hace falta la aprobación del cliente."}
            {m.estado === "aprobado_con_observaciones" && <span style={{ fontWeight: 500 }}> Va respetando las observaciones de arriba.</span>}
          </div>
        )}

        {/* ── Lo que se puede hacer ── */}
        <div className="acciones" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          {puede.presentar && panel !== "presentar" && <Button variant="primary" size="md" disabled={ocupado} onClick={empezarAPresentar}><Send size={13} /> Presentar</Button>}
          {puede.pedirAlCliente && panel !== "cliente" && (
            <Button variant={cliente?.estado === "observado" ? "outline" : "primary"} size="md" disabled={ocupado} onClick={empezarAPedirle}>{cliente?.estado === "observado" || cliente?.retirado ? "Volver a pedírselo al cliente" : "Pedirle la aprobación al cliente"}</Button>
          )}
          {puede.presentarDeNuevo && panel !== "presentar" && (
            <Button variant={m.estado === "para_reenviar" || cliente?.estado === "observado" ? "primary" : "outline"} size="md" disabled={ocupado} onClick={empezarAPresentar}><RotateCcw size={13} /> Presentar de nuevo</Button>
          )}
          <Button variant="outline" size="md" onClick={constancia}><FileDown size={13} /> Constancia en PDF</Button>
          {puede.anular && <button type="button" style={{ ...enlace, color: colors.danger, marginLeft: "auto" }} disabled={ocupado} onClick={() => abrirPanel("anular")}>Anular el material</button>}
        </div>

        {panel === "presentar" && b && (
          <div className="presentar" style={{ ...caja, border: `1.5px solid ${colors.brand}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, flex: 1 }}>{m.estado === "por_presentar" ? "Presentar" : `Presentar de nuevo · ${presentacionDice(Number(m.presentacion_numero) + 1)}`}</span>
              <button type="button" style={{ ...enlace, color: colors.muted }} disabled={ocupado} onClick={() => dejarDePresentar(true)}>Descartar</button>
            </div>
            <div style={{ fontSize: 11.5, color: colors.muted, lineHeight: 1.5, marginBottom: 9 }}>
              {m.estado === "por_presentar" ? "Lo que escribís queda en este aparato hasta que lo presentes." : "Va con el mismo número de material. Parte de lo presentado antes: cambiá lo que haga falta. Lo anterior queda a la vista."}
            </div>
            <Presentacion b={b} poner={cambio => setB(x => ({ ...x, ...cambio }))} equipo={usuarios} externos={externos} proveedores={delProyecto?.proveedores || []} hoy={hoy}
              archivos={porSubir} ocupado={ocupado} correo={correo} aQuienNombre={aQuien?.nombre || ""} lista={`proveedores-del-material-${m.id}`}
              onSumarArchivos={(buenos, rechazos) => { if (buenos.length) setPorSubir(a => [...a, ...buenos]); setAviso(rechazos.join(" ")); }}
              onQuitarArchivo={i => setPorSubir(a => a.filter((_, j) => j !== i))} />
            {m.estado === "en_revision" && <div role="note" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 7, padding: "6px 9px", marginBottom: 7, lineHeight: 1.5 }}>Lo presentado antes todavía no tiene respuesta: queda a la vista, sin respuesta, y se revisa esto.</div>}
            {pedidoAbierto && <div role="note" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 7, padding: "6px 9px", marginBottom: 7, lineHeight: 1.5 }}>El cliente tiene un pedido de aprobación abierto por lo presentado antes: al presentar de nuevo se retira, y se le pide otra vez cuando esto esté aprobado.</div>}
            {cliente?.estado === "aprobado" && <div role="note" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 7, padding: "6px 9px", marginBottom: 7, lineHeight: 1.5 }}>El cliente ya aprobó lo presentado antes. Esa aprobación queda con esa presentación: por esta se le pide otra vez cuando esté aprobada.</div>}
            {avisosAlPresentar(b, { archivos: porSubir.length, hoy }).map(a => <div key={a} role="note" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 7, padding: "6px 9px", marginBottom: 7, lineHeight: 1.5 }}>{a}</div>)}
            {faltaPresentar && <div role="status" style={{ fontSize: 11.5, color: colors.warning, marginBottom: 8 }}>{faltaPresentar}</div>}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Button variant="primary" size="md" disabled={ocupado || !!faltaPresentar} onClick={presentarAhora}><Send size={13} /> {ocupado ? "Presentando…" : "Presentar"}</Button>
              <Button variant="secondary" size="md" disabled={ocupado} onClick={() => dejarDePresentar(false)}>Todavía no</Button>
            </div>
          </div>
        )}

        {panel === "anular" && (
          <div className="motivo-anular" style={caja}>
            <label><span style={etiqueta}>¿Por qué se anula? Queda escrito en el material, que no se borra y conserva su número.</span>
              <textarea aria-label="Motivo" rows={2} value={motivo} onChange={e => setMotivo(e.target.value)} style={{ ...inputStyle, resize: "vertical" }} /></label>
            {pedidoAbierto && <div role="note" style={{ fontSize: 11.5, color: colors.warning, marginTop: 6 }}>El cliente tiene un pedido de aprobación abierto por este material: al anular se retira.</div>}
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <Button variant="danger" size="md" disabled={ocupado || !motivo.trim()} onClick={anularlo}>Anular el material</Button>
              <Button variant="secondary" size="md" disabled={ocupado} onClick={() => setPanel(null)}>No anular</Button>
            </div>
          </div>
        )}

        {aviso && <div role="alert" style={{ fontSize: 12, color: colors.danger, background: colors.dangerSoft, borderRadius: 8, padding: "8px 11px", marginBottom: 10, lineHeight: 1.5 }}>{aviso}</div>}

        {/* ── Lo presentado antes ── */}
        {!!anteriores.length && (
          <div className="antes" style={caja}>
            <div style={{ ...titulo, marginBottom: 4 }}>ANTES</div>
            {anteriores.map(p => {
              const deAntes = archivosDe(p, archivos);
              return (
                <div key={p.id} className="presentacion-anterior" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "9px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
                  <span style={numerito}>{p.numero}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: colors.inkSoft }}>{presentacionDice(p.numero)} · {diaDe(p.created_at, hoy)}{p.presentado_nombre ? ` · ${p.presentado_nombre}` : ""}</span>
                      {!p.respuesta && <Insignia>SIN RESPUESTA</Insignia>}
                    </div>
                    {presentado(p, deAntes.presentados)}
                    {p.respuesta ? respuestaDe(p, deAntes.deLaRespuesta, false) : <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 4 }}>Se presentó de nuevo antes de que llegara la respuesta.</div>}
                    {(() => {
                      // Lo que el cliente contestó sobre ESTA presentación: queda con ella aunque después se haya presentado otra.
                      const suyo = clienteDeLaPresentacion(p, presentaciones.find(x => Number(x.numero) === Number(p.numero) + 1), aprobaciones);
                      return suyo ? <div className="cliente-de-antes" style={{ fontSize: 12, color: suyo.estado === "aprobado" ? colors.success : suyo.estado === "observado" ? "#6D28D9" : colors.muted, fontWeight: suyo.estado === "sin_respuesta" ? 400 : 600, marginTop: 6, lineHeight: 1.5 }}>{clienteDeAntesDice(suyo)}</div> : null;
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── La historia ── */}
        <div className="historia" style={{ ...caja, background: "transparent" }}>
          <div style={{ ...titulo, marginBottom: 5 }}>HISTORIA</div>
          {movimientos.map(x => (
            <div key={x.id} style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.6 }}>
              <span style={{ color: colors.muted }}>{fechaYHora(x.created_at)}</span> · <b style={{ fontWeight: 600 }}>{x.autor_nombre || "—"}</b> {movimientoDice(x, hoy)}
            </div>
          ))}
        </div>
      </div>

      {rubrosTocados && (
        <div className="presupuesto-al-costado" style={alCostado}>
          <Suspense fallback={<div style={{ fontSize: 12, color: colors.muted, padding: 12 }}>Cargando el presupuesto…</div>}>
            <Presupuesto rubros={rubrosDeLaObra} busca={buscaRubro} onBusca={setBuscaRubro} sinPrecios marcas={marcas} debajo={debajo}
              eligiendo={{ texto: "Tocá los rubros de este material. Se pueden elegir varios; tocar uno elegido lo quita. Al ocultar, se guarda." }}
              onElegir={tocarRubro} onCerrar={cerrarRubros} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
