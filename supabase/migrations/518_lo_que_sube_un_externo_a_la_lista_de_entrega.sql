-- 518 · Los permisos de subida de un externo en la lista de entrega (el punch list).
--
-- Por su enlace, un externo sube la foto de cómo quedó cada punto suyo
-- (api/_entregaDelExterno.js, migración 517). La foto no pasa por el servidor:
-- sube directo al depósito con un permiso de un solo uso, para una ruta que
-- elige el servidor. Cada permiso deja subir un archivo, se anote después en la
-- observación o no. Sin llevar la cuenta, quien tiene un enlace podría pedir
-- permisos sin fin y llenar el depósito sin que nadie lo vea.
--
-- `entrega_subidas`  un renglón por cada permiso que se dio: de qué enlace,
--                    para qué punto y a qué ruta. El servidor los cuenta antes
--                    de dar otro (por punto y por enlace, en un día). No guarda
--                    la foto ni dice si llegó a subir: eso lo dice
--                    `observacion_fotos`. La escribe y la lee solo el servidor.
--
-- No toca ninguna tabla existente. Se puede correr más de una vez.

create table if not exists public.entrega_subidas (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  acceso_id       bigint not null references public.documento_accesos(id) on delete cascade,
  observacion_id  bigint not null references public.obra_observaciones(id) on delete cascade,
  ruta            text not null check (length(trim(ruta)) > 0),
  created_at      timestamptz not null default now()
);
create index if not exists entrega_subidas_del_enlace on public.entrega_subidas (acceso_id, created_at desc);

-- ── Las reglas ───────────────────────────────────────────────────────────────

-- Sin ninguna regla de lectura: ni el equipo ni nadie de afuera la ve. Solo el
-- servidor, con su llave.
alter table public.entrega_subidas enable row level security;

-- Supabase le da todo a todos al crear una tabla: acá se saca y se deja solo
-- lo que va.
revoke all on public.entrega_subidas from public, anon, authenticated;
grant select, insert, update, delete on public.entrega_subidas to service_role;
revoke all on sequence public.entrega_subidas_id_seq from public, anon, authenticated;
grant usage, select on sequence public.entrega_subidas_id_seq to service_role;
