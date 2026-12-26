import { useState, useEffect, useCallback, useRef, lazy, Suspense } from "react";
import { Plus, Camera, ImagePlus, Check, X, Eye, RotateCcw, ChevronLeft, ChevronRight, ClipboardList, AlertTriangle, MessageCircleQuestion, Lock, ListChecks, FileText } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { esProyecto } from "../leads/pipeline";
import {
  ESTADOS_OBS, PRIORIDADES_OBS, ORIGENES_OBS, ABIERTAS_OBS,
  cargarObservaciones, crearObservacion, guardarObservacion, borrarObservacion,
  marcarResuelta, verificar, reabrir, subirFotoObs, borrarFotoObs, enlacesDeFotosObs, asignarResponsables,
  notasDe, anotar, diasAbierta, resumenObservaciones, ordenarObservaciones, responsablesDe,
  cargarRecorridas, crearRecorrida, TIPOS_RECORRIDA,
} from "./observaciones";
import FotosAlVuelo from "./FotosAlVuelo";
import VisorFotos from "../../components/VisorFotos";
import PanelAvance from "./PanelAvance";
import PanelEntregas from "./PanelEntregas";
import EnlaceDelCliente from "./EnlaceDelCliente";
import { cuantasPorProyecto, teEsperanDice, pedidoDesdeObservacion, enLaObservacionDice } from "../consultas/reglas";
import { ENTREGA, esEntrega, estaCerrada, numerosDeLaLista, enOrdenDeNumero, vecinosDeLaFicha, esDe, losDe, SIN_RESPONSABLE, loQueVaEnCadaPantalla, listaQueSeAbre, elPunchListDeAcaDice, punchListPorProyecto, tieneElPunchList } from "./entrega/listaDeEntrega";
import { usePuntosDeLaLista } from "./entrega/datosDePuntos";
import { ESTADOS_DEL_PUNTO, ORDEN_DE_LOS_ESTADOS, estadoDelPunto, leFaltaAlPunto, cuantosPorEstado, enElSello, estaPorResolver, esUrgente, estaAtrasada, hastaCuando, atrasadasDice } from "./entrega/estadosDelPunto";
import { seVeEnLoQueFalta, lasCanceladas } from "./entrega/canceladas";
import { conSuNombre, enOrdenDeNombre } from "./entrega/nombreDeLaLista";
import { seBusca, tieneEseNombre, alBuscar, encontradasDice } from "./entrega/buscarActividades";
import { categoriaDe, categoriasDeLaLista, esDeLaCategoria, categoriaDice } from "./entrega/categorias";
import { FOTO_ENTERA } from "./entrega/fotoEntera";

// El CDE: las observaciones sobre los planos y las fotos, con pines y dibujos.
// Va detrás de su permiso (`cde.ver`) y se carga solo cuando se usa.
const PlanosDelProyecto = lazy(() => import("./planos/PlanosDelProyecto"));
const EnElPlano = lazy(() => import("./planos/EnElPlano"));

// LAS CONSULTAS AL DISEÑADOR VAN ACÁ ADENTRO (Hernán, 13/12/2026: «Consultas y
// observaciones son distintos?? Podrían se rio mismo no?»; y el 14/12, de tres
// maneras dibujadas, «La A»): una pestaña más de cada proyecto, y sin entrada
// propia en el menú. No son lo mismo —la observación es algo que hay que
// arreglar en obra; la consulta, una pregunta al diseñador con su respuesta
// oficial—, pero una sale de la otra: desde una observación se consulta, y
// después cada una muestra a la otra. Es del CDE: va detrás de `cde.ver`.
const Consultas = lazy(() => import("../consultas/ModuloConsultas"));
const ConsultasDeLaObservacion = lazy(() => import("../consultas/ConsultasDeLaObservacion"));

// LA LISTA DE ENTREGA, O PUNCH LIST (Hernán, 16/12/2026: «Sí punch list»): lo que falta para entregar la
// obra. Arriba de su lista va su panel —cuánto falta, por responsable, el PDF, mandarla y cerrarla—.
//
// TIENE SU ENTRADA EN EL MENÚ, «Punch list» (Hernán, 16/12/2026: «quería decir que lo pongas en el menú
// principal… Digamos que las observaciones son internas o con el cliente en recorrido. Punch list tiene
// otro esquema distinto»). Es ESTA MISMA pantalla, abierta con `punchList`: cada punto es una observación
// de obra —su foto de cómo estaba y de cómo quedó, quién lo arregla, su estado—, y escribirla dos veces
// sería tener dos lugares donde arreglar lo mismo. Con `punchList` se ven solo las listas de entrega y sus
// puntos, sin pestañas; sin él, quien tiene esa entrada ve solo los recorridos internos y con el cliente.
// Qué va en cada lado lo dice entrega/listaDeEntrega.js → loQueVaEnCadaPantalla. Es del CDE: lo abre `cde.ver`
// o su interruptor propio, `cde.punchList` (22/12/2026: «el punch list lo debe ver el residente como opción en
// ajustes»). Quién tiene la entrada lo dice tieneElPunchList.
const PanelDeEntrega = lazy(() => import("./entrega/PanelDeEntrega"));
// El punch list desde un documento, con NOVA, y lo que se completa a mano después (22/12/2026, migración 520).
const DesdeUnDocumento = lazy(() => import("./entrega/DesdeUnDocumento"));
const TablaParaCompletar = lazy(() => import("./entrega/TablaParaCompletar"));
const FichaDelPunto = lazy(() => import("./entrega/FichaDelPunto"));
// El Externo se elige de una lista —los del proyecto y los proveedores de FOREMAN— o se escribe, y lo nuevo queda guardado.
const ElegirExterno = lazy(() => import("./entrega/ElegirExterno"));
const PaginaDelDocumento = lazy(() => import("./entrega/PaginaDelDocumento"));

// Observaciones de obra: lo que se ve en la recorrida y hay que arreglar.
//
// Está pensado para usarse caminando la obra con el teléfono en una mano: se
// elige la obra, se toca "+", se escribe una línea, se saca la foto y se
// sigue. Todo lo demás —responsable, fecha, prioridad— se puede poner después,
// sentado. Un formulario que pide seis campos parado frente al problema es un
// formulario que nadie usa y una observación que se pierde.
//
// Se cierra en dos pasos a propósito: quien arregla la marca RESUELTA, y quien
// va a mirar la marca VERIFICADA. Juntarlos en un botón es cómo se cierran
// cosas que siguen mal.

// Lo que se llena parado frente al problema, con el teléfono en una mano. Lo
// demás —cuándo se vio es hoy, el origen es la recorrida, si el cliente la ve
// se decide después— tiene un valor por defecto que acierta casi siempre y se
// cambia desde la observación ya creada. Cada campo de más en este formulario
// es una observación que no se anota.
const NUEVA = {
  titulo: "", detalle: "", ubicacion: "", prioridad: "media", origen: "recorrida",
  fecha_visto: new Date().toISOString().split("T")[0], fecha_limite: "",
  responsables: [], responsable_externo: "", visible_cliente: false,
  fotos: [],
};

const fichaRec = (puesta, color) => ({
  border: `1px solid ${puesta ? color : colors.border}`,
  background: puesta ? color : "#fff", color: puesta ? "#fff" : colors.inkSoft,
  borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600,
  cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap",
});

const COLOR = { danger: colors.danger, warning: colors.warning, success: colors.success, brand: colors.brand, muted: colors.muted, inkSoft: colors.inkSoft };
const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short" }) : "");

/**
 * @param consultas  lo de las consultas al diseñador, para quien tiene el CDE (si no, null):
 *   { esperan: [las que esperan algo de quien mira], gente: [a quién se le puede preguntar],
 *     nivel: leadId => nivel, pedido, onPedidoTomado, onCambio, onVerDocumento }
 * @param punchList    es la entrada «Punch list» del menú: solo las listas de entrega y sus puntos
 * @param abrir        con `punchList`, lo que se pidió desde otra pantalla: { leadId, observacionId? }; `onAbierto` avisa que ya se tomó
 * @param onPunchList  sin `punchList`: ({ leadId, observacionId? }) => lleva al punch list de ese proyecto
 * @param onCambio     con `punchList`: algo cambió adentro, y el número del menú se vuelve a contar (25/12/2026)
 */
