import { useEffect, useRef, useState } from "react";
import { colors } from "../../theme/colors";
import CampoProveedor from "../../components/CampoProveedor";
import { ponerProveedor } from "./compras";

// EL PROVEEDOR DE LA ORDEN, A MANO (Hernán, 14/12/2026: «llenar de manera
// manual el proveedor también, porque en el listado no salen algunos bien»).
// Se guarda solo al salir del casillero, al elegir uno de la lista o al cerrar
// la ventana. Las reglas, en proveedorDeLaOrden.js; el guardado, en compras.js.

/**
 * @param nombre    el que tiene hoy
 * @param papel     la cotización con la que se compra, o null
 * @param dudoso    el que tiene hoy es el nombre de un archivo
 * @param onPuesto  (r) => r: { proveedor, papel, factura }, lo que se corrigió
 */
export default function EscribirProveedor({ solicitud, nombre = "", papel = null, dudoso = false, quien, onPuesto, lbl, mini }) {
  const [texto, setTexto] = useState(nombre);
  const [dicho, setDicho] = useState(null);
  const ahora = useRef({});
  ahora.current = { solicitud, nombre, papel, quien, onPuesto, texto };
  const enCurso = useRef(null);
  useEffect(() => { setTexto(nombre); }, [nombre]);

  const guardar = async (elegido = null) => {
    const a = ahora.current, v = String(elegido ?? a.texto ?? "").replace(/\s+/g, " ").trim();
    // Vacío no dice nada: vuelve el que estaba.
    if (!v) { setTexto(a.nombre); return; }
    if (v === a.nombre || v === enCurso.current) return;
    enCurso.current = v;
    setDicho({ tono: "nada", texto: "Guardando…" });
    const r = await ponerProveedor(a.solicitud, v, a.quien, { papel: a.papel }).catch(e => ({ error: e.message }));
    enCurso.current = null;
    if (r.error) { setDicho({ tono: "mal", texto: `No se guardó: ${r.error}` }); return; }
    setDicho({ tono: "bien", texto: r.factura ? "Guardado, también en su documento del control." : "Guardado." });
    a.onPuesto?.(r);
  };
  const alCerrar = useRef(guardar);
  alCerrar.current = guardar;
  useEffect(() => () => { alCerrar.current(); }, []);

  return (
    <div className="escribir-proveedor" style={{ display: "grid", gap: 3 }}>
      <label style={{ ...lbl, marginBottom: 0 }}>PROVEEDOR</label>
      <CampoProveedor valor={texto} onChange={v => { setTexto(v); setDicho(null); }} onSalir={guardar} registrar={false}
        placeholder="¿A quién se le compra?" estilo={{ ...mini, width: "100%", fontWeight: 600 }} />
      {dicho ? (
        <div className="proveedor-guardado" style={{ fontSize: 11, color: { bien: colors.success, mal: colors.danger }[dicho.tono] || colors.muted }}>{dicho.texto}</div>
      ) : dudoso ? (
        <div className="proveedor-es-el-archivo" style={{ fontSize: 11, color: colors.warning, lineHeight: 1.45 }}>
          Es el nombre del archivo: escribí el del proveedor. Así sale en el listado y en el documento que le llega.
        </div>
      ) : null}
    </div>
  );
}
