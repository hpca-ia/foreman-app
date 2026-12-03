// La calculadora, a la vista en todo FOREMAN y no solo en Presupuestos.
//
// Hernán, 3/12/2026: «que la calculadora que creamos siempre esté visible, no
// solo en presupuestos… es decir el ícono de la calculadora».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const app = codigoDe("../src/App.jsx");
const presupuestos = codigoDe("../src/modules/ModuloPresupuestos.jsx");
const calculadora = codigoDe("../src/modules/presupuestos/CalculadoraFlotante.jsx");
const estilos = codigoDe("../src/theme/tokens.css");
const capa = (texto, clase) => Number(texto.slice(texto.indexOf(clase)).match(/zIndex: (\d+)/)[1]);

test("SE MONTA UNA SOLA VEZ, EN LA APP: está en todos los módulos y no se arma de nuevo al cambiar de uno a otro", () => {
  assert.match(app, /import CalculadoraFlotante from "\.\/modules\/presupuestos\/CalculadoraFlotante";/);
  assert.equal(app.split("<CalculadoraFlotante />").length - 1, 1);
  // Ya con sesión: después de la pantalla de ingreso, nunca antes.
  assert.ok(app.indexOf("<CalculadoraFlotante />") > app.indexOf("if (!usuario) return <LoginScreen"));
  // Y fuera de lo que cambia con el módulo: al lado del visor y del aviso de versión, que también son uno solo.
  assert.ok(app.indexOf("<CalculadoraFlotante />") > app.indexOf("<VisorDeArchivo />"));
});

test("Presupuestos ya no tiene la suya: habría dos íconos, uno encima del otro", () => {
  assert.doesNotMatch(presupuestos, /CalculadoraFlotante/);
});

test("QUEDA POR ENCIMA DE LAS VENTANAS: con una orden abierta se la puede abrir igual", () => {
  const ventana = Number(codigoDe("../src/components/ui/Modal.jsx").match(/zIndex: (\d+)/)[1]);
  const icono = capa(calculadora, "calculadora-abrir"), abierta = capa(calculadora, "calculadora-abierta");
  assert.ok(icono > ventana, `el ícono (${icono}) por encima de la ventana (${ventana})`);
  assert.ok(abierta > icono, "abierta, por encima de su ícono");
  // Los visores de papeles a pantalla completa sí la tapan: ahí se lee, no se calcula.
  const visor = Number(codigoDe("../src/components/VisorDeArchivo.jsx").match(/zIndex: (\d+)/)[1]);
  assert.ok(abierta < visor);
});

test("en Presupuestos sigue subiendo con la barra de los rubros marcados, ahora avisada con una clase", () => {
  assert.match(presupuestos, /const hayMarcados = moviendo\.length > 0;/);
  assert.match(presupuestos, /document\.body\.classList\.toggle\("con-barra-de-marcados", hayMarcados\);/);
  // Al salir de Presupuestos la calculadora vuelve a su rincón.
  assert.match(presupuestos, /return \(\) => document\.body\.classList\.remove\("con-barra-de-marcados"\);/);
  assert.match(estilos, /\.con-barra-de-marcados \.calculadora-flotante \{ bottom: calc\(76px/);
  assert.match(estilos, /\.con-barra-de-marcados \.calculadora-flotante \{ bottom: calc\(128px/);
  assert.match(estilos, /\.con-barra-de-marcados \.calculadora-flotante \{ bottom: calc\(168px/);
  // La forma de antes ya no existe en ningún lado.
  assert.doesNotMatch(estilos + calculadora + presupuestos, /calculadora-subida/);
  assert.doesNotMatch(calculadora, /subir/);
});

test("en el teléfono sigue arriba de la barra de módulos, y no sale al imprimir", () => {
  assert.match(estilos, /@media \(max-width: 768px\) \{\s+\.calculadora-flotante \{ right: 12px; bottom: calc\(68px/);
  assert.match(estilos, /@media print \{ \.calculadora-flotante \{ display: none; \} \}/);
});
