-- 246 · EL ALCANCE DE UNA ORDEN DE COMPRA
--
-- Hernán, 29/12/2026: «en una orden de compra, que se puso un valor sin
-- cotización ni factura, se hizo el pago. Quiero modificar el valor para hacer
-- un alcance y posterior a eso subir la factura».
--
-- Una orden pagada no se edita. Para darle más plata antes de la factura estaba
-- «Otro anticipo», pero ese botón no aparece en la orden que se pagó entera: no
-- quedaba nada de la compra por anticipar. El ALCANCE le suma plata a la orden:
-- lleva su visto, como cualquier otro pago que aparece después del primero, y
-- con el visto la orden pasa a valer lo inicial más el alcance.
--
-- Se guarda donde ya están los otros pagos que piden un visto después del
-- visto (migración 212): es un tipo más, al lado de «anticipo» y «diferencia».
-- No lleva número, igual que la diferencia: la regla del número ya lo permite.
--
-- Esta migración no cambia ninguna fila.

alter table public.compras_anticipos drop constraint if exists compras_anticipos_tipo;
alter table public.compras_anticipos add constraint compras_anticipos_tipo
  check (tipo in ('anticipo', 'diferencia', 'alcance'));

comment on column public.compras_anticipos.tipo is
  'anticipo: otro anticipo de la compra · diferencia: la factura llegó por más de lo aprobado · alcance: se le suma plata a una orden ya pagada y todavía sin factura (246)';
