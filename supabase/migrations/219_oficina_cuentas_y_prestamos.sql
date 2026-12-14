-- 219 · La oficina: la cuenta central, sus cuentas bancarias y sus préstamos.
--
-- Hernán, 12/12/2026: «Director o externos pueden hacer préstamos a HCARQ. o
-- los mismos proyectos a la cuenta central». Aprobó el diseño el 13/12/2026
-- (docs/sueldos-y-prestamos.md). Esta es la primera tanda: cuentas y
-- préstamos. Los gastos generales y los sueldos van después.
--
-- LA CUENTA CENTRAL ES UNA PUNTA MÁS DE UN PRÉSTAMO. La tabla `prestamos`
-- (211) ya era una fila con quien presta y quien recibe: un proyecto o una
-- persona. Ahora cada lado puede ser también la cuenta central. Sigue siendo
-- UNA sola fila: el proyecto la ve en su caja y la oficina en su panel, y no
-- pueden decir cosas distintas.
--
-- DE LAS CUENTAS BANCARIAS SE GUARDAN SOLO LOS ÚLTIMOS 4 DÍGITOS. La base no
-- acepta más.
--
-- LO DE LA OFICINA LO VE SOLO QUIEN TIENE EL PERMISO «oficina.ver» (el Director
-- siempre; de fábrica, la administración). Lo comprueba la base y no solo la
-- pantalla. Un préstamo con un proyecto lo sigue viendo el equipo, como hasta
-- hoy, porque está en la caja de ese proyecto.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

-- ── QUIÉN ENTRA A LA OFICINA ────────────────────────────────────────────────

insert into public.permisos_rol (rol, permiso, activo) values ('assistant', 'oficina.ver', true)
on conflict (rol, permiso) do nothing;

-- El permiso de la persona manda sobre el de su cargo; sin ninguno, no entra.
create or replace function public.oficina_puede() returns boolean
  language sql stable as $$
  with yo as (
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'app_metadata' ->> 'rol', '') as cargo
  )
  select yo.cargo = 'owner'
      or coalesce(
           (select p.activo from public.usuario_permisos p where p.usuario_id = public.usuario_foreman() and p.permiso = 'oficina.ver'),
           (select p.activo from public.permisos_rol p where p.rol = yo.cargo and p.permiso = 'oficina.ver'),
           false)
  from yo;
$$;
revoke all on function public.oficina_puede() from public, anon;
grant execute on function public.oficina_puede() to authenticated, service_role;

-- ── LAS CUENTAS BANCARIAS ───────────────────────────────────────────────────

create table if not exists public.oficina_cuentas (
  id             bigserial primary key,
  banco          text not null,
  nombre         text,
  ultimos4       text,
  activa         boolean not null default true,
  creado_por     bigint,
  creado_nombre  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint oficina_cuentas_banco check (btrim(banco) <> ''),
  constraint oficina_cuentas_ultimos4 check (ultimos4 is null or ultimos4 ~ '^[0-9]{4}$')
);

-- ── LO QUE ENTRA Y SALE DE LA CUENTA CENTRAL ────────────────────────────────
-- Con signo, como la caja del proyecto (proyecto_fondos, 068): lo que entra en
-- positivo, lo que sale en negativo. Los préstamos no van acá: tienen su tabla.

create table if not exists public.oficina_movimientos (
  id             bigserial primary key,
  fecha          date not null default current_date,
  clase          text not null,
  concepto       text not null,
  monto          numeric(14,2) not null,
  cuenta_id      bigint references public.oficina_cuentas(id) on delete restrict,
  forma_pago     text,
  documento      text,
  creado_por     bigint,
  creado_nombre  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint oficina_movimientos_monto check (monto <> 0)
);
create index if not exists oficina_movimientos_fecha on public.oficina_movimientos (fecha desc);
create index if not exists oficina_movimientos_cuenta on public.oficina_movimientos (cuenta_id);

drop trigger if exists oficina_cuentas_tocar on public.oficina_cuentas;
create trigger oficina_cuentas_tocar before update on public.oficina_cuentas
  for each row execute function public.compras_tocar();
