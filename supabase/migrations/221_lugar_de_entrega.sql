-- 221 · El lugar de entrega, en la orden de compra.
--
-- Hernán, 14/12/2026, sobre el documento que se le manda al proveedor: «sí,
-- lugar de entrega o despacho, a dónde».
--
-- Va con los demás datos para el proveedor (220): se escriben en el mismo
-- bloque de la orden y se guardan juntos.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

alter table public.compras_transferencias
  add column if not exists entrega text;

comment on column public.compras_transferencias.entrega is
  'A dónde se despacha y quién recibe. Sale en el expediente para el proveedor y en el correo de despacho.';
comment on table public.compras_transferencias is
  'Los datos para el proveedor de una orden de compra: a dónde entrega, con quién se habla y a qué cuenta se le transfiere. El correo es a donde FOREMAN manda la orden y el comprobante de cada pago.';
