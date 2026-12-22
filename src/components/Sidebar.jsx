import { useEffect, useRef, useState } from "react";
import { ListTodo, Wallet, HardHat, PiggyBank, Target, ShoppingCart, BookOpen, ClipboardList,
  GanttChartSquare, MoreHorizontal, X, FileSignature, Hammer, FolderOpen, ChevronDown, Building2, MessageCircleQuestion, ListChecks, FileSpreadsheet, PackageCheck } from "lucide-react";
import { rolInfo } from "../lib/roles";
import { tieneElPunchList } from "../modules/observaciones/entrega/listaDeEntrega";
import { colors } from "../theme/colors";
import Avatar from "./ui/Avatar";

// El menú de la izquierda.
//
// Era un riel de iconos sin nombre: hay que acordarse de que el casco es
// Control de Obra y el chanchito la caja chica, y cada vez que entra alguien
// nuevo hay que explicárselo. Ahora cada cosa dice cómo se llama.
//
// Y va agrupado como fluye el trabajo, que es la misma cadena que sostiene
// FOREMAN por dentro: el proyecto nace en el pipeline, se le hace un
// presupuesto, y si se aprueba pasa a la obra —donde se controla la plata, se
// escribe el libro, se pide material y se rinde la caja—. Un menú ordenado por
// esa historia se aprende solo; uno ordenado por cuándo se programó cada
// módulo, no.

/**
 * Los cuatro que van en la barra del teléfono, según el rol.
 *
 * EN EL TELÉFONO NO ENTRAN DIEZ. La barra de abajo los reparte parejo: con
 * diez, en una pantalla de 375 píxeles, cada botón mide 37 — y el mínimo para
 * acertarle con el dedo son 44. Errarle no es mala suerte, es lo que tiene que
 * pasar. Con cuatro y un "Más" cada uno mide 75.
 *
 * Cuáles cuatro depende de en qué anda cada uno: el residente vive en el libro
 * y en las observaciones, administración en compras y caja, y quien dirige
 * mira el control y el cronograma. Poner los mismos cuatro para todos sería
 * acertar para uno y fallar para los otros tres.
 *
 * FIJOS, no los más usados. Una barra que se reordena sola obliga a mirar
 * antes de tocar, y entonces deja de ser una barra: la memoria del pulgar es
 * la mitad de para qué sirve.
 */
const EN_LA_BARRA = {
  owner:         ["tareas", "controlObra", "cronograma", "compras"],
  gerente:       ["tareas", "controlObra", "cronograma", "compras"],
  assistant:     ["tareas", "compras", "cajaChica", "controlObra"],
  residente:     ["libro", "observaciones", "compras", "tareas"],
  arquitecto:    ["tareas", "presupuestos", "controlObra", "observaciones"],
  arquitecto_jr: ["tareas", "presupuestos", "observaciones", "libro"],
  conductor:     ["tareas", "compras", "cajaChica", "observaciones"],
  ehs:           ["libro"],
};

/** ¿A esta caja que se desliza le queda algo abajo, sin ver? */
const quedaAbajo = caja => !!caja && caja.scrollHeight - caja.scrollTop - caja.clientHeight > 8;

