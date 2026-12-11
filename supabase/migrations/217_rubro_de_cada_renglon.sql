-- 217 · A qué rubro va cada renglón de la cotización.
--
-- Hernán, 11/12/2026: «No puedo cargar la proforma a distintos rubros o
-- capítulos del control… Hay veces que la proforma está itemizada y la factura
-- generalizada, entonces el camino de la asignación puede iniciar desde la
-- proforma, no en la factura necesariamente».
--
-- Cada renglón de la cotización (208) dice a dónde va en el control, igual
-- que una asignación (obra_asignaciones): a un rubro, a una agrupación o a un
-- capítulo entero, que se reparte entre sus rubros por lo que pesa cada uno.
-- Va uno solo de los tres; vacíos los tres, el renglón no dice nada y va al
-- destino de la orden, como siempre.
--
-- Con esto el reparto se hace una vez, sobre la cotización, y lo usan el
-- anticipo que entra al control y la factura que llega después, aunque llegue
-- en un solo renglón.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

alter table public.compras_items
  add column if not exists obra_rubro_id     bigint references public.obra_rubros(id) on delete set null,
  add column if not exists obra_actividad_id bigint references public.obra_actividades(id) on delete set null,
  add column if not exists capitulo          text;

comment on column public.compras_items.obra_rubro_id is
  'El rubro del control al que va este renglón (o vacío). Uno solo entre obra_rubro_id, obra_actividad_id y capitulo.';
comment on column public.compras_items.obra_actividad_id is
  'La agrupación del control a la que va este renglón, repartido entre sus rubros (o vacío).';
comment on column public.compras_items.capitulo is
  'El capítulo entero al que va este renglón, repartido entre sus rubros por lo que pesa cada uno (o vacío).';
