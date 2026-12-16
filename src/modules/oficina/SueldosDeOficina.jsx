import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { colors } from "../../theme/colors";
import Button from "../../components/ui/Button";
import { fmt } from "../controlObra/calculos";
import { Confirmar } from "../controlObra/PiezasDelPrestamo";
import {
  guardarEmpleado, guardarRol, guardarLinea, quitarLinea, agregarAlRol, armarRol, anularPago, avisar, alPedir, alAprobar, dejarPendiente, sacarDePendiente, aprobarLaLinea,
  subirComprobanteDelSueldo, guardarComprobanteDelSueldo, mandarComprobante,
} from "./oficina";
import { origenDeLaClave, origenParaOtroMonto } from "./repartoDeOficina.js";
import {
  apruebaOficina, mesDe, otroMes, textoDelMes, estadoDelRol, sinPagar, problemaDelRol, problemaParaAprobarElRol, origenesAnteriores,
  comoLaVezPasada, faltanEnElRol, costoDelRol, conceptoDelRol, pendientes, totalPendiente, problemaParaAprobarLaLinea, mesesConPendientes,
  esCorreo, estadoDelCorreo,
} from "./gastosYSueldos.js";
import {
  mini, lbl, tabla, columnas, enlace, icono, Estado, Titulo, Aviso, useSeGuardaSolo, DeDondeSePaga, OpcionesDeOrigen, textoDelOrigen, Dedicacion, textoDeLaDedicacion,
  BotonDeArchivo, VerPapel,
} from "./piezasDeOficina";
import PagarDeOficina, { PagosHechos } from "./PagarDeOficina";

// LOS SUELDOS DE LA OFICINA, mes por mes.
//
// La administración arma el rol, el Director lo aprueba y dice de dónde se paga
// cada sueldo, y se marca pagado. A quién le corresponde el costo y de dónde sale
// la plata son dos cosas aparte: la diferencia se anota sola como préstamo.
//
// Un sueldo que espera resolver algo se deja PENDIENTE (Hernán, 15/12/2026): el
// rol se aprueba sin él, y después el Director lo aprueba solo, o se borra.

const TEXTO = { "sin armar": "Sin armar", borrador: "Sin pedir", pedido: "Por aprobar", aprobado: "Por pagar", "con pendientes": "Con pendientes", pagado: "Pagado" };
const conMayuscula = t => t.charAt(0).toUpperCase() + t.slice(1);
const sueldos = k => (k === 1 ? "1 sueldo" : `${k} sueldos`);