export default function Sidebar({ puede, usuario, empresa, vista, setVista, admin, verPipeline, pendientes = {} }) {
  // El cajón con todo lo demás, en el teléfono.
  const [verTodo, setVerTodo] = useState(false);
  // Y si el cajón no entra entero (el teléfono acostado), abajo lo dice. Se
  // mira al abrirlo, al deslizar y cuando la pantalla cambia de tamaño, que es
  // lo que pasa al girar el teléfono.
  const listaDelCajon = useRef(null);
  const [hayMasAbajo, setHayMasAbajo] = useState(false);
  useEffect(() => {
    if (!verTodo) return undefined;
    const mirar = () => setHayMasAbajo(quedaAbajo(listaDelCajon.current));
    mirar();
    window.addEventListener("resize", mirar);
    return () => window.removeEventListener("resize", mirar);
  }, [verTodo]);
  // En el teléfono la barra es de abajo y hay siete: ahí "Control de Obra" no
  // entra y empuja a los de al lado. El nombre corto es para esa barra, y solo
  // para esa: en la computadora se lee el completo.
  // Cuántas cosas esperan a esta persona en cada módulo. Va en el menú y no en
  // un correo: las observaciones de una obra son muchas y por goteo, y un
  // correo por cada una se vuelve ruido que se archiva sin leer. El número al
  // lado del nombre está cuando uno mira, y no cuando al sistema se le ocurre.
  // Los módulos se DESCRIBEN acá y se dibujan en dos lados: la barra y el
  // cajón de "Más". Antes `item()` devolvía el botón ya hecho y el cajón tenía
  // que ir a buscarle el icono adentro del JSX, que funciona hasta que alguien
  // le agrega un elemento y deja de funcionar sin que nadie entienda por qué.
  const item = (v, label, Icon, corto = label) => ({ v, label, Icon, corto });

  const Boton = ({ m }) => (
    <button
      onClick={() => setVista(m.v)}
      title={m.label}
      className={`app-nav-item ${enBarra.includes(m.v) ? "nav-en-barra" : "nav-escondido"}`}
      style={{
        border: "none", cursor: "pointer", textAlign: "left",
        background: vista === m.v ? colors.brandSoft : "transparent",
        color: vista === m.v ? colors.brand : colors.inkSoft,
        fontWeight: vista === m.v ? 600 : 500,
        fontFamily: colors.font, borderRadius: colors.radiusMd,
      }}
    >
      <m.Icon size={17} strokeWidth={vista === m.v ? 2.2 : 1.8} style={{ flexShrink: 0 }} />
      <span className="app-nav-label">{m.label}</span>
      <span className="app-nav-corto">{m.corto}</span>
      {pendientes[m.v] > 0 && (
        <span style={{ marginLeft: "auto", background: colors.warning, color: "#fff", borderRadius: 10,
          minWidth: 18, height: 18, padding: "0 5px", fontSize: 10.5, fontWeight: 700,
          display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          {pendientes[m.v] > 99 ? "99+" : pendientes[m.v]}
        </span>
      )}
    </button>
  );

  // Cada grupo con lo que de verdad tenga: un título sobre un hueco es peor
  // que no tener título.
  const grupos = [
    // Oficina va acá arriba porque no es de ningún proyecto ni de ninguna obra
    // (Hernán, 12/12/2026: «Es otro módulo. No se mezcla con órdenes de compra
    // de proyectos»). Y en el cajón del teléfono queda al lado de Tablero, en la
    // media fila que sobraba: un grupo nuevo no entraba en el más chico.
    [null, [
      puede("tareas.ver") && item("tareas", "Tablero", ListTodo),
      puede("oficina.ver") && item("oficina", "Oficina", Building2),
    ]],
    ["PROYECTOS", [
      verPipeline && item("leads", "Pipeline", Target),
      // Lo aprobado ya no está en el pipeline: tiene su lista, con la ficha de
      // cada proyecto armada sola.
      verPipeline && item("enMarcha", "En marcha", Hammer, "Marcha"),
      puede("presupuestos.ver") && item("presupuestos", "Presupuestos", Wallet, "Presup."),
    ]],
    ["OBRA", [
      puede("controlObra.ver") && item("controlObra", "Control de Obra", HardHat, "Obra"),
      puede("libro.ver") && item("libro", "Libro de Obra", BookOpen, "Libro"),
      puede("cronograma.ver") && item("cronograma", "Cronograma", GanttChartSquare, "Crono."),
      puede("manoObra.ver") && item("manoObra", "Mano de obra", HardHat, "Personal"),
      puede("actas.ver") && item("actas", "Actas de reunión", FileSignature, "Actas"),
      puede("compras.ver") && item("compras", "Órdenes de compra", ShoppingCart, "O. compra"),
      puede("liquidaciones.ver") && item("liquidaciones", "Liquidaciones", FileSpreadsheet, "Liquid."),
      puede("cajaChica.ver") && item("cajaChica", "Caja Chica", PiggyBank, "Caja"),
    ]],
    // El CDE: la gestión técnica. Documentos va escondido detrás de un permiso
    // por persona mientras se construye, módulo por módulo.
    // Observaciones es del CDE (Hernán, 10/12/2026: «Bajá las observaciones al
    // módulo CDE de gestión. Es parte de CDE, no de Admin»): la sigue viendo
    // quien ya la veía, con su permiso de siempre; lo nuevo de adentro —los
    // planos con sus pines y su mark-up— va detrás del permiso del CDE.
    ["GESTIÓN TÉCNICA", [
      puede("cde.ver") && item("documentos", "Documentos", FolderOpen, "Docs"),
      puede("observaciones.ver") && item("observaciones", "Observaciones", ClipboardList, "Observ."),
      // EL PUNCH LIST (la lista de entrega) TIENE SU ENTRADA (Hernán, 16/12/2026: «quería decir que lo pongas
      // en el menú principal… Digamos que las observaciones son internas o con el cliente en recorrido. Punch
      // list tiene otro esquema distinto»). Estaba adentro de Observaciones, como un tipo más de recorrido, y
      // no se lo encontraba. Es del CDE: va detrás de su permiso. Quien tiene algún punto a su cargo lo ve
      // contado acá, no en Observaciones.
      // Desde el 22/12/2026 lo abre también su interruptor propio, «…o solo el punch list» (Hernán: «el punch
      // list lo debe ver el residente como opción en ajustes»): a esa persona le sale esta entrada y ninguna
      // otra del CDE.
      tieneElPunchList(puede) && item("punchList", "Punch list", ListChecks, "Punch"),
      // LA APROBACIÓN DE MATERIALES (Hernán, 17/12/2026: «siguiente tema de el prompt CDE?»; es su módulo 4).
      // Va debajo de «Punch list» y detrás del permiso del CDE. El número: los que esperan algo de quien
      // mira —los que le toca revisar y los que le devolvieron para reenviar—. En el cajón del teléfono
      // queda al lado de «Punch list», en la media fila que sobraba: el cajón no crece.
      puede("cde.ver") && item("materiales", "Materiales", PackageCheck, "Material."),
      // Las consultas al diseñador (Hernán, 12/12/2026) van adentro de Observaciones, como una pestaña
      // más de cada proyecto (14/12/2026: de tres maneras dibujadas, «La A»): las que esperan algo de
      // quien mira se suman al número de Observaciones. Esta entrada queda solo para quien tiene el
      // CDE y no ve Observaciones: si no, no tendría por dónde entrar. Nunca salen las dos juntas.
      puede("cde.ver") && !puede("observaciones.ver") && item("consultas", "Consultas", MessageCircleQuestion, "Consultas"),
    ]],
  ].map(([titulo, hijos]) => [titulo, hijos.filter(Boolean)]).filter(([, hijos]) => hijos.length);

  // Qué módulos tiene esta persona, en el orden del menú.
  const todos = grupos.flatMap(([, hijos]) => hijos).map(m => m.v);
  const preferidos = (EN_LA_BARRA[usuario.role] || []).filter(v => todos.includes(v));
  // Si el rol no llena los cuatro —porque no tiene permiso para alguno— se
  // completan con los primeros que sí tenga: una barra con tres botones y un
  // hueco se ve rota.
  const enBarra = [...preferidos, ...todos.filter(v => !preferidos.includes(v))].slice(0, 4);
  const escondidos = todos.filter(v => !enBarra.includes(v));
  // Si lo que quedó escondido tiene algo esperando, el botón "Más" lo dice: un
  // pendiente que nadie ve es un pendiente que no existe.
  const pendientesEscondidos = escondidos.reduce((t, v) => t + (pendientes[v] || 0), 0);

  return (
    <div className="app-sidebar" style={{ background: colors.surface, flexShrink: 0 }}>
      <div className="app-sidebar-logo">
        <div style={{ width: 34, height: 34, borderRadius: 9, background: colors.brand, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <span style={{ color: "#fff", fontSize: 17, fontWeight: 700 }}>F</span>
        </div>
        <div className="app-nav-label" style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: colors.ink, letterSpacing: 0.3 }}>FOREMAN</div>
          <div style={{ fontSize: 10, color: colors.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {empresa?.nombre || "HCA Studio"}
          </div>
        </div>
      </div>

      {/* En la computadora van todos, agrupados. En el teléfono, el CSS
          esconde los que no están en la barra y muestra el botón "Más". */}
      {grupos.map(([titulo, hijos]) => (
        <div key={titulo || "inicio"} className="app-nav-grupo">
          {titulo && <div className="app-nav-titulo">{titulo}</div>}
          {hijos.map(m => <Boton key={m.v} m={m} />)}
        </div>
      ))}

      {/* EL BOTÓN "MÁS", solo en el teléfono. */}
      {escondidos.length > 0 && (
        <button onClick={() => setVerTodo(true)} className="app-nav-item nav-mas"
          style={{ border: "none", cursor: "pointer", background: "transparent", color: colors.inkSoft,
            fontWeight: 500, fontFamily: colors.font, borderRadius: colors.radiusMd, position: "relative" }}>
          <MoreHorizontal size={17} strokeWidth={1.8} style={{ flexShrink: 0 }} />
          <span className="app-nav-corto">Más</span>
          {pendientesEscondidos > 0 && (
            <span style={{ position: "absolute", top: 2, right: "50%", marginRight: -18,
              background: colors.warning, color: "#fff", borderRadius: 10, minWidth: 16, height: 16,
              padding: "0 4px", fontSize: 9.5, fontWeight: 700, display: "inline-flex",
              alignItems: "center", justifyContent: "center" }}>
              {pendientesEscondidos > 99 ? "99+" : pendientesEscondidos}
            </span>
          )}
        </button>
      )}

      {/* EL CAJÓN CON TODO, cuando se toca "Más".
          Botones altos y el nombre completo, para tocar sin errarle. Se cierra
          al elegir.

          DE A DOS POR FILA (Hernán, 11/12/2026: «En móvil no se ve completo el
          menú de opciones de observaciones»; entre dos dibujadas eligió esta).
          Era una lista de una columna con tope en el 80% del alto. Con las
          trece secciones del Director medía 722, y de un teléfono se ven entre
          450 y 675: lo último —Gestión técnica, con Documentos y
          Observaciones— quedaba abajo, y nada decía que había que deslizar. En
          un teléfono de 390 × 844 lo único cortado era, justo, Observaciones.
          De a dos mide 500 y entra entero desde el teléfono más chico
          (320 × 568). Los grupos, los nombres y el orden son los de siempre.

          Y el tope ya no es el 80% del alto, sino la pantalla menos una franja
          arriba: el alto que sobra se usa. Va en `%` del fondo y no en `vh`,
          que en el Safari del iPhone cuenta también lo que tapa su barra. */}
      {verTodo && (
        <div onClick={() => setVerTodo(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.45)", zIndex: 120,
            display: "flex", alignItems: "flex-end" }}>
          <div onClick={e => e.stopPropagation()}
            style={{ position: "relative", background: colors.surface, width: "100%", borderTopLeftRadius: 18,
              borderTopRightRadius: 18, maxHeight: "calc(100% - 24px)", display: "flex",
              flexDirection: "column", overflow: "hidden" }}>
            <div ref={listaDelCajon} onScroll={e => setHayMasAbajo(quedaAbajo(e.currentTarget))}
              style={{ padding: "10px 12px 22px", overflowY: "auto", minHeight: 0 }}>
              <div style={{ display: "flex", alignItems: "center", padding: "4px 6px 10px" }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}>Ir a…</span>
                <button onClick={() => setVerTodo(false)} aria-label="Cerrar"
                  style={{ marginLeft: "auto", background: colors.neutralSoft, border: "none",
                    borderRadius: 8, width: 30, height: 30, color: colors.inkSoft, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <X size={15} />
                </button>
              </div>
              {grupos.map(([titulo, hijos]) => (
                <div key={titulo || "inicio"}>
                  {titulo && (
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted,
                      letterSpacing: 0.5, padding: "9px 6px 4px" }}>{titulo}</div>
                  )}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 6 }}>
                    {hijos.map(m => {
                      const esperan = pendientes[m.v] > 0 ? pendientes[m.v] : 0;
                      return (
                        <button key={m.v} onClick={() => { setVista(m.v); setVerTodo(false); }}
                          // El número va sobre el dibujito: sin esto se leería «2 Observaciones».
                          aria-label={esperan ? `${m.label}, ${esperan} ${esperan === 1 ? "pendiente" : "pendientes"}` : undefined}
                          style={{ width: "100%", minWidth: 0, display: "flex", alignItems: "center", gap: 8,
                            // EL ALTO DE SIEMPRE (44), pero como mínimo y con poco relleno. Media fila
                            // son 165 en un teléfono angosto, y «Órdenes de compra» pide 170: baja a un
                            // segundo renglón DENTRO del mismo alto (dos renglones de 17 y 10 de
                            // relleno son 44). La fila no crece ni empuja a las de abajo.
                            padding: "5px 6px", minHeight: 44, lineHeight: "17px",
                            border: "none", borderRadius: colors.radiusMd,
                            background: vista === m.v ? colors.brandSoft : "transparent",
                            color: vista === m.v ? colors.brand : colors.ink,
                            fontWeight: vista === m.v ? 600 : 500,
                            // En el teléfono más angosto (320) media fila son 145, y «Observaciones»
                            // en negrita, que es una sola palabra y no tiene por dónde bajar, no
                            // entra con la letra en 14. Ahí es de 13; de 360 para arriba, de 14.
                            fontSize: "clamp(13px, 3.9vw, 14px)",
                            fontFamily: colors.font, cursor: "pointer", textAlign: "left" }}>
                          {/* CUÁNTO ESPERA, SOBRE EL DIBUJITO, como en el botón "Más" de la barra.
                              En la lista de antes iba al final del renglón, que sobraba ancho. De a
                              dos no sobra: «Observaciones» con su número al lado pide 172, y media
                              fila tiene 165. Arriba del dibujito no le quita lugar al nombre. */}
                          <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
                            <m.Icon size={18} />
                            {esperan > 0 && (
                              <span style={{ position: "absolute", top: -8, right: -4, background: colors.warning,
                                color: "#fff", borderRadius: 9, minWidth: 16, height: 16, padding: "0 4px",
                                boxSizing: "border-box", fontSize: 9.5, lineHeight: 1, fontWeight: 700,
                                display: "inline-flex", alignItems: "center", justifyContent: "center",
                                boxShadow: `0 0 0 1.5px ${vista === m.v ? colors.brandSoft : colors.surface}` }}>
                                {esperan > 99 ? "99+" : esperan}
                              </span>
                            )}
                          </span>
                          <span style={{ minWidth: 0 }}>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {/* SI NO ENTRA ENTERO, LO DICE. Con el teléfono acostado quedan 351 de
                alto para 500: ahí sí hay que deslizar, y que se sepa. Es un cartel
                y no un botón: no se toca, lo que se desliza es la lista. */}
            {hayMasAbajo && (
              <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 54, pointerEvents: "none",
                background: `linear-gradient(to bottom, rgba(255,255,255,0), ${colors.surface} 62%)`,
                display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 8 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, background: colors.ink,
                  color: "#fff", borderRadius: 999, padding: "4px 11px 4px 9px", fontSize: 11.5, fontWeight: 600,
                  fontFamily: colors.font, boxShadow: "0 2px 6px rgba(0,0,0,.25)" }}>
                  <ChevronDown size={14} /> Hay más abajo
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="app-sidebar-spacer" style={{ flex: 1 }} />

      <div className="app-sidebar-profile" title={`${usuario.name} · ${rolInfo(usuario.role).label}`}>
        <Avatar name={usuario.name} size={28} color={usuario.color || colors.brand} />
        <div className="app-nav-label" style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: colors.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {usuario.name}
          </div>
          <div style={{ fontSize: 10, color: colors.muted }}>{rolInfo(usuario.role).label}</div>
          {/* QUÉ VERSIÓN ESTÁS VIENDO.
              "Sigue igual" y "ya está cargada la actualización" son la misma
              pregunta, y sin esto no se puede contestar: desde adentro del
              navegador no hay forma de saber si lo que se está mirando es el
              código de hoy o el del martes que quedó en la memoria. Acá está
              el commit y la hora del despliegue. Si no coincide con lo que
              acaba de salir, es la pantalla vieja y hay que recargar fuerte,
              y eso se ve en un segundo en vez de perderse una tarde. */}
          <div title="Versión que está corriendo en esta pantalla. Si no es la última, recargá con Cmd+Shift+R."
            style={{ fontSize: 9, color: colors.border, fontFamily: "ui-monospace, monospace", marginTop: 1 }}>
            {process.env.REACT_APP_BUILD || "dev"}
          </div>
        </div>
      </div>
    </div>
  );
}
