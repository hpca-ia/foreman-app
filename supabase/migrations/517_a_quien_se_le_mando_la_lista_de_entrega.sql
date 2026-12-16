-- 517 · A quién se le mandó la lista de entrega (el punch list).
--
-- Hernán, 16/12/2026: «El punch list llega a todos los responsables mediante
-- un link, así todos tienen la misma info hecha en el recorrido?». Y eligió la
-- «A»: cada responsable ve la lista entera, con lo suyo arriba.
--
-- EL ENLACE ES EL QUE YA TIENE EL EXTERNO (`documento_accesos`, migración 503):
-- por ahí ve sus documentos y, desde ahora, las listas de entrega donde figura.
-- No hay una tabla que diga de quién es cada punto: es del externo que se llama
-- como quedó escrito en la observación («O un contratista, por su nombre»), o
-- cuya empresa se llama así. El externo no toca ninguna tabla: todo lo que ve y
-- escribe pasa por el servidor (api/_entregaDelExterno.js), que comprueba su
-- enlace en cada pedido. Por eso acá no hay ninguna regla para `anon`.
--
-- `entrega_avisos`  cada vez que FOREMAN le mandó la lista por correo a alguien
--                   —del equipo o un externo—: a quién, a qué correo, cuántos
--                   puntos tenía a cargo ese día y quién la mandó. Es la
--                   constancia de que se le mandó. La escribe el servidor
--                   (api/_avisoDeEntrega.js); el equipo solo la lee. No se
--                   corrige ni se borra.
--
-- No toca ninguna tabla existente. Se puede correr más de una vez.

create table if not exists public.entrega_avisos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id         bigint not null references public.leads(id) on delete cascade,
  recorrida_id    bigint not null references public.obra_recorridas(id) on delete cascade,
  -- A quién: alguien del equipo (`usuario_id`) o un externo con enlace
  -- (`acceso_id`). Si después se borra el enlace, queda el nombre.
  usuario_id      bigint,
  acceso_id       bigint references public.documento_accesos(id) on delete set null,
  para_nombre     text not null check (length(trim(para_nombre)) > 0),
  para_email      text not null check (length(trim(para_email)) > 0),
  -- Cuántos puntos tenía a cargo ese día, y cuántos le faltaban.
  puntos          integer not null default 0 check (puntos >= 0),
  faltaban        integer not null default 0 check (faltaban >= 0),
  enviado_por     bigint,
  enviado_nombre  text,
  created_at      timestamptz not null default now()
);
create index if not exists entrega_avisos_de_la_lista on public.entrega_avisos (recorrida_id, created_at desc);

-- ── Las reglas ───────────────────────────────────────────────────────────────

-- Los avisos los anota el servidor; el equipo solo los lee.
alter table public.entrega_avisos enable row level security;
drop policy if exists "equipo foreman lee" on public.entrega_avisos;
create policy "equipo foreman lee" on public.entrega_avisos for select to authenticated using (true);

-- Supabase le da todo a todos al crear una tabla: acá se saca y se deja solo
-- lo que va.
revoke all on public.entrega_avisos from public, anon, authenticated;
grant select on public.entrega_avisos to authenticated;
grant select, insert, update, delete on public.entrega_avisos to service_role;
revoke all on sequence public.entrega_avisos_id_seq from public, anon, authenticated;
grant usage, select on sequence public.entrega_avisos_id_seq to service_role;
