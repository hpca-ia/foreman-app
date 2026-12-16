import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, Copy } from "lucide-react";
import { colors } from "../../theme/colors";
import { CAMPOS, ENTREGA, TIPOS, VACIA, tipoDeCuenta, tipoDeIdentificacion, avisoDeIdentificacion, avisoDelTelefono, paraElFormulario, hayDatos, sonIguales, esCorreo, correoDelProveedor, loQuePaso, loQueFalta, queLeyoLaFoto, cuentaParaElegir, dichoDeLosPuestos } from "./transferencia.js";
import { leerDatosDeCuenta } from "./leerDatosDeCuenta.js";
import { BANCOS, estaEnLaLista } from "./bancos.js";
import { esExpediente } from "./expedienteDelProveedor.js";
import { hayTransferencias, transferenciaDe, guardarTransferencia, buscarSusDatos, buscarElLugarDelProyecto, avisarAlProveedor } from "./transferenciaEnLaBase.js";

// PARA EL PROVEEDOR, en la orden de compra: su expediente, a dónde entrega, con
// quién se habla y a qué cuenta se le transfiere (Hernán, 13 y 14/12/2026).
// Los datos los pone quien pide o compras, se guardan solos al salir de cada
// casillero, y con el correo puesto FOREMAN le manda la orden y el comprobante
// de cada pago. Las reglas, en transferencia.js.
//
// SIEMPRE ABIERTO. Al principio los casilleros estaban detrás de un botón gris
// a mitad de la ventana: en dos días de uso nadie cargó ninguno, y Hernán pidió
// «no olvides poner el correo y datos bancarios en las órdenes».

/**
 * Lo que la ventana de la orden necesita saber y hacer con esos datos.
 *
 * @param solicitud  la orden en la base, o null si todavía no existe
 * @param proveedor  de quién es, para ofrecer los de su última orden
 * @param leadId     de qué proyecto, para ofrecer a dónde se entregó la última
 * @param llena      quien mira puede escribirlos: solo entonces se ponen solos
 */
