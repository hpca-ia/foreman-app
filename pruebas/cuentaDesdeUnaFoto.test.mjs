// La foto con los datos de la cuenta, en la orden de compra: NOVA la lee y se
// llenan los casilleros (Hernán, 16/12/2026). Acá, qué entra y qué se dice.
// Los nombres, números y correos son inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bancoDeLaLista, estaEnLaLista } from "../src/modules/compras/bancos.js";
import { datosDeLaFoto, cuentasDeLaFoto, cuentaParaElegir, queLeyoLaFoto, paraGuardar } from "../src/modules/compras/transferencia.js";

test("EL BANCO: lo escrito en la foto se vuelve el de la lista", () => {
  const casos = {
    "BANCO PICHINCHA C.A.": "Banco Pichincha",
    "Banco de Guayaquil S.A.": "Banco Guayaquil",
    "BANCO DEL PACIFICO": "Banco del Pacífico",
    "Banco de la Producción S.A. Produbanco": "Produbanco",
    "Diners Club del Ecuador": "Banco Diners Club",
    "BanEcuador B.P.": "BanEcuador",
    "Coop. de Ahorro y Crédito Jardín Azuayo Ltda.": "Cooperativa Jardín Azuayo",
    "COOPERATIVA DE AHORRO Y CREDITO POLICIA NACIONAL": "Cooperativa Policía Nacional",
    "Cooperativa JEP": "Cooperativa JEP (Juventud Ecuatoriana Progresista)",
    "CACPE Loja": "Cooperativa CACPE Loja",
    "Banco de Loja": "Banco de Loja",
  };
  for (const [escrito, lista] of Object.entries(casos)) {
    assert.equal(bancoDeLaLista(escrito), lista, escrito);
    assert.ok(estaEnLaLista(lista), lista);
  }
});

test("EL BANCO: «Pichincha» es un banco y también una mutualista; lo que no se reconoce queda como vino", () => {
  assert.equal(bancoDeLaLista("Pichincha"), "Banco Pichincha");
  assert.equal(bancoDeLaLista("Mutualista Pichincha"), "Mutualista Pichincha");
  // Una cooperativa chica no es el banco que se le parece: va escrita, por «Otro».
  assert.equal(bancoDeLaLista("Cooperativa Loja Inventada"), "Cooperativa Loja Inventada");
  assert.equal(bancoDeLaLista("Banco Que No Existe"), "Banco Que No Existe");
  assert.equal(bancoDeLaLista(""), "");
});

test("LO LEÍDO: solo los dígitos, el tipo por el largo, y lo vacío no entra", () => {
  const d = datosDeLaFoto({ titular: "Persona Inventada", identificacion: "170000000-0", tipo_identificacion: "ruc", banco: "BANCO PICHINCHA C.A.",
    tipo_cuenta: "Ahorros", cuenta: "22 0012-3456", correo: "Cobros@Prueba.invalid", telefono: "" });
  assert.deepEqual(d, { titular: "Persona Inventada", identificacion: "1700000000", tipo_identificacion: "cedula", banco: "Banco Pichincha",
    tipo_cuenta: "ahorros", cuenta: "2200123456", correo: "cobros@prueba.invalid" });
  // Con lo que no leyó no se borra nada.
  assert.deepEqual(datosDeLaFoto({ titular: "", identificacion: "", banco: "", cuenta: "", correo: "no es un correo", telefono: "12" }), {});
  assert.deepEqual(datosDeLaFoto(null), {});
  // Un RUC por su largo, aunque NOVA dijera otra cosa; con otro largo, lo que dijo.
  assert.equal(datosDeLaFoto({ identificacion: "1790000000001", tipo_identificacion: "cedula" }).tipo_identificacion, "ruc");
  assert.equal(datosDeLaFoto({ identificacion: "17900", tipo_identificacion: "ruc" }).tipo_identificacion, "ruc");
  assert.equal(datosDeLaFoto({ identificacion: "17900", tipo_identificacion: "pasaporte" }).tipo_identificacion, undefined);
  assert.equal(datosDeLaFoto({ telefono: "099 000 0000" }).contacto, "099 000 0000");
});

test("LO LEÍDO SE GUARDA como lo escrito a mano", () => {
  const antes = { correo: "ya@prueba.invalid", entrega: "En obra" };
  const juntos = { ...antes, ...datosDeLaFoto({ banco: "Produbanco", tipo_cuenta: "corriente", cuenta: "0012345678", identificacion: "1790000000001", titular: "Empresa Inventada S.A." }) };
  assert.deepEqual(paraGuardar(juntos), { entrega: "En obra", correo: "ya@prueba.invalid", titular: "Empresa Inventada S.A.", identificacion: "1790000000001",
    contacto: null, banco: "Produbanco", cuenta: "0012345678", tipo_cuenta: "corriente", tipo_identificacion: "ruc" });
});

