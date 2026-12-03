-- 210 · El bloc de notas de cada persona: una hoja general y una por proyecto.
--
-- Hernán, 3/12/2026: «También quiero un block de notas»; y a qué notas:
-- «hay veces que se toma notas por proyecto, otras generales».
--
-- SON PRIVADAS. Cada persona lee y escribe solo las suyas, y eso lo cuida la
-- base, no la pantalla: la regla compara al dueño de la nota con quien
-- pregunta según su sesión (public.usuario_foreman(), de la migración 022: el
-- número lo pone el servidor al entrar con el PIN y nadie lo escribe desde la
-- app). Sin sesión no se lee nada.
--
-- Una fila por persona y por hoja. La hoja 0 es la general; cualquier otro
-- número es el proyecto (leads.id). El proyecto va SIN llave foránea a
-- propósito: una nota privada no puede impedir que se borre un proyecto —quien
-- lo borra ni sabe que existe—, y borrarla en cascada sería perderle a alguien
-- lo que escribió sin avisarle. Si el proyecto desaparece, la nota queda.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.notas_personales (
  usuario_id  bigint      not null default public.usuario_foreman() references public.usuarios(id) on delete cascade,
  lead_id     bigint      not null default 0,
  texto       text        not null default '',
  updated_at  timestamptz not null default now(),
  primary key (usuario_id, lead_id),
  -- Un bloc, no un archivo: el tope evita que un pegado enorme por error
  -- quede guardado y viaje en cada apertura.
  constraint notas_personales_tope check (char_length(texto) <= 100000)
);

alter table public.notas_personales enable row level security;
do $$ begin
  create policy "cada quien las suyas" on public.notas_personales for all to authenticated
    using (usuario_id = public.usuario_foreman())
    with check (usuario_id = public.usuario_foreman());
exception when duplicate_object then null; end $$;

comment on table public.notas_personales is
  'El bloc de notas de cada persona. Privadas: cada quien lee y escribe solo las suyas. lead_id 0 es la hoja general; otro número, la del proyecto.';
