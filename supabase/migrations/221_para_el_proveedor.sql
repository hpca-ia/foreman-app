-- 221 · Lo que faltaba de los datos para el proveedor, en la orden de compra.
--
-- Hernán, 14/12/2026:
--   · sobre el documento que se le manda: «sí, lugar de entrega o despacho, a
--     dónde»;
--   · sobre la cuenta: «falta opción de escoger si es cuenta de ahorros o
--     corriente» y «falta escoger si es RUC o cédula, con su número».
--
-- Van con los demás datos del proveedor (220): se escriben en el mismo bloque
-- de la orden y se guardan juntos.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

alter table public.compras_transferencias
  add column if not exists entrega text,
  add column if not exists tipo_cuenta text,
  add column if not exists tipo_identificacion text;

alter table public.compras_transferencias drop constraint if exists compras_transferencias_tipo_cuenta;
alter table public.compras_transferencias add constraint compras_transferencias_tipo_cuenta
  check (tipo_cuenta is null or tipo_cuenta in ('ahorros', 'corriente'));

alter table public.compras_transferencias drop constraint if exists compras_transferencias_tipo_identificacion;
alter table public.compras_transferencias add constraint compras_transferencias_tipo_identificacion
  check (tipo_identificacion is null or tipo_identificacion in ('ruc', 'cedula'));

comment on column public.compras_transferencias.entrega is
  'A dónde se despacha y quién recibe. Sale en el expediente para el proveedor y en el correo de despacho.';
comment on column public.compras_transferencias.tipo_cuenta is 'ahorros | corriente';
comment on column public.compras_transferencias.tipo_identificacion is 'ruc | cedula: de quién es «identificacion», el titular de la cuenta.';
comment on table public.compras_transferencias is
  'Los datos para el proveedor de una orden de compra: a dónde entrega, con quién se habla y a qué cuenta se le transfiere. El correo es a donde FOREMAN manda la orden y el comprobante de cada pago.';
