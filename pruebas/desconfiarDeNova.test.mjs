import test from "node:test";
import assert from "node:assert/strict";
import { limpiarEmparejamientos, copiaDelRubro, globalMultiplicado }
  from "../src/modules/controlObra/desconfiarDeNova.js";

// El caso real: tres renglones de una proforma electrica quedaron pegados al
// mismo rubro —un global de una unidad— con cantidades de 3, 29 y 49 "glb", y
// la pantalla concluyo que aprobarlas dejaba veintinueve mil dolares. Ninguno
// de esos renglones decia eso en el papel.
const rubro = { id: 3, descripcion: "IMSTALACION DE ACOMETIDA ELECTRICA PROVISIONAL, TABLERO Y LUMINARIAS",
  unidad: "glb", cantidad: 1, total_base: 1159.2, iva_pct: 15 };

test("un renglon que repite al rubro no es un renglon: es el rubro", () => {
  // Cuando el texto que vuelve es igual al del rubro con el que dice calzar,
  // lo que paso es que NOVA copio la lista del presupuesto en vez de leer el
  // papel: el renglon de una proforma lo escribio el proveedor.
  assert.equal(copiaDelRubro("IMSTALACION DE ACOMETIDA ELECTRICA PROVISIONAL, TABLERO Y LUMINARIAS", rubro), true);
  // Con el mismo texto del rubro, aunque cambie puntuacion o mayusculas.
  assert.equal(copiaDelRubro("imstalacion de acometida electrica provisional tablero y luminarias.", rubro), true);
  // Pero un proveedor que describe el mismo trabajo con sus palabras esta
  // emparejando BIEN, y esos son los que mas valen: no se tocan.
  assert.equal(copiaDelRubro("Acometida provisional: tablero de 12 espacios y 4 luminarias LED", rubro), false);
  assert.equal(copiaDelRubro("Breaker 1P-16A", rubro), false);
});

test("un global no viene de a veintinueve", () => {
  assert.equal(globalMultiplicado({ cantidad: 29 }, rubro), true);
  assert.equal(globalMultiplicado({ cantidad: 1 }, rubro), false);
  // Un rubro medido en metros si puede traer mas cantidad: eso es un hallazgo
  // de verdad y no se toca.
  assert.equal(globalMultiplicado({ cantidad: 120 }, { unidad: "m2", cantidad: 95 }), false);
});

test("lo que no se sostiene vuelve SIN rubro, no con el rubro equivocado", () => {
  // Un renglon sin emparejar la aplicacion ya sabe mostrarlo, y al lado esta
  // el presupuesto para señalarle el suyo en dos clics: trabajo de un minuto.
  // Un emparejamiento inventado cuesta una orden mal cobrada y la confianza en
  // todo lo demas que dice la pantalla, que es lo caro.
  const r = limpiarEmparejamientos([
    { descripcion: "IMSTALACION DE ACOMETIDA ELECTRICA PROVISIONAL, TABLERO Y LUMINARIAS", cantidad: 3, rubro_id: 3 },
    { descripcion: "IMSTALACION DE ACOMETIDA ELECTRICA PROVISIONAL, TABLERO Y LUMINARIAS", cantidad: 29, rubro_id: 3 },
    { descripcion: "Breaker 1P-16A", cantidad: 20, rubro_id: 3 },
    { descripcion: "Punto de iluminacion EMT 1/2", cantidad: 65, rubro_id: null },
  ], [rubro]);
  assert.equal(r.items[0].rubro_id, null);
  assert.equal(r.items[1].rubro_id, null);
  // El breaker no repite el texto del rubro, pero un global de una unidad no
  // trae veinte: tambien queda sin rubro.
  assert.equal(r.items[2].rubro_id, null);
  assert.equal(r.sospechosos, 3);
  assert.match(r.porQue, /sin rubro/);
});

test("un emparejamiento que se sostiene no se toca", () => {
  const bueno = { id: 9, descripcion: "Punto de iluminacion con tuberia EMT", unidad: "U", cantidad: 65 };
  const r = limpiarEmparejamientos(
    [{ descripcion: "Punto de iluminacion con tuberia y accesorios EMT 1/2", cantidad: 70, rubro_id: 9 }], [bueno]);
  assert.equal(r.items[0].rubro_id, 9);
  assert.equal(r.sospechosos, 0);
  assert.equal(r.porQue, null);
});

