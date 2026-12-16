-- 228 · La fecha dudosa de un documento, revisada.
--
-- Hernán, 15/12/2026: «¿el llenado de fechas debería ser por mes, no por
-- número? Pon eso en Alertas para arreglo». En Ecuador el papel pone primero
-- el día: 01/12/2026 es el 1 de diciembre. Leído al revés queda el 12 de
-- enero, y al cerrar una planilla por fechas ese gasto se quedaba en el
-- período equivocado.
--
-- En Alertas, la TR cuya fecha está lejos de cuando se cargó el papel —y que
-- con el día y el mes al revés, o con otro año, cae justo— dice «Fecha
-- dudosa». Con un toque se corrige; si la fecha está bien, otro toque lo dice
-- y no vuelve a avisar. Eso queda acá: quién la revisó y cuándo.
--
-- Solo agrega dos columnas. No toca ninguna fila. Se puede correr más de una vez.

alter table public.obra_facturas
  add column if not exists fecha_revisada_at timestamptz,
  add column if not exists fecha_revisada_por text;

comment on column public.obra_facturas.fecha_revisada_at is
  'Cuándo alguien corrigió la fecha dudosa del documento, o dijo que estaba bien: desde ahí no vuelve a avisar (migración 228).';
comment on column public.obra_facturas.fecha_revisada_por is
  'Quién corrigió la fecha dudosa, o dijo que estaba bien (migración 228).';
