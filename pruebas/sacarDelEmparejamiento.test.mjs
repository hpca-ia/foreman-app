import test from "node:test";
import assert from "node:assert/strict";
import { fueraDelEmparejamiento, recalcularContra, decisionesPara, comoVa } from "../src/modules/controlObra/cuentaDiferencias.js";
import { partidasParaOrden } from "../src/modules/controlObra/extraParaCobrar.js";

// Hernán, 13/12/2026: «emparejás rubros y puede que no estén bien, por lo que
// quiero poder sacar del emparejamiento y que vayan por sí solos a la orden de
// cambio».
//
// Datos inventados. El contrato tiene 4 luminarias de riel; la cotización trae
// 10 «perfiles de aluminio para cinta LED» a $30 y NOVA los emparejó con ese
// rubro. Guardado, el renglón dice «6 u de más» por $180. Si el rubro no era,
// lo que vale es el papel entero: 10 perfiles por $300.

const emparejada = {
  id: 7, obra_rubro_id: 41, rubros: null, hallazgo: "mas_cantidad",
  descripcion: "Luminaria de riel — 6 u de más", unidad: "u", cantidad: 6, monto: 180,
  texto_papel: "Perfil de aluminio para cinta LED", unidad_papel: "m", cantidad_papel: 10, monto_papel: 300,
  decision: "pendiente",
};

test("fuera del emparejamiento vuelve a ser el renglón del papel, entero y sin rubro", () => {
  assert.deepEqual(fueraDelEmparejamiento(emparejada), {
    obra_rubro_id: null, rubros: null, hallazgo: "nuevo",
    descripcion: "Perfil de aluminio para cinta LED", unidad: "m", cantidad: 10, monto: 300,
  });
});

test("es la misma cuenta que quitarle el rubro: cantidad y monto del papel", () => {
  const re = recalcularContra(emparejada, null);
  const fuera = fueraDelEmparejamiento(emparejada);
  assert.equal(fuera.hallazgo, re.hallazgo);
  assert.equal(fuera.cantidad, re.cantidad);
  assert.equal(fuera.monto, re.monto);
});

test("vale para todas las clases de diferencia: de menos, de precio y contra varios rubros", () => {
  const deMenos = { ...emparejada, hallazgo: "menos_cantidad", descripcion: "Luminaria de riel — 2 u de menos", cantidad: 2, monto: 60,
    cantidad_papel: 2, monto_papel: 60 };
  assert.deepEqual(fueraDelEmparejamiento(deMenos), {
    obra_rubro_id: null, rubros: null, hallazgo: "nuevo",
    descripcion: "Perfil de aluminio para cinta LED", unidad: "m", cantidad: 2, monto: 60,
  });
  // De precio: el monto guardado es cuánto subió ($40), no lo que cuesta ($300).
  const dePrecio = { ...emparejada, hallazgo: "subio_precio", descripcion: "Luminaria de riel — subió de precio", cantidad: 10, monto: 40 };
  assert.equal(fueraDelEmparejamiento(dePrecio).monto, 300);
  // Contra varios rubros: el monto guardado es la diferencia con lo que suman.
  const contraVarios = { ...emparejada, obra_rubro_id: 41, rubros: [41, 42], hallazgo: "subio_precio",
    descripcion: "1.1 Riel + 1.2 Driver — cuesta más que lo que suman", unidad: "glb", cantidad: 1, monto: 25 };
  const f = fueraDelEmparejamiento(contraVarios);
  assert.equal(f.rubros, null);
  assert.equal(f.unidad, "m");
  assert.equal(f.cantidad, 10);
  assert.equal(f.monto, 300);
});

test("sin lo que dice el papel no se inventa: no hay de dónde sacar el número", () => {
  // Un análisis viejo, de antes de que se guardara el renglón del papel.
  const vieja = { ...emparejada, texto_papel: null, unidad_papel: null, cantidad_papel: null, monto_papel: null };
  assert.equal(fueraDelEmparejamiento(vieja), null);
  assert.equal(fueraDelEmparejamiento({ ...emparejada, monto_papel: null }), null);
  assert.equal(fueraDelEmparejamiento({ ...emparejada, texto_papel: "  " }), null);
  assert.equal(fueraDelEmparejamiento(null), null);
});

test("el que no tiene rubro ya está fuera: no hay nada que sacar", () => {
  assert.equal(fueraDelEmparejamiento({ ...emparejada, obra_rubro_id: null, hallazgo: "nuevo" }), null);
  assert.equal(fueraDelEmparejamiento({ ...emparejada, obra_rubro_id: null, rubros: [] }), null);
});

test("si el papel no dice cantidad ni unidad, va por una y con la unidad que tenía", () => {
  const f = fueraDelEmparejamiento({ ...emparejada, cantidad_papel: null, unidad_papel: "" });
  assert.equal(f.cantidad, 1);
  assert.equal(f.unidad, "u");
  assert.equal(f.monto, 300);
});

test("fuera del emparejamiento se le puede cobrar al cliente, y va sola a la orden de cambio", () => {
  const fuera = { ...emparejada, ...fueraDelEmparejamiento(emparejada), decision: "cobrar" };
  assert.ok(decisionesPara(fuera.hallazgo).includes("cobrar"));
  // En el titular cuenta lo que cotiza el papel, no la diferencia de antes.
  const va = comoVa([fuera]);
  assert.equal(va.aCobrar, 1);
  assert.equal(va.monto, 300);
  // Y en la orden es una partida nueva, sin rubro, con su texto: costo más el 20 %.
  const [partida] = partidasParaOrden({ todo: [{
    descripcion: fuera.descripcion, unidad: fuera.unidad, cantidad: fuera.cantidad,
    costo: fuera.monto, costoUnitario: fuera.monto / fuera.cantidad, precioUnitario: null,
    rubro_id: null, hallazgo: fuera.hallazgo, rubro_codigo: "",
  }], menos: [] }, 20);
  assert.equal(partida.descripcion, "Perfil de aluminio para cinta LED");
  assert.equal(partida.unidad, "m");
  assert.equal(partida.cantidad, 10);
  assert.equal(partida.costo_unitario, 30);
  assert.equal(partida.precio_unitario, 36);
  assert.equal(partida.obra_rubro_id, "");
  assert.equal(partida.tipo, "aumenta");
});
