import { colors } from "../../theme/colors";
import { fmt } from "./calculos";
import { baseSinIva } from "./contratoDeLaObra";
import { precioFirmado } from "./rubrosVigentes.js";

/**
 * EL PRESUPUESTO COMPLETO, AL COSTADO DE LO QUE SE ESTÁ DECIDIENDO.
 *
 * Nació en Diferencias: ahí se compara una proforma renglón por renglón y hay
 * que tener el contrato a la vista —número, descripción, cantidad × unitario
 * = total, y el costo cargado si lo hay— mientras se elige contra qué rubro
 * va cada cosa. Un desplegable de doscientos rubros no sirve para eso: no se
 * ve la cantidad, no se ve el precio, y hay que saber el nombre exacto.
 *
 * Beneficios pedía lo mismo para cargar uno a mano, y la respuesta es el
 * mismo panel, no otro parecido: lo que se arregle acá se arregla en los dos.
 *
 * @param rubros     los del contrato vigente, sin ocultos ni anulados.
 * @param eligiendo  si hay algo que elegir, el objeto que lo describe (con
 *                   `descripcion` y, opcional, `paraPrecio`); con eso cada
 *                   rubro se vuelve clicable y onElegir recibe el rubro.
 * @param marcas     { [rubroId]: { texto, bloquea } }: lo que ya hay sobre
 *                   ese rubro, dicho al lado —"ya se sigue", "3 ingresos"—.
 *                   Con `bloquea` el rubro no se puede elegir: un rubro se
 *                   sigue una sola vez, aunque pueda tener varios ingresos.
 * @param debajo     { [rubroId]: { texto, alerta } }: una línea más bajo el
 *                   rubro —en Compras, la plata que le queda y cuánto le
 *                   sacaría lo que se está eligiendo—.
 *
 * ELEGIR DEL PRESUPUESTO ES ACÁ, NO EN UNA LISTA DESPLEGABLE (Hernán,
 * 12/12/2026: «siempre que se debe escoger algo del presupuesto que aparezca
 * de esa manera, es mejor que un drop-down»). Por eso también se elige un
 * capítulo entero o una agrupación entera:
 * @param onElegirCapitulo   (capitulo) => void: cada capítulo trae «todo el
 *                           capítulo, a prorrata»
 * @param agrupaciones       [{ id, codigo, nombre, grupo }] que se eligen
 *                           enteras, abajo de los rubros
 * @param onElegirAgrupacion (agrupacion) => void
 * @param debajoDeAgrupacion { [id]: { texto, alerta } }
 * @param elegido            lo que ya está elegido («rubro:12», «cap:X»,
 *                           «act:7»): se pinta
 * @param sinPrecios         sin cantidad × unitario ni costo, para quien no ve
 *                           el presupuesto: igual elige contra qué va
 *
 * LAS ÓRDENES DE CAMBIO QUE TODAVÍA NO SE APROBARON, en ámbar (Hernán,
 * 17/12/2026: «quiero poder asignar gastos a órdenes de cambio no aprobadas…
 * las puedes marcar de otro color»):
 * @param porAprobar          [{ id, codigo, titulo, estado, adiciones: [{ id, texto, monto }], valor }]
 *                            (gastosPorAprobar.js → ordenesParaGastar)
 * @param onElegirPorAprobar  ("orden" | "linea", id) => void: la orden entera
 *                            a prorrata, o una de sus adiciones
 * @param marcasPorAprobar    { [lineaId]: { texto } }
 * @param ordenEntera         false: sin «toda la orden, a prorrata» (la caja chica
 *                            no reparte: quien carga no ve lo que vale cada adición)
 */
const unitario = r => (r._contrato ? precioFirmado(r) || 0 : Number(r.cantidad) ? baseSinIva(r) / Number(r.cantidad) : 0);

