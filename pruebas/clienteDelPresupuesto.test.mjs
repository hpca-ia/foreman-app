// EL CLIENTE DE UN PRESUPUESTO YA CREADO SE PUEDE CAMBIAR.
//
// Hernán, 30/12/2026: un presupuesto armado como copia de otro salía con el
// cliente del original —«de ahí vino la base pero deseo cambiar»— y no había
// dónde cambiarlo: el cliente se elegía una sola vez, al crear el presupuesto.
// Nombres inventados.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clientesQueCoinciden, filaDelCliente } from "../src/modules/presupuestos/clienteDelPresupuesto.js";

const fuente = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const CLIENTES = [{ id: 3, nombre: "Gámma de Mentira" }, { id: 1, nombre: "ALFA DE PRUEBA" }, { id: 2, nombre: "Beta Inventada" }, { id: 4, nombre: "  " }, null];
const nombres = r => r.coinciden.map(c => c.nombre);

test("sin escribir nada salen todos, en orden; los que no tienen nombre no", () => {
  const r = clientesQueCoinciden(CLIENTES, "");
  assert.deepEqual(nombres(r), ["ALFA DE PRUEBA", "Beta Inventada", "Gámma de Mentira"]);
  assert.equal(r.nuevo, "", "sin texto no hay nada que crear");
});

test("se busca sin mayúsculas ni acentos, por cualquier parte del nombre", () => {
  assert.deepEqual(nombres(clientesQueCoinciden(CLIENTES, "gamma")), ["Gámma de Mentira"]);
  assert.deepEqual(nombres(clientesQueCoinciden(CLIENTES, "INVENT")), ["Beta Inventada"]);
  assert.deepEqual(nombres(clientesQueCoinciden(CLIENTES, "de")), ["ALFA DE PRUEBA", "Gámma de Mentira"]);
});

test("lo escrito se ofrece como cliente nuevo solo si no hay uno que se llame igual", () => {
  assert.equal(clientesQueCoinciden(CLIENTES, "  Delta   Nueva ").nuevo, "Delta Nueva", "con los espacios arreglados");
  assert.equal(clientesQueCoinciden(CLIENTES, "alfa").nuevo, "alfa", "parecido no es igual: se puede crear");
  assert.equal(clientesQueCoinciden(CLIENTES, "alfa de prueba").nuevo, "", "el mismo con otras mayúsculas ya está");
  assert.equal(clientesQueCoinciden(CLIENTES, " GAMMA  DE MENTIRA").nuevo, "", "y con otros acentos y espacios, también");
  assert.equal(clientesQueCoinciden([], "Primero").nuevo, "Primero");
  assert.deepEqual(clientesQueCoinciden(undefined, undefined), { coinciden: [], nuevo: "" });
});

test("en el presupuesto se escribe el cliente por su número y por su nombre", () => {
  assert.deepEqual(filaDelCliente({ id: 7, nombre: " Delta Nueva ", telefono: "no va" }), { cliente_id: 7, cliente_nombre: "Delta Nueva" });
  assert.deepEqual(filaDelCliente(null), { cliente_id: null, cliente_nombre: "" });
});

test("la pantalla: la copia se lleva el cliente, y se cambia solo en un borrador y por quien puede editar", () => {
  const modulo = fuente("../src/modules/ModuloPresupuestos.jsx");
  // De ahí viene el problema: copiar un presupuesto copia también su cliente.
  assert.match(modulo, /cliente_id: pre\.cliente_id, cliente_nombre: pre\.cliente_nombre,/);
  // El botón y la lista, solo en un borrador que esa persona puede editar.
  assert.match(modulo, /\{puedeEditar&&!bloqueado&&\(\n\s+<button className="cambiar-cliente"/);
  assert.match(modulo, /cambiandoCliente&&puedeEditar&&!bloqueado&&\(/);
  assert.match(modulo, /if \(!presupuestoActivo \|\| guardandoCliente \|\| !puedeEditar \|\| congelado\(presupuestoActivo\)\) return;/);
  // Se escribe con las dos cosas, y se comprueba que la base lo guardó.
  assert.match(modulo, /const fila = filaDelCliente\(cliente\);\n\s+const \{ data: escrito, error \} = await supabase\.from\("presupuestos"\)\.update\(fila\)\.eq\("id", presupuestoActivo\.id\)\.select\("id"\);/);
  assert.match(modulo, /No se pudo cambiar el cliente: /);
  assert.match(modulo, /Es el cliente que sale en el PDF y en el Excel\. Cambia solo en este presupuesto: los demás no se tocan\./);
});
