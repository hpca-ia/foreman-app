-- 238 · Una orden de compra contra una orden de cambio que todavía no se aprobó.
--
-- Hernán, 23/12/2026: «Agrega caja chica y órdenes de compra», después de
-- publicar los gastos en órdenes de cambio por aprobar para las facturas del
-- control (236). A la pregunta de hasta dónde, eligió «La orden entera»: la
-- orden de compra va contra una adición de una orden por aprobar, y todo lo de
-- esa compra —anticipos y factura— va ahí.
--
--   · Mientras la orden de cambio espera, la orden de compra tiene la partida y
--     no tiene rubro ni agrupación. Sus anticipos y su factura entran al
--     control con la partida (236): aparte, en ámbar, sin sumar.
--   · Al aprobarse, cada rubro nuevo sabe de qué partida salió (236), y la
--     orden de compra de esa partida pasa sola a ese rubro y a su agrupación.
--     Sus gastos ya pasan solos por la 236.
--   · Si se deshace la aprobación, el rubro se va y la orden de compra vuelve a
--     quedar con su partida.
--
-- Lo hace la base, con un disparador, porque una orden de cambio se aprueba
-- por dos puertas: la oficina y el enlace del cliente.
--
-- No cambia ningún monto ni ningún dato existente. Se puede correr más de una vez.

-- A QUÉ PARTIDA VA LA ORDEN DE COMPRA. Si la partida se borra (se corrige una
-- orden en borrador), la orden de compra queda sin destino, a la vista como
-- «sin asignar»: una orden de compra no es plata gastada, y no frena corregir
-- la orden de cambio.
alter table public.compras_solicitudes
  add column if not exists orden_cambio_linea_id bigint references public.orden_cambio_lineas(id) on delete set null;
create index if not exists compras_solicitudes_linea_oc
  on public.compras_solicitudes (orden_cambio_linea_id) where orden_cambio_linea_id is not null;
comment on column public.compras_solicitudes.orden_cambio_linea_id is
  'La adición de una orden de cambio por aprobar a la que va esta compra, sin rubro hasta que se apruebe (238). Al aprobarse, la base le pone el rubro que sale de la partida y su agrupación.';

-- AL APROBAR: la orden de compra de la partida se lleva el rubro nuevo y su agrupación.
-- AL DESHACER: el rubro se va y la orden de compra se queda con su partida.
-- Con los permisos de la base: quien aprueba la orden de cambio puede no
-- poder tocar las órdenes de compra, y sin esto quedaría a medias.
create or replace function public.compra_sigue_a_su_partida() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.orden_cambio_linea_id is not null then
      update public.compras_solicitudes
         set obra_rubro_id = new.id, obra_actividad_id = new.actividad_id
       where orden_cambio_linea_id = new.orden_cambio_linea_id
         and obra_rubro_id is null and obra_actividad_id is null;
    end if;
    return new;
  end if;
  update public.compras_solicitudes set obra_rubro_id = null, obra_actividad_id = null
   where obra_rubro_id = old.id and orden_cambio_linea_id is not null;
  return old;
end $$;

drop trigger if exists compra_sigue_a_su_partida_al_aprobar on public.obra_rubros;
create trigger compra_sigue_a_su_partida_al_aprobar
  after insert on public.obra_rubros
  for each row when (new.orden_cambio_linea_id is not null)
  execute function public.compra_sigue_a_su_partida();

drop trigger if exists compra_sigue_a_su_partida_al_deshacer on public.obra_rubros;
create trigger compra_sigue_a_su_partida_al_deshacer
  before delete on public.obra_rubros
  for each row when (old.orden_cambio_linea_id is not null)
  execute function public.compra_sigue_a_su_partida();

-- AL ELEGIR UN RUBRO, la partida es la de ese rubro: la de una orden ya
-- aprobada, o ninguna. Así, elegir un rubro común borra la partida que tenía,
-- y elegir el rubro de una orden aprobada la guarda, para volver a ella si se
-- deshace la aprobación.
create or replace function public.compra_anota_su_partida() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.obra_rubro_id is not null
     and (tg_op = 'INSERT' or new.obra_rubro_id is distinct from old.obra_rubro_id) then
    select r.orden_cambio_linea_id into new.orden_cambio_linea_id
      from public.obra_rubros r where r.id = new.obra_rubro_id;
  end if;
  return new;
end $$;

drop trigger if exists compra_anota_su_partida on public.compras_solicitudes;
create trigger compra_anota_su_partida
  before insert or update of obra_rubro_id on public.compras_solicitudes
  for each row execute function public.compra_anota_su_partida();
