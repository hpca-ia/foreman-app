-- 214 · Rubros del presupuesto que se pagan en efectivo.
--
-- Hernán, 9/12/2026: el presupuesto va a tener «los que no tienen IVA y se
-- pagan en efectivo y los que sí tienen IVA y se pagan mediante factura»; se
-- escoge «entre capítulos un porcentaje del capítulo» y, además, «sí se
-- necesita marcar o bien todo el capítulo o también rubros sueltos».
--
-- El porcentaje de cada capítulo va en la lista que ya guarda el presupuesto
-- (presupuestos.capitulos[].efectivo_pct): esa columna es jsonb y no hace
-- falta tocarla. Lo que faltaba es dónde decir que UN rubro va entero en
-- efectivo: esta marca.
--
-- Un rubro marcado no lleva IVA, y el porcentaje de su capítulo se aplica
-- sobre los demás. La cuenta está en src/modules/presupuestos/efectivoYFactura.js.
--
-- Todos los rubros de hoy quedan sin marcar: ningún presupuesto cambia al
-- correr esto. Se puede correr más de una vez.

alter table presupuesto_items add column if not exists en_efectivo boolean not null default false;

comment on column presupuesto_items.en_efectivo is
  'El rubro se paga entero en efectivo, sin IVA. El porcentaje en efectivo de su capítulo (presupuestos.capitulos[].efectivo_pct) se aplica sobre los rubros que no tienen esta marca.';
