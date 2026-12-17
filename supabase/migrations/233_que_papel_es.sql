-- 233 · Qué papel es, en la orden de compra: cotización, factura, nota de venta o recibo.
--
-- Hernán, 16/12/2026: «Lo que dice "es la factura" es confuso. NOVA debe saber
-- que es una cotización y que es una factura o nota de venta».
--
-- Hasta hoy el papel tenía una sola marca, `es_factura` (212): sí o no. Quien
-- lo subía tenía que tocar «es la factura» para decirlo, y una nota de venta
-- quedaba como «factura». Ahora NOVA lee qué es al subirlo y queda dicho con
-- su nombre; quien lo ve lo corrige si NOVA se equivocó.
--
-- Una columna nueva en una tabla que ya existe. No se toca ninguna fila: los
-- papeles que ya están siguen con su `es_factura`, y se muestran como hasta hoy.

alter table public.compras_adjuntos
  add column if not exists papel_es text;

alter table public.compras_adjuntos
  drop constraint if exists compras_adjuntos_papel_es_check;
alter table public.compras_adjuntos
  add constraint compras_adjuntos_papel_es_check
  check (papel_es is null or papel_es in ('cotizacion', 'factura', 'nota_venta', 'recibo'));

comment on column public.compras_adjuntos.papel_es is
  'Qué es el papel: cotizacion, factura, nota_venta o recibo. Lo lee NOVA al subirlo y se corrige a mano. Null en los papeles de antes de la 233: ahí manda es_factura.';
