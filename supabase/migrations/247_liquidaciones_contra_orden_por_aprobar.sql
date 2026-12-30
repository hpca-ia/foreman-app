-- 247 · Liquidaciones: un renglón contra una orden de cambio que todavía no se aprobó.
--
-- Hernán, 29/12/2026, mirando un contrato con un renglón sin rubro: «para qué
-- se pondría a qué rubro del presupuesto se pone cada rubro?... se debe poder
-- escoger de las ODC aún no aprobadas también».
--
-- El trabajo de ese renglón está en una orden de cambio enviada al cliente y
-- sin aprobar: su rubro todavía no existe en el presupuesto de la obra, así
-- que no había qué elegir, y la planilla no se podía enviar («Falta el rubro
-- del presupuesto…»). Las facturas del control (236), la caja chica y las
-- órdenes de compra (238) ya van contra una adición de una orden por aprobar.
-- Acá es lo mismo, para el renglón del contrato y para el trabajo adicional
-- de una planilla:
--
--   · Mientras la orden de cambio espera, el renglón tiene la partida y no
--     tiene rubro. La planilla se puede enviar igual.
--   · Al aprobarse, cada rubro nuevo sabe de qué partida salió (236), y el
--     renglón pasa solo a ese rubro.
--   · Si se deshace la aprobación, el rubro se va y el renglón vuelve a quedar
--     con su partida.
--   · Si la orden se anula o la reemplaza una revisión, la partida ya no espera
--     nada: la planilla vuelve a pedir el rubro, y lo dice.
--
-- Lo hace la base, con un disparador, porque una orden de cambio se aprueba
-- por dos puertas: la oficina y el enlace del cliente.
--
-- No cambia ningún monto ni ningún dato existente. Se puede correr más de una
-- vez. Para deshacerla: supabase/deshacer/247_liquidaciones_contra_orden_por_aprobar.sql.

-- ── 1. A qué partida va ─────────────────────────────────────────────────────
-- Si la partida se borra (se corrige una orden en borrador), el renglón queda
-- sin destino y vuelve a pedir su rubro.
alter table public.liq_contrato_rubros
  add column if not exists orden_cambio_linea_id bigint references public.orden_cambio_lineas(id) on delete set null;
alter table public.liq_planilla_lineas
  add column if not exists orden_cambio_linea_id bigint references public.orden_cambio_lineas(id) on delete set null;
create index if not exists liq_contrato_rubros_linea_oc
  on public.liq_contrato_rubros (orden_cambio_linea_id) where orden_cambio_linea_id is not null;
create index if not exists liq_planilla_lineas_linea_oc
  on public.liq_planilla_lineas (orden_cambio_linea_id) where orden_cambio_linea_id is not null;
comment on column public.liq_contrato_rubros.orden_cambio_linea_id is
  'La adición de una orden de cambio por aprobar a la que va este renglón, sin rubro hasta que se apruebe (247). Al aprobarse, la base le pone el rubro que sale de la partida.';
comment on column public.liq_planilla_lineas.orden_cambio_linea_id is
  'La adición de una orden de cambio por aprobar a la que va este trabajo adicional, sin rubro hasta que se apruebe (247).';

-- ── 2. Al elegir ────────────────────────────────────────────────────────────
-- AL ELEGIR UN RUBRO, la partida es la de ese rubro: la de una orden ya
-- aprobada, o ninguna. Así, elegir un rubro común borra la partida que tenía,
-- y elegir el rubro de una orden aprobada la guarda, para volver a ella si se
-- deshace la aprobación.
-- AL ELEGIR UNA PARTIDA, tiene que ser de una orden de cambio de la misma obra.
-- Con los permisos de la base: quien arma el contrato puede no ver las órdenes
-- de cambio, y sin esto no se podría comprobar.
create or replace function public.liq_anota_su_partida() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_obra bigint;
  v_obra_de_la_orden bigint;
begin
  if new.obra_rubro_id is not null then
    if tg_op = 'INSERT' or new.obra_rubro_id is distinct from old.obra_rubro_id then
      select r.orden_cambio_linea_id into new.orden_cambio_linea_id
        from public.obra_rubros r where r.id = new.obra_rubro_id;
    end if;
    return new;
  end if;
  if new.orden_cambio_linea_id is not null
     and (tg_op = 'INSERT' or new.orden_cambio_linea_id is distinct from old.orden_cambio_linea_id) then
    if tg_table_name = 'liq_contrato_rubros' then
      select k.obra_id into v_obra from public.liq_contratos k where k.id = new.contrato_id;
    else
      select k.obra_id into v_obra
        from public.liq_planillas p join public.liq_contratos k on k.id = p.contrato_id
       where p.id = new.planilla_id;
    end if;
    select o.obra_id into v_obra_de_la_orden
      from public.orden_cambio_lineas l join public.ordenes_cambio o on o.id = l.orden_id
     where l.id = new.orden_cambio_linea_id and l.tipo <> 'quita';
    if v_obra_de_la_orden is null or v_obra_de_la_orden is distinct from v_obra then
      raise exception 'Esa partida no es una adición de una orden de cambio de esta obra.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists liq_anota_su_partida on public.liq_contrato_rubros;
