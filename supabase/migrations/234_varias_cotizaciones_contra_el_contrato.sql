-- 234 · Diferencias contra el contrato: varias cotizaciones en la misma
-- comparación, cada una identificada.
--
-- Hernán, 16/12/2026: «En la comparativa con el presupuesto solo puedo subir
-- una cotización. Quiero poder subir más y que estén identificadas en la
-- comparación, para comparar contra el presupuesto varias cotizaciones de
-- distintos ítems y mismo capítulo».
--
-- La primera cotización sigue donde estaba (proveedor, archivo_path, items…).
-- Las que se agregan después van en `obra_analisis.papeles`, la misma columna
-- que ya usa la comparación entre cotizaciones (218), cada una con su número
-- (2, 3…), su proveedor, su archivo y lo que leyó NOVA. Cada diferencia dice de
-- cuál salió.
--
-- No cambia ningún dato existente: lo de antes queda como de la primera. Se
-- puede correr más de una vez.

alter table public.obra_analisis_lineas
  add column if not exists papel smallint;

comment on column public.obra_analisis_lineas.papel is
  'De qué cotización del análisis salió esta diferencia: vacío o 1 es la primera; 2, 3… las agregadas después, que están en obra_analisis.papeles con ese número.';