export function useTransferencia({ solicitud, proveedor = "", ruc = "", leadId = null, quien, llena = true }) {
  const id = solicitud?.id ?? null;
  // null: todavía no se sabe. false: la base no tiene la migración 220 y no se muestra nada.
  const [hay, setHay] = useState(null);
  // La base ya tiene lo de la 221: el lugar de entrega y de qué son la cuenta y el número del titular.
  const [conEntrega, setConEntrega] = useState(false);
  // Y lo de la 222: el nombre del titular.
  const [conTitular, setConTitular] = useState(false);
  const [lugar, setLugar] = useState(null);
  const [form, setForm] = useState(VACIA);
  const [fila, setFila] = useState(null);
  const [avisos, setAvisos] = useState([]);
  // Los que se pusieron solos, de su ficha o de su última orden, mientras nadie los toque.
  const [puestos, setPuestos] = useState(null);
  const puestosRef = useRef(null);
  // Ya se sabe lo que la orden tenía guardado: antes, no se pone nada solo.
  const [cargada, setCargada] = useState(!id);
  const [estado, setEstado] = useState({ guardando: false, error: "" });
  // La foto con los datos de la cuenta: mientras NOVA la lee, y lo que dijo.
  const [leyendo, setLeyendo] = useState(false);
  const [leido, setLeido] = useState(null);
  // Si la foto trae dos o más cuentas, se elige a cuál se le paga (Hernán, 16/12/2026).
  const [cuentasLeidas, setCuentasLeidas] = useState([]);
  // Lo último escrito y lo último guardado, para guardar al cerrar la ventana.
  const ahora = useRef({ form: VACIA, fila: null, solicitud: null, hay: null });
  ahora.current = { ...ahora.current, form, solicitud, quien, hay, conEntrega, conTitular };
  const enCurso = useRef(null);

  useEffect(() => {
    let vivo = true;
    hayTransferencias().then(r => { if (vivo) { setConEntrega(r.entrega); setConTitular(r.titular); setHay(r.hay); } }, () => { if (vivo) setHay(false); });
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    if (!id || !hay) { setCargada(true); return undefined; }
    setCargada(false);
    let vivo = true;
    transferenciaDe(id).then(r => {
      if (!vivo) return;
      if (!r.error) {
        // Lo que ya se escribió acá no se pisa con lo que llega de la base.
        const tocado = !sonIguales(ahora.current.form, ahora.current.fila);
        ahora.current.fila = r.fila;
        setFila(r.fila); setAvisos(r.avisos);
        if (!tocado) { ahora.current.form = paraElFormulario(r.fila); setForm(ahora.current.form); }
      }
      setCargada(true);
    }, () => { if (vivo) setCargada(true); });
    return () => { vivo = false; };
  }, [id, hay]);

  // Y EL LUGAR DE LA ÚLTIMA ORDEN DE ESE PROYECTO, si esta no lo tiene.
  const sinLugar = !String(form.entrega || "").trim();
  useEffect(() => {
    if (!conEntrega || !sinLugar || !leadId) { setLugar(null); return undefined; }
    let vivo = true;
    buscarElLugarDelProyecto({ leadId, excepto: id }).then(r => { if (vivo) setLugar(r); }, () => {});
    return () => { vivo = false; };
  }, [conEntrega, sinLugar, leadId, id]);

  /** Guardar lo escrito. @returns null, o el error. `sol`: la orden recién creada. */
  const guardar = useCallback(async (sol = null, datos = null) => {
    // De a uno: dos guardados a la vez dejarían dos renglones en el historial.
    if (enCurso.current) await enCurso.current;
    const a = ahora.current, orden = sol || a.solicitud, escrito = datos || a.form;
    if (!a.hay || !orden?.id || sonIguales(escrito, a.fila)) return null;
    setEstado({ guardando: true, error: "" });
    const trabajo = guardarTransferencia(orden, escrito, a.fila, a.quien, { conEntrega: a.conEntrega, conTitular: a.conTitular }).catch(e => ({ error: e.message }));
    enCurso.current = trabajo;
    const r = await trabajo;
    enCurso.current = null;
    if (!r.error) { ahora.current.fila = r.fila; setFila(r.fila); }
    setEstado({ guardando: false, error: r.error || "" });
    return r.error || null;
  }, []);

  // CERRAR GUARDA: la ventana se puede cerrar con el cursor todavía en un casillero.
  useEffect(() => () => { guardar(); }, [guardar]);

  // LOS DE SU FICHA, O LOS DE SU ÚLTIMA ORDEN, SE PONEN SOLOS (Hernán, 16/12/2026:
  // «se llenan solos»; antes se ofrecían con «Usar estos»). Solo en una orden sin
  // datos, o con los que se pusieron solos y nadie tocó: si mientras tanto cambia
  // el proveedor, cambian con él. El lugar de entrega es de la obra: queda el que haya.
  useEffect(() => {
    if (!hay || !llena || !cargada) return undefined;
    const libre = () => !hayDatos(ahora.current.form) || (!!puestosRef.current && sonIguales(ahora.current.form, puestosRef.current.datos));
    if (!libre()) return undefined;
    let vivo = true;
    const t = setTimeout(async () => {
      const r = await buscarSusDatos({ proveedor, ruc, excepto: id }).catch(() => null);
      if (!vivo || !libre()) return;
      const entrega = ahora.current.form.entrega;
      let datos;
      if (r) {
        datos = { ...paraElFormulario(r.fila), entrega };
        if (sonIguales(datos, ahora.current.form)) return;
        puestosRef.current = { ...r, datos };
      } else if (puestosRef.current) {
        puestosRef.current = null;
        datos = { ...VACIA, entrega };
      } else return;
      setPuestos(puestosRef.current);
      ahora.current.form = datos;
      setForm(datos);
      await guardar(null, datos);
    }, 400);
    return () => { vivo = false; clearTimeout(t); };
  }, [hay, llena, cargada, proveedor, ruc, id, guardar]);

  /** Lo que se elige tocando —el banco, el tipo, un lugar ofrecido— se guarda en el momento. */
  const poner = async (k, v) => {
    const datos = { ...ahora.current.form, [k]: v };
    ahora.current.form = datos;
    setForm(datos);
    await guardar(null, datos);
  };
  const usarElLugar = async () => { if (lugar) await poner("entrega", lugar.entrega); };

  /**
   * NOVA lee la foto con los datos de la cuenta y llena los casilleros que
   * leyó (Hernán, 16/12/2026). Lo que no leyó queda como estaba, y todo se
   * puede corregir a mano. Se guarda como si se hubiera escrito.
   */
  const leerFoto = async archivo => {
    setLeyendo(true); setLeido(null); setCuentasLeidas([]);
    const r = await leerDatosDeCuenta(archivo);
    if (r.error) { setLeyendo(false); setLeido({ tono: "mal", texto: `NOVA no pudo leerla: ${String(r.error).replace(/\.$/, "")}. Escribilos a mano.` }); return; }
    const antes = ahora.current.form;
    const varias = (r.cuentas || []).length > 1 ? r.cuentas : [];
    const dicho = queLeyoLaFoto(antes, r.datos, varias);
    setCuentasLeidas(varias);
    if (Object.keys(r.datos).length) {
      const datos = { ...antes, ...r.datos };
      ahora.current.form = datos;
      setForm(datos);
      await guardar(null, datos);
    }
    setLeyendo(false); setLeido(dicho);
  };

  /** La cuenta elegida entre las de la foto: su banco, su tipo y su número, en vez de los que había. */
  const elegirCuenta = async cuenta => {
    const antes = ahora.current.form;
    const datos = { ...antes, banco: cuenta.banco || "", tipo_cuenta: cuenta.tipo_cuenta || "", cuenta: cuenta.cuenta || "" };
    ahora.current.form = datos;
    setForm(datos);
    await guardar(null, datos);
    setLeido(queLeyoLaFoto(antes, cuenta));
  };

  /**
   * Mandarle al proveedor este comprobante. Guarda antes lo que esté escrito:
   * el correo que vale es el que se está viendo.
   * @returns { tono, texto } | null si no hay a quién mandárselo
   */
  const avisar = async (adjuntoId, sol = null) => {
    const noGuardo = await guardar(sol);
    if (noGuardo) return { tono: "mal", texto: `No se guardaron los datos de la transferencia: ${noGuardo}` };
    if (!ahora.current.hay || !correoDelProveedor(ahora.current.form)) return null;
    const r = await avisarAlProveedor({ adjuntoId });
    const orden = sol || ahora.current.solicitud;
    if (orden?.id) await transferenciaDe(orden.id).then(x => { if (!x.error) setAvisos(x.avisos); }, () => {});
    return loQuePaso(r);
  };

  /** Volver a leer lo que ya se le mandó. */
  const releer = async () => { if (id) await transferenciaDe(id).then(x => { if (!x.error) setAvisos(x.avisos); }, () => {}); };

  return {
    releer, hay: hay === true, conEntrega, conTitular, lugar, usarElLugar, form, fila, avisos, estado, correo: hay ? correoDelProveedor(form) : "",
    // Se dice de dónde salieron mientras sigan como se pusieron.
    puestos: puestos && sonIguales(form, puestos.datos) ? puestos : null,
    leerFoto, leyendo, leido, cuentasLeidas, elegirCuenta,
    cambiar: (k, v) => setForm(f => ({ ...f, [k]: v })), poner, guardar, avisar,
    avisoDe: papel => avisos.find(a => a.papel === papel) || null,
  };
}