create trigger liq_anota_su_partida
  before insert or update of obra_rubro_id, orden_cambio_linea_id on public.liq_contrato_rubros
  for each row execute function public.liq_anota_su_partida();
drop trigger if exists liq_anota_su_partida on public.liq_planilla_lineas;
create trigger liq_anota_su_partida
  before insert or update of obra_rubro_id, orden_cambio_linea_id on public.liq_planilla_lineas
  for each row execute function public.liq_anota_su_partida();

-- ── 3. Al aprobar la orden de cambio, y al deshacerlo ───────────────────────
-- AL APROBAR: el renglón de la partida se lleva el rubro nuevo.
-- AL DESHACER: el rubro se va y el renglón se queda con su partida.
-- Con los permisos de la base (quien aprueba la orden de cambio puede no
-- entrar a Liquidaciones) y avisando que es una función: el destino de un
-- renglón no es parte de lo que se envió ni de sus cuentas, y tiene que
-- seguir a la orden aunque la planilla ya esté enviada o pagada.
create or replace function public.liq_sigue_a_su_partida() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_antes text := coalesce(current_setting('liq.funcion', true), '');
begin
  perform set_config('liq.funcion', 'si', true);
  if tg_op = 'INSERT' then
    update public.liq_contrato_rubros set obra_rubro_id = new.id
     where orden_cambio_linea_id = new.orden_cambio_linea_id and obra_rubro_id is null;
    update public.liq_planilla_lineas set obra_rubro_id = new.id
     where orden_cambio_linea_id = new.orden_cambio_linea_id and obra_rubro_id is null;
  else
    update public.liq_contrato_rubros set obra_rubro_id = null
     where obra_rubro_id = old.id and orden_cambio_linea_id is not null;
    update public.liq_planilla_lineas set obra_rubro_id = null
     where obra_rubro_id = old.id and orden_cambio_linea_id is not null;
  end if;
  perform set_config('liq.funcion', v_antes, true);
  return coalesce(new, old);
end $$;

drop trigger if exists liq_sigue_a_su_partida_al_aprobar on public.obra_rubros;
create trigger liq_sigue_a_su_partida_al_aprobar
  after insert on public.obra_rubros
  for each row when (new.orden_cambio_linea_id is not null)
  execute function public.liq_sigue_a_su_partida();

drop trigger if exists liq_sigue_a_su_partida_al_deshacer on public.obra_rubros;
create trigger liq_sigue_a_su_partida_al_deshacer
  before delete on public.obra_rubros
  for each row when (old.orden_cambio_linea_id is not null)
  execute function public.liq_sigue_a_su_partida();

-- AL BORRAR LA PARTIDA (se corrige una orden en borrador): el renglón la
-- suelta y vuelve a pedir su rubro. Lo haría sola la base, pero una planilla
-- ya enviada no se deja tocar, y corregir la orden de cambio se cortaría con
-- un cartel de Liquidaciones. Un renglón no es plata gastada: no frena
-- corregir la orden.
create or replace function public.liq_suelta_su_partida() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_antes text := coalesce(current_setting('liq.funcion', true), '');
begin
  perform set_config('liq.funcion', 'si', true);
  update public.liq_contrato_rubros set orden_cambio_linea_id = null where orden_cambio_linea_id = old.id;
  update public.liq_planilla_lineas set orden_cambio_linea_id = null where orden_cambio_linea_id = old.id;
  perform set_config('liq.funcion', v_antes, true);
  return old;
end $$;

drop trigger if exists liq_suelta_su_partida on public.orden_cambio_lineas;
create trigger liq_suelta_su_partida
  before delete on public.orden_cambio_lineas
  for each row execute function public.liq_suelta_su_partida();

