-- 240 · EL ✓ DE «REVISADA» EN CADA DOCUMENTO DEL CONTROL
--
-- Hernán, 26/12/2026, revisando las TR una por una: «Las TR ya revisadas poner
-- un check que ya está así, no volver a revisar, a menos que se reingrese a la
-- misma». Y si después alguien le cambia algo —lo asignado, los renglones o el
-- total—, el ✓ «se va solo».
--
-- Al marcarla se guarda quién, cuándo y una huella de cómo estaba (el total, lo
-- asignado y cada renglón con su destino). La pantalla compara esa huella con
-- cómo está hoy: si no es la misma, el ✓ ya no vale. Nada se borra solo.
--
-- No cambia ningún dato que ya exista. Se puede correr más de una vez.

alter table public.obra_facturas add column if not exists revisada_at timestamptz;
alter table public.obra_facturas add column if not exists revisada_por text;
alter table public.obra_facturas add column if not exists revisada_huella text;

comment on column public.obra_facturas.revisada_at is
  'Cuándo se marcó «Revisada, está bien así» en «Revisar la TR». Vale mientras revisada_huella sea la de hoy.';
comment on column public.obra_facturas.revisada_por is 'Quién la marcó como revisada.';
comment on column public.obra_facturas.revisada_huella is
  'Cómo estaba al marcarla: total, lo asignado y cada renglón con su destino (lib/repartoDeLaTR.js, huellaDeRevision).';