export default function Presupuesto({ rubros, busca, onBusca, eligiendo, onElegir, onCerrar, marcas = {}, debajo = {},
  onElegirCapitulo = null, agrupaciones = [], onElegirAgrupacion = null, debajoDeAgrupacion = {}, elegido = null, sinPrecios = false,
  textoDelCapitulo = "todo el capítulo, a prorrata", porAprobar = [], onElegirPorAprobar = null, marcasPorAprobar = {}, ordenEntera = true }) {
  const texto = busca.trim().toLowerCase();
  const filtrados = texto
    ? rubros.filter(r => `${r.numero ?? ""} ${r.descripcion || ""} ${r.capitulo || ""}`.toLowerCase().includes(texto))
    : rubros;
  const agrupacionesQueDicen = (agrupaciones || []).filter(a => !texto
    || `${a.codigo ?? ""} ${a.nombre || ""} ${a.grupo || ""}`.toLowerCase().includes(texto));
  const pintado = { background: colors.brandSoft, boxShadow: `inset 3px 0 0 ${colors.brand}` };
  // Las órdenes por aprobar que dicen lo buscado: por su código, su título o alguna de sus adiciones.
  const ordenesQueDicen = (onElegirPorAprobar ? porAprobar || [] : [])
    .map(o => {
      if (!texto || `${o.codigo} ${o.titulo || ""}`.toLowerCase().includes(texto)) return o;
      const adiciones = o.adiciones.filter(a => String(a.texto || "").toLowerCase().includes(texto));
      return adiciones.length ? { ...o, adiciones } : null;
    })
    .filter(Boolean);
  const ambar = { background: colors.warningSoft, boxShadow: `inset 3px 0 0 ${colors.warning}` };
  const porCapitulo = [];
  for (const r of filtrados) {
    const cap = r.capitulo || "SIN CAPÍTULO";
    const ya = porCapitulo.find(x => x.capitulo === cap);
    if (ya) ya.rubros.push(r); else porCapitulo.push({ capitulo: cap, rubros: [r] });
  }
  return (
    // VIAJA CON EL QUE LEE, Y NO CON `sticky`.
    //
    // El presupuesto se abre para mirarlo MIENTRAS se decide cada diferencia, y
    // una lista de cincuenta renglones se scrollea entera: un panel que se
    // queda arriba sirve para los tres primeros y después es una columna vacía
    // al costado.
    //
    // Con `position: sticky` no alcanzaba. El contenedor de la aplicación tiene
    // `overflow-y: auto` pero crece con su contenido, así que nunca scrollea él
    // —scrollea la ventana—: para el navegador ese es igual el contenedor de
    // referencia del sticky, y un sticky anclado a algo que no se mueve no se
    // mueve nunca. Dos horas de CSS para descubrir que el culpable estaba tres
    // archivos más arriba.
    //
    // Entonces no se pega a nada: la que scrollea es la columna de las
    // diferencias, acá adentro, y esta se queda quieta al lado porque nunca se
    // fue a ningún lado.
    <div style={{ width: 320, maxWidth: "100%", flexShrink: 0, border: `1px solid ${colors.border}`,
      borderRadius: colors.radiusMd, background: colors.surface, alignSelf: "stretch",
      display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 0 }}>
      <div style={{ padding: "9px 11px", borderBottom: `1px solid ${colors.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: colors.muted, letterSpacing: 0.3, flex: 1 }}>
            EL PRESUPUESTO · {rubros.length} RUBROS{sinPrecios ? "" : " · SIN IVA"}
          </span>
          <button onClick={onCerrar}
            style={{ background: "none", border: "none", cursor: "pointer", fontFamily: colors.font,
              fontSize: 11, color: colors.brand }}>ocultar</button>
        </div>
        {/* ELEGIR EL RUBRO CORRECTO, que es la mitad del trabajo: NOVA empareja
            por descripción y "pintura de fibrocemento" calza con tres. */}
        {eligiendo && (
          <div style={{ fontSize: 11, color: colors.brand, fontWeight: 600, marginTop: 4, lineHeight: 1.4 }}>
            {eligiendo.texto ? eligiendo.texto : eligiendo.paraPrecio
              ? `Elegí el rubro cuyo precio querés cobrar por «${String(eligiendo.descripcion || "").slice(0, 40)}»`
              : `Elegí contra qué rubro se compara «${String(eligiendo.descripcion || "").slice(0, 44)}»`}
          </div>
        )}
        <input value={busca} onChange={e => onBusca(e.target.value)} placeholder="Buscar por número o descripción…"
          style={{ width: "100%", marginTop: 5, padding: "5px 8px", fontSize: 11.5, fontFamily: colors.font,
            border: `1px solid ${colors.border}`, borderRadius: colors.radiusSm, outline: "none" }} />
      </div>
      <div style={{ overflowY: "auto", padding: "4px 0" }}>
        {!filtrados.length && !agrupacionesQueDicen.length && !ordenesQueDicen.length && (
          <div style={{ padding: "10px 11px", fontSize: 11, color: colors.muted }}>
            Ningún rubro del contrato dice eso.
          </div>
        )}
        {porCapitulo.map(c => (
          <div key={c.capitulo}>
            <div className="capitulo-del-panel" style={{ padding: "5px 11px 2px", fontSize: 9.5, fontWeight: 700, color: colors.muted,
              letterSpacing: 0.3, background: colors.bg, display: "flex", alignItems: "center", gap: 6,
              ...(elegido === `cap:${c.capitulo}` ? pintado : {}) }}>
              <span style={{ flex: 1 }}>{c.capitulo}</span>
              {eligiendo && onElegirCapitulo && c.capitulo !== "SIN CAPÍTULO" && (
                <button className="elegir-capitulo" onClick={() => onElegirCapitulo(c.capitulo)}
                  style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                    fontSize: 10, fontWeight: 600, color: colors.brand, letterSpacing: 0 }}>
                  {textoDelCapitulo}
                </button>
              )}
            </div>
            {c.rubros.map(r => {
              const m = marcas[r.id] || marcas[String(r.id)];
              const elegible = !!eligiendo && !m?.bloquea;
              const d = debajo[r.id] || debajo[String(r.id)];
              return (
              <div key={r.id} className="rubro-del-panel" data-rubro={r.id}
                onClick={elegible ? () => onElegir(r) : undefined}
                title={m?.bloquea ? m.texto : undefined}
                style={{ padding: "4px 11px", fontSize: 11, lineHeight: 1.45, color: colors.inkSoft,
                  cursor: elegible ? "pointer" : "default", opacity: m?.bloquea ? 0.55 : 1,
                  borderBottom: `1px solid ${colors.neutralSoft}`, ...(elegido === `rubro:${r.id}` ? pintado : {}) }}>
                <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
                  <span style={{ color: colors.muted, minWidth: 30 }}>{r.numero ?? ""}</span>
                  <span style={{ flex: 1 }}>{r.descripcion}</span>
                  {m && (
                    <span style={{ fontSize: 9.5, fontWeight: 700, whiteSpace: "nowrap", borderRadius: 9, padding: "1px 6px",
                      color: m.bloquea ? colors.muted : colors.brand, background: m.bloquea ? colors.neutralSoft : colors.brandSoft }}>
                      {m.texto}
                    </span>
                  )}
                </div>
              {/* CANTIDAD × UNITARIO = TOTAL, que es contra lo que se compara.
                  Con el total solo no se puede decidir nada: la proforma trae
                  un unitario y una cantidad, y la pregunta es si ese unitario
                  es mejor o peor que el del contrato. El total de un rubro de
                  cien metros no se parece a nada de lo que dice el papel. */}
                {!sinPrecios && <div style={{ display: "flex", gap: 6, color: colors.muted, fontSize: 10,
                  fontVariantNumeric: "tabular-nums" }}>
                  <span style={{ minWidth: 30 }} />
                  <span>{fmt(r.cantidad)} {r.unidad || ""}</span>
                  <span>× ${fmt(unitario(r))}</span>
                  <span style={{ flex: 1, textAlign: "right", color: colors.inkSoft }}>
                    ${fmt(baseSinIva(r))}
                  </span>
                </div>}
                {!sinPrecios && Number(r.costo_unitario) > 0 && (
                  <div style={{ display: "flex", gap: 6, color: colors.muted, fontSize: 10,
                    fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ minWidth: 30 }} />
                    <span style={{ flex: 1 }}>costo cargado</span>
                    <span>× ${fmt(r.costo_unitario)}</span>
                    <span style={{ minWidth: 60, textAlign: "right" }}>
                      ${fmt(Number(r.costo_unitario) * Number(r.cantidad))}
                    </span>
                  </div>
                )}
                {d && (
                  <div style={{ display: "flex", gap: 6, fontSize: 10, fontVariantNumeric: "tabular-nums",
                    color: d.alerta ? colors.danger : colors.inkSoft, fontWeight: d.alerta ? 600 : 400 }}>
                    <span style={{ minWidth: 30 }} />
                    <span style={{ flex: 1 }}>{d.texto}</span>
                  </div>
                )}
              </div>
              );
            })}
          </div>
        ))}
        {/* LAS ÓRDENES DE CAMBIO POR APROBAR, EN ÁMBAR. Sus rubros recién
            existen cuando se aprueban; hasta entonces el gasto va a la
            partida, y ese día pasa solo al rubro que sale de ella. Solo las
            adiciones: una reducción es trabajo que no se hace. */}
        {ordenesQueDicen.length > 0 && (
          <div className="ordenes-por-aprobar-del-panel">
            <div style={{ padding: "6px 11px 3px", fontSize: 9.5, fontWeight: 700, color: colors.warning,
              letterSpacing: 0.3, background: colors.warningSoft, borderTop: `1px solid ${colors.warningBorder}` }}>
              ÓRDENES DE CAMBIO POR APROBAR
              <div style={{ fontWeight: 400, letterSpacing: 0, fontSize: 10, lineHeight: 1.4, marginTop: 1 }}>
                El gasto queda en la orden y no suma al control hasta que se apruebe.
              </div>
            </div>
            {ordenesQueDicen.map(o => (
              <div key={o.id} className="orden-por-aprobar-del-panel" data-orden={o.id}>
                <div style={{ padding: "5px 11px 2px", fontSize: 9.5, fontWeight: 700, color: colors.warning,
                  letterSpacing: 0.3, background: colors.warningSoft, display: "flex", alignItems: "center", gap: 6,
                  ...(elegido === `oc:${o.id}` ? ambar : {}) }}>
                  <span style={{ flex: 1 }}>
                    {o.codigo}{o.titulo ? ` · ${o.titulo}` : ""}
                    <span style={{ fontWeight: 400 }}> · {o.estado === "borrador" ? "en borrador" : "enviada"}</span>
                  </span>
                  {eligiendo && ordenEntera && o.adiciones.length > 1 && (
                    <button className="elegir-orden-entera" onClick={() => onElegirPorAprobar("orden", o.id)}
                      style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font,
                        fontSize: 10, fontWeight: 600, color: colors.warning, letterSpacing: 0 }}>
                      toda la orden, a prorrata
                    </button>
                  )}
                </div>
                {o.adiciones.map(a => {
                  const m = marcasPorAprobar[a.id] || marcasPorAprobar[String(a.id)];
                  return (
                    <div key={a.id} className="partida-por-aprobar-del-panel" data-linea={a.id}
                      onClick={eligiendo ? () => onElegirPorAprobar("linea", a.id) : undefined}
                      style={{ padding: "4px 11px", fontSize: 11, lineHeight: 1.45, color: colors.inkSoft,
                        cursor: eligiendo ? "pointer" : "default", borderBottom: `1px solid ${colors.warningBorder}`,
                        boxShadow: `inset 3px 0 0 ${colors.warningBorder}`,
                        ...(elegido === `ocl:${a.id}` ? ambar : {}) }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
                        <span style={{ flex: 1 }}>{a.texto}</span>
                        {m && (
                          <span style={{ fontSize: 9.5, fontWeight: 700, whiteSpace: "nowrap", borderRadius: 9, padding: "1px 6px",
                            color: colors.warning, background: colors.warningSoft }}>{m.texto}</span>
                        )}
                      </div>
                      {!sinPrecios && (
                        <div style={{ fontSize: 10, color: colors.muted, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>
                          vale ${fmt(a.monto)} con IVA, si se aprueba
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
        {/* LAS AGRUPACIONES ENTERAS: lo que no es un rubro del contrato
            —vivienda, logística, lo de una orden de cambio— o toda una
            agrupación cuando no se sabe el rubro. */}
        {onElegirAgrupacion && agrupacionesQueDicen.length > 0 && (
          <div className="agrupaciones-del-panel">
            {[...new Set(agrupacionesQueDicen.map(a => a.grupo || "AGRUPACIONES ENTERAS"))].map(g => (
              <div key={g}>
                <div style={{ padding: "5px 11px 2px", fontSize: 9.5, fontWeight: 700, color: colors.muted,
                  letterSpacing: 0.3, background: colors.bg }}>{g}</div>
                {agrupacionesQueDicen.filter(a => (a.grupo || "AGRUPACIONES ENTERAS") === g).map(a => {
                  const d = debajoDeAgrupacion[a.id] || debajoDeAgrupacion[String(a.id)];
                  return (
                    <div key={a.id} className="agrupacion-del-panel" data-agrupacion={a.id}
                      onClick={eligiendo ? () => onElegirAgrupacion(a) : undefined}
                      style={{ padding: "5px 11px", fontSize: 11, lineHeight: 1.45, color: colors.inkSoft,
                        cursor: eligiendo ? "pointer" : "default", borderBottom: `1px solid ${colors.neutralSoft}`,
                        ...(elegido === `act:${a.id}` ? pintado : {}) }}>
                      <div>{a.codigo ? <span style={{ color: colors.muted }}>{a.codigo} · </span> : null}{a.nombre}</div>
                      {d && (
                        <div style={{ fontSize: 10, fontVariantNumeric: "tabular-nums",
                          color: d.alerta ? colors.danger : colors.inkSoft, fontWeight: d.alerta ? 600 : 400 }}>{d.texto}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
