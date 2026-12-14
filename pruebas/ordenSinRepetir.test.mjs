// LA HOJA DE LA ORDEN, SIN REPETIR (Hernán, 14/12/2026): «en la pantalla de
// orden de compra se repite el que se compra con el detalle de la cotización
// donde envías al control de presupuesto, hay información redundante», «anticipos
// también se repite dos veces», «anexos también se repiten», «revisa toda la
// hoja, que no haya redundancias».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plataDeLaCompra } from "../src/modules/compras/anticipo.js";

const leer = r => readFileSync(new URL(`../src/${r}`, import.meta.url), "utf8");
const hoja = leer("modules/compras/ModalSolicitud.jsx");
const veces = (texto, que) => texto.split(que).length - 1;

test("los renglones están una sola vez: en «Qué se compra», con su rubro y la marca de quien aprueba", () => {
  const lista = leer("modules/compras/QueSeCompra.jsx");
  assert.match(lista, /<DestinoEnElPresupuesto destino=\{asignar\.destinoDe\(r\.id\)\}/);
  assert.match(lista, /aria-label=\{`Aprobar: \$\{r\.descripcion\}`\}/);
  assert.match(hoja, /marcar=\{decidePorRenglon \? \{ fuera, onMarcar: marcarRenglon/);
  // Al cargarla al control se dice en un renglón, y se abre para corregirla.
  assert.match(hoja, /className="reparto-ya-elegido"/);
  assert.match(hoja, /className="corregir-el-reparto"/);
  // Si el reparto suma más que el documento, se abre solo: no queda escondido.
  assert.match(hoja, /!corrigeReparto && !avisoDeSobra\(reparto, Number\(total\) \|\| 0, "el documento"\)/);
});

test("los papeles están una vez, cada uno con «Ver» y «Descargar», y sin la tira de miniaturas", () => {
  assert.equal(veces(hoja, "<VisorAdjuntos"), 1);
  assert.match(hoja, /<VisorAdjuntos[^>]+sinTira mirar=\{mirando\} anexos=\{anexosConArchivo\}/);
  assert.equal(veces(hoja, "{verYBajar(a)}"), 2);
  // En los presupuestos el visor sigue con su tira.
  assert.doesNotMatch(leer("modules/presupuestos/ArchivosPresupuesto.jsx"), /sinTira/);
});

test("los anexos están en un solo lugar, y los que se habían subido sueltos siguen ahí", () => {
  assert.doesNotMatch(hoja, /InlineFiles/);
  assert.equal(veces(hoja, "<AnexosDelGasto"), 1);
  assert.match(hoja, /sueltosEn=\{`task-compra-\$\{viva\.id\}`\}/);
});

test("los anticipos: la pregunta hasta el visto, y después la lista adentro de la plata", () => {
  assert.equal(veces(hoja, "<AnticiposDeLaOrden"), 1);
  assert.match(hoja, /\{!modoVisto && !\(yaTieneVisto && susAnticipos\) && campoDelAnticipo\}/);
  assert.match(hoja, /\{modoVisto && !\(yaTieneVisto && susAnticipos\) && campoDelAnticipo\}/);
  // Quien puede cambiarlo, lo cambia desde la lista.
  assert.match(hoja, /cambiar=\{puedeEditarAnticipo \? campoDelAnticipo : null\}/);
});

test("con la lista de anticipos al lado, la plata no repite el aprobado ni avisa dos veces lo que falta", () => {
  const caso = { estado: "comprada", base: 1000, de: "acordado", anticipo: { monto: 400, pct: null }, pagado: 100, segun: "control" };
  const sola = plataDeLaCompra(caso), conLista = plataDeLaCompra({ ...caso, listados: true });
  assert.ok(sola.filas.some(f => f.k === "anticipo"));
  assert.ok(!conLista.filas.some(f => f.k === "anticipo"));
  assert.ok(sola.avisos.length > conLista.avisos.length);
  // Lo pagado y lo que se debe son los mismos.
  for (const k of ["pagado", "debe"]) assert.deepEqual(conLista.filas.find(f => f.k === k), sola.filas.find(f => f.k === k));
});

test("cuánto se estima se pregunta solo mientras no hay un monto cierto", () => {
  assert.match(hoja, /const seEstima = !\["comprada", "recibida"\]\.includes\(estado\) && !montoCierto;/);
  assert.match(hoja, /\{seEstima && \(\s+<div className="cuanto-se-estima">/);
});
