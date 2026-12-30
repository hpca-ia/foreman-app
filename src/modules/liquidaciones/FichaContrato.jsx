import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { colors } from "../../theme/colors";
import { abrirArchivo } from "../../lib/archivos";
import PresupuestoFlotante from "../../components/PresupuestoFlotante";
import CampoProveedor from "../../components/CampoProveedor";
import * as datos from "./datos";
import { plata, cantidad, pct, fechaLarga, estadoDe, pagadaEnParte, dichoDelCambioDeProveedor, dichoDeLaBusquedaSinElegir, destinoDelRenglon, dichoDelDestino, detalleDelDestino } from "./reglas";
import { ordenesParaGastar, ivaDelControl } from "../controlObra/gastosPorAprobar.js";
import { Chip, Caja, CampoNumero, CampoTexto, CampoFecha, Boton, Renglon, PantallaCompleta, CifraDeArriba, th, td, num } from "./piezas";
import LeerOferta from "./LeerOferta";
import CotizacionesDelContrato from "./CotizacionesDelContrato";
import { lasQueEntranSolas, dichoDeLoTraido } from "./renglonesDesdeCotizaciones";
import AnticiposEntregados from "./AnticiposEntregados";

// EL CONTRATO DEL PROVEEDOR: lo que se contrató, a qué precio, con qué
// anticipo y qué garantía. Es la base de todas sus planillas de liquidación.
// El anticipo y la garantía son opcionales (Hernán, 21/12/2026: «Garantía es
// opcional así mismo no siempre se da anticipo»).
//
// EL ANTICIPO ES LO QUE SE ENTREGÓ (Hernán, 28/12/2026): al poner el
// contratista se traen sus pagos del proyecto, y la caja «Anticipos
// entregados» (AnticiposEntregados.jsx) los lista y dice cómo se descuentan.
//
// A PANTALLA COMPLETA Y CON LOS RENGLONES AL CREARLO (Hernán, 22/12/2026: «Al
// crear el contrato debo poder ingresar renglones de la planilla. El espacio…
// es muy pequeño»). «+ Nuevo contrato» abre esta misma hoja vacía: el contrato
// se crea solo apenas tiene el proveedor, y los renglones se escriben como en
// Excel, en el renglón vacío del final. Un renglón nace con lo que se escribió:
// nunca queda uno en blanco.
//
// Todo se guarda al salir de cada casilla. Lo que ya entró en una planilla
// enviada no cambia: el precio de ese rubro, el anticipo, la garantía y el IVA.
// La base lo impide aunque se intente por fuera de esta pantalla (migración 237).

const VACIO = { proveedor_nombre: "", proveedor_ruc: "", objeto: "", fecha: null, anticipo_pct: null, garantia_pct: null, iva_pct: 15 };
const etiqueta = { fontSize: 10.5, fontWeight: 700, color: colors.muted, letterSpacing: 0.4 };
const cajaProveedor = { border: `1.5px solid ${colors.border}`, borderRadius: 8, padding: "7px 9px", fontSize: 14, fontFamily: colors.font,
  width: "100%", boxSizing: "border-box", minHeight: 36, outline: "none" };
const blanco = { background: "#fff", color: colors.brand, border: "1.5px solid #fff" };

/** Un dato del encabezado: su nombre arriba y la casilla abajo. */
function Dato({ titulo, ancho = false, children }) {
  return (
    <div className={ancho ? "ancho" : undefined} style={{ minWidth: 0 }}>
      <div style={etiqueta}>{titulo}</div>
      <div style={{ marginTop: 4 }}>{children}</div>
    </div>
  );
}

