-- 218 · Diferencias: dos o tres cotizaciones lado a lado, elegir de cada una
-- y mandar lo elegido a Órdenes de compra.
--
-- Hernán, 11/12/2026: «Puedo comparar las dos… o tres, escoger ítems de cada
-- una y enviar eso a orden de compra a que se gestione». «Se generarían más
-- de una orden de compra si se escogen ítems de distintos proveedores»: sí,
-- una por proveedor.
--
-- Un análisis de Diferencias en modo «proformas» guarda sus papeles en una
-- sola columna, cada uno con lo que leyó NOVA y en qué fila de la comparación
-- cae cada renglón, y lo elegido: qué fila se le compra a quién. La orden de
-- compra que salió de cada papel queda anotada en el mismo papel.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

alter table public.obra_analisis
  add column if not exists papeles  jsonb,
  add column if not exists elegidos jsonb;

comment on column public.obra_analisis.papeles is
  'Modo proformas: las cotizaciones comparadas (hasta tres), cada una con su proveedor, sus renglones leídos con la fila de la comparación en la que cae cada uno, el pie de su papel, su archivo y, si ya se mandó, la orden de compra que salió de ella.';
comment on column public.obra_analisis.elegidos is
  'Modo proformas: qué fila de la comparación se le compra a qué cotización ({ fila: id del papel }).';
