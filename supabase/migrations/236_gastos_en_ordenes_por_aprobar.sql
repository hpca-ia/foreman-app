-- 236 · Gastos asignados a una orden de cambio que todavía no se aprobó.
--
-- Hernán, 17/12/2026: «hay órdenes de cambio que no han sido aprobadas y hay
-- gastos o ejecuciones que ya se han hecho… quiero poder asignar gastos a
-- órdenes de cambio no aprobadas… el rato que se aprueben ya se hacen en verde
-- y suman a la utilidad; mientras no, solamente están asignados». Y: «también
-- hay rubros que se restarían… con un subtotal distinto de órdenes de cambio no
-- aprobadas».
--
-- Los rubros de una orden se crean recién al aprobarla, uno por partida
-- (rubrosDeLaOrden.js). Antes de eso el gasto no tenía a qué apuntar. Ahora
-- apunta a la PARTIDA de la orden:
--
--   · Mientras la orden espera, la asignación tiene la partida y no tiene
--     rubro: el control la muestra aparte, en ámbar, y no suma al total ni a
--     la utilidad.
--   · Al aprobarse, cada rubro nuevo sabe de qué partida salió, y los gastos de
--     esa partida pasan solos a ese rubro. Desde ahí cuentan como cualquier
--     otro gasto.
--   · Si se deshace la aprobación —desaprobar, anular, o aprobar una revisión
--     que la reemplaza— el rubro se va y el gasto vuelve a quedar con su
--     partida, sin rubro. No se pierde: el control lo muestra para reasignar.
--
-- Los dos pasos los hace la base, con un disparador, porque una orden se
-- aprueba por dos puertas: la oficina (aprobarOrden) y el cliente, por su
-- enlace (api/portal.js).
--
-- No cambia ningún monto ni ningún dato existente. Se puede correr más de una vez.

-- A QUÉ PARTIDA VA EL GASTO. Sin «on delete»: una partida con gastos no se
-- borra; la pantalla pide reasignarlos antes, y lo dice.
alter table public.obra_asignaciones
  add column if not exists orden_cambio_linea_id bigint references public.orden_cambio_lineas(id);
create index if not exists obra_asignaciones_linea_oc
  on public.obra_asignaciones (orden_cambio_linea_id) where orden_cambio_linea_id is not null;

comment on column public.obra_asignaciones.orden_cambio_linea_id is
  'La partida de una orden de cambio a la que va este gasto. Sin rubro: la orden todavía no se aprobó (o se deshizo su aprobación). Con rubro: ya se aprobó y el gasto está en el rubro que salió de esa partida.';

-- DE QUÉ PARTIDA SALIÓ CADA RUBRO DE UNA ORDEN. Antes se adivinaba por el
-- texto (rubroDeCadaLinea). Los rubros de órdenes ya aprobadas quedan sin ella.
alter table public.obra_rubros
  add column if not exists orden_cambio_linea_id bigint references public.orden_cambio_lineas(id) on delete set null;
create index if not exists obra_rubros_linea_oc
  on public.obra_rubros (orden_cambio_linea_id) where orden_cambio_linea_id is not null;

comment on column public.obra_rubros.orden_cambio_linea_id is
  'La partida de la orden de cambio de la que salió este rubro al aprobarla.';

-- UN DESTINO POR ASIGNACIÓN: un rubro o una agrupación, como antes, o —sin
-- ninguno de los dos— la partida de una orden que espera su aprobación.
alter table public.obra_asignaciones drop constraint if exists obra_asignaciones_destino;
alter table public.obra_asignaciones add constraint obra_asignaciones_destino check (
  ((obra_rubro_id is not null) <> (obra_actividad_id is not null))
  or (obra_rubro_id is null and obra_actividad_id is null and orden_cambio_linea_id is not null)
);

-- AL APROBAR: el rubro nuevo se lleva los gastos de su partida.
-- AL DESHACER: el rubro se va y los gastos se quedan con su partida.
create or replace function public.gasto_sigue_a_su_partida() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.orden_cambio_linea_id is not null then
      update public.obra_asignaciones set obra_rubro_id = new.id
       where orden_cambio_linea_id = new.orden_cambio_linea_id and obra_rubro_id is null;
    end if;
    return new;
  end if;
  update public.obra_asignaciones set obra_rubro_id = null
   where obra_rubro_id = old.id and orden_cambio_linea_id is not null;
  return old;
end $$;

drop trigger if exists gasto_sigue_a_su_partida_al_aprobar on public.obra_rubros;
create trigger gasto_sigue_a_su_partida_al_aprobar
  after insert on public.obra_rubros
  for each row when (new.orden_cambio_linea_id is not null)
  execute function public.gasto_sigue_a_su_partida();

drop trigger if exists gasto_sigue_a_su_partida_al_deshacer on public.obra_rubros;
create trigger gasto_sigue_a_su_partida_al_deshacer
  before delete on public.obra_rubros
  for each row when (old.orden_cambio_linea_id is not null)
  execute function public.gasto_sigue_a_su_partida();

-- UN GASTO PUESTO DIRECTO EN EL RUBRO DE UNA ORDEN YA APROBADA también guarda
-- su partida: si después se deshace la aprobación, vuelve a ella en vez de
-- quedar apuntando a un rubro que ya no está.
create or replace function public.gasto_anota_su_partida() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.obra_rubro_id is not null and new.orden_cambio_linea_id is null then
    select r.orden_cambio_linea_id into new.orden_cambio_linea_id
      from public.obra_rubros r where r.id = new.obra_rubro_id;
  end if;
  return new;
end $$;

drop trigger if exists gasto_anota_su_partida on public.obra_asignaciones;
create trigger gasto_anota_su_partida
  before insert on public.obra_asignaciones
  for each row execute function public.gasto_anota_su_partida();
