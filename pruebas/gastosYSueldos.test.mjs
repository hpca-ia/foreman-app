import test from "node:test";
import assert from "node:assert/strict";
import {
  apruebaOficina, gruposDeGastos, problemaDelGasto, problemaParaAprobar, loQueCompletaElPapel, mesDe, textoDelMes, otroMes, lineaDelEmpleado,
  estadoDelRol, sinPagar, problemaDelRol, problemaParaAprobarElRol, origenesAnteriores, comoLaVezPasada, faltanEnElRol, costoDelRol, loQueSeAnota,
  personalDelProyecto, conceptoDelRol, conceptoDelGasto, pendientes, totalPendiente, problemaParaAprobarLaLinea, mesesConPendientes,
  estadoDelCorreo, esCorreo,
} from "../src/modules/oficina/gastosYSueldos.js";
import { asientosDelPago } from "../src/modules/oficina/repartoDeOficina.js";

// Personas, proyectos y montos inventados.
const nombreDe = id => ({ 1: "Obra Norte", 2: "Obra Sur" }[id]);
const nombreDeCuenta = id => ({ 7: "Banco Uno ··1234" }[id]);
const seis = [{ lead_id: 1, pct: 60 }];

test("APRUEBA el Director y nadie más", () => {
  assert.equal(apruebaOficina({ role: "owner" }), true);
  for (const role of ["assistant", "gerente", "residente", undefined]) assert.equal(apruebaOficina({ role }), false);
});

test("LOS GASTOS van por lo que falta hacer, el más nuevo arriba", () => {
  const g = gruposDeGastos([
    { id: 1, estado: "pedido", fecha: "2026-12-01" }, { id: 2, estado: "pedido", fecha: "2026-12-09" }, { id: 3, estado: "devuelto" },
    { id: 4, estado: "borrador" }, { id: 5, estado: "aprobado" }, { id: 6, estado: "pagado" }, { id: 7, estado: "anulado" },
  ]);
  assert.deepEqual(g.porAprobar.map(x => x.id), [2, 1]);
  assert.deepEqual(g.sinPedir.map(x => x.id), [4, 3]);
  assert.deepEqual([g.porPagar.length, g.pagados.length, g.anulados.length], [1, 1, 1]);
});

test("UN GASTO se pide con qué es y cuánto; se aprueba diciendo de dónde sale", () => {
  assert.match(problemaDelGasto({ monto: 10 }), /qué es/);
  assert.match(problemaDelGasto({ concepto: "Luz" }), /monto/);
  assert.equal(problemaDelGasto({ concepto: "Luz", monto: 45 }), null);
  assert.match(problemaParaAprobar({ concepto: "Luz", monto: 45, origen: [] }), /de dónde se paga/);
  assert.equal(problemaParaAprobar({ concepto: "Luz", monto: 45, origen: [{ monto: 45 }] }), null);
  assert.equal(conceptoDelGasto({ concepto: " Luz  de noviembre " }), "Gasto de oficina: Luz de noviembre");
});

test("NOVA llena solo lo que está en blanco", () => {
  const leido = { clase: "factura", detalle: "Arriendo de diciembre", proveedor: "Proveedor Uno", ruc: "1790000000001", numero: "001-001-000000012", fecha: "2026-12-03", monto: 450 };
  assert.deepEqual(loQueCompletaElPapel({}, leido), { concepto: "Arriendo de diciembre", proveedor: "Proveedor Uno", ruc: "1790000000001", numero: "001-001-000000012", fecha: "2026-12-03", monto: 450 });
  assert.deepEqual(loQueCompletaElPapel({ concepto: "Arriendo", monto: 440, proveedor: "Don X" }, leido), { ruc: "1790000000001", numero: "001-001-000000012", fecha: "2026-12-03" });
  assert.equal(loQueCompletaElPapel({}, { ...leido, clase: "proforma" }).numero, undefined, "una cotización no tiene número de factura");
  assert.deepEqual(loQueCompletaElPapel({}, {}), {});
});

test("LOS MESES, también al cruzar el año", () => {
  assert.equal(mesDe("2026-12-14"), "2026-12-01");
  assert.equal(textoDelMes("2026-12-01"), "diciembre 2026");
  assert.equal(otroMes("2026-12-01", 1), "2027-01-01");
  assert.equal(otroMes("2026-01-01", -1), "2025-12-01");
  assert.equal(conceptoDelRol("2026-03-01"), "Sueldos de oficina · marzo 2026");
});

