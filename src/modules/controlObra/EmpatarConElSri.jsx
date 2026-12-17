import { useState } from "react";
import { FileText } from "lucide-react";
import { colors } from "../../theme/colors";
import { leerArchivoDelSri, empatarTodos, sinCargar, NOMBRE_DEL_TIPO } from "./recibidosDelSri.js";
import { guardarRecibidos, documentosDeTodasLasObras } from "./recibidosEnLaBase.js";

// «SUBIR EL ARCHIVO DEL SRI», arriba del resumen de las TR (Hernán, 16/12/2026:
// «¿puede verificar si ahí ya estaban las facturas electrónicas y empatar?» —
// «Sí, subir el archivo del SRI»). El archivo lo baja una persona de SRI en
// línea: la clave de la empresa no pasa por FOREMAN. Cada factura queda una
// vez, y cada documento del control dice si está en el SRI.

const plata = v => (Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dia = f => (f ? String(f).slice(0, 10).split("-").reverse().join("/") : "");

/** El texto del archivo: UTF-8, o Latin-1 como suele venir del SRI. Una hoja de Excel, con tabuladores. */
async function textoDelArchivo(file) {
  const buf = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error("No se pudo leer el archivo."));
    r.readAsArrayBuffer(file);
  });
  if (/\.xlsx?$/i.test(file.name || "")) {
    const XLSX = await import("xlsx");
    const libro = XLSX.read(buf, { type: "array" });
    return XLSX.utils.sheet_to_csv(libro.Sheets[libro.SheetNames[0]], { FS: "\t" });
  }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { return new TextDecoder("iso-8859-1").decode(buf); }
}

