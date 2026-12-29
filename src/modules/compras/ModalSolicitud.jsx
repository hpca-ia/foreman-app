import { useEffect, useState, useRef, useCallback, useMemo, Fragment } from "react";
import { Check, X, Send, ShoppingCart, PackageCheck, Clock, Upload, FileText, Paperclip, Banknote, Sparkles, MessageSquare, RotateCcw, Ban, PanelRight } from "lucide-react";
import { colors } from "../../theme/colors";
import Modal from "../../components/ui/Modal";
import Button from "../../components/ui/Button";
import { inputStyle } from "../../components/ui/Input";
import { ESTADOS, crearSolicitud, guardarSolicitud, moverA, comentarSolicitud, historialDe, rubrosDelProyecto,
  adjuntosDe, subirAdjunto, borrarAdjunto, actualizarAdjunto, enlacesDeAdjuntos, elegirProforma, registrarPago,
  moverDeProyecto, facturarCompra, borrarSolicitud, guardarImputacion, SIN_PROYECTO, leadDe, siCambioElPedido,
  marcarPagoDelPedido, documentosDelControlPara, engancharYPonerAlDia, datosDelControlPara,
  hayAnticipoEnLaBase, guardarAnticipo, pagadoDeLaCompra, anularSolicitud, pagoDeLaOrdenAhora,
  anticiposDe, pedirAnticipo, resolverAnticipo, pedirAlcance, cerrarAnticiposPagados, facturaAlControl, marcarComoFactura,
  ponerProveedor, avisarElPago, cerrarElAvisoDePago, avisosDePagoAbiertos, aQuienLeLlega, guardarSriDelPapel, marcarPapel, cotizacionesPagadasSinFactura,
  anotar } from "./compras";
import { deQueOrdenPuedeSer, ANTES_DE_COMPRAR, avisoDeFacturaSinCargar, loQueCambiaConLaFactura, anticipoQueQuedaFijo } from "./facturaManda.js";
import { PAPELES, papelDe, nombreDelPapel, papelConArticulo, esDeVenta, papelAlSubir } from "./quePapelEs.js";
import { preguntarAlSri, elSriConfirmaFactura, sriDelPapel, queDijoElSri, datosDelSri } from "./sriDelPapel.js";
import LoQueDijoElSri from "./LoQueDijoElSri";
import { faltaPagarAhora, loQueLlevaDePago } from "./avisoDePago.js";
import { pareceNombreDeArchivo } from "./proveedorDeLaOrden.js";
import EscribirProveedor from "./EscribirProveedor";
import CuantoSePaga from "./CuantoSePaga";
import { anticiposDeLaOrden, claseAlCargar, diferenciaPorAprobar, DIFERENCIA, ALCANCE, APROBADO, esAbono, puedeUnAlcance } from "./anticipos.js";
import AnticiposDeLaOrden from "./AnticiposDeLaOrden";
import PagosAutorizados from "../controlObra/PagosAutorizadosDeLaFactura";
import { autorizadosDeLaFactura } from "../controlObra/pagosAutorizados.js";
import { facturaParaAutorizar, pedirPagoAutorizado, resolverPagoAutorizado, cerrarAutorizadosPagados } from "../controlObra/pagosAutorizadosEnLaBase.js";
import LlegoLaFactura from "./LlegoLaFactura";
import DatosDeTransferencia, { useTransferencia } from "./DatosDeTransferencia";
import { montoDeEstePago, montoDelQueLlegaDespues, estadoDelComprobante, tipoDeIdentificacion } from "./transferencia.js";
import { puedeAnular, trabaParaAnular, avisoAlAnular, puedeReactivarAnulada, ultimaAnulacion,
  AL_REACTIVAR_UNA_ANULADA, NOTA_AL_REACTIVAR_ANULADA } from "./anulacion.js";
import { anticipoEscrito, anticipoParaGuardar, anticipoDe, anticipoEnPalabras, notaDelAnticipo, plataDeLaCompra,
  plata as enPlata, TODO, PCT, MONTO } from "./anticipo.js";
import { montoDelVisto } from "./montoDelVisto.js";
import { faltaEnElControl, documentoSugerido } from "./alControl";
import { soloLaEleccionFinal } from "./eleccionDeProforma.js";
import { avisoDeSobra } from "../controlObra/repartoDeFactura.js";
import { recibeGasto, montoDeSolicitud } from "../controlObra/calculos";
import { presupuestoDelDestino, presupuestoPorPartes, loDeCadaRubro, loDeCadaAgrupacion } from "./presupuestoDelDestino";
// El presupuesto completo al costado, el mismo de Beneficios y Diferencias.
import Presupuesto from "../controlObra/PanelPresupuesto";
import { supabase } from "../../lib/supabase";
import { registrarPago as registrarPagoDeFactura, CLASES_DOC, FORMAS_PAGO, estadoDe } from "../controlObra/pagos";
import { deudaDeLaOrden } from "../controlObra/deudaDeLaBase";
import { conLaDeudaDeLaBase } from "../controlObra/deudaPorProveedor.js";
import PanelBodega from "./PanelBodega";
import { esDeOrden } from "../controlObra/agrupacionesDeOrdenes.js";
import RepartoEntreRubros from "./RepartoEntreRubros";
import { desdeLosRenglones, repartosParaElControl, renglonesLeidos, renglonesDeLaCotizacion, cotizacionRepartida, partesDeLaOrden, marcar } from "./repartoDeLaCompra.js";
import { destinoDe, opcionesDeDestino, columnasDelDestino, plata as plataDelDestino } from "./destinoDelRenglon.js";
import { ordenesParaGastar, ivaDelControl, laPartida, opcionesPorAprobar } from "../controlObra/gastosPorAprobar.js";
import DestinoEnElPresupuesto from "../../components/DestinoEnElPresupuesto";
import VisorAdjuntos from "./VisorAdjuntos";
import { CLASES_PEDIDO, vaABodega } from "./bodega";
import CampoProveedor from "../../components/CampoProveedor";
import { ClipboardPaste, Maximize2, Download } from "lucide-react";
import { descargarArchivo, tipoDelPapel } from "../../lib/archivos";
import { archivoDeLoPegado, archivoDelPortapapeles, conNombre, esDeOtroLugarParaPegar, esTextoParaElCampo } from "./loPegado.js";
import { leerProforma, leerDocumentoDeCompra, proveedorCanonico } from "./leerProforma";
import { numeroDeCompra, tituloDelPaso, ultimaDevolucion, cotizacionesDesdeQueSeDevolvio, vuelveSolaAlSubir, puedeReactivar,
  NOTA_AL_REACTIVAR, NOTA_AL_VOLVER_SOLA } from "./devueltas.js";
import { esAdmin } from "../../lib/roles";
import PendientesDeCompra from "./PendientesDeCompra";
import AnexosDelGasto from "../../components/AnexosDelGasto";
import Traza from "../../components/Traza";
import BotonExpediente from "../../components/BotonExpediente";
import BotonPdfDeLaOrden from "./BotonPdfDeLaOrden";
import BotonDelProveedor from "./BotonDelProveedor";
import { estaAutorizada } from "./expedienteDelProveedor.js";
import { trazasDeCompras } from "../../lib/origenes";
import RenglonesDeCotizacion from "./RenglonesDeCotizacion";
import QueSeCompra from "./QueSeCompra";
import { cuentaDeLoAprobado, faltaParaAprobar, notaDeLaAprobacion, fueraDeAntes, cotizacionEnJuego, montoAlAprobarEntera, loQueSeCompra, plata as plataDeRenglon } from "./porRenglones.js";
import { renglonesDe, leerYGuardar, guardarDecisiones, borrarDecisiones, avisarAprobacionPorRenglones, SE_PUEDE_LEER,
  guardarDestino, proponerRubros, archivoDe } from "./renglones";
import { faltaParaElVisto } from "./faltaParaElVisto.js";
import { laEscribeComoSuya, puedeReabrirla, porQueNoSeEdita, puedeAbrirlaParaEditar, trabaParaEditar,
  ANTES_DEL_VISTO, NOTA_AL_REABRIR, NOTA_AL_MANDARLA } from "./editarAprobada.js";

const sinLaClave = (mapa, clave) => { const copia = { ...mapa }; delete copia[clave]; return copia; };
// Lo que NOVA sabe leer sola: un PDF, una foto o un Excel. Otro archivo se sube igual y no se intenta leer.
const seLeeSola = a => /\.(pdf|jpe?g|png|webp|heic|xlsx|xlsm|xls)$/i.test(a?.nombre || a?.name || "") || /^(image\/|application\/pdf)/.test(a?.type || "");

// Una solicitud, de punta a punta, en una sola pantalla.
//
// Arriba en qué va —la línea de pasos con sus fechas, que es lo que uno viene
// a mirar cuando vuelve a abrirla—, después lo que se pidió, y abajo el único
// botón que corresponde a quien está mirando: pedir el visto, aprobar o
// devolver, comprar, recibir.
//
// Los papeles se pueden adjuntar desde el primer momento, antes de que la
// solicitud exista: al soltar el primer archivo se guarda sola como borrador.
// Pedir sin proforma y tener que volver después es cómo se pierden las
// cotizaciones.
//
// Devolver pide motivo —es la parte que hace que el flujo sirva—, y cada paso
// queda escrito en el historial de abajo, con nombre y hora.

const fechaCorta = x => x
  ? new Date(x).toLocaleDateString("es-EC", { day: "numeric", month: "short" })
  : null;

/**
 * En qué va la compra, de un vistazo.
 *
 * Pagado va en la fila como los demás pero no es un paso del flujo: se paga
 * antes, durante o después de recibir, y por eso puede estar prendido con los
 * de su derecha apagados sin que nada esté mal.
 */