test("EL ROL copia la ficha de cada persona y dice en qué está", () => {
  const l = lineaDelEmpleado({ id: 3, nombre: " Persona  Uno ", cargo: "", sueldo: "1000", dedicacion: seis }, 9);
  assert.deepEqual(l, { rol_id: 9, empleado_id: 3, nombre: "Persona Uno", cargo: null, monto: 1000, dedicacion: seis, origen: [] });
  assert.equal(estadoDelRol(null), "sin armar");
  assert.equal(estadoDelRol({ estado: "pedido" }, [l]), "pedido");
  assert.equal(estadoDelRol({ estado: "aprobado" }, [l]), "aprobado");
  assert.equal(estadoDelRol({ estado: "aprobado" }, [{ ...l, pago_id: 1 }, { ...l, monto: 0 }]), "pagado", "quien va en cero no deja el rol abierto");
  assert.equal(sinPagar([l, { ...l, pago_id: 1 }, { ...l, monto: 0 }]).length, 1);
  assert.deepEqual(faltanEnElRol([{ id: 3 }, { id: 4 }, { id: 5, activo: false }], [l]).map(e => e.id), [4]);
});

test("LO QUE FALTA en el rol dice de quién", () => {
  const l = { nombre: "Persona Uno", monto: 1000, dedicacion: seis, origen: [] };
  assert.equal(problemaDelRol([l]), null);
  assert.match(problemaDelRol([{ ...l, monto: 0 }]), /Falta el monto/);
  assert.match(problemaDelRol([{ ...l, dedicacion: [{ lead_id: 1, pct: 120 }] }]), /^Persona Uno: .*120 %/);
  assert.match(problemaParaAprobarElRol([l]), /^Persona Uno: Falta de dónde se paga/);
  assert.equal(problemaParaAprobarElRol([{ ...l, origen: [{ cuenta_id: 7, monto: 1000 }] }]), null);
  assert.equal(problemaParaAprobarElRol([{ ...l, origen: [{ monto: 1 }], pago_id: 4 }]), null, "lo pagado no se revisa de nuevo");
});

test("PENDIENTE: no se aprueba con el rol, no se paga y no deja el mes como pagado", () => {
  const l = { id: 1, rol_id: 5, nombre: "Persona Uno", monto: 1000, dedicacion: [], origen: [{ cuenta_id: 7, monto: 1000 }] };
  const p = { id: 2, rol_id: 5, nombre: "Persona Dos", monto: 600, dedicacion: [], origen: [], pendiente: true };
  assert.deepEqual(sinPagar([l, p]).map(x => x.id), [1]);
  assert.deepEqual(pendientes([l, p]).map(x => x.id), [2]);
  assert.equal(totalPendiente([l, p, { ...p, id: 3, monto: 150.5 }]), 750.5);
  assert.equal(problemaParaAprobarElRol([l, p]), null, "el pendiente no necesita de dónde se paga");
  assert.match(problemaDelRol([p]), /Están todos pendientes/);
  assert.equal(estadoDelRol({ estado: "aprobado" }, [l, p]), "aprobado", "queda Persona Uno por pagar");
  assert.equal(estadoDelRol({ estado: "aprobado" }, [{ ...l, pago_id: 4 }, p]), "con pendientes");
  assert.equal(estadoDelRol({ estado: "aprobado" }, [{ ...l, pago_id: 4 }, { ...p, pendiente: false, origen: [{ cuenta_id: 7, monto: 600 }] }]), "aprobado",
    "con la segunda aprobación vuelve a haber algo por pagar");
  assert.equal(estadoDelRol({ estado: "aprobado" }, [{ ...l, pago_id: 4 }]), "pagado", "si se borra el pendiente, el mes queda pagado");
  assert.deepEqual(costoDelRol([l, p]).total, 1000, "el total no cuenta lo pendiente");
});

test("LA SEGUNDA APROBACIÓN pide lo mismo que el rol, de ese sueldo solo", () => {
  const p = { nombre: "Persona Dos", monto: 600, dedicacion: [], origen: [], pendiente: true };
  assert.match(problemaParaAprobarLaLinea(p), /Falta de dónde se paga/);
  assert.match(problemaParaAprobarLaLinea({ ...p, monto: 0 }), /Falta el monto/);
  assert.match(problemaParaAprobarLaLinea({ ...p, dedicacion: [{ lead_id: 1, pct: 130 }], origen: [{ cuenta_id: 7, monto: 600 }] }), /130 %/);
  assert.equal(problemaParaAprobarLaLinea({ ...p, origen: [{ cuenta_id: 7, monto: 400 }, { lead_id: 1, monto: 200 }] }), null);
});

