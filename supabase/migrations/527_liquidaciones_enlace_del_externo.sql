-- LIQUIDACIONES: EL ENLACE DEL EXTERNO (CDE)
--
-- Hernán, 26/12/2026: «En Dodne está el módulo de liquidaciones ? Está pueden
-- verla residente y también exterinos si compartimos un link.» El diseño (tres
-- dibujos) lo aprobó ese día con un «Si.».
--
-- Un proveedor o un fiscalizador ya puede tener un enlace del CDE
-- (`documento_accesos`, la página …/?docs=LLAVE): ahí ve los documentos que se
-- le comparten y sus puntos del punch list. Con esto, ese mismo enlace le
-- muestra además UN CONTRATO de Liquidaciones y sus planillas ya enviadas.
--
--   · QUÉ ENLACE VE QUÉ CONTRATO se guarda acá, en `liq_contrato_accesos`: una
--     fila por contrato y por enlace. Sin fila, el Externo no ve nada de
--     Liquidaciones. Las tablas de Liquidaciones (migración 237, de ADMIN) no
--     cambian, y sus funciones tampoco.
--   · LO DECIDE el Director o quien da el visto de la oficina
--     («liquidaciones.aprobar»). Lo comprueba la base, no solo la pantalla: la
--     tabla no se escribe a mano, solo con la función de abajo, que además
--     firma con la persona de la sesión.
--   · EL ENLACE Y EL CONTRATO TIENEN QUE SER DEL MISMO PROYECTO. Un enlace de
--     otro proyecto no se puede atar, aunque alguien lo intente a mano.
--   · QUÉ VE EL EXTERNO lo arma el servidor (api/_liquidacionDelExterno.js),
--     que lee con `liq_contrato` y `liq_planilla` como están y entrega solo lo
--     de la hoja de liquidación: nada del presupuesto, del precio al cliente,
--     de otros proveedores, del historial ni de la TR del control.
--
-- No cambia ningún dato existente. Se puede correr más de una vez. Necesita la
-- 237 (las tablas `liq_*`) y la 503 (`documento_accesos`).

-- ── 1. Qué enlace ve qué contrato ────────────────────────────────────────────

create table if not exists public.liq_contrato_accesos (
  id               bigserial primary key,
  organizacion_id  bigint not null default public.organizacion_actual() references public.organizaciones(id),
  contrato_id      bigint not null references public.liq_contratos(id) on delete cascade,
  acceso_id        bigint not null references public.documento_accesos(id) on delete cascade,
  creado_por       bigint,
  creado_nombre    text,
  created_at       timestamptz not null default now(),
  constraint liq_contrato_accesos_uno unique (contrato_id, acceso_id)
);
create index if not exists liq_contrato_accesos_del_acceso on public.liq_contrato_accesos (acceso_id);

-- Lo lee quien ve Liquidaciones. No se escribe a mano: solo con la función.
alter table public.liq_contrato_accesos enable row level security;
drop policy if exists "liquidaciones lee" on public.liq_contrato_accesos;
create policy "liquidaciones lee" on public.liq_contrato_accesos for select to authenticated
  using ((select public.liquidaciones_puede()));

revoke all on public.liq_contrato_accesos from public, anon, authenticated;
grant select on public.liq_contrato_accesos to authenticated;
grant select, insert, update, delete on public.liq_contrato_accesos to service_role;

-- ── 2. Mostrarle un contrato a un Externo, o dejar de mostrárselo ────────────

-- p_ve: true se lo muestra; false deja de mostrárselo.
-- El contrato se toma con candado: así dos personas que tocan a la vez pasan de
-- a una. Mostrar dos veces lo mismo no duplica nada, y dejar de mostrar lo que
-- no se mostraba no falla.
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
  select * into a from public.documento_accesos x where x.id = p_acceso;
  if not found then raise exception 'No se encontró el enlace de ese Externo.'; end if;
  if not exists (select 1 from public.leads l where l.id = a.lead_id and l.obra_id = k.obra_id) then
    raise exception 'Ese enlace es de otro proyecto: no puede ver este contrato.';
  end if;

  if not coalesce(p_ve, false) then
    delete from public.liq_contrato_accesos x where x.contrato_id = k.id and x.acceso_id = a.id;
    return null;
  end if;

  if k.estado = 'anulado' then raise exception 'El contrato está anulado: no se comparte.'; end if;
  select * into f from public.liq_firma();
  insert into public.liq_contrato_accesos (organizacion_id, contrato_id, acceso_id, creado_por, creado_nombre)
  values (a.organizacion_id, k.id, a.id, f.id, f.nombre)
  on conflict (contrato_id, acceso_id) do nothing;
  select * into fila from public.liq_contrato_accesos x where x.contrato_id = k.id and x.acceso_id = a.id;
  return fila;
end;
$$;

revoke all on function public.liq_enlace_del_externo(bigint, bigint, boolean) from public, anon;
grant execute on function public.liq_enlace_del_externo(bigint, bigint, boolean) to authenticated, service_role;

comment on table public.liq_contrato_accesos is
  'CDE: qué enlace de Externo (documento_accesos) ve qué contrato de Liquidaciones. Se escribe solo con liq_enlace_del_externo.';
comment on function public.liq_enlace_del_externo(bigint, bigint, boolean) is
  'CDE: le muestra un contrato de Liquidaciones a un Externo por su enlace, o deja de mostrárselo. Solo el Director o quien da el visto de la oficina.';
