-- LIQUIDACIONES: EL ENLACE DEL PROVEEDOR VA APARTE DEL CDE (CDE)
--
-- Hernán, 31/12/2026: «a ver pero hay porveedores que oslo deberina poder
-- ingresar a liquidaciones y no al resto del cde, me explico? Al CDE pueden
-- entrar clientes. El ingreso a liquidaciones deberia ser unico». A «¿Programo
-- un enlace aparte, solo para Liquidaciones, para los proveedores?» contestó
-- «Sí, programalo».
--
-- Hasta acá había UNA clase de enlace (`documento_accesos`, migración 503): el
-- mismo que abre documentos y el punch list podía mostrar un contrato de
-- Liquidaciones (527) y dejar llenar sus planillas (530). Desde acá hay DOS:
--
--   · EL DEL CDE: documentos, consultas, materiales y punch list. No muestra
--     contratos de Liquidaciones.
--   · EL QUE ES SOLO DE LIQUIDACIONES (`solo_liquidaciones`): las planillas del
--     contrato que se le mostró, y nada más. No se le dan documentos, no sube
--     archivos al CDE y por él no sale el punch list. Quien necesite las dos
--     cosas tiene dos enlaces, uno para cada una.
--
-- QUÉ PASA CON LOS ENLACES QUE YA EXISTEN:
--   · El que ya veía un contrato y no tenía nada del CDE pasa a ser solo de
--     Liquidaciones. Sigue abriendo sus planillas, con la misma dirección.
--   · El que ya veía un contrato Y ADEMÁS tenía algo del CDE queda como está:
--     no se le corta nada a nadie sin que el equipo lo decida. El panel del
--     contrato lo marca, para separarlo. Desde acá no se arma otro así.
--   · Los demás no cambian.
--
-- LA CLASE NO SE ELIGE A MANO EN LA BASE. Mostrarle un contrato a un enlace que
-- no tiene nada del CDE lo deja solo de Liquidaciones (así lo que arma la
-- pantalla de antes de este cambio también queda aparte); a uno del CDE no se
-- le muestra. Y la base no deja darle documentos a uno solo de Liquidaciones,
-- lo pida quien lo pida.
--
-- No borra nada. Se puede correr más de una vez. Necesita la 503 (los
-- enlaces, sus documentos y sus comentarios), la 504 y la 505 (subir, y «ve
-- todo» y las disciplinas), la 508, la 516, la 517, la 518 y la 519 (lo demás
-- que un enlace tiene del CDE) y la 527 (qué enlace ve qué contrato). No
-- cambia las funciones de la 530.

-- ── 1. La clase del enlace ───────────────────────────────────────────────────

alter table public.documento_accesos add column if not exists solo_liquidaciones boolean not null default false;

-- Un enlace solo de Liquidaciones no lleva nada del CDE.
do $$
begin
  if not exists (select 1 from pg_constraint
                  where conname = 'documento_accesos_solo_liquidaciones' and conrelid = 'public.documento_accesos'::regclass) then
    alter table public.documento_accesos add constraint documento_accesos_solo_liquidaciones
      check (not solo_liquidaciones or (not ve_todo and not puede_subir and cardinality(disciplinas) = 0));
  end if;
end $$;

-- ¿Ese enlace ya tiene, o ya usó, algo del CDE? Lo que se le dio (documentos
-- elegidos, disciplinas enteras, «ve todo», subir archivos) y lo que pasó por
-- él (lo que subió, lo que comentó, los envíos formales, las consultas y los
-- materiales a su cargo, y el punch list que se le mandó o donde subió fotos).
-- Que un punto del punch list lo NOMBRE no cuenta: eso es un nombre escrito, no
-- el enlace, y un proveedor con contrato suele estar nombrado ahí.
create or replace function public.cde_enlace_en_uso(p_acceso bigint)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.documento_accesos a
                  where a.id = p_acceso and (a.ve_todo or a.puede_subir or cardinality(a.disciplinas) > 0))
      or exists (select 1 from public.documento_acceso_items i where i.acceso_id = p_acceso)
      or exists (select 1 from public.documento_recibidos r where r.acceso_id = p_acceso)
      or exists (select 1 from public.documento_comentarios c where c.acceso_id = p_acceso)
      or exists (select 1 from public.documento_envios e where e.acceso_id = p_acceso)
      or exists (select 1 from public.consultas q where q.acceso_id = p_acceso)
      or exists (select 1 from public.materiales m where m.acceso_id = p_acceso)
      or exists (select 1 from public.entrega_avisos v where v.acceso_id = p_acceso)
      or exists (select 1 from public.entrega_subidas s where s.acceso_id = p_acceso);
