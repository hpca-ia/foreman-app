-- DESHACER la 242 · Anticipos entregados y anexos de la planilla.
--
-- BORRA la lista de anticipos entregados de cada contrato, las notas de los
-- anexos y los anexos tomados del control (el papel sigue en el control: acá
-- solo se borra el enlace). No se corre con `npm run migrar`: está fuera de la
-- carpeta de migraciones a propósito. Se pega a mano en el editor de SQL de
-- Supabase, y solo si Hernán lo pide.
--
-- Después hay que:
--   1. volver a pegar ENTERA la 237 (se puede correr dos veces): deja como
--      estaban las cuentas, la planilla, el contrato, el resumen, enviar,
--      pagar, los avisos y el pago único del anticipo;
--   2. sacar la 242 de foreman_migraciones.
--
-- OJO: las planillas vuelven a restar el % del contrato contra el pago único
-- del anticipo (liq_contratos.anticipo_pagado, que queda con la suma de la
-- lista). Un contrato que descontaba «todo en la planilla que sigue» deja de
-- restar sus anticipos: sus planillas cambian de total.

begin;

-- Los anexos tomados del control: se borra el enlace, no el papel. Con la
-- pantalla de antes, quitar uno de estos anexos borraría el papel del control.
select set_config('liq.funcion', 'si', true);
delete from public.liq_archivos where factura_id is not null;
select set_config('liq.funcion', '', true);

drop trigger if exists liq_archivos_del_control on public.liq_archivos;
drop function if exists public.liq_archivo_del_control();

drop function if exists public.liq_anticipo_al_dia(bigint);
drop function if exists public.liq_anticipo_quitar(bigint, boolean);
drop function if exists public.liq_anticipo_guardar(bigint, jsonb);
drop function if exists public.liq_anticipo_a_mano(bigint);
drop function if exists public.liq_anticipos_traer(bigint);
drop function if exists public.liq_anticipo_tomar(bigint, text[], boolean);
drop function if exists public.liq_anticipo_para_tocar(bigint);
drop function if exists public.liq_anticipos_al_contrato(bigint);
drop function if exists public.liq_pagos_del_contratista(bigint, text);
drop function if exists public.liq_pagos_con_estado(bigint);
drop function if exists public.liq_pagos_del_proyecto(bigint);
drop function if exists public.liq_anticipo_aviso(public.liq_anticipos);
drop function if exists public.liq_archivo_json(public.liq_archivos);
drop function if exists public.liq_mismo_ruc(text, text);
drop function if exists public.liq_nombre_limpio(text);

drop table if exists public.liq_anticipos;

alter table public.liq_archivos drop column if exists nota;
alter table public.liq_archivos drop column if exists factura_id;
alter table public.liq_archivos drop column if exists tr;

commit;

-- Ahora, la 237 entera.