export default function EmpatarConElSri({ facturas = [], recibidos = [], error = "", currentUser = null, onSubido = null }) {
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, setAviso] = useState("");
  const [falla, setFalla] = useState("");
  const [faltan, setFaltan] = useState(null);   // las del SRI que no están en ningún control
  const [viendo, setViendo] = useState(false);

  const empates = empatarTodos(facturas, recibidos);
  const cuenta = k => Object.values(empates).filter(e => e.estado === k).length;
  const ultimo = recibidos.reduce((m, r) => (!m || String(r.subidoAt) > String(m.subidoAt) ? r : m), null);

  async function subir(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLeyendo(true); setFalla(""); setAviso(""); setFaltan(null); setViendo(false);
    try {
      const leido = leerArchivoDelSri(await textoDelArchivo(file));
      if (!leido.filas.length) {
        throw new Error("No se encontró ningún comprobante en el archivo: tiene que ser el de «Comprobantes electrónicos recibidos» de SRI en línea, con la clave de acceso de cada uno.");
      }
      const g = await guardarRecibidos(leido.filas, file.name, currentUser);
      if (g.error) throw new Error(g.error);
      const n = leido.filas.length;
      setAviso(`Se leyeron ${n} ${n === 1 ? "comprobante" : "comprobantes"}: ${g.nuevas} ${g.nuevas === 1 ? "nuevo" : "nuevos"}`
        + (g.yaEstaban ? `, ${g.yaEstaban} ya ${g.yaEstaban === 1 ? "estaba" : "estaban"}` : "") + "."
        + (leido.sinTotal ? ` ${leido.sinTotal} sin el total: el archivo no lo traía.` : "")
        + (leido.malas ? ` ${leido.malas} con una clave de acceso que no cuadra: no se tomaron.` : ""));
      await onSubido?.();
    } catch (err) { setFalla(err.message); }
    setLeyendo(false);
  }

  async function verLasQueFaltan() {
    if (viendo) { setViendo(false); return; }
    setViendo(true);
    if (faltan) return;
    const r = await documentosDeTodasLasObras();
    if (r.error) { setFalla(r.error); setViendo(false); return; }
    setFaltan(sinCargar(recibidos, r.docs));
  }

  const enlace = { background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: colors.font, fontSize: 11.5, color: colors.brand, textDecoration: "underline" };
  return (
    <div className="empatar-con-el-sri" style={{ background: colors.bg, borderRadius: colors.radiusMd, padding: "8px 11px", marginBottom: 10, fontSize: 11.5, color: colors.inkSoft }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <label className="subir-archivo-del-sri" style={{ display: "flex", alignItems: "center", gap: 6, border: `1px solid ${colors.brand}`, background: colors.surface,
          color: colors.brand, borderRadius: 14, padding: "5px 12px", cursor: leyendo ? "wait" : "pointer", fontSize: 12, fontWeight: 600 }}>
          <input type="file" accept=".txt,.csv,.xlsx,.xls,text/plain" style={{ display: "none" }} disabled={leyendo} onChange={subir} />
          <FileText size={13} /> {leyendo ? "Leyendo el archivo…" : "Subir el archivo del SRI"}
        </label>
        <span style={{ flex: "1 1 260px" }}>
          {recibidos.length
            ? <>Facturas del SRI guardadas: <strong>{recibidos.length}</strong>{ultimo?.subidoAt ? ` · el último archivo, el ${dia(ultimo.subidoAt)}${ultimo.subidoPor ? ` por ${ultimo.subidoPor}` : ""}` : ""}.</>
            : <>En SRI en línea, «Comprobantes electrónicos recibidos»: elegí el mes y descargá el archivo. Subilo acá y FOREMAN empata cada factura con su documento.</>}
        </span>
      </div>
      {error && <div style={{ color: colors.danger, marginTop: 5 }}>{error}</div>}
      {falla && <div className="falla-del-sri" style={{ color: colors.danger, marginTop: 5 }}>{falla}</div>}
      {aviso && <div className="aviso-del-sri" style={{ color: colors.success, marginTop: 5 }}>{aviso}</div>}
      {recibidos.length > 0 && (
        <div className="empates-del-proyecto" style={{ marginTop: 5 }}>
          En este proyecto: {cuenta("en_sri")} {cuenta("en_sri") === 1 ? "documento está" : "documentos están"} en el SRI
          {cuenta("otro_total") ? ` · ${cuenta("otro_total")} con otro total` : ""}
          {cuenta("posible") ? ` · ${cuenta("posible")} sin número que se ${cuenta("posible") === 1 ? "puede" : "pueden"} empatar: «Es esta» en su TR` : ""}
          {" · "}<button className="ver-las-que-faltan" onClick={verLasQueFaltan} style={enlace}>
            {viendo ? "ocultar" : "ver las del SRI que no están en ningún control"}
          </button>
        </div>
      )}
      {viendo && faltan && (
        <div className="del-sri-sin-cargar" style={{ marginTop: 6 }}>
          <div style={{ fontWeight: 700, color: colors.inkSoft }}>
            En el SRI y en ningún control de obra · {faltan.length}
            <span style={{ fontWeight: 400, color: colors.muted }}> — pueden ser gastos de la oficina, o faltar cargarlas en su obra</span>
          </div>
          {faltan.map(r => (
            <div key={r.clave} className="factura-sin-cargar" style={{ display: "flex", gap: 8, flexWrap: "wrap", borderTop: `1px solid ${colors.neutralSoft}`, padding: "3px 0" }}>
              <span style={{ minWidth: 70 }}>{dia(r.fecha)}</span>
              <span style={{ color: colors.ink, flex: "1 1 200px" }}>{r.razonSocial || r.ruc}</span>
              <span>{r.tipo === "factura" ? "" : `${NOMBRE_DEL_TIPO[r.tipo] || r.tipo} `}N° {r.numero}</span>
              <span style={{ minWidth: 80, textAlign: "right", color: colors.ink }}>{r.total == null ? "—" : `$${plata(r.total)}`}</span>
            </div>
          ))}
          {!faltan.length && <div style={{ color: colors.success }}>Todas las del SRI están en algún control de obra.</div>}
        </div>
      )}
    </div>
  );
}