$$;

-- ── 2. La base cuida la clase ────────────────────────────────────────────────

-- Al crear un enlace o al cambiarle la clase o lo que abre del CDE:
--   · uno solo de Liquidaciones no abre documentos ni deja subir;
--   · uno que ya es del CDE no pasa a ser solo de Liquidaciones;
--   · uno solo de Liquidaciones que muestra un contrato no vuelve a ser del CDE.
-- Lo primero también lo dice la regla de la tabla; acá se contesta en español.
create or replace function public.cde_enlace_de_una_clase()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.solo_liquidaciones then
    if new.ve_todo or new.puede_subir or cardinality(new.disciplinas) > 0 then
      raise exception 'Este enlace es solo de Liquidaciones: no abre documentos del CDE. Para los documentos o el punch list se le crea otro enlace, en Documentos → Externos.';
    end if;
    if tg_op = 'UPDATE' and not old.solo_liquidaciones and public.cde_enlace_en_uso(new.id) then
      raise exception 'Ese enlace es del CDE (documentos, consultas o punch list): no pasa a ser solo de Liquidaciones. Al proveedor se le crea un enlace aparte.';
    end if;
  elsif tg_op = 'UPDATE' and old.solo_liquidaciones
        and exists (select 1 from public.liq_contrato_accesos x where x.acceso_id = new.id) then
    raise exception 'Este enlace es solo de Liquidaciones y muestra un contrato: no pasa a ser del CDE. Para el CDE se crea otro enlace.';
  end if;
  return new;
end;
$$;

drop trigger if exists documento_accesos_de_una_clase on public.documento_accesos;
create trigger documento_accesos_de_una_clase
  before insert or update of solo_liquidaciones, ve_todo, puede_subir, disciplinas on public.documento_accesos
  for each row execute function public.cde_enlace_de_una_clase();

-- A un enlace solo de Liquidaciones no se le da ningún documento, tampoco por
-- un envío formal (la función de la 508 escribe en esta misma tabla). El enlace
-- se toma con candado: si en ese instante se le está mostrando un contrato, una
-- de las dos cosas espera a la otra y vuelve a mirar.
create or replace function public.cde_documento_no_va_a_liquidaciones()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_solo boolean;
begin
  select a.solo_liquidaciones into v_solo from public.documento_accesos a where a.id = new.acceso_id for share;
  if v_solo then
    raise exception 'Ese enlace es solo de Liquidaciones: no se le dan documentos. Para los documentos se le crea un enlace del CDE, en Documentos → Externos.';
  end if;
  return new;
end;
$$;

drop trigger if exists documento_no_va_a_liquidaciones on public.documento_acceso_items;
create trigger documento_no_va_a_liquidaciones
  before insert on public.documento_acceso_items
  for each row execute function public.cde_documento_no_va_a_liquidaciones();

-- ── 3. Mostrarle un contrato a un enlace ─────────────────────────────────────

-- La de la 527, con la clase del enlace:
--   · el enlace se toma con candado, igual que el contrato;
--   · si ya veía ese contrato, no cambia nada (como antes: mostrar dos veces lo
--     mismo no duplica);
--   · si no es solo de Liquidaciones y no tiene nada del CDE, pasa a serlo;
--   · si es del CDE, no se le muestra: se le dice qué hacer.
-- Dejar de mostrárselo queda igual. El enlace sigue siendo solo de Liquidaciones.
create or replace function public.liq_enlace_del_externo(p_contrato bigint, p_acceso bigint, p_ve boolean)
returns public.liq_contrato_accesos
language plpgsql security definer set search_path = public
as $$
declare
  k      public.liq_contratos;
  a      public.documento_accesos;
  f      record;
  fila   public.liq_contrato_accesos;