export default function ModuloObservaciones({ currentUser, users = [], puede, nivelProyecto = () => null, consultas = null,
  punchList = false, abrir = null, onAbierto, onPunchList = null, onCambio = null }) {
  const [proyectos, setProyectos] = useState([]);
  const [lead, setLead] = useState(null);
  const [observaciones, setObservaciones] = useState([]);
  const [fotos, setFotos] = useState({});
  const [enlaces, setEnlaces] = useState({});
  const [notas, setNotas] = useState([]);
  const [sinTablas, setSinTablas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [abierta, setAbierta] = useState(null);
  const [nueva, setNueva] = useState(null);
  // EL PUNTO NUEVO DEL PUNCH LIST (Hernán, 23/12/2026: «el camino de agregar un item del punch list es muy largo, dos
  // páginas distintas»). «+ Punto» ya no abre un formulario y después la ficha: abre la ficha, vacía, y el punto se crea
  // solo al escribir qué falta. `puntoNuevo` es el número de esa página —cada «+ Otro punto» es otra—, o null si no hay
  // ninguna abierta; `paginaNueva`, la última que se abrió; `recienCreado`, el punto que se acaba de crear en ella.
  const [puntoNuevo, setPuntoNuevo] = useState(null);
  const [recienCreado, setRecienCreado] = useState(null);
  const paginaNueva = useRef(0);
  // Qué foto se está mirando a pantalla completa. Guarda la tira entera para
  // poder pasar del antes al después sin cerrar, que es la comparación por la
  // que existe el módulo.
  const [mirando, setMirando] = useState(null);
  const [responsables, setResponsables] = useState({});
  // La vuelta que se está mirando. null = todas.
  const [recorridas, setRecorridas] = useState([]);
  const [recorridaSel, setRecorridaSel] = useState(null);
  const [nuevaRec, setNuevaRec] = useState(null);
  // Las dos caras de la misma obra: lo que está mal y hay que arreglar, y
  // cómo va. Separadas porque son lo contrario una de la otra, y juntas
  // porque se miran en la misma visita.
  const [solapa, setSolapa] = useState("observaciones");
  const [verCerradas, setVerCerradas] = useState(false);
  // En «Punch list» no hay casilla: se elige qué estados mirar. De entrada, «Sin cerrar» (todo lo que no está cerrado ni cancelado).
  const [queEstado, setQueEstado] = useState("faltan");
  // DE QUIÉN SE VE LA LISTA (Hernán, 23/12/2026: «la lista por responsables»): se elige en el panel, en «Por responsable».
  // Vale para la lista en la que se eligió: al pasar a otra se vuelve a ver toda.
  const [deQuienSel, setDeQuienSel] = useState(null);
  // Y de qué categoría (Baños, Acabados…): { lista, categoria }. También vale solo para la lista donde se eligió.
  const [deCategoriaSel, setDeCategoriaSel] = useState(null);
  // Con el CDE, las observaciones sin pin de un plano se ven solo en la lista de su plano
  // (Hernán, 10/12/2026: «que se vean en el listado lateral, no afuera»). Acá se dice cuántas son.
  const [enSuPlano, setEnSuPlano] = useState([]);
  // El punch list de este proyecto, cuando se ve en su entrada del menú y no acá: sus listas y sus puntos.
  const [aparte, setAparte] = useState({ listas: [], puntos: [] });
  // De qué proyecto es lo que está cargado. Hasta que llega, en «Punch list» no se ofrece empezar una
  // lista: tocarlo un segundo antes de que aparezca la que ya existe sería abrir otra sin querer.
  const [cargadoDe, setCargadoDe] = useState(null);
  // En «Punch list», cuánto le falta al de cada proyecto: se dice en la lista de proyectos. `null`: todavía no llegó.
  const [deCadaProyecto, setDeCadaProyecto] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  // «Se borró la lista del 21 dic…»: lo dice la pantalla, porque el panel de esa lista ya no está.
  const [seBorro, setSeBorro] = useState("");
  // Se acaba de duplicar una lista (migración 525): { lista: la copia, frase }. Se dice mientras se mira la copia.
  const [seDuplico, setSeDuplico] = useState(null);
  const [nota, setNota] = useState("");
  // Las consultas al diseñador. Lo que se le pide a su lista —abrir una, o armar una nueva—;
  // si se está mirando la de todos los proyectos; y las que salieron de cada observación.
  const [pedidoDeConsulta, setPedidoDeConsulta] = useState(null);
  const [consultasDeTodos, setConsultasDeTodos] = useState(false);
  const [consultasDe, setConsultasDe] = useState({});
  // La observación a la que se llega desde su consulta («Ver la observación»).
  const [buscada, setBuscada] = useState(null);
  // En «Punch list»: el bloque «Desde un documento», cómo se ve la lista —la matriz, que es como se entra
  // (Hernán, 22/12/2026: «Debe ser una matriz»), o las tarjetas— y la página de un documento abierta.
  const [desdeDocumento, setDesdeDocumento] = useState(false);
  const [enTabla, setEnTabla] = useState(true);
  // EL BUSCADOR DE ACTIVIDADES (Hernán, 23/12/2026: «ponme un buscador de las actividades del punch list... por
  // nombre»). Al empezar a escribir se mira la lista entera —lo buscado puede estar cerrado—; al limpiar, lo de antes.
  const [busca, setBusca] = useState({ texto: "", antes: null });
  const buscarPorNombre = texto => {
    const b = alBuscar(busca, texto, queEstado);
    setBusca({ texto: b.texto, antes: b.antes });
    if (b.estado !== queEstado) setQueEstado(b.estado);
  };
  // Mientras suben las fotos elegidas de la galería: «Subiendo 2 de 5…».
  const [subiendo, setSubiendo] = useState("");
  const [paginaVista, setPaginaVista] = useState(null);
  const camRef = useRef(null);
  // Sin `capture`: la galería o Archivos del teléfono, para la foto que ya se
  // sacó o la que mandaron por WhatsApp.
  const galRef = useRef(null);
  const momentoRef = useRef("problema");

  // Dos permisos, no uno.
  //
  // ANOTAR lo que uno ve no cambia nada de nadie: es el registro de un hecho.
  // Pedirle nivel de "editar" al residente para que pueda levantar una fisura
  // —o sacarle la foto— es lo mismo que pedirle que no la anote, y después la
  // obra se entera del problema cuando ya está revocado encima.
  //
  // CERRAR es otra cosa: dar por buena la de otro, verificarla, borrarla. Eso
  // sigue necesitando nivel de editar, porque es lo que apaga la alarma.
  //
  // Y el responsable de una observación siempre puede trabajar la suya: subir
  // la foto de cómo quedó y marcarla resuelta, sea cual sea su nivel. Si no,
  // el que la arregla no puede decir que la arregló.
  const entra = !lead || !!nivelProyecto(lead.id);
  const editable = !lead || nivelProyecto(lead.id) === "editar";
  const puedeAnotar = entra;
  // El CDE: la pestaña «Planos» y, en cada observación, dónde está en el plano.
  const conPlanos = !!puede?.("cde.ver");
  // «Punch list», la entrada del menú: la tiene quien tiene el CDE o el interruptor del punch list solo
  // (22/12/2026). Son dos preguntas distintas: a quien tiene solo el punch list no se le abren la pestaña
  // «Planos» ni las consultas.
  const conPunchList = tieneElPunchList(puede);
  // Esta pantalla, abierta desde esa entrada: solo las listas de entrega.
  const enPunchList = !!punchList && conPunchList;
  // Y las consultas al diseñador: su pestaña y, en cada observación, las suyas.
  const conConsultas = conPlanos && !!consultas;
  const verAnteriores = currentUser?.role === "owner" || !!puede?.("cde.anteriores");
  const esMiObservacion = o => o?.responsable_id === currentUser.id
    || (responsables[o?.id] || []).some(r => String(r.usuario_id) === String(currentUser.id));

  // Las obras a las que esta persona entra. Se cargan una vez: la lista de
  // proyectos no cambia mientras se camina una obra.
  const [todos, setTodos] = useState([]);
  useEffect(() => {
    // El token del portal viene con el proyecto: sin él, el panel del enlace
    // no sabría si ya existe uno y ofrecería crear otro encima del que el
    // cliente ya tiene guardado.
    (async () => {
      const campos = "id,nombre,tunel,resultado,obra_id,es_lead";
      let { data, error } = await supabase.from("leads").select(`${campos},portal_token,portal_activo`).order("nombre");
      // Sin la 073 no existen esas dos columnas. Un módulo entero en blanco
      // por una migración que falta es peor que no tener el enlace todavía.
      if (error) ({ data } = await supabase.from("leads").select(campos).order("nombre"));
      setTodos((data || []).filter(l => l.resultado !== "perdido" && esProyecto(l)));
      setCargando(false);
    })();
  }, []);
  // Se filtra al pintar: los accesos llegan después que la lista.
  useEffect(() => { setProyectos(todos.filter(l => !!nivelProyecto(l.id))); }, [todos, nivelProyecto]);

  // El proyecto que está a la vista. Lo que llega tarde —la carga del proyecto del que ya se salió— no
  // pisa lo de este: en «Punch list» elegiría sola una lista de otra obra.
  const aLaVista = useRef(null);
  aLaVista.current = lead?.id ?? null;

  const cargar = useCallback(async () => {
    if (!lead?.id) return;
    const sigue = () => aLaVista.current === lead.id;
    const r = await cargarObservaciones(lead.id);
    // Las que se anotaron en un plano sin pin no van en esta lista: se ven en la de su plano. Solo
    // para quien ve los planos; y si no se puede saber cuáles son, se ven todas: nada queda escondido.
    // En «Punch list» no hace falta preguntarlo: de una lista de entrega se ven todos los puntos.
    let sinPin = new Set();
    if (conPlanos && !enPunchList && r.observaciones.length) {
      try {
        const { observacionesMarcadasEnPlanos } = await import("./planos/datosDePlanos");
        sinPin = (await observacionesMarcadasEnPlanos(r.observaciones.map(o => o.id))).sinPin;
      } catch { /* se ven todas */ }
    }
    const rec = await cargarRecorridas(lead.id);
    if (!sigue()) return;
    // QUÉ VA ACÁ Y QUÉ EN LA OTRA ENTRADA DEL MENÚ. El punch list tiene la suya: ahí van las listas de
    // entrega con sus puntos —todos, también los anotados en un plano sin pin—, y acá el resto. Quien no
    // tiene esa entrada lo sigue viendo todo acá.
    const va = loQueVaEnCadaPantalla(r.observaciones, rec.recorridas, { punchList: enPunchList, conPunchList, sinPin });
    const deAca = va.observaciones;
    // Las fotos, solo las de lo que se ve acá: pedir el enlace de las de toda la obra para mostrar una lista es esperar de más.
    const susFotos = Object.fromEntries(deAca.filter(o => r.fotos[o.id]?.length).map(o => [o.id, r.fotos[o.id]]));
    setEnSuPlano(va.enSuPlano);
    setAparte({ listas: va.listasAparte, puntos: va.puntosAparte });
    setSinTablas(r.sinTablas);
    setObservaciones(deAca);
    setFotos(susFotos);
    // Una lista y su copia son del mismo día: van por su nombre, «Opción A» antes que «Opción B».
    const enOrden = enOrdenDeNombre(va.recorridos);
    setRecorridas(enOrden);
    // En «Punch list» siempre hay una lista elegida —cuánto falta, el PDF y cerrarla son de UNA—: la que
    // se estaba mirando, o la más nueva que sigue abierta.
    if (enPunchList) setRecorridaSel(sel => (enOrden.some(x => x.id === sel) ? sel : listaQueSeAbre(enOrden)?.id ?? null));
    setCargadoDe(lead.id);
    const susEnlaces = await enlacesDeFotosObs(Object.values(susFotos).flat());
    if (!sigue()) return;
    setEnlaces(susEnlaces);
    const susResponsables = await responsablesDe(deAca.map(o => o.id));
    if (!sigue()) return;
    setResponsables(susResponsables);
    // El número de «Punch list» en el menú son todas las que están por resolver: lo que cambió acá lo mueve.
    if (enPunchList) onCambio?.();
  }, [lead?.id, conPlanos, conPunchList, enPunchList, onCambio]);
  useEffect(() => { cargar(); }, [cargar]);
  const cargado = cargadoDe != null && cargadoDe === lead?.id;

  // Lo que cada punto del punch list tiene además de la observación: el acuerdo con el cliente y de qué documento
  // y página salió (migración 520). Solo en «Punch list» y con una lista a la vista; fuera de ahí no se pide nada.
  const listaALaVista = enPunchList && recorridas.some(x => x.id === recorridaSel && esEntrega(x)) ? recorridaSel : null;
  const deLaListaALaVista = listaALaVista ? observaciones.filter(o => o.recorrida_id === listaALaVista) : [];
  const deLosPuntos = usePuntosDeLaLista(listaALaVista, deLaListaALaVista.map(o => o.id), deLaListaALaVista.map(o => o.estado).join());
  // Al cambiar de lista, el bloque de los documentos arranca cerrado.
  useEffect(() => { setDesdeDocumento(false); }, [listaALaVista]);
  const verPagina = (documentoId, pagina) => {
    const documento = deLosPuntos.documentos.find(d => String(d.id) === String(documentoId));
    if (documento) setPaginaVista({ documento, pagina: pagina || 1 });
  };

  // Las consultas que salieron de las observaciones de este proyecto. Van aparte: si no llegan,
  // la lista de observaciones sale igual.
  const leadId = lead?.id;
  const cargarConsultasDe = useCallback(async () => {
    if (!leadId || !conConsultas) { setConsultasDe({}); return; }
    try {
      const { consultasDeObservaciones } = await import("../consultas/datos");
      setConsultasDe(await consultasDeObservaciones(leadId));
    } catch { setConsultasDe({}); }
  }, [leadId, conConsultas]);
  useEffect(() => { cargarConsultasDe(); }, [cargarConsultasDe]);

  // Entrar a un proyecto y salir de él. Al entrar a OTRO proyecto no queda nada del anterior: ni la
  // recorrida elegida —es de aquella obra— ni lo que se estaba por anotar, que se guardaría en la
  // obra equivocada. Al volver al MISMO sigue como estaba: salir sin querer no borra lo escrito.
  const ultimoProyecto = useRef(null);
  const entrarA = useCallback(proyecto => {
    setObservaciones([]); setEnSuPlano([]); setAbierta(null);
    paginaNueva.current += 1; setPuntoNuevo(null); setRecienCreado(null);
    setAparte({ listas: [], puntos: [] }); setCargadoDe(null);
    setConsultasDe({}); setPedidoDeConsulta(null); setBuscada(null); setAviso(""); setSeBorro(""); setSeDuplico(null); setBusca({ texto: "", antes: null });
    setConsultasDeTodos(false);
    if (proyecto && String(proyecto.id) !== String(ultimoProyecto.current)) { setRecorridaSel(null); setNueva(null); setNuevaRec(null); setRecorridas([]); }
    if (proyecto) ultimoProyecto.current = proyecto.id;
    setLead(proyecto);
  }, []);
  const salir = () => entrarA(null);

  // Lo que se pidió desde Documentos: abrir una consulta, o preguntar sobre un documento. Va a la
  // pestaña «Consultas» de su proyecto; si el proyecto no está en esta lista, a la de todos.
  const pedidoDeAfuera = conConsultas ? consultas.pedido || null : null;
  useEffect(() => {
    if (!pedidoDeAfuera || cargando) return;
    const deCual = pedidoDeAfuera.leadId ?? pedidoDeAfuera.nueva?.leadId;
    const proyecto = todos.find(l => String(l.id) === String(deCual) && !!nivelProyecto(l.id)) || null;
    entrarA(proyecto);
    if (proyecto) setSolapa("consultas"); else setConsultasDeTodos(true);
    setPedidoDeConsulta(pedidoDeAfuera.abrir ? { abrir: pedidoDeAfuera.abrir } : { nueva: pedidoDeAfuera.nueva });
    consultas.onPedidoTomado?.();
  }, [pedidoDeAfuera, cargando, todos]);

  // Llegar a una observación desde su consulta: que se vea aunque esté cerrada, abierta y a la vista.
  useEffect(() => {
    if (!buscada || !lead) return;
    const es = o => String(o.id) === String(buscada);
    const o = observaciones.find(es);
    if (!o) {
      // Sin pin y anotada en un plano: está en la lista de su plano.
      if (enSuPlano.some(es)) { setSolapa("planos"); setBuscada(null); }
      // Es un punto de un punch list: se ve en su entrada del menú.
      else if (aparte.puntos.some(es) && onPunchList) { setBuscada(null); onPunchList({ leadId: lead.id, observacionId: buscada }); }
      // En «Punch list», con todo cargado y sin ese punto: ya no está en ninguna lista. No se lo sigue buscando.
      else if (enPunchList && cargado) setBuscada(null);
      return;
    }
    if (enPunchList) setQueEstado(antes => (antes === "faltan" && seVeEnLoQueFalta(o) ? antes : "todos"));
    else if (!ABIERTAS_OBS.includes(o.estado)) setVerCerradas(true);
    // Lo que se estaba buscando tampoco lo esconde.
    if (enPunchList) setBusca(b => (tieneEseNombre(o, b.texto) ? b : { texto: "", antes: null }));
    // En «Punch list» se va a la lista del punto; en Observaciones, a «Todas».
    setRecorridaSel(enPunchList ? o.recorrida_id : null); setSolapa("observaciones"); setAbierta(o.id); setBuscada(null);
    setTimeout(() => document.querySelector(`[data-observacion="${o.id}"]`)?.scrollIntoView({ block: "center" }), 80);
  }, [buscada, lead, observaciones, enSuPlano, aparte, cargado]);

  // EN «PUNCH LIST», LO QUE SE PIDIÓ DESDE OTRA PANTALLA —desde Observaciones, «Ir al punch list»—: entra a ese
  // proyecto y, si se pidió un punto, lo abre. Si el proyecto no está en la lista de esta persona, queda
  // en la lista de proyectos.
  useEffect(() => {
    if (!enPunchList || !abrir || cargando) return;
    const proyecto = todos.find(l => String(l.id) === String(abrir.leadId) && !!nivelProyecto(l.id)) || null;
    if (proyecto) {
      if (String(aLaVista.current) !== String(proyecto.id)) entrarA(proyecto);
      if (abrir.observacionId != null) setBuscada(abrir.observacionId);
    }
    onAbierto?.();
  }, [enPunchList, abrir, cargando, todos]);

  // Y EN SU LISTA DE PROYECTOS, cuáles tienen punch list y cuánto les falta. Se vuelve a pedir al salir de
  // un proyecto: lo que se anotó o se verificó adentro cambia la cuenta.
  const enLaLista = enPunchList && !lead;
  useEffect(() => {
    if (!enLaLista) return undefined;
    let vivo = true;
    import("./entrega/datosDelPunchList")
      .then(m => m.punchListsDeTodos())
      .then(r => { if (vivo) setDeCadaProyecto(punchListPorProyecto(r.listas, r.puntos, { sinPuntos: !!r.sinPuntos })); })
      .catch(() => { /* la lista de proyectos sale igual, sin la cuenta */ });
    return () => { vivo = false; };
  }, [enLaLista]);

  /** «Ver la observación», desde una consulta: va a su proyecto y la abre. */
  const verObservacion = ({ leadId: deCual, observacionId }) => {
    const proyecto = String(deCual) === String(lead?.id) ? lead : todos.find(l => String(l.id) === String(deCual) && !!nivelProyecto(l.id));
    if (!proyecto) return;
    if (proyecto !== lead) entrarA(proyecto);
    setSolapa("observaciones");
    setBuscada(observacionId);
  };
  /** ¿Esta persona entra a las observaciones de ese proyecto? Si no, la consulta no lleva a ella. */
  const entraAObservaciones = deCual => todos.some(l => String(l.id) === String(deCual) && !!nivelProyecto(l.id));

  /** «Consultar al diseñador»: arma la consulta con la observación puesta y, si está marcada en un plano, sobre ese plano. */
  async function consultarAlDisenador(o) {
    setOcupado(true);
    let documentoId = null;
    try {
      const { dondeEstaLaObservacion } = await import("./planos/datosDePlanos");
      documentoId = (await dondeEstaLaObservacion(o.id))?.documento?.id || null;
    } catch { /* sin plano: la consulta se arma igual */ }
    setOcupado(false);
    setPedidoDeConsulta({ nueva: pedidoDesdeObservacion(o, documentoId) });
    setSolapa("consultas");
  }
  const abrirConsulta = id => { setPedidoDeConsulta({ abrir: id }); setSolapa("consultas"); };
  // Cambió una consulta: se vuelven a contar las que esperan (el menú y esta lista) y las de cada observación.
  const alCambiarConsultas = useCallback(() => { consultas?.onCambio?.(); cargarConsultasDe(); }, [consultas?.onCambio, cargarConsultasDe]);
  const esperanPor = conConsultas ? cuantasPorProyecto(consultas.esperan || []) : {};
  const esperanEnTotal = conConsultas ? (consultas.esperan || []).length : 0;

  useEffect(() => {
    if (abierta) notasDe(abierta).then(setNotas); else setNotas([]);
  }, [abierta]);

  async function hacer(fn) {
    setOcupado(true); setAviso("");
    const err = await fn();
    setOcupado(false);
    if (typeof err === "string" && err) { setAviso(err); return false; }
    await cargar();
    return true;
  }

  // EL PUNTO NUEVO DEL PUNCH LIST lo crea su ficha, apenas se escribe qué falta: no hay formulario antes ni botón de guardar.
  // `pagina` es la que lo pidió: el punto se abre ahí solo si sigue abierta. Si ya se cerró, o se pasó a «+ Otro punto», queda
  // en la lista; y si no se pudo guardar, se dice acá, porque esa página ya no está para decirlo.
  async function crearElPunto({ titulo, ubicacion }, pagina) {
    const proyecto = lead;
    const rec = recorridas.find(x => x.id === recorridaSel);
    const sigue = () => paginaNueva.current === pagina && aLaVista.current === proyecto.id;
    const fallo = error => { if (!sigue()) setAviso(`No se pudo guardar el punto «${titulo}»: ${error}`); return { error }; };
    if (!rec || estaCerrada(rec)) return fallo("la lista está cerrada y ya no recibe puntos.");
    const res = await crearObservacion(proyecto, { ...NUEVA, titulo, ubicacion, obra_id: proyecto.obra_id || null,
      recorrida_id: rec.id, tipo_recorrida: rec.tipo || "interna",
      // En una lista de entrega cada punto lo ve el cliente: se camina con él.
      ...(esEntrega(rec) ? { visible_cliente: true } : {}),
      fecha_visto: rec.fecha || NUEVA.fecha_visto, responsable_id: "", responsable_nombre: null }, currentUser);
    if (res.error) return fallo(res.error);
    if (aLaVista.current !== proyecto.id) return { observacion: res.observacion };
    // Se ve enseguida, con su número, sin esperar a que vuelva a cargar todo.
    setObservaciones(antes => (antes.some(x => x.id === res.observacion.id) ? antes : [...antes, res.observacion]));
    // Un punto nuevo no queda escondido por lo que se estaba buscando: si su nombre no lo tiene, el buscador se limpia.
    if (!tieneEseNombre(res.observacion, busca.texto)) buscarPorNombre("");
    if (sigue()) { setRecienCreado(res.observacion); setAbierta(res.observacion.id); }
    cargar();
    return { observacion: res.observacion };
  }
  const abrirPuntoNuevo = () => { paginaNueva.current += 1; setAviso(""); setNueva(null); setAbierta(null); setRecienCreado(null); setPuntoNuevo(paginaNueva.current); };
  const cerrarLaFicha = () => { paginaNueva.current += 1; setAbierta(null); setRecienCreado(null); setPuntoNuevo(null); };

  const chip = (texto, color, titulo) => (
    <span title={titulo} style={{ fontSize: 9.5, fontWeight: 700, color: "#fff", background: COLOR[color] || (/^#/.test(color || "") ? color : colors.muted),
      borderRadius: 10, padding: "2px 7px", whiteSpace: "pre", textAlign: "center" }}>{texto}</span>
  );

  const volver = { background: "none", border: "none", color: colors.inkSoft, fontSize: 12.5, cursor: "pointer", fontFamily: colors.font, display: "flex", alignItems: "center", gap: 4, padding: 0, marginBottom: 10 };
  const cargandoConsultas = <div style={{ fontSize: 12, color: colors.muted, padding: 12 }}>Cargando…</div>;

  // ── Las consultas de todos los proyectos ─────────────────────────────────
  // La lista de un proyecto está en su pestaña. Esta es para lo que no entra ahí: mirarlas todas
  // juntas, las de un proyecto que todavía no llegó a esta lista y las que le hicieron a esta
  // persona en un proyecto al que no entra.
  if (!lead && consultasDeTodos && conConsultas) {
    return (
      <div style={{ fontFamily: colors.font }}>
        <button onClick={salir} style={volver}><ChevronLeft size={14} /> Observaciones</button>
        <Suspense fallback={cargandoConsultas}>
          <Consultas currentUser={currentUser} users={consultas.gente || []} nivelProyecto={consultas.nivel}
            pedido={pedidoDeConsulta} onPedidoTomado={() => setPedidoDeConsulta(null)} onCambio={alCambiarConsultas}
            onVerDocumento={consultas.onVerDocumento} onVerObservacion={verObservacion} entraAObservaciones={entraAObservaciones} />
        </Suspense>
      </div>
    );
  }

  // ── Elegir la obra ───────────────────────────────────────────────────────
  if (!lead) {
    const deTodos = conConsultas && (
      <button type="button" className="consultas-de-todos" onClick={() => setConsultasDeTodos(true)}
        style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: 12, marginTop: 10, textAlign: "left", cursor: "pointer", fontFamily: colors.font,
          background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
        <MessageCircleQuestion size={15} color={colors.muted} />
        {/* En el teléfono no entran lado a lado: el número baja a su renglón, como en los proyectos de arriba. */}
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "5px 10px" }}>
          <span style={{ flex: "1 1 200px", minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: colors.ink }}>Consultas de todos los proyectos</span>
            <span style={{ display: "block", fontSize: 11.5, color: colors.muted, marginTop: 1, lineHeight: 1.4 }}>Las de cada proyecto están adentro, en su pestaña «Consultas».</span>
          </span>
          {esperanEnTotal > 0 && <span className="consultas-que-esperan" style={{ fontSize: 11, fontWeight: 700, color: colors.brand, background: colors.brandSoft, borderRadius: 10, padding: "2px 8px", whiteSpace: "nowrap" }}>{teEsperanDice(esperanEnTotal)}</span>}
        </span>
        <ChevronRight size={15} color={colors.muted} style={{ flexShrink: 0 }} />
      </button>
    );
    const deCada = deCadaProyecto || {};
    const caja = { background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" };
    const globito = { fontSize: 11, fontWeight: 700, borderRadius: 10, padding: "2px 8px", whiteSpace: "nowrap" };
    const fila = l => {
      const suyo = enPunchList ? deCada[l.id] : null;
      return (
        <div key={l.id} onClick={() => entrarA(l)}
          style={{ display: "flex", alignItems: "center", gap: 10, padding: 12, borderTop: `1px solid ${colors.neutralSoft}`, cursor: "pointer", flexWrap: "wrap" }}>
          {enPunchList ? <ListChecks size={15} color={suyo ? colors.brand : colors.muted} /> : <ClipboardList size={15} color={colors.muted} />}
          <span style={{ flex: "1 1 160px", minWidth: 0, fontSize: 13.5, fontWeight: 600, color: colors.ink }}>{l.nombre}</span>
          {/* En «Punch list», cuánto le falta al de este proyecto. */}
          {suyo && (
            <span className="cuanto-le-falta" style={{ ...globito, color: suyo.completo ? colors.success : colors.brand, background: suyo.completo ? colors.successSoft : colors.brandSoft }}>
              {suyo.dice}
            </span>
          )}
          {/* Las consultas al diseñador que esperan algo de quien mira, en este proyecto. */}
          {!enPunchList && esperanPor[l.id] > 0 && (
            <span className="consultas-que-esperan" style={{ ...globito, color: colors.brand, background: colors.brandSoft }}>
              {teEsperanDice(esperanPor[l.id])}
            </span>
          )}
        </div>
      );
    };
    // En «Punch list», arriba los proyectos que ya tienen uno: entre cuarenta obras, los que importan son esos.
    const conLista = enPunchList ? proyectos.filter(l => deCada[l.id]) : [];
    const losDemas = enPunchList ? proyectos.filter(l => !deCada[l.id]) : proyectos;
    const titulito = { fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, margin: "0 2px 5px" };
    return (
      <div style={{ fontFamily: colors.font }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: colors.ink, marginBottom: 4 }}>{enPunchList ? "Punch list" : "Observaciones de obra"}</div>
        <div style={{ fontSize: 12, color: colors.muted, marginBottom: 14, lineHeight: 1.5 }}>
          {enPunchList
            ? "La lista de entrega: lo que falta para entregar la obra. Cada punto lleva su foto de cómo estaba y de cómo quedó, y quién lo arregla. Elegí el proyecto."
            : "Lo que se ve en la recorrida y hay que arreglar. Se anota con una foto y se cierra con otra."}
        </div>
        {cargando ? <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Cargando…</div>
          : !proyectos.length ? (
            <div style={{ textAlign: "center", color: colors.muted, padding: "50px 20px", fontSize: 13, background: colors.surface,
              border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
              <ClipboardList size={28} />
              Cuando un proyecto entre a Arquitectura o Construcción, aparece acá.
            </div>
          ) : (
            <>
              {conLista.length > 0 && (
                <div className="con-punch-list" style={{ marginBottom: 14 }}>
                  <div style={titulito}>CON PUNCH LIST</div>
                  <div style={caja}>{conLista.map(fila)}</div>
                </div>
              )}
              {losDemas.length > 0 && (
                <>
                  {enPunchList && conLista.length > 0 && <div style={titulito}>LOS DEMÁS PROYECTOS</div>}
                  {/* Recién cuando llegó la cuenta: antes no se sabe si alguno tiene. */}
                  {enPunchList && !conLista.length && deCadaProyecto && (
                    <div className="ninguno-tiene" style={{ fontSize: 12, color: colors.inkSoft, margin: "0 2px 8px", lineHeight: 1.5 }}>
                      Todavía ningún proyecto tiene punch list. Elegí uno para empezarlo.
                    </div>
                  )}
                  <div style={caja}>{losDemas.map(fila)}</div>
                </>
              )}
            </>
          )}
        {!cargando && deTodos}
      </div>
    );
  }

  if (sinTablas) {
    return (
      <div style={{ fontFamily: colors.font }}>
        <button onClick={salir} style={volver}>
          <ChevronLeft size={14} /> {enPunchList ? "Punch list" : "Observaciones"}
        </button>
        <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 14 }}>
          Falta correr la migración 062 para usar las observaciones de obra.
        </div>
      </div>
    );
  }

  // EN «PUNCH LIST» CADA PUNTO ESTÁ EN UNO DE CINCO ESTADOS (Hernán, 22/12/2026: «Diferencia bien»; entrega/estadosDelPunto.js),
  // y arriba de la lista se elige cuáles mirar. En Observaciones sigue la casilla de siempre.
  const estadoDe = o => estadoDelPunto(o, deLosPuntos.puntos[o.id] || {});
  const deQuien = enPunchList && deQuienSel && deQuienSel.lista === recorridaSel ? deQuienSel.nombre : null;
  // LAS CATEGORÍAS QUE HAY EN LA LISTA (Hernán, 23/12/2026: «categorías escritas y guardadas»), para elegir cuál mirar.
  // Si la que se miraba ya no tiene ningún punto, se vuelven a ver todas.
  const categoriasQueHay = enPunchList && recorridaSel
    ? categoriasDeLaLista(losDe(observaciones.filter(o => o.recorrida_id === recorridaSel), responsables, deQuien), deLosPuntos.puntos)
    : [];
  const deCategoria = deCategoriaSel && deCategoriaSel.lista === recorridaSel && categoriasQueHay.some(x => x.categoria === deCategoriaSel.categoria)
    ? deCategoriaSel.categoria : null;
  const seVe = o => (enPunchList
    ? (queEstado === "todos" || (queEstado === "faltan" ? leFaltaAlPunto(o) : estadoDe(o) === queEstado)) && (!deQuien || esDe(o, responsables, deQuien))
      && esDeLaCategoria(deLosPuntos.puntos[o.id], deCategoria) && tieneEseNombre(o, busca.texto)
    : verCerradas || ABIERTAS_OBS.includes(o.estado));
  // EL PUNCH LIST VA SIEMPRE EN EL ORDEN DE SUS NÚMEROS (Hernán, 26/12/2026: «Poner el listado en el mismo orden
  // siempre, debería ser en su orden numérico»). Observaciones sigue con lo que más aprieta primero.
  const lista = (enPunchList ? enOrdenDeNumero(observaciones) : ordenarObservaciones(observaciones))
    .filter(seVe)
    .filter(o => !recorridaSel || o.recorrida_id === recorridaSel);
  // LAS CANCELADAS, TAMBIÉN EN EL LISTADO (Hernán, 23/12/2026: «mostrar las actividades canceladas también en el
  // listado»). Mirando «Sin cerrar» se ven igual, cada una en el lugar de su número y tachada: no se hacen y no
  // cuentan, pero no se pierden de vista. Son las de lo mismo que se mira: esta lista, esa persona, esa categoría.
  const canceladasTambien = enPunchList && queEstado === "faltan"
    ? lasCanceladas(observaciones).filter(o => (!recorridaSel || o.recorrida_id === recorridaSel)
      && (!deQuien || esDe(o, responsables, deQuien)) && esDeLaCategoria(deLosPuntos.puntos[o.id], deCategoria) && tieneEseNombre(o, busca.texto))
    : [];
  // Todo lo que se ve, por número: lo de la lista y, entre medio, esas canceladas.
  const loQueSeVe = canceladasTambien.length ? enOrdenDeNumero([...lista, ...canceladasTambien]) : lista;
  // Las que no están acá porque se ven en la lista de su plano: las mismas que esta lista mostraría.
  const sinPinEnPlanos = enSuPlano
    .filter(seVe)
    .filter(o => !recorridaSel || o.recorrida_id === recorridaSel).length;
  const hoyISO = new Date().toISOString().split("T")[0];
  // El recorrido que se mira. Si es una lista de entrega, cada observación lleva su número en la lista; y si
  // está cerrado, ya no recibe observaciones: las que tiene se siguen resolviendo y verificando.
  const recorridoSel = recorridas.find(x => x.id === recorridaSel) || null;
  const cerradoSel = estaCerrada(recorridoSel);
  const entregaSel = conPunchList && esEntrega(recorridoSel) ? recorridoSel : null;
  const deLaEntrega = entregaSel ? observaciones.filter(o => o.recorrida_id === entregaSel.id) : [];
  const numeroEnLaLista = entregaSel ? numerosDeLaLista(deLaEntrega) : {};
  const enListaCerrada = o => estaCerrada(recorridas.find(x => x.id === o.recorrida_id));
  // LA FICHA: en «Punch list», el punto abierto se ve en su ficha y no en la tarjeta. Sin las tablas del punch
  // list (una base sin la 520) queda la tarjeta de siempre.
  const conFicha = enPunchList && !deLosPuntos.sinTablas;
  // El punto abierto. El que se acaba de crear en la página de un punto nuevo vale también mientras la lista vuelve a cargar.
  const laAbierta = abierta != null ? observaciones.find(x => x.id === abierta) || (recienCreado?.id === abierta ? recienCreado : null) : null;
  const fichaDe = conFicha ? laAbierta : null;
  // La página de un punto nuevo: la misma ficha, que arranca vacía.
  const fichaNueva = conFicha && puntoNuevo != null;
  // El anterior y el siguiente, entre los que se están viendo y en el orden de sus números. Si el punto abierto ya no
  // está entre ellos (se acaba de cerrar o de cancelar), son sus vecinos por número: se sigue de largo sin cerrar la ficha.
  const { anterior: anteriorDeLaFicha, siguiente: siguienteDeLaFicha, lugar: lugarDeLaFicha } = vecinosDeLaFicha(fichaDe ? loQueSeVe : [], numeroEnLaLista, fichaDe?.id);
  // Las cuentas de arriba. En «Punch list» son las de la lista que se mira: las de otra lista del mismo
  // proyecto no tienen por qué avisar acá.
  const r = resumenObservaciones(enPunchList ? deLaEntrega : observaciones);
  // ATRASADA, en el punch list, es solo la que se está ejecutando o espera confirmación y ya pasó su fecha (Hernán, 26/12/2026).
  const atrasadas = enPunchList ? deLaEntrega.filter(o => estaAtrasada(o, deLosPuntos.puntos[o.id] || {})).length : r.vencidas;
  // Cómo se llama cada cosa en cada entrada del menú.
  const dice = enPunchList
    ? { volver: "Punch list", anotar: "Punto", empezar: "Empezar el punch list", verCerradas: "" }
    : { volver: "Observaciones", anotar: "Observación", empezar: "Empezar una recorrida", verCerradas: "Ver también las cerradas" };
  // SUBIR VARIAS FOTOS AL PUNTO ABIERTO, de a una. Entran por acá las elegidas de la galería y, en la ficha del punch
  // list, las capturas pegadas y las fotos arrastradas (Hernán, 23/12/2026; entrega/fotosPegadas.js).
  async function subirFotos(archivos = [], momento = "problema") {
    const o = laAbierta;
    if (!archivos.length || !o) return;
    setOcupado(true);
    const fallas = [];
    let n = 0;
    for (const archivo of archivos) {
      n += 1;
      // También con una sola: lo pegado y lo arrastrado no abren ninguna ventana, y sin esto no se vería que algo está pasando.
      setSubiendo(archivos.length > 1 ? `Subiendo la foto ${n} de ${archivos.length}…` : "Subiendo la foto…");
      const res = await subirFotoObs(o, archivo, { momento, quien: currentUser });
      if (res.error) fallas.push(res.error);
    }
    setSubiendo(""); setOcupado(false);
    if (fallas.length) setAviso(fallas.length === archivos.length ? fallas[0] : `${fallas.length} de las ${archivos.length} fotos no se pudieron subir: ${fallas[0]}`);
    await cargar();
  }

  const empezarUna = () => { setSolapa("observaciones"); setNuevaRec({ fecha: hoyISO, tipo: enPunchList ? ENTREGA : "interna", participantes: "", nota: "" }); };

  return (
    <div style={{ fontFamily: colors.font }}>
      <button onClick={salir} style={volver}>
        <ChevronLeft size={14} /> {dice.volver}
      </button>

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink, flex: 1, minWidth: 140 }}>{lead.nombre}</div>
        {/* Un solo botón, y hace lo que corresponde según dónde uno está.
            Había dos "+" al lado —"Recorrida" y "Observación"— con alcances
            distintos: uno abre una vuelta a la obra, el otro anota algo dentro
            de esa vuelta. Puestos juntos obligan a entender la jerarquía antes
            de poder apretar nada.
            Mirando "Todas" no hay dónde meter una observación, así que lo que
            toca es empezar la vuelta. Adentro de una, lo que toca es anotar. */}
        {puedeAnotar && (recorridaSel
          // En un recorrido cerrado no se anota: lo dice su panel, y ahí se vuelve a abrir.
          // En «Punch list» abre la ficha del punto nuevo directamente, sin un formulario antes (`abrirPuntoNuevo`).
          ? !cerradoSel && <Button variant="primary" size="sm" className="anotar"
              onClick={() => (conFicha ? abrirPuntoNuevo() : setNueva({ ...NUEVA, recorrida_id: recorridaSel }))}>
              <Plus size={13} /> {dice.anotar}
            </Button>
          // En «Punch list» no va: sin ninguna lista, el botón está en el medio, al lado de lo que explica qué es;
          // y con una, siempre hay una elegida y la que sigue se empieza con «Otra lista».
          : !enPunchList && <Button variant="primary" size="sm"
              // Las recorridas están en la solapa «Observaciones»: desde «Planos» o «Fotos de avance» el botón
              // abría el formulario donde no se veía, y parecía que no hacía nada (Hernán, 11/12/2026: «el
              // recorrido de obra no funciona»). Lleva a esa solapa.
              onClick={empezarUna}>
              <Plus size={13} /> {dice.empezar}
            </Button>
        )}
        {/* Los puntos también entran desde un documento —el PDF del cliente, el de la oficina—, leído por NOVA. */}
        {enPunchList && entregaSel && puedeAnotar && !cerradoSel && !desdeDocumento && !deLosPuntos.sinTablas && (
          <Button variant="outline" size="sm" className="desde-un-documento-boton" onClick={() => { setNueva(null); setDesdeDocumento(true); }}>
            <FileText size={13} /> Desde un documento
          </Button>
        )}
      </div>

      {/* Los números que dicen cómo va la obra. El de la más vieja es el que
          incomoda, y por eso está. */}
      {!enPunchList && <div style={{ display: "flex", gap: 16, flexWrap: "wrap", background: colors.bg, borderRadius: colors.radiusMd, padding: "10px 13px", marginBottom: 12 }}>
        {[["ABIERTAS", r.abiertas, r.abiertas ? colors.danger : colors.muted],
          ["EN PROCESO", r.enProceso, colors.warning],
          ["POR VERIFICAR", r.porVerificar, colors.brand],
          ["VERIFICADAS", r.verificadas, colors.success]].map(([k, v, c]) => (
          <div key={k}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>{k}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: c }}>{v}</div>
          </div>
        ))}
        {r.masVieja > 0 && (
          <div>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>LA MÁS VIEJA</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: r.masVieja > 30 ? colors.danger : colors.inkSoft }}>{r.masVieja} días</div>
          </div>
        )}
      </div>}

      {atrasadas > 0 && (
        <div className="aviso-de-atrasadas" style={{ display: "flex", alignItems: "center", gap: 6, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`,
          borderRadius: colors.radiusMd, padding: "8px 11px", marginBottom: 10, fontSize: 12, color: colors.warning, fontWeight: 600 }}>
          <AlertTriangle size={13} /> {enPunchList ? atrasadasDice(atrasadas) : `${atrasadas} ${atrasadas === 1 ? "pasó" : "pasaron"} la fecha que se había comprometido.`}
        </div>
      )}

      {aviso && <div style={{ fontSize: 12, color: colors.danger, marginBottom: 8 }}>{aviso}</div>}
      {seBorro && <div role="status" className="se-borro-la-lista" style={{ fontSize: 12, color: colors.inkSoft, marginBottom: 8 }}>{seBorro}</div>}
      {seDuplico && seDuplico.lista === recorridaSel && (
        <div role="status" className="se-duplico-la-lista" style={{ fontSize: 12, color: colors.ink, background: colors.brandSoft, borderRadius: 8, padding: "7px 10px", marginBottom: 8, lineHeight: 1.5 }}>{seDuplico.frase}</div>
      )}

      {/* Una observación nueva: lo mínimo para anotarla parada frente al
          problema. El resto se completa después, sentado. */}
      {nueva && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 13, marginBottom: 12, display: "grid", gap: 9 }}>
          {/* La foto va primero y se saca acá, no después: parado frente a la
              fisura uno tiene la cámara en la mano, y "después le saco una"
              es como se llena el módulo de observaciones sin fotos. */}
          <FotosAlVuelo fotos={nueva.fotos} onCambio={f => setNueva(n => ({ ...n, fotos: f }))} />

          <input autoFocus value={nueva.titulo} onChange={e => setNueva(n => ({ ...n, titulo: e.target.value }))}
            placeholder={enPunchList ? "¿Qué falta? Ej: falta sellar la mesada del baño 2" : "¿Qué se observó? Ej: junta mal tomada en baño 2"} style={inputStyle} />
          <input value={nueva.ubicacion} onChange={e => setNueva(n => ({ ...n, ubicacion: e.target.value }))}
            placeholder="¿Dónde? Planta baja, eje 3…" style={inputStyle} />

          <div style={{ display: "flex", gap: 5 }}>
            {Object.entries(PRIORIDADES_OBS).map(([id, p]) => {
              const puesta = nueva.prioridad === id;
              return (
                <button key={id} onClick={() => setNueva(n => ({ ...n, prioridad: id }))}
                  style={{ flex: 1, border: `1px solid ${puesta ? (COLOR[p.color] || colors.brand) : colors.border}`,
                    background: puesta ? (COLOR[p.color] || colors.brand) : "#fff",
                    color: puesta ? "#fff" : colors.inkSoft, borderRadius: 8, padding: "7px 4px",
                    fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Varios, porque en obra casi nunca es uno: la mira el residente y
              la tapa el albañil. Al que no quedaba anotado había que avisarle
              por WhatsApp y no veía nada en su pantalla. */}
          <div>
            <label style={{ fontSize: 10, color: colors.muted, display: "block", marginBottom: 3 }}>¿QUIÉN LA ARREGLA?</label>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {users.map(u => {
                const puesto = nueva.responsables.some(r => String(r.id) === String(u.id));
                return (
                  <button key={u.id}
                    onClick={() => setNueva(n => ({ ...n, responsables: puesto
                      ? n.responsables.filter(r => String(r.id) !== String(u.id))
                      : [...n.responsables, { id: u.id, name: u.name }] }))}
                    style={{ border: `1px solid ${puesto ? colors.brand : colors.border}`,
                      background: puesto ? colors.brand : "#fff", color: puesto ? "#fff" : colors.inkSoft,
                      borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600,
                      cursor: "pointer", fontFamily: colors.font }}>
                    {u.name}
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop: 6 }}>
              <Suspense fallback={null}>
                <ElegirExterno valor={nueva.responsable_externo} leadId={lead?.id ?? null} estilo={inputStyle}
                  onEscribir={t => setNueva(n => ({ ...n, responsable_externo: t }))} />
              </Suspense>
            </div>
          </div>

          <div style={{ display: "flex", gap: 6 }}>
            <Button variant="primary" size="sm" disabled={ocupado || !nueva.titulo.trim()}
              onClick={async () => {
                const rec = recorridas.find(x => x.id === (nueva.recorrida_id || recorridaSel));
                if (estaCerrada(rec)) { setAviso("Ese recorrido está cerrado: ya no recibe observaciones."); return; }
                setOcupado(true);
                const res = await crearObservacion(lead, { ...nueva, obra_id: lead.obra_id || null,
                  recorrida_id: rec?.id || null,
                  tipo_recorrida: rec?.tipo || "interna",
                  // En una lista de entrega cada punto lo ve el cliente: se camina con él.
                  ...(esEntrega(rec) ? { visible_cliente: true } : {}),
                  fecha_visto: rec?.fecha || nueva.fecha_visto,
                  responsable_id: nueva.responsables[0]?.id || "",
                  responsable_nombre: nueva.responsables[0]?.name || null }, currentUser);
                if (res.error) { setOcupado(false); setAviso(res.error); return; }
                // Las fotos y los responsables van con la observación recién
                // creada: así nadie tiene que volver a entrar a completarla.
                for (const f of nueva.fotos) {
                  await subirFotoObs(res.observacion, f, { momento: "problema", quien: currentUser });
                }
                if (nueva.responsables.length) await asignarResponsables(res.observacion.id, nueva.responsables);
                setOcupado(false);
                setNueva(null); setAbierta(res.observacion.id); await cargar();
              }}>{ocupado ? "Guardando…" : "Guardar"}</Button>
            <Button variant="secondary" size="sm" onClick={() => setNueva(null)}>Cancelar</Button>
          </div>
        </div>
      )}

      {/* LAS PESTAÑAS. Cómo se acomodan en cada pantalla está en tokens.css (`.obs-solapas`): en el teléfono las
          cuatro no entran en una fila —se partían los nombres y «Para aprobar» se salía de la pantalla—, y ahí van
          de a dos. Por eso no llevan estilo puesto acá: le ganaría a la regla del teléfono.
          «Consultas» va al final, con el número de las que esperan algo de quien mira en este proyecto. */}
      {!enPunchList && <div className="obs-solapas">
        {[["observaciones", "Observaciones"], ...(conPlanos ? [["planos", "Planos"]] : []), ["avance", "Fotos de avance"], ["entregas", "Para aprobar"],
          ...(conConsultas ? [["consultas", "Consultas", esperanPor[lead.id] || 0]] : [])].map(([id, label, esperan]) => (
          <button key={id} type="button" aria-current={solapa === id ? "true" : undefined} onClick={() => setSolapa(id)}
            aria-label={esperan ? `${label}, ${teEsperanDice(esperan)}` : undefined}>
            {label}
            {esperan > 0 && <span className="esperan">{esperan > 99 ? "99+" : esperan}</span>}
          </button>
        ))}
      </div>}

      {solapa === "consultas" && conConsultas && (
        <Suspense fallback={cargandoConsultas}>
          <Consultas key={lead.id} proyecto={lead} currentUser={currentUser} users={consultas.gente || []} nivelProyecto={consultas.nivel}
            pedido={pedidoDeConsulta} onPedidoTomado={() => setPedidoDeConsulta(null)} onCambio={alCambiarConsultas}
            onVerDocumento={consultas.onVerDocumento} onVerObservacion={verObservacion} entraAObservaciones={entraAObservaciones} />
        </Suspense>
      )}

      {solapa === "avance" && (
        <PanelAvance lead={lead} currentUser={currentUser} puedeSubir={puedeAnotar} />
      )}

      {solapa === "entregas" && (
        <>
          {/* Dónde está el acceso del cliente: acá, junto a lo que va a ver. */}
          {editable && <EnlaceDelCliente lead={lead} onCambio={() => {}} />}
          <PanelEntregas lead={lead} currentUser={currentUser} puedeEnviar={editable} />
        </>
      )}

      {solapa === "planos" && conPlanos && (
        <Suspense fallback={<div style={{ fontSize: 12, color: colors.muted, padding: 12 }}>Cargando…</div>}>
          <PlanosDelProyecto lead={lead} users={users} quien={currentUser} entra={entra} editable={editable} verAnteriores={verAnteriores} onCambio={cargar} />
        </Suspense>
      )}

      {solapa === "observaciones" && (<>

      {/* Las vueltas. En la obra nadie anota observaciones sueltas: se camina
          la obra un martes y de ahí salen once, que se discuten juntas y se
          mandan juntas. Elegir una recorrida acá es ponerse en ese día. */}
      {/* EN «PUNCH LIST» SON LAS LISTAS DE ENTREGA DEL PROYECTO, cada una por su fecha. Siempre hay una
          elegida y no hay «Todas»: cuánto falta, el PDF, mandarla y cerrarla son de UNA lista. Casi siempre
          es una sola; la segunda es otra visita, y se empieza desde acá. */}
      {(!enPunchList || recorridas.length > 0) && (
      <div className={enPunchList ? "listas-del-proyecto" : undefined} style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        {!enPunchList && (
          <button onClick={() => setRecorridaSel(null)}
            style={fichaRec(recorridaSel === null, colors.ink)}>
            Todas <span style={{ opacity: 0.7, fontWeight: 400 }}>{observaciones.length}</span>
          </button>
        )}
        {recorridas.map(rec => {
          const t = TIPOS_RECORRIDA[rec.tipo] || TIPOS_RECORRIDA.interna;
          const color = COLOR[t.color] || colors.inkSoft;
          const cuantas = observaciones.filter(o => o.recorrida_id === rec.id).length;
          return (
            <button key={rec.id} onClick={() => { if (rec.id !== recorridaSel) setSeDuplico(null); setRecorridaSel(recorridaSel === rec.id && !enPunchList ? null : rec.id); }}
              aria-current={enPunchList && recorridaSel === rec.id ? "true" : undefined}
              title={`${t.label} · ${t.pista}${estaCerrada(rec) ? " · Cerrado" : ""}`} style={fichaRec(recorridaSel === rec.id, color)}>
              {estaCerrada(rec) && <Lock size={10} aria-label="Cerrado" style={{ marginRight: 4, verticalAlign: "-1px" }} />}
              {conSuNombre(enPunchList ? `Lista del ${dia(rec.fecha)}` : `${dia(rec.fecha)} · ${t.label}`, rec)} <span style={{ opacity: 0.7, fontWeight: 400 }}>{cuantas}</span>
            </button>
          );
        })}
        {enPunchList && puedeAnotar && !nuevaRec && (
          <button onClick={empezarUna} className="otra-lista"
            style={{ background: "none", border: `1px dashed ${colors.border}`, borderRadius: 20, padding: "4px 11px", color: colors.inkSoft, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
            <Plus size={11} style={{ verticalAlign: "-1px" }} /> Otra lista
          </button>
        )}
      </div>
      )}

      {/* EL PUNCH LIST DE ESTE PROYECTO NO SE VE ACÁ: tiene su entrada en el menú. Se dice, con cuánto le
          falta y cómo ir, para que nadie lo busque entre los recorridos. */}
      {!enPunchList && conPunchList && aparte.listas.length > 0 && (
        <div className="el-punch-list-esta-aparte" style={{ display: "flex", alignItems: "center", gap: "4px 8px", flexWrap: "wrap", fontSize: 11.5, color: colors.inkSoft,
          background: colors.bg, borderRadius: colors.radiusMd, padding: "7px 10px", marginBottom: 10, lineHeight: 1.5 }}>
          <ListChecks size={13} color={colors.brand} style={{ flexShrink: 0 }} />
          <span>{elPunchListDeAcaDice(aparte.puntos)} Se ve en «Punch list», en el menú.</span>
          {onPunchList && (
            <button onClick={() => onPunchList({ leadId: lead.id })}
              style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
              Ir al punch list
            </button>
          )}
        </div>
      )}

      {/* EMPEZAR UN RECORRIDO, O UNA LISTA. Va ARRIBA de lo elegido: en «Punch list» siempre hay una lista
          a la vista, con su panel, y debajo de él «Otra lista» abría el formulario donde no se veía (lo mismo
          que pasó con «Empezar una recorrida» el 11/12/2026: «el recorrido de obra no funciona»). */}
      {nuevaRec && (
        <div className={enPunchList ? "punch-list-nuevo" : undefined} style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 12, marginBottom: 12, display: "grid", gap: 8 }}>
          {enPunchList && (
            <div style={{ fontSize: 12, color: colors.inkSoft, lineHeight: 1.5 }}>
              <strong style={{ color: colors.ink }}>{recorridas.length ? "Otra lista de entrega" : "El punch list de este proyecto"}.</strong>{" "}
              Poné qué día se camina la obra y con quién. Después se anota cada punto que falta.
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 8 }}>
            <input type="date" value={nuevaRec.fecha} onChange={e => setNuevaRec(v => ({ ...v, fecha: e.target.value }))} style={inputStyle} />
            <input value={nuevaRec.participantes} onChange={e => setNuevaRec(v => ({ ...v, participantes: e.target.value }))}
              placeholder="¿Quiénes caminaron la obra?" style={inputStyle} />
          </div>
          {/* El tipo no es decoración: una recorrida interna es interna, y ahí
              se dicen cosas que no se le muestran al cliente. Una con el
              cliente es un acta. De ahí sale si él ve cada observación. */}
          {/* Un recorrido es interno o con el cliente (Hernán, 16/12/2026). «Entrega» no se ofrece: el punch
              list se empieza desde su entrada del menú, y ahí no se elige el tipo. */}
          {!enPunchList && <div style={{ display: "flex", gap: 6 }}>
            {Object.entries(TIPOS_RECORRIDA).filter(([id]) => id !== ENTREGA).map(([id, t]) => {
              const puesto = nuevaRec.tipo === id;
              return (
                <button key={id} onClick={() => setNuevaRec(v => ({ ...v, tipo: id }))}
                  style={{ flex: 1, textAlign: "left", border: `1px solid ${puesto ? colors.brand : colors.border}`,
                    background: puesto ? colors.brandSoft : "#fff", color: puesto ? colors.brand : colors.inkSoft,
                    borderRadius: 8, padding: "8px 10px", cursor: "pointer", fontFamily: colors.font,
                    fontSize: 12.5, fontWeight: puesto ? 700 : 500 }}>
                  {t.label}
                  <div style={{ fontSize: 10, fontWeight: 400, opacity: 0.85, marginTop: 1 }}>{t.pista}</div>
                </button>
              );
            })}
          </div>}
          <div style={{ display: "flex", gap: 6 }}>
            <Button variant="primary" size="sm" disabled={ocupado} onClick={async () => {
              setOcupado(true);
              // En «Punch list» el tipo no se elige ni se hereda de lo que quedó escrito: es una lista de entrega.
              const res = await crearRecorrida(lead, enPunchList ? { ...nuevaRec, tipo: ENTREGA } : nuevaRec, currentUser);
              setOcupado(false);
              if (res.error) { setAviso(res.error); return; }
              setNuevaRec(null); setSeBorro(""); setSeDuplico(null); setRecorridaSel(res.recorrida.id); await cargar();
            }}>{enPunchList ? "Empezar la lista" : "Empezar la recorrida"}</Button>
            <Button variant="secondary" size="sm" onClick={() => setNuevaRec(null)}>Cancelar</Button>
          </div>
        </div>
      )}

      {/* DESDE UN DOCUMENTO: subir, que NOVA lea, revisar el borrador y pasarlo a la lista. Va ARRIBA del panel,
          por lo mismo que «Otra lista»: debajo se abría donde no se veía. Cerrado, avisa si quedó algo sin pasar. */}
      {enPunchList && entregaSel && !deLosPuntos.sinTablas && (
        <Suspense fallback={null}>
          <DesdeUnDocumento key={entregaSel.id} recorrido={entregaSel} quien={currentUser} abierto={desdeDocumento} puedeAnotar={puedeAnotar} cerrada={cerradoSel}
            onAbrir={() => setDesdeDocumento(true)} onCerrar={() => setDesdeDocumento(false)} onPasaron={cargar} onDocumentos={deLosPuntos.recargar}
            onCompletar={() => { setDesdeDocumento(false); setEnTabla(true); }} onFotos={cargar} />
        </Suspense>
      )}

      {/* Dentro de una vuelta se dice cuál, porque lo que se anote va ahí. */}
      {entregaSel && (
        <Suspense fallback={<div style={{ fontSize: 12, color: colors.muted, padding: "4px 0 10px" }}>Cargando…</div>}>
          <PanelDeEntrega key={entregaSel.id} lead={lead} recorrido={entregaSel} observaciones={deLaEntrega} fotos={fotos} responsables={responsables}
            users={users} editable={editable} quien={currentUser} verAnteriores={verAnteriores} conPlanos={conPlanos} puntos={deLosPuntos.puntos} onCambio={() => { setSeDuplico(null); return cargar(); }} onBorrada={frase => { setSeDuplico(null); setSeBorro(frase); }}
            listas={recorridas} onDuplicada={async ({ recorrida, frase }) => { setSeBorro(""); setSeDuplico({ lista: recorrida, frase }); await cargar(); setRecorridaSel(recorrida); }}
            deQuien={enPunchList ? deQuien : null} onDeQuien={enPunchList ? nombre => setDeQuienSel(nombre ? { lista: entregaSel.id, nombre } : null) : null} />
        </Suspense>
      )}
      {recorridaSel && !entregaSel && (() => {
        const rec = recorridas.find(x => x.id === recorridaSel);
        if (!rec) return null;
        const t = TIPOS_RECORRIDA[rec.tipo] || TIPOS_RECORRIDA.interna;
        return (
          <div style={{ fontSize: 11.5, color: colors.muted, marginBottom: 10, lineHeight: 1.5 }}>
            Estás en la recorrida del <strong style={{ color: colors.ink }}>{dia(rec.fecha)}</strong>
            {rec.participantes ? ` con ${rec.participantes}` : ""} · {t.pista}
            {estaCerrada(rec) ? " · Está cerrado: ya no recibe observaciones." : ""}
          </div>
        );
      })()}

      {/* LA MATRIZ, O LAS TARJETAS: los mismos puntos. En la matriz, una fila por actividad con su fecha, su hora de
          ingreso y de salida, quién lo arregla y el comentario (Hernán, 22/12/2026: «Debe ser una matriz»). En las
          dos, tocar un punto abre su ficha. */}
      {enPunchList && deLaEntrega.length > 0 && !deLosPuntos.sinTablas && (
        <div className="como-se-ve" role="group" aria-label="Cómo se ve la lista" style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 8 }}>
          <button onClick={() => setEnTabla(true)} aria-pressed={enTabla} style={fichaRec(enTabla, colors.ink)}>Matriz</button>
          <button onClick={() => setEnTabla(false)} aria-pressed={!enTabla} style={fichaRec(!enTabla, colors.ink)}>Tarjetas</button>
          {/* EL BUSCADOR: una parte del nombre de la actividad, y la lista queda con las que lo tienen. */}
          <span className="buscar-actividad" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, flex: "1 1 230px", maxWidth: 360, minWidth: 0 }}>
            <input type="text" inputMode="search" enterKeyHint="search" autoComplete="off" aria-label="Buscar una actividad por su nombre" placeholder="Buscar una actividad por su nombre"
              value={busca.texto} onChange={e => buscarPorNombre(e.target.value)} style={{ ...inputStyle, padding: "6px 10px", fontSize: 13 }} />
            {seBusca(busca.texto) && (
              <button type="button" className="limpiar-lo-buscado" aria-label="Limpiar lo buscado" onClick={() => buscarPorNombre("")}
                style={{ background: "none", border: "none", padding: "4px 2px", color: colors.brand, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>Limpiar</button>
            )}
          </span>
        </div>
      )}
      {enPunchList && entregaSel && seBusca(busca.texto) && (
        <div role="status" className="lo-encontrado" style={{ fontSize: 12, color: colors.inkSoft, marginBottom: 8 }}>
          {encontradasDice({ texto: busca.texto, aLaVista: loQueSeVe.length, conEseNombre: deLaEntrega.filter(o => tieneEseNombre(o, busca.texto)).length })}
        </div>
      )}

      {!enPunchList && (
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, cursor: "pointer", marginBottom: 8 }}>
          <input type="checkbox" checked={verCerradas} onChange={e => setVerCerradas(e.target.checked)} /> {dice.verCerradas}
        </label>
      )}
      {/* QUÉ ESTADOS SE MIRAN. Cada uno con cuántos puntos tiene y, al pasar por encima, lo que quiere decir. */}
      {enPunchList && deLaEntrega.length > 0 && (() => {
        // Viendo lo de una sola persona —o una sola categoría—, las cuentas de cada estado son las de eso.
        const deEsos = losDe(deLaEntrega, responsables, deQuien).filter(o => esDeLaCategoria(deLosPuntos.puntos[o.id], deCategoria));
        const cuantos = cuantosPorEstado(deEsos, deLosPuntos.puntos);
        const opciones = [
          { id: "faltan", dice: "Sin cerrar", n: deEsos.filter(leFaltaAlPunto).length, pista: "Todo lo que no está cerrado ni cancelado: lo que falta terminar y lo terminado que espera el visto bueno. Lo cancelado se ve igual, tachado y en el lugar de su número: no se hace." },
          ...ORDEN_DE_LOS_ESTADOS.map(e => ({ id: e, dice: ESTADOS_DEL_PUNTO[e].label, n: cuantos[e], pista: ESTADOS_DEL_PUNTO[e].pista, color: ESTADOS_DEL_PUNTO[e].tinta })),
          { id: "todos", dice: "Todos", n: deEsos.length, pista: "Todos los puntos de la lista, también los cerrados y los cancelados." },
        ];
        return (
          <div className="estados-de-la-lista" role="group" aria-label="Qué estados se miran" style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
            {deQuien && (
              <span className="viendo-lo-de" role="status" style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 600, color: colors.brand, background: colors.brandSoft, borderRadius: 20, padding: "4px 11px" }}>
                {deQuien === SIN_RESPONSABLE ? "Solo los puntos sin responsable" : `Solo lo de ${deQuien}`}
                <button type="button" onClick={() => setDeQuienSel(null)} style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: colors.font, textDecoration: "underline" }}>Ver todos</button>
              </span>
            )}
            {opciones.map(x => (
              <button key={x.id} type="button" data-estado={x.id} title={x.pista} aria-pressed={queEstado === x.id} onClick={() => setQueEstado(x.id)}
                style={{ ...fichaRec(queEstado === x.id, x.color || colors.ink), display: "inline-flex", alignItems: "center", gap: 5 }}>
                {x.color && <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: queEstado === x.id ? "#fff" : x.color, flexShrink: 0 }} />}
                {x.dice} <span style={{ opacity: 0.75, fontWeight: 400 }}>{x.n}</span>
              </button>
            ))}
          </div>
        );
      })()}
      {/* QUÉ CATEGORÍA SE MIRA. Aparece cuando algún punto de la lista tiene categoría; se elige en la ficha de cada punto. */}
      {enPunchList && categoriasQueHay.length > 0 && (
        <div className="categorias-de-la-lista" role="group" aria-label="Qué categoría se mira" style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginRight: 2 }}>CATEGORÍA</span>
          <button type="button" data-categoria="todas" aria-pressed={!deCategoria} onClick={() => setDeCategoriaSel(null)} style={fichaRec(!deCategoria, colors.ink)}>Todas</button>
          {categoriasQueHay.map(x => (
            <button key={x.categoria} type="button" data-categoria={categoriaDice(x.categoria)} aria-pressed={deCategoria === x.categoria}
              onClick={() => setDeCategoriaSel(deCategoria === x.categoria ? null : { lista: recorridaSel, categoria: x.categoria })} style={fichaRec(deCategoria === x.categoria, colors.ink)}>
              {categoriaDice(x.categoria)} <span style={{ opacity: 0.75, fontWeight: 400 }}>{x.puntos}</span>
            </button>
          ))}
        </div>
      )}

      {/* EN «PUNCH LIST», SIN NADA QUE MOSTRAR, SE DICE POR QUÉ Y QUÉ TOCAR (Hernán, 16/12/2026: «no veo nada
          nuevo»; no había ninguna lista, y nada decía cómo empezarla). Mientras carga no se ofrece empezar. */}
      {!lista.length && enPunchList && !(nuevaRec && cargado && !recorridas.length) && (
        <div className="punch-list-vacio" style={{ textAlign: "center", color: colors.muted, padding: "40px 20px", fontSize: 13, lineHeight: 1.6,
          background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          {!cargado ? "Cargando…" : !recorridas.length ? (
            <>
              <ListChecks size={24} style={{ marginBottom: 6 }} />
              <div>Este proyecto todavía no tiene punch list.</div>
              {puedeAnotar && (
                <>
                  <div className="como-se-anota" style={{ fontSize: 12, marginTop: 6 }}>
                    Es la lista de lo que falta para entregar la obra. Cada punto lleva su foto, qué falta y quién lo arregla.
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <Button variant="primary" size="sm" onClick={empezarUna}><Plus size={13} /> Empezar el punch list</Button>
                  </div>
                </>
              )}
            </>
          ) : (
            <>
              <Check size={24} style={{ marginBottom: 6 }} />
              <div>{!deLaEntrega.length ? "Esta lista todavía no tiene puntos." : seBusca(busca.texto) ? "No se ve ninguna actividad con ese nombre." : deQuien ? "No tiene ningún punto en ese estado. Arriba, «Ver todos» vuelve a mostrar la lista entera." : deCategoria ? "En esa categoría no hay ningún punto en ese estado. Arriba, «Todas» vuelve a mostrar las demás." : queEstado === "faltan" ? "No queda nada sin cerrar: todos los puntos están cerrados o cancelados." : "No hay ningún punto en ese estado."}</div>
              {puedeAnotar && !cerradoSel && !deLaEntrega.length && (
                <div className="como-se-anota" style={{ fontSize: 12, marginTop: 6 }}>
                  Tocá «Punto» y anotá cada cosa que falta: la foto, qué es y quién lo arregla.
                </div>
              )}
            </>
          )}
        </div>
      )}
      {!lista.length && !enPunchList && (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 20px", fontSize: 13, lineHeight: 1.6,
          background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          <Check size={24} style={{ marginBottom: 6 }} />
          <div>{observaciones.length ? "No queda ninguna abierta." : "Todavía no hay observaciones en esta obra."}</div>
          {/* Las de recorrido no tienen que ver con un plano (Hernán, 10/12/2026: «solo fotos con comentarios y
              responsables de resolver»): se dice cómo se anota la primera. */}
          {puedeAnotar && !cerradoSel && (recorridaSel ? !observaciones.some(o => o.recorrida_id === recorridaSel) : !observaciones.length) && (
            <div className="como-se-anota" style={{ fontSize: 12, marginTop: 6 }}>
              {recorridaSel
                ? "Tocá «Observación» y anotá cada cosa que veas: la foto, qué se vio y quién la resuelve. No hace falta un plano."
                : "Para anotar lo que se ve al recorrer la obra, tocá «Empezar una recorrida». Cada observación lleva su foto, qué se vio y quién la resuelve; no hace falta un plano."}
            </div>
          )}
        </div>
      )}

      {enPunchList && enTabla && entregaSel && loQueSeVe.length > 0 && (
        <Suspense fallback={<div style={{ fontSize: 12, color: colors.muted, padding: "4px 0 10px" }}>Cargando…</div>}>
          <TablaParaCompletar observaciones={lista} canceladas={canceladasTambien} numeros={numeroEnLaLista} puntos={deLosPuntos.puntos} responsables={responsables} documentos={deLosPuntos.documentos}
            fotos={fotos} enlaces={enlaces} users={users} editable={editable} quien={currentUser} onCambio={cargar} onPunto={deLosPuntos.ponerPunto} onVer={verPagina}
            onAbrir={setAbierta} />
        </Suspense>
      )}

      {!(enPunchList && enTabla) && loQueSeVe.map(o => {
        // En «Punch list» el punto no se abre acá: se abre su ficha (más abajo).
        const esta = abierta === o.id && !conFicha;
        // En «Punch list», uno de sus cinco estados; en Observaciones, los de siempre.
        const e = enPunchList ? ESTADOS_DEL_PUNTO[estadoDe(o)] : ESTADOS_OBS[o.estado] || ESTADOS_OBS.abierta;
        // En «Punch list», ni urgente ni atrasada si ya está terminada (estadosDelPunto.js); en Observaciones, lo de siempre.
        const delPunto = deLosPuntos.puntos[o.id] || {}, hasta = enPunchList ? hastaCuando(o, delPunto) : "";
        const vencida = enPunchList ? estaAtrasada(o, delPunto) : o.fecha_limite && o.fecha_limite < hoyISO && ABIERTAS_OBS.includes(o.estado);
        const suyas = fotos[o.id] || [];
        const delProblema = suyas.filter(f => f.momento === "problema");
        const deLaSolucion = suyas.filter(f => f.momento === "solucion");
        const dias = diasAbierta(o);
        // Si se le consultó algo al diseñador y todavía no está cerrado, se ve sin abrirla.
        const consultada = conConsultas ? enLaObservacionDice(consultasDe[o.id] || []) : null;

        return (
          <div key={o.id} data-observacion={o.id} style={{ background: colors.surface, border: `1px solid ${vencida ? colors.warningBorder : colors.border}`,
            borderRadius: colors.radiusMd, padding: "11px 13px", marginBottom: 8 }}>
            <div onClick={() => setAbierta(esta ? null : o.id)} style={{ display: "flex", gap: 10, cursor: "pointer", alignItems: "flex-start" }}>
              {delProblema[0] && enlaces[delProblema[0].id] && (
                <img src={enlaces[delProblema[0].id]} alt="" style={{ width: 42, height: 42, ...FOTO_ENTERA, borderRadius: 7, flexShrink: 0 }} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere" }}>
                  {numeroEnLaLista[o.id] != null && <span className="numero-en-la-lista" style={{ color: colors.muted, fontWeight: 700 }}>{numeroEnLaLista[o.id]}. </span>}
                  {/* Lo cancelado va tachado, como en la matriz: no se hace. */}
                  {enPunchList && estadoDe(o) === "cancelada" ? <span className="cancelada" style={{ textDecoration: "line-through", color: colors.muted }}>{o.titulo}</span> : o.titulo}
                </div>
                <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 1 }}>
                  {o.ubicacion ? `${o.ubicacion} · ` : ""}vista el {dia(o.fecha_visto)}
                  {ABIERTAS_OBS.includes(o.estado) && dias > 0 && ` · ${dias} ${dias === 1 ? "día" : "días"}`}
                  {o.responsable_nombre || o.responsable_externo ? ` · ${o.responsable_nombre || o.responsable_externo}` : ""}
                  {/* En el punch list la fecha se pone en la matriz o en la ficha: acá se ve, mientras el punto está por resolver, el día hasta el que tiene. Si está atrasado, lo dice la etiqueta. */}
                  {hasta && !vencida && estaPorResolver(o) ? ` · para el ${dia(hasta)}` : ""}
                  {enPunchList && categoriaDe(deLosPuntos.puntos[o.id]) ? ` · ${categoriaDe(deLosPuntos.puntos[o.id])}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, flexShrink: 0 }}>
                {chip(enElSello(e.label), e.tinta || e.color, e.pista)}
                {(enPunchList ? esUrgente(o) : o.prioridad === "urgente") && chip("URGENTE", "danger")}
                {vencida && chip(enPunchList ? `ATRASADA · ${dia(hasta)}` : `VENCIÓ ${dia(o.fecha_limite)}`, "warning")}
                {consultada && chip(consultada.dice.toUpperCase(), consultada.tono === "respondida" ? "brand" : "inkSoft", consultada.pista)}
              </div>
            </div>

            {esta && (
              <div style={{ marginTop: 10, paddingTop: 9, borderTop: `1px solid ${colors.neutralSoft}` }}>
                {o.detalle && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginBottom: 8, lineHeight: 1.5 }}>{o.detalle}</div>}

                {/* El antes y el después, uno al lado del otro: es lo que
                    convierte "ya lo arreglé" en un hecho. */}
                {[["problema", "CÓMO ESTABA", delProblema], ["solucion", "CÓMO QUEDÓ", deLaSolucion]].map(([momento, titulo, cuales]) => (
                  <div key={momento} style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: 4 }}>{titulo}</div>
                    {cuales.length > 0 && (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))", gap: 5, marginBottom: 5 }}>
                        {cuales.map(f => (
                          <div key={f.id} style={{ position: "relative" }}>
                            {enlaces[f.id]
                              ? <img src={enlaces[f.id]} alt={f.descripcion || titulo}
                                  onClick={() => {
                                    // Las dos tiras juntas y en orden: primero cómo
                                    // estaba, después cómo quedó.
                                    const tira = [
                                      ...delProblema.map(x => ({ ...x, titulo: "Cómo estaba", url: enlaces[x.id] })),
                                      ...deLaSolucion.map(x => ({ ...x, titulo: "Cómo quedó", url: enlaces[x.id] })),
                                    ].filter(x => x.url);
                                    setMirando({ fotos: tira, i: Math.max(0, tira.findIndex(x => x.id === f.id)) });
                                  }}
                                  style={{ width: "100%", height: 72, ...FOTO_ENTERA, borderRadius: 6, border: `1px solid ${colors.border}`, display: "block", cursor: "zoom-in" }} />
                              : <div style={{ width: "100%", height: 72, borderRadius: 6, background: colors.neutralSoft }} />}
                            {editable && (
                              <button onClick={() => { if (window.confirm("¿Quitar esta foto?")) hacer(() => borrarFotoObs(f)); }}
                                style={{ position: "absolute", top: 3, right: 3, background: "rgba(17,24,39,0.7)", border: "none", borderRadius: 5, color: "#fff", cursor: "pointer", display: "flex", padding: 2 }}>
                                <X size={10} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {(puedeAnotar || esMiObservacion(o)) && (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => { momentoRef.current = momento; setAbierta(o.id); camRef.current?.click(); }}
                          style={{ flex: 1, background: colors.bg, border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "8px",
                            color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font,
                            display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                          <Camera size={12} /> {momento === "problema" ? "Foto del problema" : "Foto de cómo quedó"}
                        </button>
                        <button onClick={() => { momentoRef.current = momento; setAbierta(o.id); galRef.current?.click(); }}
                          title="Elegir de la galería o de Archivos"
                          style={{ flex: "0 0 auto", background: colors.bg, border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "8px 10px",
                            color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font,
                            display: "flex", alignItems: "center", gap: 5 }}>
                          <ImagePlus size={12} /> Galería
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {/* Dónde está en el plano. En «Punch list» lo ve también quien tiene solo el punch list: el punto
                    sin su lugar no le sirve a quien lo tiene que arreglar (22/12/2026). */}
                {(conPlanos || enPunchList) && (
                  <Suspense fallback={null}>
                    <EnElPlano observacion={o} fotos={suyas} enlaces={enlaces} lead={lead} users={users} quien={currentUser}
                      entra={entra} editable={editable} verAnteriores={verAnteriores} onCambio={cargar} />
                  </Suspense>
                )}

                {/* «Consultar al diseñador», y las consultas que ya salieron de esta observación. */}
                {conConsultas && (
                  <Suspense fallback={null}>
                    <ConsultasDeLaObservacion consultas={consultasDe[o.id] || []} ocupado={ocupado}
                      onAbrir={abrirConsulta} onConsultar={puedeAnotar ? () => consultarAlDisenador(o) : undefined} />
                  </Suspense>
                )}

                {/* Lo que se conversó. */}
                {notas.length > 0 && (
                  <div style={{ marginBottom: 8 }}>
                    {notas.map(x => (
                      <div key={x.id} style={{ fontSize: 11.5, color: colors.ink, padding: "3px 0", borderTop: `1px solid ${colors.neutralSoft}` }}>
                        <span style={{ color: x.de_cliente ? colors.brand : colors.muted, fontWeight: 600 }}>
                          {x.autor_nombre || "—"}{x.de_cliente ? " (cliente)" : ""}
                        </span>{" "}
                        {x.texto}
                      </div>
                    ))}
                  </div>
                )}
                {(puedeAnotar || esMiObservacion(o)) && (
                  <div style={{ display: "flex", gap: 5, marginBottom: 9 }}>
                    <input value={nota} onChange={ev => setNota(ev.target.value)}
                      onKeyDown={async ev => { if (ev.key === "Enter" && nota.trim()) { await anotar(o.id, nota, currentUser); setNota(""); setNotas(await notasDe(o.id)); } }}
                      placeholder="Anotar algo…" style={{ ...inputStyle, flex: 1, minWidth: 0, padding: "6px 9px", fontSize: 12 }} />
                  </div>
                )}

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {(editable || esMiObservacion(o)) && o.estado === "abierta" && (
                    <Button variant="outline" size="sm" disabled={ocupado} onClick={() => hacer(() => guardarObservacion(o.id, { estado: "en_proceso" }))}>
                      La están arreglando
                    </Button>
                  )}
                  {(editable || esMiObservacion(o)) && ["abierta", "en_proceso"].includes(o.estado) && (
                    <Button variant="primary" size="sm" disabled={ocupado}
                      onClick={() => {
                        if (!deLaSolucion.length && !window.confirm("No hay foto de cómo quedó. ¿Marcarla resuelta igual?")) return;
                        hacer(() => marcarResuelta(o, currentUser));
                      }}>
                      <Check size={12} /> Resuelta
                    </Button>
                  )}
                  {editable && o.estado === "resuelta" && (
                    <>
                      <Button variant="primary" size="sm" disabled={ocupado} onClick={() => hacer(() => verificar(o, currentUser))}>
                        <Eye size={12} /> La fui a ver: quedó bien
                      </Button>
                      <Button variant="secondary" size="sm" disabled={ocupado}
                        onClick={() => { const m = window.prompt("¿Qué sigue mal?", ""); if (m === null) return; hacer(() => reabrir(o, currentUser, m)); }}>
                        <RotateCcw size={12} /> No quedó bien
                      </Button>
                    </>
                  )}
                  {editable && (
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, color: colors.inkSoft, cursor: "pointer" }}>
                      <input type="checkbox" checked={!!o.visible_cliente}
                        onChange={ev => hacer(() => guardarObservacion(o.id, { visible_cliente: ev.target.checked }))} />
                      La ve el cliente
                    </label>
                  )}
                  {editable && !enListaCerrada(o) && (
                    <button onClick={() => { if (window.confirm(`¿Borrar "${o.titulo}"? Se van también sus fotos.`)) hacer(() => borrarObservacion(o.id)); }}
                      style={{ marginLeft: "auto", background: "none", border: "none", color: colors.danger, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
                      Borrar
                    </button>
                  )}
                </div>

                {o.verificada_at && (
                  <div style={{ fontSize: 10.5, color: colors.success, marginTop: 6 }}>
                    Verificada por {o.verificada_nombre || "—"} el {dia(o.verificada_at)}.
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {conPlanos && sinPinEnPlanos > 0 && (
        <div className="en-la-lista-de-su-plano" style={{ fontSize: 11.5, color: colors.muted, margin: "4px 2px 8px", lineHeight: 1.5 }}>
          {sinPinEnPlanos === 1 ? "Hay 1 observación sin pin anotada en un plano: se ve" : `Hay ${sinPinEnPlanos} observaciones sin pin anotadas en planos: se ven`} en la lista de su plano.{" "}
          <button onClick={() => setSolapa("planos")} style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontWeight: 600, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
            Ir a Planos
          </button>
        </div>
      )}

      {/* Una sola entrada de cámara para todas: en el teléfono va directo a la
          trasera, en la computadora abre el explorador. */}
      <input ref={camRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }}
        onChange={async ev => {
          const archivo = ev.target.files?.[0]; ev.target.value = "";
          const o = laAbierta;
          if (!archivo || !o) return;
          setOcupado(true);
          const res = await subirFotoObs(o, archivo, { momento: momentoRef.current, quien: currentUser });
          setOcupado(false);
          if (res.error) { setAviso(res.error); return; }
          await cargar();
        }} />
      {/* El mismo destino, elegido de la galería o de Archivos en vez de la cámara. Entran varias de una vez
          (Hernán, 22/12/2026: «se debe poder poner más de una foto por cada observación»). */}
      <input ref={galRef} type="file" accept="image/*" multiple style={{ display: "none" }}
        onChange={ev => { const elegidas = [...(ev.target.files || [])]; ev.target.value = ""; subirFotos(elegidas, momentoRef.current); }} />

      </>)}

      {/* LA FICHA DE CADA PENDIENTE del punch list: todo lo del punto en una sola página. Las fotos y los pasos son los
          de la tarjeta de siempre; acá solo se le pasan. ES TAMBIÉN LA PÁGINA DE UN PUNTO NUEVO (`fichaNueva`): arranca
          vacía y el punto se crea solo (`crearElPunto`). Está puesta desde que se entra al punch list, aunque no haya
          ningún punto abierto —ahí no dibuja nada—: así «+ Punto» la abre en el mismo toque, con el cursor ya puesto. */}
      {conFicha && (
        <Suspense fallback={null}>
          <FichaDelPunto observacion={fichaDe} nuevo={fichaNueva} clave={fichaNueva ? `nuevo-${puntoNuevo}` : null}
            numero={fichaDe ? numeroEnLaLista[fichaDe.id] ?? null : null} lugar={lugarDeLaFicha}
            punto={fichaDe ? deLosPuntos.puntos[fichaDe.id] : null} puntos={deLosPuntos.puntos} numeros={numeroEnLaLista} documentos={deLosPuntos.documentos}
            responsables={responsables} users={users} fotos={(fichaDe && fotos[fichaDe.id]) || []} enlaces={enlaces} notas={fichaDe ? notas : []} quien={currentUser}
            puedeAnotar={puedeAnotar} editable={editable} esMia={!!fichaDe && esMiObservacion(fichaDe)} cerrada={!!fichaDe && enListaCerrada(fichaDe)}
            ocupado={ocupado} subiendo={subiendo}
            onCerrar={cerrarLaFicha} onOtro={abrirPuntoNuevo} onCrear={campos => crearElPunto(campos, puntoNuevo)}
            // De un punto nuevo no se pasa al de al lado: se sigue con «+ Otro punto», o se vuelve a la lista.
            onAnterior={!fichaNueva && anteriorDeLaFicha ? () => setAbierta(anteriorDeLaFicha.id) : undefined}
            onSiguiente={!fichaNueva && siguienteDeLaFicha ? () => setAbierta(siguienteDeLaFicha.id) : undefined}
            onCambio={cargar} onPunto={deLosPuntos.ponerPunto} onVer={verPagina}
            onMirar={(tira, i) => setMirando({ fotos: tira, i })}
            onFoto={(momento, de) => { momentoRef.current = momento; (de === "camara" ? camRef : galRef).current?.click(); }}
            onArchivos={(momento, archivos) => subirFotos(archivos, momento)}
            onQuitarFoto={f => hacer(() => borrarFotoObs(f))}
            onHacer={async fn => { const pudo = await hacer(fn); if (pudo) setNotas(await notasDe(fichaDe.id)); return pudo; }}
            onResuelta={() => hacer(() => marcarResuelta(fichaDe, currentUser))}
            onVerificar={() => hacer(() => verificar(fichaDe, currentUser))}
            onReabrir={motivo => hacer(() => reabrir(fichaDe, currentUser, motivo))}
            onVisible={ve => hacer(() => guardarObservacion(fichaDe.id, { visible_cliente: ve }))}
            onBorrar={async () => { if (await hacer(() => borrarObservacion(fichaDe.id))) cerrarLaFicha(); }}>
            {fichaDe && (
              <Suspense fallback={null}>
                <EnElPlano observacion={fichaDe} fotos={fotos[fichaDe.id] || []} enlaces={enlaces} lead={lead} users={users} quien={currentUser}
                  entra={entra} editable={editable} verAnteriores={verAnteriores} onCambio={cargar} />
              </Suspense>
            )}
            {fichaDe && conConsultas && (
              <Suspense fallback={null}>
                {/* Una consulta se abre en su solapa: la ficha se cierra para que se vea. */}
                <ConsultasDeLaObservacion consultas={consultasDe[fichaDe.id] || []} ocupado={ocupado}
                  onAbrir={id => { cerrarLaFicha(); abrirConsulta(id); }}
                  onConsultar={puedeAnotar ? () => { const o = fichaDe; cerrarLaFicha(); consultarAlDisenador(o); } : undefined} />
              </Suspense>
            )}
          </FichaDelPunto>
        </Suspense>
      )}

      {/* La página del documento de donde salió un punto. */}
      {paginaVista && (
        <Suspense fallback={null}>
          <PaginaDelDocumento documento={paginaVista.documento} documentos={deLosPuntos.documentos} pagina={paginaVista.pagina} onCerrar={() => setPaginaVista(null)} />
        </Suspense>
      )}

      {/* La foto a pantalla completa, sin salir de FOREMAN. */}
      {mirando && (
        <VisorFotos fotos={mirando.fotos} indice={mirando.i}
          onIndice={k => setMirando(v => ({ ...v, i: k }))}
          onCerrar={() => setMirando(null)} />
      )}
    </div>
  );
}
