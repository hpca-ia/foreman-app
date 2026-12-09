-- 500 · Las organizaciones y las disciplinas: lo primero del CDE.
--
-- Hernán, 1/12/2026: FOREMAN suma el CDE —el entorno común de datos de la
-- gestión técnica de obra— y pidió que lo nuevo nazca preparado para venderse
-- a otras oficinas: «las tablas nuevas del CDE nacen ya con organizacion_id».
--
-- LAS MIGRACIONES DEL CDE VAN DE LA 500 EN ADELANTE, para no chocar con las de
-- ADMIN, que siguen su cuenta (207, 208…). En la base de pruebas se corren con
-- `npm run cde-en-pruebas`, después de cada refresco.
--
-- `organizaciones` — la oficina. Hoy hay una sola fila, la de esta empresa, y
--   todo lo del CDE cuelga de ella. Guarda lo que se decide por oficina:
--     · `tope_archivo_mb` — cuánto puede pesar un archivo. Nace en 50, que es
--       lo que deja pasar el plan de Supabase de la base de pruebas; se sube
--       cuando se sepa el plan de producción.
--     · `cupo_bytes`      — el espacio total que puede ocupar. Vacío es sin
--       tope. Todavía no se controla: se usa en la entrega 1b.
--     · `revisiones`      — cómo se numeran las revisiones de un documento.
--       Lo que definió Hernán: letras mientras está en revisión (A, B, C) y
--       números desde que se emite para construcción (0, 1, 2).
--
-- `organizacion_actual()` — de qué organización es lo que se está guardando.
--   Hoy devuelve la única que hay. El día que haya varias, leerá la de la
--   sesión; las tablas no cambian, porque la usan como valor por defecto.
--
-- `documento_disciplinas` — ARQ, EST, HID… La lista es de cada oficina y se
--   puede editar; nace con las de uso común en Ecuador.
--
-- LAS REGLAS DE ACCESO son las mismas del resto de FOREMAN («equipo foreman»:
-- entra cualquiera que tenga sesión). Que eso alcance o no para usuarios de
-- afuera es un pendiente de ADMIN (docs/cde-diagnostico.md, punto 10): acá no
-- se cambia, por decisión de Hernán.
--
-- No toca ninguna tabla existente. Se puede correr más de una vez.

create table if not exists public.organizaciones (
  id              bigserial primary key,
  nombre          text not null,
  tope_archivo_mb integer not null default 50 check (tope_archivo_mb > 0),
  cupo_bytes      bigint check (cupo_bytes is null or cupo_bytes > 0),
  revisiones      jsonb not null default '{"revision": "letras", "construccion": "numeros"}'::jsonb,
  created_at      timestamptz not null default now()
);

-- La oficina de hoy, con el nombre que tiene en Ajustes.
insert into public.organizaciones (nombre)
select coalesce(nullif(trim((select valor ->> 'nombre' from public.ajustes_oficina where clave = 'empresa')), ''), 'Mi oficina')
 where not exists (select 1 from public.organizaciones);

create or replace function public.organizacion_actual() returns bigint
language sql stable
set search_path = public
as $$ select min(id) from public.organizaciones $$;

create table if not exists public.documento_disciplinas (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  codigo          text not null check (codigo = upper(codigo) and codigo ~ '^[A-Z0-9]{2,6}$'),
  nombre          text not null,
  orden           integer not null default 0,
  activa          boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (organizacion_id, codigo)
);

insert into public.documento_disciplinas (codigo, nombre, orden)
select d.codigo, d.nombre, d.orden
  from (values
    ('ARQ', 'Arquitectura', 10),
    ('EST', 'Estructura', 20),
    ('HID', 'Hidrosanitario', 30),
    ('ELE', 'Eléctrico', 40),
    ('ELC', 'Electrónico, voz y datos', 50),
    ('MEC', 'Mecánico y climatización', 60),
    ('INC', 'Contra incendios', 70),
    ('INT', 'Interiores', 80),
    ('PAI', 'Paisajismo', 90),
    ('TOP', 'Topografía y suelos', 100),
    ('GEN', 'General', 110)
  ) as d(codigo, nombre, orden)
 where not exists (select 1 from public.documento_disciplinas);

alter table public.organizaciones enable row level security;
drop policy if exists "equipo foreman" on public.organizaciones;
create policy "equipo foreman" on public.organizaciones for all to authenticated using (true) with check (true);

alter table public.documento_disciplinas enable row level security;
drop policy if exists "equipo foreman" on public.documento_disciplinas;
create policy "equipo foreman" on public.documento_disciplinas for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.organizaciones, public.documento_disciplinas to authenticated, service_role;
grant usage, select on sequence public.organizaciones_id_seq, public.documento_disciplinas_id_seq to authenticated, service_role;
grant execute on function public.organizacion_actual() to authenticated, service_role;

comment on table public.organizaciones is
  'La oficina dueña de los datos del CDE. Hoy una sola fila; es la base de multiempresa.';
comment on column public.organizaciones.revisiones is
  'Cómo se numeran las revisiones: { revision: letras|numeros, construccion: letras|numeros }.';
comment on table public.documento_disciplinas is
  'Las disciplinas con que se clasifican los documentos (ARQ, EST…), por organización.';
