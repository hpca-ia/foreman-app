import { supabase } from "./supabase";

// Catálogo de permisos. Es lo que el Director ve como lista de interruptores
// en Ajustes, así que los textos son los que él lee: nada de jerga.
//
// Estos interruptores son la PUERTA DEL EDIFICIO: deciden si alguien ve el
// botón de un módulo. A qué proyectos entra adentro de ese módulo —y si toca o
// solo mira— se decide en Ajustes → Proyectos, proyecto por proyecto. Prender
// "Presupuestos" acá no abre todos los presupuestos de la oficina: abre la
// pantalla, y adentro salen los de sus proyectos. La única excepción está
// abajo, "Entra a todos los proyectos".
export const GRUPOS_PERMISOS = [
  {
    titulo: "A qué módulos entra",
    permisos: [
      { id: "tareas.ver", label: "Tablero", nota: "Sus tareas, reuniones y gestiones. Apagado, la persona entra directo al primer módulo que sí tenga: es lo que hace falta para alguien que solo rinde caja chica" },
      { id: "presupuestos.ver", label: "Presupuestos", nota: "Solo los de sus proyectos, con el nivel que le hayas dado en cada uno" },
      { id: "controlObra.ver", label: "Control de Obra", nota: "Solo las obras de sus proyectos" },
      // Módulo aparte de Control de Obra a propósito: uno habla de plata y el
      // otro de tiempo, y son dos idiomas. Hay gente que necesita uno y no el
      // otro — el cliente y el residente miran el cronograma; la
      // administración, el control.
      { id: "cronograma.ver", label: "Cronograma", nota: "Qué se hace, cuándo, y qué no puede esperar. Con la ruta crítica marcada" },
      { id: "manoObra.ver", label: "Mano de obra", nota: "La asistencia del día y el rol de pagos. El residente anota, la administración paga" },
      // Colgados de Control de Obra y no en un grupo aparte: es donde uno los
      // va a buscar. Entrar a la obra no es lo mismo que ver con qué plata se
      // hace — un residente controla el avance de su obra sin tener por qué
      // saber cuánto anticipó el cliente ni cuánto se le debe a cada proveedor.
      { id: "fondos.ver", sangria: true, label: "…y la caja del proyecto", nota: "La pestaña con los anticipos del cliente, cuánto queda y en qué planilla la caja se quedó corta" },
      { id: "proveedores.ver", sangria: true, label: "…y a quién le debemos", nota: "La pestaña con lo pagado y lo pendiente de cada proveedor" },
      { id: "cajaChica.ver", label: "Caja Chica" },
      { id: "cajaChica.administrar", sangria: true, label: "…y corregirla o borrarla",
        nota: "Arreglar el proyecto de una caja mal creada, corregir un anticipo mal cargado, y borrar una caja entera. Es administración, no uso diario" },
      // La base también lo comprueba (migración 219): apagado, las cuentas y los
      // préstamos de la central no salen ni por fuera de la pantalla.
      { id: "oficina.ver", label: "Oficina", nota: "Los gastos y los sueldos de HCARQ, lo que quedó por pagar de proyectos cerrados, su cuenta central y los préstamos con los proyectos, el director y los externos. Muestra cuánto gana cada uno. De fábrica, solo el Director y Admin" },
      { id: "compras.ver", label: "Órdenes de compra", nota: "Pedir lo que hace falta en obra y seguir en qué va" },
      // LIQUIDACIONES A PROVEEDORES (fase 1a). Nace apagado para todos, como el
      // CDE: no está en ningún POR_DEFECTO. Hernán, 20/12/2026: «solo lo veo yo».
      // La base también lo comprueba (migración 237, liquidaciones_puede).
      { id: "liquidaciones.ver", label: "Liquidaciones", nota: "Los contratos de cada proveedor o subcontratista y sus planillas de liquidación, con su anticipo y su garantía. Carga la planilla y la envía; el visto del residente lo da el residente. En construcción: prendelo solo a quien lo vaya a probar" },
      { id: "liquidaciones.aprobar", sangria: true, label: "…y dar el visto de la oficina",
        nota: "Revisar la planilla que ya aprobó el residente, aprobar el precio de los trabajos adicionales y dejarla lista para pago" },
      { id: "libro.ver", label: "Libro de Obra", nota: "El registro diario de la obra: quién estuvo, qué se hizo, qué llegó. Solo el de sus proyectos" },
      { id: "libro.reabrir", sangria: true, label: "…y volver a abrir un día cerrado",
        nota: "Para completar o corregir lo que faltó. Queda escrito en el libro quién lo reabrió y por qué, así que no es un permiso para repartir" },
      { id: "actas.ver", label: "Actas de reunión", nota: "Lo que se decidió en la reunión de obra, con sus compromisos. Se envía firmada a los correos" },
      // Separado de escribirla, igual que el visto de una compra: el acta la
      // escribe quien lleva la obra, pero el documento que sale con el nombre
      // de la empresa —y que el cliente va a oponer después— lo aprueba quien
      // responde por ella.
      { id: "actas.aprobar", label: "Dar el visto y enviar un acta", nota: "Aprobar el acta y mandarla a los correos de los asistentes. Después de enviada no se modifica" },
      // Dos cosas que hasta hoy hacía un solo interruptor, y por eso no se
      // podía pedir una sin la otra: ver el embudo comercial, y entrar a todos
      // los proyectos. Un arquitecto puede necesitar lo primero sin lo
      // segundo, y un residente no necesita ninguna de las dos.
      { id: "pipeline.ver", label: "Pipeline", nota: "El embudo comercial: qué se está persiguiendo y en qué etapa va cada cosa. Es de dirección, gerencia y los arquitectos que llevan propuestas" },
      // EL CDE NACE APAGADO PARA TODOS LOS ROLES. Hernán, 1/12/2026: «los módulos
      // del CDE van ocultos detrás de un interruptor por usuario (al inicio solo
      // para mí)». No está en ningún POR_DEFECTO a propósito: lo que no está,
      // es apagado. Se le prende a cada persona en su ficha de permisos.
      { id: "cde.ver", label: "Gestión técnica (CDE)", nota: "Los documentos de cada proyecto, con sus revisiones; las consultas al diseñador; el punch list (la lista de entrega), con su entrada en el menú; la aprobación de materiales; y, en Observaciones, los planos con sus pines y su mark-up. En construcción: prendelo solo a quien lo vaya a probar" },
      // EL PUNCH LIST TIENE ADEMÁS SU INTERRUPTOR (Hernán, 22/12/2026: «el punch
      // list lo debe ver el residente como opción en ajustes»). Abre solo eso: su
      // entrada en el menú, sin los documentos, las consultas, los materiales ni
      // la pestaña «Planos». Apagado para todos los cargos, como el de arriba —no
      // está en ningún POR_DEFECTO—: se le prende al cargo Residente o a una
      // persona. Quien ya tiene «Gestión técnica (CDE)» no lo necesita: la regla
      // es entrega/listaDeEntrega.js → tieneElPunchList.
      { id: "cde.punchList", sangria: true, label: "…o solo el punch list", nota: "La lista de entrega, con su entrada en el menú y el plano donde está marcado cada punto, sin lo demás de la gestión técnica. Para quien cierra la obra, como el residente. Con «Gestión técnica (CDE)» prendido no hace falta: ya lo incluye" },
      // Hernán, 1/12/2026: «que el equipo siempre vea solo la más actual, y a un
      // lado las previas como referencia». Prendido para la oficina y apagado
      // para la obra: con un plano reemplazado no se construye.
      // Hernán, 1/12/2026: «lo puedo aprobar yo como director, o también un
      // cliente». Apagado para todos los cargos: de fábrica aprueba solo el
      // Director, y él se lo prende a quien quiera. La base también lo comprueba
      // (migración 507).
      { id: "cde.aprobar", label: "Documentos: aprobar revisiones", nota: "Marcar una revisión como aprobada, con su nombre. Sin esto, la aprueba solo el Director (o el cliente, desde su enlace)" },
      { id: "cde.anteriores", label: "Documentos: revisiones anteriores", nota: "Abrir y descargar las revisiones que ya fueron reemplazadas. Sin esto se ve solo la vigente" },
      // Observaciones es del CDE (Hernán, 10/12/2026: «Es parte de CDE, no de
      // Admin»): en el menú va en GESTIÓN TÉCNICA. Conserva su permiso de
      // siempre, prendido para quien ya la usaba; lo nuevo de adentro (los
      // planos, el mark-up) lo abre «Gestión técnica (CDE)».
      { id: "observaciones.ver", label: "Observaciones de obra", nota: "Lo que se ve en la recorrida y hay que arreglar. Se anota con una foto y se cierra con otra" },
      { id: "ajustes.ver", label: "Ajustes", nota: "Usuarios, proyectos y datos de la empresa" },
    ],
  },
  {
    titulo: "Cuánto ve",
    // Acá había cuatro interruptores y tres no hacían nada: "todas las obras",
    // "todas las cajas chicas" y "los montos del presupuesto" se prendían y la
    // app seguía igual. Un permiso que miente es peor que no tenerlo, y además
    // los dos primeros ya los contesta Ajustes → Proyectos.
    permisos: [
      { id: "tareas.todas", label: "Las tareas de todos", nota: "Si no, solo las suyas. También le abre todos los proyectos" },
      { id: "leads.ver", label: "Entra a todos los proyectos", nota: "Para gerentes: entra a todos con nivel de editar y no hay que asignarle ninguno. Apagado, entra solo a los que le des en Ajustes → Proyectos. Es lo único que cambia CUÁNTOS ve" },
    ],
  },
  {
    titulo: "Qué puede hacer",
    permisos: [
      { id: "tareas.asignar", label: "Asignar tareas a otros" },
      { id: "tareas.fechas", label: "Mover fechas de tareas", nota: "Cambiar la fecha de una tarea, gestión o reunión ya creada. Sin esto la pone al crearla, pero después no la corre solo" },
      { id: "leads.editar", label: "Editar el pipeline", nota: "Crear proyectos, mover etapas y cargar gestiones. Sin esto los ve pero no los toca" },
      { id: "presupuestos.crear", label: "Crear y editar presupuestos", nota: "Apagado, esa persona los lee y no los toca, sea Admin o residente. También cierra la base de rubros, que es de donde salen los precios de todos" },
      { id: "obras.crear", label: "Activar una obra para controlarla" },
      // Aprobar una compra colgaba de "Asignar tareas a otros". Nunca debió:
      // son dos cosas sin relación, y alcanzaba con que alguien pudiera
      // repartir trabajo para que además se aprobara sus propios pedidos. El
      // módulo entero se apoya en que quien pide no compra y quien compra no
      // aprueba; un permiso prestado de otra cosa no sostiene eso.
      { id: "compras.aprobar", label: "Dar el visto a una compra", nota: "Aprobar o devolver lo que piden de obra. Separado a propósito de comprar: quien pide no compra y quien compra no aprueba" },
      { id: "compras.gestionar", label: "Comprar y facturar", nota: "Concretar la compra, subir la factura y asignarla a su rubro. Quien pide no compra" },
      { id: "facturas.registrar", label: "Registrar facturas y gastos" },
      { id: "planillas.cerrar", label: "Cerrar una planilla" },
      { id: "borrar.definitivo", label: "Borrar definitivamente", nota: "Solo cosas nunca usadas, como un presupuesto que quedó en borrador" },
    ],
  },
];