const fechaCorta = x => (x ? new Date(x).toLocaleDateString("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }) : "");

const enSuCaja = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: colors.brandSoft, borderRadius: 8, padding: "7px 10px" };

/** «En la orden N° 80 …: …», y el botón para usarlo. Se ofrece; no se llena solo. */
function Ofrecido({ clase, boton, onUsar, children }) {
  return (
    <div className={clase} style={enSuCaja}>
      <span style={{ flex: 1, minWidth: 180, fontSize: 11.5, color: colors.brand, lineHeight: 1.45, overflowWrap: "anywhere" }}>{children}</span>
      <button type="button" className={boton} onClick={onUsar}
        style={{ background: "#fff", border: `1px solid ${colors.brand}`, color: colors.brand, borderRadius: 7, padding: "5px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: colors.font }}>
        {clase === "el-lugar-de-antes" ? "Usar este" : "Usar estos"}
      </button>
    </div>
  );
}

const TONO = { bien: colors.success, ojo: colors.warning, mal: colors.danger };

/** «Leer de una foto»: la imagen con los datos de la cuenta, y NOVA llena los casilleros. A mano sigue igual. */
function LeerDeUnaFoto({ t }) {
  return (
    <div className="leer-de-una-foto" style={{ display: "grid", gap: 5 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 11px", fontSize: 11.5, fontWeight: 600, color: colors.brand,
          background: "#fff", border: `1px solid ${colors.brand}`, borderRadius: 7, cursor: t.leyendo ? "default" : "pointer", opacity: t.leyendo ? 0.6 : 1, fontFamily: colors.font }}>
          <Camera size={13} /> {t.leyendo ? "NOVA está leyendo…" : "Leer de una foto"}
          <input aria-label="Foto con los datos de la cuenta" type="file" accept="image/*,.pdf" disabled={t.leyendo} style={{ display: "none" }}
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) t.leerFoto(f); }} />
        </label>
        <span style={{ flex: 1, minWidth: 160, fontSize: 10.5, color: colors.muted, lineHeight: 1.45 }}>La foto o captura con los datos de la cuenta: NOVA llena los casilleros. También se escriben a mano.</span>
      </div>
      {t.leido && <div className="lo-que-leyo" style={{ fontSize: 11.5, color: TONO[t.leido.tono] || colors.inkSoft, lineHeight: 1.45 }}>{t.leido.texto}</div>}
      {t.cuentasLeidas.length > 1 && (
        <div className="cuentas-de-la-foto" role="group" aria-label="Las cuentas de la foto" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {t.cuentasLeidas.map(c => {
            const puesta = String(t.form.cuenta || "") === String(c.cuenta || "") && String(t.form.banco || "") === String(c.banco || "");
            return (
              <button key={`${c.cuenta || ""}|${c.banco || ""}`} type="button" aria-pressed={puesta} onClick={() => t.elegirCuenta(c)}
                style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 11px", fontSize: 11.5, fontWeight: 600, borderRadius: 7, cursor: "pointer", fontFamily: colors.font,
                  border: `1px solid ${colors.brand}`, color: puesta ? "#fff" : colors.brand, background: puesta ? colors.brand : "#fff" }}>
                {puesta && <Check size={12} />} {cuentaParaElegir(c)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Dos botones, uno solo puesto: «Ahorros | Corriente», «RUC | Cédula». */
function DeQueEs({ clase, rotulo, opciones, puesto, onElegir }) {
  return (
    <span className={clase} role="group" aria-label={rotulo} style={{ display: "inline-flex", gap: 4 }}>
      {opciones.map(([id, dice]) => {
        const si = puesto === id;
        return (
          <button key={id} type="button" className={`${clase}-${id}`} aria-pressed={si} onClick={() => onElegir(id)}
            style={{ border: `1px solid ${si ? colors.brand : colors.border}`, background: si ? colors.brandSoft : "#fff", color: si ? colors.brand : colors.inkSoft,
              borderRadius: 999, padding: "5px 12px", fontSize: 11.5, fontWeight: si ? 700 : 500, cursor: "pointer", fontFamily: colors.font }}>{dice}</button>
        );
      })}
    </span>
  );
}

/** El banco, de la lista. «Otro» deja escribirlo: hay cientos de cooperativas chicas. */
function ElegirBanco({ valor, onPoner, onEscribir, onSalir, estilo }) {
  const [otro, setOtro] = useState(false);
  const aMano = otro || (!!valor.trim() && !estaEnLaLista(valor));
  return (
    <span style={{ flex: 1, minWidth: 0, display: "grid", gap: 5 }}>
      <select className="transferencia-banco" aria-label="BANCO" value={aMano ? "otro" : valor} style={estilo}
        onChange={e => { const v = e.target.value; setOtro(v === "otro"); onPoner(v === "otro" ? "" : v); }}>
        <option value="">Elegí el banco…</option>
        {BANCOS.map(g => <optgroup key={g.grupo} label={g.grupo}>{g.nombres.map(n => <option key={n} value={n}>{n}</option>)}</optgroup>)}
        <option value="otro">Otro: escribirlo</option>
      </select>
      {aMano && <input className="transferencia-otro-banco" value={valor} autoFocus={otro && !valor} placeholder="El nombre del banco o la cooperativa" aria-label="El nombre del banco"
        autoComplete="off" onChange={e => onEscribir(e.target.value)} onBlur={onSalir} style={estilo} />}
    </span>
  );
}

/**
 * @param edita      quien mira puede escribirlos; si no, los lee
 * @param papeles    los comprobantes que ya se ven en la orden: lo mandado con
 *                   otro papel —desde Proveedores— se cuenta acá
 * @param proveedor  el casillero con su nombre, para quien puede escribirlo
 * @param expediente el botón de su expediente, si la orden ya está aprobada
 * @param servicio   un servicio no se entrega en ningún lado: no se reclama el lugar
 */
export default function DatosDeTransferencia({ t, edita, papeles = [], proveedor = null, expediente = null, servicio = false, lbl, mini }) {
  const [copiado, setCopiado] = useState("");
  const tiene = hayDatos(t.form), lugar = String(t.form.entrega || "").trim();
  const losVe = t.hay && (edita || tiene || !!lugar);
  if (!losVe && !expediente && !proveedor) return null;

  const copiar = async (k, valor) => {
    try { await navigator.clipboard.writeText(valor); setCopiado(k); setTimeout(() => setCopiado(""), 2000); } catch { /* sin portapapeles se lee de la pantalla */ }
  };
  const malCorreo = !!String(t.form.correo || "").trim() && !esCorreo(t.form.correo);
  const deOtroLado = t.avisos.filter(a => a.estado === "enviado" && !papeles.includes(a.papel) && !esExpediente(a.papel));
  // Se reclama con la orden ya aprobada, que es cuando hay algo que mandarle.
  const falta = losVe && edita && expediente && !malCorreo ? loQueFalta(t.form, { pideEntrega: t.conEntrega && !servicio }) : "";

  const campo = c => {
    const valor = t.form[c.k] || "";
    // De qué es ese número: la cuenta, y el del titular.
    const tipo = t.conEntrega ? TIPOS[c.k] : null;
    const puesto = tipo ? (c.k === "cuenta" ? tipoDeCuenta(t.form) : tipoDeIdentificacion(t.form)) : "";
    const enPalabras = tipo?.opciones.find(([id]) => id === puesto)?.[1] || "";
    return (
      <div key={c.k} style={{ minWidth: 0, alignSelf: "end" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 9.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4, marginBottom: tipo && edita ? 4 : 2 }}>
          {tipo && edita ? c.conBotones || c.etiqueta : enPalabras ? (c.conBotones ? enPalabras.toUpperCase() : `${c.etiqueta} · ${enPalabras.toUpperCase()}`) : c.etiqueta}
          {tipo && edita && <DeQueEs clase={tipo.k.replace("_", "-")} rotulo={c.k === "cuenta" ? "Ahorros o corriente" : "RUC o cédula"} opciones={tipo.opciones} puesto={puesto} onElegir={v => t.poner(tipo.k, v)} />}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {edita && c.k === "banco" ? (
            <ElegirBanco valor={valor} onPoner={v => t.poner("banco", v)} onEscribir={v => t.cambiar("banco", v)} onSalir={() => t.guardar()} estilo={{ ...mini, width: "100%", minWidth: 0 }} />
          ) : edita ? (
            <input className={`transferencia-${c.k}`} type={c.tipo || "text"} inputMode={c.numeros ? "numeric" : c.tipo === "tel" ? "tel" : undefined} value={valor} placeholder={c.ejemplo} aria-label={c.etiqueta}
              autoComplete="off" autoCapitalize={c.tipo === "email" ? "none" : undefined}
              onChange={e => t.cambiar(c.k, e.target.value)} onBlur={() => t.guardar()} style={{ ...mini, flex: 1, minWidth: 0 }} />
          ) : (
            <span className={`transferencia-${c.k}`} style={{ flex: 1, minWidth: 0, fontSize: 13, color: colors.ink, overflowWrap: "anywhere" }}>{valor}</span>
          )}
          {c.seCopia && valor.trim() && (
            <button type="button" onClick={() => copiar(c.k, valor.trim())} aria-label={`Copiar ${c.etiqueta.toLowerCase()}`} title="Copiar"
              style={{ background: "none", border: "none", color: copiado === c.k ? colors.success : colors.muted, cursor: "pointer", display: "flex", padding: 6, flexShrink: 0 }}>
              {copiado === c.k ? <Check size={14} /> : <Copy size={14} />}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="datos-de-transferencia" style={{ display: "grid", gap: 8, border: `1px solid ${colors.border}`, borderRadius: colors.radiusMd, padding: "10px 12px" }}>
      <label style={{ ...lbl, marginBottom: 0 }}>PARA EL PROVEEDOR</label>
      {proveedor}
      {expediente}
      {falta && <div className="falta-para-mandarle" style={{ fontSize: 11.5, color: colors.warning, background: colors.warningSoft, borderRadius: 8, padding: "7px 10px", lineHeight: 1.45 }}>{falta}</div>}
      {losVe && (<>
        {t.conEntrega && (edita || lugar) && campo(ENTREGA)}
        {edita && t.conEntrega && !lugar && t.lugar && (
          <Ofrecido clase="el-lugar-de-antes" boton="usar-el-lugar-de-antes" onUsar={t.usarElLugar}>
            En la orden N° {t.lugar.solicitudId} de este proyecto: {t.lugar.entrega}
          </Ofrecido>
        )}
        {edita && t.puestos && (
          <div className="puestos-de-su-ficha" style={{ ...enSuCaja, fontSize: 11.5, color: colors.brand, lineHeight: 1.45, overflowWrap: "anywhere" }}>{dichoDeLosPuestos(t.puestos)}</div>
        )}
        {edita && <LeerDeUnaFoto t={t} />}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 8 }}>
          {CAMPOS.filter(c => c.k !== "titular" || t.conTitular)
            .filter(c => edita || String(t.form[c.k] || "").trim()).map(campo)}
        </div>
        {edita && avisoDeIdentificacion(t.form) && (
          <div className="identificacion-rara" style={{ fontSize: 11, color: colors.warning }}>{avisoDeIdentificacion(t.form)}</div>
        )}
        {edita && avisoDelTelefono(t.form) && <div className="telefono-raro" style={{ fontSize: 11, color: colors.warning }}>{avisoDelTelefono(t.form)}</div>}
        {malCorreo && <div className="correo-incompleto" style={{ fontSize: 11, color: colors.warning }}>Ese correo está incompleto: así no le llega nada.</div>}
        {t.estado.error && <div className="transferencia-sin-guardar" style={{ fontSize: 11, color: colors.danger }}>No se guardó: {t.estado.error}</div>}
        <div style={{ fontSize: 10.5, color: colors.muted, lineHeight: 1.5 }}>
          {t.correo ? `Cuando se registre un pago con su comprobante, FOREMAN se lo manda a ${t.correo}.`
            : "Con el correo puesto, FOREMAN le manda al proveedor el comprobante de cada pago."}
          {t.fila?.actualizado_nombre ? ` Los puso ${t.fila.actualizado_nombre}${t.fila.updated_at ? ` el ${fechaCorta(t.fila.updated_at)}` : ""}.` : ""}
        </div>
      </>)}
      {deOtroLado.map(a => (
        <div key={a.id} className="mandado-desde-proveedores" style={{ fontSize: 11, color: colors.success }}>
          Desde Proveedores se le mandó un comprobante{Number(a.monto) > 0 ? ` por $${Number(a.monto).toFixed(2)}` : ""} a {a.correo} el {fechaCorta(a.enviado_at)}.
        </div>
      ))}
    </div>
  );
}
