// La ventana de una orden de compra: el pie ordenado y, en el teléfono, a
// pantalla completa.
//
// Hernán, 3/12/2026: «revisá la interfaz de la ODC… como ha habido muchos
// cambios hay desorden de botones, confuso. También al abrir la ODC en móvil
// no entra y se pierde: debería abrirse en pantalla completa».
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const codigoDe = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const modal = codigoDe("../src/modules/compras/ModalSolicitud.jsx");
const estilos = codigoDe("../src/theme/tokens.css");
const entre = (texto, desde, hasta) => {
  const a = texto.indexOf(desde), b = texto.indexOf(hasta, a + desde.length);
  assert.ok(a >= 0 && b > a, `no encuentro «${desde}» … «${hasta}»`);
  return texto.slice(a, b);
};
const PASO = '<div className="pie-del-paso">', GUARDAR = '<div className="pie-guardar-y-cerrar">', SACAR = '<div className="pie-sacar-la-orden">';

test("EL PIE VA EN TRES RENGLONES, siempre en el mismo orden: lo que sigue, guardar y cerrar, y aparte anular y borrar", () => {
  const pie = entre(modal, '<div className="pie-de-la-orden">', "Qué pasó con esto, en orden");
  const [a, b, c] = [pie.indexOf(PASO), pie.indexOf(GUARDAR), pie.indexOf(SACAR)];
  assert.ok(a >= 0 && a < b && b < c, "los tres renglones, en ese orden");
  // Cada renglón aparece una sola vez.
  for (const r of [PASO, GUARDAR, SACAR]) assert.equal(modal.split(r).length - 1, 1, r);
});

test("1 · LO QUE SIGUE: solo lo que mueve la orden; ni «Guardar», ni «Cerrar», ni anular o borrar", () => {
  const paso = entre(modal, PASO, GUARDAR);
  for (const mueve of ["onClick={guardarYMandar}", "onClick={aprobar}", "onClick={devolver}", "onClick={reactivar}", "onClick={reactivarAnulada}",
    "onClick={editarla}", "onClick={mandarlaAlVisto}", "onClick={marcarComprada}", 'devolverCompras("pide")', 'devolverCompras("visto")', "onClick={marcarRecibida}"]) {
    assert.ok(paso.includes(mueve), `falta ${mueve}`);
  }
  assert.doesNotMatch(paso, /onClick=\{soloGuardar\}/);
  assert.doesNotMatch(paso, /onClick=\{onCerrar\}/);
  assert.doesNotMatch(paso, /borrarSolicitud|setAnulando/);
});

