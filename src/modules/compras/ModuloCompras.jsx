import { useEffect, useState, useCallback } from "react";
import { Plus, ShoppingCart, AlertTriangle, FileText } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { ESTADOS, ABIERTAS, cargarSolicitudes, veLaCompra, devueltasConCotizacionNueva, pagadoDeLasCompras, decisionesDeLasCompras,
  anticiposDeLasCompras, asignadasPorRenglones } from "./compras";
import { anticiposDeLaOrden, paraLaLista } from "./anticipos.js";
import { autorizadosDeLaFactura, paraLaListaDeOrdenes, pagoSinOrden, enLaFicha, esElPagoBuscado, plata, comoVaElPago, faltaHacerAlgo } from "../controlObra/pagosAutorizados.js";
import { pagosAutorizadosParaCompras } from "../controlObra/pagosAutorizadosEnLaBase.js";
import ModalPagoDeFactura from "./ModalPagoDeFactura";
import { decisionEnPalabras } from "./cuandoSeDecidio.js";
import { enQueEsta, pagoDe } from "./enQueEsta.js";
import { proveedorDeLaOrden } from "./proveedorDeLaOrden.js";
import { montoDelVisto } from "./montoDelVisto.js";
import { numeroDeCompra, numeroBuscado, leTocaReactivarla } from "./devueltas.js";
import { esAdmin } from "../../lib/roles";
import ModalSolicitud from "./ModalSolicitud";
import BuscadorDeGastos from "../../components/BuscadorDeGastos";
import { filtrarGastos } from "../../lib/filtrarGastos";
import { useProyectoALaVista } from "../../lib/useProyectoALaVista";
import Proformas from "./Proformas";
import { montoDeSolicitud } from "../controlObra/calculos";
import { abiertosDe, papelesDelControl } from "./datosDePendientes";
import { faltaElPapel, TIPOS_PENDIENTE } from "./pendientes.js";
import Traza from "../../components/Traza";
import { trazasDeCompras, trUnidas } from "../../lib/origenes";
import { codigosEnLaBusqueda, esLaBuscada } from "../../lib/trazabilidad";
import { CATEGORIAS, CATEGORIA_INICIAL, YA_APROBADAS } from "./categorias.js";
import { TODOS, OFICINA, delProyecto, opcionesDeProyecto, cuantosPedidos, etiquetaDeOpcion, nombreDeLoElegido, listaVacia, avisoDeOtros, repartoPorProyecto } from "./porProyecto.js";

// Compras: lo que hace falta en obra, pedido, aprobado y comprado.
//
// Tres personas y un solo hilo: el residente pide, el gerente da el visto,
// compras lo consigue y factura, el residente recibe. Cada paso le deja una
// tarea al que sigue —en su tablero, con su correo— y queda escrito quién lo
// dio y cuándo.
//
// La pantalla arranca por lo que a uno le toca hacer, no por la lista completa:
// esa es la pregunta con la que se entra acá.

