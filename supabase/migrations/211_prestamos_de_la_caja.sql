-- 211 · Los préstamos en la caja del proyecto.
--
-- Hernán, 4/12/2026: «a veces hay proyectos que se prestan dinero, es decir es
-- un egreso y una cuenta por pagar del otro a otro proyecto... o a algún socio
-- de la empresa o el mismo director». Que la caja muestre la entrada, la
-- salida y lo que falta devolver. Sus definiciones, el mismo día:
--   · el socio o el director se escribe a mano (no son usuarios de FOREMAN);
--   · lo que el proyecto debe se resta de lo libre para comprometer;
--   · el interés «depende el caso»: va solo cuando se acordó, como un monto.
--
-- UN PRÉSTAMO ENTRE DOS PROYECTOS SE ANOTA UNA SOLA VEZ. Es una fila con el
-- proyecto que presta y el que recibe, y aparece en las dos cajas: salida en
-- una, entrada en la otra. Anotado dos veces —un traspaso acá, un aporte
-- allá— las dos cajas pueden decir cosas distintas, y ninguna dice que hay una
-- deuda. Con una persona, uno de los dos lados queda vacío y va su nombre.
--
-- Las devoluciones van contra el préstamo, de a partes si hace falta. Lo que
-- falta es lo prestado más el interés acordado, menos lo devuelto.
--
-- Los proyectos llevan llave foránea SIN cascada: borrar un proyecto no puede
-- borrar en silencio lo que otro proyecto tiene por cobrar o por pagar.
--
-- Las reglas de acceso son las mismas de la caja (proyecto_fondos, 068).
-- No cambia ningún dato existente. Se puede correr más de una vez.

create table if not exists public.prestamos (
  id              bigserial primary key,
  fecha           date not null default current_date,
  monto           numeric(14,2) not null,
  interes         numeric(14,2) not null default 0,
  presta_lead_id  bigint references public.leads(id) on delete restrict,
  recibe_lead_id  bigint references public.leads(id) on delete restrict,
  persona         text,
  concepto        text,
  forma_pago      text,
  documento       text,
  creado_por      bigint,
  creado_nombre   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint prestamos_monto check (monto > 0),
  constraint prestamos_interes check (interes >= 0),
  -- Al menos uno de los dos lados es un proyecto, y no el mismo de los dos lados.
  constraint prestamos_un_proyecto check (presta_lead_id is not null or recibe_lead_id is not null),
  constraint prestamos_dos_distintos check (presta_lead_id is distinct from recibe_lead_id),
  -- Entre dos proyectos no hay persona; si falta un proyecto, va el nombre.
  constraint prestamos_la_persona check (
    case when presta_lead_id is not null and recibe_lead_id is not null then persona is null
         else coalesce(btrim(persona), '') <> '' end)
);
create index if not exists prestamos_presta on public.prestamos (presta_lead_id);
create index if not exists prestamos_recibe on public.prestamos (recibe_lead_id);

create table if not exists public.prestamo_devoluciones (
  id             bigserial primary key,
  prestamo_id    bigint not null references public.prestamos(id) on delete cascade,
  fecha          date not null default current_date,
  monto          numeric(14,2) not null,
  forma_pago     text,
  documento      text,
  concepto       text,
  creado_por     bigint,
  creado_nombre  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint prestamo_devoluciones_monto check (monto > 0)
);
create index if not exists prestamo_devoluciones_prestamo on public.prestamo_devoluciones (prestamo_id);

drop trigger if exists prestamos_tocar on public.prestamos;
create trigger prestamos_tocar before update on public.prestamos
  for each row execute function public.compras_tocar();
drop trigger if exists prestamo_devoluciones_tocar on public.prestamo_devoluciones;
create trigger prestamo_devoluciones_tocar before update on public.prestamo_devoluciones
  for each row execute function public.compras_tocar();

do $$
declare t text;
begin
  foreach t in array array['prestamos','prestamo_devoluciones'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "equipo foreman" on public.%I', t);
    execute format('create policy "equipo foreman" on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

comment on table public.prestamos is
  'Préstamos de la caja del proyecto: entre dos proyectos (una sola fila, aparece en las dos cajas) o con una persona escrita a mano (socio o director). Lo que falta = monto + interés − devoluciones.';
comment on table public.prestamo_devoluciones is
  'Lo devuelto de cada préstamo, de a partes.';
