-- 245 · DE QUÉ COTIZACIÓN VINO CADA RENGLÓN DEL CONTRATO
--
-- 29/12/2026. Hernán: «en liquidaciones los ítems de las cotizaciones deben
-- llenarse como parte del contrato». La cotización aprobada en la orden de
-- compra del contratista es lo contratado: sus renglones pasan a ser los
-- renglones del contrato de Liquidaciones.
--
-- Para no traer dos veces la misma cotización hay que saber de cuál vino cada
-- renglón. Se guarda el papel (compras_adjuntos) y no el renglón leído
-- (compras_items): «Leer de nuevo» reemplaza los renglones leídos y les cambia
-- el id; el papel es el mismo.
--
-- Es una columna opcional. Un renglón escrito a mano o leído de la oferta
-- subida al contrato la deja vacía, y todo lo demás sigue igual: liq_contrato
-- y liq_planilla no cambian. Si el papel se borra de su orden, el renglón del
-- contrato queda como está, sin el dato.
--
-- Se puede correr más de una vez.

alter table public.liq_contrato_rubros
  add column if not exists cotizacion_adjunto_id bigint references public.compras_adjuntos(id) on delete set null;

comment on column public.liq_contrato_rubros.cotizacion_adjunto_id is
  'La cotización de una orden de compra (compras_adjuntos) de la que se trajo este renglón. Vacío: se escribió a mano o se leyó de la oferta del contrato.';

create index if not exists liq_contrato_rubros_cotizacion
  on public.liq_contrato_rubros (cotizacion_adjunto_id) where cotizacion_adjunto_id is not null;
