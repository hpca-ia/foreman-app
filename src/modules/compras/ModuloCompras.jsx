import { useEffect, useState, useCallback } from "react";
import { Plus, ShoppingCart, AlertTriangle, FileText } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { ESTADOS, ABIERTAS, cargarSolicitudes, veLaCompra, devueltasConCotizacionNueva } from "./compras";
import { numeroDeCompra, numeroBuscado, leTocaReactivarla } from "./devueltas.js";
import { esAdmin } from "../../lib/roles";
import ModalSolicitud from "./ModalSolicitud";
import BuscadorDeGastos from "../../components/BuscadorDeGastos";
import { filtrarGastos, sumar } from "../../lib/filtrarGastos";
import Proformas from "./Proformas";
import { montoDeSolicitud } from "../controlObra/calculos";
import { abiertosDe, papelesDelControl } from "./datosDePendientes";
import { faltaElPapel, TIPOS_PENDIENTE } from "./pendientes.js";
import Traza from "../../components/Traza";
import { trazasDeCompras, trUnidas } from "../../lib/origenes";
import { codigosEnLaBusqueda, esLaBuscada } from "../../lib/trazabilidad";
import { TODOS, OFICINA, delProyecto, opcionesDeProyecto, cuantosPedidos, etiquetaDeOpcion, nombreDeLoElegido, listaVacia, avisoDeOtros } from "./porProyecto.js";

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
  const [filtro, setFiltro] = useState("mias");
  // Por estado: "todos los aprobados", que es como uno busca de verdad. Y por
  // proveedor y monto, para la otra pregunta: cuánto le compramos a quién.
  const [estadoF, setEstadoF] = useState("");
  const [busca, setBusca] = useState({ texto: "", min: "", max: "" });
  // POR PROYECTO, O TODOS (Hernán, 3/12/2026: «cambio de proyecto y no salen
  // del proyecto… debería poder ver por proyecto y una opción de ver todas
  // también»). Un solo selector, arriba, que manda sobre la lista y sobre las
  // proformas: antes el único que había era el de las proformas, y cambiarlo
  // dejaba la lista de abajo como estaba.
  const [proyectoPuesto, setProyectoPuesto] = useState(TODOS);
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
  // La traza de cada orden: su TR, y la caja y la planilla de su factura.
  const [trazas, setTrazas] = useState({});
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
    const [{ solicitudes: s, sinTablas: falta }, { data: ls }] = await Promise.all([
      cargarSolicitudes(),
      supabase.from("leads").select("id,nombre,obra_id,resultado").order("nombre"),
    ]);
    setSolicitudes(s);
    devueltasConCotizacionNueva(s).then(setConNueva, () => {});
    // Las proformas de esos pedidos. Una consulta más, y es la que hace que la
    // columna de montos deje de estar vacía: la plata de la mayoría de los
    // pedidos vive en un papel subido, no en el campo `monto`.
    const ids = (s || []).map(x => x.id);
    if (ids.length) {
      const { data: ad } = await supabase.from("compras_adjuntos")
        .select("id,solicitud_id,monto,proveedor,tipo").in("solicitud_id", ids);
      setAdjuntos(ad || []);
    } else setAdjuntos([]);
    abiertosDe(ids).then(setPendientes, () => {});
    papelesDelControl((s || []).map(x => x.factura_id)).then(setPapeles, () => {});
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
  useEffect(() => {
    if (!abrir || !solicitudes.length) return;
    const s = solicitudes.find(x =>
      (abrir.compraId && x.id === abrir.compraId) || (abrir.tareaId && x.tarea_id === abrir.tareaId));
    if (s) setAbierta(s);
    onAbierta?.();
  }, [abrir, solicitudes, onAbierta]);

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

  // A quién le toca cada estado: es lo que decide qué ve uno en "Me toca a mí".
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
  const meToca = s => {
    // La devuelta que ya tiene su cotización nueva espera a quien la puede reactivar.
    if (leTocaReactivarla({ solicitud: s, conNueva: conNueva.has(s.id), esAdmin: esAdmin(currentUser?.role) })) return true;
    // Un pendiente de una compra hecha que se dejó para esta persona.
    if (pendientesDe(s).some(p => Number(p.para_id) === Number(currentUser.id))) return true;
    if (s.estado === "pendiente_aprobacion") return apruebo;
    if (s.estado === "aprobada") return comproYo;
    if (s.estado === "borrador" || s.estado === "requiere_info" || s.estado === "comprada") {
      return s.solicitante_id === currentUser.id;
    }
    return false;
  };

  // Lo primero que se descarta es lo que esta persona no tiene por qué ver:
  // los filtros de abajo son de lectura, no de permisos.
  const visibles = solicitudes.filter(s => veLaCompra({
    compra: s, usuarioId: currentUser.id, nivel: asignados.has(s.lead_id) ? "editar" : null, todasLasObras,
  }));

  // El proyecto elegido. Se cuenta sobre lo que esta persona ve, y las fichas
  // de abajo cuentan lo de ese proyecto: si no, «Aprobadas 6» con la lista
  // vacía. Si el elegido dejó de estar entre las opciones, es como no elegir.
  const opciones = opcionesDeProyecto(visibles, proyectos, p => todasLasObras || esDirector || asignados.has(p.id));
  const proyecto = proyectoPuesto === TODOS || opciones.some(o => o.valor === proyectoPuesto) ? proyectoPuesto : TODOS;
  const nombreDelElegido = nombreDeLoElegido(proyecto, opciones);
  const delElegido = visibles.filter(s => delProyecto(s, proyecto));
  // El estado elegido se suelta al cambiar de proyecto: puede no haber ninguno así en el otro.
  const elegirProyecto = valor => { setProyectoPuesto(valor); setEstadoF(""); };
  // Las proformas siguen siendo de los proyectos en los que uno está, como antes.
  const leadDeProformas = misProyectos.some(p => String(p.id) === proyecto) ? Number(proyecto) : null;

  // Las cuatro preguntas que uno se hace todos los días, y "todas" para el
  // resto. Antes "aprobadas" y "pagadas" había que buscarlas en la lista.
  //
  // Pagada no sale de `estado` sino de `pagado_at`: pagar no es un paso del
  // flujo —se paga antes, durante o después de recibir—, así que una compra
  // pagada puede estar en cualquier estado y aun así es lo que uno busca
  // cuando pregunta "¿qué ya pagamos?".
  const CUADROS = [
    { id: "mias",      label: "Me toca a mí", filtra: s => (ABIERTAS.concat("borrador").includes(s.estado) || pendientesDe(s).length > 0) && meToca(s) },
    { id: "abiertas",  label: "Abiertas",     filtra: s => ABIERTAS.includes(s.estado) || s.estado === "borrador" },
    { id: "aprobadas", label: "Aprobadas",    filtra: s => s.estado === "aprobada" },
    // DEVUELTAS. Es la cola que de verdad se atasca: un pedido rebotado no le
    // aparece a nadie como urgente y se queda vivo para siempre. Sin una ficha
    // propia había que acordarse de que existen.
    { id: "devueltas", label: "Devueltas",    filtra: s => s.estado === "requiere_info" },
    { id: "pagadas",   label: "Pagadas",      filtra: s => !!s.pagado_at },
    // COMPRADAS O RECIBIDAS QUE NO ESTÁN CERRADAS (Hernán, 28/11/2026: «que
    // no esté cerrada aún la compra, que salga que tiene algo pendiente»).
    { id: "pendientes", label: "Con pendientes", filtra: tienePendiente },
    { id: "todas",     label: "Todas",        filtra: () => true },
  ];
  const cuadro = CUADROS.find(c => c.id === filtro) || CUADROS[0];
  const base = delElegido.filter(cuadro.filtra);
  // El estado y el buscador se aplican encima, no en vez de: "aprobadas de
  // Disensa por más de 500" es una sola pregunta, no tres pantallas.
  const porEstado = estadoF ? base.filter(s => s.estado === estadoF) : base;
  // POR SU NÚMERO (Hernán, 26/11/2026: «las compras deberían tener un número
  // de ID para identificarlas»): escribir «37» o «N° 37» trae esa compra
  // primero, y después lo que el buscador encuentre como siempre.
  // Y POR SU CÓDIGO: «TR52», «ODC6», «CC9», «PL2» traen las órdenes de esa
  // transacción, de esa caja o de esa planilla.
  const codigos = codigosEnLaBusqueda(busca?.texto);
  const porTexto = codigos
    ? filtrarGastos(porEstado.filter(s => esLaBuscada(trazas[s.id], codigos, unidas)), { ...busca, texto: codigos.resto }, ["proveedor", "descripcion", "solicitante_nombre", "destino"])
    : filtrarGastos(porEstado, busca, ["proveedor", "descripcion", "solicitante_nombre", "destino"]);
  const elNumero = numeroBuscado(busca?.texto);
  const porNumero = elNumero == null ? [] : porEstado.filter(s => Number(s.id) === elNumero);
  const listas = porNumero.length ? [...porNumero, ...porTexto.filter(s => Number(s.id) !== elNumero)] : porTexto;
  const sumaListas = sumar(listas);

  const esParaMi = s => (ABIERTAS.includes(s.estado) || s.estado === "borrador" || pendientesDe(s).length > 0) && meToca(s);
  const pendientesMias = delElegido.filter(esParaMi).length;
  // Lo que le toca y quedó fuera del proyecto elegido: se avisa, para que mirar una obra no esconda lo de las otras.
  const meTocanEnOtros = proyecto === TODOS ? 0 : visibles.filter(esParaMi).length - pendientesMias;
  const filtrando = !!estadoF || !!(busca?.texto || "").trim() || !!busca?.min || !!busca?.max;
  // Los estados que quedan por mirar dentro de lo elegido. Los que ya son un
  // cuadro de arriba no se repiten acá: dos fichas que hacen lo mismo en la
  // misma pantalla obligan a preguntarse en qué se diferencian.
  const YA_ARRIBA = ["aprobada"];

  const fila = { display: "grid", gridTemplateColumns: "minmax(160px,2fr) minmax(110px,1fr) 130px 90px", gap: 10, alignItems: "center", padding: "10px 12px", borderTop: `1px solid ${colors.neutralSoft}`, cursor: "pointer" };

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
          const n = id === "mias" ? pendientesMias : delElegido.filter(c.filtra).length;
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

      {/* Los estados que de verdad hay, con cuántos: una ficha "Pagadas 0" es
          una ficha que se toca una vez para descubrir que no hay nada. */}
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

      {(base.length > 0 || !!estadoF) && (
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginBottom: 10 }}>
          {Object.entries(ESTADOS)
            .filter(([id]) => !YA_ARRIBA.includes(id))
            .map(([id, e]) => [id, e, base.filter(s => s.estado === id).length])
            .filter(([id, , n]) => n > 0 || estadoF === id)
            .map(([id, e, n]) => {
              const puesto = estadoF === id;
              return (
                <button key={id} onClick={() => setEstadoF(puesto ? "" : id)}
                  style={{ border: `1px solid ${puesto ? e.color : colors.border}`,
                    background: puesto ? e.color : "#fff", color: puesto ? "#fff" : e.color,
                    borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 600,
                    cursor: "pointer", fontFamily: colors.font, whiteSpace: "nowrap" }}>
                  {e.label} <span style={{ opacity: 0.75, fontWeight: 400 }}>{n}</span>
                </button>
              );
            })}
        </div>
      )}

      <BuscadorDeGastos filas={porEstado} filtro={busca} setFiltro={setBusca}
        total={sumaListas} cuantos={listas.length} etiqueta="pedidos" />

      {cargando ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 0", fontSize: 13 }}>Cargando…</div>
      ) : !listas.length ? (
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
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, overflow: "hidden" }}>
          {listas.map(s => {
            const e = ESTADOS[s.estado] || ESTADOS.borrador;
            return (
              <div key={s.id} style={fila} onClick={() => setAbierta(s)}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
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
                <div style={{ fontSize: 12, color: colors.inkSoft, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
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
                    ) : (
                      <span style={{ color: colors.warning }}>sin asignar</span>
                    )}
                  </div>
                  {trazas[s.id] && <div><Traza t={trazas[s.id]} /></div>}
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: e.color }}>
                  {e.label}
                  {/* Pagado no es un paso del flujo sino una marca al costado:
                      se paga antes, durante o después de recibir. */}
                  {s.pagado_at && <span style={{ color: colors.success, marginLeft: 5 }}>· PAGADO</span>}
                  {/* A quién espera. La devuelta que ya tiene su cotización nueva espera a quien da el visto, no a quien la pidió. */}
                  {e.quien && !s.pagado_at && <span style={{ color: colors.muted, fontWeight: 400 }}> · {conNueva.has(s.id) ? "quien da el visto" : e.quien}</span>}
                  {/* Devuelta, pero ya llegó la cotización que se pidió y nadie la reenvió. */}
                  {tienePendiente(s) && (
                    <div className="compra-con-pendiente" style={{ color: colors.warning, fontWeight: 600, fontSize: 10.5 }}>
                      {pendientesDe(s).length
                        ? `pendiente: ${pendientesDe(s).map(p => TIPOS_PENDIENTE[p.tipo]?.corto || "pendiente").join(", ")}${pendientesDe(s)[0].para_nombre ? ` · ${pendientesDe(s)[0].para_nombre}` : ""}`
                        : faltaSolo(s).toLowerCase()}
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

                    El estimado se muestra igual, en gris y con una "e": es un
                    número menos firme, pero un número. Esconderlo no lo hace
                    más exacto, solo lo hace invisible. */}
                <div style={{ textAlign: "right", fontSize: 12, whiteSpace: "nowrap" }}>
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
                        {firme ? "" : <span style={{ fontSize: 9.5, marginLeft: 2 }}>e</span>}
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

      {(abierta || nueva) && (
        <ModalSolicitud solicitud={abierta} proyectos={misProyectos} users={users} currentUser={currentUser} puede={puede}
          onCerrar={() => { setAbierta(null); setNueva(false); }}
          onCambio={() => { cargar(); }} />
      )}
    </div>
  );
}