export const TODOS_LOS_PERMISOS = GRUPOS_PERMISOS.flatMap(g => g.permisos);

// El Director no aparece acá: siempre puede todo, por código. Si sus permisos
// fueran editables, un error de edición lo dejaría fuera de su propia app.
export const ROLES_EDITABLES = ["assistant", "gerente", "arquitecto", "arquitecto_jr", "residente", "conductor", "ehs"];

// Se usa mientras la tabla carga, y para sembrar permisos nuevos que todavía
// no existan en la base.
export const POR_DEFECTO = {
  assistant: {
    "cde.anteriores": true,
    "tareas.ver": true, "libro.ver": true, "libro.reabrir": true, "observaciones.ver": true, "actas.ver": true, "actas.aprobar": false,
    "compras.ver": true, "compras.gestionar": true,
    "compras.aprobar": false,
    "tareas.todas": true, "tareas.asignar": true, "tareas.fechas": true,
    "fondos.ver": true, "proveedores.ver": true,
    "presupuestos.ver": true, "presupuestos.crear": true,
    "controlObra.ver": true, "obras.crear": true,
    "cronograma.ver": true,
    "manoObra.ver": true,
    "facturas.registrar": true, "planillas.cerrar": true,
    "cajaChica.ver": true, "cajaChica.administrar": true, "leads.ver": true, "leads.editar": false,
    "oficina.ver": true,
    "pipeline.ver": true,
    "ajustes.ver": true,
    "borrar.definitivo": false,
  },
  gerente: {
    "cde.anteriores": true,
    "tareas.ver": true, "libro.ver": true, "libro.reabrir": true, "observaciones.ver": true, "actas.ver": true, "actas.aprobar": true,
    "compras.ver": true, "compras.gestionar": false,
    "compras.aprobar": true,
    "tareas.todas": false, "tareas.asignar": true, "tareas.fechas": true,
    "fondos.ver": true, "proveedores.ver": true,
    "presupuestos.ver": false, "presupuestos.crear": false,
    "controlObra.ver": true, "obras.crear": false,
    "cronograma.ver": true,
    "manoObra.ver": true,
    "facturas.registrar": true, "planillas.cerrar": true,
    "cajaChica.ver": true, "cajaChica.administrar": true, "leads.ver": true, "leads.editar": false,
    "pipeline.ver": true,
    "ajustes.ver": false,
    "borrar.definitivo": false,
  },
  // Arquitectura trabaja el proyecto antes de la obra: diseño, propuesta y
  // presupuesto. Del pipeline ve solo los proyectos que le tocan, no todo lo
  // comercial. Todo esto se puede cambiar en Ajustes.
  arquitecto: {
    "cde.anteriores": true,
    "tareas.ver": true, "libro.ver": true, "libro.reabrir": false, "observaciones.ver": true, "actas.ver": true, "actas.aprobar": false,
    "compras.ver": true, "compras.gestionar": false,
    "compras.aprobar": false,
    "tareas.todas": false, "tareas.asignar": true, "tareas.fechas": true,
    "fondos.ver": false, "proveedores.ver": false,
    "presupuestos.ver": true, "presupuestos.crear": true,
    "controlObra.ver": true, "obras.crear": false,
    "cronograma.ver": true,
    "manoObra.ver": false,
    "facturas.registrar": false, "planillas.cerrar": false,
    "cajaChica.ver": false, "cajaChica.administrar": false, "leads.ver": false, "leads.editar": true,
    "pipeline.ver": true,
    "ajustes.ver": false,
    "borrar.definitivo": false,
  },
  // El Jr. dibuja y ejecuta lo suyo: no asigna trabajo a otros.
  arquitecto_jr: {
    "cde.anteriores": true,
    "tareas.ver": true, "libro.ver": false, "libro.reabrir": false, "observaciones.ver": true, "actas.ver": true, "actas.aprobar": false,
    "compras.ver": false, "compras.gestionar": false,
    "compras.aprobar": false,
    "tareas.todas": false, "tareas.asignar": false, "tareas.fechas": false,
    "fondos.ver": false, "proveedores.ver": false,
    "presupuestos.ver": true, "presupuestos.crear": false,
    "controlObra.ver": true, "obras.crear": false,
    "cronograma.ver": true,
    "manoObra.ver": false,
    "facturas.registrar": false, "planillas.cerrar": false,
    "cajaChica.ver": false, "cajaChica.administrar": false, "leads.ver": false, "leads.editar": false,
    "pipeline.ver": false,
    "ajustes.ver": false,
    "borrar.definitivo": false,
  },
  // El conductor entra a una sola pantalla: su caja chica. Rinde lo que
  // gastó, sube la factura y nada más. Todo lo demás en falso a propósito —es
  // más fácil prenderle algo después que descubrir que veía de más.
  conductor: {
    "tareas.ver": false, "libro.ver": false, "libro.reabrir": false, "observaciones.ver": false, "actas.ver": false, "actas.aprobar": false,
    "compras.ver": false, "compras.gestionar": false,
    "compras.aprobar": false,
    "tareas.todas": false, "tareas.asignar": false, "tareas.fechas": false,
    "fondos.ver": false, "proveedores.ver": false,
    "presupuestos.ver": false, "presupuestos.crear": false,
    "controlObra.ver": false, "obras.crear": false,
    "cronograma.ver": false,
    "manoObra.ver": false,
    "facturas.registrar": false, "planillas.cerrar": false,
    "cajaChica.ver": true, "cajaChica.administrar": false, "leads.ver": false, "leads.editar": false,
    "pipeline.ver": false,
    "ajustes.ver": false,
    "borrar.definitivo": false,
  },
  // EHS entra a una sola cosa: su parte del libro de obra. Las charlas que
  // dio, las inspecciones, la entrega de EPP, los casi-accidentes. No cierra
  // el día —eso lo hace el residente, que es quien responde por el registro—
  // ni toca ninguna otra pantalla. Todo lo demás en falso a propósito: es más
  // fácil prenderle algo después que descubrir que veía de más.
  ehs: {
    "tareas.ver": false, "libro.ver": true, "libro.reabrir": false, "observaciones.ver": false, "actas.ver": false, "actas.aprobar": false,
    "compras.ver": false, "compras.gestionar": false,
    "compras.aprobar": false,
    "tareas.todas": false, "tareas.asignar": false, "tareas.fechas": false,
    "fondos.ver": false, "proveedores.ver": false,
    "presupuestos.ver": false, "presupuestos.crear": false,
    "controlObra.ver": false, "obras.crear": false,
    "cronograma.ver": false,
    "manoObra.ver": false,
    "facturas.registrar": false, "planillas.cerrar": false,
    "cajaChica.ver": false, "cajaChica.administrar": false, "leads.ver": false, "leads.editar": false,
    "pipeline.ver": false,
    "ajustes.ver": false,
    "borrar.definitivo": false,
  },
  // El residente vive en la obra: escribe el libro, registra las facturas y
  // pide materiales. El presupuesto de su obra lo consulta y no lo mueve —eso
  // se le da proyecto por proyecto, en Ajustes → Proyectos.
  residente: {
    "tareas.ver": true, "libro.ver": true, "libro.reabrir": false, "observaciones.ver": true, "actas.ver": true, "actas.aprobar": false,
    "compras.ver": true, "compras.gestionar": false,
    "compras.aprobar": false,
    "tareas.todas": false, "tareas.asignar": false, "tareas.fechas": false,
    "fondos.ver": false, "proveedores.ver": false,
    "presupuestos.ver": true, "presupuestos.crear": false,
    "controlObra.ver": true, "obras.crear": false,
    "cronograma.ver": true,
    "manoObra.ver": true,
    "facturas.registrar": true, "planillas.cerrar": false,
    "cajaChica.ver": true, "cajaChica.administrar": false, "leads.ver": false, "leads.editar": false,
    "pipeline.ver": false,
    "ajustes.ver": false,
    "borrar.definitivo": false,
  },
};

