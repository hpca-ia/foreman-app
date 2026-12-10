import { useState, useEffect } from "react";
import { conIvaCuadrado } from "./cuadrarConElPapel";
import { losQueSuman } from "../presupuestos/opcionales";
import { parteEnEfectivo, segunElEfectivo } from "../presupuestos/efectivoYFactura";
import { ArrowLeft } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { asegurarProyecto } from "../../lib/proyectoDeObra";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import ElegirProyecto from "../../components/ElegirProyecto";
import { fmt } from "./calculos";
import { sembrarExtras } from "./agrupacionesExtra";
import { copiarCronogramaDelPresupuesto } from "../cronograma/cronogramaAObra";

export default function ActivarObra({ currentUser, onCancelar, onCreada }) {
  const [presupuestos, setPresupuestos] = useState([]);
  const [sel, setSel] = useState(null);
  const [items, setItems] = useState([]);
  // De qué proyecto es. No es opcional: una obra sin proyecto es una obra que
  // nadie ve, que no cuadra con su presupuesto y que aparece como si fuera
  // otro proyecto más. Es el eslabón que se venía perdiendo.
  const [lead, setLead] = useState({ id: null, nombre: "" });
  const [yaIncluyeIva, setYaIncluyeIva] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { fetchPresupuestos(); }, []);

  async function fetchPresupuestos() {
    const { data } = await supabase.from("presupuestos").select("*").order("created_at", { ascending: false });
    setPresupuestos(data || []);
  }

  async function elegir(p) {
    setSel(p);
    setLead({ id: p.lead_id || null, nombre: "" });
    const { data } = await supabase.from("presupuesto_items").select("*").eq("presupuesto_id", p.id).order("orden");
    // LOS EXTRAS OPCIONALES NO BAJAN A LA OBRA (Hernán, 8/12/2026): van debajo
    // del total y no suman. El total del presupuesto, contra el que se cuadra
    // la línea base, tampoco los cuenta.
    setItems(losQueSuman(data || [], p.capitulos));
  }

  // UN PRESUPUESTO CON UNA PARTE EN EFECTIVO TODAVÍA NO SE ACTIVA (9/12/2026).
  // La línea base de la obra lleva el IVA en todos los rubros, y acá una parte
  // no lo lleva: la obra nacería con un contrato distinto al del presupuesto.
  // Se frena hasta que el control de obra separe las dos partes.
  // Con la parte en efectivo apagada en el presupuesto, todo va con factura y se puede activar.
  const comoSeCuenta = segunElEfectivo(sel, items, sel?.capitulos || []);
  const enEfectivo = parteEnEfectivo(comoSeCuenta.items, comoSeCuenta.capitulos);
  const NO_CON_EFECTIVO = "Este presupuesto tiene una parte en efectivo, sin IVA. El control de obra todavía no separa lo que va con factura de lo que va en efectivo: si se activa ahora, la obra queda con un contrato distinto al del presupuesto.";

  async function activar() {
    if (!sel || !lead.id) return;
    if (!items.length) { setError("Ese presupuesto no tiene rubros cargados."); return; }
    if (enEfectivo.hay) { setError(NO_CON_EFECTIVO); return; }
    setGuardando(true); setError("");
    // Si los totales del presupuesto ya traen IVA (caso de presupuestos
    // importados desde Excel), no se vuelve a aplicar.
    const ivaPct = yaIncluyeIva ? 0 : (Number(sel.iva_pct) || 0);

    // La obra cuelga del proyecto, y el presupuesto también: los tres son el
    // mismo trabajo. `nombre` se llena con el del proyecto por compatibilidad,
    // pero ya no es la identidad de nada: las pantallas leen el del proyecto.
    if (sel.lead_id !== lead.id) await supabase.from("presupuestos").update({ lead_id: lead.id }).eq("id", sel.id);
    const fila = {
      nombre: lead.nombre || sel.nombre,
      cliente_id: sel.cliente_id || null,
      cliente_nombre: sel.cliente_nombre || null,
      presupuesto_id: sel.id,
      created_by: currentUser.id,
      lead_id: lead.id,
    };
    let { data: obra, error: e1 } = await supabase.from("obras").insert(fila).select().single();
    if (e1 && /column|schema cache/i.test(e1.message)) {
      const { lead_id, ...resto } = fila;
      ({ data: obra, error: e1 } = await supabase.from("obras").insert(resto).select().single());
    }

    if (e1 || !obra) { setError("No se pudo crear la obra: " + (e1?.message || "")); setGuardando(false); return; }

    // Copia congelada del presupuesto, un registro por rubro.
    // El orden de capítulos viene codificado en `orden` como capOrden*1000 + indice.
    //
    // total_base va CON IVA, igual que en el Excel (P.U. con IVA × cantidad),
    // porque las facturas que se cargan también vienen con IVA. Comparar un
    // presupuesto sin IVA contra facturas con IVA inflaría el avance ~15%.
    // Y EL TOTAL TIENE QUE SER EL DEL PRESUPUESTO, al centavo. El presupuesto
    // calcula el IVA una vez sobre el subtotal; acá se calcula rubro por rubro
    // y se redondea una vez por rubro, y la suma de los redondeos no es el
    // redondeo de la suma. Con 164 rubros eso fueron tres centavos de menos en
    // Diners Aéreo y uno de más en Plaza Lagos. Los centavos se reparten.
    const { totales: conIva } = conIvaCuadrado(
      items.map(it => Number(it.total) || 0), ivaPct,
      // El total del papel: el que dice el presupuesto. Si ya venía con IVA
      // adentro, el papel es el subtotal, que es lo que suman sus rubros.
      yaIncluyeIva ? null : (Number(sel.total) || null));

    const filas = items.map((it, idx) => ({
      obra_id: obra.id,
      numero: idx + 1,
      capitulo: it.capitulo || "SIN CAPÍTULO",
      capitulo_orden: Math.floor((Number(it.orden) || 0) / 1000) || 0,
      orden: Number(it.orden) || idx,
      descripcion: it.descripcion,
      unidad: it.unidad || "",
      cantidad: Number(it.cantidad) || 0,
      precio_unitario: Number(it.precio_unitario) || 0,
      // EL COSTO BAJA CON EL RUBRO. El presupuesto tiene dos números —lo que
      // cuesta y lo que el cliente paga— y acá se copiaba solo el segundo: por
      // eso Beneficios no podía medir nada. Null, no cero: no saber lo que
      // cuesta no es lo mismo que que sea gratis.
      costo_unitario: Number(it.precio_base) > 0 ? Number(it.precio_base) : null,
      iva_pct: ivaPct,
      total_base: conIva[idx],
      presupuesto_item_id: it.id,
    }));

    const { error: e2 } = await supabase.from("obra_rubros").insert(filas);
    if (e2) { setError("La obra se creó pero fallaron los rubros: " + e2.message); setGuardando(false); return; }

    // Las agrupaciones que no vienen del presupuesto —vivienda, logística,
    // oficina, imprevistos—. La migración 068 las creó una vez, en las obras
    // que existían ese día; las nuevas quedaban sin ellas porque nada en la
    // app las sembraba. Si falla no se frena: una obra sin ellas se arregla
    // con un botón, una obra a medio crear no.
    await sembrarExtras(obra.id).catch(() => {});

    // Primera planilla, lista para recibir facturas
    await supabase.from("planillas").insert({
      obra_id: obra.id, numero: 1, nombre: "Planilla N°1", fecha_desde: new Date().toISOString().split("T")[0],
    });

    // Toda obra es un proyecto del pipeline, venga de un lead o de un presupuesto.
    const proyecto = await asegurarProyecto(obra, currentUser);

    // EL CRONOGRAMA QUE SE COTIZÓ PASA A LA OBRA. Se copia al proyecto, sin
    // pisar uno que ya tenga; el presupuesto conserva el suyo. Si falla, la
    // obra ya está creada y se dice qué pasó: el cronograma se puede traer
    // después desde su pantalla.
    const crono = await copiarCronogramaDelPresupuesto({ presupuestoId: sel.id, leadId: proyecto?.id || lead.id, obraId: obra.id })
      .catch(e => ({ error: e.message }));
    if (crono.error) alert("La obra se creó, pero su cronograma no se pudo copiar del presupuesto: " + crono.error + "\nSe puede traer desde Cronograma.");
    else if (crono.yaTenia) alert("La obra se creó. El proyecto ya tenía un cronograma, así que no se copió el del presupuesto: si querés usar ese, traelo desde Cronograma.");

    setGuardando(false);
    onCreada(obra);
  }

  const subtotalItems = items.reduce((s, i) => s + (Number(i.total) || 0), 0);
  const ivaPctSel = yaIncluyeIva ? 0 : (Number(sel?.iva_pct) || 0);
  const totalPresupuesto = subtotalItems * (1 + ivaPctSel / 100);
  const capitulos = [...new Set(items.map(i => i.capitulo || "SIN CAPÍTULO"))];

  return (
    <div style={{ fontFamily: colors.font }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <Button variant="secondary" size="sm" onClick={onCancelar}><ArrowLeft size={13} /> Volver</Button>
        <div style={{ fontSize: 16, fontWeight: 700, color: colors.ink }}>Activar presupuesto como obra</div>
      </div>

      <div style={{ fontSize: 12, color: colors.inkSoft, marginBottom: 12 }}>
        Se copian los rubros del presupuesto como línea base de la obra. Esa copia queda congelada: si después editas el presupuesto, la obra no cambia.
      </div>

      <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
        {presupuestos.length === 0 && <div style={{ color: colors.muted, fontSize: 13, padding: "20px 0", textAlign: "center" }}>No hay presupuestos. Créalos primero en el módulo Presupuestos.</div>}
        {presupuestos.map(p => (
          <div key={p.id} onClick={() => elegir(p)}
            style={{ background: colors.surface, border: `1.5px solid ${sel?.id === p.id ? colors.brand : colors.border}`, borderRadius: colors.radiusMd, padding: 12, cursor: "pointer", display: "flex", alignItems: "center", gap: 10 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>{p.nombre}</div>
              <div style={{ fontSize: 11, color: colors.muted }}>{p.cliente_nombre || "Sin cliente"} · {p.estado}</div>
            </div>
            <div style={{ marginLeft: "auto", fontSize: 13, fontWeight: 600, color: colors.brand }}>${fmt(p.total)}</div>
          </div>
        ))}
      </div>

      {sel && (
        <div style={{ background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, marginBottom: 12 }}>Confirmar activación</div>
          <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
            <div>
              <label style={{ fontSize: 11, color: colors.muted, display: "block", marginBottom: 4 }}>¿De qué proyecto es esta obra? *</label>
              <ElegirProyecto value={lead.id || ""} creador={currentUser} permitirNinguno={false}
                onElegir={({ id, nombre: n }) => setLead({ id, nombre: n })} />
              <div style={{ fontSize: 10.5, color: colors.muted, marginTop: 3, lineHeight: 1.5 }}>
                La obra no tiene nombre propio: se llama como su proyecto, y el presupuesto “{sel.nombre}” queda de
                detalle. Así el pipeline, el presupuesto y el control hablan del mismo trabajo.
              </div>
            </div>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, cursor: "pointer" }}>
            <input type="checkbox" checked={yaIncluyeIva} onChange={e => setYaIncluyeIva(e.target.checked)} style={{ cursor: "pointer" }} />
            <span style={{ fontSize: 12, color: colors.inkSoft }}>
              Los totales de este presupuesto <strong>ya incluyen IVA</strong> (típico en presupuestos importados de Excel con tasas mixtas)
            </span>
          </label>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", marginBottom: 14, fontSize: 12, color: colors.inkSoft }}>
            <span><strong>{items.length}</strong> rubros</span>
            <span><strong>{capitulos.length}</strong> capítulos</span>
            <span>Línea base (con IVA {ivaPctSel}%): <strong>${fmt(totalPresupuesto)}</strong></span>
          </div>
          {enEfectivo.hay && (
            <div className="aviso-parte-en-efectivo" style={{ background: colors.warningSoft, border: `1px solid ${colors.warning}`, borderRadius: colors.radiusSm, padding: "8px 10px", fontSize: 12, color: colors.ink, lineHeight: 1.5, marginBottom: 12 }}>
              <strong>Todavía no se puede activar.</strong> {NO_CON_EFECTIVO} Parte en efectivo: <strong>${fmt(enEfectivo.efectivo)}</strong>.
            </div>
          )}
          {error && !enEfectivo.hay && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 10 }}>{error}</div>}
          <Button variant="primary" size="lg" style={{ width: "100%" }} onClick={activar} disabled={guardando || !lead.id || enEfectivo.hay}>
            {guardando ? "Activando..." : "Activar obra"}
          </Button>
        </div>
      )}
    </div>
  );
}
