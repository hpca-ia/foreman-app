-- 514 · Observaciones sin pin, y más formas para el mark-up.
--
-- Hernán, 10/12/2026, al probar la entrega 1 de Observaciones:
-- «Las observaciones escritas no necesariamente son referentes a un pin. Pueden
-- ser referentes a algo general como limpieza, estas se anotan en la parte de
-- texto.» Y del mark-up: «quiero poder hacer líneas rectas, borrar con borrador
-- y editar sus formas, cuadros de texto aparte del texto normal».
--
-- 1. LA OBSERVACIÓN GENERAL: una marca de tipo 'general', de una observación de
--    obra, en la revisión de un documento, SIN LUGAR (x e y vacíos). Está en la
--    lista del plano con su número y pasa a la revisión siguiente como las
--    demás; en el plano no se dibuja. Después se le puede poner un pin.
-- 2. DOS FORMAS MÁS: 'linea' (una recta) y 'cuadro' (un cuadro de texto). El
--    texto de una marca llega a 2.000 letras, y una marca de texto dice algo.
--
-- Mover una forma, cambiarle el tamaño, el color o el texto ya lo dejaban las
-- reglas de la 512: quien ve el documento, y solo en la revisión abierta.
-- No toca ninguna tabla de ADMIN. No borra nada. Se puede correr más de una vez.

-- ── 1. Una marca sin lugar: la observación general ───────────────────────────

alter table public.observacion_marcas alter column x drop not null;
alter table public.observacion_marcas alter column y drop not null;

alter table public.observacion_marcas drop constraint if exists observacion_marcas_tipo;
alter table public.observacion_marcas add constraint observacion_marcas_tipo
  check (tipo in ('pin', 'general', 'lapiz', 'linea', 'nube', 'flecha', 'rect', 'texto', 'cuadro'));

-- Solo la general no tiene lugar; todas las demás lo tienen.
alter table public.observacion_marcas drop constraint if exists observacion_marcas_lugar;
alter table public.observacion_marcas add constraint observacion_marcas_lugar check (
  case when tipo = 'general' then x is null and y is null
       else x is not null and y is not null end);

-- La de la 512, con la general: ni el pin ni la general llevan trazo.
alter table public.observacion_marcas drop constraint if exists observacion_marcas_trazo;
alter table public.observacion_marcas add constraint observacion_marcas_trazo check (
  case when tipo in ('pin', 'general') then true
       when jsonb_typeof(trazo) = 'array' then jsonb_array_length(trazo) between 1 and 2000
       else false end);

-- La de la 513, con la general: en el plano, el pin y la general son de una
-- observación y un dibujo es de un cambio; sobre una foto se dibuja para su
-- observación, y ahí no hay pines ni generales.
alter table public.observacion_marcas drop constraint if exists observacion_marcas_de_quien;
alter table public.observacion_marcas add constraint observacion_marcas_de_quien check (
  case when foto_id is not null then observacion_id is not null and cambio_id is null and tipo not in ('pin', 'general')
       when tipo in ('pin', 'general') then observacion_id is not null and cambio_id is null
       else cambio_id is not null and observacion_id is null end);

-- Una observación está una sola vez como general en cada revisión.
create unique index if not exists observacion_marcas_una_general
  on public.observacion_marcas (ronda_id, observacion_id) where tipo = 'general' and borrada_at is null;

-- ── 2. El texto de una marca ─────────────────────────────────────────────────

alter table public.observacion_marcas drop constraint if exists observacion_marcas_texto;
alter table public.observacion_marcas add constraint observacion_marcas_texto
  check (texto is null or length(texto) <= 2000);

-- Un texto o un cuadro de texto vacío no es una marca.
alter table public.observacion_marcas drop constraint if exists observacion_marcas_dice_algo;
alter table public.observacion_marcas add constraint observacion_marcas_dice_algo check (
  case when tipo in ('texto', 'cuadro') then length(btrim(coalesce(texto, ''))) > 0 else true end);