/** Lee la tabla y devuelve { rol: { permiso: bool } }, completando con los
 *  valores por defecto lo que todavía no esté guardado. */
export async function cargarPermisos() {
  const mapa = {};
  ROLES_EDITABLES.forEach(r => { mapa[r] = { ...POR_DEFECTO[r] }; });
  const { data, error } = await supabase.from("permisos_rol").select("rol,permiso,activo");
  if (error) return mapa;              // sin conexión se trabaja con los de fábrica
  (data || []).forEach(({ rol, permiso, activo }) => {
    if (mapa[rol]) mapa[rol][permiso] = !!activo;
  });
  return mapa;
}

export async function guardarPermiso(rol, permiso, activo) {
  return supabase.from("permisos_rol").upsert({ rol, permiso, activo }, { onConflict: "rol,permiso" });
}

/**
 * Las excepciones por persona: { usuario_id: { permiso: bool } }.
 *
 * El rol alcanza para el caso general, no para la oficina de verdad: a Camila
 * hay que dejarla ver presupuestos sin volverla gerente. Lo que no esté acá lo
 * decide su rol.
 */
export async function cargarPermisosUsuario() {
  const { data, error } = await supabase.from("usuario_permisos").select("usuario_id,permiso,activo");
  if (error) return {};
  const mapa = {};
  (data || []).forEach(({ usuario_id, permiso, activo }) => {
    (mapa[usuario_id] = mapa[usuario_id] || {})[permiso] = !!activo;
  });
  return mapa;
}