test("LOS OTROS MESES con pendientes se avisan desde cualquier mes, el más viejo primero", () => {
  const roles = [{ id: 1, mes: "2026-11-01" }, { id: 2, mes: "2026-12-01" }, { id: 3, mes: "2027-01-01" }];
  const lineas = [
    { rol_id: 2, pendiente: true }, { rol_id: 2, pendiente: true }, { rol_id: 1, pendiente: true },
    { rol_id: 3, pendiente: true }, { rol_id: 3, pendiente: false }, { rol_id: 1, pendiente: true, pago_id: 9 },
  ];
  assert.deepEqual(mesesConPendientes({ mes: "2027-01-01", roles, lineas }), [{ mes: "2026-11-01", cuantos: 1 }, { mes: "2026-12-01", cuantos: 2 }]);
  assert.deepEqual(mesesConPendientes({ mes: "2026-10-01", roles, lineas: [] }), []);
});

test("COMO LA VEZ PASADA: lo último aprobado de cada uno, llevado al monto de ahora", () => {
  const roles = [{ id: 1, mes: "2026-10-01", estado: "aprobado" }, { id: 2, mes: "2026-11-01", estado: "aprobado" }, { id: 3, mes: "2026-12-01", estado: "borrador" }];
  const lineas = [
    { rol_id: 1, empleado_id: 5, origen: [{ monto: 900 }] },
    { rol_id: 2, empleado_id: 5, origen: [{ lead_id: 1, monto: 500 }, { cuenta_id: 7, monto: 500 }] },
    { rol_id: 3, empleado_id: 6, origen: [{ monto: 1 }] },
  ];
  const antes = origenesAnteriores({ mes: "2026-12-01", roles, lineas });
  assert.deepEqual([...antes.keys()], [5]);
  assert.deepEqual(comoLaVezPasada({ empleado_id: 5, monto: 1200 }, antes), [{ lead_id: 1, monto: 600 }, { cuenta_id: 7, monto: 600 }]);
  assert.deepEqual(comoLaVezPasada({ empleado_id: 6, monto: 1200 }, antes), []);
});

test("LO QUE SE ANOTA, dicho antes de pagar: los tres casos del diseño", () => {
  const decir = origen => loQueSeAnota(asientosDelPago([{ monto: 1000, dedicacion: seis, origen }]), { nombreDe, nombreDeCuenta });
  const costo = [{ quien: "Obra Norte", monto: 600 }, { quien: "Oficina", monto: 400 }];
  assert.deepEqual(decir([{ cuenta_id: 7, monto: 1000 }]), { afuera: [], sale: [{ quien: "Banco Uno ··1234", monto: 1000 }], costo, debe: [{ deudor: "Obra Norte", acreedor: "la cuenta central", monto: 600 }] });
  assert.deepEqual(decir([{ lead_id: 1, monto: 1000 }]), { afuera: [], sale: [{ quien: "Obra Norte", monto: 1000 }], costo, debe: [{ deudor: "la cuenta central", acreedor: "Obra Norte", monto: 400 }] });
  assert.deepEqual(decir([{ lead_id: 1, monto: 600 }, { monto: 400 }]), { afuera: [], sale: [{ quien: "Cuenta central (HCARQ)", monto: 400 }, { quien: "Obra Norte", monto: 600 }], costo, debe: [] });
});

test("LO QUE SE ANOTA con «Otro»: sale de afuera y no se le carga a nadie", () => {
  const decir = origen => loQueSeAnota(asientosDelPago([{ monto: 1000, dedicacion: seis, origen }]), { nombreDe, nombreDeCuenta });
  const viejo = [{ quien: "Proyecto viejo", monto: 1000 }];
  assert.deepEqual(decir([{ otro: "Proyecto viejo", monto: 1000 }]), { afuera: viejo, sale: viejo, costo: [], debe: [] });
  const mitad = decir([{ otro: "Proyecto viejo", monto: 400 }, { cuenta_id: 7, monto: 600 }]);
  assert.deepEqual(mitad.sale, [{ quien: "Banco Uno ··1234", monto: 600 }, { quien: "Proyecto viejo", monto: 400 }]);
  assert.deepEqual(mitad.costo, [{ quien: "Obra Norte", monto: 360 }, { quien: "Oficina", monto: 240 }]);
  assert.deepEqual(mitad.debe, [{ deudor: "Obra Norte", acreedor: "la cuenta central", monto: 360 }]);
});

test("LO QUE SALE suma siempre lo que se paga, con cuentas y proyectos mezclados", () => {
  const a = asientosDelPago([
    { monto: 1000, dedicacion: seis, origen: [{ lead_id: 2, monto: 700 }, { cuenta_id: 7, monto: 300 }] },
    { monto: 800, dedicacion: [], origen: [{ monto: 250 }, { lead_id: 1, monto: 550 }] },
  ]);
  const d = loQueSeAnota(a, { nombreDe, nombreDeCuenta });
  const suma = l => Math.round(l.reduce((t, x) => t + x.monto, 0) * 100) / 100;
  assert.equal(suma(d.sale), 1800);
  assert.equal(suma(d.costo), 1800);
  assert.equal(d.sale.find(x => x.quien === "Banco Uno ··1234").monto, 300);
  assert.equal(d.sale.find(x => x.quien === "Cuenta central (HCARQ)").monto, 250);
});

