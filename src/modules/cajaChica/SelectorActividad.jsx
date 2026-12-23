import { useState, useEffect } from "react";
import { X, PanelRight } from "lucide-react";
import { recibeGasto } from "../controlObra/calculos";
import { rubrosParaGastarDe } from "../controlObra/quitasDeOrdenes.js";
import { rubrosDelTitulo, agrupacionesDeCaja } from "../controlObra/repartoDeFactura.js";
import { ordenesParaGastar, ivaDelControl, laPartida } from "../controlObra/gastosPorAprobar.js";
import { supabase } from "../../lib/supabase";
import { colors } from "../../theme/colors";
import { inputStyle } from "../../components/ui/Input";
import PresupuestoFlotante from "../../components/PresupuestoFlotante";

// Contra qué va un gasto de caja chica.
//
// UN GASTO DE CAJA CHICA TAMBIÉN ES UNA COMPRA, solo que ya aprobada: no pasa
// por el visto porque el monto es chico y el responsable ya tiene la plata en
// la mano. Pero descuenta del control igual que una factura, así que tiene que
// poder apuntar al mismo lugar.
//
// Antes solo dejaba elegir AGRUPACIÓN, y eso prorratea entre todos sus rubros:
// la compra de un galón de pintura terminaba repartida entre los quince rubros
// del capítulo, sumando centavos en catorce renglones que no la tuvieron. Ahora
// se puede elegir el rubro exacto, que es lo que uno sabe cuando acaba de
// comprar algo.
//
// Y EL TÍTULO NO LLEVA EL PESO, SOLO SUS RUBROS (Hernán, 15/11/2026). Elegir
// una agrupación que tiene un solo rubro es elegir ese rubro. Una que tiene
// varios queda pidiendo a cuál de ellos va: acá no se ven los presupuestos, así
// que no se puede repartir por lo que pesa cada uno, y el gasto no se guarda
// en el título. Las agrupaciones sin rubros —Oficina, Vivienda— siguen igual.
//
// EN EL PRESUPUESTO AL COSTADO (Hernán, 12/12/2026: «siempre que se debe
// escoger algo del presupuesto que aparezca de esa manera, es mejor que un
// drop-down»). Eran dos listas: el rubro exacto y la agrupación. Ahora se abre
// el presupuesto, se busca y se toca el rubro; abajo, las agrupaciones sin
// rubros, que van enteras. No hay «todo el capítulo»: acá no se reparte.
//
// No ve plata: ni el presupuesto de la actividad, ni su saldo, ni su avance.
// Quien carga un gasto no tiene por qué ver el presupuesto de la obra. Y si se
// eligió mal, se corrige después en el control —el gasto entra ahí como una
// factura más—, que es la red que hace que esto no tenga que ser perfecto al
// primer intento.
//
// Y LAS ÓRDENES DE CAMBIO QUE TODAVÍA NO SE APROBARON (Hernán, 23/12/2026:
// «Agrega caja chica y órdenes de compra»), en ámbar, igual que en la factura
// del control: el gasto va a una de sus adiciones y queda en la orden, sin
// sumar al control, hasta que se apruebe; ese día pasa solo al rubro que sale
// de ella (migración 236). Acá no hay «toda la orden»: quien carga no ve lo
// que vale cada adición, así que no se reparte.
export default function SelectorActividad({ obraId, seleccion, onChange, montoTotal }) {
  const [actividades, setActividades] = useState([]);
  const [rubros, setRubros] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [eligiendo, setEligiendo] = useState(false);
  const [busca, setBusca] = useState("");
  const [ocs, setOcs] = useState({ ordenes: [], lineas: [] });

  useEffect(() => {
    if (!obraId) { setActividades([]); setCargando(false); return; }
    (async () => {
      setCargando(true);
      const [{ data }, { data: rs }] = await Promise.all([
        supabase.from("obra_actividades")
          .select("id,codigo,nombre")           // sin montos, a propósito
          .eq("obra_id", obraId).order("orden"),
        supabase.from("obra_rubros")
          .select("id,numero,descripcion,capitulo,capitulo_orden,orden,actividad_id,oculto,anulado_por_oc,total_base,origen,orden_cambio_id,iva_pct")
          .eq("obra_id", obraId).order("capitulo_orden").order("orden"),
      ]);
      setActividades(data || []);
      // Lo que una orden de cambio quitó —su renglón en negativo— no se ofrece:
      // ahí no se gasta. Se elegía, y el gasto quedaba en un rubro que ya no existe.
      // Y el original que una orden quitó entero, tampoco.
      setRubros((await rubrosParaGastarDe(obraId, rs || [])).filter(r => !r.oculto && recibeGasto(r)));
      // Las órdenes de cambio de la obra: todas, para poder decir también por
      // qué una partida ya no espera nada.
      const { data: os } = await supabase.from("ordenes_cambio")
        .select("id,codigo,numero,titulo,estado,anulada,reemplazada_at,revision_de").eq("obra_id", obraId);
      const { data: ls } = os?.length
        ? await supabase.from("orden_cambio_lineas")
          .select("id,orden_id,tipo,item,descripcion,unidad,cantidad,precio_unitario,orden").in("orden_id", os.map(o => o.id))
        : { data: [] };
      setOcs({ ordenes: os || [], lineas: ls || [] });
      setCargando(false);
    })();
  }, [obraId]);

  // Una agrupación con un solo rubro, puesta por la caja o por un gasto viejo,
  // pasa sola a ese rubro.
  useEffect(() => {
    if (cargando || !rubros.length) return;
    const { seleccion: ya } = agrupacionesDeCaja(seleccion, rubros);
    if (JSON.stringify(ya) !== JSON.stringify(seleccion)) onChange(ya);
  }, [cargando, rubros, seleccion]);  // eslint-disable-line

  if (!obraId) return null;

  const rubrosDe = id => rubrosDelTitulo({ tipo: "actividad", id }, rubros);
  // La agrupación elegida que todavía pide su rubro: mientras esté, el
  // desplegable de rubros muestra solo los suyos.
  const pendiente = seleccion.find(s => !s.obra_rubro_id && s.obra_actividad_id != null && rubrosDe(s.obra_actividad_id).length > 1);
  const deLaPendiente = pendiente ? rubrosDe(pendiente.obra_actividad_id) : null;
  const nombrePendiente = pendiente ? (actividades.find(a => a.id === pendiente.obra_actividad_id)?.nombre || "la agrupación") : "";

  // Abajo del panel, solo las agrupaciones sin rubros: las otras se eligen por su rubro.
  const sinRubros = actividades.filter(a => !rubrosDe(a.id).length)
    .map(a => ({ id: a.id, codigo: a.codigo, nombre: a.nombre, grupo: "SIN RUBROS: VAN ENTERAS" }));
  // Las órdenes que esperan aprobación, con sus adiciones (sin montos: sinPrecios).
  const porAprobar = ordenesParaGastar(ocs.ordenes, ocs.lineas, ivaDelControl(rubros));
  const hayAlgo = rubros.length || sinRubros.length || porAprobar.length;

  function agregarRubro(id) {
    const n = Number(id);
    if (!n) return;
    // Elegir el rubro de la agrupación que lo pedía la reemplaza, con su monto.
    if (pendiente && deLaPendiente.some(r => r.id === n)) {
      onChange(seleccion.map(s => (s === pendiente ? { obra_rubro_id: n, monto: s.monto } : s)));
      return;
    }
    const dado = seleccion.reduce((t, s) => t + (Number(s.monto) || 0), 0);
    const restante = Math.max((Number(montoTotal) || 0) - dado, 0);
    onChange([...seleccion, { obra_rubro_id: n, monto: seleccion.length === 0 ? (Number(montoTotal) || 0) : restante }]);
  }

  function agregar(id) {
    const usado = seleccion.reduce((s, x) => s + (Number(x.monto) || 0), 0);
    const restante = Math.max((Number(montoTotal) || 0) - usado, 0);
    const monto = seleccion.length === 0 ? (Number(montoTotal) || 0) : restante;
    // Con un solo rubro, es ese rubro. Con varios, queda pidiendo cuál.
    onChange(agrupacionesDeCaja([...seleccion, { obra_actividad_id: id, monto }], rubros).seleccion);
  }

  // Tocar un rubro lo pone; si ya estaba, lo saca. Y se cierra: casi todo
  // gasto va a un solo rubro, y para otro se vuelve a abrir.
  function alTocarRubro(r) {
    const i = seleccion.findIndex(s => Number(s.obra_rubro_id) === Number(r.id));
    if (i >= 0) onChange(seleccion.filter((_, j) => j !== i));
    else agregarRubro(r.id);
    setEligiendo(false);
  }
  function alTocarAgrupacion(a) {
    if (!seleccion.some(s => s.obra_actividad_id === a.id)) agregar(a.id);
    setEligiendo(false);
  }
  // Una adición de una orden por aprobar: como un rubro, se pone o se saca.
  function alTocarPorAprobar(tipo, id) {
    if (tipo !== "linea") return;
    const i = seleccion.findIndex(s => Number(s.orden_cambio_linea_id) === Number(id) && !s.obra_rubro_id && s.obra_actividad_id == null);
    if (i >= 0) onChange(seleccion.filter((_, j) => j !== i));
    else {
      const dado = seleccion.reduce((t, s) => t + (Number(s.monto) || 0), 0);
      const restante = Math.max((Number(montoTotal) || 0) - dado, 0);
      onChange([...seleccion, { orden_cambio_linea_id: Number(id), monto: seleccion.length === 0 ? (Number(montoTotal) || 0) : restante }]);
    }
    setEligiendo(false);
  }
  const marcas = {};
  const marcasPorAprobar = {};
  seleccion.forEach(s => {
    if (s.obra_rubro_id) marcas[s.obra_rubro_id] = { texto: "en el gasto" };
    else if (s.orden_cambio_linea_id && s.obra_actividad_id == null) marcasPorAprobar[s.orden_cambio_linea_id] = { texto: "en el gasto" };
  });

  const asignado = seleccion.reduce((s, x) => s + (Number(x.monto) || 0), 0);
  const diferencia = Math.round(((Number(montoTotal) || 0) - asignado) * 100) / 100;
  const varios = seleccion.length > 1;

  return (
    <div>
      <label style={{ fontSize: 11, color: "var(--ink-soft)", fontWeight: 500, display: "block", marginBottom: 4 }}>
        ¿Contra qué va este gasto?
      </label>

      {seleccion.map((s, i) => {
        const a = actividades.find(x => x.id === s.obra_actividad_id);
        const r = rubros.find(x => x.id === s.obra_rubro_id);
        // Una adición de una orden por aprobar, en ámbar; si la orden ya no
        // espera (se rechazó, se anuló, la reemplazó otra), en rojo: hay que
        // elegir otro destino.
        const partida = !r && s.obra_actividad_id == null && s.orden_cambio_linea_id
          ? laPartida(s.orden_cambio_linea_id, ocs.ordenes, ocs.lineas) : null;
        return (
          <div key={s.obra_rubro_id ? `r${s.obra_rubro_id}` : partida ? `l${s.orden_cambio_linea_id}` : `a${s.obra_actividad_id}`}
            className={partida ? "gasto-en-orden-por-aprobar" : undefined}
            style={{ display: "flex", alignItems: "center", gap: 8, borderRadius: 8, padding: "8px 10px", marginBottom: 6,
              background: partida ? (partida.espera ? colors.warningSoft : colors.dangerSoft) : "var(--bg)" }}>
            <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: partida ? "normal" : "nowrap" }}>
              {r ? (
                <>
                  <span style={{ color: "var(--muted)", marginRight: 5 }}>rubro {r.numero}</span>{r.descripcion}
                </>
              ) : partida ? (
                <>
                  <span style={{ color: partida.espera ? colors.warning : colors.danger, fontWeight: 700, marginRight: 5 }}>
                    {partida.codigo || "Orden de cambio"} por aprobar
                  </span>
                  {partida.texto}
                  <div style={{ fontSize: 10.5, color: partida.espera ? colors.warning : colors.danger, fontWeight: 600, marginTop: 2 }}>
                    {partida.espera
                      ? "Queda en la orden y no suma al control hasta que se apruebe."
                      : `${partida.porque} Elegí otro destino para este gasto.`}
                  </div>
                </>
              ) : (
                <>
                  <span style={{ color: "var(--muted)", marginRight: 5 }}>{a?.codigo}</span>{a?.nombre || "Agrupación"}
                  {rubrosDe(s.obra_actividad_id).length > 1 && (
                    <span style={{ color: "var(--warning)", fontSize: 10.5, fontWeight: 600 }}>
                      {" "}· tiene {rubrosDe(s.obra_actividad_id).length} rubros: elegí abajo a cuál va
                    </span>
                  )}
                </>
              )}
            </div>
            {varios && (
              <input type="number" value={s.monto}
                onChange={e => onChange(seleccion.map((x, j) => j === i ? { ...x, monto: e.target.value } : x))}
                style={{ ...inputStyle, width: 100, padding: "6px 8px", fontSize: 12, textAlign: "right" }} />
            )}
            <button onClick={() => onChange(seleccion.filter((_, j) => j !== i))}
              style={{ background: "var(--danger-soft)", border: "none", borderRadius: 6, padding: "5px 7px", color: "var(--danger)", cursor: "pointer", display: "flex" }}>
              <X size={12} />
            </button>
          </div>
        );
      })}

      {varios && (
        <div style={{ fontSize: 11, marginBottom: 6, color: diferencia === 0 ? colors.success : colors.warning, fontWeight: 600 }}>
          {diferencia === 0 ? "El reparto cuadra con el monto" : `Faltan $${diferencia.toFixed(2)} por repartir`}
        </div>
      )}

      {/* EL RUBRO EXACTO, tocándolo en el presupuesto.
          Quien acaba de comprar un galón de pintura sabe para qué era. Si lo
          único que se le ofrece es la agrupación, su gasto se reparte entre los
          quince rubros del capítulo y suma centavos en catorce renglones que no
          lo tuvieron. Lo exacto tiene que ser lo fácil. */}
      <button type="button" className="elegir-gasto-en-el-presupuesto" aria-pressed={eligiendo}
        disabled={cargando || !hayAlgo}
        onClick={() => { setBusca(""); setEligiendo(v => !v); }}
        style={{ ...inputStyle, display: "flex", alignItems: "center", gap: 6, cursor: "pointer", textAlign: "left",
          color: pendiente ? colors.warning : colors.brand, fontWeight: 600,
          background: eligiendo ? colors.brandSoft : "#fff", border: `1px solid ${pendiente ? colors.warning : colors.brand}` }}>
        <PanelRight size={14} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          {cargando ? "Cargando el presupuesto..."
            : !hayAlgo ? "Esta obra todavía no tiene rubros ni agrupaciones"
            : eligiendo ? "Tocá el rubro en el presupuesto →"
            : pendiente ? `¿A cuál rubro de «${nombrePendiente}» va? Elegilo en el presupuesto`
            : seleccion.length ? "Agregar otro rubro en el presupuesto"
            : "Elegir el rubro en el presupuesto"}
        </span>
      </button>
      {eligiendo && (
        <PresupuestoFlotante rubros={deLaPendiente || rubros} busca={busca} onBusca={setBusca} sinPrecios
          eligiendo={{ texto: pendiente ? `¿A cuál rubro de «${nombrePendiente}» va el gasto?`
            : porAprobar.length ? "Tocá el rubro contra el que va el gasto; abajo, en ámbar, las órdenes de cambio por aprobar"
            : "Tocá el rubro contra el que va el gasto, o abajo una agrupación sin rubros" }}
          marcas={marcas} onElegir={alTocarRubro} onCerrar={() => setEligiendo(false)}
          agrupaciones={pendiente ? [] : sinRubros} onElegirAgrupacion={alTocarAgrupacion}
          porAprobar={pendiente ? [] : porAprobar} onElegirPorAprobar={alTocarPorAprobar}
          marcasPorAprobar={marcasPorAprobar} ordenEntera={false} />
      )}

      {seleccion.length === 0 && (
        <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 4 }}>
          Si no lo sabes, déjalo vacío: el gasto queda "por asignar" y alguien lo clasifica después en el
          control de obra, donde entra como una factura más.
        </div>
      )}
    </div>
  );
}
