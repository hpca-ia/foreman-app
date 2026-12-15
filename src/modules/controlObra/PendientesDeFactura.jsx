import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "./calculos";
import { DIAS_VIEJO, totalesPendientes } from "./deudaPorProveedor.js";

// PENDIENTES DE FACTURA (Hernán, 15/12/2026).
//
// Lo que se compró o se pagó y todavía no tiene su factura: las órdenes sin
// factura o facturadas en parte, y los anticipos, proformas y pagos sin
// factura, aunque ya estén pagados. El más viejo primero, y lo de más de 30
// días resaltado. Desde cada uno se va al camino de siempre para cargar la
// factura: la orden en Compras («Llegó la factura»), o el papel en las
// facturas de su obra.

const dia = f => (f ? new Date(`${String(f).slice(0, 10)}T12:00:00`).toLocaleDateString("es-EC", { day: "numeric", month: "short", year: "2-digit" }) : "");

/**
 * @param lista         la de pendientesDeFactura, ya filtrada por proyecto y proveedor
 * @param nombreDeObra  (obraId) => el nombre del proyecto
 * @param onAbrirOrden  (solicitudId) => abre la orden en Compras; null si no puede entrar a Compras
 * @param onAbrirPapel  (pendiente) => abre el papel en las facturas de su obra
 */