/** Poner o quitar una excepción. `null` la borra: vuelve a mandar el rol. */
export async function guardarPermisoUsuario(usuarioId, permiso, activo) {
  if (activo === null) {
    return supabase.from("usuario_permisos").delete().eq("usuario_id", usuarioId).eq("permiso", permiso);
  }
  return supabase.from("usuario_permisos").upsert({ usuario_id: usuarioId, permiso, activo }, { onConflict: "usuario_id,permiso" });
}

/**
 * `puede("cajaChica.ver")` para el usuario en sesión.
 *
 * Manda lo que se le puso a esa persona; si no se le puso nada, manda su rol.
 * El Director siempre puede: si sus permisos fueran editables, un error de
 * edición lo dejaría fuera de su propia app.
 */
/**
 * ¿Es TU trabajo? — que es otra pregunta que "¿podés?".
 *
 * El Director puede todo por código, y eso está bien para ENTRAR a cualquier
 * pantalla: si sus permisos fueran editables, un error de edición lo dejaría
 * fuera de su propia app.
 *
 * Pero una bandeja de "esto espera por vos" no pregunta quién PUEDE: pregunta
 * a quién le TOCA. Con el pase libre del Director, todo lo pendiente de la
 * oficina caía en su bandeja —incluidas las compras ya aprobadas, que ejecuta
 * quien compra— y una bandeja que siempre tiene de todo es una bandeja que se
 * aprende a ignorar. Que es lo peor que le puede pasar a un aviso.
 *
 * Acá no hay pase libre: manda lo que se le puso a esa persona y, si no se le
 * puso nada, su rol.
 */
