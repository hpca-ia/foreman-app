-- 209 · El anticipo de una orden de compra.
--
-- Hernán, 3/12/2026: «si suben una cotización y la ODC solo aprueba un
-- anticipo, eso se podría poner acá también y coteja con el gasto hecho en
-- Control… se puede subir una cotización de 2000 pero solo se debe anticipar,
-- [compras] debe saber qué porcentaje o cantidad anticipar. Así queda atado
-- también cuánto se debe al proveedor».
--
-- Hasta acá la orden se aprobaba por el monto de su cotización y nada decía
-- cuánto de eso se paga al comprar: quien paga lo sabía por un mensaje aparte.
--
-- Se guarda LO QUE SE ESCRIBIÓ: un porcentaje o una cantidad, nunca los dos.
-- Los dos vacíos es lo de siempre: se paga todo. El monto de un porcentaje no
-- se guarda: se calcula sobre el monto de la compra cada vez que se mira, así
-- no queda viejo si después se corrige la cotización. Tampoco se guarda lo
-- pagado ni lo que se debe: salen de los pagos del control.
--
-- No cambia ningún dato existente. Se puede correr más de una vez.

alter table public.compras_solicitudes
  add column if not exists anticipo_pct   numeric(5,2),
  add column if not exists anticipo_monto numeric(14,2);

do $$ begin
  alter table public.compras_solicitudes add constraint compras_anticipo_uno_solo
    check (anticipo_pct is null or anticipo_monto is null);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.compras_solicitudes add constraint compras_anticipo_valido
    check ((anticipo_pct is null or (anticipo_pct > 0 and anticipo_pct < 100))
       and (anticipo_monto is null or anticipo_monto > 0));
exception when duplicate_object then null; end $$;

comment on column public.compras_solicitudes.anticipo_pct is
  'Si la compra se aprueba con un anticipo dicho en porcentaje: cuánto, sobre el monto de la compra. Vacío junto con anticipo_monto: se paga todo.';
comment on column public.compras_solicitudes.anticipo_monto is
  'Si la compra se aprueba con un anticipo dicho en plata: cuánto. Vacío junto con anticipo_pct: se paga todo.';