test("2 · GUARDAR Y CERRAR están en su renglón y en ningún otro lado del pie", () => {
  const renglon = entre(modal, GUARDAR, SACAR);
  assert.match(renglon, /\{puedeEditar && !modoVisto && \(\s+<Button className="guardar-la-orden" variant="outline" onClick=\{soloGuardar\}/);
  assert.match(renglon, /<Button className="cerrar-la-orden" variant="outline" onClick=\{cerrarGuardando\}>Cerrar<\/Button>/);
  assert.equal(modal.split("onClick={soloGuardar}").length - 1, 1);
  // «Cerrar» va a la derecha, siempre en el mismo lugar.
  assert.match(estilos, /\.pie-guardar-y-cerrar > \.cerrar-la-orden \{ margin-left: auto; \}/);
});

test("3 · ANULAR Y BORRAR van aparte, y el renglón no aparece si la persona no puede ninguna de las dos", () => {
  assert.match(modal, /\{\(\(puedeAnularla && !anulando\) \|\| puedeBorrar\) && \(\s+<div className="pie-sacar-la-orden">/);
  const sacar = entre(modal, SACAR, "Qué pasó con esto, en orden");
  assert.match(sacar, /className="anular-orden"/);
  assert.match(sacar, /className="borrar-el-pedido"/);
  assert.match(sacar, /await borrarSolicitud\(viva\)/);
});

test("sin nada que hacer en el paso, el primer renglón no ocupa lugar", () => {
  assert.match(estilos, /\.pie-del-paso:empty \{ display: none; \}/);
});

test("UN SOLO «COMENTAR» A LA VISTA: quien da el visto tiene «Solo comentar» junto a Aprobar y Devolver, y no además el del cuadro", () => {
  assert.match(modal, /\{!puedoDecidir && \(\s+<div className="comentar-sin-mover"/);
  const paso = entre(modal, PASO, GUARDAR);
  assert.match(paso, /className="solo-comentar"[\s\S]{0,260}<span className="pie-nota">/);
  // Los demás siguen teniendo el del cuadro, siempre a la vista (no recién al escribir).
  assert.doesNotMatch(modal, /\{comentario\.trim\(\) && \(\s+<div className="comentar-sin-mover"/);
});

test("LA SALIDA TAMBIÉN ARRIBA: una × en la cabecera, que no baja de renglón", () => {
  const cabecera = entre(modal, 'className="cabecera-de-la-orden"', "{editando && <LineaDePasos s={viva} />}");
  assert.match(cabecera, /<button className="cerrar-arriba" onClick=\{cerrarGuardando\} aria-label="Cerrar"/);
  assert.match(cabecera, /flexShrink: 0/);
});

test("EN EL TELÉFONO SE ABRE A PANTALLA COMPLETA: la ventana de la orden lo pide y las demás no cambian", () => {
  assert.match(modal, /<Modal onClose=\{cerrarGuardando\} maxWidth=\{alPresupuesto \? 920 : 560\} enteraEnTelefono>/);
  const ventana = codigoDe("../src/components/ui/Modal.jsx");
  assert.match(ventana, /export default function Modal\(\{ maxWidth = 420, enteraEnTelefono = false, children \}\)/);
  assert.match(ventana, /className=\{enteraEnTelefono \? "modal-fondo modal-entera-en-telefono" : "modal-fondo"\}/);
  assert.match(ventana, /className="modal-caja"/);
  const telefono = entre(estilos, "LA VENTANA DE UNA ORDEN DE COMPRA", "Exportar presupuesto: las opciones a la izquierda");
  assert.match(telefono, /@media \(max-width: 640px\)/);
  // Sin márgenes ni tope de alto: la caja ocupa toda la pantalla y se desliza por dentro.
  assert.match(telefono, /\.modal-entera-en-telefono \{ padding: 0 !important; align-items: stretch !important; \}/);
  assert.match(telefono, /\.modal-entera-en-telefono > \.modal-caja \{\s+max-width: none !important; max-height: none !important; border-radius: 0 !important;/);
  // Ninguna regla de pantalla completa fuera de esa clase: las otras ventanas quedan como estaban.
  assert.doesNotMatch(estilos, /^\s*\.modal-caja \{/m);
  assert.doesNotMatch(estilos, /^\s*\.modal-fondo \{/m);
});

test("en el teléfono los botones del paso van al ancho entero, y las cuatro casillas del documento, de a dos", () => {
  const telefono = entre(estilos, "LA VENTANA DE UNA ORDEN DE COMPRA", "Exportar presupuesto: las opciones a la izquierda");
  assert.match(telefono, /\.pie-del-paso \{ display: grid; grid-template-columns: 1fr; \}/);
  assert.match(telefono, /\.documento-de-la-compra \{ grid-template-columns: 1fr 1fr !important; \}/);
  assert.match(modal, /<div className="documento-de-la-compra" style=\{\{ display: "grid", gridTemplateColumns: "110px 1fr 130px 120px", gap: 8 \}\}>/);
});

test("EN EL TELÉFONO NADA SE SALE POR EL COSTADO: la columna de la ventana no puede ser más ancha que la ventana", () => {
  // Sin el mínimo en cero, un renglón que no corta (el nombre de un papel)
  // ensanchaba la columna entera: 446 px de contenido en 331 de ventana.
  assert.match(modal, /className="cuerpo-de-la-orden" style=\{\{ display: "grid", gridTemplateColumns: "minmax\(0, 1fr\)", gap: 10 \}\}/);
  assert.equal(modal.split('className="cuerpo-de-la-orden"').length - 1, 1);
});

test("en el teléfono los pasos van de a tres, y en la pantalla grande siguen en una fila", () => {
  assert.match(modal, /<div className="pasos-de-la-orden" style=\{\{ display: "flex", flexWrap: "wrap"/);
  const ventana = entre(estilos, "LA VENTANA DE UNA ORDEN DE COMPRA", "Exportar presupuesto: las opciones a la izquierda");
  const telefono = ventana.slice(ventana.indexOf("@media (max-width: 640px)"));
  assert.match(telefono, /\.pasos-de-la-orden \{ display: grid !important; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \}/);
  // Fuera del teléfono no hay ninguna regla para los pasos.
  assert.equal(estilos.split(".pasos-de-la-orden").length - 1, 2);
});

test("LA × ES SOLO PARA DEVOLVER O CERRAR: pedir otro visto o editarla no llevan el ícono de cancelar", () => {
  // Compras devolvía con «Preguntar a quien pidió»: es devolverla, y se llama así (25/12/2026).
  assert.match(modal, /<X size=\{13\} \/> Devolver a quien la pidió\n/);
  assert.doesNotMatch(modal, /Preguntar a quien pidió/);
  assert.match(modal, /<RotateCcw size=\{13\} \/> Cambió el precio: nuevo visto/);
  assert.match(modal, /<RotateCcw size=\{13\} \/> Editar la orden/);
  assert.doesNotMatch(modal, /<X size=\{13\} \/> (Preguntar|Cambió|Editar)/);
});