export function crearLeToca(usuario, mapa, porUsuario = {}) {
  return permiso => {
    if (!usuario) return false;
    const suyo = porUsuario?.[usuario.id]?.[permiso];
    if (suyo !== undefined) return suyo;
    return !!mapa?.[usuario.role]?.[permiso];
  };
}

/**
 * ¿Hay alguien más en la oficina a quien le toque esto?
 *
 * La red de seguridad de `crearLeToca`: si nadie tiene el permiso, lo
 * pendiente no puede quedar esperando a nadie. Ahí vuelve a ser del Director,
 * que es quien responde por lo que no tiene dueño.
 */
export function hayQuienHaga(permiso, equipo = [], mapa = {}, porUsuario = {}, exceptoId = null) {
  return (equipo || []).some(u => {
    if (!u || u.activo === false || u.id === exceptoId) return false;
    const suyo = porUsuario?.[u.id]?.[permiso];
    if (suyo !== undefined) return suyo;
    return !!mapa?.[u.role ?? u.rol]?.[permiso];
  });
}

export function crearPuede(usuario, mapa, porUsuario = {}) {
  return permiso => {
    if (!usuario) return false;
    if (usuario.role === "owner") return true;
    const suyo = porUsuario?.[usuario.id]?.[permiso];
    if (suyo !== undefined) return suyo;
    return !!mapa?.[usuario.role]?.[permiso];
  };
}