export default function PendientesDeFactura({ lista = [], nombreDeObra = () => "", onAbrirOrden = null, onAbrirPapel = null }) {
  const [exportando, setExportando] = useState(false);
  const [aviso, setAviso] = useState("");
  const t = totalesPendientes(lista);
  const proyecto = id => (id == null ? "Sin proyecto" : nombreDeObra(id) || "Obra");

  async function exportar() {
    setExportando(true); setAviso("");
    try {
      const { exportarExcel } = await import("../../lib/exportar");
      await exportarExcel(`Pendientes de factura ${new Date().toISOString().slice(0, 10)}`, [{
        nombre: "Pendientes de factura",
        filas: [
          ["Proveedor", "RUC", "Proyecto", "N° OC / transacción", "Fecha", "Valor", "Pagado", "Sin factura", "Días", "Estado"],
          ...lista.map(p => [p.proveedor, p.ruc, proyecto(p.obraId), p.codigo, p.fecha ? String(p.fecha).slice(0, 10) : "",
            p.valor, p.pagado, p.sinFactura, p.dias ?? "", p.estado]),
          [],
          ["TOTAL", "", "", "", "", "", "", t.sinFactura, "", `${t.cuantos} pendientes; ${t.viejos} con más de ${DIAS_VIEJO} días`],
        ],
        anchos: [32, 15, 24, 16, 11, 12, 12, 12, 7, 34],
      }]);
    } catch (e) {
      setAviso(`No se pudo armar el Excel: ${e?.message || e}`);
    }
    setExportando(false);
  }

  return (
    <div className="pendientes-de-factura">
      <div className="totales-pendientes" style={{ display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap", background: colors.bg, borderRadius: colors.radiusMd, padding: "11px 14px", marginBottom: 10 }}>
        <Dato titulo="SIN FACTURA" valor={`$${fmt(t.sinFactura)}`} grande color={t.sinFactura > 0.005 ? colors.warning : colors.muted}
          nota={`${t.cuantos} ${t.cuantos === 1 ? "pendiente" : "pendientes"}`} />
        <Dato titulo={`DE MÁS DE ${DIAS_VIEJO} DÍAS`} valor={`$${fmt(t.sinFacturaViejo)}`} color={t.viejos ? colors.danger : colors.muted}
          nota={t.viejos ? `${t.viejos} ${t.viejos === 1 ? "pendiente" : "pendientes"}` : "ninguno"} />
        <div style={{ flex: 1 }} />
        <Button variant="secondary" size="sm" onClick={exportar} disabled={exportando || !lista.length}>
          <Download size={13} /> {exportando ? "Armando…" : "Excel"}
        </Button>
      </div>
      {!lista.length && (
        <div style={{ fontSize: 11, color: colors.muted, margin: "-4px 0 10px" }}>No hay nada para exportar: no queda nada sin factura con estos filtros.</div>
      )}
      {aviso && <div style={{ fontSize: 12, color: colors.danger, marginBottom: 10 }}>{aviso}</div>}

      <div style={{ fontSize: 10.5, color: colors.muted, marginBottom: 8, lineHeight: 1.5 }}>
        Las órdenes sin factura o facturadas en parte, y los anticipos y pagos sin factura aunque ya estén pagados.
        Un pago de una orden va adentro de esa orden. La caja chica y el rol no entran: se rinden por su lado.
      </div>

      {!lista.length ? (
        <div style={{ textAlign: "center", color: colors.muted, padding: "40px 20px", fontSize: 13, background: colors.surface, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd }}>
          Nada pendiente de factura.
        </div>
      ) : lista.map(p => (
        <div key={p.clave} className={`pendiente${p.viejo ? " pendiente-viejo" : ""}`}
          style={{ background: p.viejo ? colors.warningSoft || colors.surface : colors.surface, border: `1px solid ${p.viejo ? colors.warning : colors.border}`,
            borderRadius: colors.radiusMd, padding: "9px 12px", marginBottom: 6, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ flex: "1 1 240px", minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink, overflowWrap: "anywhere" }}>{p.proveedor}</div>
            <div style={{ fontSize: 10.5, color: colors.inkSoft, overflowWrap: "anywhere" }}>
              {proyecto(p.obraId)}{p.codigo ? ` · ${p.codigo}` : ""}{p.fecha ? ` · ${dia(p.fecha)}` : ""}
            </div>
            <div style={{ fontSize: 10.5, color: colors.muted }}>
              {p.estado}
              {p.dias != null && (
                <span style={{ color: p.viejo ? colors.danger : colors.muted, fontWeight: p.viejo ? 700 : 400 }}>
                  {" · "}hace {p.dias} {p.dias === 1 ? "día" : "días"}
                </span>
              )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "baseline" }}>
            <Cifra titulo="Valor" valor={p.valor} />
            <Cifra titulo="Pagado" valor={p.pagado} color={p.pagado > 0.005 ? colors.success : colors.muted} />
            <Cifra titulo="Sin factura" valor={p.sinFactura} color={colors.warning} fuerte />
          </div>
          <div style={{ flex: "0 0 auto" }}>
            {p.tipo === "orden" ? (
              onAbrirOrden
                ? <Button variant="outline" size="sm" onClick={() => onAbrirOrden(p.solicitudId)}><ExternalLink size={12} /> Cargar la factura</Button>
                : <span style={{ fontSize: 10.5, color: colors.muted }}>La factura se carga en Compras, en la orden {p.codigo}</span>
            ) : (
              onAbrirPapel
                ? <Button variant="outline" size="sm" onClick={() => onAbrirPapel(p)}><ExternalLink size={12} /> Ver en el control</Button>
                : <span style={{ fontSize: 10.5, color: colors.muted }}>Se liquida en el control de su obra</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Dato({ titulo, valor, nota, color, grande = false }) {
  return (
    <div>
      <div style={{ fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.3 }}>{titulo}</div>
      <div style={{ fontSize: grande ? 19 : 14, fontWeight: 700, color: color || colors.ink }}>{valor}</div>
      {nota && <div style={{ fontSize: 10, color: colors.muted }}>{nota}</div>}
    </div>
  );
}

function Cifra({ titulo, valor, color, fuerte = false }) {
  return (
    <div style={{ minWidth: 78 }}>
      <div style={{ fontSize: 9.5, color: colors.muted }}>{titulo}</div>
      <div style={{ fontSize: fuerte ? 13.5 : 12.5, fontWeight: fuerte ? 700 : 600, color: color || colors.ink, whiteSpace: "nowrap" }}>${fmt(valor)}</div>
    </div>
  );
}