drop trigger if exists oficina_movimientos_tocar on public.oficina_movimientos;
create trigger oficina_movimientos_tocar before update on public.oficina_movimientos
  for each row execute function public.compras_tocar();

do $$
declare t text;
begin
  foreach t in array array['oficina_cuentas','oficina_movimientos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "la oficina" on public.%I', t);
    execute format('create policy "la oficina" on public.%I for all to authenticated using ((select public.oficina_puede())) with check ((select public.oficina_puede()))', t);
  end loop;
end $$;

-- ── EL PRÉSTAMO, AMPLIADO ───────────────────────────────────────────────────

alter table public.prestamos
  add column if not exists presta_central    boolean not null default false,
  add column if not exists recibe_central    boolean not null default false,
  add column if not exists cuenta_salida_id  bigint references public.oficina_cuentas(id) on delete restrict,
  add column if not exists cuenta_entrada_id bigint references public.oficina_cuentas(id) on delete restrict,
  add column if not exists archivo_url       text,
  add column if not exists archivo_nombre    text;

alter table public.prestamo_devoluciones
  add column if not exists cuenta_id bigint references public.oficina_cuentas(id) on delete restrict;

-- Cada lado es un proyecto, la cuenta central o una persona: uno solo de los tres.
alter table public.prestamos drop constraint if exists prestamos_un_lado;
alter table public.prestamos add constraint prestamos_un_lado check (
  not (presta_central and presta_lead_id is not null) and not (recibe_central and recibe_lead_id is not null));

-- Al menos un lado es un proyecto o la cuenta central: entre dos personas no va acá.
alter table public.prestamos drop constraint if exists prestamos_un_proyecto;
alter table public.prestamos add constraint prestamos_un_proyecto check (
  presta_lead_id is not null or recibe_lead_id is not null or presta_central or recibe_central);

-- Y no el mismo de los dos lados. Con un lado vacío de cada uno (la central y
-- una persona) los dos proyectos son nulos: ahí decide `*_central`.
alter table public.prestamos drop constraint if exists prestamos_dos_distintos;
alter table public.prestamos add constraint prestamos_dos_distintos check (
  not (presta_central and recibe_central)
  and (presta_lead_id is null or recibe_lead_id is null or presta_lead_id <> recibe_lead_id));

-- El nombre va solo cuando un lado es una persona.
alter table public.prestamos drop constraint if exists prestamos_la_persona;
alter table public.prestamos add constraint prestamos_la_persona check (
  case when (presta_lead_id is not null or presta_central) and (recibe_lead_id is not null or recibe_central)
       then persona is null
       else coalesce(btrim(persona), '') <> '' end);

-- Un préstamo con un proyecto lo ve el equipo, como siempre. Uno entre la
-- cuenta central y una persona, solo la oficina. Sus devoluciones van con él.
drop policy if exists "equipo foreman" on public.prestamos;
drop policy if exists "la caja o la oficina" on public.prestamos;
create policy "la caja o la oficina" on public.prestamos for all to authenticated
  using (presta_lead_id is not null or recibe_lead_id is not null or (select public.oficina_puede()))
  with check (presta_lead_id is not null or recibe_lead_id is not null or (select public.oficina_puede()));

drop policy if exists "equipo foreman" on public.prestamo_devoluciones;
drop policy if exists "con su prestamo" on public.prestamo_devoluciones;
create policy "con su prestamo" on public.prestamo_devoluciones for all to authenticated
  using (exists (select 1 from public.prestamos p where p.id = prestamo_id))
  with check (exists (select 1 from public.prestamos p where p.id = prestamo_id));

comment on table public.oficina_cuentas is
  'Las cuentas bancarias de la cuenta central (HCARQ). Solo los últimos 4 dígitos: el número entero no se guarda.';
comment on table public.oficina_movimientos is
  'Lo que entra (+) y sale (−) de la cuenta central sin ser un préstamo: el saldo con el que arranca, honorarios, aportes, retiros.';
comment on table public.prestamos is
  'Préstamos internos: cada lado es un proyecto, la cuenta central (presta_central / recibe_central) o una persona escrita a mano. Una sola fila, que se ve en la caja del proyecto y en Oficina. Lo que falta = monto + interés − devoluciones.';