test("LO QUE SE DICE: qué llenó, que se mire contra la foto, y lo que falta escribir", () => {
  const todo = datosDeLaFoto({ titular: "Persona Inventada", identificacion: "1700000000", banco: "Banco Pichincha", tipo_cuenta: "ahorros", cuenta: "2200123456" });
  assert.deepEqual(queLeyoLaFoto({}, todo), { tono: "bien",
    texto: "NOVA llenó el nombre, el número de RUC o cédula, el banco, si es de ahorros o corriente y el N° de cuenta: miralos contra la foto antes de transferir." });

  // Sin el número de cuenta: se dice, para escribirlo a mano.
  const sinCuenta = datosDeLaFoto({ titular: "Persona Inventada", banco: "Banco Pichincha" });
  assert.deepEqual(queLeyoLaFoto({}, sinCuenta), { tono: "ojo",
    texto: "NOVA llenó el nombre y el banco: miralos contra la foto antes de transferir. No leyó el número de RUC o cédula y el N° de cuenta: escribilo a mano." });
  // Lo que ya estaba escrito no falta.
  assert.equal(queLeyoLaFoto({ identificacion: "1700000000", cuenta: "123456" }, sinCuenta).tono, "bien");

  // Otra cuenta que la que había: se avisa, sin escribirla entera.
  assert.match(queLeyoLaFoto({ cuenta: "9900554321" }, todo).texto, /Antes había otra cuenta \(terminada en 4321\)\./);
  assert.doesNotMatch(queLeyoLaFoto({ cuenta: "2200123456" }, todo).texto, /Antes había/);

  assert.deepEqual(queLeyoLaFoto({}, {}), { tono: "ojo", texto: "NOVA no encontró los datos de una cuenta en esa imagen. Escribilos a mano." });
});

test("VARIAS CUENTAS EN LA FOTO: se leen todas y se elige; la cuenta no se llena sola", () => {
  // Como la foto de Bermeo Hnos. del 16/12/2026: un RUC, un correo y dos cuentas corrientes.
  const leido = { titular: "Empresa Inventada Cía. Ltda.", identificacion: "0190000000001", correo: "cobros@prueba.invalid",
    cuentas: [{ banco: "Banco del Pichincha", tipo_cuenta: "corriente", cuenta: "309500000-4" }, { banco: "Banco del Pacífico", tipo_cuenta: "corriente", cuenta: "80000-6" }] };
  const cuentas = cuentasDeLaFoto(leido);
  assert.deepEqual(cuentas, [{ banco: "Banco Pichincha", tipo_cuenta: "corriente", cuenta: "3095000004" }, { banco: "Banco del Pacífico", tipo_cuenta: "corriente", cuenta: "800006" }]);
  assert.deepEqual(datosDeLaFoto(leido), { titular: "Empresa Inventada Cía. Ltda.", identificacion: "0190000000001", tipo_identificacion: "ruc", correo: "cobros@prueba.invalid" });
  assert.equal(cuentaParaElegir(cuentas[0]), "Banco Pichincha · corriente · 3095000004");

  const dicho = queLeyoLaFoto({}, datosDeLaFoto(leido), cuentas);
  assert.equal(dicho.tono, "ojo");
  assert.match(dicho.texto, /^La foto trae 2 cuentas: tocá a cuál se le paga/);
  // Elegida una, lo que se dice ya no pide el banco ni la cuenta.
  assert.equal(queLeyoLaFoto({ titular: "x", identificacion: "0190000000001" }, cuentas[1]).tono, "bien");
});

test("UNA SOLA CUENTA se llena sola, venga en la lista o suelta; la repetida cuenta una vez", () => {
  assert.deepEqual(datosDeLaFoto({ cuentas: [{ banco: "Produbanco", tipo_cuenta: "Ahorros", cuenta: "12-345678" }] }), { banco: "Produbanco", tipo_cuenta: "ahorros", cuenta: "12345678" });
  assert.deepEqual(datosDeLaFoto({ cuentas: [{ cuenta: "123456" }, { banco: "Produbanco", cuenta: "12-3456" }] }), { cuenta: "123456" });
  // Un número que no se leyó con certeza: queda el banco, y la cuenta se escribe a mano.
  assert.deepEqual(datosDeLaFoto({ cuentas: [{ banco: "Banco Pichincha", tipo_cuenta: "corriente", cuenta: "" }] }), { banco: "Banco Pichincha", tipo_cuenta: "corriente" });
  assert.deepEqual(datosDeLaFoto({ cuentas: [] }), {});
  assert.deepEqual(cuentasDeLaFoto({ cuentas: [{ banco: "", cuenta: "" }] }), []);
});
