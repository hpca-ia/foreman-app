import { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from "react";
import { colors } from "../../theme/colors";
import { abrirArchivo } from "../../lib/archivos";
import PresupuestoFlotante from "../../components/PresupuestoFlotante";
import * as datos from "./datos";
import { plata, cantidad, pct, periodoLargo, fechaLarga, fechaCorta, estadoDe, leTocaA, queMeToca, pagadaEnParte, cerradaSinPago, conComprobantes, esComprobante, rotuloDelPapel, destinoDelRenglon, dichoDelDestino, detalleDelDestino } from "./reglas";
import { ordenesParaGastar, ivaDelControl } from "../controlObra/gastosPorAprobar.js";
import { Chip, Caja, CampoNumero, CampoTexto, CampoFecha, Boton, Pasos, Renglon, PantallaCompleta, CifraDeArriba, th, td, num } from "./piezas";
import RegistrarPago from "./RegistrarPago";
import AnexosDeLaPlanilla from "./AnexosDeLaPlanilla";
import PapelesDelControl from "./PapelesDelControl";

// CDE (26/12/2026): «Enlace del Externo». Elegir a qué Externo se le muestra este
// contrato. Es del CDE: se carga recién al tocar el botón, y el botón sale solo
// para quien ve el CDE y da el visto de la oficina.
const EnlaceDelExterno = lazy(() => import("../documentos/liquidacion/EnlaceDelExterno"));
// CDE (29/12/2026): «el proveedor llena su planilla por su enlace». La franja que dice si un proveedor
// la está llenando o ya la envió a revisión, y deja devolvérsela con una nota. Sale solo si un proveedor
// tocó esa planilla; si no, no dibuja nada.
const EntregaDelProveedor = lazy(() => import("../documentos/liquidacion/EntregaDelProveedor"));

// LA PLANILLA DE LIQUIDACIÓN (Hernán, 21/12/2026: «Se llama planilla de
// liquidación»). Armada como su formato: los renglones del contrato con una
// columna por planilla, los trabajos adicionales, los descuentos del período y
// lo que se paga. Las cuentas las hace la base (liq_planilla): acá no se suma nada.
//
// A PANTALLA COMPLETA (Hernán, 22/12/2026: «El espacio para trabajar planilla
// por planilla y la final es muy pequeño»): arriba, fijos, el total a pagar y
// el botón del paso; la tabla a todo el ancho; lo que se paga en una franja
// debajo; el historial plegado.
//
// En borrador se carga casilla por casilla y se guarda sola. Después, cada uno
// ve lo que le toca: el residente da su visto o la observa, y lo mismo la
// oficina. El botón de enviar no se apaga callado: dice qué falta.
//
// LOS ANTICIPOS Y LOS ANEXOS (Hernán, 28/12/2026). Lo que se paga resta los
// anticipos entregados al contratista, que se cargan en el contrato: acá se ve
// cuáles son y cuánto resta esta planilla. Y la caja «Anexos de la planilla»
// junta los dibujos, las fotos y las facturas «que justifiquen lo que se está
// cobrando o cualquier reducción»; una factura que ya está en el control se
// toma de ahí, sin subirla de nuevo. Si los anticipos ya cubren la planilla,
// no hay pago que registrar: se cierra.

const MAX_COLUMNAS = 3; // planillas anteriores a la vista; las demás se juntan en «anteriores»
const hoy = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

export default function FichaPlanilla({ id, currentUser, puede, proyectoDe, onVolver, onAbrirContrato, onCambio }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [rubrosObra, setRubrosObra] = useState([]);
  const [eligiendo, setEligiendo] = useState(null); // { linea }
  // Las órdenes de cambio de la obra: un adicional puede ir contra una que todavía no se aprobó (247).
  const [ocs, setOcs] = useState({ ordenes: [], lineas: [] });
  const [busca, setBusca] = useState("");
  const [observando, setObservando] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [verFaltas, setVerFaltas] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [verTodo, setVerTodo] = useState(false);
  const [corrigiendoPago, setCorrigiendoPago] = useState(false);
  const [enlace, setEnlace] = useState(false); // CDE: el panel «Enlace del Externo»
  const [delControl, setDelControl] = useState(null); // { linea, contratoRubroId, para }: a qué va el papel que se toma del control
  const [papeles, setPapeles] = useState(null); // los comprobantes de los anticipos · null: buscando · { error } · { [id del anticipo]: [papeles] }
  const [notas, setNotas] = useState({}); // lo que hay que saber de la cotización de un anticipo: { [id del anticipo]: texto }
  const subir = useRef(null);
  const subirPara = useRef(null);

  const cargar = useCallback(async () => {
    const r = await datos.cargarPlanilla(id);
    if (r.error) { setError(r.error); return; }
    setError(""); setD(r.planilla);
  }, [id]);
  useEffect(() => { cargar(); }, [cargar]);
  const obraId = d?.contrato?.obra_id;
  useEffect(() => { if (obraId) datos.rubrosDeLaObra(obraId).then(setRubrosObra); }, [obraId]);
  useEffect(() => { if (obraId) datos.ordenesDeCambioDeLaObra(obraId).then(setOcs); }, [obraId]);
  // Los comprobantes de los anticipos (Hernán, 29/12/2026: «que jale los comprobantes a liquidación como
  // anexo»). Se leen aparte, cuando cambia la lista de anticipos, para no frenar la planilla.
  const planillaId = d?.planilla?.id;
  const huella = (d?.anticipos || []).map(a => a.id).join(",");
  useEffect(() => {
    if (!planillaId) return undefined;
    if (!huella) { setPapeles({}); return undefined; }
    let vivo = true;
    setPapeles(null);
    datos.papelesDeLosAnticipos(huella.split(",").map(x => ({ id: x }))).then(r => {
      if (!vivo) return;
      setPapeles(r.error ? { error: r.error } : r.papeles);
      setNotas(r.notas || {});
    });
    return () => { vivo = false; };
  }, [planillaId, huella]);

  const porIdObra = useMemo(() => new Map(rubrosObra.map(r => [Number(r.id), r])), [rubrosObra]);
  const porAprobar = useMemo(() => ordenesParaGastar(ocs.ordenes, ocs.lineas, ivaDelControl(rubrosObra)), [ocs, rubrosObra]);

  if (error && !d) {
    return <PantallaCompleta volver="Liquidaciones" onVolver={onVolver} titulo="Planilla de liquidación">
      <div style={{ padding: 30, color: colors.danger, fontSize: 14 }}>{error}</div>
    </PantallaCompleta>;
  }
  if (!d) {
    return <PantallaCompleta volver="Liquidaciones" onVolver={onVolver} titulo="Planilla de liquidación">
      <div style={{ padding: 40, color: colors.muted, textAlign: "center", fontSize: 14 }}>Cargando…</div>
    </PantallaCompleta>;
  }

  const p = d.planilla;
  const k = d.contrato;
  const cuentas = d.cuentas || [];
  const esta = cuentas.find(c => Number(c.planilla_id) === Number(p.id)) || {};
  const anteriores = cuentas.filter(c => c.numero < p.numero);
  const toca = queMeToca(p, currentUser, puede);
  const oficina = !!puede?.("liquidaciones.aprobar");
  const puedeControl = !!puede?.("controlObra.ver");
  const editar = toca.editar;
  const estado = estadoDe({ ...p, total_a_pagar: esta.total_a_pagar });
  const falta = d.falta || [];
  const adicionales = (d.otras || []).filter(l => l.tipo === "adicional");
  const descuentos = (d.otras || []).filter(l => l.tipo === "descuento");
  const rubros = d.rubros || [];
  // La planilla con los comprobantes de sus anticipos: cada anticipo con los suyos, y los nuevos, entre los anexos.
  const hayPapeles = !!papeles && !papeles.error;
  const dc = hayPapeles ? conComprobantes(d, papeles, notas) : d;
  const buscandoPapeles = !!huella && papeles == null;
  const sinComprobante = hayPapeles ? (dc.anticipos || []).filter(a => a.nuevo && !(a.papeles || []).some(esComprobante)).length : 0;
  // Para el PDF y el Excel: si todavía se están buscando, se esperan.
  const completa = async () => {
    if (hayPapeles || !huella) return dc;
    const r = await datos.papelesDeLosAnticipos(d.anticipos);
    return r.error ? d : conComprobantes(d, r.papeles, r.notas);
  };
  const conMarca = rubros.filter(r => !r.es_titulo && r.pasa && Number(r.esta) > 0);
  // Las planillas anteriores que se ven en columnas; las más viejas se juntan.
  const juntas = anteriores.length > MAX_COLUMNAS ? anteriores.slice(0, anteriores.length - MAX_COLUMNAS) : [];
  const sueltas = anteriores.slice(juntas.length);

  const hecho = async (r, dicho = "") => {
    if (r?.error) { setAviso(r.error); return r; }
    setAviso(dicho);
    await cargar();
    onCambio?.();
    return r;
  };
  const conCandado = async (que, fn) => { setOcupado(que); try { return await fn(); } finally { setOcupado(""); } };

  const numeroDe = rubroObraId => {
    const r = porIdObra.get(Number(rubroObraId));
    return r ? (r.numero ?? r.codigo ?? "·") : null;
  };
  // Funciones y no componentes, para que no se rearmen en cada vuelta.
  const marcaRubro = ({ rubroObraId, partidaId = null, onElegir }) => {
    const nro = numeroDe(rubroObraId);
    const r = porIdObra.get(Number(rubroObraId));
    const estilo = { fontSize: 11, borderRadius: 6, padding: "2px 7px", whiteSpace: "nowrap", border: "none", fontFamily: colors.font,
      cursor: onElegir ? "pointer" : "default" };
    // Contra una orden de cambio que todavía no se aprobó: en ámbar, como en el resto de FOREMAN.
    if (!rubroObraId && partidaId) {
      const destino = destinoDelRenglon({ orden_cambio_linea_id: partidaId }, { ordenes: ocs.ordenes, lineas: ocs.lineas });
      return (
        <button type="button" className="destino-por-aprobar" onClick={onElegir || undefined} title={detalleDelDestino(destino)}
          style={{ ...estilo, color: "#7c3d06", background: colors.warningSoft }}>{dichoDelDestino(destino, { corto: true })}</button>
      );
    }
    if (!rubroObraId) {
      return onElegir
        ? <button type="button" onClick={onElegir} style={{ ...estilo, color: colors.danger, background: colors.dangerSoft }}>Elegir</button>
        : <span style={{ ...estilo, color: colors.danger, background: colors.dangerSoft }}>falta</span>;
    }
    return (
      <button type="button" onClick={onElegir || undefined} title={r?.descripcion || ""}
        style={{ ...estilo, color: colors.brand, background: colors.brandSoft }}>{nro ?? "·"}</button>
    );
  };

  const respaldos = ({ lista = [], linea, contratoRubroId, para }) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start" }}>
      {lista.map(a => (
        <span key={a.id} style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
          <button type="button" onClick={() => abrirArchivo(a.storage_path, { nombre: a.nombre })} title={a.nota || ""}
            style={{ border: "none", background: "none", padding: 0, color: colors.inkSoft, fontSize: 11.5, cursor: "pointer", fontFamily: colors.font, textAlign: "left" }}>
            📎 {a.nombre}
          </button>
          {editar && <button type="button" aria-label="Quitar" onClick={async () => hecho(await datos.quitarArchivo(a))}
            style={{ border: "none", background: "none", color: colors.muted, cursor: "pointer", fontSize: 12 }}>×</button>}
        </span>
      ))}
      {editar && (
        <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
          <Boton tono="borde" chico onClick={() => { subirPara.current = { linea, contratoRubroId }; subir.current?.click(); }}>Subir</Boton>
          {puedeControl && <Boton tono="borde" chico onClick={() => setDelControl({ linea: linea || null, contratoRubroId: contratoRubroId || null, para })}>Del control</Boton>}
        </span>
      )}
    </div>
  );
  // El papel del control va a toda la planilla o a un renglón. A cuál, lo dice `delControl`.
  const lineaDelControl = delControl
    ? delControl.linea || (delControl.contratoRubroId ? rubros.find(r => Number(r.id) === Number(delControl.contratoRubroId))?.linea_id : null) || null
    : null;
  const yaTomados = !delControl ? [] : (d.archivos || [])
    .filter(a => a.factura_id && (delControl.linea || delControl.contratoRubroId ? lineaDelControl && Number(a.linea_id) === Number(lineaDelControl) : !a.linea_id))
    .map(a => a.factura_id);
  const tomarDelControl = async f => hecho(await datos.anexarDelControl({ contratoId: k.id, planillaId: p.id, lineaId: delControl.linea,
    contratoRubroId: delControl.contratoRubroId, factura: f, quien: currentUser }), `Anexado: ${datos.nombreDelPapel(f)}.`);
  const pdfConAnexos = () => conCandado("pdf-anexos", async () => {
    try {
      const { bajarPdfDeLiquidacion } = await import("./pdf");
      const { faltaron } = await bajarPdfDeLiquidacion(await completa(), { proyecto, conAnexos: true });
      if (faltaron.length) {
        setAviso(`El PDF salió, pero ${faltaron.length === 1 ? "un anexo no se pudo abrir" : `${faltaron.length} anexos no se pudieron abrir`}: su hoja lo dice.`);
      }
    } catch (e) { setAviso(`No se pudo armar el PDF: ${e?.message || e}`); }
  });

  const alSubir = async e => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    const para = subirPara.current || {};
    for (const file of files) {
      const r = await conCandado("subir", () => datos.subirArchivo({ contratoId: k.id, planillaId: p.id, lineaId: para.linea || null,
        contratoRubroId: para.contratoRubroId || null, file, quien: currentUser }));
      if (r.error) { setAviso(r.error); break; }
    }
    subirPara.current = null;
    await cargar();
  };

  const enviar = async () => {
    if (falta.length) { setVerFaltas(true); return; }
    await conCandado("enviar", async () => hecho(await datos.enviar(p.id), "Enviada. Le toca al residente."));
  };
  const aprobar = async () => conCandado("aprobar", async () => hecho(await datos.aprobar(p.id),
    p.estado === "enviada" ? "Aprobada. Le toca a la oficina." : "Lista para pago."));
  const observar = async () => {
    if (!observando.trim()) { setAviso("Para observar hay que escribir qué hay que corregir."); return; }
    await conCandado("observar", async () => { const r = await hecho(await datos.observar(p.id, observando.trim()), "Observada: vuelve un paso."); if (!r?.error) setObservando(""); });
  };

  // ── Las columnas de la tabla de rubros ──
  const colsAnteriores = [
    ...(juntas.length ? [{ clave: "juntas", texto: `PL. 1–${juntas[juntas.length - 1].numero}`, numeros: juntas.map(c => c.numero) }] : []),
    ...sueltas.map(c => ({ clave: `n${c.numero}`, texto: `PLANILLA ${c.numero}`, numeros: [c.numero] })),
  ];
  const deColumna = (r, col) => (r.por_planilla || []).filter(x => col.numeros.includes(x.numero)).reduce((s, x) => s + Number(x.cantidad || 0), 0);
  const nroRubro = (() => { let i = 0; const m = {}; rubros.forEach(r => { if (!r.es_titulo) m[r.id] = ++i; }); return m; })();
  const rubrosAVer = editar || verTodo ? rubros : rubros.filter(r => r.es_titulo || Number(r.esta) > 0 || r.pasa);

  const blanco = { background: "#fff", color: colors.brand, border: "1.5px solid #fff" };
  const proyecto = proyectoDe?.(k.obra_id) || "";
  const botonArriba = editar
    ? <Boton tono="borde" style={blanco} apagado={falta.length > 0} ocupado={ocupado === "enviar"} onClick={enviar}>Enviar a aprobación</Boton>
    : toca.aprobar
      ? <Boton tono="borde" style={blanco} ocupado={ocupado === "aprobar"} onClick={aprobar}>{p.estado === "enviada" ? "Aprobar y pasar a la oficina" : "Dar el visto de la oficina"}</Boton>
      : null;
  const hayDecision = !editar && (toca.aprobar || toca.observar);
  const hayPago = (p.estado === "lista_para_pago" && oficina) || p.estado === "pagada";
  const quien = !editar && !hayDecision && !hayPago ? leTocaA(p) : null;
  // Los anticipos: lo entregado que esta planilla alcanza a ver, lo que restaron las anteriores y lo que resta esta.
  const entregado = Number(d.anticipo_total) || 0;
  const restadoAntes = Number(d.anticipos_antes) || 0;
  const restaEsta = Number(esta.anticipo) || 0;
  const quedaAnticipo = Math.round((entregado - restadoAntes - restaEsta) * 100) / 100;
  const hayAnticipos = entregado > 0 || restadoAntes > 0 || restaEsta > 0;
  const pctDeEsta = k.anticipo_pct != null ? Math.round(Number(esta.base) * Number(k.anticipo_pct)) / 100 : 0;
  const notaAnticipo = !hayAnticipos ? null
    : p.es_final ? (restaEsta > 0 ? "planilla final: resta todo lo que quedaba" : null)
      : k.anticipo_pct != null
        ? (restaEsta < pctDeEsta - 0.005 ? `lo que quedaba; el ${pct(k.anticipo_pct)} habría sido ${plata(pctDeEsta)}` : `el ${pct(k.anticipo_pct)} de lo que liquida esta planilla`)
        : quedaAnticipo > 0.005 ? `la planilla no alcanza para todo: ${plata(quedaAnticipo)} pasan a la siguiente` : "todo lo entregado";
  const nadaQuePagar = Number(esta.total_a_pagar) <= 0;
  const sinPago = cerradaSinPago({ ...p, total_a_pagar: esta.total_a_pagar });
  const ant = anteriores[anteriores.length - 1];
  const otrosDelPago = [
    Number(esta.adicionales) > 0 && <Renglon key="ad" texto="+ Trabajos adicionales, con IVA" valor={plata(Number(esta.adicionales) + Number(esta.adicionales_iva))} />,
    Number(esta.descuentos) > 0 && <Renglon key="de" texto="− Descuentos del período" valor={plata(-esta.descuentos)} />,
    Number(esta.devolucion) > 0 && <Renglon key="dv" texto="+ Devolución del fondo de garantía" valor={plata(esta.devolucion)} />,
    Number(esta.saldo_anterior) > 0 && <Renglon key="sa" texto="+ Saldo de planillas anteriores" valor={plata(esta.saldo_anterior)}
      nota={ant ? `de la N° ${ant.numero}: se pagaron ${plata(ant.pagado)} de ${plata(ant.total_a_pagar)}` : null} />,
  ].filter(Boolean);
  let filaEsta = -1;

  return (
    <PantallaCompleta volver={k.codigo} onVolver={() => onAbrirContrato(k.id)}
      titulo={<>Planilla de liquidación N° {p.numero}{p.es_final && <Chip tono="ambar" style={{ verticalAlign: "middle", marginLeft: 8 }}>FINAL</Chip>}</>}
      sub={<>{k.proveedor_nombre} · {k.objeto || k.codigo}{proyecto ? ` · ${proyecto}` : ""} · <Chip tono={estado.tono}>{estado.texto}</Chip></>}
      derecha={<><CifraDeArriba texto="TOTAL A PAGAR" valor={plata(esta.total_a_pagar)} />{botonArriba}</>}>
      <input ref={subir} type="file" multiple hidden onChange={alSubir} />
      <Pasos estado={p.estado} />

      {p.estado === "borrador" && (
        <Suspense fallback={null}>
          <EntregaDelProveedor planillaId={p.id} onCambio={() => hecho({})} />
        </Suspense>
      )}
      {p.observada_texto && (
        <div style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, color: "#7f1d1d", borderRadius: 10, padding: "10px 14px", fontSize: 14, marginBottom: 10 }}>
          <b>Observada{p.observada_nombre ? ` por ${p.observada_nombre}` : ""}:</b> «{p.observada_texto}»
        </div>
      )}
      {aviso && (
        <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, color: "#7c3d06", borderRadius: 10, padding: "9px 14px", fontSize: 14, marginBottom: 10, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span>{aviso}</span><button type="button" onClick={() => setAviso("")} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 16 }}>×</button>
        </div>
      )}

      {editar && falta.length > 0 && (
        <div style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 10, padding: "10px 14px", fontSize: 14, marginBottom: 10, color: colors.danger }}>
          <b>Para enviarla:</b>{" "}
          {verFaltas || falta.length === 1
            ? <ul style={{ margin: "6px 0 0", paddingLeft: 20, fontWeight: 600 }}>{falta.map((f, i) => <li key={i}>{f}</li>)}</ul>
            : <>{falta[0]}{" "}<button type="button" onClick={() => setVerFaltas(true)} style={{ border: "none", background: "none", padding: 0, color: colors.danger, textDecoration: "underline", cursor: "pointer", fontFamily: colors.font, fontSize: 14 }}>
                Y {falta.length - 1} cosa{falta.length - 1 === 1 ? "" : "s"} más.</button></>}
        </div>
      )}

      {hayDecision && (
        <Caja titulo="TU DECISIÓN">
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
            {toca.aprobar && (
              <Boton tono="ok" ocupado={ocupado === "aprobar"} onClick={aprobar}>
                {p.estado === "enviada" ? "Aprobar y pasar a la oficina" : "Dar el visto de la oficina"}
              </Boton>
            )}
            {toca.observar && (
              <div style={{ flex: 1, minWidth: 260, display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
                <textarea value={observando} onChange={e => setObservando(e.target.value)} placeholder="Qué hay que corregir. Es obligatorio para observar."
                  style={{ flex: 1, minWidth: 220, boxSizing: "border-box", minHeight: 44, border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: 9, fontFamily: colors.font, fontSize: 14 }} />
                <Boton tono="ambar" ocupado={ocupado === "observar"} onClick={observar}>Observar</Boton>
              </div>
            )}
          </div>
          {toca.aprobar && adicionales.some(l => !l.precio_aprobado_at) && (
            <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 8 }}>
              {p.estado === "enviada"
                ? "Si no aprobás vos el precio de los adicionales, lo aprueba la oficina. Sin ese precio aprobado no queda lista para pago."
                : "Falta aprobar el precio de los adicionales: está en su renglón."}
            </div>
          )}
        </Caja>
      )}

      {p.estado === "lista_para_pago" && oficina && (
        <Caja titulo="EL PAGO">
          {nadaQuePagar ? (
            <div className="cerrar-sin-pago" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
              <span style={{ flex: 1, minWidth: 240 }}>
                {restaEsta > 0 ? "Los anticipos entregados ya cubren esta planilla" : "Esta planilla no deja nada por pagar"}: <b>no hay pago que registrar</b>.
                {quedaAnticipo > 0.005 ? ` Quedan ${plata(quedaAnticipo)} de anticipo para la planilla siguiente.` : ""}
              </span>
              <Boton tono="ok" ocupado={ocupado === "cerrar"} onClick={() => conCandado("cerrar", async () =>
                hecho(await datos.pagar(p.id, { monto: 0, fecha: hoy() }), "Planilla cerrada sin pago."))}>Cerrar la planilla sin pago</Boton>
            </div>
          ) : (
            <RegistrarPago contratoId={k.id} sugerido={esta.total_a_pagar}
              onRegistrar={async pago => { const r = await datos.pagar(p.id, pago); if (!r.error) await hecho(r, "Pago registrado."); return r; }} />
          )}
        </Caja>
      )}
      {p.estado === "pagada" && sinPago && (
        <Caja titulo="EL PAGO">
          <div style={{ fontSize: 14 }}>
            <b>Cerrada sin pago</b>{p.pago_fecha ? ` el ${fechaLarga(p.pago_fecha)}` : ""}: no quedaba nada por pagar.
            {p.pagado_nombre && <span style={{ fontSize: 12, color: colors.muted }}> La cerró {p.pagado_nombre}.</span>}
          </div>
        </Caja>
      )}
      {p.estado === "pagada" && !sinPago && (
        <Caja titulo="EL PAGO">
          {!corrigiendoPago ? (
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
              <span>
                Pagado <b>{plata(p.pagado)}</b>{p.pago_fecha ? ` el ${fechaLarga(p.pago_fecha)}` : ""}
                {p.pago_tr ? <> · <b>TR {p.pago_tr}</b></> : ""}{p.pago_referencia ? ` · ${p.pago_referencia}` : ""}
                {pagadaEnParte({ ...p, total_a_pagar: esta.total_a_pagar }) ? " · el saldo pasa a la planilla siguiente" : ""}
              </span>
              {!p.pago_factura_id && <Chip tono="ambar">falta la factura</Chip>}
              {p.pagado_nombre && <span style={{ fontSize: 12, color: colors.muted }}>Lo registró {p.pagado_nombre}.</span>}
              {oficina && <Boton tono="borde" chico onClick={() => setCorrigiendoPago(true)}>{p.pago_factura_id ? "Corregir el pago" : "Ligar la factura o corregir el pago"}</Boton>}
            </div>
          ) : (
            <RegistrarPago contratoId={k.id} sugerido={esta.total_a_pagar} texto="Guardar el pago"
              antes={{ monto: p.pagado, fecha: p.pago_fecha, referencia: p.pago_referencia, facturaId: p.pago_factura_id }}
              onCancelar={() => setCorrigiendoPago(false)}
              onRegistrar={async pago => { const r = await datos.pagar(p.id, pago); if (!r.error) { setCorrigiendoPago(false); await hecho(r, "Pago corregido."); } return r; }} />
          )}
        </Caja>
      )}
      {quien && (
        <div style={{ fontSize: 14, marginBottom: 10 }}>Ahora le toca a: <b>{quien}</b>.</div>
      )}

      <Caja>
        <div style={{ display: "flex", gap: "10px 18px", flexWrap: "wrap", alignItems: "center", fontSize: 14 }}>
          {editar ? (
            <>
              <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>Período <CampoFecha valor={p.desde} ariaLabel="Desde" onGuardar={async v => hecho(await datos.guardarPlanilla(p.id, { desde: v }))} />
                al <CampoFecha valor={p.hasta} ariaLabel="Hasta" onGuardar={async v => hecho(await datos.guardarPlanilla(p.id, { hasta: v }))} /></span>
              <label style={{ display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
                <input type="checkbox" checked={!!p.es_final} onChange={async e => hecho(await datos.guardarPlanilla(p.id, { es_final: e.target.checked }))} />
                <b>Planilla final</b>
              </label>
              {p.es_final && k.garantia_pct != null && (
                <label style={{ display: "inline-flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
                  <input type="checkbox" checked={!!p.devuelve_garantia} onChange={async e => hecho(await datos.guardarPlanilla(p.id, { devuelve_garantia: e.target.checked }))} />
                  devuelve el fondo de garantía
                </label>
              )}
            </>
          ) : (
            <span>Período: <b>{p.desde && p.hasta ? periodoLargo(p.desde, p.hasta) : "sin período"}</b>{p.creado_nombre ? ` · cargada por ${p.creado_nombre}` : ""}</span>
          )}
          <span style={{ flex: 1 }} />
          <Boton tono="borde" ocupado={ocupado === "pdf"} onClick={() => conCandado("pdf", async () => {
            try { const { bajarPdfDeLiquidacion } = await import("./pdf"); await bajarPdfDeLiquidacion(await completa(), { proyecto }); }
            catch (e) { setAviso(`No se pudo armar el PDF: ${e?.message || e}`); }
          })}>{ocupado === "pdf" ? "Armando…" : "Bajar en PDF"}</Boton>
          <Boton tono="borde" ocupado={ocupado === "excel"} onClick={() => conCandado("excel", async () => {
            try { const { bajarExcelDeLiquidacion } = await import("./excel"); await bajarExcelDeLiquidacion(await completa(), { proyecto }); }
            catch (e) { setAviso(`No se pudo armar el Excel: ${e?.message || e}`); }
          })}>{ocupado === "excel" ? "Armando…" : "Bajar en Excel"}</Boton>
          {oficina && puede?.("cde.ver") && <Boton tono="borde" onClick={() => setEnlace(true)}>Enlace del Externo</Boton>}
        </div>
        {editar && <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 8 }}>Se guarda sola mientras se carga; «Enter» baja al renglón siguiente.</div>}
      </Caja>

      <Caja titulo="RENGLONES DEL CONTRATO" sinRelleno
        extra={!editar && (conMarca.length ? `${conMarca.length} pasa${conMarca.length === 1 ? "" : "n"} lo contratado` : null)}>
        {!editar && (
          <div style={{ padding: "0 14px 6px", fontSize: 13 }}>
            <button type="button" onClick={() => setVerTodo(v => !v)} style={{ border: "none", background: "none", padding: 0, color: colors.brand, cursor: "pointer", fontFamily: colors.font, fontSize: 13 }}>
              {verTodo ? "Ver solo lo que tiene cantidad en esta planilla" : "Ver todos los renglones del contrato"}
            </button>
          </div>
        )}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <th style={{ ...th, width: 36 }}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={th}>UND</th>
              <th style={{ ...th, ...num }}>CONTRATADO</th><th style={{ ...th, ...num }}>P. UNIT.</th>
              {colsAnteriores.map(c => <th key={c.clave} style={{ ...th, ...num }}>{c.texto}</th>)}
              <th style={{ ...th, ...num, background: colors.warningSoft, color: colors.warning }}>ESTA PLANILLA</th>
              <th style={{ ...th, ...num }}>ACUMULADO</th><th style={{ ...th, ...num }}>SALDO</th>
              <th style={{ ...th, ...num }}>VALOR</th><th style={th}>RESPALDO</th>
            </tr></thead>
            <tbody>
              {rubrosAVer.map(r => {
                if (r.es_titulo) {
                  return <tr key={r.id}><td style={{ ...td, background: colors.bg }} /><td colSpan={9 + colsAnteriores.length} style={{ ...td, background: colors.bg, fontWeight: 800, fontSize: 12.5, color: colors.inkSoft, letterSpacing: 0.5 }}>{r.descripcion}</td></tr>;
                }
                filaEsta += 1;
                const sinRespaldo = r.pasa && !r.respaldos?.length;
                return (
                  <tr key={r.id} style={{ boxShadow: r.pasa ? `inset 3px 0 0 ${colors.danger}` : "none" }}>
                    <td style={td}>{nroRubro[r.id]}</td>
                    <td style={{ ...td, minWidth: 200 }}>{r.descripcion}
                      {r.pasa && <div><Chip tono="mal">pasa lo contratado: +{cantidad(Number(r.acumulado) - Number(r.contratado))} {r.unidad || ""}{sinRespaldo ? " · falta el respaldo" : ""}</Chip></div>}
                    </td>
                    <td style={td}>{r.unidad}</td>
                    <td style={{ ...td, ...num }}>{cantidad(r.contratado)}</td>
                    <td style={{ ...td, ...num }}>{plata(r.precio_unitario)}</td>
                    {colsAnteriores.map(c => <td key={c.clave} style={{ ...td, ...num, color: colors.muted }}>{cantidad(deColumna(r, c))}</td>)}
                    <td style={{ ...td, ...num, background: "#FFFBF4" }}>
                      <CampoNumero valor={r.esta} deshabilitado={!editar} resaltar ancho={110} ariaLabel={`Cantidad de ${r.descripcion}`} celda={{ fila: filaEsta, col: "esta" }}
                        onGuardar={async v => hecho(await datos.guardarCantidad(p.id, r.id, v))} />
                    </td>
                    <td style={{ ...td, ...num, color: r.pasa ? colors.danger : colors.ink, fontWeight: r.pasa ? 700 : 400 }}>{cantidad(r.acumulado)}</td>
                    <td style={{ ...td, ...num, color: r.pasa ? colors.danger : colors.ink, fontWeight: r.pasa ? 700 : 400 }}>{cantidad(r.saldo)}</td>
                    <td style={{ ...td, ...num }}>{plata(r.valor_esta)}</td>
                    <td style={td}>
                      {(r.respaldos?.length || editar || r.pasa)
                        ? respaldos({ lista: r.respaldos, linea: r.linea_id, contratoRubroId: r.id, para: `Rubro: ${r.descripcion}` })
                        : <span style={{ color: colors.muted }}>—</span>}
                    </td>
                  </tr>
                );
              })}
              <tr>
                <td style={{ ...td, background: colors.bg }} />
                <td colSpan={7 + colsAnteriores.length} style={{ ...td, background: colors.bg, fontWeight: 800 }}>Valor de esta planilla, sin IVA</td>
                <td style={{ ...td, ...num, background: colors.bg, fontWeight: 800, fontSize: 15 }}>{plata(esta.base)}</td>
                <td style={{ ...td, background: colors.bg }} />
              </tr>
            </tbody>
          </table>
        </div>
      </Caja>
      {(editar || adicionales.length > 0) && (
        <Caja titulo="TRABAJOS ADICIONALES" extra="llevan IVA; no se les descuenta garantía ni anticipo" sinRelleno>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr>
                <th style={th}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={th}>UND</th><th style={{ ...th, ...num }}>CANTIDAD</th>
                <th style={{ ...th, ...num }}>P. UNIT.</th><th style={{ ...th, ...num }}>VALOR</th><th style={{ ...th, ...num }}>IVA {pct(k.iva_pct)}</th>
                <th style={th}>RUBRO</th><th style={th}>RESPALDO</th><th style={th}>PRECIO</th>{editar && <th style={th} />}
              </tr></thead>
              <tbody>
                {adicionales.map((l, i) => (
                  <tr key={l.id} style={{ background: "#FFFBF4", boxShadow: `inset 3px 0 0 ${colors.warning}` }}>
                    <td style={td}>{i + 1}</td>
                    <td style={{ ...td, minWidth: 180 }}><CampoTexto valor={l.descripcion} deshabilitado={!editar} negrita placeholder="Qué se hizo" ariaLabel="Descripción del adicional"
                      onGuardar={async v => hecho(await datos.guardarLinea(l.id, { descripcion: v }))} /></td>
                    <td style={td}><CampoTexto valor={l.unidad} deshabilitado={!editar} ancho={48} placeholder="m²" ariaLabel="Unidad"
                      onGuardar={async v => hecho(await datos.guardarLinea(l.id, { unidad: v || null }))} /></td>
                    <td style={{ ...td, ...num }}><CampoNumero valor={l.cantidad} deshabilitado={!editar} ariaLabel="Cantidad del adicional"
                      onGuardar={async v => hecho(await datos.guardarLinea(l.id, { cantidad: v }))} /></td>
                    <td style={{ ...td, ...num }}><CampoNumero valor={l.precio_unitario} deshabilitado={!editar} ariaLabel="Precio del adicional"
                      onGuardar={async v => hecho(await datos.guardarLinea(l.id, { precio_unitario: v }))} /></td>
                    <td style={{ ...td, ...num }}>{plata(l.valor_calculado)}</td>
                    <td style={{ ...td, ...num }}>{plata(l.iva)}</td>
                    <td style={td}>{marcaRubro({ rubroObraId: l.obra_rubro_id, partidaId: l.orden_cambio_linea_id, onElegir: editar ? () => { setBusca(""); setEligiendo({ linea: l }); } : null })}</td>
                    <td style={td}>{respaldos({ lista: l.respaldos, linea: l.id, para: `Adicional: ${l.descripcion || `N° ${i + 1}`}` })}</td>
                    <td style={td}>
                      {l.precio_aprobado_at
                        ? <span style={{ fontSize: 11, color: colors.success, fontWeight: 700 }}>aprobado{l.precio_aprobado_nombre ? ` por ${l.precio_aprobado_nombre}` : ""}</span>
                        : toca.aprobarPrecio
                          ? <PrecioPorAprobar linea={l} ocupado={ocupado === `precio${l.id}`}
                              onAprobar={async precio => conCandado(`precio${l.id}`, async () => hecho(await datos.aprobarPrecio(l.id, precio), "Precio aprobado."))} />
                          : <Chip tono="ambar">por aprobar</Chip>}
                    </td>
                    {editar && <td style={td}><button type="button" aria-label="Quitar el adicional" onClick={async () => hecho(await datos.borrarLinea(l.id))}
                      style={{ border: "none", background: "none", color: colors.muted, cursor: "pointer", fontSize: 14 }}>×</button></td>}
                  </tr>
                ))}
                {editar && (
                  <tr><td colSpan={11} style={td}>
                    <Boton tono="borde" chico onClick={async () => hecho(await datos.agregarLinea(p.id, "adicional", adicionales.length + 1))}>+ Trabajo adicional</Boton>
                    <span style={{ fontSize: 11.5, color: colors.inkSoft, marginLeft: 8 }}>Para aprobarse necesita su rubro, su respaldo y que el residente o la oficina apruebe el precio.</span>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Caja>
      )}

      {(editar || descuentos.length > 0) && (
        <Caja titulo="DESCUENTOS DEL PERÍODO" extra="reparaciones, material repuesto, multas" sinRelleno>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead><tr><th style={{ ...th, width: 36 }}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={{ ...th, ...num, width: 130 }}>VALOR</th><th style={{ ...th, width: 240 }}>RESPALDO</th>{editar && <th style={{ ...th, width: 36 }} />}</tr></thead>
              <tbody>
                {descuentos.map((l, i) => (
                  <tr key={l.id}>
                    <td style={td}>{i + 1}</td>
                    <td style={{ ...td, minWidth: 200 }}><CampoTexto valor={l.descripcion} deshabilitado={!editar} placeholder="Por qué se descuenta" ariaLabel="Descripción del descuento"
                      onGuardar={async v => hecho(await datos.guardarLinea(l.id, { descripcion: v }))} /></td>
                    <td style={{ ...td, ...num }}><CampoNumero valor={l.valor} deshabilitado={!editar} ariaLabel="Valor del descuento"
                      onGuardar={async v => hecho(await datos.guardarLinea(l.id, { valor: v }))} /></td>
                    <td style={td}>{respaldos({ lista: l.respaldos, linea: l.id, para: `Descuento: ${l.descripcion || `N° ${i + 1}`}` })}</td>
                    {editar && <td style={td}><button type="button" aria-label="Quitar el descuento" onClick={async () => hecho(await datos.borrarLinea(l.id))}
                      style={{ border: "none", background: "none", color: colors.muted, cursor: "pointer", fontSize: 14 }}>×</button></td>}
                  </tr>
                ))}
                {editar && <tr><td colSpan={5} style={td}><Boton tono="borde" chico onClick={async () => hecho(await datos.agregarLinea(p.id, "descuento", descuentos.length + 1))}>+ Descuento</Boton></td></tr>}
              </tbody>
            </table>
          </div>
        </Caja>
      )}
      {!editar && !descuentos.length && (
        <Caja titulo="DESCUENTOS DEL PERÍODO"><span style={{ fontSize: 13, color: colors.muted }}>Sin descuentos.</span></Caja>
      )}

      <AnexosDeLaPlanilla archivos={dc.archivos || []} editar={editar} puedeControl={puedeControl} ocupado={ocupado}
        buscando={buscandoPapeles} errorDeComprobantes={papeles?.error || ""} sinComprobante={sinComprobante}
        onSubir={() => { subirPara.current = { linea: null, contratoRubroId: null }; subir.current?.click(); }}
        onDelControl={() => setDelControl({ linea: null, contratoRubroId: null, para: "Toda la planilla" })}
        onNota={async (a, v) => hecho(await datos.guardarNotaDelArchivo(a.id, v))}
        onQuitar={async a => hecho(await datos.quitarArchivo(a))}
        onPdfConAnexos={pdfConAnexos} />

      <Caja titulo="LO QUE SE PAGA">
        <div className="liq-paga">
          <div>
            <Renglon texto={`Planilla ${p.numero}, sin IVA`} valor={plata(esta.base)} />
            <Renglon texto={`+ IVA ${pct(k.iva_pct)}`} valor={plata(esta.iva)} />
            <Renglon texto="Valor" valor={plata(esta.valor)} raya />
          </div>
          <div>
            {k.garantia_pct != null && <Renglon texto={`− Fondo de garantía (${pct(k.garantia_pct)})`} valor={plata(-esta.garantia)} />}
            {hayAnticipos && <Renglon texto="− Anticipos entregados" valor={plata(-restaEsta)} nota={notaAnticipo} />}
            <Renglon texto="Total de la planilla" valor={plata(esta.total)} raya />
          </div>
          <div>
            {otrosDelPago.length ? otrosDelPago : <div style={{ fontSize: 13, color: colors.muted, padding: "3px 0" }}>Sin adicionales, descuentos ni saldos.</div>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", justifyContent: "center" }}>
            <div style={{ fontSize: 11.5, color: colors.muted, letterSpacing: 0.4, fontWeight: 700 }}>TOTAL A PAGAR</div>
            <div style={{ fontSize: 24, fontWeight: 900, fontVariantNumeric: "tabular-nums" }}>{plata(esta.total_a_pagar)}</div>
            {p.estado === "pagada" && <div style={{ fontSize: 12.5, color: colors.success, fontWeight: 700 }}>Pagado: {plata(p.pagado)}</div>}
          </div>
        </div>
        <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 10 }}>
          Las retenciones del SRI se registran al pagar, en el control, como hoy. Las cuentas las hace la base.
        </div>
      </Caja>

      {hayAnticipos && (
        <Caja titulo="ANTICIPOS ENTREGADOS" extra="lo que ya se le pagó al contratista; se cargan en el contrato" sinRelleno>
          <div style={{ display: "flex", gap: "10px 26px", flexWrap: "wrap", alignItems: "flex-start" }}>
            {/* 600 de base: al ancho de un iPad de pie la suma de la derecha baja debajo de la tabla, y el monto no queda escondido. */}
            <div style={{ flex: "3 1 600px", minWidth: 0, overflowX: "auto" }}>
              <table className="anticipos-de-la-planilla" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr>
                  <th style={{ ...th, width: 96 }}>FECHA</th><th style={th}>DE DÓNDE SALE</th><th style={th}>A NOMBRE DE</th><th style={th}>QUÉ ES · COMPROBANTE</th>
                  <th style={{ ...th, ...num, width: 120 }}>MONTO</th>
                </tr></thead>
                <tbody>
                  {(dc.anticipos || []).map(a => (
                    <tr key={a.id}>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{fechaCorta(a.fecha) || "—"}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{[a.de_donde || "A mano", a.tr ? `TR${a.tr}` : null].filter(Boolean).join(" · ")}</td>
                      <td style={td}>{a.a_nombre_de || <span style={{ color: colors.muted }}>sin nombre</span>}</td>
                      <td style={{ ...td, fontSize: 13, color: colors.inkSoft, overflowWrap: "anywhere", minWidth: 170 }}>
                        {[a.detalle, a.nota].filter(Boolean).join(" · ")}
                        {a.nuevo && anteriores.length > 0 && <Chip tono="ambar" style={{ marginLeft: 6 }}>nuevo en esta planilla</Chip>}
                        {/* El comprobante va acá abajo y no en otra columna: al ancho de un iPad de pie, una más escondía el monto. */}
                        <div className="comprobante-del-anticipo" style={{ fontSize: 12.5, marginTop: 4 }}>
                        {a.papeles == null
                          ? <span style={{ color: colors.muted }}>{papeles?.error ? "no se pudo leer" : "buscando…"}</span>
                          : <div style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: "flex-start" }}>
                            {/* El comprobante y, si su orden de compra la tiene, la cotización: cada uno se abre por su lado. */}
                            {a.papeles.map(x => (
                              <button key={x.ruta} type="button" aria-label={`Abrir: ${x.nombre}`} onClick={() => abrirArchivo(x.ruta, { nombre: x.nombre })}
                                style={{ border: "none", background: "none", padding: 0, color: colors.brand, cursor: "pointer", fontSize: 12.5, fontFamily: colors.font, textAlign: "left" }}>
                                📎 {rotuloDelPapel(x)}
                              </button>
                            ))}
                            {!a.papeles.some(esComprobante) && <Chip tono="ambar">sin comprobante</Chip>}
                            {a.papeles.length > 0 && !a.nuevo && a.planilla != null && <span style={{ color: colors.muted, fontSize: 11.5 }}>anexo de la planilla N° {a.planilla}</span>}
                            {a.sobre_la_cotizacion && <span className="sobre-la-cotizacion" style={{ color: colors.muted, fontSize: 11.5 }}>{a.sobre_la_cotizacion}</span>}
                          </div>}
                        </div>
                      </td>
                      <td style={{ ...td, ...num, fontWeight: 700 }}>{plata(a.monto)}</td>
                    </tr>
                  ))}
                  {!(d.anticipos || []).length && <tr><td colSpan={5} style={{ ...td, color: colors.muted, fontSize: 13 }}>Sin anticipos a la vista de esta planilla.</td></tr>}
                </tbody>
              </table>
            </div>
            <div style={{ flex: "1 1 260px", minWidth: 240, padding: "0 14px 12px" }}>
              <Renglon texto="Entregado" valor={plata(entregado)} />
              {restadoAntes > 0 && <Renglon texto="Lo restaron las planillas anteriores" valor={plata(-restadoAntes)} />}
              <Renglon texto="Resta esta planilla" valor={plata(-restaEsta)} />
              <Renglon texto="Queda por restar" valor={plata(quedaAnticipo)} raya />
              <div style={{ marginTop: 8 }}>
                <Boton tono="borde" chico onClick={() => onAbrirContrato(k.id)}>Ver los anticipos en el contrato</Boton>
              </div>
            </div>
          </div>
        </Caja>
      )}
      {/* Sin anticipos cargados, la planilla igual dice dónde van: se cargan en el contrato. */}
      {!hayAnticipos && (
        <Caja titulo="ANTICIPOS ENTREGADOS" extra="lo que ya se le pagó al contratista; se cargan en el contrato">
          <div className="sin-anticipos" style={{ display: "flex", gap: "8px 14px", flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 14, color: colors.inkSoft, flex: "1 1 320px", minWidth: 0 }}>
              Este contrato no tiene anticipos cargados, así que esta planilla no resta ninguno.{" "}
              {oficina
                ? "Se cargan en el contrato, en «Anticipos entregados»: ahí se traen los pagos que ya se le hicieron o se escriben a mano."
                : "Los carga la oficina, en el contrato."}{" "}
              {editar ? "Apenas se carguen, esta planilla los resta sola." : "Lo que se cargue ahora se resta en la planilla que sigue."}
            </span>
            <Boton tono={oficina ? "brand" : "borde"} chico onClick={() => onAbrirContrato(k.id)}>
              {oficina ? "Cargar los anticipos en el contrato" : "Ver el contrato"}
            </Boton>
          </div>
        </Caja>
      )}

      <div className="liq-dos-iguales">
        <Caja titulo="ACTIVIDADES EJECUTADAS">
          <CampoTexto multilinea valor={p.actividades} deshabilitado={!editar} placeholder="Qué se hizo en el período. Sale en la hoja impresa."
            onGuardar={async v => hecho(await datos.guardarPlanilla(p.id, { actividades: v || null }))} />
        </Caja>
        <Caja titulo="OBSERVACIONES">
          <CampoTexto multilinea valor={p.observaciones} deshabilitado={!editar} placeholder="Sale en la hoja impresa."
            onGuardar={async v => hecho(await datos.guardarPlanilla(p.id, { observaciones: v || null }))} />
        </Caja>
      </div>

      <Caja>
        <details>
          <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 700, color: colors.brand }}>Historial ({(d.historial || []).length})</summary>
          <div style={{ marginTop: 8 }}>
            {(d.historial || []).map(h => (
              <div key={h.id} style={{ padding: "6px 0", borderBottom: `1px solid ${colors.neutralSoft}`, fontSize: 13 }}>
                <span style={{ color: colors.muted, fontSize: 12 }}>{new Date(h.created_at).toLocaleString("es-EC", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} · {h.autor_nombre || "—"}</span> {h.detalle}
              </div>
            ))}
          </div>
        </details>
      </Caja>

      {editar && (!borrando ? (
        <button type="button" onClick={() => setBorrando(true)} style={{ border: "none", background: "none", padding: "6px 0", color: colors.danger, fontSize: 13, cursor: "pointer", fontFamily: colors.font }}>Borrar este borrador</button>
      ) : (
        <div style={{ fontSize: 13, background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 8, padding: 10, maxWidth: 460 }}>
          Se borra la planilla N° {p.numero} con todo lo cargado y sus archivos. No se puede deshacer.
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <Boton tono="mal" chico ocupado={ocupado === "borrar"} onClick={async () => conCandado("borrar", async () => {
              const r = await datos.borrarPlanilla(p.id);
              if (r.error) { setAviso(r.error); setBorrando(false); return; }
              onCambio?.(); onAbrirContrato(k.id);
            })}>Sí, borrarla</Boton>
            <Boton tono="borde" chico onClick={() => setBorrando(false)}>No</Boton>
          </div>
        </div>
      ))}

      {eligiendo && (
        <PresupuestoFlotante rubros={rubrosObra} busca={busca} onBusca={setBusca}
          eligiendo={{ texto: `¿Contra qué rubro va «${String(eligiendo.linea.descripcion || "el adicional").slice(0, 60)}»?` }}
          elegido={eligiendo.linea.obra_rubro_id ? `rubro:${eligiendo.linea.obra_rubro_id}` : eligiendo.linea.orden_cambio_linea_id ? `ocl:${eligiendo.linea.orden_cambio_linea_id}` : null}
          onElegir={async r => { setEligiendo(null); await hecho(await datos.guardarLinea(eligiendo.linea.id, { obra_rubro_id: r.id })); }}
          porAprobar={porAprobar} ordenEntera={false}
          onElegirPorAprobar={async (_que, lineaId) => { const cual = eligiendo.linea; setEligiendo(null); await hecho(await datos.guardarPartida("liq_planilla_lineas", cual.id, lineaId)); }}
          onCerrar={() => setEligiendo(null)} />
      )}
      {delControl && (
        <PapelesDelControl obraId={k.obra_id} para={delControl.para || "Toda la planilla"} tomados={yaTomados}
          onElegir={tomarDelControl} onCerrar={() => setDelControl(null)} />
      )}
      {enlace && (
        <Suspense fallback={null}>
          <EnlaceDelExterno contrato={k} currentUser={currentUser} onCerrar={() => setEnlace(false)} />
        </Suspense>
      )}
    </PantallaCompleta>
  );
}

/** El precio de un adicional: aprobarlo como está, o con otro. */
function PrecioPorAprobar({ linea, onAprobar, ocupado }) {
  const [cambiando, setCambiando] = useState(false);
  const [otro, setOtro] = useState(null);
  if (cambiando) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
        <CampoNumero valor={otro ?? linea.precio_unitario} ariaLabel="Otro precio" onGuardar={v => { setOtro(v); return {}; }} />
        <div style={{ display: "flex", gap: 4 }}>
          <Boton tono="ok" chico ocupado={ocupado} onClick={() => onAprobar(otro ?? Number(linea.precio_unitario))}>Aprobar este</Boton>
          <Boton tono="borde" chico onClick={() => { setCambiando(false); setOtro(null); }}>No</Boton>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
      <Boton tono="ok" chico ocupado={ocupado} onClick={() => onAprobar(null)}>Aprobar el precio {plata(linea.precio_unitario)}</Boton>
      <Boton tono="borde" chico onClick={() => setCambiando(true)}>Cambiarlo</Boton>
    </div>
  );
}