test("la unidad dice que se esta comprando, y es la prueba mas barata", () => {
  // El alquiler mensual del tablero de obra —$115,56 POR MES— calzo con
  // "INSTALACION DE ACOMETIDA PROVISIONAL, TABLERO Y LUMINARIAS", un global de
  // $1.159,20, y la pantalla dedujo que el proveedor habia bajado el precio
  // mil dolares. La descripcion se parecia; la unidad no.
  const r = limpiarEmparejamientos([
    { descripcion: "Suministro de 1 tablero electrico industrial. Alquiler y transporte",
      cantidad: 1, unidad: "Mes", monto: 115.56, rubro_id: 3 },
  ], [rubro]);
  assert.equal(r.items[0].rubro_id, null);
  assert.match(r.motivos[0].porQue, /por Mes y el rubro est. contratado por glb/i);
});

test("unidades de la misma familia no molestan, y una rara no opina", () => {
  const porML = { id: 9, descripcion: "Alimentador 3x12 THHN", unidad: "ML", cantidad: 200 };
  const r = limpiarEmparejamientos(
    [{ descripcion: "Alimentador 3X12 THHN AWG para circuitos", cantidad: 200, unidad: "m", rubro_id: 9 }], [porML]);
  assert.equal(r.items[0].rubro_id, 9);
  // "jgo" no esta en ninguna familia: no es motivo para tirar el emparejamiento.
  const raro = limpiarEmparejamientos(
    [{ descripcion: "Juego de herrajes", cantidad: 2, unidad: "jgo", rubro_id: 9 }], [porML]);
  assert.equal(raro.items[0].rubro_id, 9);
});

test("el precio es la prueba que el texto no da: a cinco veces no es la misma pieza", async () => {
  const { precioNoSeParece } = await import("../src/modules/controlObra/desconfiarDeNova.js");
  // Rubro 108: 9 piezas a $8,91 sin IVA → total con IVA 92,22.
  const rubro = { cantidad: 9, total_base: 92.22, iva_pct: 15 };
  assert.match(precioNoSeParece({ cantidad: 2, monto: 90 }, rubro), /lo trae a \$45,00 y en el contrato está a \$8,91, sin IVA/);
  assert.equal(precioNoSeParece({ cantidad: 9, monto: 72.86 }, rubro), null);    // $8,10: el mismo renglón, más barato
  assert.equal(precioNoSeParece({ cantidad: 0, monto: 90 }, rubro), null);       // sin número no opina
});

test("otro renglón sobre el mismo rubro se dice, con el renglón que lo comparte", async () => {
  const { mismoRubroQueOtro } = await import("../src/modules/controlObra/desconfiarDeNova.js");
  const lineas = [
    { id: 1, obra_rubro_id: 106, texto_papel: "Punto de iluminación con tubería" },
    { id: 2, obra_rubro_id: 106, texto_papel: "Punto para Sensor de iluminación" },
    { id: 3, obra_rubro_id: 103, texto_papel: "Otro" },
  ];
  assert.match(mismoRubroQueOtro(lineas[0], lineas), /Punto para Sensor/);
  assert.equal(mismoRubroQueOtro(lineas[2], lineas), null);
  assert.equal(mismoRubroQueOtro({ obra_rubro_id: null }, lineas), null);
});

test("por qué un renglón no parece ese rubro: una sola frase, la misma en las dos pantallas", async () => {
  const { porQueNoEsEseRubro } = await import("../src/modules/controlObra/desconfiarDeNova.js");
  const luz = { id: 7, unidad: "u", cantidad: 9, total_base: 92.22, iva_pct: 15 };
  assert.match(porQueNoEsEseRubro({ cantidad: 9, unidad: "m", monto: 72 }, luz), /por m y el rubro está contratado por u/);
  assert.match(porQueNoEsEseRubro({ cantidad: 2, unidad: "u", monto: 90 }, luz), /lo trae a \$45,00 y en el contrato está a/);
  const bien = { cantidad: 9, unidad: "u", monto: 72.86 };
  assert.equal(porQueNoEsEseRubro(bien, luz), null);
  assert.match(porQueNoEsEseRubro(bien, luz, [{ obra_rubro_id: 7, texto_papel: "Otra luz" }]), /Otra luz/);
  assert.equal(porQueNoEsEseRubro(bien, null), null, "sin rubro no hay de qué dudar");
});