function LineaDePasos({ s }) {
  const pasos = [
    { id: "pedido",   label: "Pedido",    cuando: s.created_at },
    { id: "enviado",  label: "Enviado",   cuando: s.enviado_at },
    { id: "aprobado", label: "Aprobado",  cuando: s.aprobado_at },
    { id: "comprado", label: "Comprado",  cuando: s.comprado_at },
    { id: "pagado",   label: "Pagado",    cuando: s.pagado_at },
    { id: "recibido", label: "Recibido",  cuando: s.recibido_at },
    // El ingreso a bodega todavía no tiene módulo: aparece el día que haya
    // algo que mostrar, en vez de prometer un paso que nadie puede dar.
    // Bodega solo para material: un servicio no entra a ninguna bodega, y
    // mostrarle el paso a quien pidió una grúa es pedirle que lo complete.
    ...((s.clase || "material") === "material" ? [{ id: "bodega", label: "En bodega", cuando: s.bodega_at }] : []),
  ];
  return (
    <div className="pasos-de-la-orden" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 12 }}>
      {pasos.map(p => {
        const hecho = !!p.cuando;
        return (
          <div key={p.id} style={{ flex: "1 1 62px", minWidth: 62, textAlign: "center",
            background: hecho ? colors.brandSoft : colors.bg, borderRadius: 7, padding: "5px 4px",
            border: `1px solid ${hecho ? colors.brand : "transparent"}` }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 0.3, color: hecho ? colors.brand : colors.border }}>
              {p.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 10, color: hecho ? colors.inkSoft : colors.border }}>
              {fechaCorta(p.cuando) || "—"}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function ModalSolicitud({ solicitud, proyectos = [], users = [], currentUser, puede, onCerrar, onCambio, onAbrirOtra = null }) {
  // `viva` es la solicitud que existe en la base. Arranca en null para una
  // nueva y se llena sola en cuanto hay algo que guardar —un archivo, un
  // Guardar—, así los papeles se pueden adjuntar desde el primer momento.
  const [viva, setViva] = useState(solicitud || null);
  const editando = !!viva;
  // Un pedido ya guardado sin proyecto es un gasto de oficina, no un pedido a
  // medio llenar: el selector tiene que decirlo.
  // Y al crear uno nuevo solo se preselecciona si hay un único proyecto: con
  // diez, dejar el primero puesto es exactamente cómo un pedido termina
  // cargado a la obra equivocada.
  const [form, setForm] = useState(solicitud
    ? { ...solicitud, lead_id: solicitud.lead_id ?? SIN_PROYECTO }
    : {
      lead_id: proyectos.length === 1 ? proyectos[0].id : "",
      descripcion: "", justificacion: "", necesita_para: "", urgente: false,
      clase: "material",
      capitulo: "", obra_actividad_id: "", obra_rubro_id: "", monto_estimado: "", destino: "",
    });
  const [historial, setHistorial] = useState([]);
  const [comentario, setComentario] = useState("");
  // ANULAR pide el motivo en su propio cuadro, y son dos toques: el primero lo
  // abre y dice qué va a pasar; el segundo anula.
  const [anulando, setAnulando] = useState(false);
  const [motivoDeAnular, setMotivoDeAnular] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  // Lo que Johanna completa al concretar: el documento que llegó y cuánto se
  // paga ahora. El documento es lo que descuenta el control; el pago es otra
  // cosa y va a Proveedores.
  const [compra, setCompra] = useState({
    // En una orden que es solo un anticipo, sin monto de la compra, lo que se
    // carga al pagar es ese anticipo: viene puesto.
    proveedor: solicitud?.proveedor || "",
    monto: solicitud?.monto || (anticipoEscrito(solicitud).tipo === MONTO ? anticipoEscrito(solicitud).valor : "") || "",
    clase: "factura", numero: "", ruc: "", fecha: new Date().toISOString().slice(0, 10),
    pagaAhora: "", forma: "transferencia",
  });
  const [pago, setPago] = useState({ monto: "" });

  // EL ANTICIPO (migración 209). Hernán, 3/12/2026: «la ODC solo aprueba un
  // anticipo… [compras] debe saber qué porcentaje o cantidad anticipar».
  // Lo propone quien pide y lo decide quien da el visto. Sin la 209 no se
  // muestra nada y todo sigue como antes.
  const [conAnticipo, setConAnticipo] = useState(false);
  useEffect(() => {
    let vivo = true;
    hayAnticipoEnLaBase().then(si => { if (vivo) setConAnticipo(!!si); }, () => {});
    return () => { vivo = false; };
  }, []);
  const [anticipoForm, setAnticipoForm] = useState(() => {
    const e = anticipoEscrito(solicitud);
    return { tipo: e.tipo, valor: e.valor == null ? "" : String(e.valor) };
  });
  // Lo pagado, según el control si el documento ya está ahí.
  const [loPagado, setLoPagado] = useState(null);
  // Lo que se le debe al proveedor por esta orden, de la base (migración 225):
  // el mismo número que Proveedores y Fondos, con factura y sin factura.
  const [deLaBase, setDeLaBase] = useState(null);
  // Los anticipos de después del visto (migración 212). `sinTabla`: la base
  // todavía no los tiene, o esta orden todavía no se miró (`mirando`).
  const [masAnticipos, setMasAnticipos] = useState({ filas: [], sinTabla: true, mirando: true });
  // La factura que llegó después de comprar: lo que NOVA leyó de ella, hasta
  // que alguien lo mira y la carga al control.
  const [llego, setLlego] = useState(null);
  const facturaRef = useRef(null);
  // De las que esperan a que el pedido exista, cuáles se subieron como factura.
  const facturasEnEspera = useRef(new WeakSet());

  // «COMPRAR CON ESTA».
  //
  // Hernán, 18/11/2026, con el pedido del porcelanato abierto y dos
  // cotizaciones de Graiman: «el botón comprar con esta, no funciona...».
  // Funcionaba y no se veía: guardaba la elección en la base, pero la ventana
  // seguía mostrando el pedido como lo recibió al abrirse —`viva` no se
  // tocaba— y el historial no se volvía a leer. Ni «ELEGIDA», ni un renglón,
  // ni un error: el botón seguía ahí, igual. Lo tocó nueve veces en quince
  // segundos y quedaron nueve renglones «Proforma elegida» en el historial,
  // uno de ellos de la cotización cara.
  //
  // Ahora la fila queda marcada en el momento, el historial lo muestra, se
  // dice con cuál se compra y qué falta —elegir no es dar el visto—, y si la
  // base no deja, se dice al lado. Mientras guarda no se puede volver a
  // tocar: el candado es un ref porque nueve clics seguidos llegan antes de
  // que React alcance a apagar el botón.
  const [eligiendo, setEligiendo] = useState(null);
  const [noSeEligio, setNoSeEligio] = useState("");
  const eligiendoRef = useRef(false);

  const gestionaCompras = puede("compras.gestionar");
  // Su propio permiso, no prestado de "asignar tareas": el módulo se apoya en
  // que quien pide no compra y quien compra no aprueba.
  const apruebo = puede("compras.aprobar");
  const esMia = !editando || viva.solicitante_id === currentUser.id;
  const estado = viva?.estado || "borrador";
  const e = ESTADOS[estado] || ESTADOS.borrador;

  // Volver a abrir un pedido y corregirlo tiene que poder hacerse: la cantidad
  // cambia, el rubro estaba mal, la fecha se corrió. Quien lo pidió lo edita
  // mientras no se haya comprado —después ya hay plata comprometida contra eso
  // y corregirlo a mano descuadra el control—, y gerencia y compras siempre,
  // que son quienes arreglan lo que llega mal escrito.
  // Quien lo pidió corrige lo suyo —la cantidad, el monto estimado, para
  // cuándo— hasta que llega: equivocarse en "200 sacos" y no poder arreglarlo
  // termina en un pedido anulado y otro escrito de nuevo. Después de recibido
  // ya es historia y se congela. Gerencia y compras corrigen siempre, que son
  // quienes arreglan lo que llega mal escrito.
  const congelada = estado === "recibida" || estado === "anulada";

  // APROBADA, YA NO ES DE QUIEN LA PIDIÓ (Hernán, 25/12/2026: «Yo la aprobé
  // pero quiero poder ingresar y volver a editarla, eso solo puedo hacer yo o
  // admin»; las reglas, en editarAprobada.js). Quien la pidió la escribe hasta
  // el visto. Después la reabren el Director o el admin con «Editar la orden»:
  // vuelve a «Por aprobar» y desde ahí la escriben ellos, como si fuera suya.
  const reabre = esAdmin(currentUser?.role);
  const [abiertaParaEditar, setAbiertaParaEditar] = useState(false);
  const laAbriParaEditar = reabre && abiertaParaEditar && estado === "pendiente_aprobacion";
  const comoSuya = laEscribeComoSuya({ editando, esMia, estado, reabre, abiertaParaEditar });

  // Dos permisos, no uno, porque son dos cosas distintas.
  //
  // QUÉ SE PIDIÓ —la descripción, para qué, para cuándo, si es urgente— es del
  // que lo pidió y de nadie más. Si el gerente puede reescribirlo, aprueba algo
  // que ya no es lo que le mandaron y el residente se entera cuando llega otra
  // cosa. Si está mal escrito se devuelve con el motivo, que para eso está.
  //
  // CONTRA QUÉ VA —la agrupación, el rubro, cuánto se estima— es plata del
  // control, y ahí el que aprueba manda: el residente apunta como puede y
  // quien mira el presupuesto entero corrige sin devolver el pedido.
  const puedeEditarPedido = comoSuya && !congelada;
  // La pantalla del que da el visto es otra pantalla.
  //
  // Lo que hace ahí es leer, mirar los papeles, corregir contra qué va, y
  // decidir: aprobar o devolver. Nada más. Mostrarle además el formulario
  // entero —la descripción editable, subir cotizaciones, la fecha, bodega— le
  // hace buscar sus tres botones entre quince campos que no va a tocar, y la
  // decisión que vino a tomar queda escondida en el medio.
  // Si el pedido no es tuyo, no ves su formulario: ves lo que se pidió.
  //
  // Vale en cualquier paso, no solo mientras espera el visto. Un pedido
  // devuelto, uno ya aprobado, uno comprado: en todos, lo que se pidió es de
  // quien lo pidió. Al que mira le sirve leerlo de un vistazo, y quince campos
  // grises son más difíciles de leer que cuatro líneas.
  // Salvo que el Director o el admin la hayan abierto para editarla.
  const soloMiro = editando && !esMia && !laAbriParaEditar;
  // La pantalla de decisión: además, los dos botones y nada más.
  const modoVisto = soloMiro && estado === "pendiente_aprobacion" && apruebo;
  // Los papeles los sube quien pide y quien compra. El que da el visto mira.
  const puedeSubirPapeles = esMia || gestionaCompras || laAbriParaEditar;
  const puedeEditarImputacion = (comoSuya && !congelada) || apruebo || gestionaCompras;
  const puedeEditar = puedeEditarPedido || puedeEditarImputacion;
  // Mover el pedido de proyecto es otra cosa, y solo gerencia o compras: si lo
  // pudiera mover quien lo pidió, el pedido se iría de su vista y de la de su
  // gerente sin que ninguno de los dos se entere.
  const puedeMover = !editando || apruebo || gestionaCompras;
  // Borrarlo: quien lo pidió mientras no se haya comprado —después hay plata
  // comprometida y un proveedor esperando—, y gerencia o compras siempre.
  const puedeBorrar = editando && (gestionaCompras || apruebo
    || (esMia && !["comprada", "recibida"].includes(estado)));
  // ANULAR Y REACTIVAR (Hernán, 3/12/2026; las reglas, en anulacion.js).
  // Anula quien la pidió mientras no se haya comprado, y compras y gerencia
  // siempre. Una anulada la reactivan los mismos: vuelve a esperar el visto.
  // Una aprobada que cambió ya no la reabre quien la pidió (25/12/2026): la
  // reabren el Director o el admin, más abajo.
  const quienSoy = { solicitud: viva, esMia: editando && esMia, gestiona: gestionaCompras, aprueba: apruebo };
  const puedeAnularla = editando && puedeAnular(quienSoy);
  const reactivaAnulada = editando && puedeReactivarAnulada(quienSoy);

  useEffect(() => { if (viva?.id) historialDe(viva.id).then(setHistorial); }, [viva?.id]);
  const recargarHistorial = useCallback(() => { if (viva?.id) historialDe(viva.id).then(setHistorial); }, [viva?.id]);
  // Su traza: la TR, y la caja y la planilla de su factura cuando ya la tiene.
  const [laTraza, setLaTraza] = useState(null);
  useEffect(() => {
    if (!viva?.id) { setLaTraza(null); return; }
    let vivo = true;
    trazasDeCompras([{ id: viva.id, tr: viva.tr, lead_id: viva.lead_id, factura_id: viva.factura_id }])
      .then(t => { if (vivo) setLaTraza(t[viva.id] || null); }, () => {});
    return () => { vivo = false; };
  }, [viva?.id, viva?.tr, viva?.lead_id, viva?.factura_id]);

  const inp = (k, v) => setForm(p => ({ ...p, [k]: v }));

  // Los papeles de la solicitud: proformas para comparar, anexos para explicar.
  const [proformas, setProformas] = useState([]);
  const [enlaces, setEnlaces] = useState({});
  const [subiendo, setSubiendo] = useState(false);
  const [avisoPapel, setAvisoPapel] = useState("");
  // De cuál papel se está eligiendo qué es («cambiar», en su fila): su id.
  const [cambiandoPapel, setCambiandoPapel] = useState(null);
  // La devuelta que volvió sola a esperar el visto al subir la cotización nueva: se dice, en verde.
  const [volvio, setVolvio] = useState("");
  // LAS COTIZACIONES QUE ESPERAN. Un archivo necesita un pedido del que
  // colgar, y el pedido necesita proyecto y descripción. Si se elige el
  // archivo antes de escribirlos, antes se mostraba un aviso y EL ARCHIVO SE
  // PERDÍA: Johanna pidió el visto de dos compras creyendo que llevaban su
  // cotización, y salieron sin nada. Ahora el archivo queda acá, a la vista, y
  // se sube solo en cuanto el pedido se guarda o se manda.
  const [enEspera, setEnEspera] = useState([]);
  // Los archivos anexos, para leerlos a pantalla completa con los demás papeles;
  // y si la orden se acaba de crear para poder colgarle uno.
  const [anexosConArchivo, setAnexosConArchivo] = useState([]);
  const [paraAnexar, setParaAnexar] = useState(false);
  // Qué papel se abrió a pantalla completa: { ruta, vez }.
  const [mirando, setMirando] = useState(null);
  const verPapel = ruta => setMirando({ ruta, vez: Date.now() });
  // Quiere corregir el reparto de la cotización justo al cargarla al control.
  const [corrigeReparto, setCorrigeReparto] = useState(false);
  const proformaRef = useRef(null);
  // Pegar una cotización: quién recibe lo pegado, y que no entren dos a la vez.
  const alPegar = useRef(null);
  const recibiendo = useRef(false);
  // El documento con el que se concreta la compra: factura, nota de venta o
  // recibo. Lo lee NOVA y llena los campos; no guarda nada hasta que la
  // persona revisa.
  const docRef = useRef(null);
  const [leyendoDoc, setLeyendoDoc] = useState(false);
  // Los papeles por los que se le está preguntando al SRI ahora: { [id]: true }.
  const [preguntandoSri, setPreguntandoSri] = useState({});
  const [avisoDoc, setAvisoDoc] = useState("");
  // Los renglones que NOVA leyó del documento, cada uno con el rubro al que va.
  const [itemsFactura, setItemsFactura] = useState([]);
  // EN QUÉ RUBROS ENTRA LA FACTURA (RepartoEntreRubros): a mano, o llenado
  // con los renglones de NOVA. Vacío, va entera al destino de la orden.
  const [reparto, setReparto] = useState([]);
  const [deRenglones, setDeRenglones] = useState(false);
  // Los renglones de la cotización que en esta factura van a la adición de una
  // orden de cambio por aprobar: { [id del renglón]: "ocl:185" }. Es de esta
  // factura y no se guarda en la cotización, que guarda rubros.
  const [aPorAprobar, setAPorAprobar] = useState({});
  const conPorAprobar = lista => (Object.keys(aPorAprobar).length
    ? (lista || []).map(x => (x.id != null && aPorAprobar[x.id] ? { ...x, destino: aPorAprobar[x.id], obra_rubro_id: null } : x))
    : lista);
  const sinPorAprobar = id => setAPorAprobar(m => { if (!(id in m)) return m; const r = { ...m }; delete r[id]; return r; });
  // Un renglón cambia de rubro o de monto: el reparto se rehace con todos.
  // El total es el del documento que se está cargando: el de la factura que
  // llegó, si está abierta, o el de la compra.
  const totalDelReparto = () => (llego ? Number(llego.datos?.total) || 0 : Number(compra.monto) || 0);
  const cambiarRenglones = (siguientes, total = totalDelReparto()) => {
    setItemsFactura(siguientes);
    const r = desdeLosRenglones(siguientes, total, rubros);
    if (r.length) { setReparto(r); setDeRenglones(true); }
    else if (deRenglones) { setReparto([]); setDeRenglones(false); }
  };
  // Guardar contra qué va la compra, por su cuenta: lo corrige quien no la
  // pidió, y tiene que poder hacerlo sin tocar el resto del pedido.
  // El documento de la compra y el comprobante del pago. Los mira cualquiera
  // que abra el pedido —sobre todo quien lo pidió, que es el que después va a
  // reclamarle al proveedor—.
  const [papelesCierre, setPapelesCierre] = useState([]);
  // Para el visor, en el mismo orden que la lista: las cotizaciones, la
  // factura y los comprobantes de pago. Memorizado: el visor vuelve a pedir
  // los enlaces cada vez que cambia esta lista.
  const papelesEnOrden = useMemo(() => [
    ...proformas.filter(a => !a.es_factura), ...proformas.filter(a => a.es_factura),
    ...papelesCierre.filter(a => a.tipo !== "pago"), ...papelesCierre.filter(a => a.tipo === "pago"),
  ], [proformas, papelesCierre]);
  const pagoRef = useRef(null);
  const [subiendoPago, setSubiendoPago] = useState(false);
  // EL COMPROBANTE VIAJA CON LA CARGA. Pagar una compra de obra y cargarla al
  // control son el mismo acto: el comprobante se elige acá y se sube cuando el
  // documento entra al control, con su pago.
  const [comprobante, setComprobante] = useState(null);
  const comprobanteRef = useRef(null);
  // Lo que se sube es el papel de un pago que ya está registrado, no uno nuevo.
  const deUnPagoHecho = useRef(false);
  // Qué pasó con el correo al proveedor: { tono, texto } (transferencia.js).
  const [avisoAlProveedor, setAvisoAlProveedor] = useState(null);
  const [mandando, setMandando] = useState(null);
  // Los documentos del control que pueden ser el de este pedido: para cuando
  // la factura ya se cargó desde la planilla y nadie la enganchó.
  const [delControl, setDelControl] = useState([]);
  const [guardandoImp, setGuardandoImp] = useState(false);
  const [avisoImp, setAvisoImp] = useState("");

  // `id` se pasa cuando el pedido se acaba de crear en ese mismo paso: ahí
  // `viva` todavía es el de antes y, sin esto, la cotización recién subida a un
  // pedido nuevo no aparecía en la lista hasta volver a abrirlo.
  const cargarPapeles = useCallback(async (id = viva?.id) => {
    if (!id) return;
    const todos = await adjuntosDe(id);
    const cotizaciones = todos.filter(a => a.tipo === "cotizacion");
    // Lo que NO es cotización: el documento con el que se cerró la compra y el
    // comprobante de pago. Antes se subían y no se mostraban en ningún lado
    // —se cargaban al depósito y ahí quedaban—, así que quien pidió la compra
    // no tenía cómo ver el papel con el que reclamarle al proveedor.
    const cierre = todos.filter(a => a.tipo === "respaldo" || a.tipo === "pago");
    setProformas(cotizaciones);
    setPapelesCierre(cierre);
    setEnlaces(await enlacesDeAdjuntos([...cotizaciones, ...cierre]));
  }, [viva?.id]);
  useEffect(() => { cargarPapeles(); }, [cargarPapeles]);

  const cargarAnticipos = useCallback(async (id = viva?.id) => {
    if (!id) return;
    setMasAnticipos(await anticiposDe(id));
  }, [viva?.id]);
  useEffect(() => {
    if (viva?.id && ["aprobada", "comprada", "recibida"].includes(viva.estado)) cargarAnticipos(viva.id);
  }, [viva?.id, viva?.estado, cargarAnticipos]);

  async function comprarConEsta(a) {
    if (eligiendoRef.current) return;
    eligiendoRef.current = true;
    setEligiendo(a.id); setNoSeEligio("");
    try {
      // Con plata ya pagada, el anticipo aprobado en % queda en lo que se
      // aprobó: con el monto de esta cotización daría otra (26/12/2026).
      const anticipoFijo = a.monto && (Number(loPagado?.pagado) || 0) > 0.005
        ? anticipoQueQuedaFijo({ solicitud: viva, antes: delVisto?.monto ?? viva.monto, total: a.monto }) : null;
      const err = await elegirProforma(viva, a, currentUser, comentario, { anticipoFijo });
      if (err) { setNoSeEligio(`No se pudo elegir esa cotización: ${err}`); return; }
      // Lo mismo que quedó en la base: la cotización, su proveedor y su monto.
      const suMonto = a.monto ? { monto: Number(a.monto), ...(anticipoFijo?.campos || {}) } : {};
      if (a.monto && anticipoFijo) {
        const e = anticipoEscrito(anticipoFijo.campos);
        setAnticipoForm({ tipo: e.tipo, valor: e.valor == null ? "" : String(e.valor) });
        anticipoYaGuardado.current = { id: viva.id, campos: anticipoFijo.campos };
      }
      setViva(v => ({ ...v, proforma_id: a.id, proveedor: a.proveedor || v.proveedor || null, ...suMonto }));
      setCompra(c => ({ ...c, proveedor: a.proveedor || c.proveedor, ...suMonto }));
      historialDe(viva.id).then(setHistorial);
      await cargarPapeles();
      onCambio?.();
    } catch (ex) {
      setNoSeEligio(`No se pudo elegir esa cotización: ${ex.message}`);
    } finally { eligiendoRef.current = false; setEligiendo(null); }
  }
  // Con cuál se compra, para decírselo a quien da el visto debajo de la lista.
  const conCualSeCompra = apruebo && viva?.proforma_id != null
    ? proformas.find(a => Number(a.id) === Number(viva.proforma_id)) || null : null;

  // LOS RENGLONES DE CADA COTIZACIÓN, PARA APROBAR POR RENGLÓN.
  //
  // Hernán, 3/12/2026: «cuando NOVA lee un documento que el residente sube,
  // que lea los ítems, así se puede aprobar por ítem y no toda la cotización».
  // Una cotización con dos trabajos se aprobaba entera o se devolvía entera:
  // si uno estaba caro, el otro esperaba con él.
  //
  // NOVA los lee sola al subir la cotización, sin frenar el pedido: se puede
  // pedir el visto mientras lee. Si quien da el visto abre un pedido cuya
  // cotización nunca se leyó —las de antes de esto—, se lee ahí. `sinTabla`
  // arranca en null: todavía no se sabe si la base tiene la migración 208.
  const [renglones, setRenglones] = useState({ items: [], sinTabla: null });
  const [leyendoRenglones, setLeyendoRenglones] = useState({});
  const [noSeLeyo, setNoSeLeyo] = useState({});
  const [marcado, setMarcado] = useState({ firma: "", fuera: new Set() });
  const leyendoRef = useRef(new Set());
  const yaSeIntento = useRef(new Set());
  const cargarRenglones = useCallback(async (id = viva?.id) => {
    if (!id) return;
    setRenglones(await renglonesDe(id));
  }, [viva?.id]);
  useEffect(() => { cargarRenglones(); }, [cargarRenglones]);

  const leerRenglones = useCallback(async (adjunto, { archivo = null, forzar = false } = {}) => {
    if (!adjunto?.id || leyendoRef.current.has(adjunto.id)) return;
    leyendoRef.current.add(adjunto.id);
    try {
      // Sin la 208 no se le pide nada a NOVA: no habría dónde guardarlo.
      const hay = await renglonesDe(adjunto.solicitud_id);
      if (hay.sinTabla) { setRenglones(hay); return; }
      setNoSeLeyo(m => sinLaClave(m, adjunto.id));
      setLeyendoRenglones(m => ({ ...m, [adjunto.id]: "" }));
      const r = await leerYGuardar(adjunto, { archivo, forzar,
        onPaso: p => setLeyendoRenglones(m => (adjunto.id in m ? { ...m, [adjunto.id]: p || "" } : m)) });
      // `yaSeDecidio`: el pedido se decidió mientras NOVA leía. No es un error; los renglones quedan como estaban.
      if (r.error && !r.sinTabla) setNoSeLeyo(m => ({ ...m, [adjunto.id]: r.error }));
      await Promise.all([cargarRenglones(adjunto.solicitud_id), cargarPapeles(adjunto.solicitud_id)]);
    } finally {
      leyendoRef.current.delete(adjunto.id);
      setLeyendoRenglones(m => sinLaClave(m, adjunto.id));
    }
  }, [cargarRenglones, cargarPapeles]);

  // Quien decide: el que da el visto, sobre un pedido que lo espera y no es suyo.
  const puedoDecidir = editando && estado === "pendiente_aprobacion" && apruebo && (!esMia || currentUser?.role === "owner");
  // Al abrirlo quien da el visto, se leen las cotizaciones que nunca se leyeron. Una vez cada una.
  useEffect(() => {
    if (!puedoDecidir || renglones.sinTabla !== false) return;
    const pendiente = proformas.find(a => a.lectura == null && seLeeSola(a) && !yaSeIntento.current.has(a.id)
      && !renglones.items.some(x => Number(x.adjunto_id) === Number(a.id)));
    if (!pendiente) return;
    yaSeIntento.current.add(pendiente.id);
    leerRenglones(pendiente);
  }, [puedoDecidir, renglones, proformas, leerRenglones]);

  // SE MARCAN LOS RENGLONES DE UNA SOLA COTIZACIÓN: la elegida, o la única. Un
  // pedido se compra con un papel. Lo marcado vale para esos renglones: si
  // cambia la cotización o se vuelve a leer, se empieza de nuevo.
  const enJuego = cotizacionEnJuego(proformas, viva);
  const renglonesEnJuego = enJuego ? renglones.items.filter(x => Number(x.adjunto_id) === Number(enJuego.id)) : [];
  const firmaDeLosRenglones = `${enJuego?.id ?? ""}:${renglonesEnJuego.map(x => x.id).join(",")}`;
  const fuera = marcado.firma === firmaDeLosRenglones ? marcado.fuera : fueraDeAntes(renglonesEnJuego);
  const marcarRenglon = id => {
    const nuevo = new Set(fuera);
    if (nuevo.has(id)) nuevo.delete(id); else nuevo.add(id);
    setMarcado({ firma: firmaDeLosRenglones, fuera: nuevo });
  };
  const decidePorRenglon = puedoDecidir && renglones.sinTabla === false && renglonesEnJuego.length > 0;
  const cuenta = decidePorRenglon
    ? cuentaDeLoAprobado({ items: renglonesEnJuego, fuera, pie: enJuego.lectura || null, montoDelPapel: enJuego.monto })
    : null;
  const puedeLeerRenglones = editando && renglones.sinTabla === false && SE_PUEDE_LEER.includes(estado) && (puedeSubirPapeles || apruebo);
  // QUÉ SE COMPRA, CON SUS CANTIDADES (Hernán, 14/12/2026). Cuando la orden ya
  // dice con qué cotización se compra y sus renglones están leídos. Sigue lo
  // que se está marcando: quien da el visto ve arriba lo que va a aprobar.
  const seCompra = viva?.proforma_id != null && enJuego && Number(enJuego.id) === Number(viva.proforma_id)
    && renglones.sinTabla === false && renglonesEnJuego.length > 0
    ? loQueSeCompra({ items: renglonesEnJuego, fuera, pie: enJuego.lectura || null, montoDelPapel: enJuego.monto })
    : null;
  // ¿La orden le compra a ese proveedor menos que su papel entero, o con otra
  // cantidad? Entonces el monto del papel no es el de la orden, y donde se
  // muestra se dice cuál es cuál.
  const soloParte = !!(seCompra?.cuenta.parcial && seCompra.cuenta.total > 0);

  // EL PRESUPUESTO, PARA APROBAR MIRÁNDOLO. Lo ve quien da el visto: cuánto
  // tenía ese rubro o esa agrupación, cuánto se lleva gastado, cuánto ya está
  // hablado en otros pedidos y cuánto queda si aprueba este. Las filas del
  // control se traen una vez; si corrige contra qué va, la cuenta se rehace
  // sola con lo que ya está en pantalla.
  const [delControlDeObra, setDelControlDeObra] = useState(null);
  const veElPresupuesto = editando && puede("compras.aprobar");
  const leadDelPedido = leadDe(form.lead_id);
  useEffect(() => {
    let vivo = true;
    if (!veElPresupuesto || !leadDelPedido) { setDelControlDeObra(null); return; }
    datosDelControlPara(leadDelPedido).then(d => { if (vivo) setDelControlDeObra(d); }).catch(() => {});
    return () => { vivo = false; };
  }, [veElPresupuesto, leadDelPedido]);
  // LOS PAPELES DE ESTE PEDIDO SON LOS DE LA PANTALLA (Hernán, 12/12/2026).
  // La N° 80 decía «Este pedido: sin monto» con su cotización de $882 recién
  // subida: las filas del control se traen al abrir, y el papel llegó después.
  const conEstaPantalla = delControlDeObra && viva ? {
    ...delControlDeObra,
    adjuntos: [
      ...(delControlDeObra.adjuntos || []).filter(a => Number(a.solicitud_id) !== Number(viva.id)),
      ...[...proformas, ...papelesCierre].map(a => ({ id: a.id, solicitud_id: viva.id, monto: a.monto, proveedor: a.proveedor, tipo: a.tipo })),
    ],
  } : null;
  const destinoAhora = { obra_rubro_id: form.obra_rubro_id ? Number(form.obra_rubro_id) : null, obra_actividad_id: form.obra_actividad_id ? Number(form.obra_actividad_id) : null,
    // O la adición de una orden de cambio por aprobar (238): no tiene presupuesto que mostrar.
    orden_cambio_linea_id: !form.obra_rubro_id && !form.obra_actividad_id && form.orden_cambio_linea_id ? Number(form.orden_cambio_linea_id) : null };
  // Con el estimado que está escrito ahora, aunque todavía no se haya guardado.
  // Y con lo que está marcado ahora, si se está aprobando una parte: es lo que va a salir del rubro.
  const solicitudAhora = viva ? { ...viva, monto_estimado: form.monto_estimado === "" || form.monto_estimado == null ? null : Number(form.monto_estimado),
    ...(cuenta?.parcial && cuenta.total > 0 ? { monto: cuenta.total } : {}) } : null;
  const presupuestoDe = conEstaPantalla ? presupuestoDelDestino({ ...conEstaPantalla, destino: destinoAhora, solicitud: solicitudAhora }) : null;
  // LO QUE ESTE PEDIDO LE SACA A CADA RUBRO, cuando sus renglones dicen a cuál
  // van: cada uno su parte, con IVA, como después entra la factura.
  const montoAhora = conEstaPantalla ? montoDeSolicitud(solicitudAhora, conEstaPantalla.adjuntos).monto : 0;
  const partesDeEsta = conEstaPantalla && montoAhora > 0
    ? partesDeLaOrden(montoAhora, renglonesEnJuego.map(x => (decidePorRenglon && fuera.has(x.id) ? { ...x, aprobado: false } : x)), conEstaPantalla.rubros)
    : [];
  const porPartes = partesDeEsta.some(p => !p.resto)
    ? presupuestoPorPartes({ ...conEstaPantalla, partes: partesDeEsta, destino: destinoAhora, solicitud: solicitudAhora })
    : null;

  // ¿Es de una obra, ya se aprobó, y su documento todavía no está en el control?
  const sinControl = faltaEnElControl(viva);
  // UNA COMPRA DE OBRA NO SE PAGA SUELTA: el pago se registra contra su
  // documento del control. Suelto solo se paga lo que ya lo tiene, o un gasto
  // de oficina, que no entra a ningún control.
  const pagoSuelto = !!viva && (!!viva.factura_id || viva.lead_id == null);
  // LO QUE YA SE SABE, YA ESTÁ ESCRITO. Quien pidió subió la cotización —muchas
  // veces la factura misma— y NOVA leyó de quién es y por cuánto: quien paga no
  // tiene que copiarlo. Solo llena lo que está vacío.
  const sugerido = viva ? documentoSugerido(viva, [...proformas, ...papelesCierre]) : null;
  useEffect(() => {
    if (!sugerido) return;
    setCompra(c => ({
      ...c,
      proveedor: c.proveedor || sugerido.proveedor,
      monto: c.monto || (sugerido.total ? String(sugerido.total) : ""),
    }));
    // eslint-disable-next-line
  }, [sugerido?.proveedor, sugerido?.total]);
  const deObraYDeCompras = sinControl && (puede("compras.gestionar") || puede("compras.aprobar"));

  // LOS DATOS PARA TRANSFERIRLE AL PROVEEDOR y el comprobante que le llega
  // (Hernán, 13/12/2026). Los escribe quien pide, compras o quien da el visto;
  // el correo sale solo cuando el pago lo registra compras o quien da el visto.
  const registraPagos = gestionaCompras || apruebo;
  const transferencia = useTransferencia({ solicitud: viva, quien: currentUser, ruc: compra.ruc, llena: (puedeSubirPapeles || apruebo) && estado !== "anulada",
    leadId: viva ? viva.lead_id : form.lead_id === SIN_PROYECTO ? null : form.lead_id || null,
    proveedor: viva?.proveedor || compra.proveedor || (proformas.length === 1 ? proformas[0].proveedor : "") || "" });
  // El RUC que ya está en los datos del proveedor no se vuelve a escribir al cargar el documento.
  const suRuc = tipoDeIdentificacion(transferencia.form) === "ruc" ? String(transferencia.form.identificacion).replace(/\D/g, "") : "";
  useEffect(() => {
    if (suRuc.length === 13) setCompra(c => (c.ruc ? c : { ...c, ruc: suRuc }));
  }, [suRuc]);
  const mandarElComprobante = async (adjunto, sol = null) => {
    if (!registraPagos || !adjunto?.id) return null;
    const r = await transferencia.avisar(adjunto.id, sol);
    setAvisoAlProveedor(r);
    return r;
  };

  // EL ANTICIPO: sobre qué monto, quién lo puede tocar y cómo quedaría.
  // Quien pide lo propone hasta que hay visto; después solo lo cambia quien aprueba.
  //
  // COMPRADA LA ORDEN, «CUÁNTO SE PAGA AL COMPRAR» YA NO SE CAMBIA (Hernán,
  // 8/12/2026). Para darle más plata al proveedor se escribió encima del
  // anticipo —400 pasó a 1.000—: la orden no volvió a ningún visto, compras no
  // se enteró y el control siguió diciendo «al día». Más plata antes de la
  // factura es OTRO anticipo, con su visto: va por «Otro anticipo», abajo.
  const elAnticipoYaPaso = estado === "comprada" && (masAnticipos.mirando || !masAnticipos.sinTabla);
  const puedeEditarAnticipo = conAnticipo && !congelada && !elAnticipoYaPaso
    && (apruebo || (comoSuya && ANTES_DEL_VISTO.includes(estado)));
  const delVisto = montoDelVisto({ ...(viva || {}), monto_estimado: form.monto_estimado === "" ? null : form.monto_estimado }, proformas);
  const baseDelAnticipo = cuenta?.parcial ? cuenta.total : (delVisto?.monto ?? null);
  const anticipoEscritoAca = anticipoParaGuardar(anticipoForm, baseDelAnticipo);
  const anticipoEnPantalla = anticipoEscritoAca.campos ? anticipoDe(anticipoEscritoAca.campos, baseDelAnticipo) : null;
  const anticipoGuardado = conAnticipo && viva ? anticipoDe(viva, delVisto?.monto ?? null) : null;
  /** Lo escrito, listo para guardar. null: esta persona no lo toca, o la base no lo tiene. */
  const anticipoListo = base => (puedeEditarAnticipo ? anticipoParaGuardar(anticipoForm, base) : null);
  /** Guardarlo en un pedido que ya existe, si cambió. Aprobado ya, queda dicho en el historial y les llega a los de la compra. */
  const guardarElAnticipo = async sol => {
    const r = anticipoListo(baseDelAnticipo);
    if (!r) return null;
    if (r.error) return r.error;
    // Lo último que se guardó desde esta ventana manda sobre `sol`: al salir
    // del casillero y cerrar enseguida, `sol` todavía es el de antes.
    const antes = anticipoEscrito(anticipoYaGuardado.current?.id === sol.id ? anticipoYaGuardado.current.campos : sol), ahora = anticipoEscrito(r.campos);
    if (antes.tipo === ahora.tipo && Number(antes.valor) === Number(ahora.valor)) return null;
    const err = await guardarAnticipo(sol.id, r.campos);
    if (err) return err;
    anticipoYaGuardado.current = { id: sol.id, campos: r.campos };
    setViva(v => (v ? { ...v, ...r.campos } : v));
    if (["aprobada", "comprada"].includes(sol.estado)) {
      const a = anticipoDe(r.campos, baseDelAnticipo);
      await comentarSolicitud(sol, { quien: currentUser,
        texto: a ? `Cambió lo que se paga al comprar. ${notaDelAnticipo(a)}` : "Cambió lo que se paga al comprar: ya no hay anticipo, se paga todo." });
    }
    return null;
  };
  // SE GUARDA SOLO (Hernán, 16/12/2026: «la apruebo, la vuelvo a abrir para
  // modificar la cantidad de anticipo y no guarda la última instrucción
  // corregida»). Con la orden aprobada no hay «Guardar», y «Cerrar» no
  // guardaba: el anticipo corregido se perdía. Ahora se guarda al salir del
  // casillero, al elegir «Todo» y al cerrar la ventana.
  const anticipoYaGuardado = useRef(null);
  const guardarElAnticipoYa = async () => {
    if (!viva?.id || !puedeEditarAnticipo) return true;
    const err = await guardarElAnticipo(viva);
    if (err) { setError(err); return false; }
    return true;
  };
  const cerrarGuardando = async () => {
    if (await guardarElAnticipoYa()) onCerrar();
  };
  useEffect(() => {
    if (anticipoForm.tipo === TODO) guardarElAnticipoYa();
    // eslint-disable-next-line
  }, [anticipoForm.tipo]);
  useEffect(() => {
    let vivo = true;
    if (!viva?.id || !["aprobada", "comprada", "recibida"].includes(viva.estado)) { setLoPagado(null); return; }
    pagadoDeLaCompra(viva).then(r => { if (vivo) setLoPagado(r); }, () => {});
    return () => { vivo = false; };
    // eslint-disable-next-line
  }, [viva?.id, viva?.estado, viva?.factura_id, viva?.pagado_at, viva?.pagado_monto]);
  useEffect(() => {
    let vivo = true;
    if (!viva?.id || !["comprada", "recibida"].includes(viva.estado)) { setDeLaBase(null); return; }
    deudaDeLaOrden(viva).then(r => { if (vivo) setDeLaBase(r); }, () => { if (vivo) setDeLaBase(null); });
    return () => { vivo = false; };
    // eslint-disable-next-line
  }, [viva?.id, viva?.estado, viva?.factura_id, viva?.pagado_at, viva?.pagado_monto, loPagado]);
  // TODOS LOS ANTICIPOS DE LA ORDEN (anticipos.js): el que se aprobó con el
  // visto y los de después, cada uno con lo que le falta.
  const susAnticipos = conAnticipo && viva && ["aprobada", "comprada", "recibida"].includes(estado) && !masAnticipos.sinTabla
    ? anticiposDeLaOrden({ orden: viva, filas: masAnticipos.filas, base: delVisto?.monto ?? null, pagado: loPagado?.pagado ?? 0 })
    : null;
  // «OTRO ANTICIPO» EN CUALQUIER ORDEN (Hernán, 10/12/2026: «hay anticipos que
  // se pueden poner en orden de compra… sin documento»). Hasta acá aparecía
  // solo si la orden se había aprobado con un anticipo: en una aprobada para
  // pagar «Todo» no había cómo darle un anticipo. Ahora también, sin subir
  // ningún papel, mientras no haya salido plata y la factura no esté en el
  // control: lo pagado se reparte entre los anticipos, en orden, y uno nuevo
  // se comería un pago que se hizo por otra cosa. Con la factura ya en el
  // control, lo que se autoriza es un pago de esa factura (Proveedores).
  const facturaDeLaOrden = loPagado?.documento && !loPagado.documento.aCuenta ? loPagado.documento : null;
  const primerAnticipo = !!susAnticipos && !susAnticipos.lista.length && ["aprobada", "comprada"].includes(estado)
    && loPagado != null && !(loPagado.pagado > 0.005) && !facturaDeLaOrden;
  // LA FACTURA YA ESTÁ EN EL CONTROL Y TIENE SALDO: se le autoriza un pago desde
  // acá también (migración 216), el mismo que en Proveedores. Pedir uno nuevo,
  // solo en una orden sin anticipos: la que los tiene sigue con «Otro anticipo».
  // Lo ya autorizado se ve siempre: también lo que se autorizó desde Proveedores.
  const [pagoDeLaFactura, setPagoDeLaFactura] = useState(null);
  const conPagoDeLaFactura = !!facturaDeLaOrden && !!susAnticipos && estado !== "anulada";
  // Un alcance de antes de la factura no cuenta: la orden sigue siendo una que se paga entera.
  const pedirPagoDeLaFactura = conPagoDeLaFactura && !susAnticipos.lista.some(a => a.tipo !== ALCANCE);
  const cargarPagoDeLaFactura = useCallback(async () => {
    setPagoDeLaFactura(conPagoDeLaFactura ? await facturaParaAutorizar(facturaDeLaOrden.id) : null);
    // eslint-disable-next-line
  }, [conPagoDeLaFactura, facturaDeLaOrden?.id]);
  useEffect(() => { cargarPagoDeLaFactura(); }, [cargarPagoDeLaFactura]);
  // Con más de un anticipo, «anticipo aprobado» es la suma de los que tienen visto.
  const anticipoDeLaPlata = susAnticipos && susAnticipos.lista.some(a => a.id != null && a.tipo !== DIFERENCIA && a.tipo !== ALCANCE && a.estado === APROBADO)
    ? { tipo: MONTO, pct: null, monto: susAnticipos.aprobado, base: delVisto?.monto ?? null, saldo: susAnticipos.despues }
    : anticipoGuardado;
  // Lo que compras tiene por pagar HOY: el anticipo con visto que falta, o nada dicho.
  const porPagarHoy = estado !== "aprobada" && !(loPagado?.documento?.aOficina > 0.005) ? susAnticipos?.porPagar || null : null;
  // Y lo que falta pagar en total: lo del documento del control, o ese anticipo si el documento todavía es el anticipo.
  const faltaDelDocumento = loPagado?.documento ? Math.max(0, Math.round((Number(loPagado.documento.total) - loPagado.documento.aOficina - (loPagado.pagado || 0)) * 100) / 100) : 0;
  const faltaPagarDelDocumento = Math.max(faltaDelDocumento, porPagarHoy?.monto || 0);
  // Ya hubo un pago y falta otro: el segundo anticipo, el saldo.
  const faltaOtroPago = !!viva?.pagado_at && !!viva.factura_id && estado !== "anulada" && faltaPagarDelDocumento > 0.005;
  // Con qué clase entra al control lo que compras carga al pagar: el anticipo
  // aprobado, sin el número de ninguna factura, entra como anticipo.
  const claseQueEntra = claseAlCargar({ clase: compra.clase, total: compra.monto, numero: compra.numero,
    anticipo: anticipoGuardado?.monto ?? (susAnticipos?.aprobado > 0.005 ? susAnticipos.aprobado : null), base: delVisto?.monto ?? null });
  // En una orden comprada, «se le debe al proveedor» es el de la base.
  const laPlata = viva && loPagado && ["aprobada", "comprada", "recibida"].includes(estado)
    ? conLaDeudaDeLaBase(plataDeLaCompra({ estado, base: delVisto?.monto ?? null, de: delVisto?.de || null, anticipo: anticipoDeLaPlata,
      pagado: loPagado.pagado, segun: loPagado.segun, documento: loPagado.documento, listados: !!susAnticipos?.lista.length }), deLaBase)
    : null;
  // LOS ANTICIPOS, EN UN SOLO LUGAR (Hernán, 14/12/2026: «anticipos también se
  // repite dos veces, uno arriba y otro abajo»). Hasta el visto es una pregunta
  // del pedido: cuánto se paga al comprar. Con el visto es la lista, adentro de
  // «La plata de esta compra», y desde ahí se cambia.
  // EL ALCANCE (Hernán, 29/12/2026): la orden se pagó entera, sin cotización ni
  // factura, y hay que pagarle más al proveedor antes de que la factura
  // llegue. No se edita: se le suma plata, con su visto (anticipos.js).
  const puedeAlcance = !!susAnticipos && estado !== "anulada" && (apruebo || esMia || gestionaCompras)
    && puedeUnAlcance({ estado, base: delVisto?.monto ?? null, documento: loPagado?.documento || null, anticipos: susAnticipos });
  const listaDeAnticipos = !!susAnticipos && (susAnticipos.lista.length > 0 || primerAnticipo || puedeAlcance);
  const seVeLaPlata = !!laPlata && (laPlata.avisos.length > 0 || laPlata.filas.some(f => f.k !== "compra") || (susAnticipos?.lista.length > 0));
  // CUÁNTO SE ESTIMA deja de preguntarse cuando hay un monto cierto: el de la
  // cotización le gana al estimado en todas las cuentas. Lo que se había
  // estimado no se borra, y a quien aprueba se le dice si era otro número.
  const loCierto = cuenta?.total ?? (delVisto?.de !== "estimado" ? delVisto?.monto ?? null : null);
  const montoCierto = loCierto > 0;
  const seEstima = !["comprada", "recibida"].includes(estado) && !montoCierto;
  const estimabanOtro = Number(viva?.monto_estimado) > 0 && !seEstima && (!montoCierto || Math.abs(Number(viva.monto_estimado) - loCierto) > 0.02);
  useEffect(() => {
    let vivo = true;
    if (!deObraYDeCompras || !viva?.id) { setDelControl([]); return; }
    documentosDelControlPara(viva).then(r => { if (vivo) setDelControl(r.candidatas || []); }).catch(() => {});
    return () => { vivo = false; };
    // eslint-disable-next-line
  }, [deObraYDeCompras, viva?.id, viva?.pagado_at]);

  // Los rubros de la obra de este proyecto: contra qué se está pidiendo.
  const [obra, setObra] = useState(null);
  const [rubros, setRubros] = useState([]);
  const [actividades, setActividades] = useState([]);
  useEffect(() => {
    let vivo = true;
    const lead = leadDe(form.lead_id);
    if (!lead) { setObra(null); setRubros([]); setActividades([]); return; }
    rubrosDelProyecto(lead).then(r => {
      if (!vivo) return;
      setObra(r.obra); setRubros(r.rubros); setActividades(r.actividades || []);
    });
    return () => { vivo = false; };
  }, [form.lead_id]);
  // LAS ÓRDENES DE CAMBIO DE LA OBRA (Hernán, 23/12/2026: «Agrega caja chica y
  // órdenes de compra»; eligió «La orden entera»). La orden de compra puede ir
  // contra una adición de una orden que todavía no se aprobó: queda ahí, sin
  // sumar al control, y la base la pasa al rubro cuando se aprueba (238).
  // Todas, para poder decir también por qué una partida ya no espera nada.
  const [ocs, setOcs] = useState({ ordenes: [], lineas: [] });
  useEffect(() => {
    let vivo = true;
    if (!obra?.id) { setOcs({ ordenes: [], lineas: [] }); return; }
    (async () => {
      const { data: os } = await supabase.from("ordenes_cambio")
        .select("id,codigo,numero,titulo,estado,anulada,reemplazada_at,revision_de").eq("obra_id", obra.id);
      const { data: ls } = os?.length
        ? await supabase.from("orden_cambio_lineas")
          .select("id,orden_id,tipo,item,descripcion,unidad,cantidad,precio_unitario,orden").in("orden_id", os.map(o => o.id))
        : { data: [] };
      if (vivo) setOcs({ ordenes: os || [], lineas: ls || [] });
    })();
    return () => { vivo = false; };
  }, [obra?.id]);
  const porAprobar = useMemo(() => ordenesParaGastar(ocs.ordenes, ocs.lineas, ivaDelControl(rubros)), [ocs, rubros]);
  // La partida de esta orden, si va a una: en ámbar si espera; si no, por qué hay que reasignarla.
  const partidaDeLaOrden = !form.obra_rubro_id && !form.obra_actividad_id && form.orden_cambio_linea_id
    ? laPartida(form.orden_cambio_linea_id, ocs.ordenes, ocs.lineas) : null;
  // Contra qué se pide: la agrupación, que es cómo se ejecuta la obra. El
  // capítulo —cómo se contrató— sale solo del rubro, cuando se elige uno.
  // Lo que una orden QUITA —su renglón en negativo— no es algo que se compre
  // (`recibeGasto`): no se ofrece en el presupuesto al costado.
  // Las agrupaciones de las órdenes de cambio aprobadas, aparte en la lista:
  // son adicionales al contrato y se buscan por su número.
  const agrupacionesDeOrdenes = actividades.filter(esDeOrden);
  const agrupacionesDelContrato = actividades.filter(a => !esDeOrden(a));
  // Contra qué va este pedido, en palabras. El capítulo aparece solo en los
  // pedidos viejos, de cuando se apuntaba así; se muestra igual para no dejar
  // en blanco algo que sí estaba decidido.
  const imputado = (() => {
    const act = actividades.find(a => String(a.id) === String(form.obra_actividad_id || ""));
    const rub = rubros.find(r => String(r.id) === String(form.obra_rubro_id || ""));
    const partes = [];
    if (act) partes.push(act.codigo ? `${act.codigo} · ${act.nombre}` : act.nombre);
    if (rub) partes.push(`rubro ${rub.numero}, ${rub.descripcion}`);
    if (!partes.length && form.capitulo) partes.push(`el capítulo ${form.capitulo}`);
    if (!partes.length && partidaDeLaOrden) partes.push(partidaDeLaOrden.espera
      ? `${partidaDeLaOrden.codigo} por aprobar · ${partidaDeLaOrden.texto}`
      : `${partidaDeLaOrden.codigo || "una orden de cambio"} (reasignar: ${partidaDeLaOrden.porque.replace(/\.$/, "")})`);
    return partes.join(" — ");
  })();

  // ── A QUÉ RUBRO VA CADA RENGLÓN (Hernán, 11/12/2026: «el camino de la
  // asignación puede iniciar desde la proforma, no en la factura
  // necesariamente»). Se elige sobre la cotización, con el buscador, y queda
  // guardado en sus renglones (migración 217). De ahí sale el reparto del
  // anticipo y de la factura que llega después, aunque llegue en un renglón.
  const opcionesDeRubros = useMemo(() => opcionesDeDestino({ rubros,
    detalleDe: r => (r.total_base != null ? `presupuesto ${plataDelDestino(r.total_base)}` : "") }), [rubros]);
  // Y las adiciones de las órdenes de cambio por aprobar, para que el renglón
  // que va a una diga a cuál («OC-12 por aprobar · …»).
  const opcionesDeRenglones = useMemo(() => [...opcionesDeRubros, ...opcionesPorAprobar(porAprobar)], [opcionesDeRubros, porAprobar]);
  const partidasPorAprobar = useMemo(() => Object.fromEntries(porAprobar.flatMap(o =>
    o.adiciones.map(a => [a.id, `${o.codigo} por aprobar · ${a.texto}`]))), [porAprobar]);
  // El papel cuyo reparto manda: la cotización elegida, o la única.
  const papelDelReparto = enJuego || null;
  const renglonesDelPedido = useMemo(() => (papelDelReparto ? renglonesDeLaCotizacion(renglones.items, papelDelReparto.id) : []),
    [renglones.items, papelDelReparto]);
  const puedeAsignar = !!viva?.lead_id && rubros.length > 0 && estado !== "anulada" && renglones.sinDestinos === false
    && (puedeEditar || apruebo || gestionaCompras);
  // Todo lo que se compra ya dice a qué rubro va: el destino de la orden no
  // recibe nada, y no se lee ni se pide. Hernán, 14/12/2026: «se repite el
  // campo de cargar al presupuesto»: con los ocho renglones en su rubro, abajo
  // se leía «Sin asignar todavía» y pedía elegir una agrupación.
  const conRubro = viva?.lead_id && renglones.sinDestinos === false && seCompra
    ? seCompra.renglones.filter(r => destinoDe(renglones.items.find(x => x.id === r.id))).length : 0;
  const todoConRubro = conRubro > 0 && conRubro === seCompra.renglones.length;
  const algoConRubro = conRubro > 0;
  // Lo que NOVA leyó del último papel, para poder volver a usarlo si se eligió el reparto de la cotización.
  const [leidosDelPapel, setLeidosDelPapel] = useState([]);
  const [proponiendo, setProponiendo] = useState(null);
  const [avisoDestino, setAvisoDestino] = useState("");

  /** Elegir a dónde va un renglón de la cotización: se guarda solo. */
  const ponerDestino = async (item, destino) => {
    setAvisoDestino("");
    setRenglones(r => ({ ...r, items: r.items.map(x => (x.id === item.id ? { ...x, ...columnasDelDestino(destino), destino } : x)) }));
    const err = await guardarDestino(item.id, destino);
    if (err) { setAvisoDestino(err); await cargarRenglones(); }
  };
  /** «NOVA propone los rubros»: solo para los renglones sin destino. */
  const pedirPropuesta = async adjunto => {
    setProponiendo(adjunto.id); setAvisoDestino("");
    const r = await proponerRubros(renglones.items.filter(x => Number(x.adjunto_id) === Number(adjunto.id)), rubros);
    setProponiendo(null);
    if (r.error) setAvisoDestino(`NOVA no pudo proponer los rubros: ${r.error}`);
    else if (!r.propuestos) setAvisoDestino("NOVA no se animó con ninguno: elegilos en el presupuesto, tocando cada renglón.");
    await cargarRenglones();
  };
  /**
   * Lo que NOVA leyó de un papel, a la ventana. Si el papel viene en un solo
   * renglón y la cotización ya está repartida, manda el reparto de la
   * cotización, llevado al total del papel.
   */
  const usarLoLeido = (leidos, total) => {
    setLeidosDelPapel(leidos);
    cambiarRenglones(leidos.length <= 1 && cotizacionRepartida(renglonesDelPedido) ? renglonesDelPedido : leidos, total);
  };
  // EL REPARTO DE LA COTIZACIÓN, YA PUESTO al pagar y cargar: si nadie leyó
  // otro papel ni repartió a mano, el anticipo o la compra entran al control
  // con los rubros que se eligieron sobre la cotización.
  useEffect(() => {
    const delPedido = conPorAprobar(renglonesDelPedido);
    if (!cotizacionRepartida(delPedido)) {
      if (itemsFactura.length && itemsFactura.every(x => x.deLaCotizacion)) cambiarRenglones([]);
      return;
    }
    const soloDeLaCotizacion = itemsFactura.every(x => x.deLaCotizacion);
    if (!soloDeLaCotizacion || (!itemsFactura.length && reparto.length)) return;
    cambiarRenglones(delPedido);
    // eslint-disable-next-line
  }, [renglonesDelPedido, compra.monto, llego?.datos?.total]);

  // ── EL PRESUPUESTO ENTERO, AL COSTADO DEL PEDIDO ──────────────────────────
  // Como en Diferencias y en Beneficios: el contrato a la vista mientras se
  // mira lo que se pide, y debajo de cada rubro la plata que le queda.
  //
  // Y ES DONDE SE ELIGE (Hernán, 12/12/2026: «siempre que se debe escoger algo
  // del presupuesto que aparezca de esa manera, es mejor que un drop-down»).
  // Contra qué va la orden, a qué rubro va cada renglón de la cotización o de
  // la factura, y entre qué rubros se reparte: se toca lo que hay que asignar y
  // después el rubro. Lo ve también quien no ve la plata, sin los precios.
  const [verPresupuesto, setVerPresupuesto] = useState(false);
  const [buscaRubro, setBuscaRubro] = useState("");
  // { tipo: "destino" } | { tipo: "renglon", id } | { tipo: "factura", k } | { tipo: "reparto" }
  const [eligiendoEn, setEligiendoEn] = useState(null);
  const rubrosDelContrato = (delControlDeObra?.rubros || rubros || []).filter(r => !r.oculto && recibeGasto(r));
  const hayPresupuesto = veElPresupuesto && rubrosDelContrato.length > 0;
  const alPresupuesto = rubrosDelContrato.length > 0 && ((hayPresupuesto && verPresupuesto) || !!eligiendoEn);
  const abrirParaElegir = que => { setBuscaRubro(""); setEligiendoEn(que); };
  // Lo que este pedido le saca a cada rubro, para decirlo debajo de cada uno.
  const partesPorRubro = {}, partesPorAgrupacion = {};
  if (porPartes) porPartes.forEach(f => {
    if (f.tipo === "rubro") partesPorRubro[f.id] = f.estePedido;
    if (f.tipo === "agrupacion") partesPorAgrupacion[f.id] = f.estePedido;
  });
  else if (presupuestoDe?.estePedido > 0) {
    if (destinoAhora.obra_rubro_id) partesPorRubro[destinoAhora.obra_rubro_id] = presupuestoDe.estePedido;
    else if (destinoAhora.obra_actividad_id) partesPorAgrupacion[destinoAhora.obra_actividad_id] = presupuestoDe.estePedido;
  }
  const debajoDeCadaRubro = alPresupuesto && veElPresupuesto && conEstaPantalla
    ? loDeCadaRubro({ ...conEstaPantalla, solicitud: solicitudAhora, partes: partesPorRubro }) : {};
  const debajoDeCadaAgrupacion = alPresupuesto && veElPresupuesto && conEstaPantalla && eligiendoEn?.tipo === "destino"
    ? loDeCadaAgrupacion({ ...conEstaPantalla, solicitud: solicitudAhora, partes: partesPorAgrupacion }) : {};
  // El renglón que se está eligiendo, de la cotización o de la factura.
  const renglonEligiendo = eligiendoEn?.tipo === "renglon" ? renglones.items.find(x => x.id === eligiendoEn.id) || null
    : eligiendoEn?.tipo === "factura" ? itemsFactura.find(x => x.k === eligiendoEn.k) || null : null;
  const marcasDelPedido = (() => {
    if (!alPresupuesto) return {};
    const m = {};
    if (eligiendoEn?.tipo === "destino" && puedeEditarImputacion) rubrosDelContrato.filter(r => r.actividad_id == null).forEach(r => { m[r.id] = { texto: "sin agrupación", bloquea: true }; });
    if (eligiendoEn?.tipo === "reparto") (reparto || []).forEach(x => { if (x.tipo === "rubro" || x.tipo == null) m[x.id] = { texto: "en el reparto" }; });
    // Al elegir un renglón, lo de la orden no dice nada de ese renglón.
    else if (eligiendoEn?.tipo === "renglon" || eligiendoEn?.tipo === "factura") return m;
    else if (form.obra_rubro_id) m[form.obra_rubro_id] = m[form.obra_rubro_id] || { texto: "esta orden" };
    else if (form.obra_actividad_id) rubrosDelContrato.filter(r => String(r.actividad_id) === String(form.obra_actividad_id)).forEach(r => { m[r.id] = m[r.id] || { texto: "su agrupación" }; });
    return m;
  })();
  const elegidoEnElPanel = eligiendoEn?.tipo === "destino"
    ? (form.obra_rubro_id ? `rubro:${form.obra_rubro_id}` : form.obra_actividad_id ? `act:${form.obra_actividad_id}`
      : form.orden_cambio_linea_id ? `ocl:${form.orden_cambio_linea_id}` : null)
    : renglonEligiendo ? destinoDe(renglonEligiendo) : null;
  const textoDelPanel = !eligiendoEn ? (puedeEditarImputacion ? { texto: "Tocá un rubro para que el pedido vaya contra él" } : null)
    : eligiendoEn.tipo === "destino" ? { texto: porAprobar.length
      ? "Tocá el rubro contra el que va la orden, o abajo una agrupación entera o una orden de cambio por aprobar"
      : "Tocá el rubro contra el que va la orden, o abajo una agrupación entera" }
    : eligiendoEn.tipo === "reparto" ? { texto: "Tocá los rubros entre los que se reparte la factura; otro toque lo saca" }
    : renglonEligiendo ? { texto: `¿A qué rubro va «${String(renglonEligiendo.descripcion || "este renglón").slice(0, 60)}»?`
      + (!porAprobar.length ? ""
        : eligiendoEn.tipo === "factura" ? " También puede ir abajo, a una orden de cambio por aprobar."
          : " A una orden de cambio por aprobar se manda al cargar la factura al control.") } : null;

  /** Contra qué va la orden: se elige y, en una orden ya guardada, se guarda sola. */
  const elegirDestino = async campos => {
    const nuevo = { ...form, ...campos };
    setForm(nuevo);
    setEligiendoEn(null);
    if (!editando || !viva?.id || !puedeEditarImputacion) return;
    setGuardandoImp(true); setAvisoImp("");
    const err = await guardarImputacion(viva.id, nuevo);
    setGuardandoImp(false);
    if (err) { setAvisoImp(err); return; }
    setViva(v => ({ ...v,
      obra_actividad_id: nuevo.obra_actividad_id ? Number(nuevo.obra_actividad_id) : null,
      obra_rubro_id: nuevo.obra_rubro_id ? Number(nuevo.obra_rubro_id) : null,
      capitulo: nuevo.capitulo || null,
      orden_cambio_linea_id: nuevo.orden_cambio_linea_id ? Number(nuevo.orden_cambio_linea_id) : null,
    }));
    setAvisoImp("Guardado.");
    onCambio?.();
  };
  /** El siguiente renglón sin rubro de la misma lista, o ninguno. */
  const siguienteSinRubro = (lista, actual) => {
    const i = lista.indexOf(actual);
    const orden = [...lista.slice(i + 1), ...lista.slice(0, Math.max(0, i))];
    return orden.find(x => !destinoDe(x)) || null;
  };
  /** Un renglón a su rubro o a su capítulo, y al siguiente que falte. */
  const elegirParaElRenglon = destino => {
    if (!eligiendoEn || !renglonEligiendo) return;
    if (eligiendoEn.tipo === "renglon") {
      const it = renglonEligiendo;
      const lista = renglones.items.filter(x => Number(x.adjunto_id) === Number(it.adjunto_id) && x.aprobado !== false
        && !(decidePorRenglon && Number(it.adjunto_id) === Number(enJuego?.id) && fuera.has(x.id)));
      const conEste = lista.map(x => (x.id === it.id ? { ...x, ...columnasDelDestino(destino), destino } : x));
      ponerDestino(it, destino);
      const sigue = siguienteSinRubro(conEste, conEste.find(x => x.id === it.id));
      setEligiendoEn(sigue ? { tipo: "renglon", id: sigue.id } : null);
      return;
    }
    const nuevos = itemsFactura.map(x => (x.k === eligiendoEn.k
      ? { ...x, destino, obra_rubro_id: destino?.startsWith("rubro:") ? Number(destino.slice(6)) : null } : x));
    // La adición de una orden de cambio por aprobar es de esta factura, no de
    // la cotización: la cotización guarda rubros, agrupaciones y capítulos.
    const vaAUnaPorAprobar = String(destino || "").startsWith("ocl:");
    if (renglonEligiendo.deLaCotizacion && renglonEligiendo.id != null) {
      const id = renglonEligiendo.id;
      if (vaAUnaPorAprobar) { setAPorAprobar(m => ({ ...m, [id]: destino })); cambiarRenglones(nuevos); }
      else { sinPorAprobar(id); ponerDestino(renglonEligiendo, destino); }
    } else cambiarRenglones(nuevos);
    const sigue = siguienteSinRubro(nuevos, nuevos.find(x => x.k === eligiendoEn.k));
    setEligiendoEn(sigue ? { tipo: "factura", k: sigue.k } : null);
  };
  const alTocarRubro = rb => {
    if (!eligiendoEn) {
      if (puedeEditarImputacion) elegirDestino({ obra_actividad_id: String(rb.actividad_id), obra_rubro_id: String(rb.id), capitulo: rb.capitulo || "", orden_cambio_linea_id: "" });
      return;
    }
    if (eligiendoEn.tipo === "destino") {
      elegirDestino({ obra_actividad_id: String(rb.actividad_id), obra_rubro_id: String(rb.id), capitulo: rb.capitulo || "", orden_cambio_linea_id: "" });
      return;
    }
    if (eligiendoEn.tipo === "reparto") { setReparto(r => marcar(r, rb.id)); return; }
    elegirParaElRenglon(`rubro:${rb.id}`);
  };
  const agrupacionesDelPanel = eligiendoEn?.tipo === "destino" ? [
    ...agrupacionesDelContrato.map(a => ({ ...a, grupo: "AGRUPACIONES ENTERAS" })),
    ...agrupacionesDeOrdenes.map(a => ({ ...a, grupo: "ÓRDENES DE CAMBIO APROBADAS" })),
  ] : [];

  /**
   * La solicitud existe en la base, cueste lo que cueste.
   *
   * Adjuntar un archivo necesita un id del que colgarlo. En vez de pedirle a
   * quien pide que guarde primero y vuelva —que es cuando la proforma se queda
   * en el teléfono—, el primer archivo guarda el borrador solo.
   */
  async function asegurarSolicitud() {
    if (viva) return viva;
    if (!form.lead_id) { setAvisoPapel("Elegí el proyecto antes de adjuntar."); return null; }
    if (!form.descripcion?.trim()) { setAvisoPapel("Escribí qué hace falta antes de adjuntar."); return null; }
    const r = await crearSolicitud(form, currentUser);
    if (r.error) { setAvisoPapel(r.error); return null; }
    setViva(r.solicitud);
    setAvisoPapel("");
    await transferencia.guardar(r.solicitud);
    onCambio?.();
    return r.solicitud;
  }

  /**
   * Sube una cotización al pedido. NOVA lee el membrete: el proveedor, el RUC
   * y el total salen del papel y no de lo que alguien teclee en la obra, que
   * es de donde salen "Kiwy", "FERRETERIA KIWY" y "kywi" como tres proveedores
   * distintos. Si no puede leerla, se sube igual, sin proveedor, y se escribe
   * en la fila.
   *
   * @returns { error } si no se pudo subir, o { aviso } si subió sin leerse
   */
  async function subirCotizacion(sol, archivo, { esFactura = false } = {}) {
    const leido = await leerProforma(archivo).catch(() => ({}));
    const canon = leido.proveedor ? await proveedorCanonico(leido).catch(() => ({})) : {};
    // QUÉ PAPEL ES lo dice NOVA (Hernán, 16/12/2026): si ve una factura, una
    // nota de venta o un recibo, queda así aunque se haya subido como cotización.
    const papel = papelAlSubir({ comoFactura: esFactura, leido });
    const r = await subirAdjunto(sol, archivo, {
      tipo: "cotizacion", quien: currentUser, esFactura: esDeVenta(papel), papel,
      // Si NOVA no leyó de quién es, queda en blanco y se escribe. Antes quedaba
      // el nombre del archivo, y así salía en el listado.
      proveedor: canon.proveedor || "",
      monto: leido.monto || null,
      nota: leido.detalle || null,
    });
    if (r.error) return { error: `No se pudo subir "${archivo.name}": ${r.error}` };
    // LOS RENGLONES SE LEEN APARTE Y SIN ESPERAR: es otra lectura, más larga,
    // y quien sube tiene que poder pedir el visto ya. Quedan guardados cuando
    // NOVA termina, aunque la ventana se haya cerrado.
    if (r.adjunto && seLeeSola(archivo)) { yaSeIntento.current.add(r.adjunto.id); leerRenglones(r.adjunto, { archivo }); }
    // ¿QUÉ ES ESTE PAPEL? (Hernán, 15/12/2026: «puede ser proforma o
    // cotización, revisa qué es. Si es factura dice FACTURA y puedes revisar
    // en el SRI qué es, ya que tiene un número»). Con los 49 dígitos de la
    // autorización, lo dice el SRI: si la tiene autorizada como factura, queda
    // marcada como factura, se haya subido con el botón que sea.
    const delSri = r.adjunto && !leido.error && leido.clave
      ? await preguntarPorElPapel(r.adjunto, leido, { marcar: true }) : null;
    if (delSri) {
      const q = queDijoElSri(delSri);
      if (q.tono === "grave") return { aviso: `Se subió, y el SRI no va a aceptar este papel: ${q.texto}` };
      if (elSriConfirmaFactura(delSri)) {
        if (esFactura) return {};
        return { aviso: `Se subió, y el SRI dice que es ${q.texto.replace(/^Factura/, "la factura")}: quedó como factura.`
          + (vaDirectoAlControl ? " Para que entre al control, tocá «cargarla al control» en su fila." : "") };
      }
    }
    if (leido.error) return { aviso: "Se subió, pero NOVA no pudo leerla: completá proveedor y monto." };
    const avisos = [];
    if (!canon.proveedor) avisos.push("NOVA no encontró de qué proveedor es: escribilo en su fila.");
    // Se subió como cotización y NOVA ve un papel emitido: quedó con su nombre, y se dice.
    if (!esFactura && esDeVenta(papel)) {
      avisos.push(`NOVA leyó que es ${papelConArticulo(papel)}: quedó así.`
        + (vaDirectoAlControl ? " Para que entre al control, tocá «cargarla al control» en su fila." : "")
        + " Si NOVA se equivocó, tocá «cambiar».");
    }
    // Y al revés: se subió como factura y no tiene nada de factura. Queda como
    // la subieron: lo dijo una persona, y NOVA en la duda dice cotización.
    if (esFactura && !leido.esFactura && !leido.clave) {
      avisos.push("Quedó como factura, pero NOVA ve una cotización: no dice FACTURA ni NOTA DE VENTA, ni trae número. Si es una cotización o una proforma, tocá «cambiar» en su fila.");
    }
    return avisos.length ? { aviso: `Se subió. ${avisos.join(" ")}` } : {};
  }

  /**
   * LE PREGUNTA AL SRI POR UN PAPEL DE LA ORDEN y guarda lo que contestó con el
   * papel (migración 226), para verlo en su fila y para que la factura entre
   * al control ya revisada.
   *
   * Si el SRI la tiene autorizada como factura, lo que dice manda sobre lo que
   * se leyó: el nombre legal del proveedor y el total. Y con `marcar`, el papel
   * queda marcado como factura.
   *
   * @param leido  { clave, ruc, iva } como lo leyó NOVA
   * @returns lo que contestó el SRI, o null si el papel no trae número de autorización
   */
  async function preguntarPorElPapel(adjunto, leido, { marcar = false } = {}) {
    if (!adjunto?.id || !leido?.clave) return null;
    setPreguntandoSri(p => ({ ...p, [adjunto.id]: true }));
    try {
      const r = await preguntarAlSri({ clave: leido.clave, ruc: leido.ruc, montos: { iva: leido.iva } });
      await guardarSriDelPapel(adjunto.id, r);
      const delSri = datosDelSri(r);
      if (delSri) {
        const canon = delSri.proveedor ? await proveedorCanonico({ proveedor: delSri.proveedor, ruc: delSri.ruc }).catch(() => ({})) : {};
        await actualizarAdjunto(adjunto.id, { proveedor: canon.proveedor || delSri.proveedor || adjunto.proveedor,
          monto: delSri.total ?? adjunto.monto });
        if (marcar && !adjunto.es_factura) await marcarComoFactura(adjunto.id, true);
      }
      return r;
    } finally {
      setPreguntandoSri(p => { const q = { ...p }; delete q[adjunto.id]; return q; });
    }
  }

  /**
   * «LEER DE NUEVO» LEE EL PAPEL ENTERO (Hernán, 17/12/2026: «volver a subir a
   * que NOVA la lea de nuevo, o borrarla para subir de nuevo por cualquier
   * error»). Antes volvía a leer solo los renglones: si al subirlo NOVA no
   * había leído el proveedor o el monto, no había cómo pedírselo otra vez.
   * Ahora lee las dos cosas, del archivo que ya está guardado. Lo que NOVA lee
   * reemplaza a lo que había; lo que no alcanza a leer, queda como estaba.
   */
  const releyendo = useRef(new Set());
  async function leerElPapel(a, { forzar = true } = {}) {
    if (!a?.id || releyendo.current.has(a.id)) return;
    releyendo.current.add(a.id);
    setNoSeLeyo(m => sinLaClave(m, a.id));
    setLeyendoRenglones(m => ({ ...m, [a.id]: "el proveedor y el monto" }));
    try {
      let archivo;
      try { archivo = await archivoDe(a); } catch (ex) {
        setNoSeLeyo(m => ({ ...m, [a.id]: ex?.message || "no se pudo abrir el archivo." }));
        return;
      }
      const leido = await leerProforma(archivo).catch(() => ({ error: true }));
      if (!leido.error) {
        const canon = leido.proveedor ? await proveedorCanonico(leido).catch(() => ({})) : {};
        const proveedor = canon.proveedor || leido.proveedor || a.proveedor;
        const monto = Number(leido.monto) > 0 ? leido.monto : a.monto;
        if (proveedor !== a.proveedor || monto !== a.monto) await actualizarAdjunto(a.id, { proveedor, monto });
        if (leido.clave && !a.clave_acceso) await preguntarPorElPapel(a, leido).catch(() => null);
      }
      setLeyendoRenglones(m => sinLaClave(m, a.id));
      // Los renglones, con el mismo archivo. Si la lectura de arriba no pudo,
      // esta llena el monto y el proveedor con el pie y el membrete.
      await leerRenglones(a, { archivo, forzar });
    } finally {
      releyendo.current.delete(a.id);
      setLeyendoRenglones(m => sinLaClave(m, a.id));
      await cargarPapeles();
    }
  }

  /** Borrar el papel, para volver a subirlo. Se pregunta antes: el archivo se va. */
  async function borrarElPapel(a) {
    if (!window.confirm("¿Borrar este papel? Después lo podés volver a subir.")) return;
    const err = await borrarAdjunto(a);
    setAvisoPapel(err ? `No se pudo borrar: ${err}` : "");
    await cargarPapeles();
    await cargarRenglones();
  }

  /** «Volver a preguntar», en la fila del papel: el SRI no contestó la primera vez. */
  async function volverAPreguntarAlSri(a) {
    await preguntarPorElPapel(a, { clave: a.clave_acceso, ruc: "" }, { marcar: !vaDirectoAlControl });
    await cargarPapeles();
  }

  /**
   * Las cotizaciones que se eligieron antes de que el pedido existiera: se
   * suben ahora que existe. Si alguna falla, queda en espera y se dice cuál:
   * un pedido no sale callado sin el papel que se le quiso poner.
   *
   * @returns null o el error
   */
  async function subirLasQueEsperan(sol) {
    if (!enEspera.length) return null;
    setSubiendo(true);
    const quedan = [];
    let error = null;
    for (const archivo of enEspera) {
      const r = await subirCotizacion(sol, archivo, { esFactura: facturasEnEspera.current.has(archivo) });
      if (r.error) { quedan.push(archivo); error = error || r.error; }
    }
    setEnEspera(quedan);
    setSubiendo(false);
    await cargarPapeles(sol.id);
    return error;
  }

  /**
   * UNA COTIZACIÓN QUE LLEGA, venga de donde venga: elegida con el botón,
   * pegada con Cmd+V o con «Pegar». Las tres hacen exactamente lo mismo.
   */
  async function recibirCotizacion(archivo, opciones = {}) {
    if (!archivo) return;
    // SIN PROYECTO O SIN DESCRIPCIÓN TODAVÍA NO HAY PEDIDO DEL QUE
    // COLGARLO. El archivo no se pierde: queda en espera, a la
    // vista, y se sube solo al guardar o al pedir el visto.
    if (!viva && (!form.lead_id || !form.descripcion?.trim())) {
      if (opciones.esFactura) facturasEnEspera.current.add(archivo);
      setEnEspera(l => [...l, archivo]);
      setAvisoPapel("");
      return;
    }
    // De a una: pegar dos veces seguidas no puede crear el pedido dos veces.
    if (recibiendo.current) { setAvisoPapel("Todavía se está subiendo la anterior. Esperá a que termine y pegala de nuevo."); return; }
    recibiendo.current = true;
    try { await subirLaQueLlego(archivo, opciones); } finally { recibiendo.current = false; }
  }

  // ¿COTIZACIÓN O FACTURA? (Hernán, 8/12/2026: «importante escoger si se sube
  // cotización o ya factura… cuando es factura puede ir directo a control,
  // como en caja chica»). Lo dice quien sube, con el botón que toca.
  //
  // La factura de una compra YA HECHA entra directo al control: NOVA la lee,
  // se mira lo que leyó y se carga. La que se sube antes de comprar queda en
  // la orden con su marca: es lo que se aprueba, y compras la carga al pagar.
  const vaDirectoAlControl = !!viva?.lead_id && (estado === "comprada" || estado === "recibida");
  // Compras, con la orden aprobada, sube la factura en «Pagar y cargar al
  // control», que además la lee: otro botón arriba para lo mismo sobra.
  const seLeeAlCargar = editando && gestionaCompras && estado === "aprobada";

  /**
   * AL VOLVER A LEER LA COTIZACIÓN DE LA QUE SE COMPRA UNA PARTE, QUEDA LO
   * ESCOGIDO. Su total es el del papel entero: «Leer el del pedido» lo ponía en
   * «Pagar y cargar al control», y la compra entraba por todo lo cotizado.
   * Null si el papel es otro (la factura de verdad) o se compra entero.
   */
  const quedaLoEscogido = (papel, delPapel) => {
    if (!papel || !soloParte || Number(papel.id) !== Number(enJuego?.id)) return null;
    const total = seCompra.cuenta.total;
    return { total, aviso: Number(delPapel) > 0 && Math.abs(Number(delPapel) - total) > 0.005
      ? `Ese papel es la cotización entera, de ${plataDeRenglon(delPapel)}: queda lo escogido, ${plataDeRenglon(total)}.` : "" };
  };

  /** NOVA lee la factura y deja lo leído a la vista, sin guardar nada en el control. */
  async function leerLaFacturaQueLlego(archivo, adjunto) {
    setLlego({ leyendo: true, adjunto, datos: {}, aviso: "" });
    const leido = await leerDocumentoDeCompra(archivo, { rubros }).catch(e => ({ error: e.message }));
    // Y EL SRI, con el número de autorización (Hernán, 15/12/2026): lo que
    // tiene autorizado manda sobre lo que se leyó del papel.
    const sri = !leido.error && leido.clave ? await preguntarPorElPapel(adjunto, leido) : null;
    const delSri = datosDelSri(sri);
    const canon = !leido.error && (delSri?.proveedor || leido.proveedor)
      ? await proveedorCanonico({ proveedor: delSri?.proveedor || leido.proveedor, ruc: delSri?.ruc || leido.ruc }).catch(() => ({})) : {};
    const dejado = quedaLoEscogido(adjunto, delSri?.total ?? leido.monto);
    const faltan = leido.error || delSri ? [] : [!leido.numero && "el número", !leido.fecha && "la fecha", leido.monto == null && !dejado && "el total"].filter(Boolean);
    const total = dejado ? String(dejado.total) : delSri?.total != null ? String(delSri.total) : leido.monto != null ? String(leido.monto) : adjunto?.monto != null ? String(adjunto.monto) : "";
    // NOVA ve una proforma o una cotización y el SRI no dice lo contrario: se avisa antes de cargarla.
    const noEsFactura = !leido.error && !delSri && leido.clase === "proforma"
      ? "NOVA dice que este papel es una proforma o una cotización, no la factura: no tiene número de autorización. Revisalo antes de cargarlo al control." : "";
    setLlego({
      leyendo: false, adjunto, sri,
      datos: {
        clase: delSri ? "factura" : ["nota_venta", "recibo"].includes(leido.clase) ? leido.clase : "factura",
        proveedor: canon.proveedor || delSri?.proveedor || leido.proveedor || adjunto?.proveedor || viva?.proveedor || "",
        ruc: delSri?.ruc || leido.ruc || canon.ruc || "", numero: delSri?.numero || leido.numero || "",
        fecha: delSri?.fecha || leido.fecha || new Date().toISOString().slice(0, 10),
        total,
      },
      aviso: [noEsFactura, dejado?.aviso, leido.error ? `NOVA no pudo leerla (${leido.error}). Completá los datos a mano.`
        : faltan.length ? `Revisá ${faltan.join(" y ")}: no se leyó del papel.` : ""].filter(Boolean).join(" "),
    });
    // Sus renglones, cada uno con el rubro que propone NOVA (Hernán, 11/12/2026).
    usarLoLeido(leido.error || dejado ? [] : renglonesLeidos(leido), Number(total) || 0);
  }

  /** Cerrar la factura que llegó sin cargarla: sus renglones y su reparto se van con ella. */
  function cerrarLaQueLlego() {
    setLlego(null);
    setItemsFactura([]);
    if (deRenglones) { setReparto([]); setDeRenglones(false); }
  }

  /** «Subir la factura». */
  async function recibirFactura(archivo) {
    if (!archivo) return;
    if (!vaDirectoAlControl) { recibirCotizacion(archivo, { esFactura: true }); return; }
    setAvisoPapel("");
    setSubiendo(true);
    const r = await subirAdjunto(viva, archivo, { tipo: "respaldo", quien: currentUser, esFactura: true, proveedor: viva.proveedor || null });
    setSubiendo(false);
    if (r.error) { setAvisoPapel(`No se pudo subir "${archivo.name}": ${r.error}`); return; }
    await cargarPapeles();
    await leerLaFacturaQueLlego(archivo, r.adjunto);
  }

  /** «cambiar», en la fila del papel: qué es, si NOVA se equivocó. */
  async function cambiarPapel(a, papel) {
    setAvisoPapel("");
    const err = await marcarPapel(a.id, papel);
    if (err) setAvisoPapel(err);
    setCambiandoPapel(null);
    await cargarPapeles();
  }

  /** «Es la factura», en un papel que ya está en la orden. */
  async function esLaFactura(a) {
    setAvisoPapel("");
    if (!vaDirectoAlControl) {
      const err = await marcarComoFactura(a.id, !a.es_factura);
      if (err) setAvisoPapel(err);
      await cargarPapeles();
      return;
    }
    setLlego({ leyendo: true, adjunto: a, datos: {}, aviso: "" });
    const { data, error: e } = await supabase.storage.from("task-files").download(a.storage_path);
    if (e || !data) { setLlego(null); setAvisoPapel("No se pudo abrir ese papel: " + (e?.message || "sin archivo")); return; }
    await leerLaFacturaQueLlego(new File([data], a.nombre || "factura", { type: data.type || "application/pdf" }), a);
  }

  async function subirLaQueLlego(archivo, opciones = {}) {
    setSubiendo(true);
    const sol = await asegurarSolicitud();
    if (!sol) { setSubiendo(false); return; }
    const r = await subirCotizacion(sol, archivo, opciones);
    // Y con ella, las que hubieran quedado esperando.
    const sinSubir = r.error ? null : await subirLasQueEsperan(sol);
    setSubiendo(false);
    if (r.error || sinSubir) { setAvisoPapel(r.error || sinSubir); return; }
    if (r.aviso) setAvisoPapel(r.aviso);
    await cargarPapeles(sol.id);
    // SUBIR LA COTIZACIÓN NUEVA ES MANDARLA (Hernán, 26/11/2026:
    // «residente envió otra cotización nueva, pero esta sigue como
    // devuelta»; «si tienen una nueva cotización, ¿no debería estar
    // en mi decisión otra vez?»). Si el pedido estaba devuelto,
    // vuelve solo a esperar el visto, la suba quien la suba: no
    // depende de acordarse de «Reenviar».
    if (vuelveSolaAlSubir({ solicitud: sol })) {
      const paraQuien = gerenteDelProyecto();
      // Pedir el visto arma el PDF y manda el correo: mientras tanto se dice qué está pasando.
      setVolvio("La cotización se subió. Volviendo a pedir el visto…");
      // Con la ventana ocupada: «Reenviar» a la vez mandaba dos pedidos de visto.
      setOcupado(true);
      const m = paraQuien ? await moverA(sol, "pendiente_aprobacion", {
        quien: currentUser, comentario: NOTA_AL_VOLVER_SOLA, paraQuien,
        titulo: tituloDelPaso("Aprobar compra", sol),
        siguientes: { ok: personaDeCompras(), no: sol.solicitante_id },
        // Si la sube quien da el visto, no se manda un correo a sí mismo.
        sinCorreo: String(paraQuien) === String(currentUser?.id),
      }) : { error: "no hay a quién pedirle el visto" };
      setOcupado(false);
      if (m.error) { setVolvio(""); setAvisoPapel(`La cotización se subió, pero el pedido sigue devuelto (${m.error}). Tocá «Reenviar».`); return; }
      setViva(v => ({ ...v, ...m.campos }));
      setVolvio("La cotización se subió y el pedido volvió a quien da el visto. No hace falta reenviarlo.");
      historialDe(sol.id).then(setHistorial);
      onCambio?.();
    }
  }

  // EL BOTÓN «PEGAR»: para el iPad y el teléfono, donde no hay Cmd+V. El
  // navegador pregunta si deja leer lo copiado; si no hay nada que sirva, se
  // dice qué hacer.
  async function pegarCotizacion() {
    setAvisoPapel("");
    const r = await archivoDelPortapapeles(typeof navigator !== "undefined" ? navigator.clipboard : null);
    if (r.error) { setAvisoPapel(r.error); return; }
    recibirCotizacion(r.archivo);
  }

  // PEGAR CON CMD+V, EN CUALQUIER PARTE DE LA VENTANA (Hernán, 3/12/2026:
  // «cuando se suba cotización… también que se pueda pegar un print screen o
  // doc»). No hay dónde "hacer foco" antes de pegar: una captura o un archivo
  // copiado entran como cotización, igual que elegidos con el botón.
  //
  // Solo mientras el pedido se arma o espera el visto. Después —al comprar, al
  // pagar— lo que se sube es la factura o el comprobante, y una captura pegada
  // al aire no puede adivinar cuál de los papeles es: ahí queda el botón.
  // El texto que se pega en un campo sigue siendo texto, y lo que se pega en
  // los anexos es de los anexos.
  const seEscuchaElPegado = puedeSubirPapeles && ["borrador", "requiere_info", "pendiente_aprobacion"].includes(estado);
  alPegar.current = { escucha: seEscuchaElPegado, recibir: recibirCotizacion };
  useEffect(() => {
    const pegar = ev => {
      const { escucha, recibir } = alPegar.current || {};
      if (!escucha || ev.defaultPrevented) return;
      if (esDeOtroLugarParaPegar(ev.target) || esTextoParaElCampo(ev.clipboardData, ev.target)) return;
      const archivo = archivoDeLoPegado(ev.clipboardData);
      if (!archivo) return;
      ev.preventDefault();
      recibir(conNombre(archivo));
    };
    window.addEventListener("paste", pegar);
    return () => window.removeEventListener("paste", pegar);
  }, []);

  // Mover de proyecto se guarda en el acto —no espera un Guardar— porque lo
  // que se corrige acá es un error que ya está molestando en el control de la
  // obra equivocada.
  async function cambiarProyecto(valor) {
    if (!valor || valor === String(form.lead_id)) return;
    const lead = leadDe(valor);
    setOcupado(true); setError("");
    const err = await moverDeProyecto(viva, valor, currentUser,
      lead ? proyectos.find(p => p.id === lead)?.nombre : "gasto de oficina");
    setOcupado(false);
    if (err) { setError(err); return; }
    setForm(f => ({ ...f, lead_id: valor, capitulo: "", obra_rubro_id: "", orden_cambio_linea_id: "" }));
    setViva(v => ({ ...v, lead_id: lead, capitulo: null, obra_rubro_id: null, orden_cambio_linea_id: null }));
    historialDe(viva.id).then(setHistorial);
    onCambio?.();
  }

  async function hacer(fn) {
    setOcupado(true); setError("");
    try {
      const r = await fn();
      if (r?.error) { setError(r.error); return; }
      onCambio?.();
      if (r?.cerrar !== false) onCerrar();
    } catch (ex) { setError(ex.message); } finally { setOcupado(false); }
  }

  // Quién es el gerente del proyecto: a quien le toca dar el visto. Sin uno
  // marcado, va al Director, que es quien siempre puede.
  const gerenteDelProyecto = () => {
    const owner = users.find(u => u.role === "owner");
    return users.find(u => u.role === "gerente")?.id || owner?.id || null;
  };
  const personaDeCompras = () => users.find(u => u.role === "assistant")?.id || gerenteDelProyecto();

  const nombreDeCompras = users.find(u => u.id === personaDeCompras())?.name?.split(" ")[0] || "compras";

  // ── EL AVISO A QUIEN PAGA (avisoDePago.js) ──
  // Al cargar el documento: lo que va a quedar por pagar de lo que toca ahora.
  const faltaAlCargar = faltaPagarAhora({ total: compra.monto, pagado: compra.pagaAhora, anticipo: anticipoGuardado?.monto });
  const avisaAlPagar = faltaAlCargar > 0.005 && String(personaDeCompras()) !== String(currentUser.id);
  // Y en una que ya está en el control: lo que toca ahora y no salió.
  const porPagarAhora = loPagado?.documento && ["comprada", "recibida"].includes(estado)
    ? faltaPagarAhora({ total: loPagado.documento.total - loPagado.documento.aOficina, pagado: loPagado.pagado, anticipo: susAnticipos?.aprobado > 0.005 ? susAnticipos.aprobado : anticipoGuardado?.monto }) : 0;
  const [avisosDePago, setAvisosDePago] = useState(null);
  const cargarAvisosDePago = useCallback(async () => {
    setAvisosDePago(viva?.id && ["comprada", "recibida"].includes(viva.estado) ? await avisosDePagoAbiertos(viva.id) : null);
  }, [viva?.id, viva?.estado]);
  useEffect(() => { cargarAvisosDePago().catch(() => {}); }, [cargarAvisosDePago]);
  const faltaAvisar = apruebo && !!avisosDePago && !avisosDePago.length && porPagarAhora > 0.005 && String(personaDeCompras()) !== String(currentUser.id);
  const avisarQuePague = () => hacer(async () => {
    const r = await avisarElPago({ ...viva, proveedor: suProveedor }, { monto: porPagarAhora, total: loPagado.documento.total, anticipo: anticipoGuardado?.monto }, personaDeCompras(), currentUser);
    if (!r) return { error: "No se pudo avisar: no quedó la tarea." };
    await cargarAvisosDePago();
    return { cerrar: false };
  });

  // ── EL PROVEEDOR, A MANO ──
  const alPonerProveedor = async r => {
    const antes = viva.proveedor || enJuego?.proveedor || "";
    setViva(v => ({ ...v, proveedor: r.proveedor }));
    // El documento que se está por cargar sale con el nombre corregido, si tenía el de antes.
    setCompra(c => (!String(c.proveedor || "").trim() || c.proveedor === antes ? { ...c, proveedor: r.proveedor } : c));
    if (r.papel) await cargarPapeles();
    historialDe(viva.id).then(setHistorial);
    onCambio?.();
  };
  /** El nombre, escrito en la fila de una cotización. La elegida es la de la orden: se corrigen juntas. */
  const nombrarCotizacion = async (a, nombre, elegida) => {
    if (String(nombre).trim() === String(a.proveedor || "").trim()) return;
    if (elegida && nombre.trim()) {
      const r = await ponerProveedor(viva, nombre, currentUser, { papel: a });
      if (r.error) { setError(r.error); return; }
      if (!r.papel) await actualizarAdjunto(a.id, { proveedor: r.proveedor, monto: a.monto });
      await alPonerProveedor({ ...r, papel: true });
      return;
    }
    await actualizarAdjunto(a.id, { proveedor: nombre, monto: a.monto });
    cargarPapeles();
  };

  const guardarYMandar = () => hacer(async () => {
    if (!form.lead_id) return { error: "Elegí el proyecto." };
    if (!form.descripcion?.trim()) return { error: "Escribe qué hace falta." };
    const ant = anticipoListo(baseDelAnticipo);
    if (ant?.error) return { error: ant.error };
    let s = viva;
    if (!s) {
      const r = await crearSolicitud(form, currentUser);
      if (r.error) return r;
      s = r.solicitud;
    } else {
      const err = await guardarSolicitud(s.id, form);
      if (err) return { error: err };
      // Lo escrito en el formulario, sobre el pedido como está HOY: el
      // formulario es de cuando se abrió la ventana, y su estado y su tarea
      // pueden ser de antes de que el pedido volviera solo al subir la cotización.
      s = { ...s, ...form, estado: s.estado, tarea_id: s.tarea_id };
    }
    const noSeGuardoElAnticipo = await guardarElAnticipo(s);
    if (noSeGuardoElAnticipo) return { error: noSeGuardoElAnticipo };
    if (ant?.campos) s = { ...s, ...ant.campos };
    const quien = gerenteDelProyecto();
    if (!quien) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
    // ANTES DE MANDAR, LOS PAPELES. El que da el visto lo recibe por correo
    // con las cotizaciones: si salen después, aprueba sin verlas. Y si una no
    // sube, el pedido no se manda: se dice cuál y queda todo como estaba.
    setViva(s);
    const sinSubir = await subirLasQueEsperan(s);
    if (sinSubir) return { error: `${sinSubir} El pedido quedó guardado y todavía no se mandó.` };
    // CON PAPEL, SIN MONTO NI PROVEEDOR, NO SALE (Hernán, 17/12/2026: «envío a
    // aprobar y sale sin monto y sin información»). Se mira la base, no la
    // pantalla: los papeles recién subidos todavía no están en la lista.
    const falta = faltaParaElVisto(await adjuntosDe(s.id), s.monto_estimado);
    if (falta) {
      await cargarPapeles(s.id);
      return { error: leyendoRef.current.size
        ? "NOVA todavía está leyendo el papel. Esperá a que termine y volvé a mandarla: el pedido quedó guardado."
        : `${falta} El pedido quedó guardado y todavía no se mandó.` };
    }
    const sinTransferencia = await transferencia.guardar(s);
    if (sinTransferencia) return { error: `No se guardaron los datos de la transferencia: ${sinTransferencia} El pedido todavía no se mandó.` };
    return moverA(s, "pendiente_aprobacion", {
      quien: currentUser, comentario: comentario || null, paraQuien: quien,
      titulo: tituloDelPaso("Aprobar compra", s),
      // A QUIÉN LE TOCA DESPUÉS, resuelto acá. El que aprueba lo va a hacer
      // desde el correo, y el servidor no conoce al equipo: no sabe quién es
      // el asistente de compras ni el gerente del proyecto. Esa regla vive en
      // esta pantalla y de acá sale, para que no haya dos.
      siguientes: { ok: personaDeCompras(), no: s.solicitante_id },
    });
  });

  const soloGuardar = () => hacer(async () => {
    if (!form.lead_id) return { error: "Elegí el proyecto." };
    if (!form.descripcion?.trim()) return { error: "Escribe qué hace falta." };
    let sol = viva;
    if (!sol) {
      const r = await crearSolicitud(form, currentUser);
      if (r.error) return r;
      sol = r.solicitud;
      setViva(sol);
    } else {
      const err = await guardarSolicitud(sol.id, form);
      if (err) return { error: err };
    }
    const noSeGuardoElAnticipo = await guardarElAnticipo(sol);
    if (noSeGuardoElAnticipo) return { error: noSeGuardoElAnticipo };
    const sinSubir = await subirLasQueEsperan(sol);
    if (sinSubir) return { error: `${sinSubir} El pedido quedó guardado.` };
    const sinTransferencia = await transferencia.guardar(sol);
    return sinTransferencia ? { error: `El pedido quedó guardado, pero los datos de la transferencia no: ${sinTransferencia}` } : {};
  });

  // Aprobar guarda primero lo que haya corregido de la asignación: no hay un
  // "Guardar" en esta pantalla, y perder ese cambio al aprobar sería peor que
  // no haberlo dejado tocar.
  //
  // APROBAR POR RENGLONES. Con todo marcado es la aprobación de siempre. Con
  // algún renglón afuera se aprueba lo marcado: queda escrito en cada renglón
  // quién decidió, el pedido pasa a compras por el monto de lo aprobado y con
  // esa cotización, el historial dice qué entró y qué no, y a quien la pidió le
  // llega el aviso. Hay que decir por qué: es lo que va a leer esa persona.
  const aprobar = () => hacer(async () => {
    const falta = faltaParaAprobar(cuenta, comentario);
    if (falta) return { error: falta };
    // Mientras NOVA vuelve a leer la cotización, los renglones de la pantalla están por cambiar.
    if (enJuego && enJuego.id in leyendoRenglones) return { error: "NOVA está leyendo los renglones de esta cotización. Esperá a que termine y revisá lo marcado." };
    // Y que el pedido siga esperando el visto: si ya se decidió desde otra
    // pantalla o desde el correo, lo marcado acá no se escribe encima.
    const cambio = await siCambioElPedido(viva);
    if (cambio) return { error: cambio };
    // CUÁNTO SE PAGA AL COMPRAR queda dicho con el visto: en el pedido, en el
    // historial y en lo que le llega a quien compra.
    const ant = anticipoListo(baseDelAnticipo);
    if (ant?.error) return { error: ant.error };
    const err = await guardarSolicitud(viva.id, form);
    if (err) return { error: err };
    if (cuenta?.parcial) {
      const notaAnt = ant ? notaDelAnticipo(anticipoDe(ant.campos, cuenta.total)) : "";
      const nota = notaDeLaAprobacion({ cuenta, proveedor: enJuego.proveedor || enJuego.nombre, comentario }) + (notaAnt ? ` ${notaAnt}` : "");
      const noSeMarco = await guardarDecisiones(renglonesEnJuego, fuera, currentUser);
      if (noSeMarco) { await cargarRenglones(); return { error: noSeMarco }; }
      const m = await moverA(viva, "aprobada", {
        quien: currentUser, comentario: nota, paraQuien: personaDeCompras(),
        titulo: tituloDelPaso("Comprar", viva),
        extra: { proforma_id: enJuego.id, proveedor: enJuego.proveedor || viva.proveedor || null, monto: cuenta.total, ...(ant?.campos || {}) },
      });
      // Si no se pudo aprobar, la marca no queda escrita sobre un pedido que sigue esperando.
      if (m.error) { await borrarDecisiones(viva.id); await cargarRenglones(); return m; }
      // El aviso es por lo que NO se aprobó: con todo adentro —cantidades corregidas— no hay nada que avisar.
      if (cuenta.no.length) avisarAprobacionPorRenglones(viva.id, nota, currentUser);
      return m;
    }
    // ENTERA. Si antes se había aprobado una parte —volvió de compras, o se
    // cambió de cotización—, esa decisión ya no vale: se saca, y el monto del
    // pedido vuelve a ser el de su papel y no el de aquella parte.
    const habiaDecision = renglones.items.some(x => x.aprobado != null);
    if (habiaDecision) {
      const noSeSaco = await borrarDecisiones(viva.id);
      if (noSeSaco) return { error: noSeSaco };
    }
    // Que hubo una parte aprobada no se sabe solo por los renglones: «Leer de
    // nuevo» los reemplaza, y borrar esa cotización se los lleva. Lo dice el
    // pedido: un monto que no es el de su cotización elegida, o un monto sin
    // cotización elegida que siga existiendo.
    const reponer = montoAlAprobarEntera({ solicitud: viva, cotizaciones: proformas, enJuego, habiaDecision });
    // Si el monto vuelve al del papel, el porcentaje se dice sobre ese.
    const notaAnt = ant ? notaDelAnticipo(anticipoDe(ant.campos, reponer?.monto ?? baseDelAnticipo)) : "";
    const extra = { ...(reponer || {}), ...(ant?.campos || {}) };
    return moverA(viva, "aprobada", {
      quien: currentUser, comentario: [comentario.trim(), notaAnt].filter(Boolean).join(" — ") || null, paraQuien: personaDeCompras(),
      titulo: tituloDelPaso("Comprar", viva),
      ...(Object.keys(extra).length ? { extra } : {}),
    });
  });

  const devolver = () => hacer(async () => {
    if (!comentario.trim()) return { error: "Para devolverla hay que decir qué falta." };
    return moverA(viva, "requiere_info", {
      quien: currentUser, comentario: comentario.trim(), paraQuien: viva.solicitante_id,
      titulo: tituloDelPaso("Completar la solicitud", viva),
    });
  });

  /**
   * REACTIVAR UNA DEVUELTA. Hernán, 26/11/2026: «Yo la devolví por error, los
   * admins deben poder activarla de nuevo». Vuelve a esperar el visto sin que
   * quien la pidió tenga que hacer nada: se cierra su tarea de «completar» y
   * queda la de aprobar. Sirve igual para la que ya tiene la cotización nueva
   * y nadie reenvió.
   */
  const reactivar = () => hacer(async () => {
    const paraQuien = gerenteDelProyecto();
    if (!paraQuien) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
    return moverA(viva, "pendiente_aprobacion", {
      quien: currentUser, comentario: comentario.trim() || NOTA_AL_REACTIVAR, paraQuien,
      titulo: tituloDelPaso("Aprobar compra", viva),
      siguientes: { ok: personaDeCompras(), no: viva.solicitante_id },
      // Si quien la reactiva es quien da el visto, no se manda un correo a sí mismo.
      sinCorreo: String(paraQuien) === String(currentUser?.id),
    });
  });

  /**
   * ANULAR LA ORDEN. No se borra: queda en «Anuladas» con sus papeles y su
   * historial, y deja de contar. El motivo es obligatorio.
   */
  const anular = () => hacer(async () => {
    const m = await anularSolicitud(viva, motivoDeAnular, currentUser);
    if (!m.error) { setAnulando(false); setMotivoDeAnular(""); }
    return m;
  });

  /**
   * REACTIVAR UNA ANULADA: vuelve a esperar el visto, la reactive quien la
   * reactive. «Quien crea la ODC debe poder reactivar la ODC en caso de que
   * deba Admin volver a revisar para aprobación» (Hernán, 3/12/2026).
   */
  const reactivarAnulada = () => hacer(async () => {
    const paraQuien = gerenteDelProyecto();
    if (!paraQuien) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
    return moverA(viva, "pendiente_aprobacion", {
      quien: currentUser, comentario: NOTA_AL_REACTIVAR_ANULADA, paraQuien,
      titulo: tituloDelPaso("Aprobar compra", viva),
      siguientes: { ok: personaDeCompras(), no: viva.solicitante_id },
      extra: AL_REACTIVAR_UNA_ANULADA,
      sinCorreo: String(paraQuien) === String(currentUser?.id),
    });
  });

  // EDITAR UNA ORDEN YA APROBADA (Hernán, 25/12/2026: «Yo la aprobé pero
  // quiero poder ingresar y volver a editarla, eso solo puedo hacer yo o
  // admin. Editar valores o devolverla»; las reglas, en editarAprobada.js).
  // La reabren el Director o el admin, mientras no se haya pagado nada: vuelve
  // a «Por aprobar» y la ventana se queda abierta para corregirla —lo que se
  // pidió, el papel, que se puede releer o borrar, el monto, el anticipo—. Si
  // la corrige el Director, la aprueba de nuevo con el botón de siempre; si la
  // corrige el admin, la manda al visto cuando termina. Compras la vuelve a
  // recibir con lo nuevo al aprobarla.
  //
  // Antes la reabría también quien la pidió, con sus dos botones (del 3/12 y
  // del 17/12). Ya no: una aprobada es de ellos dos.
  const puedeEditarla = editando && puedeReabrirla({ solicitud: viva, reabre });
  const noSeEdita = editando ? porQueNoSeEdita({ solicitud: viva, reabre }) : "";
  const editarla = () => hacer(async () => {
    // Como está ahora: un pago o una carga al control desde otra pantalla no llegan a esta copia.
    const traba = trabaParaEditar({ ...viva, ...((await pagoDeLaOrdenAhora(viva.id)) || {}) });
    if (traba) return { error: traba };
    const paraQuien = viva.aprobador_id || gerenteDelProyecto();
    if (!paraQuien) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
    const r = await moverA(viva, "pendiente_aprobacion", {
      quien: currentUser, comentario: comentario.trim() || NOTA_AL_REABRIR, paraQuien,
      titulo: tituloDelPaso("Revisar el visto", viva),
      siguientes: { ok: personaDeCompras(), no: viva.solicitante_id },
      // Sin correo todavía: le llegaría con lo de antes y los botones para
      // aprobarla mientras se corrige. Al Director le queda la tarea; el
      // correo sale cuando el admin la manda al visto.
      sinCorreo: true,
    });
    if (r?.error) return r;
    // Se queda abierta, ya para corregir.
    setViva(v => ({ ...v, ...(r?.campos || {}), estado: "pendiente_aprobacion" }));
    setAbiertaParaEditar(true);
    setComentario("");
    recargarHistorial();
    return { cerrar: false };
  });
  // Mientras espera el visto no se mueve: solo se abre para escribirla.
  const abreParaEditar = editando && puedeAbrirlaParaEditar({ esMia, estado, reabre, abiertaParaEditar });
  // EL ADMIN TERMINÓ DE CORREGIRLA: se guarda lo escrito y le llega al
  // Director el pedido de visto, con lo nuevo y por correo. El Director no lo
  // necesita: la aprueba ahí mismo.
  const laMandaAlVisto = laAbriParaEditar && !puedoDecidir;
  const mandarlaAlVisto = () => hacer(async () => {
    if (!form.descripcion?.trim()) return { error: "Escribe qué hace falta." };
    const err = await guardarSolicitud(viva.id, form);
    if (err) return { error: err };
    const noSeGuardoElAnticipo = await guardarElAnticipo(viva);
    if (noSeGuardoElAnticipo) return { error: noSeGuardoElAnticipo };
    // CON PAPEL, SIN MONTO NI PROVEEDOR, NO SALE: lo mismo que al pedir el visto.
    const falta = faltaParaElVisto(await adjuntosDe(viva.id), form.monto_estimado);
    if (falta) {
      await cargarPapeles(viva.id);
      return { error: leyendoRef.current.size
        ? "NOVA todavía está leyendo el papel. Esperá a que termine y volvé a mandarla: lo corregido quedó guardado."
        : `${falta} Lo corregido quedó guardado y todavía no se mandó.` };
    }
    const sinTransferencia = await transferencia.guardar(viva);
    if (sinTransferencia) return { error: `No se guardaron los datos de la transferencia: ${sinTransferencia} Todavía no se mandó.` };
    const paraQuien = viva.aprobador_id || gerenteDelProyecto();
    if (!paraQuien) return { error: "No hay a quién pedirle el visto: falta un gerente o el Director en el equipo." };
    // Lo escrito en el formulario, sobre el pedido como está hoy (igual que al reenviar).
    return moverA({ ...viva, ...form, estado: viva.estado, tarea_id: viva.tarea_id }, "pendiente_aprobacion", {
      quien: currentUser, comentario: comentario.trim() || NOTA_AL_MANDARLA, paraQuien,
      titulo: tituloDelPaso("Revisar el visto", viva),
      siguientes: { ok: personaDeCompras(), no: viva.solicitante_id },
      sinCorreo: String(paraQuien) === String(currentUser?.id),
    });
  });

  /**
   * Compras devuelve el pedido, con la pregunta escrita.
   *
   * Johanna recibe la compra aprobada y a veces no se puede ejecutar: la
   * proforma venció, el proveedor subió el precio, falta la medida exacta. Sin
   * esto lo resolvía por WhatsApp y el pedido quedaba quieto en "aprobada"
   * sin que nadie supiera por qué.
   *
   * Dos destinos porque son dos preguntas distintas. Si falta información de
   * lo que se pidió, vuelve a quien lo pidió. Si cambió la plata —aprobaron
   * 500 y ahora son 800—, vuelve a quien dio el visto: ese número ya no es el
   * que aprobó, y hacerlo pasar por el residente no arregla eso.
   */
  /** Comentar sin mover nada: la solicitud se queda donde está. */
  const comentar = () => hacer(async () => {
    const r = await comentarSolicitud(viva, { quien: currentUser, texto: comentario });
    if (r.error) return { error: r.error };
    setComentario("");
    historialDe(viva.id).then(setHistorial);
    // No se cierra el modal: casi siempre se comenta para seguir mirando.
    return { cerrar: false, ok: true };
  });

  const devolverCompras = destino => hacer(async () => {
    if (!comentario.trim()) return { error: "Escribí qué hace falta saber." };
    const aQuienPidio = destino === "pide";
    return moverA(viva, aQuienPidio ? "requiere_info" : "pendiente_aprobacion", {
      quien: currentUser, comentario: comentario.trim(),
      paraQuien: aQuienPidio ? viva.solicitante_id : (viva.aprobador_id || gerenteDelProyecto()),
      siguientes: { ok: personaDeCompras(), no: viva.solicitante_id },
      titulo: aQuienPidio
        ? tituloDelPaso("Compras pregunta", viva)
        : tituloDelPaso("Revisar el visto", viva),
    });
  });

  // PAGAR UNA COMPRA DE OBRA ES CARGARLA AL CONTROL.
  //
  // El documento entra al control contra su rubro, el pago queda registrado
  // contra ese documento, el comprobante queda en el pedido y el pedido
  // avanza. Todo en un paso, desde acá: si después de pagar alguien tiene que
  // acordarse de cargar la misma factura en la planilla, la carga dos veces o
  // no la carga. Era lo que pasaba: seis pedidos pagados que el control seguía
  // contando como comprometidos.
  const marcarComprada = () => hacer(async () => {
    if (!compra.proveedor.trim()) return { error: "¿A quién se le compró?" };
    const total = Number(compra.monto) || 0;
    if (!(total > 0)) return { error: "¿Por cuánto es el documento?" };
    const paga = Number(compra.pagaAhora) || 0;
    if (paga > total + 0.005) return { error: `No se puede pagar más que el documento, que es por $${total.toFixed(2)}.` };
    if (comprobante && !(paga > 0)) return { error: "Adjuntaste un comprobante: escribí cuánto se pagó." };
    // EL REPARTO ENTRE RUBROS (a mano o por los renglones de NOVA) viaja
    // línea por línea, y lo que falta va al destino de la orden. Antes lo que
    // faltaba quedaba sin asignar, aunque la pantalla dijera otra cosa.
    const destinoDeLaOrden = viva.obra_rubro_id ? { obra_rubro_id: viva.obra_rubro_id }
      : viva.obra_actividad_id ? { obra_actividad_id: viva.obra_actividad_id }
        : viva.orden_cambio_linea_id ? { orden_cambio_linea_id: viva.orden_cambio_linea_id } : null;
    const { repartos } = repartosParaElControl(reparto, total, destinoDeLaOrden);
    // Y NO PUEDEN SUMAR MÁS QUE EL DOCUMENTO. Se mira acá, antes de mover el
    // pedido: si se frenara recién al cargar el documento, el pedido ya
    // habría quedado «comprada» sin su papel en el control.
    const pasado = viva.lead_id ? avisoDeSobra(repartos, total, "el documento") : "";
    if (pasado) return { error: pasado };

    // Lo que ya estaba «comprada» y nunca entró al control no vuelve a
    // moverse de estado: solo le falta el documento.
    let s = viva;
    if (estado === "aprobada") {
      // EL ANTICIPO APROBADO EN % QUEDA EN SU PLATA (revisión del 26/12/2026).
      // Con un documento de otro total la orden cambia de monto, y el % daba
      // otra plata que la que se aprobó. Con una factura, además, la
      // diferencia con lo aprobado queda dicha: la factura manda.
      const antesDelDoc = delVisto?.monto ?? viva.monto ?? null;
      const cambia = claseQueEntra === "anticipo" ? null
        : ["factura", "nota_venta", "recibo"].includes(claseQueEntra)
          ? loQueCambiaConLaFactura({ solicitud: viva, antes: antesDelDoc, total })
          : (fijo => (fijo ? { anticipo: fijo.campos, nota: fijo.nota } : null))(anticipoQueQuedaFijo({ solicitud: viva, antes: antesDelDoc, total }));
      const r = await moverA(viva, "comprada", {
        // A quien la pidió, si está en la obra. Al Director no le llega «Recibir»: no es una tarea suya.
        quien: currentUser, comentario: comentario || null, paraQuien: await aQuienLeLlega(viva, currentUser),
        titulo: tituloDelPaso("Recibir", viva),
        extra: { proveedor: compra.proveedor.trim(), monto: claseQueEntra === "anticipo" ? (viva.monto ?? null) : total,
          ...(cambia?.anticipo || {}) },
      });
      if (r?.error) return r;
      // Si lo que sigue falla, la ventana ya sabe que el pedido quedó
      // «comprada»: apretar de nuevo no lo vuelve a mover ni crea otra tarea.
      s = { ...viva, ...r.campos };
      setViva(s);
      // El casillero del anticipo pasa a la plata, y al cerrar no se vuelve a guardar el %.
      if (cambia?.anticipo) {
        const e = anticipoEscrito(cambia.anticipo);
        setAnticipoForm({ tipo: e.tipo, valor: e.valor == null ? "" : String(e.valor) });
        anticipoYaGuardado.current = { id: viva.id, campos: cambia.anticipo };
      }
      if (cambia?.nota) await anotar(viva.id, "comprada", "comprada", currentUser, cambia.nota);
    }
    // Un gasto de oficina no entra al control de ninguna obra.
    if (!viva.lead_id) return {};

    // Acá la plata deja de estar hablada: el documento entra al control y
    // descuenta el rubro.
    const con = { ...s, proveedor: compra.proveedor.trim() };
    const f = await facturarCompra(con, { ...compra, clase: claseQueEntra, total, repartos }, currentUser);
    if (f.error) return { error: "La compra quedó marcada, pero el documento no entró al control: " + f.error };
    // El documento ya está en el control: si el pago o el comprobante fallan,
    // lo que queda por hacer es eso, no cargar la factura otra vez.
    setViva(v => ({ ...v, factura_id: f.factura.id }));

    if (paga > 0) {
      const pg = await registrarPagoDeFactura(f.factura, { monto: paga, fecha: compra.fecha, forma: compra.forma }, currentUser);
      if (pg?.error) return { error: "El documento entró al control, pero el pago no se registró: " + pg.error };
      // Y el pedido se entera: si no, queda «falta registrar el pago» con el
      // pago hecho, y alguien lo registra otra vez.
      await marcarPagoDelPedido(con, paga, currentUser);
    }
    // LO QUE QUEDA POR PAGAR AHORA LE LLEGA A QUIEN PAGA. Mover la orden cerró
    // su tarea de «Comprar»; sin esto, el pago no le queda pendiente a nadie.
    await avisarElPago(con, { monto: faltaPagarAhora({ total, pagado: paga, anticipo: anticipoGuardado?.monto }), total, anticipo: anticipoGuardado?.monto }, personaDeCompras(), currentUser);
    if (comprobante) {
      const r = await subirAdjunto(con, comprobante, {
        tipo: "pago", quien: currentUser, proveedor: compra.proveedor.trim(), monto: paga || null, nota: "Comprobante de pago",
      });
      if (r.error) return { error: "El documento y el pago quedaron en el control, pero el comprobante no se subió: " + r.error };
      // Y LE LLEGA AL PROVEEDOR. La ventana queda abierta para decir si salió.
      const dicho = await mandarElComprobante(r.adjunto, con);
      if (dicho) {
        setComprobante(null);
        setCompra(c => ({ ...c, pagaAhora: "" }));
        setViva(v => ({ ...v, pagado_at: new Date().toISOString(), pagado_nombre: currentUser.name, pagado_monto: paga }));
        historialDe(viva.id).then(setHistorial);
        await cargarPapeles();
        return { cerrar: false };
      }
    }
    return {};
  });

  // «Es este»: la factura ya estaba en el control, cargada desde la planilla.
  const esEsteDelControl = factura => hacer(async () => {
    const r = await engancharYPonerAlDia(viva, factura, currentUser);
    return r.error ? { error: r.error } : {};
  });

  // QUE NOVA LEA UN DOCUMENTO de la compra y llene los datos. Sirve para el
  // que se sube ahora y para el que ya está en el pedido: muchas veces la
  // cotización que se aprobó ES la factura, y volver a subirla es trabajo de
  // más. `yaEsta` dice que el papel ya vive en el pedido y no hay que subirlo.
  async function leerElDocumento(archivo, yaEsta = null) {
    setLeyendoDoc(true); setAvisoDoc("");
    const leido = await leerDocumentoDeCompra(archivo, { rubros }).catch(e => ({ error: e.message }));
    if (leido.error) { setLeyendoDoc(false); setAvisoDoc(leido.error); return; }
    // El proveedor pasa por el canónico: "Kiwy", "FERRETERIA KIWY" y "kywi"
    // son el mismo, y si entran como tres la cuenta por proveedor deja de
    // servir.
    const canon = leido.proveedor ? await proveedorCanonico(leido).catch(() => ({})) : {};
    // Los renglones, para poder repartir la factura entre varios rubros. Una
    // de ferretería trae cemento, varilla y alambre, y eso es albañilería,
    // estructura e instalaciones. Cada uno con el rubro que propone NOVA, a la
    // vista para cambiarlo.
    // Un papel nuevo: lo repartido con los renglones del anterior ya no vale.
    // Y si es la cotización de la que se compra una parte, sus renglones y su
    // total son los del papel entero: queda lo escogido.
    const dejado = quedaLoEscogido(yaEsta, leido.monto);
    usarLoLeido(dejado ? [] : renglonesLeidos(leido), dejado ? dejado.total : leido.monto != null ? leido.monto : compra.monto);
    setCompra(c => ({
      ...c,
      clase: leido.clase || c.clase,
      proveedor: canon.proveedor || leido.proveedor || c.proveedor,
      ruc: leido.ruc || canon.ruc || c.ruc,
      numero: leido.numero || c.numero,
      fecha: leido.fecha || c.fecha,
      monto: dejado ? String(dejado.total) : leido.monto != null ? String(leido.monto) : c.monto,
      // Con qué papel entra al control: este.
      ...(yaEsta ? { archivo_url: yaEsta.storage_path, archivo_nombre: yaEsta.nombre } : { archivo_url: undefined, archivo_nombre: undefined }),
      // Lo que dijo el SRI del papel anterior no vale para este.
      sri: null,
    }));
    // Y el papel queda guardado: leerlo y no conservarlo deja el número
    // cargado sin respaldo de dónde salió.
    let papel = yaEsta;
    if (!yaEsta) {
      const sol = await asegurarSolicitud();
      if (sol) {
        const sub = await subirAdjunto(sol, archivo, {
          tipo: "respaldo", quien: currentUser,
          proveedor: canon.proveedor || leido.proveedor || null,
          monto: leido.monto || null, nota: leido.detalle || null,
        });
        papel = sub.adjunto || null;
        await cargarPapeles();
      }
    }
    // Y EL SRI (Hernán, 15/12/2026): con el número de autorización se le
    // pregunta qué es. Si la tiene autorizada como factura, lo suyo manda, y la
    // factura entra al control ya revisada.
    if (leido.clave) {
      const sri = papel ? await preguntarPorElPapel(papel, leido) : await preguntarAlSri({ clave: leido.clave, ruc: leido.ruc, montos: { iva: leido.iva } });
      const delSri = datosDelSri(sri);
      const canonSri = delSri?.proveedor ? await proveedorCanonico({ proveedor: delSri.proveedor, ruc: delSri.ruc }).catch(() => ({})) : {};
      setCompra(c => ({
        ...c, sri,
        ...(delSri ? {
          clase: "factura",
          proveedor: canonSri.proveedor || delSri.proveedor || c.proveedor,
          ruc: delSri.ruc || c.ruc, numero: delSri.numero || c.numero, fecha: delSri.fecha || c.fecha,
          monto: dejado || delSri.total == null ? c.monto : String(delSri.total),
        } : {}),
      }));
      if (papel) await cargarPapeles();
    }
    setLeyendoDoc(false);
    const faltan = [!leido.numero && "el número", !leido.fecha && "la fecha", !leido.monto && !dejado && "el total"].filter(Boolean);
    setAvisoDoc([dejado?.aviso, faltan.length ? `Revisá ${faltan.join(" y ")}: no se leyó del papel.` : ""].filter(Boolean).join(" "));
  }

  // El documento que ya está en el pedido, traído del depósito para leerlo.
  async function leerElDelPedido() {
    const papel = sugerido?.papel;
    if (!papel?.storage_path) return;
    setLeyendoDoc(true); setAvisoDoc("");
    const { data, error: e } = await supabase.storage.from("task-files").download(papel.storage_path);
    if (e || !data) { setLeyendoDoc(false); setAvisoDoc("No se pudo abrir el documento del pedido: " + (e?.message || "sin archivo")); return; }
    await leerElDocumento(new File([data], papel.nombre || "documento", { type: data.type || "application/pdf" }), papel);
  }

  const marcarRecibida = () => hacer(() => moverA(viva, "recibida", {
    quien: currentUser, comentario: comentario || null, paraQuien: null, titulo: null,
  }));

  /**
   * REGISTRAR UN PAGO Y SU COMPROBANTE. Lo usan «Se pagó» y «Subir comprobante
   * de pago»: es el mismo acto, se toque el botón que se toque.
   *
   * Primero el pago y después el papel: si el pago no entra —es más de lo que
   * falta— no queda un comprobante suelto, y si el que falla es el papel, se
   * sube después sin volver a registrar nada.
   */
  const registrarElPago = async (archivo, comentarioDelPago) => {
    // En blanco, con un anticipo que falta pagar, se paga ESE anticipo: no
    // todo lo que falta del documento, que incluye el saldo de después.
    const escrito = String(pago.monto ?? "").trim() !== "" ? pago.monto : porPagarHoy ? String(porPagarHoy.monto) : pago.monto;
    const cuanto = montoDeEstePago({ escrito, conDocumento: !!viva.factura_id, falta: faltaDelDocumento, montoDeLaOrden: viva.monto ?? viva.monto_estimado ?? null });
    const err = await registrarPago(viva, { monto: escrito, quien: currentUser, comentario: comentarioDelPago,
      anticipoAprobado: susAnticipos?.hay ? susAnticipos.aprobado : null });
    if (err) return { error: err };
    setViva(v => ({ ...v, pagado_at: new Date().toISOString(), pagado_nombre: currentUser.name,
      pagado_monto: Math.round(((loPagado?.pagado || 0) + (cuanto || 0)) * 100) / 100 || v.monto || null }));
    setPago({ monto: "" });
    historialDe(viva.id).then(setHistorial);
    // El aviso de pago de esta orden, y la tarea de «Pagar anticipo…», que se acaban de cumplir se cierran solos.
    await cerrarElAvisoDePago(viva.id);
    cargarAvisosDePago();
    if (!masAnticipos.sinTabla) { await cerrarAnticiposPagados(viva, delVisto?.monto ?? null); await cargarAnticipos(); }
    // Y la del pago autorizado de la factura, si lo había.
    if (pagoDeLaFactura && !pagoDeLaFactura.sinTabla) { await cerrarAutorizadosPagados(pagoDeLaFactura.factura.id); await cargarPagoDeLaFactura(); }
    if (archivo) return subirElComprobante(archivo, cuanto, "El pago quedó registrado, pero el comprobante no se subió");
    if (transferencia.correo) setAvisoAlProveedor({ tono: "ojo", texto: `El pago quedó registrado. Al proveedor todavía no le llegó nada: subí el comprobante y FOREMAN se lo manda a ${transferencia.correo}.` });
    return {};
  };
  /** El papel del pago, en la orden, y al proveedor si hay a dónde. */
  const subirElComprobante = async (archivo, monto, siFalla = "El comprobante no se subió") => {
    const r = await subirAdjunto(viva, archivo, { tipo: "pago", quien: currentUser, monto, nota: "Comprobante de pago",
      proveedor: viva.proveedor || archivo.name.replace(/\.[^.]+$/, "").slice(0, 60) });
    if (r.error) return { error: `${siFalla}: ${r.error}` };
    await mandarElComprobante(r.adjunto);
    await cargarPapeles();
    return {};
  };

  const marcarPagada = () => hacer(async () => {
    setAvisoAlProveedor(null);
    const r = await registrarElPago(null, comentario);
    return r.error ? r : { cerrar: false };
  });

  // ── UN PAGO AUTORIZADO DE LA FACTURA DE LA ORDEN (pagosAutorizados.js) ──
  const equipoDelPago = () => ({ aprueba: apruebo, paraAprobar: viva.aprobador_id || gerenteDelProyecto(), paraPagar: personaDeCompras(), leadId: viva.lead_id ?? null });
  const autorizarPagoDeLaFactura = async pedido => {
    setOcupado(true); setError("");
    const r = await pedirPagoAutorizado(pagoDeLaFactura.factura, pedido, currentUser, equipoDelPago());
    setOcupado(false);
    await cargarPagoDeLaFactura();
    if (r.error) { setError(r.error); return false; }
    onCambio?.();
    return true;
  };
  const resolverPagoDeLaFactura = async (a, decision) => {
    const fila = (pagoDeLaFactura?.filas || []).find(f => f.id === a.id);
    if (!fila) return false;
    setOcupado(true); setError("");
    const r = await resolverPagoAutorizado(pagoDeLaFactura.factura, fila, decision, currentUser, equipoDelPago());
    setOcupado(false);
    await cargarPagoDeLaFactura();
    if (r.error) { setError(r.error); return false; }
    onCambio?.();
    return true;
  };

  // ── OTRO ANTICIPO, Y SU VISTO (anticipos.js) ──
  // Con la factura ya en el control, lo que se pide después es un abono: así lo dicen la tarea y el historial.
  const equipoDeAnticipos = () => ({ aprueba: apruebo, paraAprobar: viva.aprobador_id || gerenteDelProyecto(), paraPagar: personaDeCompras(),
    conFactura: !!facturaDeLaOrden });
  const alCambiarLosAnticipos = async () => {
    await cargarAnticipos();
    historialDe(viva.id).then(setHistorial);
    onCambio?.();
  };
  const pedirOtroAnticipo = async ({ monto, nota }) => {
    setOcupado(true); setError("");
    const r = await pedirAnticipo(viva, { numero: susAnticipos.siguiente, monto, nota }, currentUser,
      { ...equipoDeAnticipos(), despues: susAnticipos.despues != null ? Math.max(0, susAnticipos.despues - monto) : null });
    setOcupado(false);
    if (r.error) { setError(r.error); await cargarAnticipos(); return false; }
    await alCambiarLosAnticipos();
    return true;
  };
  // EL ALCANCE CON VISTO: la orden vale más y su documento del control creció.
  // La ventana lo vuelve a leer: lo que falta pagar es el alcance.
  const alSumarseElAlcance = async alcance => {
    if (!alcance) return;
    const nueva = { ...viva, monto: alcance.despues };
    setViva(v => (v ? { ...v, monto: alcance.despues } : v));
    await pagadoDeLaCompra(nueva).then(setLoPagado, () => {});
    // La tarea de «Pagar alcance» ya le quedó a compras: no hace falta avisarle aparte.
    await cargarAvisosDePago().catch(() => {});
    if (alcance.sinDestino) setAvisoPapel("El alcance quedó sumado, pero la orden no dice contra qué rubro va: asigná esa plata en el control de obra.");
  };
  const resolverElAnticipo = async (a, { aprobar, motivo = "" }) => {
    const fila = masAnticipos.filas.find(f => f.id === a.id);
    if (!fila) return false;
    setOcupado(true); setError("");
    const r = await resolverAnticipo(viva, fila, { aprobar, motivo }, currentUser, { ...equipoDeAnticipos(), base: delVisto?.monto ?? null });
    setOcupado(false);
    if (r.error) { setError(r.error); await cargarAnticipos(); return false; }
    await alSumarseElAlcance(r.alcance);
    await alCambiarLosAnticipos();
    return true;
  };
  const pedirElAlcance = async ({ monto, nota }) => {
    setOcupado(true); setError("");
    const r = await pedirAlcance(viva, { monto, nota }, currentUser, { ...equipoDeAnticipos(), base: delVisto?.monto ?? null });
    setOcupado(false);
    if (r.error) { setError(r.error); await cargarAnticipos(); return false; }
    await alSumarseElAlcance(r.alcance);
    await alCambiarLosAnticipos();
    return true;
  };

  // LA FACTURA QUE LLEGÓ, AL CONTROL. Con lo que NOVA leyó y alguien miró.
  const cargarLaFactura = () => hacer(async () => {
    const d = llego?.datos || {};
    const proveedor = String(d.proveedor || "").trim();
    if (!proveedor) return { error: "¿De quién es la factura?" };
    const total = Math.round((Number(d.total) || 0) * 100) / 100;
    if (!(total > 0)) return { error: "¿Por cuánto es la factura?" };
    const antes = delVisto?.monto ?? null;
    // Cada renglón a su rubro, si se repartió; lo que falta, al destino de la orden.
    const destinoDeLaOrden = viva.obra_rubro_id ? { obra_rubro_id: viva.obra_rubro_id }
      : viva.obra_actividad_id ? { obra_actividad_id: viva.obra_actividad_id }
        : viva.orden_cambio_linea_id ? { orden_cambio_linea_id: viva.orden_cambio_linea_id } : null;
    const { repartos } = repartosParaElControl(reparto, total, destinoDeLaOrden);
    const pasado = avisoDeSobra(repartos, total, "la factura");
    if (pasado) return { error: pasado };
    const r = await facturaAlControl(viva, { ...d, total, proveedor, origen: "nova", repartos, sri: llego.sri || null,
      archivo_url: llego.adjunto?.storage_path, archivo_nombre: llego.adjunto?.nombre, antes }, currentUser);
    if (r.error) return { error: r.error };
    // El anticipo aprobado en % quedó en la plata que se aprobó (facturaManda.js):
    // el casillero lo muestra así y, al cerrar, no le vuelve a escribir el %.
    if (r.anticipo) {
      const e = anticipoEscrito(r.anticipo);
      setAnticipoForm({ tipo: e.tipo, valor: e.valor == null ? "" : String(e.valor) });
      anticipoYaGuardado.current = { id: viva.id, campos: r.anticipo };
    }
    if (llego.adjunto?.id) {
      await actualizarAdjunto(llego.adjunto.id, { proveedor, monto: total });
      // Con el nombre con el que entró: una nota de venta queda como nota de venta.
      const entro = ["nota_venta", "recibo"].includes(d.clase) ? d.clase : "factura";
      if (papelDe(llego.adjunto) !== entro) await marcarPapel(llego.adjunto.id, entro);
    }
    // Llegó por más de lo aprobado, en una orden que se paga entera: esa diferencia pide su visto.
    const dif = masAnticipos.sinTabla ? 0 : diferenciaPorAprobar({ antes, total, hayAnticipos: !!susAnticipos?.hay });
    if (dif > 0) {
      await pedirAnticipo(viva, { tipo: DIFERENCIA, monto: dif, nota: `La factura llegó por ${enPlata(total)}; lo aprobado eran ${enPlata(antes)}.` },
        currentUser, equipoDeAnticipos());
    }
    setViva(v => ({ ...v, factura_id: r.factura.id, monto: total, proveedor, ...(r.anticipo || {}) }));
    cerrarLaQueLlego();
    setReparto([]); setDeRenglones(false);
    // El documento del control cambió de total: lo pagado y lo que falta se vuelven a leer.
    await pagadoDeLaCompra({ ...viva, factura_id: r.factura.id }).then(setLoPagado, () => {});
    if (r.sinDestino) setAvisoPapel("La factura quedó en el control, pero la orden no dice contra qué rubro va: asigná la diferencia en el control de obra.");
    await cargarPapeles();
    await cargarAnticipos();
    historialDe(viva.id).then(setHistorial);
    return { cerrar: false };
  });

  /**
   * En qué paso está la compra, y a quién le toca.
   *
   * Es lo que la pantalla no decía. Cada persona abría el mismo formulario
   * largo y tenía que deducir cuál de los veinticinco campos era el suyo —y la
   * respuesta depende del paso Y de quién sea, dos cosas que nadie debería
   * tener que cruzar mentalmente.
   *
   * El pago no es un paso: se paga por adelantado, contra entrega o a treinta
   * días, así que una compra pagada puede estar en cualquier momento del
   * camino. Por eso no entra acá.
   */
  // Los administradores pueden volver a poner una devuelta a esperar el visto.
  const reactiva = editando && puedeReactivar({ solicitud: viva, esAdmin: esAdmin(currentUser?.role) }) && !esMia;

  const paso = !editando ? "pedido"
    : estado === "borrador" ? "pedido"
    : estado === "requiere_info" ? "pedido"
    : estado === "pendiente_aprobacion" ? "visto"
    : estado === "aprobada" ? "compra"
    : viva?.factura_id ? "control" : "compra";

  const queToca = (() => {
    if (!editando) return null;
    if (estado === "borrador") {
      return { mio: esMia, titulo: esMia ? "Terminá el pedido y mandalo a aprobar" : "Todavía es un borrador de quien lo pidió" };
    }
    if (estado === "requiere_info") {
      // POR QUÉ SE DEVOLVIÓ, dicho arriba y no solo en el historial; y si desde
      // entonces llegó una cotización, que es lo que quien la devolvió no veía.
      const d = ultimaDevolucion(historial);
      const porQue = d?.comentario ? `${d.quien || "Quien da el visto"} dijo: «${d.comentario}».` : "";
      const nuevas = cotizacionesDesdeQueSeDevolvio({ solicitud: viva, historial, adjuntos: proformas });
      if (esMia) {
        return { mio: true, titulo: "Te lo devolvieron: corregilo y volvé a mandarlo",
          detalle: `${porQue} Al subir la cotización nueva vuelve solo a quien da el visto; si lo que cambia es otra cosa, corregilo y tocá «Reenviar».`.trim() };
      }
      return { mio: reactiva, titulo: nuevas.length ? "Devuelto, y ya tiene una cotización nueva" : "Devuelto a quien lo pidió",
        detalle: [porQue, nuevas.length ? `Desde entonces ${nuevas.length === 1 ? "llegó una cotización" : `llegaron ${nuevas.length} cotizaciones`}, pero nadie lo reenvió.` : "",
          reactiva ? "Podés reactivarlo abajo: vuelve a esperar el visto." : ""].filter(Boolean).join(" ") || null };
    }
    // La abrió para corregirla el Director o el admin (editarAprobada.js).
    if (laAbriParaEditar) {
      return { mio: true,
        titulo: laMandaAlVisto ? "La estás corrigiendo: cuando termines, mandala a aprobar" : "La estás corrigiendo: cuando termines, aprobala de nuevo",
        detalle: "Podés cambiar lo que se pidió, el monto, el anticipo y el papel: releerlo, borrarlo o subir otro." };
    }
    if (estado === "pendiente_aprobacion") {
      return { mio: apruebo && (!esMia || currentUser?.role === "owner"),
        titulo: apruebo ? "Te toca el visto: aprobalo o devolvelo" : "Esperando el visto del gerente",
        detalle: "Mirá las proformas y contra qué va. Si el rubro está mal, corregilo acá: al aprobar se guarda."
          + (decidePorRenglon && renglonesEnJuego.length > 1 ? " Si no aprobás todo, sacale la marca a los renglones que no van." : "") };
    }
    if (estado === "anulada") {
      // QUIÉN, CUÁNDO Y POR QUÉ, dicho arriba y no solo en el historial.
      const a = ultimaAnulacion(historial);
      const dia = a?.cuando ? new Date(a.cuando).toLocaleDateString("es-EC", { day: "numeric", month: "long", year: "numeric" }) : "";
      return { mio: reactivaAnulada, titulo: "Orden anulada: no cuenta en ninguna suma",
        detalle: [a ? `La anuló ${a.quien || "alguien"}${dia ? ` el ${dia}` : ""}${a.comentario ? `: «${a.comentario}»` : ""}.` : "",
          reactivaAnulada ? "Podés reactivarla abajo: vuelve a esperar el visto." : ""].filter(Boolean).join(" ") || null };
    }
    if (estado === "aprobada") {
      return { mio: gestionaCompras, titulo: gestionaCompras ? "Te toca pagar y cargarla al control de obra" : "Aprobada — compras la está gestionando",
        detalle: gestionaCompras ? "Es un solo paso: el documento entra al control contra su rubro y el pago queda registrado. No hace falta cargarla después en la planilla." : null };
    }
    if (!viva?.factura_id) {
      return { mio: gestionaCompras, titulo: "Comprada, falta cargarla al control de obra",
        detalle: "Mientras no tenga factura acá, esa plata no descuenta de ningún rubro." };
    }
    if (!viva?.pagado_at) {
      return { mio: gestionaCompras, titulo: "En el control. Falta registrar el pago",
        detalle: "Subí el comprobante y el abono al proveedor se registra solo." };
    }
    return null;
  })();

  const lbl = { fontSize: 10.5, color: colors.muted, fontWeight: 600, display: "block", marginBottom: 3 };
  const plata = v => `${Number(v) < 0 ? "−" : ""}$${Math.abs(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const mini = { ...inputStyle, padding: "8px 10px", fontSize: 12.5 };

  // CUÁNTO SE PAGA AL COMPRAR. Tres botones y, si es un anticipo, un número.
  const opcionDeAnticipo = activa => ({
    border: `1px solid ${activa ? colors.brand : colors.border}`, background: activa ? colors.brandSoft : "#fff",
    color: activa ? colors.brand : colors.inkSoft, borderRadius: 999, padding: "5px 11px", fontSize: 11.5,
    fontWeight: activa ? 700 : 500, cursor: "pointer", fontFamily: colors.font,
  });
  const yaTieneVisto = ["aprobada", "comprada", "recibida"].includes(estado);
  const campoDelAnticipo = conAnticipo && (puedeEditarAnticipo || (anticipoGuardado && !yaTieneVisto)) ? (
    <div className="anticipo-de-la-compra">
      <label style={lbl}>CUÁNTO SE PAGA AL COMPRAR</label>
      {puedeEditarAnticipo ? (
        <>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            {[[TODO, "Todo"], [PCT, "Un anticipo, en %"], [MONTO, "Un anticipo, en US$"]].map(([id, dice]) => (
              <button key={id} type="button" className={`anticipo-${id}`} style={opcionDeAnticipo(anticipoForm.tipo === id)}
                onClick={() => setAnticipoForm(a => ({ tipo: id, valor: a.tipo === id ? a.valor : "" }))}>{dice}</button>
            ))}
            {anticipoForm.tipo !== TODO && (
              <input className="anticipo-valor" type="number" step="0.01" min="0" value={anticipoForm.valor}
                onChange={ev => setAnticipoForm(a => ({ ...a, valor: ev.target.value }))} onBlur={() => guardarElAnticipoYa()}
                placeholder={anticipoForm.tipo === PCT ? "Qué %" : "Cuánto"} style={{ ...mini, width: 110 }} />
            )}
          </div>
          <div className="anticipo-en-palabras" style={{ fontSize: 10.5, color: colors.muted, marginTop: 4, lineHeight: 1.5 }}>
            {anticipoForm.tipo === TODO
              ? "Se paga todo al comprar."
              : anticipoEnPantalla
                ? <>Se anticipa <strong style={{ color: colors.ink }}>{anticipoEnPalabras(anticipoEnPantalla)}</strong>.
                  {anticipoEnPantalla.saldo != null ? ` El saldo, ${enPlata(anticipoEnPantalla.saldo)}, se paga después.` : " El saldo se paga después."}</>
                : anticipoForm.valor === "" ? "Escribí cuánto se anticipa." : <span style={{ color: colors.warning }}>{anticipoEscritoAca.error}</span>}
            {" "}{apruebo ? "Queda aprobado así: quien compra lo ve al pagar." : "Lo confirma o lo cambia quien da el visto."}
          </div>
          {/* UNA ORDEN QUE ES SOLO UN ANTICIPO (Hernán, 10/12/2026): sin
              cotización ni factura todavía. Hace falta decir a quién: el que
              da el visto tiene que saberlo, y compras lo encuentra puesto. */}
          {anticipoForm.tipo !== TODO && !proformas.length && (
            <div className="anticipo-sin-cotizacion" style={{ marginTop: 8, display: "grid", gap: 4 }}>
              <label style={lbl}>A QUIÉN SE LE ANTICIPA</label>
              <CampoProveedor valor={form.proveedor_a_mano ?? viva?.proveedor ?? ""} registrar={false}
                onChange={v => setForm(p => ({ ...p, proveedor_a_mano: v }))}
                placeholder="El proveedor, si ya se sabe" estilo={mini} />
              <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.5 }}>
                Sin cotización todavía: se aprueba el anticipo, compras lo paga y lo carga al control como anticipo. La factura llega después.
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="anticipo-pedido" style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.5 }}>
          Se pide un anticipo: <strong>{anticipoEnPalabras(anticipoGuardado)}</strong>.
          {anticipoGuardado.saldo != null ? ` El saldo, ${enPlata(anticipoGuardado.saldo)}, se paga después.` : " El saldo se paga después."}
        </div>
      )}
    </div>
  ) : null;

  // LOS PAPELES DE LA ORDEN, EN ORDEN: las cotizaciones, la factura y los
  // comprobantes de pago (Hernán, 11/12/2026). Cada grupo, como se subió.
  const cotizacionesSolas = proformas.filter(a => !a.es_factura);
  const facturasDeLaOrden = proformas.filter(a => a.es_factura);
  // ¿ES LA FACTURA DE OTRA ORDEN? (Hernán, 25/12/2026: ODC 77 y 104.) Un
  // maestro cotizó y cobró el anticipo en una orden; la factura del mismo
  // trabajo, a otro nombre, llegó en una orden nueva para el segundo pago, y
  // el control iba a contar el trabajo dos veces. Si en la misma agrupación
  // hay una orden con la cotización pagada y sin factura, se pregunta.
  const agrupacionDeLaOrden = form.obra_actividad_id
    || rubros.find(r => String(r.id) === String(form.obra_rubro_id || ""))?.actividad_id || null;
  const conFacturaSinComprar = editando && !!viva?.id && facturasDeLaOrden.length > 0 && ANTES_DE_COMPRAR.includes(estado);
  const [deOtraOrden, setDeOtraOrden] = useState([]);
  useEffect(() => {
    let vivo = true;
    if (!conFacturaSinComprar || !obra?.id) { setDeOtraOrden([]); return undefined; }
    cotizacionesPagadasSinFactura({ obraId: obra.id, leadId: viva.lead_id }).then(candidatas => {
      if (vivo) setDeOtraOrden(deQueOrdenPuedeSer({ orden: viva, actividad: agrupacionDeLaOrden, tieneFactura: true, candidatas }));
    }, () => { if (vivo) setDeOtraOrden([]); });
    return () => { vivo = false; };
    // eslint-disable-next-line
  }, [conFacturaSinComprar, obra?.id, viva?.id, agrupacionDeLaOrden]);
  const abrirLaOtra = async id => {
    if (await guardarElAnticipoYa()) { onCerrar(); onAbrirOtra?.(id); }
  };
  const documentosDeLaCompra = papelesCierre.filter(a => a.tipo !== "pago");
  const comprobantesDePago = papelesCierre.filter(a => a.tipo === "pago");
  // LOS TRES PAPELES A LA VISTA (Hernán, 16/12/2026: «se debe guardar la
  // información de la proforma, factura y comprobante de pago… todas
  // visibles»). Desde que se aprueba, cada grupo aparece aunque esté vacío, y
  // dice qué falta: así se ve de un vistazo qué papel tiene la compra.
  const losTresALaVista = editando && ["aprobada", "comprada", "recibida"].includes(estado);
  const faltaPapel = { fontSize: 11, color: colors.muted, padding: "2px 2px 6px", lineHeight: 1.45 };
  // Una cotización o la factura subida como tal: con sus renglones y, para
  // quien decide, «Comprar con esta».
  // CADA PAPEL SE LEE Y SE BAJA DESDE SU TARJETA (Hernán, 14/12/2026: «revisa
  // toda la hoja, que no haya redundancias»): arriba había además una tira con
  // los mismos papeles. La foto se ve en chico; tocarla la abre entera.
  const botonDelPapel = { background: "#fff", border: `1px solid ${colors.border}`, borderRadius: 8, color: colors.inkSoft, cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center", gap: 5, height: 32, flexShrink: 0, fontFamily: colors.font, fontSize: 11.5, fontWeight: 600 };
  const verYBajar = a => a.storage_path && (
    <>
      {tipoDelPapel(a.nombre, a.storage_path) === "imagen" && enlaces[a.id] ? (
        <button type="button" className="ver-papel" onClick={() => verPapel(a.storage_path)} title="Verlo en grande" aria-label={`Ver ${a.nombre || "el papel"} en grande`}
          style={{ ...botonDelPapel, width: 44, height: 44, padding: 0, overflow: "hidden" }}>
          <img src={enlaces[a.id]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </button>
      ) : (
        <button type="button" className="ver-papel" onClick={() => verPapel(a.storage_path)} title="Verlo en grande" aria-label={`Ver ${a.nombre || "el papel"} en grande`}
          style={{ ...botonDelPapel, padding: "0 10px" }}><Maximize2 size={12} /> Ver</button>
      )}
      <button type="button" className="bajar-papel" onClick={() => descargarArchivo(a.storage_path, a.nombre)} title="Descargarlo" aria-label={`Descargar ${a.nombre || "el papel"}`}
        style={{ ...botonDelPapel, width: 32, padding: 0 }}><Download size={13} /></button>
    </>
  );
  const filaDeCotizacion = a => {
    const elegida = viva?.proforma_id != null && Number(viva.proforma_id) === Number(a.id);
    const susRenglones = renglones.items.filter(x => Number(x.adjunto_id) === Number(a.id));
    const seMarcaAca = decidePorRenglon && Number(enJuego?.id) === Number(a.id);
    // EL MONTO ES EL DE LO ESCOGIDO (Hernán, 14/12/2026: «la suma está mal, la
    // suma debe aparecer lo escogido, no el total de la proforma»). Cuando la
    // orden le compra a este papel una parte, o con otras cantidades, en la
    // tarjeta va lo que se compra. Es una cuenta y no se escribe: cambia al
    // marcar renglones. Con la cotización entera, el monto es el del papel.
    const loEscogido = elegida && soloParte && Number(enJuego?.id) === Number(a.id) ? seCompra : null;
    return (
      <Fragment key={a.id}>
      <div className={elegida ? "cotizacion cotizacion-elegida" : "cotizacion"}
        style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 8, padding: "7px 9px", marginBottom: 4,
        background: elegida ? colors.brandSoft : colors.bg, borderRadius: 8,
        border: `1px solid ${elegida ? colors.brand : "transparent"}` }}>
        <div style={{ flex: "1 1 230px", minWidth: 0 }}>
          {/* Se etiqueta acá, con la cotización ya subida y a la vista:
              es cuando uno sabe de quién es y cuánto cobra. */}
          {puedeEditar ? (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 92px", gap: 5 }}>
              {/* Con la orden aprobada, el proveedor se escribe arriba, en «Para el proveedor». */}
              {elegida && estaAutorizada(viva) ? (
                <div className="proveedor-de-la-elegida" style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere", alignSelf: "center" }}>{a.proveedor || a.nombre}</div>
              ) : (
              <input defaultValue={a.proveedor || ""} placeholder="¿De qué proveedor?"
                key={`proveedor-${a.id}-${a.proveedor || ""}`}
                onBlur={ev => nombrarCotizacion(a, ev.target.value, elegida)}
                style={{ ...mini, padding: "5px 7px", fontSize: 12 }} />
              )}
              {loEscogido ? (
                <div className="monto-de-lo-escogido" title="Lo escogido de esta cotización"
                  style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, textAlign: "right", alignSelf: "center", whiteSpace: "nowrap" }}>
                  {plataDeRenglon(loEscogido.cuenta.total)}
                </div>
              ) : (
                <input defaultValue={a.monto ?? ""} type="number" step="0.01" placeholder="Monto"
                  key={`monto-${a.id}-${a.monto ?? ""}`}
                  onBlur={async ev => { await actualizarAdjunto(a.id, { proveedor: a.proveedor, monto: ev.target.value }); cargarPapeles(); }}
                  style={{ ...mini, padding: "5px 7px", fontSize: 12 }} />
              )}
            </div>
          ) : (
            <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere" }}>
              {a.proveedor || a.nombre}{loEscogido ? ` · ${plataDeRenglon(loEscogido.cuenta.total)}`
                : a.monto ? ` · $${Number(a.monto).toFixed(2)}` : ""}
            </div>
          )}
          <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 2, overflowWrap: "anywhere" }}>
            {elegida && <span style={{ fontWeight: 700, color: colors.brand }}>ELEGIDA · </span>}
            {/* QUÉ PAPEL ES, con su nombre (Hernán, 16/12/2026: «"es la
                factura" es confuso; NOVA debe saber que es una cotización y
                que es una factura o nota de venta»). Lo dijo NOVA al subirlo. */}
            <span className={`papel-es papel-${papelDe(a)}`}
              style={{ fontWeight: 700, color: esDeVenta(papelDe(a)) ? colors.success : colors.inkSoft }}>
              {nombreDelPapel(papelDe(a)).toUpperCase()} ·{" "}
            </span>
            {a.nombre}
            {puedeSubirPapeles && editando && estado !== "anulada" && !(vaDirectoAlControl && loPagado?.documento && !loPagado.documento.aCuenta) && (
              <button className="cambiar-papel" disabled={subiendo || ocupado || !!llego?.leyendo}
                onClick={() => setCambiandoPapel(c => (c === a.id ? null : a.id))}
                style={{ marginLeft: 6, background: "none", border: "none", padding: 0, color: colors.muted, fontSize: 10.5,
                  textDecoration: "underline", cursor: "pointer", fontFamily: colors.font }}>
                cambiar
              </button>
            )}
            {/* Una factura ya comprada que todavía no está en el control. */}
            {esDeVenta(papelDe(a)) && facturaSinCargar(a) && (
              <>
                <span className="falta-cargarla" style={{ color: colors.warning }}> · todavía no está en el control</span>
                {puedeSubirPapeles && (
                  <button className="es-la-factura" disabled={subiendo || ocupado || !!llego?.leyendo} onClick={() => esLaFactura(a)}
                    style={{ marginLeft: 6, background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 10.5,
                      fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
                    cargarla al control
                  </button>
                )}
              </>
            )}
          </div>
          {cambiandoPapel === a.id && (
            <div className="elegir-papel" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4, alignItems: "center" }}>
              <span style={{ fontSize: 10.5, color: colors.muted }}>Este papel es:</span>
              {PAPELES.map(([clave, nombre]) => (
                <button key={clave} type="button" className={`papel-${clave}`} disabled={clave === papelDe(a) || ocupado}
                  onClick={() => cambiarPapel(a, clave)}
                  style={{ fontSize: 10.5, padding: "2px 8px", borderRadius: 10, fontFamily: colors.font, cursor: clave === papelDe(a) ? "default" : "pointer",
                    border: `1px solid ${clave === papelDe(a) ? colors.brand : colors.neutralSoft}`,
                    background: clave === papelDe(a) ? colors.brandSoft : "#fff", color: colors.ink }}>
                  {nombre}
                </button>
              ))}
            </div>
          )}
          {/* LO QUE DIJO EL SRI de este papel (Hernán, 15/12/2026). */}
          <LoQueDijoElSri respuesta={sriDelPapel(a)} preguntando={!!preguntandoSri[a.id]}
            onPreguntar={puedeSubirPapeles && editando && a.clave_acceso ? () => volverAPreguntarAlSri(a) : null} />
          {/* LO QUE NOVA NO LEYÓ, dicho en la fila del papel (Hernán, 17/12/2026). */}
          {puedeEditar && !loEscogido && !(a.id in leyendoRenglones) && (!String(a.proveedor || "").trim() || !(Number(a.monto) > 0)) && (
            <div className="falta-del-papel" style={{ fontSize: 11, color: colors.warning, marginTop: 3, lineHeight: 1.4 }}>
              {!String(a.proveedor || "").trim() && !(Number(a.monto) > 0) ? "Este papel no tiene proveedor ni monto"
                : !(Number(a.monto) > 0) ? "Este papel no tiene monto" : "Este papel no dice de qué proveedor es"}
              {": escribilo arriba"}{puedeLeerRenglones && a.storage_path ? " o pedile a NOVA que lo lea" : ""}.
              {puedeLeerRenglones && a.storage_path && (
                <button type="button" className="leer-el-papel" onClick={() => leerElPapel(a)}
                  style={{ marginLeft: 6, background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11,
                    fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
                  Leer de nuevo
                </button>
              )}
            </div>
          )}
          {/* El número de arriba es el de la orden; acá, cuánto era el papel entero. Cuáles renglones son, en «Qué se compra». */}
          {loEscogido && Number(a.monto) > 0 && (
            <div className="lo-escogido-de-la-cotizacion" style={{ fontSize: 11, color: colors.inkSoft, marginTop: 3, lineHeight: 1.4 }}>
              La cotización entera es de {plataDeRenglon(a.monto)}.
            </div>
          )}
        </div>
        {verYBajar(a)}
        {apruebo && !elegida && (
          <button className="comprar-con-esta" disabled={eligiendo != null} onClick={() => comprarConEsta(a)}
            style={{ border: `1px solid ${colors.brand}`, background: "#fff", color: colors.brand, borderRadius: 12,
              padding: "3px 10px", fontSize: 10.5, fontWeight: 600, cursor: eligiendo != null ? "default" : "pointer",
              opacity: eligiendo != null && eligiendo !== a.id ? 0.5 : 1, fontFamily: colors.font, whiteSpace: "nowrap" }}>
            {eligiendo === a.id ? "Eligiendo…" : "Comprar con esta"}
          </button>
        )}
        {comoSuya && (
          <button type="button" className="borrar-papel" onClick={() => borrarElPapel(a)} title="Borrar este papel para subirlo de nuevo"
            aria-label={`Borrar ${a.nombre || "el papel"}`}
            style={{ ...botonDelPapel, padding: "0 10px", color: colors.danger }}>
            <X size={12} /> Borrar
          </button>
        )}
      </div>
      {/* SUS RENGLONES, debajo: lo que NOVA leyó del papel, y las casillas
          para quien da el visto. Sin la migración 208 no se muestra nada. */}
      {renglones.sinTabla === false && (
        <RenglonesDeCotizacion cotizacion={a} items={susRenglones} arriba={!!seCompra && Number(enJuego.id) === Number(a.id)}
          leyendo={a.id in leyendoRenglones ? leyendoRenglones[a.id] : null} error={noSeLeyo[a.id] || ""}
          puedeLeer={puedeLeerRenglones} onLeer={forzar => leerElPapel(a, { forzar })}
          marcando={seMarcaAca} fuera={seMarcaAca ? fuera : undefined} cuenta={seMarcaAca ? cuenta : null}
          onMarcar={marcarRenglon} onTodos={() => setMarcado({ firma: firmaDeLosRenglones, fuera: new Set() })}
          ocupado={ocupado}
          asignar={puedeAsignar ? { opciones: opcionesDeRubros, onDestino: ponerDestino, onProponer: () => pedirPropuesta(a),
            proponiendo: proponiendo === a.id, aviso: avisoDestino,
            eligiendoId: eligiendoEn?.tipo === "renglon" ? eligiendoEn.id : null,
            onElegir: x => abrirParaElegir({ tipo: "renglon", id: x.id }) } : null} />
      )}
      </Fragment>
    );
  };
  // SI ESTE COMPROBANTE LE LLEGÓ AL PROVEEDOR, y el botón para mandárselo.
  const alProveedor = a => {
    const e = estadoDelComprobante({ aviso: transferencia.avisoDe(a.storage_path), correo: transferencia.correo, paga: registraPagos });
    if (!e.texto && !e.boton) return null;
    return (
      <div className="comprobante-al-proveedor" style={{ fontSize: 10.5, lineHeight: 1.5, overflowWrap: "anywhere",
        color: { bien: colors.success, mal: colors.danger, ojo: colors.warning }[e.tono] || colors.muted }}>
        {e.texto}{e.texto && e.boton ? " · " : ""}
        {e.boton && (
          <button className="mandar-al-proveedor" disabled={mandando != null} title={`A ${transferencia.correo}`}
            onClick={async () => { setMandando(a.id); try { await mandarElComprobante(a); } finally { setMandando(null); } }}
            style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 10.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
            {mandando === a.id ? "Mandando…" : e.boton}
          </button>
        )}
      </div>
    );
  };

  // La factura ya cargada o el comprobante de un pago: el papel y su monto.
  // Una factura subida en la orden comprada que el control todavía no tiene: lo
  // que la orden tiene allá es la proforma o el anticipo, o nada.
  const facturaSinCargar = a => !!a?.es_factura && vaDirectoAlControl && editando && estado !== "anulada"
    && (!loPagado?.documento || loPagado.documento.aCuenta);
  // LA FACTURA SUBIDA QUE NO ENTRÓ AL CONTROL, AVISADA ARRIBA (Hernán,
  // 25/12/2026: «En la 77, me sigue saliendo el valor de la cotización no de
  // la factura»). La misma que el enlace «cargarla al control» de su fila; la
  // más nueva. Con lo pagado ya leído: antes no se sabe si el control la tiene.
  const laFacturaSinCargar = loPagado != null && !llego
    ? [...facturasDeLaOrden.filter(a => esDeVenta(papelDe(a))), ...documentosDeLaCompra]
      .filter(facturaSinCargar).sort((x, y) => Number(y.id) - Number(x.id))[0] || null
    : null;
  const avisoSinCargar = laFacturaSinCargar ? avisoDeFacturaSinCargar({ factura: laFacturaSinCargar, monto: delVisto?.monto ?? viva?.monto }) : null;
  // Al tocar el botón de arriba, el cuadro de la factura aparece abajo, con los papeles: se lleva la vista ahí.
  const irAlCuadroDeLaFactura = useRef(false);
  useEffect(() => {
    if (!llego || !irAlCuadroDeLaFactura.current) return;
    irAlCuadroDeLaFactura.current = false;
    setTimeout(() => document.querySelector(".llego-la-factura")?.scrollIntoView?.({ behavior: "smooth", block: "center" }), 60);
  }, [llego]);
  const cargarLaFacturaSubida = a => { irAlCuadroDeLaFactura.current = true; esLaFactura(a); };
  const filaDeCierre = a => (
    <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 9px",
      marginBottom: 4, background: colors.bg, borderRadius: 8 }}>
      <FileText size={13} color={a.tipo === "pago" ? colors.success : colors.muted} style={{ flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: colors.ink, overflow: "hidden",
          textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {a.proveedor || a.nombre || "documento"}
        </div>
        <div style={{ fontSize: 10.5, color: colors.muted }}>
          {a.tipo === "pago" ? "comprobante de pago" : a.es_factura ? nombreDelPapel(papelDe(a)).toLowerCase() : "documento de la compra"}
          {a.monto ? ` · $${Number(a.monto).toFixed(2)}` : ""}
          {/* LA FACTURA SUBIDA QUE TODAVÍA NO ESTÁ EN EL CONTROL (Hernán, 16/12/2026):
              si al subirla no se terminó de cargar, quedaba acá diciendo «la factura»
              y en el control seguía la proforma, sin un botón para pasarla. */}
          {a.tipo !== "pago" && facturaSinCargar(a) && (
            <>
              <span className="falta-cargarla" style={{ color: colors.warning, fontWeight: 600 }}> · todavía no está en el control</span>
              {puedeSubirPapeles && (
                <button className="es-la-factura" disabled={subiendo || ocupado || !!llego?.leyendo} onClick={() => esLaFactura(a)}
                  style={{ marginLeft: 6, background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 10.5,
                    fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
                  cargarla al control
                </button>
              )}
            </>
          )}
        </div>
        {a.tipo !== "pago" && (
          <LoQueDijoElSri respuesta={sriDelPapel(a)} preguntando={!!preguntandoSri[a.id]}
            onPreguntar={puedeSubirPapeles && editando && a.clave_acceso ? () => volverAPreguntarAlSri(a) : null} />
        )}
        {a.tipo === "pago" && transferencia.hay && alProveedor(a)}
      </div>
      {verYBajar(a)}
    </div>
  );

  // LOS RENGLONES DE LA FACTURA, CADA UNO A SU RUBRO, Y EL REPARTO. El mismo
  // pedazo para la factura que se carga al comprar y para la que llega
  // después (Hernán, 11/12/2026): en los dos casos cada renglón va a su
  // capítulo y rubro del control.
  // El reparto de la cotización ya se ve y se elige en «Qué se compra»: al
  // cargarla se dice en un renglón, y se abre solo para corregirlo o si sobra.
  const delaCotizacionSola = itemsFactura.length > 0 && itemsFactura.every(x => x.deLaCotizacion) && deRenglones;
  const repartoALosRubros = total => (delaCotizacionSola && !corrigeReparto && !avisoDeSobra(reparto, Number(total) || 0, "el documento") ? (
    <div className="reparto-ya-elegido" style={{ background: "#fff", borderRadius: 8, padding: "8px 10px", fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 }}>
      Entra al control <strong style={{ color: colors.ink }}>repartido en {reparto.length === 1 ? "1 rubro" : `${reparto.length} rubros`}</strong>, como está en {seCompra ? "«Qué se compra»" : "la cotización"}
      {itemsFactura.some(x => !destinoDe(x)) ? <>; lo que no tiene rubro va a {imputado ? <strong style={{ color: colors.ink }}>{imputado}</strong> : "la obra, sin asignar"}</> : ""}.
      {" "}<button type="button" className="corregir-el-reparto" onClick={() => setCorrigeReparto(true)}
        style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>Corregirlo para este documento</button>
      {leidosDelPapel.length > 0 && (
        <> · <button type="button" className="usar-los-de-la-factura" onClick={() => cambiarRenglones(leidosDelPapel)}
          style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font }}>
          {leidosDelPapel.length === 1 ? "Usar el renglón que leyó NOVA" : `Usar los ${leidosDelPapel.length} renglones que leyó NOVA`}</button></>
      )}
    </div>
  ) : (
    <>
      {/* LOS RENGLONES, CADA UNO A SU RUBRO.
          Una factura sirve a varios capítulos: la de ferretería trae
          cemento, varilla y alambre, y eso es albañilería, estructura e
          instalaciones. Hasta acá toda la factura iba al destino único
          del pedido, y lo que no entraba ahí se repartía a ojo después.
          Lo que no se empareja va al destino del pedido, como siempre. */}
      {itemsFactura.length > 0 && rubros.length > 0 && (
        <div className={itemsFactura.some(x => x.deLaCotizacion) ? "renglones-al-control de-la-cotizacion" : "renglones-al-control"}
          style={{ background: colors.bg, borderRadius: 8, padding: "9px 10px", display: "grid", gap: 5 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
            <Sparkles size={13} color={colors.brand} />
            <span style={{ fontSize: 11.5, fontWeight: 600, color: colors.ink }}>
              {itemsFactura.some(x => x.deLaCotizacion)
                ? `El reparto de la cotización: ${itemsFactura.length} ${itemsFactura.length === 1 ? "renglón" : "renglones"}`
                : `NOVA leyó ${itemsFactura.length} ${itemsFactura.length === 1 ? "renglón" : "renglones"}`}
            </span>
            <button onClick={() => cambiarRenglones([])}
              style={{ marginLeft: "auto", background: "none", border: "none", color: colors.muted,
                fontSize: 10.5, cursor: "pointer", fontFamily: colors.font }}>descartar</button>
          </div>
          {itemsFactura.map((it, i) => (
            <div key={it.k} className="renglon-al-control" style={{ display: "grid", gridTemplateColumns: "1fr 76px 1.3fr", gap: 6, alignItems: "center" }}>
              <span style={{ minWidth: 0, fontSize: 11, color: colors.ink, overflow: "hidden",
                textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.descripcion}>{it.descripcion}</span>
              <input type="number" step="0.01" value={it.monto}
                onChange={ev => cambiarRenglones(itemsFactura.map((x, j) => j === i ? { ...x, monto: ev.target.value } : x))}
                style={{ ...mini, padding: "4px 6px", fontSize: 11, textAlign: "right" }} />
              {/* EL BUSCADOR: todos los rubros, por capítulo, y el capítulo
                  entero a prorrata (Hernán, 11/12/2026). Lo de la cotización se
                  guarda en la cotización: es el reparto de la orden. */}
              <DestinoEnElPresupuesto destino={destinoDe(it)} opciones={opcionesDeRenglones} mini={mini}
                eligiendo={eligiendoEn?.tipo === "factura" && eligiendoEn.k === it.k}
                onElegir={() => abrirParaElegir({ tipo: "factura", k: it.k })}
                onQuitar={() => {
                  if (it.deLaCotizacion && it.id != null) { sinPorAprobar(it.id); ponerDestino(it, null); return; }
                  cambiarRenglones(itemsFactura.map((x, j) => (j === i ? { ...x, destino: null, obra_rubro_id: null } : x)));
                }} />
            </div>
          ))}
          <div style={{ fontSize: 10, color: colors.muted, lineHeight: 1.45 }}>
            Lo que quede sin rubro va al destino del pedido, como siempre.
            {/* La proforma itemizada y la factura en un renglón (Hernán,
                11/12/2026): se puede ir y volver entre los dos repartos. */}
            {itemsFactura.some(x => x.deLaCotizacion) && leidosDelPapel.length > 0 && (
              <> <button className="usar-los-de-la-factura" onClick={() => cambiarRenglones(leidosDelPapel)}
                style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 10, cursor: "pointer", fontFamily: colors.font }}>
                {leidosDelPapel.length === 1 ? "Usar el renglón que leyó NOVA" : `Usar los ${leidosDelPapel.length} renglones que leyó NOVA`}</button></>
            )}
            {!itemsFactura.some(x => x.deLaCotizacion) && cotizacionRepartida(renglonesDelPedido) && (
              <> <button className="usar-el-de-la-cotizacion" onClick={() => cambiarRenglones(renglonesDelPedido)}
                style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 10, cursor: "pointer", fontFamily: colors.font }}>
                Usar el reparto de la cotización</button></>
            )}
          </div>
        </div>
      )}

      {/* REPARTIR ENTRE RUBROS DESDE LA ORDEN (Hernán, 4/12/2026), con
          las mismas maneras del control. */}
      {viva?.lead_id && rubros.length > 0 && (
        <RepartoEntreRubros total={total} rubros={rubros}
          destino={{ obra_actividad_id: viva.obra_actividad_id, obra_rubro_id: viva.obra_rubro_id, orden_cambio_linea_id: viva.orden_cambio_linea_id }}
          imputado={imputado} reparto={reparto} onReparto={setReparto} mini={mini} partidas={partidasPorAprobar}
          eligiendo={eligiendoEn?.tipo === "reparto"}
          onElegirEnPresupuesto={() => (eligiendoEn?.tipo === "reparto" ? setEligiendoEn(null) : abrirParaElegir({ tipo: "reparto" }))}
          desdeRenglones={deRenglones && itemsFactura.some(x => x.deLaCotizacion) ? "cotizacion" : deRenglones} />
      )}
    </>
  ));

  // EL PROVEEDOR, A MANO, en cualquier momento de la orden. Antes del visto, con
  // cotizaciones cargadas, se escribe en la fila de cada una: todavía no se sabe
  // a cuál se le compra. Y si es solo un anticipo, en «A quién se le anticipa».
  const suProveedor = viva?.proveedor || enJuego?.proveedor || "";
  const puedeEscribirProveedor = editando && estado !== "anulada" && (puedeSubirPapeles || apruebo)
    && (estaAutorizada(viva) || (!proformas.length && !(puedeEditarAnticipo && anticipoForm.tipo !== TODO)));

  // SU EXPEDIENTE, A DÓNDE ENTREGA, SU CORREO Y SU BANCO, en un solo lugar
  // (Hernán, 14/12/2026). El expediente, recién con la orden aprobada.
  const paraElProveedor = (
    <DatosDeTransferencia t={transferencia} edita={(puedeSubirPapeles || apruebo) && estado !== "anulada"}
      proveedor={puedeEscribirProveedor ? (
        <EscribirProveedor solicitud={viva} nombre={suProveedor} papel={enJuego} dudoso={pareceNombreDeArchivo(suProveedor, proformas.map(a => a.nombre))}
          quien={currentUser} onPuesto={alPonerProveedor} lbl={lbl} mini={mini} />
      ) : null}
      papeles={papelesCierre.map(a => a.storage_path)} servicio={(viva?.clase || form.clase) === "servicio"} lbl={lbl} mini={mini}
      expediente={estaAutorizada(viva) ? (
        <BotonDelProveedor ordenId={viva.id} correo={transferencia.correo} manda={registraPagos} avisos={transferencia.avisos}
          lleva={loQueLlevaDePago({ guardados: new Set([...papelesCierre.filter(a => a.tipo === "pago").map(a => a.storage_path), ...(loPagado?.comprobantes || [])]).size, elegido: !!comprobante, pagada: !!viva.pagado_at || loPagado?.pagado > 0.005 })}
          antes={() => transferencia.guardar()} despues={transferencia.releer} />
      ) : null} />
  );

  return (
    <Modal onClose={cerrarGuardando} maxWidth={alPresupuesto ? 920 : 560} enteraEnTelefono>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 420px", minWidth: 0 }}>
      {/* LA SALIDA, TAMBIÉN ARRIBA. «Cerrar» está al pie de una ventana larga;
          en el teléfono, a pantalla completa, hace falta una puerta a la vista
          al abrir. La × queda siempre arriba a la derecha, no baja de renglón. */}
      <div className="cabecera-de-la-orden" style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: colors.ink, flex: 1, minWidth: 140 }}>
          {editando ? <>Solicitud de compra <span className="numero-de-compra" style={{ color: colors.muted, fontWeight: 600 }}>{numeroDeCompra(viva)}</span></> : "Pedir algo para la obra"}
          {/* Su código: la misma TR que va a llevar su factura en el control. */}
          {editando && (
            <div style={{ fontWeight: 400, marginTop: 2, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {laTraza && <Traza t={laTraza} estilo={{ fontSize: 11.5 }} />}
              {/* El papel de la orden: qué se compra, cuánto de cada cosa y por cuánto, con la cotización original detrás. */}
              <BotonPdfDeLaOrden solicitud={viva} obra={proyectos.find(p => p.id === viva.lead_id)?.nombre || null}
                historial={historial} adjuntos={papelesEnOrden} items={renglones.items} />
              {/* Toda su historia en un PDF: el pedido, quién lo aprobó, la factura, los pagos y los papeles. */}
              {laTraza && <BotonExpediente tr={viva.tr} texto="Nuestro expediente" />}
            </div>
          )}
        </div>
        {editando && (
          <span style={{ padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, color: "#fff", background: e.color }}>
            {e.label}
          </span>
        )}
        {hayPresupuesto && (
          <button onClick={() => setVerPresupuesto(v => !v)}
            style={{ background: "none", border: `1px solid ${colors.border}`, borderRadius: 20, padding: "3px 10px",
              cursor: "pointer", fontFamily: colors.font, fontSize: 11, fontWeight: 600, color: colors.brand }}>
            {verPresupuesto ? "Ocultar el presupuesto" : "Ver el presupuesto"}
          </button>
        )}
      </div>
        <button className="cerrar-arriba" onClick={cerrarGuardando} aria-label="Cerrar" title="Cerrar"
          style={{ background: "none", border: "none", cursor: "pointer", color: colors.muted, padding: 3, display: "flex", flexShrink: 0 }}>
          <X size={19} />
        </button>
      </div>

      {editando && <LineaDePasos s={viva} />}

      {/* Comprada o recibida no es cerrada: la factura que no llegó, una
          devolución (Hernán, 28/11/2026). */}
      {editando && (estado === "comprada" || estado === "recibida") && (
        <PendientesDeCompra solicitud={viva} users={users} currentUser={currentUser}
          onHistorial={recargarHistorial} onCambio={onCambio} />
      )}

      {/* QUÉ TE TOCA AHORA.
          La línea de pasos dice dónde está la compra; esto dice qué hay que
          hacer y quién. Sin eso, cada persona abre la misma pantalla larga y
          tiene que deducir cuál de los veinticinco campos es el suyo —y la
          respuesta cambia según el paso y según quién sea, que son dos cosas
          que nadie debería tener que cruzar en la cabeza.

          Dice lo que falta aunque no le toque a quien mira: saber que la
          compra está esperando a otro es información, no ruido. Lo que no
          hace es inventar urgencia: si no hay nada que hacer, no dice nada. */}
      {editando && queToca && (
        <div style={{ display: "flex", gap: 9, alignItems: "flex-start", marginBottom: 12,
          background: queToca.mio ? colors.brandSoft : colors.bg,
          border: `1px solid ${queToca.mio ? colors.brand : colors.border}`,
          borderRadius: colors.radiusMd, padding: "10px 12px" }}>
          <div style={{ fontSize: 12.5, lineHeight: 1.5, color: colors.ink, flex: 1, minWidth: 0 }}>
            <strong>{queToca.titulo}</strong>
            {queToca.detalle && <div style={{ color: colors.inkSoft, fontSize: 11.5 }}>{queToca.detalle}</div>}
          </div>
        </div>
      )}
      {avisoSinCargar && (
        <div className="factura-sin-cargar" role="alert" style={{ display: "grid", gap: 7, marginBottom: 12,
          background: colors.warningSoft, border: `1px solid ${colors.warning}`, borderRadius: colors.radiusMd, padding: "10px 12px" }}>
          <div style={{ fontSize: 12.5, lineHeight: 1.5, color: colors.ink }}>
            <strong>{avisoSinCargar.titulo}</strong>
            <div style={{ color: colors.inkSoft, fontSize: 11.5 }}>{avisoSinCargar.detalle}</div>
          </div>
          {puedeSubirPapeles
            ? (
              <Button className="cargar-la-factura-subida" variant="primary" size="sm" style={{ justifySelf: "start" }}
                disabled={subiendo || ocupado} onClick={() => cargarLaFacturaSubida(laFacturaSinCargar)}>
                <FileText size={13} /> Cargar la factura al control
              </Button>
            )
            : <div style={{ fontSize: 11.5, color: colors.inkSoft }}>La carga quien compra o quien pidió la orden.</div>}
        </div>
      )}

      {/* La columna no puede ser más ancha que la ventana: sin el mínimo en
          cero, un renglón que no corta (el nombre de un papel) ensancha todo
          lo demás y en el teléfono la ventana se sale por el costado. */}
      <div className="cuerpo-de-la-orden" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 10 }}>
        {soloMiro && (
          <div style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: "11px 12px", display: "grid", gap: 7 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: colors.ink, lineHeight: 1.35 }}>
              {viva.urgente && <span style={{ color: colors.danger, fontSize: 10, fontWeight: 700, marginRight: 6 }}>URGENTE</span>}
              {viva.descripcion}
            </div>
            {viva.justificacion && (
              <div style={{ fontSize: 12.5, color: colors.inkSoft, lineHeight: 1.5 }}>{viva.justificacion}</div>
            )}
            <div style={{ fontSize: 11, color: colors.muted, lineHeight: 1.6 }}>
              {viva.solicitante_nombre || "—"} · {proyectos.find(p => p.id === viva.lead_id)?.nombre || "sin proyecto"}
              {viva.necesita_para ? ` · para el ${viva.necesita_para}` : ""}
              {` · ${(viva.clase || "material") === "servicio" ? "servicio" : "material"}`}
              {estimabanOtro ? ` · estiman $${Number(viva.monto_estimado).toFixed(2)}` : ""}
            </div>
          </div>
        )}

        {!soloMiro && (
        <div>
          <label style={lbl}>PROYECTO</label>
          <select value={form.lead_id ?? ""} disabled={!puedeMover} style={mini}
            onChange={ev => (editando ? cambiarProyecto(ev.target.value) : inp("lead_id", ev.target.value))}>
            <option value="">Elegí el proyecto…</option>
            {proyectos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            {/* Lo que no es de ninguna obra va en su módulo: Oficina → Gastos
                (Hernán, 12/12/2026: «No se mezcla con órdenes de compra de
                proyectos»). Acá solo lo dice la orden que ya nació así. */}
            {form.lead_id === SIN_PROYECTO && <option value={SIN_PROYECTO}>— Sin proyecto · gasto de oficina</option>}
          </select>
          {!editando && puede("oficina.ver") && (
            <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 3 }}>Lo que es de la oficina y no de una obra va en Oficina → Gastos.</div>
          )}
          {editando && puedeMover && (
            <div style={{ fontSize: 10, color: colors.muted, marginTop: 3 }}>
              Cambiarlo mueve el pedido de obra y borra el capítulo: hay que elegirlo de nuevo.
            </div>
          )}
        </div>
        )}

        {!soloMiro && (<div>
          <label style={lbl}>QUÉ HACE FALTA</label>
          <input value={form.descripcion || ""} onChange={ev => inp("descripcion", ev.target.value)}
            placeholder="Ej: 200 sacos de cemento, o contratar el vidriado" style={mini}
            disabled={!puedeEditarPedido} />
        </div>)}

        {!soloMiro && (<div>
          <label style={lbl}>PARA QUÉ</label>
          <textarea value={form.justificacion || ""} onChange={ev => inp("justificacion", ev.target.value)} rows={2}
            placeholder="En qué se va a usar y por qué ahora" style={{ ...mini, resize: "vertical" }}
            disabled={!puedeEditarPedido} />
        </div>)}

        {/* APROBADA, LO DEL PROVEEDOR VA ARRIBA: es lo que queda por hacer con
            ella —mandársela, decirle a dónde entrega y pagarle—. */}
        {estaAutorizada(viva) && paraElProveedor}

        {/* QUÉ SE COMPRA, antes que el papel: los renglones que entran, con
            la cantidad que se pide y el total de la orden. */}
        {seCompra && estado !== "anulada" && (
          <QueSeCompra compra={seCompra} proveedor={viva.proveedor || enJuego.proveedor || ""} pedido={SE_PUEDE_LEER.includes(estado)} ocupado={ocupado}
            marcar={decidePorRenglon ? { fuera, onMarcar: marcarRenglon, onTodos: () => setMarcado({ firma: firmaDeLosRenglones, fuera: new Set() }) } : null}
            asignar={puedeAsignar ? { opciones: opcionesDeRubros, destinoDe: id => destinoDe(renglones.items.find(x => x.id === id)),
              eligiendoId: eligiendoEn?.tipo === "renglon" ? eligiendoEn.id : null, onElegir: id => abrirParaElegir({ tipo: "renglon", id }),
              onQuitar: id => ponerDestino(renglones.items.find(x => x.id === id), null),
              onProponer: () => pedirPropuesta(enJuego), proponiendo: proponiendo === enJuego.id, aviso: avisoDestino } : null} />
        )}

        {/* Sin obra no hay rubro contra el cual apuntarlo, así que se dice en
            palabras en qué se carga. Texto libre: las categorías de la oficina
            las va a descubrir el uso. */}
        {form.lead_id === SIN_PROYECTO && (
          <div>
            <label style={lbl}>A QUÉ SE CARGA</label>
            <input value={form.destino || ""} onChange={ev => inp("destino", ev.target.value)}
              placeholder="Ej: oficina · papelería, o camioneta · mantenimiento" style={mini}
              disabled={!puedeEditarImputacion} />
          </div>
        )}

        {/* Contra qué parte del presupuesto. Una solicitud sin capítulo es un
            pedido suelto: no se puede saber cuánto más quieren gastar de algo
            que ya va por la mitad. Apuntar acá no gasta nada todavía —queda
            como comprometido— y al comprarse, la factura hace el gasto. */}
        {/* CONTRA QUÉ VA: se edita mientras se decide, se lee después.
            En el visto y en la compra es lo que hay que mirar y corregir. Una
            vez facturada ya no se cambia desde acá —se cambia en el control,
            sobre la factura— así que mostrarla editable sería ofrecer algo que
            no va a tener efecto. */}
        {obra && (paso === "control" || paso === "pago") && imputado && !todoConRubro && (
          <div style={{ fontSize: 11.5, color: colors.inkSoft, background: colors.bg,
            borderRadius: 8, padding: "8px 10px" }}>
            {algoConRubro ? "Lo que no tiene rubro va" : "Va"} contra <strong style={{ color: colors.ink }}>{imputado}</strong>.
            <span style={{ color: colors.muted }}> Para repartirla entre varios rubros, hacelo en el control de obra.</span>
            {partidaDeLaOrden && <div style={{ marginTop: 6 }}>
              <div className="orden-de-compra-por-aprobar" style={{ fontSize: 11, lineHeight: 1.45, fontWeight: 600, borderRadius: 6, padding: "6px 8px",
                color: partidaDeLaOrden.espera ? colors.warning : colors.danger,
                background: partidaDeLaOrden.espera ? colors.warningSoft : colors.dangerSoft }}>
                {partidaDeLaOrden.espera
                  ? "Queda en la orden de cambio y no suma al control hasta que se apruebe; ese día pasa sola a su rubro."
                  : `${partidaDeLaOrden.porque} Elegí otro destino para esta orden.`}
              </div></div>}
          </div>
        )}
        {obra && paso !== "control" && paso !== "pago" && !todoConRubro && (
          <div style={{ display: "grid", gap: 8, background: colors.bg, borderRadius: 8, padding: "9px 10px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>
              CONTRA QUÉ DEL PRESUPUESTO
            </div>
            {/* Dicho en una línea, antes de los selectores. Quien aprueba
                necesita leer contra qué va sin deducirlo de dos desplegables, y
                un pedido sin asignar tiene que gritarlo: esa plata no descuenta
                de ningún lado y el control queda corto sin que nadie lo note. */}
            <div style={{ fontSize: 11.5, lineHeight: 1.5, color: imputado ? colors.ink : colors.warning,
              background: imputado ? "transparent" : colors.warningSoft, borderRadius: 6,
              padding: imputado ? 0 : "6px 8px" }}>
              {imputado
                ? <>{algoConRubro ? "Lo que no tiene rubro va" : "Va"} contra <strong>{imputado}</strong>.</>
                : <>Sin asignar todavía: así, esta compra no va a descontar de ningún capítulo. Elegile la agrupación.</>}
            </div>
            {partidaDeLaOrden && (
              <div className="orden-de-compra-por-aprobar" style={{ fontSize: 11, lineHeight: 1.45, fontWeight: 600, borderRadius: 6, padding: "6px 8px",
                color: partidaDeLaOrden.espera ? colors.warning : colors.danger,
                background: partidaDeLaOrden.espera ? colors.warningSoft : colors.dangerSoft }}>
                {partidaDeLaOrden.espera
                  ? "Queda en la orden de cambio y no suma al control hasta que se apruebe; ese día pasa sola a su rubro."
                  : `${partidaDeLaOrden.porque} Elegí otro destino para esta orden.`}
              </div>
            )}
            {!actividades.length && (
              <div style={{ fontSize: 11, color: colors.warning }}>
                Esta obra todavía no tiene agrupaciones. Se arman en Control de Obra → Agrupaciones;
                mientras tanto el pedido sigue su camino sin apuntar a ninguna.
              </div>
            )}
            {/* CONTRA QUÉ VA, ELEGIDO EN EL PRESUPUESTO AL COSTADO (Hernán,
                12/12/2026: «siempre que se debe escoger algo del presupuesto
                que aparezca de esa manera, es mejor que un drop-down»). Un
                rubro, o abajo una agrupación entera cuando no se sabe cuál.
                Se pide contra la agrupación y no contra el capítulo: el que
                pide piensa "esto es de instalaciones"; tocar el rubro trae su
                agrupación y su capítulo.
                Y SE GUARDA SOLA. Es la corrección más común de la obra y la
                hace alguien que NO pidió la compra; antes pedía «Guardar la
                asignación», y dice si guardó: un update que no toca ninguna
                fila devuelve éxito igual. */}
            {actividades.length > 0 && puedeEditarImputacion && (
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <Button variant={eligiendoEn?.tipo === "destino" ? "primary" : "outline"} size="sm" className="elegir-destino-de-la-orden"
                  disabled={ocupado || guardandoImp}
                  onClick={() => (eligiendoEn?.tipo === "destino" ? setEligiendoEn(null) : abrirParaElegir({ tipo: "destino" }))}>
                  <PanelRight size={12} /> {eligiendoEn?.tipo === "destino" ? "Tocá el rubro en el presupuesto →"
                    : imputado ? "Cambiar en el presupuesto" : "Elegir en el presupuesto"}
                </Button>
                {guardandoImp && <span style={{ fontSize: 11.5, color: colors.muted }}>Guardando…</span>}
                {avisoImp && !guardandoImp && (
                  <span className="aviso-de-la-asignacion" style={{ fontSize: 11.5, color: avisoImp === "Guardado." ? colors.success : colors.danger }}>
                    {avisoImp}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Fuera del bloque de la obra a propósito: un gasto de oficina, o un
            pedido de un proyecto que todavía no tiene obra activa, también se
            estima y también se aprueba. Adentro, quien aprobaba se quedaba sin
            saber de cuánta plata estaban hablando. */}
        {seEstima && (
        <div className="cuanto-se-estima">
          <label style={lbl}>CUÁNTO SE ESTIMA (US$)</label>
          <input type="number" step="0.01" min="0" value={form.monto_estimado ?? ""} disabled={!puedeEditarImputacion}
            onChange={ev => inp("monto_estimado", ev.target.value)} placeholder="Lo que se cree que va a costar" style={mini} />
          {obra && (
            <div style={{ fontSize: 10, color: colors.muted, marginTop: 3, lineHeight: 1.5 }}>
              Es una estimación, no un gasto: queda como <strong>comprometido</strong> contra esa agrupación hasta que
              se compre. La plata se descuenta de verdad cuando entra la factura.
            </div>
          )}
        </div>
        )}
        {!modoVisto && !(yaTieneVisto && susAnticipos) && campoDelAnticipo}

        {/* EL PRESUPUESTO DE AQUELLO CONTRA LO QUE SE PIDE. Para aprobar
            mirándolo, sin ir a Control de Obra con el pedido de memoria. Es
            la misma cuenta del control: no puede decir otro número. */}
        {veElPresupuesto && presupuestoDe && !porPartes && [presupuestoDe.principal, presupuestoDe.agrupacion].filter(Boolean).map((c, k) => (
          <div key={c.tipo} className={`presupuesto-del-destino presupuesto-de-${c.tipo}`}
            style={{ background: k ? "transparent" : colors.bg, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 11px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>
              {k ? "Y SU AGRUPACIÓN ENTERA" : c.tipo === "rubro" ? "EL PRESUPUESTO DE ESE RUBRO" : "EL PRESUPUESTO DE ESA AGRUPACIÓN"}
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink, margin: "2px 0 6px", overflowWrap: "anywhere" }}>{c.nombre}</div>
            {c.sinPresupuesto ? (
              <div style={{ fontSize: 11.5, color: colors.warning, lineHeight: 1.5 }}>
                No tiene presupuesto: todo lo que se gaste acá es por fuera de lo presupuestado.
                {c.invertido > 0 ? ` Lleva gastados ${plata(c.invertido)}.` : ""}
                {c.comprometido > 0 ? ` Hay ${plata(c.comprometido)} en otros pedidos ya aprobados.` : ""}
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 3, columnGap: 12, fontSize: 12, color: colors.inkSoft }}>
                <span>Presupuestado</span><strong style={{ color: colors.ink, textAlign: "right" }}>{plata(c.presupuesto)}</strong>
                <span>Gastado hasta hoy</span><span style={{ textAlign: "right" }}>− {plata(c.invertido)}</span>
                <span>Otros pedidos ya aprobados{c.cuantos ? ` (${c.cuantos})` : ""}</span><span style={{ textAlign: "right" }}>− {plata(c.comprometido)}</span>
                <span style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 3, fontWeight: 600, color: colors.ink }}>Queda disponible</span>
                <strong style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 3, textAlign: "right", color: c.disponible < 0 ? colors.danger : colors.ink }}>{plata(c.disponible)}</strong>
                {/* También en la agrupación entera (Hernán, 12/12/2026: «solo
                    sale el disponible, mas no lo que se restaría»). */}
                {(<>
                  <span>Este pedido{presupuestoDe.deDonde && presupuestoDe.estePedido ? ` (${cuenta?.parcial && cuenta.total > 0 ? "lo marcado" : presupuestoDe.deDonde})` : ""}</span>
                  <span style={{ textAlign: "right" }}>{presupuestoDe.estePedido ? `− ${plata(presupuestoDe.estePedido)}` : "sin monto"}</span>
                  <span style={{ fontWeight: 700, color: colors.ink }}>Si se aprueba, quedaría</span>
                  <strong className="quedaria" style={{ textAlign: "right", color: c.quedaria < 0 ? colors.danger : colors.success }}>{plata(c.quedaria)}</strong>
                </>)}
              </div>
            )}
            {!c.sinPresupuesto && c.quedaria < 0 && (
              <div style={{ fontSize: 11, color: colors.danger, marginTop: 5, lineHeight: 1.45 }}>
                Con este pedido {c.tipo === "rubro" ? "el rubro" : "la agrupación"} se pasa de lo presupuestado por {plata(-c.quedaria)}.
              </div>
            )}
            {c.porAprobar > 0 && (
              <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 5, lineHeight: 1.45 }}>
                Además hay {plata(c.porAprobar)} en {c.cuantosPorAprobar === 1 ? "otro pedido que espera" : `otros ${c.cuantosPorAprobar} pedidos que esperan`} el visto: no están descontados.
              </div>
            )}
          </div>
        ))}
        {/* LO QUE ESTE PEDIDO LE SACA A CADA RUBRO, cuando sus renglones van a
            varios (Hernán, 12/12/2026: «hablemos en dinero»). Cada renglón su
            parte, con IVA, como después entra la factura; lo que no tiene
            rubro, al de la orden. */}
        {veElPresupuesto && porPartes && (
          <div className="presupuesto-por-rubros" style={{ background: colors.bg, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 11px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>
              LO QUE ESTE PEDIDO LE SACA A CADA RUBRO · CON IVA
            </div>
            <div style={{ fontSize: 10.5, color: colors.muted, margin: "2px 0 6px", lineHeight: 1.45 }}>
              {cuenta?.parcial && cuenta.total > 0 ? "Lo marcado" : "El pedido"}, {plata(montoAhora)}, repartido por los renglones de la cotización.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto auto auto", columnGap: 10, rowGap: 4, fontSize: 11.5, color: colors.inkSoft, alignItems: "baseline" }}>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted }}>RUBRO</span>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, textAlign: "right" }}>DISPONIBLE</span>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, textAlign: "right" }}>ESTE PEDIDO</span>
              <span style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, textAlign: "right" }}>QUEDARÍA</span>
              {porPartes.map(f => f.tipo === "sin-destino" ? (
                <Fragment key="sin-destino">
                  <span style={{ color: colors.warning }}>Sin rubro y la orden sin destino: no descuenta de ningún lado</span>
                  <span /><span style={{ textAlign: "right" }}>− {plata(f.estePedido)}</span><span />
                </Fragment>
              ) : f.tipo === "partida" ? (
                <Fragment key="partida">
                  <span className="resto-en-orden-por-aprobar" style={{ color: colors.warning }}>
                    Lo que no tiene rubro va a {imputado || "la orden de cambio por aprobar"}: no descuenta hasta que se apruebe
                  </span>
                  <span /><span style={{ textAlign: "right" }}>− {plata(f.estePedido)}</span><span />
                </Fragment>
              ) : (
                <Fragment key={`${f.tipo}-${f.id}`}>
                  <span className="rubro-del-pedido" style={{ color: colors.ink, overflowWrap: "anywhere" }}>
                    {f.nombre}{f.delResto ? <span style={{ color: colors.muted }}> · lo que no tiene rubro</span> : null}
                  </span>
                  <span style={{ textAlign: "right", color: f.disponible < 0 ? colors.danger : colors.inkSoft }}>{f.sinPresupuesto ? "sin presupuesto" : plata(f.disponible)}</span>
                  <span style={{ textAlign: "right" }}>− {plata(f.estePedido)}</span>
                  <strong className="quedaria" style={{ textAlign: "right", color: f.sinPresupuesto ? colors.warning : f.quedaria < 0 ? colors.danger : colors.success }}>
                    {f.sinPresupuesto ? "por fuera" : plata(f.quedaria)}
                  </strong>
                </Fragment>
              ))}
            </div>
            {porPartes.filter(f => f.tipo !== "sin-destino" && !f.sinPresupuesto && f.quedaria < 0).map(f => (
              <div key={`pasa-${f.tipo}-${f.id}`} style={{ fontSize: 11, color: colors.danger, marginTop: 5, lineHeight: 1.45 }}>
                Con este pedido, {f.nombre} se pasa de lo presupuestado por {plata(-f.quedaria)}.
              </div>
            ))}
          </div>
        )}
        {veElPresupuesto && delControlDeObra && !presupuestoDe && !porPartes && estado === "pendiente_aprobacion" && (
          <div className="presupuesto-del-destino" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 8, padding: "8px 10px", lineHeight: 1.5 }}>
            Este pedido no dice contra qué del presupuesto va: elegilo arriba, en el presupuesto, y acá aparece cuánto queda.
          </div>
        )}

        {!soloMiro && (<div>
          <label style={lbl}>QUÉ CLASE DE PEDIDO ES</label>
          {/* Decide si el pedido pasa por bodega. Un servicio no entra a
              ninguna bodega, y pedirle a alguien que "reciba" el alquiler de
              una grúa es enseñarle a apretar un botón sin mirar. */}
          <div style={{ display: "flex", gap: 6 }}>
            {CLASES_PEDIDO.map(c => {
              const puesta = (form.clase || "material") === c.id;
              return (
                <button key={c.id} onClick={() => puedeEditarPedido && inp("clase", c.id)} title={c.nota}
                  style={{ flex: 1, border: `1px solid ${puesta ? colors.brand : colors.border}`, borderRadius: 8,
                    background: puesta ? colors.brandSoft : "#fff", color: puesta ? colors.brand : colors.inkSoft,
                    padding: "7px 10px", fontSize: 12, fontWeight: puesta ? 700 : 400, fontFamily: colors.font,
                    cursor: puedeEditarPedido ? "pointer" : "default", textAlign: "left" }}>
                  {c.label}
                  <div style={{ fontSize: 9.5, fontWeight: 400, opacity: 0.8 }}>{c.nota}</div>
                </button>
              );
            })}
          </div>
        </div>)}

        {!soloMiro && (<div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 10, alignItems: "end" }}>
          <div>
            <label style={lbl}>SE NECESITA PARA</label>
            <input type="date" value={form.necesita_para || ""} onChange={ev => inp("necesita_para", ev.target.value)}
              style={mini} disabled={!puedeEditarPedido} />
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: colors.inkSoft, cursor: "pointer", paddingBottom: 9 }}>
            <input type="checkbox" checked={!!form.urgente} onChange={ev => inp("urgente", ev.target.checked)}
              disabled={!puedeEditarPedido} /> Urgente
          </label>
        </div>)}

        {/* Las proformas: lo que hace que aprobar deje de ser adivinar.
            Cuando de verdad se cotiza, se cotiza con tres proveedores, y quien
            aprueba tiene que poder verlas al lado y elegir una. Esa elección
            queda escrita: seis meses después contesta por qué se le compró a
            ese y no al más barato.

            Se adjunta desde el primer momento, antes de mandarla a aprobar:
            el que pide suele tener la cotización en la mano justo entonces. */}
        <div>
          {/* A pantalla completa, con las flechas para pasar de uno al otro. Se abre desde la tarjeta de cada papel. */}
          {editando && (
            <VisorAdjuntos solicitudId={viva.id} proformas={papelesEnOrden}
              escogido={soloParte ? { [enJuego.id]: seCompra.cuenta.total } : null} sinTira mirar={mirando} anexos={anexosConArchivo} />
          )}

          {/* EN ORDEN (Hernán, 11/12/2026: «está en desorden. Lo importante
              sería que estén en orden»). Antes la factura salía en la lista de
              «proformas», mezclada con las cotizaciones, y el documento y el
              comprobante de pago iban arriba de todo. Ahora, como pasa la
              compra: primero las cotizaciones, después la factura y al final
              los comprobantes de pago; cada grupo en el orden en que se subió.
              Quien pidió la compra es el que después le reclama al proveedor:
              la factura y el comprobante siguen a la vista de todos. */}
          {(cotizacionesSolas.length > 0 || losTresALaVista || (!facturasDeLaOrden.length && !papelesCierre.length)) && (
            <label className="grupo-cotizaciones" style={lbl}>
              COTIZACIONES{cotizacionesSolas.length ? ` · ${cotizacionesSolas.length}` : ""}
            </label>
          )}
          {losTresALaVista && !cotizacionesSolas.length && <div className="falta-papel falta-cotizacion" style={faltaPapel}>No hay: se pidió sin cotización.</div>}
          {cotizacionesSolas.map(filaDeCotizacion)}
          {/* Con varias cotizaciones y ninguna elegida, todavía no hay de cuál marcar. */}
          {puedoDecidir && renglones.sinTabla === false && !enJuego && proformas.length > 1 && renglones.items.length > 0 && (
            <div className="elegi-para-marcar" style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45, margin: "2px 0 6px" }}>
              Para aprobar solo algunos renglones, primero elegí con cuál se compra: «Comprar con esta».
            </div>
          )}
          {/* Con la lista arriba, a quién y por cuánto ya está dicho: queda solo lo que falta. */}
          {conCualSeCompra && (!seCompra || estado === "pendiente_aprobacion") && (
            <div className="que-se-eligio" role="status" style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.45, margin: "2px 0 6px" }}>
              <Check size={12} color={colors.brand} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              {!seCompra && <>Se compra con <strong className="valor-de-lo-escogido" style={{ color: colors.ink }}>{conCualSeCompra.proveedor || conCualSeCompra.nombre}{
                conCualSeCompra.monto ? ` · $${Number(conCualSeCompra.monto).toFixed(2)}` : ""}</strong>.</>}
              {estado === "pendiente_aprobacion" && " Falta tu visto: tocá «Aprobar», más abajo."}
            </div>
          )}
          {noSeEligio && (
            <div className="no-se-eligio" role="alert" style={{ fontSize: 11.5, color: colors.danger, lineHeight: 1.45, margin: "2px 0 6px" }}>{noSeEligio}</div>
          )}
          {/* Después de las cotizaciones y de con cuál se compra: la factura y los comprobantes. */}
          {(facturasDeLaOrden.length > 0 || documentosDeLaCompra.length > 0 || losTresALaVista) && (
            <label className="grupo-factura" style={{ ...lbl, marginTop: cotizacionesSolas.length || losTresALaVista ? 10 : 0, display: "block" }}>
              FACTURA{facturasDeLaOrden.length + documentosDeLaCompra.length > 1 ? ` · ${facturasDeLaOrden.length + documentosDeLaCompra.length}` : ""}
            </label>
          )}
          {losTresALaVista && !facturasDeLaOrden.length && !documentosDeLaCompra.length && (
            <div className="falta-papel falta-factura" style={faltaPapel}>Falta. Cuando llegue, subila acá con «Subir la factura».</div>
          )}
          {facturasDeLaOrden.map(filaDeCotizacion)}
          {deOtraOrden.map(o => (
            <div key={o.id} className="factura-de-otra-orden" role="alert"
              style={{ background: colors.warningSoft, borderRadius: 8, padding: "8px 10px", margin: "6px 0", display: "grid", gap: 6 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: colors.warning }}>¿Es la factura de la orden {numeroDeCompra(o)}?</div>
              <div style={{ fontSize: 11.5, color: colors.ink, lineHeight: 1.5 }}>
                La orden {numeroDeCompra(o)}{o.descripcion ? ` («${o.descripcion}»)` : ""} es de la misma agrupación, tiene la cotización pagada
                ({enPlata(o.pagado)} de {enPlata(o.total)}) y todavía no tiene factura. Si esta factura es de ese trabajo, va en esa orden:
                ahí reemplaza a la cotización y el pago que falta se pide ahí. Esta orden, después, se anula: si no, el control cuenta el trabajo dos veces.
              </div>
              {onAbrirOtra && (
                <Button className="abrir-la-otra-orden" variant="outline" size="sm" style={{ justifySelf: "start" }} disabled={ocupado}
                  onClick={() => abrirLaOtra(o.id)}>
                  Abrir la orden {numeroDeCompra(o)}
                </Button>
              )}
            </div>
          ))}
          {documentosDeLaCompra.map(filaDeCierre)}
          {(comprobantesDePago.length > 0 || losTresALaVista) && (
            <label className="grupo-comprobantes" style={{ ...lbl, marginTop: 10, display: "block" }}>
              COMPROBANTES DE PAGO{comprobantesDePago.length > 1 ? ` · ${comprobantesDePago.length}` : ""}
            </label>
          )}
          {losTresALaVista && !comprobantesDePago.length && (
            <div className="falta-papel falta-comprobante" style={faltaPapel}>Todavía no hay. Se sube con «Subir comprobante de pago», en «La plata de esta compra».</div>
          )}
          {comprobantesDePago.map(filaDeCierre)}

          {/* Primero el archivo, el nombre después. Antes había que escribir el
              proveedor ANTES de poder subir, y como al terminar los campos se
              vaciaban el botón volvía a quedar gris: se leía como que no dejaba
              subir una segunda cotización. Ahora se suben las tres seguidas y se
              les pone nombre y precio en su fila. */}
          {/* SUBIR O PEGAR. La cotización llega muchas veces por WhatsApp o por
              correo: se recorta y se pega, sin guardarla antes en ningún lado. */}
          {puedeSubirPapeles && (
            <div className="subir-o-pegar-cotizacion" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: proformas.length ? 6 : 0 }}>
              <button onClick={() => proformaRef.current?.click()} disabled={subiendo}
                style={{ flex: 1, minWidth: 0, background: colors.bg,
                  border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "9px", color: colors.inkSoft,
                  fontSize: 12, cursor: "pointer", fontFamily: colors.font,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Upload size={13} /> {subiendo ? "NOVA la está leyendo…" : proformas.length ? "Subir otra cotización" : "Subir una cotización"}
              </button>
              {!seLeeAlCargar && <button className="subir-la-factura" onClick={() => facturaRef.current?.click()} disabled={subiendo || !!llego?.leyendo}
                title={vaDirectoAlControl ? "La compra ya se hizo: la factura entra directo al control de obra" : "Queda en la orden, marcada como la factura"}
                style={{ flex: 1, minWidth: 0, background: colors.bg,
                  border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "9px", color: colors.inkSoft,
                  fontSize: 12, cursor: "pointer", fontFamily: colors.font,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <FileText size={13} /> Subir la factura
              </button>}
              <button className="pegar-cotizacion" onClick={pegarCotizacion} disabled={subiendo}
                title="Sube como cotización la captura que tengas copiada"
                style={{ flexShrink: 0, background: colors.bg,
                  border: `1px dashed ${colors.border}`, borderRadius: 8, padding: "9px 14px", color: colors.inkSoft,
                  fontSize: 12, cursor: "pointer", fontFamily: colors.font,
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                <ClipboardPaste size={13} /> Pegar
              </button>
            </div>
          )}
          {puedeSubirPapeles && (
            <div className="como-pegar-cotizacion" style={{ fontSize: 10.5, color: colors.muted, marginTop: 4, lineHeight: 1.45 }}>
              {seEscuchaElPegado
                ? "También se puede pegar una captura o un documento copiado: con Cmd+V en cualquier parte de esta ventana, o con «Pegar»."
                : "«Pegar» sube como cotización la captura que tengas copiada."}
              {seLeeAlCargar ? " La factura se sube abajo, al cargarla al control."
                : vaDirectoAlControl ? " Si lo que llegó ya es la factura, subila como factura: entra directo al control de obra."
                : " Si ya es la factura, subila como factura: queda marcada, y entra al control cuando se compra."}
            </div>
          )}
          <input ref={proformaRef} type="file" style={{ display: "none" }}
            onChange={ev => { const archivo = ev.target.files?.[0]; ev.target.value = ""; recibirCotizacion(archivo); }} />
          <input ref={facturaRef} className="archivo-de-la-factura" type="file" accept="image/*,.pdf" style={{ display: "none" }}
            onChange={ev => { const archivo = ev.target.files?.[0]; ev.target.value = ""; recibirFactura(archivo); }} />
          {llego && (
            <div style={{ marginTop: 8 }}>
              <LlegoLaFactura datos={llego.datos}
                onDatos={datos => {
                  setLlego(l => (l ? { ...l, datos } : l));
                  // Otro total: lo repartido por renglones se lleva al nuevo.
                  if (deRenglones && String(datos.total) !== String(llego.datos?.total)) cambiarRenglones(itemsFactura, Number(datos.total) || 0);
                }}
                leyendo={llego.leyendo} aviso={llego.aviso} sri={llego.sri || null} enControl={loPagado?.documento || null} pagado={loPagado?.pagado || 0}
                aprobado={delVisto?.monto ?? null}
                ocupado={ocupado} onCargar={cargarLaFactura} onCancelar={cerrarLaQueLlego} mini={mini}>
                {!llego.leyendo && repartoALosRubros(llego.datos?.total)}
              </LlegoLaFactura>
            </div>
          )}
          {/* LAS QUE ESPERAN: elegidas antes de que el pedido tuviera proyecto
              y descripción. Se ven, se pueden sacar, y dicen cuándo suben. */}
          {enEspera.length > 0 && (
            <div className="cotizaciones-en-espera" style={{ marginTop: 6, background: colors.warningSoft, borderRadius: 8, padding: "8px 10px" }}>
              {enEspera.map((a, i) => (
                <div key={`${a.name}-${i}`} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: colors.ink, padding: "2px 0" }}>
                  <FileText size={13} color={colors.warning} style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
                  <button onClick={() => setEnEspera(l => l.filter((_, k) => k !== i))} title="Sacarla"
                    style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 0 }}>
                    <X size={13} />
                  </button>
                </div>
              ))}
              <div style={{ fontSize: 11, color: colors.warning, marginTop: 4, lineHeight: 1.45 }}>
                {enEspera.length === 1 ? "Elegida, todavía sin subir." : `${enEspera.length} elegidas, todavía sin subir.`}
                {" "}{!form.lead_id ? "Falta elegir el proyecto" : "Falta escribir qué hace falta"}
                {!form.lead_id && !form.descripcion?.trim() ? " y escribir qué hace falta" : ""}:
                {" "}{enEspera.length === 1 ? "se sube sola" : "se suben solas"} al guardar o al pedir el visto.
              </div>
            </div>
          )}
          {avisoPapel && <div style={{ fontSize: 11, color: colors.danger, marginTop: 4 }}>{avisoPapel}</div>}
          {volvio && <div className="volvio-sola" style={{ fontSize: 11.5, color: colors.success, fontWeight: 600, marginTop: 4, lineHeight: 1.45 }}>{volvio}</div>}

          {/* LOS ANEXOS, EN UN SOLO LUGAR (Hernán, 14/12/2026: «anexos también se
              repiten»): el plano o la foto, y para quién o para qué es lo que la
              factura no dice (28/11/2026). Se ven también en la factura del control. */}
          <div className="anexos-de-la-orden" style={{ marginTop: 10 }}>
            {viva ? (
              <AnexosDelGasto solicitudId={viva.id} facturaId={viva.factura_id || null} carpeta={`compra-${viva.id}`} currentUser={currentUser}
                titulo="ANEXOS" invita="Agregar un anexo: el plano, la foto, o para quién o para qué es" escribir={paraAnexar}
                sueltosEn={`task-compra-${viva.id}`} quitaSueltos={puedeSubirPapeles} onVer={verPapel} onArchivos={setAnexosConArchivo} />
            ) : puedeSubirPapeles && (
              <button type="button" className="anexos-cerrado" onClick={async () => { const x = await asegurarSolicitud(); if (x) setParaAnexar(true); }}
                style={{ background: "none", border: "none", padding: 0, color: colors.brand, fontSize: 11, cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 3 }}>
                <Paperclip size={11} /> Agregar un anexo: el plano, la foto, o para quién o para qué es
              </button>
            )}
          </div>
        </div>

        {/* Mientras se pide y se aprueba, el lugar de entrega y sus datos van
            después de los papeles; aprobada, están arriba. */}
        {!estaAutorizada(viva) && paraElProveedor}

        {/* YA ESTÁ PAGADA, O YA ESTÁ EN EL CONTROL, Y NO SE ENCONTRARON.
            El pedido figura pagado y el control no tiene su documento —o lo
            tiene, cargado desde la planilla, sin enganchar—. Mientras tanto la
            misma plata pesa dos veces: invertida por la factura y comprometida
            por el pedido. Se ofrece engancharla en vez de cargarla de nuevo. */}
        {editando && deObraYDeCompras && (viva.pagado_at || delControl.length > 0) && (
          <div className="falta-en-el-control" style={{ background: colors.warningSoft, borderRadius: colors.radiusMd, padding: 10, display: "grid", gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: colors.warning }}>
              {viva.pagado_at
                ? `Pagada${viva.pagado_monto ? ` · $${Number(viva.pagado_monto).toFixed(2)}` : ""}, y su documento no está enganchado en el control de obra`
                : "En el control hay un documento que puede ser el de este pedido"}
            </div>
            <div style={{ fontSize: 11, color: colors.inkSoft, lineHeight: 1.5 }}>
              Mientras no esté enganchado, el control sigue contando este pedido como comprometido
              {viva.pagado_at ? ", y el pago no figura contra ningún documento" : ""}.
            </div>
            {delControl.length > 0 ? (
              <>
                <div style={{ fontSize: 11, color: colors.ink, fontWeight: 600 }}>
                  ¿Ya se cargó desde la planilla? {delControl.length === 1 ? "Puede ser este:" : "Puede ser uno de estos:"}
                </div>
                {delControl.map(c => (
                  <div key={c.factura.id} className="candidata-del-control" style={{ display: "flex", alignItems: "center", gap: 8, background: "#fff", borderRadius: 8, padding: "6px 8px", flexWrap: "wrap" }}>
                    <div style={{ flex: 1, minWidth: 170, fontSize: 11.5, color: colors.ink, lineHeight: 1.4 }}>
                      <strong>{CLASES_DOC[c.factura.clase]?.label || "Documento"}{c.factura.numero_factura ? ` ${c.factura.numero_factura}` : ""}</strong>
                      {" · "}{c.factura.razon_social || "sin proveedor"}{" · "}<strong>${Number(c.factura.total).toFixed(2)}</strong>
                      <div style={{ fontSize: 10.5, color: colors.muted }}>
                        {c.factura.fecha ? new Date(`${String(c.factura.fecha).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short" }) : "sin fecha"}
                        {" · "}{c.pagado > 0 ? `pagado $${c.pagado.toFixed(2)} en el control` : "sin pagos en el control"}
                        {!c.mismoMonto ? " · el monto no es el del pedido" : ""}
                      </div>
                    </div>
                    {gestionaCompras && (
                      <Button variant="outline" size="sm" disabled={ocupado} onClick={() => esEsteDelControl(c.factura)}>
                        <Check size={12} /> Es este: engancharlo
                      </Button>
                    )}
                  </div>
                ))}
                <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>
                  Al engancharlo el pedido deja de contar como comprometido, el pago queda igual en los dos lados y pasa a «comprada». Si no es ninguno, cargala acá abajo.
                </div>
              </>
            ) : (
              <div style={{ fontSize: 11, color: colors.ink }}>
                En el control no hay ningún documento por ese monto ni de ese proveedor: cargala acá abajo.
              </div>
            )}
          </div>
        )}

        {/* LO APROBADO CONTRA LO PAGADO (Hernán, 3/12/2026: «coteja con el
            gasto hecho en Control… así queda atado también cuánto se debe al
            proveedor»). Lo pagado sale de los pagos del control cuando el
            documento ya está ahí. */}
        {(() => {
          // LOS ANTICIPOS, DE A UNO (Hernán, 8/12/2026): cuál espera el visto,
          // cuál falta pagar, y el botón para pedir otro.
          const anticipos = listaDeAnticipos && (
            <AnticiposDeLaOrden anticipos={susAnticipos} base={delVisto?.monto ?? null} dentro={seVeLaPlata}
              puedePedir={(susAnticipos.hay || primerAnticipo) && estado !== "anulada" && (apruebo || esMia || gestionaCompras)
                && !(susAnticipos.despues != null && susAnticipos.despues <= 0.005)}
              apruebo={apruebo} ocupado={ocupado} onPedir={pedirOtroAnticipo} onResolver={resolverElAnticipo} mini={mini}
              conFactura={!!facturaDeLaOrden} cambiar={puedeEditarAnticipo ? campoDelAnticipo : null}
              puedeAlcance={puedeAlcance} onAlcance={pedirElAlcance} />
          );
          if (!seVeLaPlata) return anticipos || null;
          return (
            <div className="plata-de-la-compra" style={{ border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 11px", display: "grid", gap: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>LA PLATA DE ESTA COMPRA</div>
              {laPlata.filas.map(f => (
                <div key={f.k} className={`plata-${f.k}`} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 12.5,
                  color: colors.ink, fontWeight: f.k === "debe" ? 700 : 400 }}>
                  <span>{f.etiqueta}{f.nota ? <span style={{ color: colors.muted, fontSize: 10.5, fontWeight: 400 }}> · {f.nota}</span> : null}</span>
                  <span style={{ whiteSpace: "nowrap" }}>{f.texto ?? enPlata(f.valor)}</span>
                </div>
              ))}
              {laPlata.avisos.map(a => (
                <div key={a} className="aviso-de-la-plata" style={{ fontSize: 11.5, color: colors.warning, lineHeight: 1.45, marginTop: 2 }}>{a}</div>
              ))}
              {/* LA CUENTA CONTRA LA COTIZACIÓN (Hernán, 16/12/2026, orden de
                  Boyacá: «el resumen está mal: lo está atando a la cotización, no
                  ata el pago contra la factura»). Mientras la factura subida no
                  entra al control, lo que el control tiene es la cotización:
                  se dice, y cómo se arregla. */}
              {documentosDeLaCompra.some(facturaSinCargar) && (
                <div className="plata-contra-la-cotizacion" style={{ fontSize: 11.5, color: colors.warning, lineHeight: 1.45, marginTop: 2 }}>
                  Esta cuenta todavía va contra la cotización
                  {loPagado?.documento?.total > 0 ? ` (${enPlata(loPagado.documento.total)})` : ""}: la factura que se subió
                  no está en el control de obra. Tocá «cargarla al control» en su fila y la cuenta pasa a ser lo pagado contra la factura.
                </div>
              )}
              {anticipos}
            </div>
          );
        })()}

        {/* LA FACTURA DE LA ORDEN YA ESTÁ EN EL CONTROL: lo que falta se
            autoriza como un pago de esa factura (Hernán, 10/12/2026). Es el
            mismo que se ve en Proveedores; no es otra orden ni otra TR. */}
        {conPagoDeLaFactura && pagoDeLaFactura && !pagoDeLaFactura.sinTabla && (() => {
          const { factura, filas, pagos } = pagoDeLaFactura;
          const pagadoYa = Math.round(pagos.reduce((t, p) => t + (Number(p.monto) || 0), 0) * 100) / 100;
          const { saldo, aOficina, estado: enQue } = estadoDe(factura, pagadoYa);
          const enOficina = enQue === "a_oficina";
          const res = autorizadosDeLaFactura({ filas, pagos, enOficina });
          if (!res.lista.length && !(pedirPagoDeLaFactura && saldo > 0.005)) return null;
          return (
            <div className="pago-de-la-factura" style={{ border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "9px 11px", display: "grid", gap: 4 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 }}>PAGOS DE LA FACTURA</div>
              <div style={{ fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 }}>
                La factura ya está en el control: pagado {enPlata(pagadoYa)} de {enPlata(factura.total)}
                {saldo > 0.005 ? <>, faltan <strong style={{ color: colors.ink }}>{enPlata(saldo)}</strong></> : enOficina ? `, y ${enPlata(aOficina)} pasaron a Oficina, a «Cuentas por pagar»` : ", está pagada entera"}.
                {" "}{enOficina ? "" : pedirPagoDeLaFactura ? "Un anticipo de lo que falta se autoriza acá, y se ve también en Proveedores." : "Lo autorizado se ve también en Proveedores."}
              </div>
              <PagosAutorizados res={res} saldo={saldo} apruebo={apruebo}
                puedePedir={pedirPagoDeLaFactura && (apruebo || esMia || gestionaCompras) && saldo > 0.005} ocupado={ocupado}
                onPedir={autorizarPagoDeLaFactura} onResolver={resolverPagoDeLaFactura} />
            </div>
          );
        })()}

        {/* Lo que compras necesita completar cuando concreta. */}
        {editando && gestionaCompras && (estado === "aprobada" || sinControl) && (
          <div className="cargar-al-control" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: 10, display: "grid", gap: 8 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: colors.ink }}>
              {viva.lead_id ? "Pagar y cargar al control de obra" : "La compra"}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 8 }}>
              <CampoProveedor valor={compra.proveedor} onChange={v => setCompra(c => ({ ...c, proveedor: v }))}
                ruc={compra.ruc} onRuc={v => setCompra(c => ({ ...c, ruc: v }))}
                placeholder="¿A quién se le compró?" estilo={mini} />
              <input value={compra.ruc} onChange={ev => setCompra(c => ({ ...c, ruc: ev.target.value }))}
                placeholder="RUC" style={mini} />
            </div>
            {/* QUE NOVA LEA EL DOCUMENTO, acá también.
                Hasta ahora NOVA leía el papel UNA sola vez en toda la vida de
                una compra —la cotización, para aprobarla— y después, cuando
                llega la factura de verdad, alguien tecleaba proveedor, RUC,
                número y total. Justo los datos que más cuesta tipear y donde
                más caro sale equivocarse: un número de factura mal copiado es
                una factura que nadie vuelve a encontrar.

                Llena los campos y no guarda nada: lo que leyó se ve, se
                corrige y recién después se guarda. */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap",
              background: colors.brandSoft, borderRadius: 8, padding: "8px 10px" }}>
              <Sparkles size={14} color={colors.brand} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: 11.5, color: colors.brand, flex: 1, minWidth: 170 }}>
                {leyendoDoc ? "NOVA está leyendo el documento…"
                  : "Subí la factura, nota de venta o recibo y NOVA llena los datos."}
              </span>
              {/* EL DEL PEDIDO. La cotización que se aprobó muchas veces ES
                  la factura: se lee esa, sin volver a subirla. */}
              {sugerido?.papel?.storage_path && (
                <Button variant="outline" size="sm" disabled={leyendoDoc} onClick={leerElDelPedido}
                  title={`Leer ${sugerido.papel.nombre || "el documento del pedido"}`}>
                  <FileText size={12} /> Leer el del pedido
                </Button>
              )}
              <Button variant="primary" size="sm" disabled={leyendoDoc}
                onClick={() => docRef.current?.click()}>
                <Upload size={12} /> {leyendoDoc ? "Leyendo…" : sugerido?.papel?.storage_path ? "Subir otro" : "Leer con NOVA"}
              </Button>
              <input ref={docRef} type="file" accept="image/*,.pdf" style={{ display: "none" }}
                onChange={async ev => {
                  const archivo = ev.target.files?.[0]; ev.target.value = "";
                  if (archivo) await leerElDocumento(archivo);
                }} />
            </div>
            {avisoDoc && <div style={{ fontSize: 11, color: colors.warning }}>{avisoDoc}</div>}
            {compra.sri && <LoQueDijoElSri respuesta={compra.sri} />}

            <div className="documento-de-la-compra" style={{ display: "grid", gridTemplateColumns: "110px 1fr 130px 120px", gap: 8 }}>
              <select value={compra.clase} onChange={ev => setCompra(c => ({ ...c, clase: ev.target.value }))} style={mini}>
                {Object.entries(CLASES_DOC).map(([id, x]) => <option key={id} value={id}>{x.label}</option>)}
              </select>
              <input value={compra.numero} onChange={ev => setCompra(c => ({ ...c, numero: ev.target.value }))}
                placeholder="N° del documento" style={mini} />
              <input type="date" value={compra.fecha} onChange={ev => setCompra(c => ({ ...c, fecha: ev.target.value }))} style={mini} />
              <input type="number" step="0.01" value={compra.monto} onChange={ev => setCompra(c => ({ ...c, monto: ev.target.value }))}
                placeholder="Total" style={mini} />
            </div>

            {claseQueEntra !== compra.clase && (
              <div className="entra-como-anticipo" style={{ fontSize: 11, color: colors.inkSoft, lineHeight: 1.45 }}>
                Entra al control como <strong>anticipo a proveedor</strong>: es el anticipo aprobado y todavía falta la factura.
                Cuando llegue, se sube en esta orden como factura. Si esto ya es la factura, escribí su número.
              </div>
            )}
            {/* SIN NÚMERO NO ES LA FACTURA (Hernán, 16/12/2026): es la proforma que se
                paga antes de tenerla. Cuenta como gasto, y la que llegue la reemplaza. */}
            {claseQueEntra === "factura" && !String(compra.numero || "").trim() && (
              <div className="entra-como-proforma" style={{ fontSize: 11, color: colors.inkSoft, lineHeight: 1.45 }}>
                Sin número de factura, entra al control como <strong>proforma pagada</strong>: cuenta como gasto del proyecto y queda
                pendiente de factura. Cuando llegue, subila en esta orden con «Subir la factura» y reemplaza a la proforma.
                Si esto ya es la factura, escribí su número.
              </div>
            )}

            {/* Los renglones y el reparto: acá, o en la factura que llegó si está abierta. */}
            {!llego && repartoALosRubros(compra.monto)}

            {/* El total descuenta el rubro; lo que se paga ahora es otra cosa.
                Una factura con 40% de anticipo ya se debe entera —el material
                está en obra y el rubro se consumió—; lo que falta pagar es un
                problema de caja y vive en Proveedores. */}
            <CuantoSePaga total={compra.monto} valor={compra.pagaAhora} onValor={v => setCompra(c => ({ ...c, pagaAhora: v }))} anticipo={anticipoGuardado}
              forma={compra.forma} formas={FORMAS_PAGO} onForma={v => setCompra(c => ({ ...c, forma: v }))} lbl={lbl} mini={mini} />
            {/* EL COMPROBANTE, ACÁ. Se sube con la carga: así no existe el
                camino de «pagué y subí la transferencia» sin que el documento
                entre al control. */}
            {viva.lead_id && (
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <Button variant="outline" size="sm" onClick={() => comprobanteRef.current?.click()}>
                  <Upload size={12} /> {comprobante ? "Cambiar el comprobante" : "Adjuntar el comprobante de pago"}
                </Button>
                <span className="comprobante-elegido" style={{ fontSize: 11, color: comprobante ? colors.ink : colors.muted, flex: 1, minWidth: 150, lineHeight: 1.45, overflowWrap: "anywhere" }}>
                  {comprobante ? comprobante.name : "La transferencia o el cheque. Opcional: se puede subir después."}
                  {transferencia.correo ? ` FOREMAN se lo manda a ${transferencia.correo}.` : ""}
                </span>
                {comprobante && (
                  <button onClick={() => setComprobante(null)} title="Quitarlo"
                    style={{ background: "none", border: "none", color: colors.muted, cursor: "pointer", display: "flex", padding: 0 }}><X size={13} /></button>
                )}
                <input ref={comprobanteRef} className="comprobante-de-la-carga" type="file" accept="image/*,.pdf" style={{ display: "none" }}
                  onChange={ev => { const a = ev.target.files?.[0]; ev.target.value = ""; if (a) setComprobante(a); }} />
              </div>
            )}
            {viva.lead_id ? (
              <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.5 }}>
                Al guardar, el <strong>total</strong> entra al control de obra contra
                {reparto.length ? " los rubros del reparto" : viva.obra_rubro_id ? " su rubro" : viva.obra_actividad_id ? " su agrupación"
                  : viva.orden_cambio_linea_id ? " su orden de cambio por aprobar (aparte, en ámbar, hasta que se apruebe)" : " la obra (falta elegirle la agrupación)"} y
                deja de contar como comprometido. Lo que quede sin pagar aparece en Proveedores
                {avisaAlPagar ? <>, y <span className="le-avisa-a-quien-paga">a {nombreDeCompras} le llega el aviso para pagar <strong>{enPlata(faltaAlCargar)}</strong></span></> : null}.
              </div>
            ) : (
              <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.5 }}>
                Es un gasto de oficina: no entra al control de ninguna obra.
              </div>
            )}
          </div>
        )}

        {/* El pago. No mueve el estado: se paga por adelantado, contra entrega
            o a treinta días, y en los tres casos la compra sigue su camino. */}
        {/* UNA COMPRA DE OBRA NO SE PAGA SUELTA. Mientras su documento no esté
            en el control no hay contra qué registrar el pago: «se pagó» solo
            marcaba el pedido, y el control se quedaba sin la factura y sin el
            pago. El pago va con la carga, arriba. Con el documento ya en el
            control —o en un gasto de oficina—, esto registra un abono. */}
        {editando && (gestionaCompras || apruebo) && estado !== "borrador" && estado !== "pendiente_aprobacion" && pagoSuelto
          && (estado !== "anulada" || viva.pagado_at) && (
          // YA HUBO UN PAGO Y FALTA OTRO: el segundo anticipo, el saldo. Antes,
          // con un pago hecho, acá ya no se podía registrar ninguno más.
          viva.pagado_at && !faltaOtroPago ? (
            <div style={{ fontSize: 11.5, color: colors.success, background: colors.bg, borderRadius: 8, padding: "8px 10px" }}>
              Pagado el {new Date(viva.pagado_at).toLocaleDateString("es-EC", { day: "numeric", month: "long" })}
              {viva.pagado_monto ? ` · $${Number(viva.pagado_monto).toFixed(2)}` : ""}
              {viva.pagado_nombre ? ` · ${viva.pagado_nombre}` : ""}
            </div>
          ) : viva.pagado_at ? (
            <div className="otro-pago" style={{ display: "grid", gap: 6 }}>
              <div style={{ fontSize: 11.5, color: colors.ink, lineHeight: 1.45 }}>
                {porPagarHoy
                  ? <>Falta pagar el <strong>{esAbono(porPagarHoy, !!facturaDeLaOrden) ? "abono" : "anticipo"} N° {porPagarHoy.numero}: {enPlata(porPagarHoy.monto)}</strong>.</>
                  : susAnticipos?.alcances?.porPagar > 0.005
                    ? <>Falta pagar el <strong>alcance: {enPlata(Math.min(susAnticipos.alcances.porPagar, faltaPagarDelDocumento))}</strong>.</>
                    : <>Del documento faltan pagar <strong>{enPlata(faltaPagarDelDocumento)}</strong>.</>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
                <input type="number" step="0.01" value={pago.monto} onChange={ev => setPago({ monto: ev.target.value })}
                  placeholder={porPagarHoy ? `Cuánto se paga ahora (en blanco: ${enPlata(porPagarHoy.monto)})` : "Cuánto se paga ahora (en blanco: lo que falta)"} style={mini} />
                <Button variant="outline" onClick={marcarPagada} disabled={ocupado}><Banknote size={13} /> Se pagó</Button>
              </div>
              {susAnticipos?.hay && estado !== "recibida" && Number(pago.monto) > susAnticipos.faltaPagar + 0.005 && (
                <div className="paga-mas-que-lo-aprobado" style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45 }}>
                  Es más de lo que tiene el visto{susAnticipos.faltaPagar > 0.005 ? ` (${enPlata(susAnticipos.faltaPagar)})` : ""}. Para pagar más, pedí otro anticipo.
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
              <input type="number" step="0.01" value={pago.monto} onChange={ev => setPago({ monto: ev.target.value })}
                placeholder={viva.factura_id ? "Cuánto se paga ahora (en blanco: lo que falta del documento)"
                  : viva.monto ? `Cuánto se pagó (por defecto $${Number(viva.monto).toFixed(2)})` : "Cuánto se pagó"} style={mini} />
              <Button variant="outline" onClick={marcarPagada} disabled={ocupado}><Banknote size={13} /> Se pagó</Button>
            </div>
          )
        )}

        {/* EL COMPROBANTE DEL PAGO.
            Lo sube quien paga y lo usa quien pidió: con la transferencia en la
            mano se le reclama al proveedor —"ya está pagado, mandá el
            material"— sin tener que pedírsela a la oficina y esperar. Es el
            papel que más circula por WhatsApp en una obra, y el que nunca
            queda guardado en ningún lado.

            Va aparte del "Se pagó" a propósito: muchas veces se marca el pago
            el día que se hace y el comprobante llega después. */}
        {editando && (gestionaCompras || apruebo || esMia) && estado !== "borrador" && estado !== "anulada" && pagoSuelto && (
          <div className="subir-el-comprobante" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {/* SUBIR EL COMPROBANTE ES EL ACTO DE PAGAR: nadie sube una
                transferencia que no hizo, y pedirle además que marque «Se pagó»
                es que una de las dos se olvide. Se registra por lo escrito al
                lado o, en blanco, por lo que falta.

                Con un pago ya hecho y otro por hacer, el papel puede ser de
                cualquiera de los dos: se elige con el botón, no se adivina. */}
            {(!viva.pagado_at || (faltaOtroPago && registraPagos)) && (
              <Button className="pagar-con-comprobante" variant="outline" size="sm" disabled={subiendoPago || ocupado}
                onClick={() => { deUnPagoHecho.current = false; pagoRef.current?.click(); }}>
                <Upload size={12} /> {subiendoPago ? "Subiendo…" : faltaOtroPago ? "Se pagó: subir su comprobante" : "Subir comprobante de pago"}
              </Button>
            )}
            {viva.pagado_at && (
              <Button className="comprobante-de-uno-hecho" variant="outline" size="sm" disabled={subiendoPago || ocupado}
                onClick={() => { deUnPagoHecho.current = true; pagoRef.current?.click(); }}>
                <Upload size={12} /> {subiendoPago ? "Subiendo…" : faltaOtroPago ? "Comprobante de un pago ya registrado" : "Subir comprobante de pago"}
              </Button>
            )}
            <span style={{ fontSize: 11, color: colors.muted, flex: 1, minWidth: 190, lineHeight: 1.45 }}>
              {registraPagos && transferencia.correo
                ? `La transferencia o el cheque. FOREMAN se lo manda a ${transferencia.correo}, y lo ve quien pidió la compra.`
                : "La transferencia o el cheque. Queda visible para quien pidió la compra, que es el que le reclama al proveedor."}
            </span>
            <input ref={pagoRef} className="archivo-del-comprobante" type="file" accept="image/*,.pdf" style={{ display: "none" }}
              onChange={async ev => {
                const archivo = ev.target.files?.[0]; ev.target.value = "";
                if (!archivo) return;
                setSubiendoPago(true); setError(""); setAvisoAlProveedor(null);
                try {
                  const r = deUnPagoHecho.current
                    ? await subirElComprobante(archivo, montoDelQueLlegaDespues({ historial, pagadoMonto: viva.pagado_monto }))
                    : await registrarElPago(archivo, "Registrado al subir el comprobante");
                  if (r.error) setError(r.error);
                } catch (ex) { setError(ex.message); } finally { setSubiendoPago(false); }
                onCambio?.();
              }} />
          </div>
        )}
        {/* COMPRADA Y SIN PAGAR: ¿quién lo tiene pendiente? Si nadie, se le avisa desde acá. */}
        {faltaAvisar && (
          <div className="aviso-a-quien-paga" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Button className="avisar-que-pague" size="sm" disabled={ocupado} onClick={avisarQuePague}>
              <Send size={12} /> Avisarle a {nombreDeCompras} que pague {enPlata(porPagarAhora)}
            </Button>
            <span style={{ fontSize: 11, color: colors.warning, flex: 1, minWidth: 180, lineHeight: 1.45 }}>Este pago no le quedó pendiente a nadie.</span>
          </div>
        )}
        {avisosDePago?.length > 0 && porPagarAhora > 0.005 && apruebo && (
          <div className="ya-tiene-el-aviso" style={{ fontSize: 11.5, color: colors.success }}>
            {users.find(u => String(u.id) === String(avisosDePago[0].assignee_id))?.name || "Compras"} tiene pendiente este pago desde el {new Date(avisosDePago[0].created_at).toLocaleDateString("es-EC", { day: "numeric", month: "short" })}.
          </div>
        )}
        {/* Al lado del botón: es donde está mirando quien acaba de pagar. */}
        {avisoAlProveedor && (
          <div className="aviso-al-proveedor" role="status" style={{ fontSize: 12, lineHeight: 1.45, borderRadius: 8, padding: "8px 10px", overflowWrap: "anywhere",
            color: { bien: colors.success, mal: colors.danger }[avisoAlProveedor.tono] || colors.warning,
            background: avisoAlProveedor.tono === "ojo" ? colors.warningSoft : colors.bg }}>
            {avisoAlProveedor.texto}
          </div>
        )}

        {false && (
          viva.pagado_at ? <span /> : (
            <div>
            </div>
          )
        )}

        {/* Bodega: desde que se compró hasta que se recibe. Es el único
            momento en que alguien tiene el material delante. */}
        {editando && vaABodega(viva) && (estado === "comprada" || estado === "recibida") && (
          <div>
            <label style={lbl}>INGRESO A BODEGA</label>
            <PanelBodega solicitud={viva} rubros={rubros} currentUser={currentUser}
              onCambio={async () => { setViva(v => ({ ...v, bodega_at: new Date().toISOString() })); onCambio?.(); }} />
          </div>
        )}

        {/* Un comentario acompaña cada paso; al devolver, es obligatorio. */}
        {/* También en una recibida: «aún no me llega la factura» se dice acá
            (Hernán, 28/11/2026). Una anulada ya no tiene a quién avisar. */}
        {/* Quien da el visto lo decide acá, al lado de los botones. */}
        {modoVisto && !(yaTieneVisto && susAnticipos) && campoDelAnticipo}

        {editando && estado !== "anulada" && (
          <div>
            <label style={lbl}>COMENTARIO</label>
            <textarea value={comentario} onChange={ev => setComentario(ev.target.value)} rows={2}
              placeholder={estado === "pendiente_aprobacion" ? "Para comentar sin devolverla, o para decir qué falta si la devolvés"
                : estado === "aprobada" && gestionaCompras ? "Para devolverla, escribí acá qué falta"
                : "Opcional"}
              style={{ ...mini, resize: "vertical" }} />
            {/* PREGUNTAR SIN APROBAR NI DEVOLVER.
                Entre las dos faltaba el caso más común: la compra no está para
                aprobar, pero tampoco hay por qué devolvérsela a nadie —falta un
                dato que lo tiene un tercero, hay que confirmar una medida—. Sin
                esto las salidas eran aprobar algo incompleto o devolverlo como
                si quien lo pidió se hubiera equivocado.
                No mueve nada: la solicitud se queda donde está y en el tablero
                de la misma persona. Lo que cambia es que los demás se enteran
                hoy, y no cuando alguien abra la solicitud. */}
            {/* SIEMPRE A LA VISTA (Hernán, 26/11/2026: «¿es posible solo
                comentar algo de la compra y no necesariamente devolver?»).
                Aparecía recién al escribir, y quien tenía el visto veía dos
                botones —Aprobar y Devolver—: un comentario salió como una
                devolución. */}
            {/* UNO SOLO A LA VISTA. Quien da el visto tiene «Solo comentar»
                abajo, junto a Aprobar y Devolver: con este además eran dos
                botones para lo mismo, uno arriba del otro. */}
            {!puedoDecidir && (
              <div className="comentar-sin-mover" style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 6, flexWrap: "wrap" }}>
                <Button variant="outline" size="sm" disabled={ocupado || !comentario.trim()} onClick={comentar}>
                  <MessageSquare size={12} /> Comentar y avisar
                </Button>
                <span style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.4, flex: 1, minWidth: 180 }}>
                  Queda en el historial y les llega a los de esta compra. No la aprueba ni la devuelve:
                  sigue donde está.
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ANULAR: el motivo, y qué va a pasar, antes del segundo toque. */}
      {anulando && puedeAnularla && (() => {
        const traba = trabaParaAnular(viva);
        const aviso = avisoAlAnular(viva);
        return (
          <div className="anular-la-orden" style={{ marginTop: 12, padding: "10px 12px", borderRadius: 8,
            background: colors.dangerSoft, border: "1px solid #F3C6C6" }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: colors.danger, marginBottom: 6 }}>Anular la orden {numeroDeCompra(viva)}</div>
            {traba ? (
              <div className="no-se-puede-anular" style={{ fontSize: 12, color: colors.ink, lineHeight: 1.45 }}>{traba}</div>
            ) : (
              <>
                <label style={lbl}>¿POR QUÉ SE ANULA?</label>
                <textarea className="motivo-de-la-anulacion" value={motivoDeAnular} onChange={ev => setMotivoDeAnular(ev.target.value)} rows={2}
                  placeholder="Por ejemplo: ya no hace falta, se pidió dos veces, se compra con otra orden"
                  style={{ ...mini, resize: "vertical" }} />
                <div style={{ fontSize: 11, color: colors.inkSoft, lineHeight: 1.45, margin: "6px 0 0" }}>
                  No se borra: queda en «Anuladas» con sus papeles y su historial, y deja de contar en todas las sumas.
                  Se puede reactivar: vuelve a esperar el visto.
                </div>
                {aviso && <div className="aviso-al-anular" style={{ fontSize: 11.5, color: colors.danger, fontWeight: 600, lineHeight: 1.45, marginTop: 6 }}>{aviso}</div>}
              </>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 9, flexWrap: "wrap" }}>
              {!traba && (
                <Button className="confirmar-la-anulacion" variant="danger" onClick={anular} disabled={ocupado || !motivoDeAnular.trim()}>
                  <Ban size={13} /> Anular la orden
                </Button>
              )}
              <Button className="no-anular" variant="outline" onClick={() => { setAnulando(false); setMotivoDeAnular(""); setError(""); }} disabled={ocupado}>
                {traba ? "Entendido" : "No anular"}
              </Button>
            </div>
          </div>
        );
      })()}

      {error && <div style={{ color: colors.danger, fontSize: 12, marginTop: 10 }}>{error}</div>}

      {/* Solo el botón que le toca a quien está mirando. */}
      {/* EL PIE, EN TRES RENGLONES QUE NO CAMBIAN DE LUGAR (Hernán, 3/12/2026:
          «como ha habido muchos cambios hay desorden de botones, confuso»).
          Eran hasta siete botones en una sola fila que se partía donde caía:
          los del paso, «Guardar», «Cerrar» en el medio y, flotando a la
          derecha, anular y borrar. Ahora:
            1 · LO QUE SIGUE: lo que mueve la orden —pedir el visto, aprobar,
                devolver, comprar, recibir, reactivar—, con el principal primero.
            2 · GUARDAR Y CERRAR, siempre en el mismo lugar: guardar a la
                izquierda y cerrar a la derecha.
            3 · SACAR LA ORDEN: anular y borrar, aparte y en chico.
          No se quitó ninguna función: cambió dónde está cada botón. En el
          teléfono los del paso ocupan el ancho entero (tokens.css). */}
      <div className="pie-de-la-orden">
      <div className="pie-del-paso">
        {(!editando || estado === "borrador" || estado === "requiere_info") && esMia && (
          <Button variant="primary" onClick={guardarYMandar} disabled={ocupado || subiendo}
            title={subiendo ? "Esperá a que termine de subir la cotización" : ""}>
            <Send size={13} /> {subiendo ? "Subiendo la cotización…" : estado === "requiere_info" ? "Reenviar" : "Pedir el visto"}
          </Button>
        )}
        {/* El admin terminó de corregirla: le llega al Director el pedido de visto. */}
        {laMandaAlVisto && (
          <Button className="mandarla-al-visto" variant="primary" onClick={mandarlaAlVisto} disabled={ocupado || subiendo}
            title={subiendo ? "Esperá a que termine de subir el papel" : "Se guarda lo corregido y le llega al Director para que la apruebe"}>
            <Send size={13} /> {subiendo ? "Subiendo el papel…" : "Listo: mandarla a aprobar"}
          </Button>
        )}

        {/* Nadie da el visto a su propio pedido, ni con el permiso puesto: eso
            lo sube un escalón, al Director. Pedir y aprobar en el mismo clic
            vacía de sentido al paso de la aprobación. */}
        {editando && estado === "pendiente_aprobacion" && apruebo && (!esMia || currentUser?.role === "owner") && (
          <>
            <Button className="aprobar-compra" variant="primary" onClick={aprobar} disabled={ocupado}>
              <Check size={13} /> {cuenta?.parcial ? `${cuenta.no.length ? "Aprobar lo marcado" : "Aprobar"}${cuenta.total > 0 ? ` · ${plata(cuenta.total)}` : ""}` : "Aprobar"}
            </Button>
            <Button variant="outline" onClick={devolver} disabled={ocupado}><X size={13} /> Devolver</Button>
            {/* Ni aprobar ni devolver: decir algo y que siga donde está. */}
            <Button className="solo-comentar" variant="outline" onClick={comentar} disabled={ocupado}
              title="Queda en el historial y les llega a los de esta compra. No la aprueba ni la devuelve.">
              <MessageSquare size={13} /> Solo comentar
            </Button>
            <span className="pie-nota">
              «Solo comentar» deja lo escrito en el historial y les avisa a los de esta compra: no la aprueba ni la devuelve.
            </span>
          </>
        )}
        {editando && estado === "pendiente_aprobacion" && apruebo && esMia && currentUser?.role !== "owner" && (
          <span style={{ fontSize: 11.5, color: colors.muted, alignSelf: "center" }}>
            Lo pediste vos: el visto lo da el Director.
          </span>
        )}

        {/* COMPRAS TAMBIÉN PUEDE DEVOLVER MIENTRAS ESPERA EL VISTO.
            Quien gestiona las compras ve pasar el pedido antes que nadie y es
            quien primero nota que está mal: el proveedor no es, falta la
            medida, ya se compró la semana pasada. Hasta ahora no podía hacer
            nada hasta que lo aprobaran —tenía que pedirle al Director que lo
            devolviera, o esperar a que le dieran el visto a algo que ya sabía
            que estaba mal para recién ahí devolverlo—.
            Devolver no es aprobar: es mandarlo a corregir. Lo primero sigue
            siendo de quien tiene el visto; lo segundo, de quien lleva el
            circuito. */}
        {editando && estado === "pendiente_aprobacion" && gestionaCompras && !apruebo && (
          <Button variant="outline" onClick={devolver} disabled={ocupado}>
            <X size={13} /> Devolver a quien la pidió
          </Button>
        )}

        {/* UNA DEVUELTA SE PUEDE REACTIVAR: se devolvió por error, o ya tiene
            lo que se pidió y nadie la reenvió. Los administradores. */}
        {reactiva && (
          <Button className="reactivar-devuelta" variant="primary" onClick={reactivar} disabled={ocupado}
            title="Vuelve a esperar el visto, sin que quien la pidió tenga que reenviarla">
            <RotateCcw size={13} /> Reactivar: vuelve a esperar el visto
          </Button>
        )}

        {/* UNA ANULADA SE REACTIVA: vuelve a esperar el visto. Quien la pidió,
            compras y gerencia. */}
        {reactivaAnulada && (
          <Button className="reactivar-anulada" variant="primary" onClick={reactivarAnulada} disabled={ocupado}
            title="Deja de estar anulada y vuelve a «Por aprobar»">
            <RotateCcw size={13} /> Reactivar: vuelve a esperar el visto
          </Button>
        )}

        {/* Mientras espera el visto no se mueve: solo se abre para escribirla. */}
        {abreParaEditar && (
          <Button className="abrir-para-editar" variant="outline" onClick={() => setAbiertaParaEditar(true)} disabled={ocupado}
            title="Se abre para corregir lo que se pidió, el papel, el monto y el anticipo">
            <RotateCcw size={13} /> Editar la orden
          </Button>
        )}
        {laAbriParaEditar && (
          <span className="pie-nota corrigiendo-la-orden">
            {laMandaAlVisto
              ? "Corregí lo que haga falta y tocá «Listo: mandarla a aprobar»: le llega al Director con lo nuevo."
              : "Corregí lo que haga falta y aprobala de nuevo: compras la recibe con lo nuevo."}
          </span>
        )}

        {editando && estado === "aprobada" && gestionaCompras && (
          <Button variant="primary" onClick={marcarComprada} disabled={ocupado}>
            <ShoppingCart size={13} /> {!viva.lead_id ? "Ya la compré" : Number(compra.pagaAhora) > 0 ? "Pagar y cargar al control" : "Cargar al control"}
          </Button>
        )}
        {/* EDITARLA: el Director o el admin la reabren y vuelve a «Por
            aprobar», con la ventana abierta para corregirla (editarAprobada.js). */}
        {puedeEditarla && (
          <Button className="editar-la-orden" variant="outline" onClick={editarla} disabled={ocupado || subiendo}
            title="Vuelve a «Por aprobar» y se abre para corregir lo que se pidió, el papel, el monto y el anticipo">
            <RotateCcw size={13} /> Editar la orden
          </Button>
        )}
        {editando && estado === "aprobada" && gestionaCompras && (
          <>
            {/* Compras también puede frenar: una proforma vencida o un precio
                que cambió no se arreglan comprando igual. */}
            <Button className="devolver-la-aprobada" variant="outline" onClick={() => devolverCompras("pide")} disabled={ocupado}
              title="Vuelve a quien la pidió con lo que escribiste en el comentario">
              <X size={13} /> Devolver a quien la pidió
            </Button>
            <Button variant="outline" onClick={() => devolverCompras("visto")} disabled={ocupado}>
              <RotateCcw size={13} /> Cambió el precio: nuevo visto
            </Button>
          </>
        )}

        {/* Comprada o recibida, y nunca entró al control: se carga ahora. */}
        {editando && estado !== "aprobada" && sinControl && gestionaCompras && (
          <Button variant="primary" onClick={marcarComprada} disabled={ocupado}>
            <ShoppingCart size={13} /> {Number(compra.pagaAhora) > 0 ? "Pagar y cargar al control" : "Cargar al control"}
          </Button>
        )}

        {editando && estado === "comprada" && esMia && (
          <Button variant="primary" onClick={marcarRecibida} disabled={ocupado}><PackageCheck size={13} /> La recibí</Button>
        )}

        {/* Por qué no está «Editar la orden»: ya tiene plata o ya se compró. */}
        {noSeEdita && (
          <span className="pie-nota no-se-edita">{noSeEdita}</span>
        )}

      </div>

      {/* 2 · GUARDAR Y CERRAR. Guardar sin mandar, en cualquier paso donde se
          pueda corregir: así volver a abrir un pedido para arreglar la
          cantidad o el rubro no obliga a hacerlo pasar otra vez por la
          aprobación. */}
      <div className="pie-guardar-y-cerrar">
        {puedeEditar && !modoVisto && (
          <Button className="guardar-la-orden" variant="outline" onClick={soloGuardar} disabled={ocupado || subiendo}>Guardar</Button>
        )}
        <Button className="cerrar-la-orden" variant="outline" onClick={cerrarGuardando}>Cerrar</Button>
      </div>

      {/* 3 · SACAR LA ORDEN: anular y borrar, lejos de los botones del paso. */}
      {((puedeAnularla && !anulando) || puedeBorrar) && (
      <div className="pie-sacar-la-orden">
        {puedeAnularla && !anulando && (
          <button className="anular-orden" disabled={ocupado}
            onClick={() => { setError(""); setAnulando(true); }}>
            Anular la orden
          </button>
        )}

        {puedeBorrar && (
          <button className="borrar-el-pedido" disabled={ocupado}
            onClick={() => hacer(async () => {
              if (!window.confirm(`¿Borrar "${viva.descripcion}"?\n\nSe van también sus cotizaciones y su historial. Esto no se deshace.`)) return { cerrar: false };
              const err = await borrarSolicitud(viva);
              return err ? { error: err } : {};
            })}>
            Borrar el pedido
          </button>
        )}
      </div>
      )}
      </div>

      {/* Qué pasó con esto, en orden: quién pidió, quién aprobó, quién compró. */}
      {historial.length > 0 && (
        <div style={{ marginTop: 16, borderTop: `1px solid ${colors.neutralSoft}`, paddingTop: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.5, marginBottom: 6 }}>HISTORIAL</div>
          {/* De las elecciones de cotización seguidas, solo la final. */}
          {soloLaEleccionFinal(historial).map(h => (
            <div key={h.id} className="paso-del-historial" style={{ display: "flex", gap: 8, padding: "4px 0", fontSize: 12, color: colors.inkSoft }}>
              <Clock size={11} style={{ marginTop: 3, flexShrink: 0, color: colors.muted }} />
              <div>
                <strong style={{ color: ESTADOS[h.estado_nuevo]?.color || colors.ink }}>{ESTADOS[h.estado_nuevo]?.label || h.estado_nuevo}</strong>
                {" · "}{h.usuario_nombre || "—"}
                <span style={{ color: colors.muted }}> · {new Date(h.created_at).toLocaleString("es-EC", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                {h.comentario && <div style={{ color: colors.ink }}>{h.comentario}</div>}
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
      {alPresupuesto && (
        // Pegado arriba de la ventana: la que scrollea es la ventana del
        // pedido, y el presupuesto se queda a la vista mientras se baja.
        <div className="presupuesto-al-costado" style={{ position: "sticky", top: 0, display: "flex",
          height: "calc(90vh - 40px)", flex: "0 0 320px", maxWidth: "100%" }}>
          <Presupuesto rubros={rubrosDelContrato} busca={buscaRubro} onBusca={setBuscaRubro}
            marcas={marcasDelPedido} debajo={debajoDeCadaRubro} sinPrecios={!veElPresupuesto}
            eligiendo={textoDelPanel} elegido={elegidoEnElPanel}
            onCerrar={() => { setVerPresupuesto(false); setEligiendoEn(null); }}
            onElegir={alTocarRubro}
            onElegirCapitulo={eligiendoEn?.tipo === "renglon" || eligiendoEn?.tipo === "factura" ? c => elegirParaElRenglon(`cap:${c}`) : null}
            agrupaciones={agrupacionesDelPanel} debajoDeAgrupacion={debajoDeCadaAgrupacion}
            onElegirAgrupacion={eligiendoEn?.tipo === "destino" ? a => elegirDestino({ obra_actividad_id: String(a.id), obra_rubro_id: "", capitulo: "", orden_cambio_linea_id: "" }) : null}
            porAprobar={eligiendoEn?.tipo === "destino" || eligiendoEn?.tipo === "factura" ? porAprobar : []} ordenEntera={false}
            onElegirPorAprobar={eligiendoEn?.tipo === "destino"
              ? (tipo, id) => { if (tipo === "linea") elegirDestino({ obra_actividad_id: "", obra_rubro_id: "", capitulo: "", orden_cambio_linea_id: String(id) }); }
              // Un renglón de la factura, a la adición de una orden de cambio por aprobar (Hernán, 25/12/2026).
              : eligiendoEn?.tipo === "factura" ? (tipo, id) => { if (tipo === "linea") elegirParaElRenglon(`ocl:${id}`); }
                : null}
            marcasPorAprobar={eligiendoEn?.tipo === "factura"
              ? (String(elegidoEnElPanel || "").startsWith("ocl:") ? { [elegidoEnElPanel.slice(4)]: { texto: "este renglón" } } : {})
              : form.orden_cambio_linea_id && !form.obra_rubro_id && !form.obra_actividad_id ? { [form.orden_cambio_linea_id]: { texto: "esta orden" } } : {}} />
        </div>
      )}
      </div>
    </Modal>
  );
}