export default function ModuloCompras({ currentUser, puede, leToca = null, hayQuienCompre = true,
  users = [], asignados = new Set(), abrir = null, onAbierta }) {
  const [solicitudes, setSolicitudes] = useState([]);
  // Las devueltas que ya tienen una cotización posterior a la devolución: no se ven igual que las que siguen esperando.
  const [conNueva, setConNueva] = useState(new Set());
  const [proyectos, setProyectos] = useState([]);
  const [sinTablas, setSinTablas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [abierta, setAbierta] = useState(null);
  const [nueva, setNueva] = useState(false);
  const [filtro, setFiltro] = useState(CATEGORIA_INICIAL);
  // Por proveedor, descripción y monto: cuánto le compramos a quién.
  const [busca, setBusca] = useState({ texto: "", min: "", max: "" });
  // POR PROYECTO, O TODOS (Hernán, 3/12/2026: «cambio de proyecto y no salen
  // del proyecto… debería poder ver por proyecto y una opción de ver todas
  // también»). Un solo selector, arriba, que manda sobre la lista y sobre las
  // proformas: antes el único que había era el de las proformas, y cambiarlo
  // dejaba la lista de abajo como estaba.
  const [proyectoPuesto, setProyectoPuesto] = useState(TODOS);
  // Para el bloc de notas: con un proyecto elegido arriba, la hoja es la de ese proyecto.
  useProyectoALaVista("compras", /^\d+$/.test(String(proyectoPuesto)) ? Number(proyectoPuesto) : null);
  // La colección de proformas es de un proyecto: preguntar "¿a cómo nos han
  // cotizado el hormigón?" sin decir de qué obra no lleva a ninguna parte.
  const [verProformas, setVerProformas] = useState(false);

  // Las proformas de todos los pedidos visibles: ahí está la plata cuando
  // nadie llegó a elegir una.
  const [adjuntos, setAdjuntos] = useState([]);
  // Lo que le falta a una compra ya hecha (migración 200): los pendientes
  // abiertos, por compra, y las facturas del control para ver si tienen papel.
  const [pendientes, setPendientes] = useState({});
  const [papeles, setPapeles] = useState({});
  // Lo pagado de cada orden con visto, según el control de obra o el pedido.
  // Mientras no llega es null, y la fila no dice nada del pago: no se adivina.
  const [pagos, setPagos] = useState(null);
  // Los anticipos de después del visto, por orden (migración 212). Sin ella, ninguno.
  const [masAnticipos, setMasAnticipos] = useState({});
  // Los pagos autorizados que siguen abiertos (migración 216): los de la factura
  // de cada orden, por orden, y los de facturas sin orden, que van como fila propia.
  const [autorizados, setAutorizados] = useState({ porOrden: {}, sinOrden: [] });
  const [pagoAbierto, setPagoAbierto] = useState(null);
  // Cuándo se aprobó, se devolvió o se anuló cada una, y quién.
  const [decisiones, setDecisiones] = useState({});
  // La traza de cada orden: su TR, y la caja y la planilla de su factura.
  const [trazas, setTrazas] = useState({});
  const [porRenglones, setPorRenglones] = useState({});
  const [unidas, setUnidas] = useState({});
  const gestionaCompras = puede("compras.gestionar");
  const esDirector = currentUser?.role === "owner";
  // Aprobar tiene su propio permiso. Antes colgaba de "Asignar tareas a
  // otros", así que cualquiera que pudiera repartir trabajo se aprobaba
  // también sus propios pedidos — justo lo que el módulo existe para impedir.
  const apruebo = puede("compras.aprobar");
  // Quien compra, quien aprueba y el Director miran todas: es su trabajo. El
  // resto ve lo suyo y lo de sus obras — la regla vive en compras.js.
  //
  // Lo que NO entra acá es "entra a todos los proyectos": ese permiso abre el
  // pipeline para mirarlo, y con él prendido un residente volvía a ver —y a
  // poder pedir contra— las diez obras de la oficina.
  const todasLasObras = gestionaCompras || apruebo;

  const cargar = useCallback(async () => {
    // Los pagos autorizados vienen con los pedidos: el aviso de uno sin orden se abre apenas carga la lista.
    const [{ solicitudes: s, sinTablas: falta }, { data: ls }, aut] = await Promise.all([
      cargarSolicitudes(),
      supabase.from("leads").select("id,nombre,obra_id,resultado").order("nombre"),
      pagosAutorizadosParaCompras().catch(() => ({ porOrden: {}, sinOrden: [] })),
    ]);
    setAutorizados(aut);
    setSolicitudes(s);
    devueltasConCotizacionNueva(s).then(setConNueva, () => {});
    // Las proformas de esos pedidos. Una consulta más, y es la que hace que la
    // columna de montos deje de estar vacía: la plata de la mayoría de los
    // pedidos vive en un papel subido, no en el campo `monto`.
    const ids = (s || []).map(x => x.id);
    if (ids.length) {
      const { data: ad } = await supabase.from("compras_adjuntos")
        .select("id,solicitud_id,monto,proveedor,tipo,nombre").in("solicitud_id", ids);
      setAdjuntos(ad || []);
    } else setAdjuntos([]);
    // Las que no dicen su destino porque lo dicen sus renglones (migración 217).
    asignadasPorRenglones(s || []).then(setPorRenglones, () => {});
    abiertosDe(ids).then(setPendientes, () => {});
    papelesDelControl((s || []).map(x => x.factura_id)).then(setPapeles, () => {});
    pagadoDeLasCompras(s || []).then(setPagos, () => setPagos({}));
    anticiposDeLasCompras(s || []).then(setMasAnticipos, () => {});
    decisionesDeLasCompras(s || []).then(setDecisiones, () => {});
    trazasDeCompras(s || []).then(setTrazas, () => {});
    trUnidas().then(setUnidas, () => {});
    setSinTablas(falta);
    setProyectos((ls || []).filter(l => l.resultado !== "perdido"));
    setCargando(false);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  // Alguien tocó el aviso en su tablero: se abre ese pedido y no la lista.
  // Por id de solicitud si la 069 ya corrió; si no, por la tarea, que la
  // solicitud guarda desde siempre.
  // Si la tarea es la de un pago de una factura sin orden, se abre ese pago.
  useEffect(() => {
    if (!abrir || cargando) return;
    const s = solicitudes.find(x =>
      (abrir.compraId && x.id === abrir.compraId) || (abrir.tareaId && x.tarea_id === abrir.tareaId));
    const p = !s && !abrir.compraId && abrir.tareaId
      ? autorizados.sinOrden.map(pagoSinOrden).find(x => x?.tareas.includes(Number(abrir.tareaId))) : null;
    if (s) setAbierta(s);
    else if (p) setPagoAbierto(p);
    onAbierta?.();
  }, [abrir, cargando, solicitudes, autorizados, onAbierta]);

  if (sinTablas) {
    return (
      <div style={{ fontFamily: colors.font }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: colors.ink, marginBottom: 12 }}>Órdenes de compra</div>
        <div style={{ fontSize: 12.5, color: colors.warning, background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: 14 }}>
          Falta correr la migración 048 en Supabase para usar Órdenes de compra.
        </div>
      </div>
    );
  }

  const nombreProyecto = id => proyectos.find(p => p.id === id)?.nombre || "—";
  // Un pedido sin obra es un gasto de oficina, no un pedido roto: la lista lo
  // dice con el destino que le pusieron.
  const dondeVa = s => (s.lead_id ? nombreProyecto(s.lead_id) : (s.destino || "Oficina"));
  // Pedir algo es pedirlo para una obra en la que uno está: la lista del
  // selector es la misma que la de lo que ve, no el pipeline entero.
  // Pedir es otra cosa que mirar: el Director y compras arman un pedido para
  // cualquier obra, y todos los demás —gerentes incluidos— solo para aquellas
  // en las que alguien los puso.
  const misProyectos = (esDirector || gestionaCompras)
    ? proyectos
    : proyectos.filter(p => asignados.has(p.id));

  // A quién le toca cada estado: es lo que marca la fila con el triángulo.
  // QUIÉN PUEDE vs A QUIÉN LE TOCA.
  //
  // El Director puede todo por código —si no, un error de permisos lo deja
  // fuera de su propia app—, pero una bandeja no pregunta quién puede: con el
  // pase libre, las compras ya APROBADAS le seguían saliendo como "me toca a
  // mí" cuando él ya las aprobó y ahora las ejecuta quien compra.
  //
  // Con red: si no hay nadie que compre, vuelven a ser suyas, porque lo que no
  // tiene dueño no puede quedar esperando a nadie.
  const comproYo = (leToca ? leToca("compras.gestionar") : gestionaCompras) || !hayQuienCompre;
  // Lo pendiente de una compra hecha: lo que alguien dejó escrito, o lo que
  // FOREMAN ve solo (una factura sin papel ni número).
  const pendientesDe = s => pendientes[s.id] || [];
  const faltaSolo = s => faltaElPapel(s, papeles[s.factura_id]);
  const tienePendiente = s => pendientesDe(s).length > 0 || !!faltaSolo(s);
  // En qué está una orden con visto: lo que falta —comprar, pagar, recibir— y
  // lo que ya se hizo. El monto es el mismo contra el que el pedido, por
  // dentro, dice cuánto se le debe al proveedor.
  // LOS ANTICIPOS DE CADA ORDEN CON VISTO (anticipos.js): cuál espera el
  // visto —esa orden vuelve a «Por aprobar»— y cuál ya se puede pagar y no se
  // pagó, que es lo que le toca a compras. La mayoría no tiene ninguno.
  const SIN_ANTICIPOS = { esperaVisto: "", porPagar: null, alcancePorPagar: 0 };
  const anticiposEnLista = s => {
    if (!YA_APROBADAS.includes(s.estado)) return SIN_ANTICIPOS;
    if (!masAnticipos[s.id] && s.anticipo_pct == null && s.anticipo_monto == null) return SIN_ANTICIPOS;
    const base = montoDelVisto(s, adjuntos.filter(a => Number(a.solicitud_id) === Number(s.id)))?.monto ?? null;
    // Lo que faltaba pasó a Oficina: de la orden ya no hay ningún anticipo que pagar.
    if (pagos?.[s.id]?.aOficina && pagoDe({ base, ...pagos[s.id] }) === "oficina") return SIN_ANTICIPOS;
    return paraLaLista(anticiposDeLaOrden({
      orden: s, filas: masAnticipos[s.id] || [], base,
      pagado: pagos?.[s.id]?.pagado ?? (s.pagado_at ? Number(s.pagado_monto) || 0 : 0),
    }), { conFactura: !!pagos?.[s.id]?.conFactura });
  };
  // EL PAGO AUTORIZADO DE SU FACTURA (Hernán, 10/12/2026: «el anticipo pasado
  // a compras, ¿dónde se lo ve?… ¿no va a ODC?»). Como un anticipo: lo que
  // espera el visto la pone en «Por aprobar», y lo autorizado sin pagar le toca
  // a compras.
  const SIN_AUTORIZADOS = { esperaVisto: "", porPagar: 0 };
  const autorizadoEnLista = s => {
    const suyos = YA_APROBADAS.includes(s.estado) ? autorizados.porOrden[s.id] : null;
    return suyos ? paraLaListaDeOrdenes(autorizadosDeLaFactura(suyos)) : SIN_AUTORIZADOS;
  };
  const estaEn = s => (pagos ? enQueEsta({
    estado: s.estado,
    base: montoDelVisto(s, adjuntos.filter(a => Number(a.solicitud_id) === Number(s.id)))?.monto ?? null,
    ...(pagos[s.id] || { pagado: s.pagado_at ? Number(s.pagado_monto) || 0 : 0, segun: "pedido" }),
    marcada: !!s.pagado_at, conPendiente: tienePendiente(s),
    // El anticipo con visto que falta pagar. En una aprobada sin comprar, pagarlo es comprarla: también se dice.
    anticipoPorPagar: anticiposEnLista(s).porPagar,
    // El alcance con visto que falta pagar (Hernán, 29/12/2026).
    alcancePorPagar: anticiposEnLista(s).alcancePorPagar,
    autorizadoPorPagar: autorizadoEnLista(s).porPagar,
  }) : null);
  const meToca = s => {
    // La devuelta que ya tiene su cotización nueva espera a quien la puede reactivar.
    if (leTocaReactivarla({ solicitud: s, conNueva: conNueva.has(s.id), esAdmin: esAdmin(currentUser?.role) })) return true;
    // Un pendiente de una compra hecha que se dejó para esta persona.
    if (pendientesDe(s).some(p => Number(p.para_id) === Number(currentUser.id))) return true;
    // Un anticipo nuevo que espera el visto, a quien aprueba; el que ya lo tiene y falta pagar, a compras.
    if (s.espera_visto) return apruebo;
    if (s.estado !== "aprobada" && (anticiposEnLista(s).porPagar || anticiposEnLista(s).alcancePorPagar > 0.005 || autorizadoEnLista(s).porPagar)) return comproYo;
    if (s.estado === "pendiente_aprobacion") return apruebo;
    if (s.estado === "aprobada") return comproYo;
    if (s.estado === "borrador" || s.estado === "requiere_info" || s.estado === "comprada") {
      return s.solicitante_id === currentUser.id;
    }
    return false;
  };

  // Lo primero que se descarta es lo que esta persona no tiene por qué ver:
  // los filtros de abajo son de lectura, no de permisos.
  // Y a cada una se le anota lo que espera un visto nuevo: con eso las fichas
  // la ponen en «Por aprobar» y no en «Aprobadas» (categorias.js).
  const visibles = solicitudes.filter(s => veLaCompra({
    compra: s, usuarioId: currentUser.id, nivel: asignados.has(s.lead_id) ? "editar" : null, todasLasObras,
  })).map(s => {
    const espera = [anticiposEnLista(s).esperaVisto, autorizadoEnLista(s).esperaVisto].filter(Boolean).join(" y ");
    return espera ? { ...s, espera_visto: espera } : s;
  });

  // LOS PAGOS DE FACTURAS SIN ORDEN DE COMPRA (Hernán, 10/12/2026: «fila en
  // Órdenes de compra»): la factura se cargó directo al control y no tiene una
  // orden donde decirlo. Van como fila propia, en «Por aprobar» o «Aprobadas».
  // Los ve quien ve las órdenes de esa obra.
  const pagosSinOrden = autorizados.sinOrden.map(pagoSinOrden).filter(Boolean)
    .filter(p => todasLasObras || esDirector || (p.leadId != null && asignados.has(p.leadId)));
  // Ya pagado, se queda a la vista (11/12/2026), pero no le toca a nadie.
  const tocaElPago = p => faltaHacerAlgo(p) && (p.esperaVisto ? apruebo : comproYo);

  // El proyecto elegido. Se cuenta sobre lo que esta persona ve, y las fichas
  // de abajo cuentan lo de ese proyecto: si no, «Aprobadas 6» con la lista
  // vacía. Si el elegido dejó de estar entre las opciones, es como no elegir.
  const opciones = opcionesDeProyecto(visibles, proyectos, p => todasLasObras || esDirector || asignados.has(p.id));
  const proyecto = proyectoPuesto === TODOS || opciones.some(o => o.valor === proyectoPuesto) ? proyectoPuesto : TODOS;
  const nombreDelElegido = nombreDeLoElegido(proyecto, opciones);
  const delElegido = visibles.filter(s => delProyecto(s, proyecto));
  const pagosDelElegido = pagosSinOrden.filter(p => delProyecto({ lead_id: p.leadId }, proyecto));
  const elegirProyecto = valor => setProyectoPuesto(valor);
  // Las proformas siguen siendo de los proyectos en los que uno está, como antes.
  const leadDeProformas = misProyectos.some(p => String(p.id) === proyecto) ? Number(proyecto) : null;

  // LAS CINCO CATEGORÍAS, Y NINGUNA MÁS (Hernán, 3/12/2026). Están en
  // categorias.js: cada pedido cae en una de las cuatro primeras y «Todas» es
  // la suma. Pagada, con pendientes y a quién espera se leen en la fila.
  const CUADROS = CATEGORIAS;
  const cuadro = CUADROS.find(c => c.id === filtro) || CUADROS[0];
  // El buscador se aplica encima de la categoría, no en vez de.
  const base = delElegido.filter(cuadro.filtra);
  // De qué proyecto son los de esta ficha: se cuenta sobre todos los que la
  // persona ve, no solo sobre el elegido, para poder saltar de uno a otro.
  const reparto = repartoPorProyecto([...visibles.filter(cuadro.filtra),
    ...pagosSinOrden.filter(p => enLaFicha(p, cuadro.id)).map(p => ({ lead_id: p.leadId }))], opciones);
  // POR SU NÚMERO (Hernán, 26/11/2026: «las compras deberían tener un número
  // de ID para identificarlas»): escribir «37» o «N° 37» trae esa compra
  // primero, y después lo que el buscador encuentre como siempre.
  // Y POR SU CÓDIGO: «TR52», «ODC6», «CC9», «PL2» traen las órdenes de esa
  // transacción, de esa caja o de esa planilla.
  const codigos = codigosEnLaBusqueda(busca?.texto);
  // LA PLATA DE CADA PEDIDO ES LA QUE MUESTRA SU FILA. El total de arriba y el
  // «desde / hasta» del buscador miraban solo `monto` o el estimado, y la fila
  // muestra el de su cotización cuando nadie eligió una: la lista decía un
  // total que no era la suma de lo que se veía. Se busca sobre una copia con
  // ese monto puesto y se vuelve al pedido, que es el que se dibuja.
  const montoDe = s => montoDeSolicitud(s, adjuntos).monto || 0;
  // Y EL PROVEEDOR, TAMBIÉN EL QUE MUESTRA SU FILA: la mayoría de las aprobadas
  // lo tiene solo en su cotización, y buscándolas por él no salían.
  const aQuien = s => proveedorDeLaOrden(s, adjuntos);
  const conSuMonto = pedidos => pedidos.map(s => {
    const p = aQuien(s);
    return { ...s, monto: montoDe(s), monto_estimado: null, proveedor: p.nombre || null, cotizan: p.cotizan.join(" "), _pedido: s };
  });
  const camposDeTexto = ["proveedor", "cotizan", "descripcion", "solicitante_nombre", "destino"];
  const porTexto = (codigos
    ? filtrarGastos(conSuMonto(base.filter(s => esLaBuscada(trazas[s.id], codigos, unidas))), { ...busca, texto: codigos.resto }, camposDeTexto)
    : filtrarGastos(conSuMonto(base), busca, camposDeTexto)).map(x => x._pedido);
  const elNumero = numeroBuscado(busca?.texto);
  const porNumero = elNumero == null ? [] : base.filter(s => Number(s.id) === elNumero);
  const listas = porNumero.length ? [...porNumero, ...porTexto.filter(s => Number(s.id) !== elNumero)] : porTexto;
  const sumaListas = listas.reduce((t, s) => t + montoDe(s), 0);
  const enRango = v => (!busca?.min || v >= Number(busca.min)) && (!busca?.max || v <= Number(busca.max));
  const pagosDeLaFicha = pagosDelElegido.filter(p => enLaFicha(p, cuadro.id) && esElPagoBuscado(p, busca?.texto || "", codigos) && enRango(p.monto));

  const esParaMi = s => (ABIERTAS.includes(s.estado) || s.estado === "borrador" || pendientesDe(s).length > 0
    || !!s.espera_visto || !!anticiposEnLista(s).porPagar || anticiposEnLista(s).alcancePorPagar > 0.005 || !!autorizadoEnLista(s).porPagar) && meToca(s);
  // Lo que le toca y quedó fuera del proyecto elegido: se avisa, para que mirar una obra no esconda lo de las otras.
  const meTocanEnOtros = proyecto === TODOS ? 0 : visibles.filter(esParaMi).length - delElegido.filter(esParaMi).length
    + pagosSinOrden.filter(tocaElPago).length - pagosDelElegido.filter(tocaElPago).length;
  const filtrando = !!(busca?.texto || "").trim() || !!busca?.min || !!busca?.max;

  // Las columnas están en tokens.css (.fila-de-orden): en el teléfono se
  // acomodan en tres renglones, que de lado no entran.
  const fila = { padding: "10px 12px", borderTop: `1px solid ${colors.neutralSoft}`, cursor: "pointer" };
  const enDosRenglones = { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", overflowWrap: "anywhere", lineHeight: 1.3 };
  const delProveedor = { ...enDosRenglones, fontSize: 13, fontWeight: 700, color: colors.ink };
  const delConcepto = { ...enDosRenglones, fontSize: 12.5, color: colors.ink };
  const encabezado = (
    <div className="fila-de-orden encabezado-de-ordenes" style={{ padding: "8px 12px 6px", fontSize: 10, fontWeight: 700, letterSpacing: 0.4, color: colors.muted }}>
      <div>PROVEEDOR</div><div>CONCEPTO</div><div>PROYECTO</div><div>EN QUÉ ESTÁ</div><div style={{ textAlign: "right" }}>MONTO</div>
    </div>
  );

  return (
    <div style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: colors.ink }}>Órdenes de compra</div>
        {/* De qué proyecto. Sale también el que no tiene pedidos, con su «sin pedidos»: si no saliera, parecería que falta. */}
        <select className="proyecto-de-compras" aria-label="Proyecto" value={proyecto} onChange={e => elegirProyecto(e.target.value)}
          style={{ flex: "0 1 320px", minWidth: 0, maxWidth: "100%", border: `1px solid ${proyecto === TODOS ? colors.border : colors.ink}`, borderRadius: 8, padding: "7px 9px",
            fontSize: 12.5, fontWeight: proyecto === TODOS ? 400 : 600, fontFamily: colors.font, color: colors.ink, background: "#fff" }}>
          <option value={TODOS}>Todos los proyectos · {cuantosPedidos(visibles.length)}</option>
          {opciones.some(o => o.grupo === "obras") && (
            <optgroup label="Obras y proyectos con pedidos">
              {opciones.filter(o => o.grupo === "obras").map(o => <option key={o.valor} value={o.valor}>{etiquetaDeOpcion(o)}</option>)}
            </optgroup>
          )}
          {opciones.some(o => o.grupo === "otros") && (
            <optgroup label="Todavía sin obra">
              {opciones.filter(o => o.grupo === "otros").map(o => <option key={o.valor} value={o.valor}>{etiquetaDeOpcion(o)}</option>)}
            </optgroup>
          )}
          {opciones.filter(o => o.grupo === "oficina").map(o => <option key={o.valor} value={o.valor}>{etiquetaDeOpcion(o)}</option>)}
        </select>
        <div style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Button variant={verProformas ? "primary" : "outline"} size="md" onClick={() => setVerProformas(v => !v)}>
            <FileText size={14} /> Proformas
          </Button>
          {/* Siempre se puede pedir: el que no tiene obra asignada igual pide
              para la oficina. */}
          <Button variant="primary" size="md" onClick={() => setNueva(true)}><Plus size={14} /> Pedir algo</Button>
        </div>
      </div>

      {/* Las proformas de un proyecto, por capítulo: el historial de precios
          que la oficina ya tiene y hoy vive en WhatsApp. */}
      {verProformas && (
        <div className="proformas-del-proyecto" style={{ marginBottom: 16 }}>
          {proyecto !== TODOS && leadDeProformas == null ? (
            <div style={{ fontSize: 12.5, color: colors.muted, padding: "30px 0", textAlign: "center" }}>
              {proyecto === OFICINA
                ? "Las proformas son de un proyecto: elegí uno arriba."
                : "Las proformas se ven de los proyectos en los que estás: elegí uno de esos arriba."}
            </div>
          ) : (
            <Proformas leadId={leadDeProformas}
              nombreProyecto={leadDeProformas == null ? "" : nombreProyecto(leadDeProformas)}
              currentUser={currentUser} puedeAlimentar={puede?.("presupuestos.crear") !== false} />
          )}
        </div>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {CUADROS.map(c => {
          const id = c.id, label = c.label;
          const n = delElegido.filter(c.filtra).length + pagosDelElegido.filter(p => enLaFicha(p, c.id)).length;
          const activo = filtro === id;
          return (
            <button key={id} onClick={() => setFiltro(id)}
              style={{ border: `1px solid ${activo ? colors.ink : colors.border}`, background: activo ? colors.ink : "#fff",
                color: activo ? "#fff" : colors.inkSoft, borderRadius: 20, padding: "6px 14px", fontSize: 12.5, fontWeight: 600,
                cursor: "pointer", fontFamily: colors.font, display: "inline-flex", alignItems: "center", gap: 6 }}>
              {label} <span style={{ opacity: 0.7, fontWeight: 400 }}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* DE QUÉ PROYECTO SON (Hernán, 3/12/2026: «no sabemos de qué proyecto
          son… ¿se puede saber que hay 4 en un proyecto, 2 en otro y 4 en
          otro?»). El círculo del menú y la ficha dan un número solo; acá va
          repartido, y tocar un proyecto deja la lista en ese. */}
      {reparto.length > 0 && (
        <div className="reparto-por-proyecto" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 12, fontSize: 12, color: colors.muted }}>
          <span>{cuadro.id === "todas" ? "Por proyecto:" : `«${cuadro.label}» por proyecto:`}</span>
          {proyecto !== TODOS && (
            <button className="reparto-todos" onClick={() => elegirProyecto(TODOS)}
              style={{ border: `1px solid ${colors.border}`, background: "#fff", color: colors.inkSoft, borderRadius: 14, padding: "3px 10px", fontSize: 12, fontWeight: 600, fontFamily: colors.font, cursor: "pointer" }}>
              Todos <span style={{ opacity: 0.7, fontWeight: 400 }}>{reparto.reduce((t, r) => t + r.cuantos, 0)}</span>
            </button>
          )}
          {reparto.map(r => {
            const activo = proyecto === r.valor;
            return (
              <button key={r.valor} className="reparto-de-un-proyecto" onClick={() => elegirProyecto(r.valor)}
                style={{ border: `1px solid ${activo ? colors.ink : colors.border}`, background: activo ? colors.ink : "#fff", color: activo ? "#fff" : colors.inkSoft,
                  borderRadius: 14, padding: "3px 10px", fontSize: 12, fontWeight: 600, fontFamily: colors.font, cursor: "pointer" }}>
                {r.nombre} <span style={{ opacity: 0.7, fontWeight: 400 }}>{r.cuantos}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Las palabras de la columna, dichas una vez: «recibir» sola no decía
          quién recibe ni qué (Hernán, 3/12/2026: «Recibido ¿qué es?»). */}
      {filtro === "aprobadas" && (
        <div className="como-leer-las-aprobadas" style={{ fontSize: 11.5, color: colors.muted, marginBottom: 10, lineHeight: 1.5 }}>
          Cada orden dice lo que le falta: <b>comprar</b>, <b>pagar</b> o <b>recibir</b> (que quien la pidió avise que llegó). Con las tres cosas hechas dice <b style={{ color: colors.success }}>Completa</b>.
        </div>
      )}

      {meTocanEnOtros > 0 && (
        <div className="me-tocan-en-otros" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12, color: colors.warning,
          background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, borderRadius: colors.radiusMd, padding: "7px 11px", marginBottom: 10 }}>
          <AlertTriangle size={13} /> {avisoDeOtros(meTocanEnOtros)}
          <button onClick={() => elegirProyecto(TODOS)}
            style={{ border: "none", background: "none", padding: 0, color: colors.ink, fontWeight: 700, fontSize: 12, fontFamily: colors.font, cursor: "pointer", textDecoration: "underline" }}>
            Ver todos los proyectos
          </button>
        </div>
      )}

      <BuscadorDeGastos filas={conSuMonto(base)} filtro={busca} setFiltro={setBusca}
        total={sumaListas} cuantos={listas.length} etiqueta="pedidos" />

      {cargando ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Cargando…</div>
      ) : !listas.length && !pagosDeLaFicha.length ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "50px 20px", fontSize: 13, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          <ShoppingCart size={30} />
          <span className="lista-vacia">{listaVacia({ cuadro, nombre: nombreDelElegido, delProyectoHay: delElegido.length, filtrando })}</span>
          {proyecto !== TODOS && (
            <button className="ver-todos-los-proyectos" onClick={() => elegirProyecto(TODOS)}
              style={{ border: `1px solid ${colors.border}`, background: "#fff", borderRadius: 20, padding: "6px 14px", color: colors.inkSoft, fontWeight: 600, fontSize: 12.5, fontFamily: colors.font, cursor: "pointer" }}>
              Ver todos los proyectos
            </button>
          )}
        </div>
      ) : (
        <>
        {pagosDeLaFicha.length > 0 && (
          <div className="pagos-sin-orden" style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden", marginBottom: listas.length ? 12 : 0 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.4, color: colors.muted, padding: "8px 12px 6px" }}>
              PAGOS DE FACTURAS SIN ORDEN DE COMPRA
            </div>
            {pagosDeLaFicha.map(p => (
              <div key={p.clave} className="pago-sin-orden fila-de-orden" style={fila} onClick={() => setPagoAbierto(p)}>
                <div className="col-proveedor"><div style={delProveedor}>{p.proveedor}</div></div>
                <div className="col-concepto" style={delConcepto}>
                  {p.factura.numero_factura ? `factura ${p.factura.numero_factura}` : "factura sin número"}
                </div>
                <div className="col-proyecto" style={{ fontSize: 12, color: colors.inkSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {p.obra?.nombre || (p.leadId != null ? nombreProyecto(p.leadId) : "—")}
                  <div style={{ fontSize: 10.5, lineHeight: 1.4 }}>
                    <span style={{ color: colors.success }}>en el control de obra</span>
                  </div>
                  {Number(p.factura.tr) > 0 && <div style={{ fontSize: 10.5, fontWeight: 700, color: colors.inkSoft }}>TR{Number(p.factura.tr)}</div>}
                </div>
                <div className="col-estado" style={{ fontSize: 11.5, fontWeight: 700, color: colors.ink }}>
                  {p.esperaVisto ? (
                    <>
                      <span style={{ color: ESTADOS.pendiente_aprobacion.color }}>Espera el visto</span>
                      <div style={{ color: colors.ink, fontWeight: 600, fontSize: 10.5 }}>{p.esperaVisto}</div>
                    </>
                  ) : (
                    <>
                      <span className="en-que-esta" style={{ color: p.porPagar > 0.005 ? colors.ink : colors.success }}>{comoVaElPago(p).titulo}</span>
                      <div style={{ color: colors.muted, fontWeight: 400, fontSize: 10.5 }}>{comoVaElPago(p).detalle}</div>
                    </>
                  )}
                </div>
                <div className="col-monto" style={{ textAlign: "right", fontSize: 12, whiteSpace: "nowrap", color: colors.inkSoft }}>
                  {plata(p.monto)}
                  {tocaElPago(p) && <AlertTriangle size={12} color={colors.warning} style={{ marginLeft: 6, verticalAlign: "middle" }} />}
                </div>
              </div>
            ))}
          </div>
        )}
        {listas.length > 0 && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
          {encabezado}
          {listas.map(s => {
            const e = ESTADOS[s.estado] || ESTADOS.borrador;
            const prov = aQuien(s);
            const q = estaEn(s);
            const conVisto = YA_APROBADAS.includes(s.estado);
            return (
              <div key={s.id} className="fila-de-orden" style={fila} onClick={() => setAbierta(solicitudes.find(x => x.id === s.id) || s)}>
                {/* A QUIÉN, PRIMERO (Hernán, 14/12/2026: «agregá una columna del
                    proveedor y luego el concepto; ahora es difícil buscar»). */}
                <div className="col-proveedor">
                  {prov.nombre ? (<>
                      <div style={{ ...delProveedor, ...(prov.dudoso ? { color: colors.muted } : {}) }} title={prov.nombre}>{prov.nombre}</div>
                      {prov.dudoso && <div className="proveedor-dudoso" style={{ fontSize: 10.5, color: colors.warning, lineHeight: 1.35 }}>es el nombre del archivo: escribí el proveedor</div>}
                    </>)
                    : <div className="sin-proveedor" style={{ ...enDosRenglones, fontSize: 12, color: colors.muted }}>
                        {prov.cotizan.length ? `sin elegir: ${prov.cotizan.join(" · ")}` : "sin proveedor"}
                      </div>}
                </div>
                <div className="col-concepto">
                  <div style={delConcepto} title={s.descripcion}>
                    {s.urgente && <span style={{ color: colors.danger, fontSize: 9.5, fontWeight: 700, marginRight: 5 }}>URGENTE</span>}
                    {s.descripcion}
                  </div>
                  <div style={{ fontSize: 11, color: colors.muted }}>
                    <span className="numero-de-compra" style={{ fontWeight: 700, color: colors.inkSoft }}>{numeroDeCompra(s)}</span>
                    {" · "}{s.solicitante_nombre || "—"}{s.necesita_para ? ` · para el ${s.necesita_para}` : ""}
                  </div>
                </div>
                {/* CONTRA QUÉ VA, dicho en la lista.
                    Una aprobada sin asignar y una ya asignada se veían
                    exactamente igual —las dos dicen "Aprobada"— y son cosas
                    distintas: la primera todavía no descuenta de ningún
                    capítulo y el control queda corto sin que nadie lo note.
                    Y la que ya tiene factura en el control es una tercera cosa:
                    ésa ya no es plata por gastar, es gasto hecho. */}
                <div className="col-proyecto" style={{ fontSize: 12, color: colors.inkSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {!s.lead_id && <span style={{ color: colors.muted, fontSize: 10.5 }}>SIN OBRA · </span>}
                  {dondeVa(s)}
                  <div style={{ fontSize: 10.5, lineHeight: 1.4 }}>
                    {trazas[s.id]?.facturaPerdida ? (
                      <span className="factura-perdida" title="La orden tiene una factura enganchada que ya no está en el control: alguien la borró allá."
                        style={{ color: colors.danger, fontWeight: 600 }}>su factura ya no está en el control</span>
                    ) : s.factura_id ? (
                      <span style={{ color: colors.success }}>en el control de obra</span>
                    ) : s.obra_rubro_id || s.obra_actividad_id || s.capitulo ? (
                      <span style={{ color: colors.muted }}>
                        asignada{s.capitulo ? ` · ${s.capitulo}` : ""}
                      </span>
                    ) : s.orden_cambio_linea_id ? (
                      <span className="asignada-a-orden-por-aprobar" style={{ color: colors.warning, fontWeight: 600 }}>
                        asignada a una orden de cambio por aprobar
                      </span>
                    ) : porRenglones[s.id] === "todos" ? (
                      <span className="asignada-por-renglones" style={{ color: colors.muted }}>asignada por renglones</span>
                    ) : porRenglones[s.id] ? (
                      <span style={{ color: colors.warning }}>falta asignar una parte</span>
                    ) : (
                      <span style={{ color: colors.warning }}>sin asignar</span>
                    )}
                  </div>
                  {trazas[s.id] && <div><Traza t={trazas[s.id]} /></div>}
                </div>
                <div className="col-estado" style={{ fontSize: 11.5, fontWeight: 700, color: q ? (q.completa ? colors.success : colors.ink) : e.color }}>
                  {s.espera_visto ? (
                    <>
                      {/* YA TENÍA EL VISTO Y PIDE OTRO: un anticipo más, o la
                          factura que llegó por más (Hernán, 8/12/2026). */}
                      <span className="espera-otro-visto" style={{ color: ESTADOS.pendiente_aprobacion.color }}>Espera el visto</span>
                      <div className="que-espera" style={{ color: colors.ink, fontWeight: 600, fontSize: 10.5 }}>{s.espera_visto}</div>
                      {q && <div className="lo-hecho" style={{ color: colors.muted, fontWeight: 400, fontSize: 10.5 }}>{q.hecho}</div>}
                    </>
                  ) : q ? (
                    <>
                      {/* CON EL VISTO: el título dice lo que falta —comprar,
                          pagar, recibir— y debajo va lo que ya se hizo. Antes
                          decía «Aprobada · compras», «Recibida» o «Recibida ·
                          PAGADO», y había que saber el flujo de memoria para
                          entender en qué estaba cada una. */}
                      <span className="en-que-esta">{q.titulo}</span>
                      <div className="lo-hecho" style={{ color: colors.muted, fontWeight: 400, fontSize: 10.5 }}>
                        {q.hecho}{q.toca ? ` · le toca a ${q.toca}` : ""}
                      </div>
                    </>
                  ) : conVisto ? e.label : (
                    <>
                      {e.label}
                      {s.pagado_at && <span style={{ color: colors.success, marginLeft: 5 }}>· PAGADO</span>}
                      {/* A quién espera. La devuelta que ya tiene su cotización nueva espera a quien da el visto, no a quien la pidió. */}
                      {e.quien && !s.pagado_at && <span style={{ color: colors.muted, fontWeight: 400 }}> · {conNueva.has(s.id) ? "quien da el visto" : e.quien}</span>}
                    </>
                  )}
                  {/* CUÁNDO SE APROBÓ, SE DEVOLVIÓ O SE ANULÓ, y quién (Hernán,
                      3/12/2026). Si la fecha no está escrita, no se dice nada. */}
                  {decisionEnPalabras(decisiones[s.id]) && (
                    <div className="cuando-se-decidio" style={{ color: colors.muted, fontWeight: 400, fontSize: 10.5 }}>
                      {decisionEnPalabras(decisiones[s.id])}
                    </div>
                  )}
                  {/* Devuelta, pero ya llegó la cotización que se pidió y nadie la reenvió. */}
                  {tienePendiente(s) && (
                    <div className="compra-con-pendiente" style={{ color: colors.warning, fontWeight: 600, fontSize: 10.5 }}>
                      {pendientesDe(s).length
                        ? `pendiente: ${pendientesDe(s).map(p => TIPOS_PENDIENTE[p.tipo]?.corto || "pendiente").join(", ")}${pendientesDe(s)[0].para_nombre ? ` · ${pendientesDe(s)[0].para_nombre}` : ""}`
                        : faltaSolo(s).charAt(0).toLowerCase() + faltaSolo(s).slice(1)}
                    </div>
                  )}
                  {conNueva.has(s.id) && (
                    <div className="con-cotizacion-nueva" style={{ color: colors.warning, fontWeight: 600, fontSize: 10.5 }}>
                      tiene una cotización nueva{esAdmin(currentUser?.role) ? ": abrila y reactivala para darle el visto" : ""}
                    </div>
                  )}
                </div>
                {/* EL MONTO, SIEMPRE QUE HAYA UNO.
                    Antes solo salía `monto`, que es el de la proforma elegida,
                    y la mayoría de los pedidos no llega nunca a tener una: la
                    columna quedaba vacía en toda la lista y había que abrir uno
                    por uno para saber de cuánta plata se estaba hablando.

                    El estimado se muestra igual, en gris y con la palabra
                    «estimado»: es un número menos firme, pero un número.
                    Esconderlo no lo hace más exacto, solo lo hace invisible.
                    Antes llevaba una «e» sola, y no se entendía (Hernán,
                    3/12/2026: «una "e" pequeña a un lado, ¿qué quiere decir?»). */}
                <div className="col-monto" style={{ textAlign: "right", fontSize: 12, whiteSpace: "nowrap" }}>
                  {(() => {
                    // EL DOCUMENTO LE GANA AL ESTIMADO. `monto` solo se
                    // escribe cuando alguien ELIGE una proforma, y casi nunca
                    // pasa: se suben dos o tres y ahí queda. Por eso la
                    // columna salía vacía en pedidos que tenían su plata en un
                    // papel subido. La misma regla que usa el control.
                    const { monto: v, de } = montoDeSolicitud(s, adjuntos);
                    if (!v) return <span style={{ color: colors.warning, fontSize: 10.5 }}>sin monto</span>;
                    const firme = de !== "estimado";
                    return (
                      <span style={{ color: firme ? colors.inkSoft : colors.muted }} title={`Monto: ${de}`}>
                        ${v.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        {firme ? "" : <span className="monto-estimado" style={{ fontSize: 9.5, marginLeft: 3 }}>estimado</span>}
                      </span>
                    );
                  })()}
                  {meToca(s) && <AlertTriangle size={12} color={colors.warning} style={{ marginLeft: 6, verticalAlign: "middle" }} />}
                </div>
              </div>
            );
          })}
        </div>
        )}
        </>
      )}

      {pagoAbierto && (
        <ModalPagoDeFactura pago={pagoAbierto} currentUser={currentUser} puede={puede} users={users}
          onCerrar={() => setPagoAbierto(null)} onCambio={() => { cargar(); }} />
      )}

      {/* «¿Es la factura de la orden N°…?» (facturaManda.js): con onAbrirOtra
          se cierra esta y se abre aquella; la `key` la arma de cero. */}
      {(abierta || nueva) && (
        <ModalSolicitud key={abierta?.id ?? "nueva"} solicitud={abierta} proyectos={misProyectos} users={users} currentUser={currentUser} puede={puede}
          onCerrar={() => { setAbierta(null); setNueva(false); }}
          onCambio={() => { cargar(); }}
          onAbrirOtra={id => { const s = solicitudes.find(x => String(x.id) === String(id)); if (s) setAbierta(s); }} />
      )}
    </div>
  );
}