export default function SueldosDeOficina({ datos, cuentas, nombreDe, currentUser, onCambio, hoy }) {
  const [mes, setMes] = useState(() => mesDe(hoy));
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const { empleados, roles } = datos;
  const rol = roles.find(x => String(x.mes).slice(0, 10) === mes) || null;
  const lineas = useMemo(() => (rol ? datos.lineas.filter(l => Number(l.rol_id) === Number(rol.id)) : []), [datos.lineas, rol]);
  const activos = empleados.filter(e => e.activo !== false);
  const estado = estadoDelRol(rol, lineas);
  const otrosMeses = mesesConPendientes({ mes, roles, lineas: datos.lineas });

  async function escribir(hacer, despues) {
    setGuardando(true); setError("");
    const r = await hacer();
    setGuardando(false);
    const mal = typeof r === "string" ? r : r?.error;
    if (mal) { setError(mal); return false; }
    despues?.();
    await onCambio?.();
    return true;
  }
  const comun = { currentUser, cuentas, nombreDe, proyectos: datos.proyectos, sinObra: datos.sinObra, guardando, escribir, onCambio };

  return (
    <div className="oficina-sueldos">
      {activos.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
          <button type="button" onClick={() => setMes(otroMes(mes, -1))} aria-label="Mes anterior" style={icono}><ChevronLeft size={16} /></button>
          <div className="oficina-mes" style={{ fontSize: 13.5, fontWeight: 700, color: colors.ink, minWidth: 126, textAlign: "center", textTransform: "capitalize" }}>{textoDelMes(mes)}</div>
          <button type="button" onClick={() => setMes(otroMes(mes, 1))} aria-label="Mes siguiente" style={icono}><ChevronRight size={16} /></button>
          <span style={{ marginLeft: 6 }}><Estado estado={estado} texto={TEXTO[estado]} /></span>
        </div>
      )}
      {otrosMeses.length > 0 && (
        <div className="otros-meses-pendientes" style={{ marginBottom: 10 }}>
          <Aviso>
            {otrosMeses.map(o => (
              <div key={o.mes}>
                {conMayuscula(textoDelMes(o.mes))} tiene {sueldos(o.cuantos)} {o.cuantos === 1 ? "pendiente" : "pendientes"}.{" "}
                <button type="button" onClick={() => setMes(o.mes)} style={{ ...enlace, padding: 0 }}>Ir</button>
              </div>
            ))}
          </Aviso>
        </div>
      )}
      {error && <div style={{ color: colors.danger, fontSize: 12, marginBottom: 8 }}>{error}</div>}
      {activos.length > 0 && (rol
        ? <Rol key={rol.id} rol={rol} lineas={lineas} estado={estado} datos={datos} mes={mes} hoy={hoy} {...comun} />
        : (
          <div style={{ marginBottom: 18 }}>
            <Button size="sm" disabled={guardando} onClick={() => escribir(() => armarRol(mes, activos, currentUser))}>Armar el rol de {textoDelMes(mes)}</Button>
            <div style={{ fontSize: 11.5, color: colors.muted, marginTop: 6, lineHeight: 1.45 }}>Trae a cada persona con su sueldo y sus proyectos. Después se corrige lo que cambie ese mes.</div>
          </div>
        ))}
      <Gente empleados={empleados} {...comun} />
    </div>
  );
}

// ── EL ROL DE UN MES ────────────────────────────────────────────────────────