-- ── 4. Qué le falta a la planilla ───────────────────────────────────────────
-- ¿La orden de esa partida todavía se puede aprobar? En borrador o enviada, sin
-- anular y sin que la reemplace una revisión (gastosPorAprobar.js →
-- esperaAprobacion). Con los permisos de la base, y contesta solo sí o no.
create or replace function public.liq_partida_espera(p_linea bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orden_cambio_lineas l join public.ordenes_cambio o on o.id = l.orden_id
     where l.id = p_linea and o.estado in ('borrador', 'enviada')
       and not coalesce(o.anulada, false) and o.reemplazada_at is null);
$$;
revoke all on function public.liq_partida_espera(bigint) from public, anon;
grant execute on function public.liq_partida_espera(bigint) to authenticated, service_role;

-- La función es la de la 243, que es la última que la define. Cambian solo las
-- dos preguntas por el rubro: una partida que espera aprobación vale como
-- destino, y una que ya no espera lo dice.
create or replace function public.liq_que_falta(p_planilla bigint) returns text[]
  language plpgsql stable as $$
declare
  falta text[] := '{}';
  p public.liq_planillas;
  r record;
  hay boolean;
begin
  select * into p from public.liq_planillas x where x.id = p_planilla;
  if not found then return array['No se encontró la planilla.']; end if;
  select exists (select 1 from public.liq_planilla_lineas l where l.planilla_id = p.id
                  and ((l.tipo in ('rubro', 'adicional') and l.cantidad > 0) or (l.tipo = 'descuento' and coalesce(l.valor, 0) > 0))) into hay;
  if not hay then falta := falta || 'La planilla está vacía: falta la cantidad de algún rubro.'::text; end if;
  if p.desde is null or p.hasta is null then falta := falta || 'Falta el período.'::text; end if;
  for r in
    select cr.orden, cr.descripcion, cr.obra_rubro_id, cr.orden_cambio_linea_id, cr.cantidad as contratado, l.id as linea,
           (select coalesce(sum(l2.cantidad), 0) from public.liq_planilla_lineas l2 join public.liq_planillas p2 on p2.id = l2.planilla_id
             where l2.contrato_rubro_id = cr.id and p2.contrato_id = p.contrato_id and p2.estado <> 'anulada' and p2.numero <= p.numero) as acumulado
      from public.liq_planilla_lineas l join public.liq_contrato_rubros cr on cr.id = l.contrato_rubro_id
     where l.planilla_id = p.id and l.tipo = 'rubro' and l.cantidad > 0
     order by cr.orden, cr.id
  loop
    if r.obra_rubro_id is null and r.orden_cambio_linea_id is null then
      falta := falta || format('Falta el rubro del presupuesto de «%s», en el contrato.', r.descripcion);
    elsif r.obra_rubro_id is null and not public.liq_partida_espera(r.orden_cambio_linea_id) then
      falta := falta || format('La orden de cambio de «%s» ya no espera aprobación: falta elegir su rubro, en el contrato.', r.descripcion);
    end if;
    if r.acumulado > r.contratado and not exists (select 1 from public.liq_archivos a where a.linea_id = r.linea) then
      falta := falta || format('Falta el respaldo de «%s», que pasa lo contratado.', r.descripcion);
    end if;
  end loop;
  for r in select l.* from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'adicional' order by l.orden, l.id loop
    if btrim(coalesce(r.descripcion, '')) = '' then falta := falta || 'A un trabajo adicional le falta la descripción.'::text; continue; end if;
    if r.cantidad <= 0 or r.precio_unitario <= 0 then falta := falta || format('A «%s» le falta la cantidad o el precio.', r.descripcion); end if;
    if r.obra_rubro_id is null and r.orden_cambio_linea_id is null then
      falta := falta || format('Falta el rubro del presupuesto de «%s».', r.descripcion);
    elsif r.obra_rubro_id is null and not public.liq_partida_espera(r.orden_cambio_linea_id) then
      falta := falta || format('La orden de cambio de «%s» ya no espera aprobación: falta elegir su rubro.', r.descripcion);
    end if;
    if not exists (select 1 from public.liq_archivos a where a.linea_id = r.id) then
      falta := falta || format('Falta el respaldo de «%s», que es un trabajo adicional.', r.descripcion);
    end if;
  end loop;
  for r in select l.* from public.liq_planilla_lineas l where l.planilla_id = p.id and l.tipo = 'descuento' order by l.orden, l.id loop
    if btrim(coalesce(r.descripcion, '')) = '' then falta := falta || 'A un descuento le falta la descripción.'::text; end if;
    if coalesce(r.valor, 0) <= 0 then falta := falta || format('Al descuento «%s» le falta el valor.', coalesce(nullif(btrim(r.descripcion), ''), 'sin nombre')); end if;
  end loop;
  return falta;
end $$;