test("EN LA CAJA DEL PROYECTO: costo asignado contra pagado, por mes", () => {
  const caso = origen => {
    const a = asientosDelPago([{ monto: 1000, dedicacion: seis, origen }]);
    const oficina_mes = "2026-12-01";
    return personalDelProyecto({ leadId: 1, fondos: a.fondos.map(f => ({ ...f, oficina_mes })), prestamos: a.prestamos.map(p => ({ ...p, oficina_mes })) })[0];
  };
  assert.deepEqual(caso([{ monto: 1000 }]), { mes: "2026-12-01", costo: 600, pagado: 0, dif: -600 });
  assert.deepEqual(caso([{ lead_id: 1, monto: 1000 }]), { mes: "2026-12-01", costo: 600, pagado: 1000, dif: 400 });
  assert.deepEqual(caso([{ lead_id: 1, monto: 600 }, { monto: 400 }]), { mes: "2026-12-01", costo: 600, pagado: 600, dif: 0 });
  const otros = personalDelProyecto({ leadId: 1, fondos: [{ lead_id: 1, monto: 5000 }], prestamos: [{ presta_lead_id: 1, monto: 90 }] });
  assert.deepEqual(otros, [], "un préstamo común o un anticipo no es personal");
});

test("EL CORREO DEL COMPROBANTE, dicho en la pantalla", () => {
  const con = { comprobante_url: "oficina/sueldos/1-a.pdf" };
  assert.equal(estadoDelCorreo({}, "a@b.invalid"), null, "sin comprobante no hay nada que decir");
  assert.deepEqual(estadoDelCorreo({ ...con, correo_estado: "enviado", correo_a: "a@b.invalid" }, "a@b.invalid"), { texto: "Se le mandó por correo a a@b.invalid.", bien: true });
  assert.deepEqual(estadoDelCorreo(con, ""), { texto: "Sin correo en su ficha: no se le mandó.", falta: true });
  assert.deepEqual(estadoDelCorreo(con, "a@b.invalid"), { texto: "Todavía no se le mandó.", mandar: "Mandar por correo" });
  assert.equal(estadoDelCorreo({ ...con, correo_estado: "fallo", correo_motivo: "Es una vista previa o la base de pruebas: no se manda nada de verdad." }, "a@b.invalid").texto, "En PRUEBAS no sale ningún correo.");
  assert.deepEqual(estadoDelCorreo({ ...con, correo_estado: "fallo", correo_motivo: "no se pudo abrir el comprobante" }, "a@b.invalid"),
    { texto: "No salió el correo: no se pudo abrir el comprobante.", falta: true, mandar: "Volver a mandar" });
  assert.equal(esCorreo(" uno@prueba.invalid "), true);
  for (const mal of ["", "uno", "uno@", "uno@prueba", "a@b.c, d@e.f"]) assert.equal(esCorreo(mal), false, mal);
});

test("EL ROL entero, por a quién le corresponde", () => {
  const c = costoDelRol([{ monto: 1000, dedicacion: seis }, { monto: 800, dedicacion: [{ lead_id: 2, pct: 100 }] }, { monto: 500 }]);
  assert.deepEqual(c, { proyectos: [{ lead_id: 2, monto: 800 }, { lead_id: 1, monto: 600 }], oficina: 900, afuera: 0, total: 2300 });
  const conOtro = costoDelRol([{ monto: 1000, dedicacion: seis, origen: [{ otro: "Proyecto viejo", monto: 400 }, { monto: 600 }] }]);
  assert.deepEqual(conOtro, { proyectos: [{ lead_id: 1, monto: 360 }], oficina: 240, afuera: 400, total: 1000 }, "lo de «Otro» no es de ningún proyecto");
});

test("una orden de compra nueva ya no ofrece «gasto de oficina»; la que nació así lo sigue diciendo", async () => {
  const { readFileSync } = await import("node:fs");
  const modal = readFileSync(new URL("../src/modules/compras/ModalSolicitud.jsx", import.meta.url), "utf8");
  assert.match(modal, /\{form\.lead_id === SIN_PROYECTO && <option value=\{SIN_PROYECTO\}>/);
  assert.equal(modal.match(/<option value=\{SIN_PROYECTO\}>/g).length, 1);
});