export default function FichaContrato({ id = null, obraNueva = null, puede, proyectoDe, onVolver, onAbrirPlanilla, onCambio }) {
  const [idK, setIdK] = useState(id);
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [rubrosObra, setRubrosObra] = useState([]);
  const [eligiendo, setEligiendo] = useState(null); // el rubro del contrato
  // Las órdenes de cambio de la obra: un renglón puede ir contra una que todavía no se aprobó (247).
  const [ocs, setOcs] = useState({ ordenes: [], lineas: [] });
  const [busca, setBusca] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [borrando, setBorrando] = useState(false);
  const [leyendoOferta, setLeyendoOferta] = useState(false);
  const [leyendoCot, setLeyendoCot] = useState(null); // la cotización de una orden de compra que NOVA está leyendo
  const [saliendo, setSaliendo] = useState(false);
  // El contrato nuevo, mientras todavía no existe en la base.
  const [borrador, setBorrador] = useState(VACIO);
  const borradorRef = useRef(VACIO);
  // El renglón vacío del final: su clave pasa al renglón que crea, así la
  // casilla donde se está escribiendo no se rearma ni pierde el cursor.
  const [claves, setClaves] = useState({});
  const [vacia, setVacia] = useState(1);
  const vaciaRef = useRef(1);
  const idRef = useRef(id);
  const creandoK = useRef(null); // la creación del contrato en curso
  const creandoR = useRef(null); // { clave, promesa } del renglón en curso
  // Lo escrito en el renglón vacío antes de que exista el contrato: se guarda
  // apenas se crea (al escribir el proveedor).
  const pendientes = useRef({});
  const subir = useRef(null);
  const traidos = useRef(0); // cuántos pagos se trajeron al crear el contrato
  const traidas = useRef([]); // las cotizaciones cuyos renglones entraron solos al crearlo
  // El proveedor de un contrato que ya existe, mientras se lo está cambiando:
  // lo escrito en su casillero (null: se ve el guardado) y el RUC del elegido.
  const [escrito, setEscrito] = useState(null);
  const rucElegido = useRef(null);
  const cambiandoA = useRef("");

  const cargar = useCallback(async (antes) => {
    if (!idRef.current) return;
    const r = await datos.cargarContrato(idRef.current);
    if (r.error) { setError(r.error); return; }
    setError("");
    antes?.();
    setD(r.contrato);
  }, []);
  useEffect(() => { if (id) { idRef.current = id; setIdK(id); } }, [id]);
  useEffect(() => { if (idK) cargar(); }, [idK, cargar]);
  const obraId = d?.contrato?.obra_id || obraNueva;
  useEffect(() => { if (obraId) datos.rubrosDeLaObra(obraId).then(setRubrosObra); }, [obraId]);
  const porIdObra = useMemo(() => new Map(rubrosObra.map(r => [Number(r.id), r])), [rubrosObra]);
  useEffect(() => { if (obraId) datos.ordenesDeCambioDeLaObra(obraId).then(setOcs); }, [obraId]);
  const porAprobar = useMemo(() => ordenesParaGastar(ocs.ordenes, ocs.lineas, ivaDelControl(rubrosObra)), [ocs, rubrosObra]);

  // Mientras se crea, se sigue mostrando la hoja: no hay «Cargando» en el medio.
  if (id && error && !d) {
    return <PantallaCompleta volver="Liquidaciones" onVolver={onVolver} titulo="Contrato">
      <div style={{ padding: 30, color: colors.danger, fontSize: 14 }}>{error}</div>
    </PantallaCompleta>;
  }
  if (id && !d) {
    return <PantallaCompleta volver="Liquidaciones" onVolver={onVolver} titulo="Contrato">
      <div style={{ padding: 40, color: colors.muted, textAlign: "center", fontSize: 14 }}>Cargando…</div>
    </PantallaCompleta>;
  }

  const existe = !!d;
  const k = existe ? d.contrato : { ...borrador, codigo: "", estado: "vigente", obra_id: obraNueva };
  const enUso = !!d?.en_uso;
  const rubros = d?.rubros || [];
  const planillas = d?.planillas || [];
  const aprobadas = planillas.filter(p => ["revisada_oficina", "aprobada_fiscalizador", "lista_para_pago", "pagada"].includes(p.estado));
  const nros = aprobadas.map(p => p.numero);
  const deCuales = nros.length ? ` · planilla${nros.length === 1 ? "" : "s"} ${nros.length === 1 ? nros[0] : `${nros.slice(0, -1).join(", ")} y ${nros[nros.length - 1]}`}` : "";
  const total = Number(d?.total) || 0;
  const liquidado = Number(d?.liquidado) || 0;
  const hayBorrador = planillas.some(p => p.estado === "borrador");
  const hayFinal = planillas.some(p => p.es_final);
  const oficina = !!puede?.("liquidaciones.aprobar");
  const ultimoOrden = rubros.reduce((m, r) => Math.max(m, Number(r.orden) || 0), 0);
  const filas = rubros.filter(r => !r.es_titulo);
  const nroRubro = Object.fromEntries(filas.map((r, i) => [r.id, i + 1]));
  const conLiquidado = planillas.length > 0;
  const proyecto = proyectoDe?.(k.obra_id) || "";

  const hecho = async (r, dicho = "") => {
    if (r?.error) { setAviso(r.error); return r; }
    setAviso(dicho);
    await cargar();
    onCambio?.();
    return r;
  };
  const conCandado = async (que, fn) => { setOcupado(que); try { return await fn(); } finally { setOcupado(""); } };

  /**
   * LOS RENGLONES DE SUS COTIZACIONES ENTRAN SOLOS (Hernán, 29/12/2026: «los
   * ítems de las cotizaciones deben llenarse como parte del contrato»): al
   * poner el proveedor, los de las cotizaciones ya leídas de sus órdenes de
   * compra. Solo mientras el contrato no tiene renglones; después se traen con
   * un toque, en «Cotizaciones de sus órdenes de compra».
   * @returns las cotizaciones que entraron
   */
  const traerSusCotizaciones = async (kid, proveedor, obra) => {
    const r = await datos.cotizacionesDelContrato({ id: kid, obra_id: obra, proveedor_nombre: proveedor });
    const solas = lasQueEntranSolas(r.cotizaciones);
    if (!solas.length) return [];
    const r2 = await datos.traerCotizaciones(kid, solas, rubrosObra);
    return r2.error ? [] : r2.traidas || [];
  };

  const ponerBorrador = cambios => {
    borradorRef.current = { ...borradorRef.current, ...cambios };
    setBorrador(borradorRef.current);
  };
  /**
   * El contrato en la base: si todavía no existe, se crea con lo escrito. Le
   * hace falta el proveedor (el proyecto ya viene elegido). `callado`: no
   * avisa lo que falta (al escribir el objeto antes que el proveedor, p. ej.).
   */
  const asegurar = async (callado = false) => {
    if (idRef.current) return idRef.current;
    if (creandoK.current) return creandoK.current;
    const b = borradorRef.current;
    if (!String(b.proveedor_nombre || "").trim()) {
      if (!callado) setAviso("Para guardar, primero escribí el proveedor.");
      return null;
    }
    creandoK.current = (async () => {
      const r = await datos.nuevoContrato({ obraId: obraNueva, proveedor: b.proveedor_nombre, ruc: b.proveedor_ruc, objeto: b.objeto, fecha: b.fecha || null });
      if (r.error) { setAviso(r.error); return null; }
      const nid = r.contrato.id;
      const extra = {};
      if (b.anticipo_pct != null) extra.anticipo_pct = b.anticipo_pct;
      if (b.garantia_pct != null) extra.garantia_pct = b.garantia_pct;
      if (Number(b.iva_pct) !== 15) extra.iva_pct = b.iva_pct;
      if (Object.keys(extra).length) { const r2 = await datos.guardarContrato(nid, extra); if (r2.error) setAviso(r2.error); }
      // Los pagos que ya se le hicieron en este proyecto entran solos a sus
      // anticipos entregados. Los carga la oficina: a otra persona no se le traen.
      if (puede?.("liquidaciones.aprobar")) {
        const r3 = await datos.traerAnticipos(nid);
        if (!r3.error && Number(r3.dato) > 0) traidos.current = Number(r3.dato);
      }
      traidas.current = await traerSusCotizaciones(nid, b.proveedor_nombre, obraNueva);
      idRef.current = nid;
      return nid;
    })();
    const nid = await creandoK.current;
    creandoK.current = null;
    if (nid) {
      const n = traidos.current;
      traidos.current = 0;
      const dePagos = n ? `Traje ${n === 1 ? "un pago que ya se le hizo" : `${n} pagos que ya se le hicieron`} a este contratista en el proyecto. ${n === 1 ? "Está" : "Están"} abajo, en «Anticipos entregados»: si ${n === 1 ? "no es" : "alguno no es"} de este contrato, quitalo con un toque.` : "";
      const deCotizaciones = dichoDeLoTraido(traidas.current);
      traidas.current = [];
      setAviso([dePagos, deCotizaciones].filter(Boolean).join(" "));
      setIdK(nid); onCambio?.();
    }
    return nid;
  };
  /**
   * El renglón vacío del final se vuelve un renglón de verdad con lo que se
   * escribió en él. Mientras se crea, lo demás que se escriba en ese mismo
   * renglón espera y lo completa.
   */
  const crearRenglon = async (clave, valores) => {
    const promesa = (async () => {
      const kid = idRef.current || await asegurar();
      if (!kid) return null;
      const r = await datos.agregarRubro(kid, { orden: ultimoOrden + 1, valores });
      if (r.error) { setAviso(r.error); return null; }
      return r.rubro.id;
    })();
    creandoR.current = { clave, promesa };
    const rid = await promesa;
    if (rid) {
      vaciaRef.current += 1;
      await cargar(() => { setClaves(c => ({ ...c, [rid]: clave })); setVacia(vaciaRef.current); });
      onCambio?.();
    }
    if (creandoR.current?.clave === clave) creandoR.current = null;
    return rid;
  };
  const enVacia = clave => async (campo, v) => {
    if (v == null || v === "") return {};
    if (creandoR.current?.clave === clave) {
      const rid = await creandoR.current.promesa;
      return rid ? hecho(await datos.guardarRubro(rid, { [campo]: v })) : {};
    }
    if (!idRef.current && !creandoK.current && !String(borradorRef.current.proveedor_nombre || "").trim()) {
      pendientes.current = { ...pendientes.current, [campo]: v };
      setAviso("Para guardar, primero escribí el proveedor. Lo que escribiste en el renglón se guarda apenas lo pongas.");
      return {};
    }
    const rid = await crearRenglon(clave, { ...pendientes.current, [campo]: v });
    if (rid) pendientes.current = {};
    return rid ? {} : { error: "No se guardó." };
  };

  const guardar = async cambios => {
    const idActual = idRef.current || (creandoK.current ? await creandoK.current : null);
    if (idActual) return hecho(await datos.guardarContrato(idActual, cambios));
    ponerBorrador(cambios);
    if ("proveedor_nombre" in cambios) {
      const kid = await asegurar(true);
      if (kid && Object.keys(pendientes.current).length) {
        const valores = pendientes.current;
        pendientes.current = {};
        await crearRenglon(`vacia${vaciaRef.current}`, valores);
      }
    }
    return {};
  };

  /**
   * EL PROVEEDOR DE UN CONTRATO QUE YA EXISTE SE CAMBIA EN EL MISMO CASILLERO,
   * que sigue buscando en el listado (Hernán, 29/12/2026: «si le borro y
   * quiero ingresar uno nuevo ya no lo busca»). Si es otro, vienen su RUC y
   * los pagos que ya se le hicieron; los que estaban de antes no se quitan
   * solos: se avisa.
   */
  const cambiarProveedor = async (v, info = null) => {
    const nuevo = String(v || "").trim();
    const antes = String(k.proveedor_nombre || "").trim();
    if (!nuevo) { setEscrito(null); setAviso("El proveedor no puede quedar vacío: sigue el que estaba."); return; }
    if (nuevo === antes) { setEscrito(null); return; }
    // Era una palabra para buscar («pintura»), no un nombre: no se guarda.
    if (info?.esBusqueda) { setEscrito(null); setAviso(dichoDeLaBusquedaSinElegir(nuevo, true)); return; }
    if (cambiandoA.current === nuevo) return;
    cambiandoA.current = nuevo;
    try {
      const elegidoRuc = rucElegido.current;
      rucElegido.current = null;
      const quedaban = (d?.anticipos || []).filter(a => !a.descartado).length;
      const r = await datos.cambiarProveedor(idRef.current, { nombre: nuevo, antes: { nombre: antes, ruc: k.proveedor_ruc }, elegidoRuc });
      if (r.error) { setAviso(r.error); setEscrito(null); return; }
      let trajo = 0;
      if (r.otro && oficina) {
        const t = await datos.traerAnticipos(idRef.current);
        if (!t.error) trajo = Number(t.dato) || 0;
      }
      // Las cotizaciones del nuevo entran solas si el contrato todavía no tiene renglones.
      const cots = r.otro && !rubros.length ? await traerSusCotizaciones(idRef.current, nuevo, k.obra_id) : [];
      await hecho({}, [dichoDelCambioDeProveedor({ ...r, trajo, quedaban: r.otro ? quedaban : 0 }), dichoDeLoTraido(cots)].filter(Boolean).join(" "));
      setEscrito(null);
    } finally { cambiandoA.current = ""; }
  };

  const agregarTitulo = async () => {
    const kid = await asegurar();
    if (kid) await hecho(await datos.agregarRubro(kid, { orden: ultimoOrden + 1, esTitulo: true }));
  };

  const nuevaPlanilla = async () => {
    if (!filas.length) { setAviso("Primero escribí los renglones del contrato."); return; }
    if (hayBorrador) { setAviso("Este contrato ya tiene una planilla en borrador: terminá esa primero."); return; }
    if (hayFinal) { setAviso("Este contrato ya tiene su planilla final."); return; }
    await conCandado("planilla", async () => {
      const r = await datos.nuevaPlanilla(k.id);
      if (r.error) { setAviso(r.error); return; }
      onCambio?.();
      onAbrirPlanilla(r.planilla.id);
    });
  };

  const pedirOferta = () => {
    // El selector de archivos se abre en el mismo toque (el iPad no deja abrirlo después de esperar).
    if (!idRef.current) { setAviso("Para subir la oferta, primero escribí el proveedor: ahí se crea el contrato."); return; }
    subir.current?.click();
  };
  const subirOferta = async e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await conCandado("oferta", async () => {
      const r = await hecho(await datos.subirOferta(idRef.current, file), "Oferta guardada.");
      if (!r?.error && !enUso) { setLeyendoCot(null); setLeyendoOferta(true); }
    });
  };

  const mover = async (r, paso) => {
    const lista = [...rubros].sort((a, b) => a.orden - b.orden || a.id - b.id);
    const i = lista.findIndex(x => x.id === r.id);
    const otro = lista[i + paso];
    if (!otro) return;
    const a = otro.orden === r.orden ? r.orden + paso : otro.orden;
    const r1 = await datos.guardarRubro(r.id, { orden: a });
    if (r1.error) { setAviso(r1.error); return; }
    await hecho(await datos.guardarRubro(otro.id, { orden: r.orden }));
  };

  const algoEscrito = !existe && Object.entries(borrador).some(([c, v]) => c !== "iva_pct" && v != null && v !== "");
  const salir = () => { if (algoEscrito && !saliendo) { setSaliendo(true); return; } onVolver(); };

  // Una función y no un componente: así sus casillas no se rearman (y no pierden
  // el cursor) cada vez que se guarda otra.
  const porcentaje = (campo, texto, sinTexto) => {
    const v = k[campo];
    const sin = v == null;
    return (
      <span key={campo} style={{ display: "inline-flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
        <b style={{ fontSize: 13.5 }}>{texto}</b>
        {enUso ? (
          <span style={{ fontSize: 14, fontWeight: 600 }}>{sin ? sinTexto : pct(v)}</span>
        ) : (
          <>
            {!sin && <CampoNumero valor={v} decimales={3} ancho={70} ariaLabel={texto} onGuardar={async x => guardar({ [campo]: x })} />}
            {!sin && <span style={{ fontSize: 13 }}>%</span>}
            {campo !== "iva_pct" && (
              <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: 13, cursor: "pointer" }}>
                <input type="checkbox" checked={sin} onChange={async e => guardar({ [campo]: e.target.checked ? null : 5 })} />
                {sinTexto}
              </label>
            )}
          </>
        )}
        {campo === "garantia_pct" && !sin && <span style={{ fontSize: 13, color: colors.inkSoft }}>de cada planilla, sin IVA</span>}
      </span>
    );
  };

  const claveVacia = `vacia${vacia}`;
  const guardarVacia = enVacia(claveVacia);
  const columnas = conLiquidado ? 10 : 8;

  return (
    <PantallaCompleta volver="Liquidaciones" onVolver={salir}
      titulo={existe ? `${k.codigo} · ${k.objeto || "sin objeto"}` : "Contrato nuevo"}
      sub={existe
        ? <>{k.proveedor_nombre}{k.proveedor_ruc ? ` · RUC ${k.proveedor_ruc}` : ""}{proyecto ? ` · ${proyecto}` : ""} · {k.estado === "vigente" ? "Vigente" : k.estado === "terminado" ? "Terminado" : "Anulado"}</>
        : `${proyecto ? `${proyecto} · ` : ""}Se guarda solo apenas tenga el proveedor.`}
      derecha={<>
        <CifraDeArriba texto="TOTAL DEL CONTRATO, SIN IVA" valor={plata(total)} />
        {existe && <Boton tono="borde" style={blanco} apagado={hayBorrador || hayFinal || !filas.length} ocupado={ocupado === "planilla"} onClick={nuevaPlanilla}>+ Nueva planilla de liquidación</Boton>}
        <Boton tono="borde" style={blanco} onClick={salir}>Listo</Boton>
      </>}>
      <input ref={subir} type="file" hidden onChange={subirOferta} />

      {saliendo && (
        <div style={{ background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 10, padding: "10px 14px", fontSize: 14, marginBottom: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ flex: 1 }}>No se guardó nada: para guardar el contrato falta el proveedor.</span>
          <Boton tono="mal" onClick={onVolver}>Salir sin guardar</Boton>
          <Boton tono="borde" onClick={() => setSaliendo(false)}>Seguir cargando</Boton>
        </div>
      )}
      {aviso && (
        <div style={{ background: colors.warningSoft, border: `1px solid ${colors.warningBorder}`, color: "#7c3d06", borderRadius: 10, padding: "9px 14px", fontSize: 14, marginBottom: 10, display: "flex", justifyContent: "space-between", gap: 8 }}>
          <span>{aviso}</span><button type="button" onClick={() => setAviso("")} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 16 }}>×</button>
        </div>
      )}

      <Caja>
        <div className="liq-datos">
          <Dato titulo="PROVEEDOR">
            {/* El mismo casillero antes y después de crear el contrato: busca
                siempre en el listado, por el nombre o por lo que se le compró. */}
            <CampoProveedor valor={existe ? (escrito ?? k.proveedor_nombre) : borrador.proveedor_nombre} registrar={false} porLoQueHace
              estilo={{ ...cajaProveedor, fontWeight: 700 }} placeholder="Nombre, o lo que hace: pintura, vidrio…"
              ruc={existe ? k.proveedor_ruc : borrador.proveedor_ruc}
              onChange={v => { if (existe) { rucElegido.current = null; setEscrito(v); } else ponerBorrador({ proveedor_nombre: v }); }}
              onRuc={v => { if (existe) rucElegido.current = v; else ponerBorrador({ proveedor_ruc: v }); }}
              onSalir={(v, info) => {
                if (existe) cambiarProveedor(v, info);
                else if (info?.esBusqueda) setAviso(dichoDeLaBusquedaSinElegir(v, false));
                else if (String(v || "").trim()) guardar({ proveedor_nombre: String(v).trim() });
              }} />
          </Dato>
          <Dato titulo="RUC">
            <CampoTexto valor={k.proveedor_ruc} ariaLabel="RUC" onGuardar={async v => guardar({ proveedor_ruc: v || null })} />
          </Dato>
          <Dato titulo="FECHA DEL CONTRATO">
            <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <CampoFecha valor={k.fecha} ariaLabel="Fecha del contrato" onGuardar={async v => guardar({ fecha: v })} />
              {k.fecha && <span style={{ fontSize: 12.5, color: colors.inkSoft }}>{fechaLarga(k.fecha)}</span>}
            </span>
          </Dato>
          <Dato titulo="CÓDIGO">
            {existe
              ? <CampoTexto valor={k.codigo} ariaLabel="Código" onGuardar={async v => v ? guardar({ codigo: v }) : setAviso("El código no puede quedar vacío.")} />
              : <span style={{ fontSize: 13, color: colors.muted }}>sale solo (CT-01, CT-02…)</span>}
          </Dato>
          <Dato titulo="OBJETO" ancho>
            <CampoTexto valor={k.objeto} ariaLabel="Objeto del contrato" placeholder="Qué se contrata" onGuardar={async v => guardar({ objeto: v || null })} />
          </Dato>
        </div>
        <div style={{ display: "flex", gap: "10px 26px", alignItems: "center", flexWrap: "wrap", borderTop: `1px solid ${colors.neutralSoft}`, marginTop: 12, paddingTop: 10 }}>
          {porcentaje("garantia_pct", "Fondo de garantía", "sin garantía")}
          {porcentaje("iva_pct", "IVA", "")}
        </div>
        <div style={{ fontSize: 12.5, color: colors.inkSoft, marginTop: 8 }}>
          {enUso
            ? "La garantía y el IVA ya no cambian: este contrato tiene planillas enviadas."
            : "La garantía es opcional. Cuando se envíe la primera planilla, la garantía y el IVA ya no cambian."}
        </div>
      </Caja>

      <AnticiposEntregados d={d} existe={existe} oficina={oficina} enUso={enUso} hayBorrador={hayBorrador}
        cerrado={planillas.some(p => p.es_final && p.estado !== "borrador")}
        onModo={v => guardar({ anticipo_pct: v })} onHecho={hecho} onAviso={setAviso} />

      {existe && (
        <CotizacionesDelContrato contrato={k} rubrosObra={rubrosObra} leyendo={leyendoCot?.papel?.id || null}
          firma={[k.proveedor_nombre, (d.anticipos || []).map(a => `${a.id}${a.descartado ? "x" : ""}`).join(","), rubros.length].join("|")}
          onAviso={setAviso} onTraidas={dicho => hecho({}, dicho)}
          onLeer={c => {
            if (leyendoCot) { setAviso(`NOVA está leyendo la cotización de la orden de compra ${leyendoCot.ordenId}: esperá a que termine, o cerrala.`); return; }
            setLeyendoOferta(false); setLeyendoCot(c);
          }} />
      )}

      {leyendoCot && (
        <LeerOferta key={leyendoCot.papel.id} contrato={k} rubrosObra={rubrosObra} ultimoOrden={ultimoOrden}
          papel={{ ruta: leyendoCot.papel.ruta, nombre: leyendoCot.papel.nombre, adjuntoId: leyendoCot.papel.id, titulo: `orden de compra ${leyendoCot.ordenId}` }}
          onCancelar={() => setLeyendoCot(null)}
          onListo={async n => {
            const de = leyendoCot.ordenId;
            setLeyendoCot(null);
            await hecho({}, `Se ${n === 1 ? "agregó 1 renglón" : `agregaron ${n} renglones`} de la cotización de la orden de compra ${de}. ${n === 1 ? "Revisalo" : "Revisalos"} en la tabla.`);
          }} />
      )}

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: colors.brandSoft, border: "1px dashed #9cc3bf",
        borderRadius: 12, padding: "10px 14px", fontSize: 14, color: colors.inkSoft, marginBottom: 12 }}>
        {k.oferta_path ? (
          <>
            <span>📄 {k.oferta_nombre || "Oferta del proveedor"}</span>
            <Boton tono="borde" chico onClick={() => abrirArchivo(k.oferta_path, { nombre: k.oferta_nombre })}>Ver el papel</Boton>
            <Boton tono="borde" chico ocupado={ocupado === "oferta"} onClick={pedirOferta}>Subir otra</Boton>
            {!enUso && !leyendoOferta && <Boton tono="brand" onClick={() => { setLeyendoCot(null); setLeyendoOferta(true); }}>Que NOVA llene los renglones</Boton>}
          </>
        ) : enUso ? (
          <Boton tono="borde" chico ocupado={ocupado === "oferta"} onClick={pedirOferta}>Subir la oferta del proveedor</Boton>
        ) : (
          <>
            <Boton tono="brand" ocupado={ocupado === "oferta"} onClick={pedirOferta}>Subir la oferta y que NOVA llene los renglones</Boton>
            <span>o escribilos abajo, como en Excel.</span>
          </>
        )}
      </div>

      {leyendoOferta && !enUso && k.oferta_path && (
        <LeerOferta contrato={k} rubrosObra={rubrosObra} ultimoOrden={ultimoOrden} onCancelar={() => setLeyendoOferta(false)}
          onListo={async n => { setLeyendoOferta(false); await hecho({}, `Se agregaron ${n} ${n === 1 ? "renglón" : "renglones"} de la oferta. Revisalos en la tabla.`); }} />
      )}

      <Caja titulo="RENGLONES DEL CONTRATO" extra="los de la planilla de liquidación" sinRelleno>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr>
              <th style={{ ...th, width: 40 }}>N°</th><th style={th}>DESCRIPCIÓN</th><th style={{ ...th, width: 80 }}>UND</th>
              <th style={{ ...th, ...num, width: 110 }}>CANTIDAD</th><th style={{ ...th, ...num, width: 110 }}>P. UNITARIO</th><th style={{ ...th, ...num, width: 110 }}>TOTAL</th>
              <th style={{ ...th, width: 200 }}>RUBRO DEL PRESUPUESTO</th>
              {conLiquidado && <><th style={{ ...th, ...num }}>LIQUIDADO</th><th style={{ ...th, ...num }}>SALDO</th></>}
              <th style={{ ...th, width: 80 }} />
            </tr></thead>
            <tbody>
              {/* Los renglones y el vacío del final van en la misma lista: así el
                  vacío, al volverse renglón, conserva sus casillas y el cursor. */}
              {[...rubros.map((r, i) => {
                const obra = porIdObra.get(Number(r.obra_rubro_id));
                const destino = destinoDelRenglon(r, { rubro: obra, ordenes: ocs.ordenes, lineas: ocs.lineas });
                const clave = claves[r.id] || `r${r.id}`;
                const fila = (nroRubro[r.id] || 0) - 1;
                const flechas = (
                  <span style={{ display: "inline-flex", gap: 2, whiteSpace: "nowrap" }}>
                    <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(r, -1)} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 13, padding: 6 }}>▲</button>
                    <button type="button" aria-label="Bajar" disabled={i === rubros.length - 1} onClick={() => mover(r, 1)} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 13, padding: 6 }}>▼</button>
                    {!r.en_uso && <button type="button" aria-label="Quitar" onClick={async () => hecho(await datos.borrarRubro(r.id))} style={{ border: "none", background: "none", cursor: "pointer", color: colors.muted, fontSize: 17, padding: 6 }}>×</button>}
                  </span>
                );
                if (r.es_titulo) {
                  return (
                    <tr key={clave}>
                      <td style={{ ...td, background: colors.bg }} />
                      <td colSpan={columnas - 2} style={{ ...td, background: colors.bg }}>
                        <CampoTexto valor={r.descripcion} negrita ariaLabel="Título" onGuardar={async v => hecho(await datos.guardarRubro(r.id, { descripcion: v || "TÍTULO" }))} />
                      </td>
                      <td style={{ ...td, background: colors.bg }}>{flechas}</td>
                    </tr>
                  );
                }
                return (
                  <tr key={clave}>
                    <td style={td}>{nroRubro[r.id]}</td>
                    <td style={{ ...td, minWidth: 220 }}><CampoTexto valor={r.descripcion} placeholder="Qué se contrata" ariaLabel="Descripción del renglón" celda={{ fila, col: "d" }}
                      onGuardar={async v => hecho(await datos.guardarRubro(r.id, { descripcion: v }))} /></td>
                    <td style={td}><CampoTexto valor={r.unidad} placeholder="m²" ariaLabel="Unidad" celda={{ fila, col: "u" }}
                      onGuardar={async v => hecho(await datos.guardarRubro(r.id, { unidad: v || null }))} /></td>
                    <td style={{ ...td, ...num }}><CampoNumero valor={r.cantidad} ariaLabel="Cantidad contratada" celda={{ fila, col: "c" }}
                      onGuardar={async v => hecho(await datos.guardarRubro(r.id, { cantidad: v }))} /></td>
                    <td style={{ ...td, ...num }}>{r.en_uso
                      ? <span title="Ya entró en una planilla enviada: su precio no cambia">{plata(r.precio_unitario)}</span>
                      : <CampoNumero valor={r.precio_unitario} ariaLabel="Precio unitario" celda={{ fila, col: "p" }}
                          onGuardar={async v => hecho(await datos.guardarRubro(r.id, { precio_unitario: v }))} />}</td>
                    <td style={{ ...td, ...num }}>{plata(r.total)}</td>
                    <td style={td}>
                      <button type="button" onClick={() => { setBusca(""); setEligiendo(r); }} title={detalleDelDestino(destino)}
                        style={{ border: `1.5px solid ${r.obra_rubro_id ? "#9cc3bf" : colors.warningBorder}`, borderRadius: 8, padding: "6px 10px", fontSize: 13, cursor: "pointer", fontFamily: colors.font, textAlign: "left",
                          color: r.obra_rubro_id ? colors.brand : "#7c3d06", background: r.obra_rubro_id ? colors.brandSoft : colors.warningSoft }}>
                        {dichoDelDestino(destino)}
                      </button>
                    </td>
                    {conLiquidado && <>
                      <td style={{ ...td, ...num }}>{cantidad(r.liquidado)}</td>
                      <td style={{ ...td, ...num, color: Number(r.saldo) < 0 ? colors.danger : colors.ink, fontWeight: Number(r.saldo) < 0 ? 700 : 400 }}>{cantidad(r.saldo)}</td>
                    </>}
                    <td style={td}>{flechas}</td>
                  </tr>
                );
              }), k.estado === "vigente" && (
                <tr key={claveVacia}>
                  <td style={{ ...td, color: colors.muted }}>{filas.length + 1}</td>
                  <td style={td}><CampoTexto valor="" placeholder="Escribí aquí y se agrega otro renglón" ariaLabel="Descripción del renglón nuevo"
                    celda={{ fila: filas.length, col: "d" }} onGuardar={async v => guardarVacia("descripcion", v)} /></td>
                  <td style={td}><CampoTexto valor="" ariaLabel="Unidad del renglón nuevo" celda={{ fila: filas.length, col: "u" }}
                    onGuardar={async v => guardarVacia("unidad", v || null)} /></td>
                  <td style={{ ...td, ...num }}><CampoNumero valor={null} permitirVacio ariaLabel="Cantidad del renglón nuevo" celda={{ fila: filas.length, col: "c" }}
                    onGuardar={async v => guardarVacia("cantidad", v)} /></td>
                  <td style={{ ...td, ...num }}><CampoNumero valor={null} permitirVacio ariaLabel="Precio del renglón nuevo" celda={{ fila: filas.length, col: "p" }}
                    onGuardar={async v => guardarVacia("precio_unitario", v)} /></td>
                  <td colSpan={columnas - 5} style={td} />
                </tr>
              )]}
              <tr>
                <td style={{ ...td, background: colors.bg }} />
                <td colSpan={4} style={{ ...td, background: colors.bg, fontWeight: 800 }}>Total del contrato, sin IVA</td>
                <td style={{ ...td, ...num, background: colors.bg, fontWeight: 800, fontSize: 15 }}>{plata(total)}</td>
                <td colSpan={columnas - 6} style={{ ...td, background: colors.bg }} />
              </tr>
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "10px 14px", fontSize: 12.5, color: colors.inkSoft }}>
          <Boton tono="borde" chico onClick={agregarTitulo}>+ Título</Boton>
          <span>Se guarda solo al salir de cada casilla; «Enter» baja al renglón siguiente. El rubro del presupuesto se elige en el panel del costado, con buscador.</span>
        </div>
      </Caja>

      {existe && (
        <div className="liq-cuatro">
          <Caja titulo="PLANILLAS DE ESTE CONTRATO" sinRelleno>
            {!planillas.length ? (
              <div className="sin-planillas" style={{ padding: "0 14px 12px", fontSize: 13.5, color: filas.length ? colors.muted : "#7c3d06" }}>
                {filas.length
                  ? "Todavía no hay planillas. La primera se abre con «+ Nueva planilla de liquidación», arriba a la derecha."
                  : "Todavía no hay planillas. Para abrir la primera faltan los renglones del contrato: se escriben arriba, en «Renglones del contrato», cada uno con su cantidad y su precio."}
              </div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead><tr><th style={th}>N°</th><th style={{ ...th, ...num }}>A PAGAR</th><th style={th}>ESTADO</th></tr></thead>
                <tbody>
                  {planillas.map(p => {
                    const e = estadoDe(p);
                    return (
                      <tr key={p.planilla_id} onClick={() => onAbrirPlanilla(p.planilla_id)} style={{ cursor: "pointer" }}>
                        <td style={td}><b>{p.numero}</b>{p.es_final ? " final" : ""}</td>
                        <td style={{ ...td, ...num }}>{plata(p.total_a_pagar)}</td>
                        <td style={td}><Chip tono={e.tono}>{e.texto}</Chip>
                          {pagadaEnParte(p) && <div style={{ fontSize: 11.5, color: colors.inkSoft }}>{plata(p.pagado)} · el saldo de {plata(Number(p.total_a_pagar) - Number(p.pagado))} pasa a la siguiente</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Caja>
          <Caja>
            <Renglon texto="Contrato" valor={plata(total)} />
            <Renglon texto="Liquidado y aprobado" valor={`${plata(liquidado)}${total > 0 ? ` (${Math.round(liquidado / total * 100)} %)` : ""}`} />
            <Renglon texto="Saldo del contrato" valor={plata(total - liquidado)} raya />
            <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 6 }}>«Liquidado» suma solo las planillas aprobadas.</div>
          </Caja>
          {k.garantia_pct != null && (
            <Caja titulo="FONDO DE GARANTÍA">
              <Renglon texto={`Retenido${deCuales}`} valor={plata(d.garantia_retenida)} />
              <div style={{ fontSize: 12, color: colors.inkSoft, marginTop: 6 }}>{pct(k.garantia_pct)} de cada planilla, sin IVA. Se devuelve en la planilla final.</div>
            </Caja>
          )}
        </div>
      )}

      {existe && !planillas.length && (
        !borrando ? (
          <button type="button" onClick={() => setBorrando(true)} style={{ border: "none", background: "none", padding: "6px 0", color: colors.danger, fontSize: 13, cursor: "pointer", fontFamily: colors.font }}>Borrar este contrato</button>
        ) : (
          <div style={{ fontSize: 13, background: colors.dangerSoft, border: `1px solid ${colors.dangerBorder}`, borderRadius: 8, padding: 10, maxWidth: 460 }}>
            Se borra el contrato {k.codigo} con sus renglones. No tiene planillas. No se puede deshacer.
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <Boton tono="mal" chico ocupado={ocupado === "borrar"} onClick={async () => conCandado("borrar", async () => {
                const r = await datos.borrarContrato(k.id);
                if (r.error) { setAviso(r.error); setBorrando(false); return; }
                onCambio?.(); onVolver();
              })}>Sí, borrarlo</Boton>
              <Boton tono="borde" chico onClick={() => setBorrando(false)}>No</Boton>
            </div>
          </div>
        )
      )}

      {eligiendo && (
        <PresupuestoFlotante rubros={rubrosObra} busca={busca} onBusca={setBusca}
          eligiendo={{ texto: `¿A qué rubro del presupuesto corresponde «${String(eligiendo.descripcion || "este renglón").slice(0, 60)}»?` }}
          elegido={eligiendo.obra_rubro_id ? `rubro:${eligiendo.obra_rubro_id}` : eligiendo.orden_cambio_linea_id ? `ocl:${eligiendo.orden_cambio_linea_id}` : null}
          onElegir={async r => { const cual = eligiendo; setEligiendo(null); await hecho(await datos.guardarRubro(cual.id, { obra_rubro_id: r.id })); }}
          porAprobar={porAprobar} ordenEntera={false}
          onElegirPorAprobar={async (_que, lineaId) => { const cual = eligiendo; setEligiendo(null); await hecho(await datos.guardarPartida("liq_contrato_rubros", cual.id, lineaId)); }}
          onCerrar={() => setEligiendo(null)} />
      )}
    </PantallaCompleta>
  );
}