function Rol({ rol, lineas, estado, datos, mes, hoy, currentUser, cuentas, nombreDe, proyectos, sinObra, guardando, escribir, onCambio }) {
  const [devolviendo, setDevolviendo] = useState(false);
  const [nota, setNota] = useState("");
  const [falta, setFalta] = useState("");
  const [elegidos, setElegidos] = useState(null);       // null: todos los que faltan pagar
  const [pagando, setPagando] = useState(false);
  const aprueba = apruebaOficina(currentUser);
  const cerrado = rol.estado === "aprobado";
  const faltan = faltanEnElRol(datos.empleados, lineas);
  const costo = useMemo(() => costoDelRol(lineas), [lineas]);
  const anteriores = useMemo(() => origenesAnteriores({ mes, roles: datos.roles, lineas: datos.lineas }), [mes, datos.roles, datos.lineas]);
  const porPagar = sinPagar(lineas);
  const enEspera = pendientes(lineas);
  const marcados = porPagar.filter(l => !elegidos || elegidos.has(l.id));
  const sinOrigen = porPagar.filter(l => !l.origen?.length);
  const conAnterior = sinOrigen.filter(l => anteriores.get(Number(l.empleado_id)));
  const pagos = datos.pagos.filter(p => Number(p.rol_id) === Number(rol.id));
  const correoDe = id => datos.empleados.find(e => Number(e.id) === Number(id))?.email || "";

  // Lo que faltaba se va cuando cambia algo: si no, sigue en rojo después de corregirlo.
  useEffect(() => { setFalta(""); }, [lineas]);
  const marcar = id => { const s = new Set(marcados.map(l => l.id)); if (s.has(id)) s.delete(id); else s.add(id); setElegidos(s); };
  // Varias personas de una vez: se guardan todas y recién ahí se trae de nuevo.
  const aVarias = (lista, campos) => escribir(async () => (await Promise.all(lista.map(l => guardarLinea(l.id, campos(l))))).find(Boolean) || null);
  const seguir = (mal, hacer, aviso) => { if (mal) { setFalta(mal); return; } setFalta(""); escribir(hacer, aviso); };

  return (
    <div style={{ marginBottom: 20 }}>
      {rol.nota && rol.estado === "borrador" && <div style={{ marginBottom: 10 }}><Aviso>Lo devolvieron: {rol.nota}</Aviso></div>}
      {aprueba && !cerrado && sinOrigen.length > 0 && (
        <div className="a-todos" style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center", marginBottom: 10 }}>
          <span style={{ fontSize: 12, color: colors.inkSoft }}>Pagar a {sinOrigen.length === lineas.length ? "todos" : "los que faltan"} desde</span>
          <select aria-label="Pagar a todos desde" value="" disabled={guardando} style={{ ...mini, width: "auto", maxWidth: 230 }}
            onChange={e => { const clave = e.target.value; if (clave) aVarias(sinOrigen, l => ({ origen: [origenDeLaClave(clave, Number(l.monto))] })); }}>
            <OpcionesDeOrigen cuentas={cuentas} proyectos={proyectos} />
          </select>
          {conAnterior.length > 0 && (
            <button type="button" disabled={guardando} style={enlace} onClick={() => aVarias(conAnterior, l => ({ origen: comoLaVezPasada(l, anteriores) }))}>Como la última vez</button>
          )}
        </div>
      )}
      <div style={tabla}>
        {lineas.map((l, i) => (
          <div key={l.id} style={{ borderTop: i ? `1px solid ${colors.border}` : "none" }}>
            <Linea linea={l} cerrado={cerrado} aprueba={aprueba} marcada={marcados.some(x => x.id === l.id)} onMarcar={() => marcar(l.id)} elegible={cerrado && porPagar.length > 1 && !pagando}
              sePaga={cerrado && !pagando} correo={correoDe(l.empleado_id)} {...{ mes, hoy, currentUser, cuentas, nombreDe, proyectos, sinObra, escribir, guardando, onCambio }} />
          </div>
        ))}
        {!lineas.length && <div style={{ padding: 12, fontSize: 12, color: colors.muted }}>No quedó nadie en este mes.</div>}
        {lineas.length > 0 && (
          <div className="oficina-total" style={{ borderTop: `1px solid ${colors.border}`, background: colors.bg, padding: "10px 12px", display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "baseline" }}>
            <span style={{ flex: "1 1 220px", fontSize: 11.5, color: colors.inkSoft, lineHeight: 1.5 }}>
              {[...costo.proyectos.map(p => `${nombreDe(p.lead_id) || "Un proyecto"} $${fmt(p.monto)}`), costo.oficina > 0 && `Oficina $${fmt(costo.oficina)}`,
                costo.afuera > 0 && `Fuera de FOREMAN $${fmt(costo.afuera)}`].filter(Boolean).join(" · ")}
            </span>
            {enEspera.length > 0 && <span className="total-pendiente" style={{ fontSize: 12.5, fontWeight: 700, color: colors.warning }}>Pendiente ${fmt(totalPendiente(lineas))}</span>}
            <span style={{ fontSize: 14, fontWeight: 700, color: colors.ink }}>Total ${fmt(costo.total)}</span>
          </div>
        )}
      </div>
      {!cerrado && faltan.map(e => (
        <div key={e.id} style={{ fontSize: 12, color: colors.inkSoft, marginTop: 8 }}>
          {e.nombre} no está en este mes. <button type="button" disabled={guardando} style={{ ...enlace, padding: 0 }} onClick={() => escribir(() => agregarAlRol(rol.id, [e]))}>Agregar</button>
        </div>
      ))}
      {falta && <div style={{ fontSize: 12, color: colors.danger, marginTop: 10 }}>{falta}</div>}

      {pagando ? (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: colors.inkSoft, marginBottom: 6 }}>{marcados.map(l => l.nombre).join(", ")}</div>
          <PagarDeOficina que={{ rol_id: rol.id, lineas: marcados.map(l => l.id) }} partidas={marcados} concepto={conceptoDelRol(mes)} hoy={hoy} quien={currentUser}
            nombreDe={nombreDe} cuentas={cuentas} sinComprobante onCancelar={() => setPagando(false)} onListo={async () => { setPagando(false); setElegidos(null); await onCambio?.(); }} />
        </div>
      ) : (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 12px", alignItems: "center", marginTop: 10 }}>
          {aprueba && !cerrado && (
            <Button size="sm" disabled={guardando} onClick={() => seguir(problemaParaAprobarElRol(lineas), () => guardarRol(rol.id, { ...(rol.estado === "pedido" ? {} : alPedir(currentUser)), ...alAprobar(currentUser), nota: null }), () => avisar("rol", rol.id))}>
              {enEspera.length && porPagar.length ? `Aprobar ${sueldos(porPagar.length)} · ${enEspera.length} ${enEspera.length === 1 ? "pendiente" : "pendientes"}` : "Aprobar"}
            </Button>
          )}
          {aprueba && rol.estado === "pedido" && <Button variant="outline" size="sm" disabled={guardando} onClick={() => setDevolviendo(true)}>Devolver</Button>}
          {!aprueba && rol.estado === "borrador" && (
            <Button size="sm" disabled={guardando} onClick={() => seguir(problemaDelRol(lineas), () => guardarRol(rol.id, { ...alPedir(currentUser), nota: null }), () => avisar("rol", rol.id))}>Pedir aprobación</Button>
          )}
          {!aprueba && rol.estado === "pedido" && <span style={{ fontSize: 12, color: colors.muted }}>Esperando que el Director lo apruebe y diga de dónde se paga.</span>}
          {cerrado && porPagar.length > 0 && (
            <Button size="sm" disabled={guardando || !marcados.length} onClick={() => setPagando(true)}>
              Marcar {marcados.length === porPagar.length ? (porPagar.length === 1 ? "pagado" : "pagados") : `${marcados.length} de ${porPagar.length}`}
            </Button>
          )}
          {cerrado && estado !== "pagado" && <button type="button" disabled={guardando} style={enlace} onClick={() => escribir(() => guardarRol(rol.id, { estado: "borrador" }))}>Volver a abrirlo</button>}
        </div>
      )}
      {devolviendo && (
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <label style={{ ...lbl, marginBottom: 0 }}>QUÉ HAY QUE CAMBIAR</label>
          <textarea aria-label="Por qué se devuelve el rol" rows={2} value={nota} onChange={e => setNota(e.target.value)} style={{ ...mini, resize: "vertical" }} />
          <div style={{ display: "flex", gap: 8 }}>
            <Button size="sm" disabled={guardando} onClick={() => escribir(() => guardarRol(rol.id, { estado: "borrador", nota: nota.trim() || "Hay que revisarlo." }), () => { setDevolviendo(false); avisar("rol", rol.id); })}>Devolver</Button>
            <Button variant="outline" size="sm" onClick={() => setDevolviendo(false)}>Cancelar</Button>
          </div>
        </div>
      )}
      {pagos.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <Titulo texto="Pagos de este mes" />
          <PagosHechos pagos={pagos} guardando={guardando} onAnular={id => escribir(() => anularPago(id, currentUser))}
            detalle={p => (p.anulado_at ? "Pago anulado" : lineas.filter(l => Number(l.pago_id) === Number(p.id)).map(l => l.nombre).join(", ") || "Sueldos")} />
        </div>
      )}
    </div>
  );
}

