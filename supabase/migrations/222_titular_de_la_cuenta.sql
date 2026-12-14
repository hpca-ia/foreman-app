-- 222 · El nombre del titular de la cuenta, aparte de su RUC o su cédula.
--
-- Hernán, 14/12/2026: «falta el campo para poner el número de cédula o RUC» y
-- «¿contacto sería el teléfono?». El casillero decía «Titular» y pedía un
-- número: se escribía el nombre, y el número se quedaba sin lugar. Para
-- transferir, el banco pide los dos.
--
-- «identificacion» sigue siendo el número, y «contacto» pasa a ser el teléfono.
-- Un nombre que haya quedado en «identificacion» no se toca acá: la pantalla lo
-- muestra como titular y lo guarda en su lugar la próxima vez que se edite.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

alter table public.compras_transferencias
  add column if not exists titular text;

comment on column public.compras_transferencias.titular is 'La persona o la empresa a nombre de quien está la cuenta.';
comment on column public.compras_transferencias.identificacion is 'El número de RUC o de cédula del titular (cuál es, en tipo_identificacion).';
comment on column public.compras_transferencias.contacto is 'El teléfono del proveedor, para WhatsApp.';