begin
  if not public.liquidaciones_puede('liquidaciones.aprobar') then
    raise exception 'Solo el Director o quien da el visto de la oficina puede mostrarle un contrato a un Externo.' using errcode = '42501';
  end if;
  select * into k from public.liq_contratos c where c.id = p_contrato for update;
  if not found then raise exception 'No se encontró el contrato.'; end if;
  select * into a from public.documento_accesos x where x.id = p_acceso for update;
  if not found then raise exception 'No se encontró el enlace de ese Externo.'; end if;
  if not exists (select 1 from public.leads l where l.id = a.lead_id and l.obra_id = k.obra_id) then
    raise exception 'Ese enlace es de otro proyecto: no puede ver este contrato.';
  end if;

  if not coalesce(p_ve, false) then
    delete from public.liq_contrato_accesos x where x.contrato_id = k.id and x.acceso_id = a.id;
    return null;
  end if;

  if k.estado = 'anulado' then raise exception 'El contrato está anulado: no se comparte.'; end if;
  select * into fila from public.liq_contrato_accesos x where x.contrato_id = k.id and x.acceso_id = a.id;
  if found then return fila; end if;

  if not a.solo_liquidaciones then
    if public.cde_enlace_en_uso(a.id) then
      raise exception 'Ese enlace es del CDE: abre documentos, consultas o punch list. Al proveedor se le crea un enlace aparte, solo de Liquidaciones, con «Otro Externo…».';
    end if;
    update public.documento_accesos x set solo_liquidaciones = true where x.id = a.id;
  end if;

  select * into f from public.liq_firma();
  insert into public.liq_contrato_accesos (organizacion_id, contrato_id, acceso_id, creado_por, creado_nombre)
  values (a.organizacion_id, k.id, a.id, f.id, f.nombre)
  on conflict (contrato_id, acceso_id) do nothing;
  select * into fila from public.liq_contrato_accesos x where x.contrato_id = k.id and x.acceso_id = a.id;
  return fila;
end;
$$;

-- ── 4. Los enlaces que ya veían un contrato ──────────────────────────────────

-- El que no tiene nada del CDE pasa a ser solo de Liquidaciones. El que tiene
-- algo del CDE queda como está (ver arriba). Corrida otra vez, no cambia nada.
update public.documento_accesos a
   set solo_liquidaciones = true
 where not a.solo_liquidaciones
   and exists (select 1 from public.liq_contrato_accesos x where x.acceso_id = a.id)
   and not public.cde_enlace_en_uso(a.id);

-- ── 5. Permisos ──────────────────────────────────────────────────────────────

-- Las tres de adentro no las llama nadie desde afuera: las usan los
-- disparadores y la función de mostrar un contrato.
revoke all on function public.cde_enlace_en_uso(bigint) from public, anon, authenticated;
revoke all on function public.cde_enlace_de_una_clase() from public, anon, authenticated;
revoke all on function public.cde_documento_no_va_a_liquidaciones() from public, anon, authenticated;
grant execute on function public.cde_enlace_en_uso(bigint) to service_role;

revoke all on function public.liq_enlace_del_externo(bigint, bigint, boolean) from public, anon;
grant execute on function public.liq_enlace_del_externo(bigint, bigint, boolean) to authenticated, service_role;

comment on column public.documento_accesos.solo_liquidaciones is
  'CDE: true si el enlace es SOLO de Liquidaciones: abre las planillas del contrato que se le mostró y nada del CDE (ni documentos ni punch list). Lo pone la pantalla al crearlo, o liq_enlace_del_externo.';
comment on function public.cde_enlace_en_uso(bigint) is
  'CDE: si ese enlace de Externo ya tiene o ya usó algo del CDE (documentos, subir, comentarios, envíos, consultas, materiales, punch list mandado).';
comment on function public.liq_enlace_del_externo(bigint, bigint, boolean) is
  'CDE: le muestra un contrato de Liquidaciones a un enlace solo de Liquidaciones (o lo deja así si no tenía nada del CDE), o deja de mostrárselo. A un enlace del CDE no. Solo el Director o quien da el visto de la oficina.';
