-- 249 · COTIZACIÓN SIMPLE: ANEXOS Y COSTO · ORDEN DE CAMBIO: LA ACEPTACIÓN DEL CLIENTE
--
-- Hernán, 02/01/2027: «Quiero en las cotizaciones simples poner anexos, eso
-- para que envíe al cliente una foto referencial o un plano. En las mismas
-- cotizaciones simples, agregar el costo para que en beneficios y pérdidas se
-- registre esa ganancia (aunque se podría hacerlo en la orden, una vez
-- aprobada la cotización simple). Se puede en la orden adjuntar la aceptación
-- formal por correo o cualquier medio… como anexo».
--
--   · ANEXOS DE LA COTIZACIÓN: fotos o PDF que salen detrás de la cotización,
--     en el mismo PDF que recibe el cliente.
--   · COSTO DE CADA LÍNEA: lo que le cuesta a la oficina, sin IVA. Es de
--     adentro: no sale en el PDF ni en el correo. Al pasar a orden de cambio va
--     al costo de cada partida, que es donde se mide lo que deja la orden.
--   · ACEPTACIÓN DEL CLIENTE, EN LA ORDEN DE CAMBIO: el correo, la captura o el
--     papel firmado con que el cliente dijo que sí. Queda con la orden; no se le
--     manda a nadie.
--
-- Una columna y dos tablas nuevas: no cambia ningún dato que ya exista. Se
-- puede correr más de una vez. Necesita la 056 (órdenes de cambio) y la 244
-- (cotizaciones simples).

-- ── 1. El costo de cada línea de la cotización ───────────────────────────────

-- Vacío es «no se sabe», que no es lo mismo que cero.
alter table public.cotizacion_simple_lineas add column if not exists costo_unitario numeric;

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conname = 'cotizacion_simple_lineas_costo' and conrelid = 'public.cotizacion_simple_lineas'::regclass) then
    alter table public.cotizacion_simple_lineas add constraint cotizacion_simple_lineas_costo
      check (costo_unitario is null or costo_unitario >= 0);
  end if;
end $$;

comment on column public.cotizacion_simple_lineas.costo_unitario is
  'Lo que le cuesta a la oficina cada unidad, sin IVA. Vacío = no se sabe. No sale en el PDF ni en el correo; al pasar a orden de cambio va al costo de la partida.';

-- ── 2. Los anexos de la cotización ───────────────────────────────────────────

create table if not exists public.cotizacion_simple_anexos (
  id            bigserial primary key,
  cotizacion_id bigint not null references public.cotizaciones_simples(id) on delete cascade,
  orden         integer not null default 0,
  storage_path  text not null,
  nombre        text,
  -- Qué es: «foto referencial», «plano de la cocina». Sale como título de su hoja.
  descripcion   text,
  autor_id      bigint,
  autor_nombre  text,
  created_at    timestamptz not null default now()
);
create index if not exists cotizacion_simple_anexos_de on public.cotizacion_simple_anexos (cotizacion_id, orden, id);

comment on table public.cotizacion_simple_anexos is
  'Fotos o PDF que acompañan a una cotización simple: salen detrás de ella, en el PDF que recibe el cliente. El archivo está en el depósito task-files.';

-- ── 3. La aceptación del cliente, en la orden de cambio ──────────────────────

create table if not exists public.orden_cambio_aceptaciones (
  id           bigserial primary key,
  orden_id     bigint not null references public.ordenes_cambio(id) on delete cascade,
  storage_path text not null,
  nombre       text,
  -- Cómo llegó: «por correo el 3 de enero», «captura de WhatsApp».
  nota         text,
  autor_id     bigint,
  autor_nombre text,
  created_at   timestamptz not null default now()
);
create index if not exists orden_cambio_aceptaciones_de on public.orden_cambio_aceptaciones (orden_id, id);

comment on table public.orden_cambio_aceptaciones is
  'El papel con que el cliente aceptó una orden de cambio por fuera de FOREMAN: el correo, una captura o el papel firmado. Es de la oficina: no va en el PDF de la orden ni se le manda a nadie.';

-- ── 4. Quién entra ───────────────────────────────────────────────────────────

-- La misma regla que las cotizaciones simples y las órdenes de cambio: el
-- equipo con su sesión, y nadie sin ella.
do $$
declare t text;
begin
  foreach t in array array['cotizacion_simple_anexos', 'orden_cambio_aceptaciones'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "equipo foreman" on public.%I', t);
    execute format('create policy "equipo foreman" on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