function Linea({ linea: l, cerrado, aprueba, marcada, onMarcar, elegible, sePaga, mes, hoy, currentUser, cuentas, nombreDe, proyectos, sinObra, escribir, guardando, onCambio, correo = "" }) {
  const [monto, setMonto] = useState(String(Number(l.monto) || ""));
  const [nota, setNota] = useState(l.pendiente_nota || "");
  const [apunte, setApunte] = useState(l.nota || "");
  const [reparto, setReparto] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [falta, setFalta] = useState("");
  const [pagandola, setPagandola] = useState(false);
  const [aviso, setAviso] = useState("");
  useEffect(() => { setMonto(String(Number(l.monto) || "")); }, [l.monto]);
  useEffect(() => { if (l.comprobante_url) setAviso(""); }, [l.comprobante_url]);
  useEffect(() => { setNota(l.pendiente_nota || ""); }, [l.pendiente_nota]);
  useEffect(() => { setApunte(l.nota || ""); }, [l.nota]);
  useEffect(() => { setFalta(""); }, [l]);
  const pagada = !!l.pago_id, pendiente = !!l.pendiente && !pagada;
  // Un pendiente no está aprobado: se corrige aunque el rol ya lo esté.
  const fija = pagada || (cerrado && !pendiente);
  const { anotar, soltar, error } = useSeGuardaSolo(async campos => {
    const c = { ...campos };
    if ("monto" in c) {
      c.monto = Math.round((Number(c.monto) || 0) * 100) / 100;
      if (l.origen?.length && !("origen" in c)) c.origen = c.monto > 0 ? origenParaOtroMonto(l.origen, c.monto) : [];
    }
    const mal = await guardarLinea(l.id, c);
    if (!mal) await onCambio?.();
    return mal ? { error: mal } : null;
  });
  const guardar = campos => { anotar(campos); soltar(); };
  const deDonde = textoDelOrigen(l.origen, { nombreDe, cuentas });
  // Pagado este sueldo solo: su comprobante se anota recién ahora, y le sale el correo.
  const pagada1 = async papel => {
    setPagandola(false);
    if (papel) {
      const mal = await guardarComprobanteDelSueldo(l.id, papel, currentUser);
      if (mal) setAviso(`Quedó pagado, pero el comprobante no se guardó (${mal}). Subilo de nuevo acá.`);
      else if (esCorreo(correo)) await mandarComprobante(l.id);
    }
    await onCambio?.();
  };

  return (
    <div className="oficina-sueldo" data-linea={l.id} style={{ padding: "11px 12px", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", alignItems: "center" }}>
        {elegible && !pagada && !pendiente && Number(l.monto) > 0 && <input type="checkbox" aria-label={`Pagar a ${l.nombre}`} checked={marcada} onChange={onMarcar} style={{ width: 17, height: 17, flexShrink: 0 }} />}
        <div style={{ flex: "1 1 150px", minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: colors.ink }}>{l.nombre}</div>
          {l.cargo && <div style={{ fontSize: 11, color: colors.muted }}>{l.cargo}</div>}
        </div>
        {pagada && <Estado estado="pagado" texto="Pagado" />}
        {pendiente && <Estado estado="con pendientes" texto="Pendiente" />}
        {fija ? <span style={{ fontSize: 14, fontWeight: 700, color: colors.ink }}>${fmt(l.monto)}</span> : (
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <span style={{ fontSize: 12, color: colors.muted }}>US$</span>
            <input aria-label={`Sueldo de ${l.nombre}`} type="number" inputMode="decimal" step="0.01" min="0" value={monto}
              onChange={e => { setMonto(e.target.value); anotar({ monto: e.target.value }); }} onBlur={soltar} style={{ ...mini, width: 104, textAlign: "right", fontWeight: 700 }} />
          </span>
        )}
      </div>
      <div style={{ ...columnas(230), gap: "8px 20px" }}>
        <div>
          <span style={lbl}>LE CORRESPONDE A</span>
          {reparto && !fija
            ? <Dedicacion dedicacion={l.dedicacion} proyectos={proyectos} sinObra={sinObra} de={l.nombre} onCambio={d => guardar({ dedicacion: d })} />
            : <div style={{ fontSize: 12.5, color: colors.ink, lineHeight: 1.45 }}>{textoDeLaDedicacion(l.dedicacion, nombreDe)}</div>}
          {!fija && <button type="button" onClick={() => setReparto(v => !v)} style={{ ...enlace, fontSize: 11.5 }}>{reparto ? "Listo" : "Cambiar este mes"}</button>}
        </div>
        <div>
          <span style={lbl}>DE DÓNDE SE PAGA</span>
          {aprueba && !fija
            ? <DeDondeSePaga aMano monto={l.monto} origen={l.origen} cuentas={cuentas} proyectos={proyectos} de={l.nombre} onCambio={o => guardar({ origen: o })} />
            : <div style={{ fontSize: 12.5, color: deDonde ? colors.ink : colors.muted, lineHeight: 1.45 }}>{deDonde || "Lo dice el Director al aprobar"}</div>}
        </div>
      </div>
      <div style={{ ...columnas(230), gap: "8px 20px" }}>
        {pendiente && (
          <div>
            <label style={lbl}>QUÉ FALTA RESOLVER</label>
            <input aria-label={`Qué falta resolver con el sueldo de ${l.nombre}`} value={nota} placeholder="Se puede dejar en blanco"
              onChange={e => { setNota(e.target.value); anotar({ pendiente_nota: e.target.value.trim() || null }); }} onBlur={soltar} style={mini} />
          </div>
        )}
        {/* La nota de este mes: la ven quien arma el rol y el Director, y se escribe también con el rol aprobado o pagado. */}
        <div className="nota-del-sueldo">
          <label style={lbl}>NOTA</label>
          <input aria-label={`Nota del sueldo de ${l.nombre}`} value={apunte} placeholder="Comentarios de este mes"
            onChange={e => { setApunte(e.target.value); anotar({ nota: e.target.value.trim() || null }); }} onBlur={soltar} style={mini} />
        </div>
      </div>
      {pagada && <ComprobanteDelSueldo linea={l} correo={correo} currentUser={currentUser} onCambio={onCambio} />}
      {aviso && <div style={{ fontSize: 12, color: colors.danger }}>{aviso}</div>}
      {error && <div style={{ fontSize: 12, color: colors.danger }}>{error}</div>}
      {falta && <div style={{ fontSize: 12, color: colors.danger }}>{falta}</div>}
      {!pagada && (
        <div className="acciones-del-sueldo" style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", alignItems: "center" }}>
          {sePaga && !pendiente && Number(l.monto) > 0 && !pagandola && (
            <Button size="sm" disabled={guardando} onClick={() => setPagandola(true)}>Marcar pagado</Button>
          )}
          {pendiente && cerrado && aprueba && (
            <Button size="sm" disabled={guardando} onClick={() => {
              const mal = problemaParaAprobarLaLinea(l);
              if (mal) { setFalta(mal); return; }
              escribir(() => aprobarLaLinea(l.id, currentUser), () => avisar("rol", l.rol_id));
            }}>Aprobar este sueldo</Button>
          )}
          {pendiente && cerrado && !aprueba && <span style={{ fontSize: 11.5, color: colors.muted }}>Espera que el Director lo apruebe y diga de dónde se paga.</span>}
          {pendiente && !cerrado && <button type="button" disabled={guardando} style={enlace} onClick={() => escribir(() => sacarDePendiente(l.id))}>Ya no está pendiente</button>}
          {!pendiente && <button type="button" disabled={guardando} style={enlace} onClick={() => escribir(() => dejarPendiente(l.id, currentUser))}>Dejar pendiente</button>}
          <button type="button" disabled={guardando} style={{ ...enlace, color: colors.danger }} onClick={() => setQuitando(true)}>Borrar</button>
        </div>
      )}
      {pagandola && sePaga && !pagada && (
        <PagarDeOficina que={{ rol_id: l.rol_id, lineas: [l.id] }} partidas={[l]} concepto={conceptoDelRol(mes)} hoy={hoy} quien={currentUser}
          nombreDe={nombreDe} cuentas={cuentas} deUnSueldo={{ de: l.nombre, correo }} onCancelar={() => setPagandola(false)} onListo={pagada1} />
      )}
      {quitando && <Confirmar texto={`¿Borrar el sueldo de ${l.nombre} de ${textoDelMes(mes)}? Su ficha queda igual.`} si="Sí, borrar" ocupado={guardando} onSi={() => escribir(() => quitarLinea(l.id))} onNo={() => setQuitando(false)} />}
    </div>
  );
}

/**
 * El comprobante de un sueldo pagado: uno por persona (Hernán, 15/12/2026). Al
 * subirlo le llega por correo a esa persona, si su ficha tiene correo.
 */
function ComprobanteDelSueldo({ linea: l, correo, currentUser, onCambio }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const estado = estadoDelCorreo(l, correo);
  const mandar = async () => {
    const r = await mandarComprobante(l.id);
    // Lo que pasó después de intentarlo queda anotado en el sueldo; antes, se dice acá.
    if (!r?.ok && !r?.correo && !r?.sinCorreo && r?.error) setError(r.error);
  };
  const hacer = async paso => {
    setOcupado(true); setError("");
    await paso();
    await onCambio?.();
    setOcupado(false);
  };
  const subir = archivo => hacer(async () => {
    const mal = await subirComprobanteDelSueldo(l.id, archivo, currentUser);
    if (mal) { setError(mal); return; }
    if (esCorreo(correo)) await mandar();
  });
  return (
    <div className="comprobante-del-sueldo" style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center" }}>
      <span style={{ ...lbl, marginBottom: 0 }}>COMPROBANTE</span>
      <VerPapel ruta={l.comprobante_url} nombre={l.comprobante_nombre} texto="Ver el comprobante" />
      <BotonDeArchivo texto={ocupado ? "Un momento…" : l.comprobante_url ? "Cambiar" : "Subir su comprobante"} etiqueta={`Comprobante del sueldo de ${l.nombre}`} onArchivo={subir} ocupado={ocupado} />
      {estado && <span style={{ fontSize: 11.5, color: estado.bien ? colors.success : estado.falta ? colors.warning : colors.muted }}>{estado.texto}</span>}
      {estado?.mandar && <button type="button" disabled={ocupado} style={{ ...enlace, fontSize: 11.5 }} onClick={() => hacer(mandar)}>{estado.mandar}</button>}
      {error && <span style={{ fontSize: 11.5, color: colors.danger }}>{error}</span>}
    </div>
  );
}

// ── LA GENTE ────────────────────────────────────────────────────────────────

function Gente({ empleados, currentUser, nombreDe, proyectos, sinObra, guardando, escribir, onCambio }) {
  const [abierto, setAbierto] = useState(null);
  const [verViejos, setVerViejos] = useState(false);
  const activos = empleados.filter(e => e.activo !== false), viejos = empleados.filter(e => e.activo === false);
  const cerrar = async () => { setAbierto(null); await onCambio?.(); };
  const ficha = e => <Ficha key={e?.id || "nuevo"} empleado={e} {...{ currentUser, proyectos, sinObra, onCambio }} onCerrar={cerrar} />;
  const fila = (e, i) => (
    <div key={e.id} style={{ borderTop: i ? `1px solid ${colors.border}` : "none" }}>
      {abierto === e.id ? ficha(e) : (
        <div className="oficina-empleado" style={{ padding: "10px 12px", display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center" }}>
          <div style={{ flex: "1 1 200px", minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: colors.ink }}>{e.nombre}{e.cargo ? <span style={{ fontWeight: 400, color: colors.muted }}> · {e.cargo}</span> : null}</div>
            <div style={{ fontSize: 11.5, color: colors.inkSoft }}>{textoDeLaDedicacion(e.dedicacion, nombreDe)}</div>
          </div>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: colors.ink }}>${fmt(e.sueldo)}</span>
          <button type="button" disabled={guardando} style={{ ...enlace, fontSize: 11.5, color: colors.muted }}
            onClick={() => escribir(() => guardarEmpleado(e.id, { activo: e.activo === false }, currentUser))}>{e.activo === false ? "Volvió" : "Ya no trabaja acá"}</button>
          <button type="button" onClick={() => setAbierto(e.id)} title="Corregir" aria-label={`Corregir a ${e.nombre}`} style={icono}><Pencil size={13} /></button>
        </div>
      )}
    </div>
  );
  return (
    <div className="oficina-gente">
      <Titulo texto="La gente de la oficina" boton={abierto === "nuevo" ? null : "Agregar persona"} onClick={() => setAbierto("nuevo")} />
      {!activos.length && abierto !== "nuevo" && (
        <div style={{ fontSize: 12, color: colors.muted, lineHeight: 1.5 }}>Empezá por acá: cada persona con su sueldo y en qué proyectos trabaja. Después se arma el rol del mes.</div>
      )}
      {abierto === "nuevo" && <div style={{ ...tabla, marginBottom: 10 }}>{ficha(null)}</div>}
      {activos.length > 0 && <div style={tabla}>{activos.map(fila)}</div>}
      {viejos.length > 0 && <button type="button" onClick={() => setVerViejos(v => !v)} style={{ ...enlace, marginTop: 8 }}>{verViejos ? "Esconder a los que ya no están" : `Ver a los que ya no están (${viejos.length})`}</button>}
      {verViejos && viejos.length > 0 && <div style={tabla}>{viejos.map(fila)}</div>}
    </div>
  );
}

function Ficha({ empleado, currentUser, proyectos, sinObra, onCerrar, onCambio }) {
  const [form, setForm] = useState({ nombre: empleado?.nombre || "", cargo: empleado?.cargo || "", sueldo: empleado ? String(Number(empleado.sueldo) || "") : "", email: empleado?.email || "" });
  const id = useRef(empleado?.id || null);
  const { anotar, soltar, error } = useSeGuardaSolo(async campos => {
    const c = { ...campos };
    if ("sueldo" in c) c.sueldo = Math.round((Number(c.sueldo) || 0) * 100) / 100;
    if ("email" in c) {
      c.email = String(c.email || "").trim().toLowerCase() || null;
      if (c.email && !esCorreo(c.email)) return { error: "Ese correo no está bien escrito." };
    }
    // Sin nombre todavía no es nadie: lo demás espera a que lo tenga.
    if ("nombre" in c ? !c.nombre.trim() : !id.current) return { error: "Falta el nombre." };
    const r = await guardarEmpleado(id.current, c, currentUser);
    if (r.id) id.current = r.id;
    return r;
  }, onCambio);
  const pon = (k, v) => { setForm(f => ({ ...f, [k]: v })); anotar({ [k]: v }); };
  // Al pasar de un casillero a otro, sin nombre todavía no se guarda ni se reclama.
  const alSalir = () => { if (form.nombre.trim()) soltar(); };
  return (
    <div className="oficina-ficha" style={{ padding: 12, background: colors.bg, display: "grid", gap: 10 }}>
      <div style={columnas(150)}>
        <div><label style={lbl}>NOMBRE</label><input aria-label="Nombre de la persona" value={form.nombre} onChange={e => pon("nombre", e.target.value)} onBlur={alSalir} style={mini} /></div>
        <div><label style={lbl}>CARGO</label><input aria-label="Cargo" value={form.cargo} onChange={e => pon("cargo", e.target.value)} onBlur={alSalir} style={mini} /></div>
        <div>
          <label style={lbl}>LO QUE SE LE PAGA AL MES (US$)</label>
          <input aria-label="Sueldo al mes" type="number" inputMode="decimal" step="0.01" min="0" value={form.sueldo} onChange={e => pon("sueldo", e.target.value)} onBlur={alSalir} style={mini} />
        </div>
        <div>
          <label style={lbl}>CORREO</label>
          <input aria-label="Correo de la persona" type="email" inputMode="email" autoComplete="off" value={form.email} placeholder="Ahí le llega su comprobante"
            onChange={e => pon("email", e.target.value)} onBlur={alSalir} style={mini} />
        </div>
      </div>
      <div style={{ maxWidth: 460 }}>
        <label style={lbl}>EN QUÉ PROYECTOS TRABAJA</label>
        <Dedicacion dedicacion={empleado?.dedicacion || []} proyectos={proyectos} sinObra={sinObra} onCambio={d => { anotar({ dedicacion: d }); alSalir(); }} />
      </div>
      {error && <div style={{ fontSize: 12, color: colors.danger }}>{error}</div>}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <Button variant="outline" size="sm" onClick={async () => {
          // Una ficha nueva en blanco se cierra y listo; una con algo escrito, no se pierde callada.
          if ((id.current || form.nombre.trim() || form.cargo.trim() || form.sueldo) && await soltar()) return;
          onCerrar();
        }}>Cerrar</Button>
        <span style={{ fontSize: 11, color: colors.muted }}>Se guarda solo.</span>
      </div>
    </div>
  );
}
