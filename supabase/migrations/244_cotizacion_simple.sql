-- 244 · LA COTIZACIÓN SIMPLE DEL PROYECTO
--
-- Hernán, 29/12/2026: «En presupuestos hay veces que se debe mandar
-- cotizaciones muy simples. No es un presupuesto sino algo de pocas líneas.
-- ¿Usamos el mismo? ¿Puede usarse algo más pequeño adentro de cada proyecto?
-- Luego esa misma aprobada puede pasar a una orden de cambio».
--
-- Un presupuesto es un documento grande (capítulos, utilidad, honorarios) y una
-- orden de cambio es un documento formal: lleva número, argumentos y firmas, y
-- dice «Orden de cambio» antes de que el cliente haya dicho que sí. La
-- cotización simple es el paso de antes: pocas líneas con su precio, un PDF de
-- una hoja y nada más.
--
--   · Vive en el proyecto en obra, junto a sus órdenes de cambio.
--   · Tiene su propia numeración (COT-01, COT-02…): si el cliente dice que no,
--     no gasta un número de orden de cambio.
--   · Su aprobación se marca a mano, con quién y cuándo. La firma formal sigue
--     siendo la de la orden de cambio.
--   · Aprobada, pasa a orden de cambio con sus mismas líneas, y queda anotado
--     en cuál. Mientras no sea una orden de cambio aprobada, no toca el control.
--
-- Son dos tablas nuevas: no cambia ningún dato que ya exista. Se puede correr
-- más de una vez.

create table if not exists public.cotizaciones_simples (
  id              bigserial primary key,
  obra_id         bigint not null references public.obras(id) on delete cascade,
  numero          integer not null,
  titulo          text not null default '',
  para_quien      text,
  para_correo     text,
  fecha           date not null default current_date,
  validez_dias    integer not null default 15 check (validez_dias between 0 and 365),
  iva_pct         numeric(5,2) not null default 15 check (iva_pct between 0 and 100),
  nota            text,
  estado          text not null default 'borrador'
                  check (estado in ('borrador', 'enviada', 'aprobada', 'no_aprobada')),
  -- La última vez que salió, y a quién (un correo, o «WhatsApp»).
  enviada_at      timestamptz,
  enviada_a       text,
  -- Quién anotó la respuesta del cliente, cuándo y qué dijo.
  resuelta_at     timestamptz,
  resuelta_nombre text,
  resuelta_nota   text,
  -- La orden de cambio en que se convirtió. Si esa orden se borra, la
  -- cotización queda y se puede volver a pasar.
  orden_cambio_id bigint references public.ordenes_cambio(id) on delete set null,
  created_by      bigint,
  created_nombre  text,
  created_at      timestamptz not null default now(),
  unique (obra_id, numero)
);

create table if not exists public.cotizacion_simple_lineas (
  id              bigserial primary key,
  cotizacion_id   bigint not null references public.cotizaciones_simples(id) on delete cascade,
  orden           integer not null default 0,
  descripcion     text not null default '',
  unidad          text,
  cantidad        numeric not null default 1,
  precio_unitario numeric not null default 0,
  created_at      timestamptz not null default now()
);

create index if not exists cotizacion_simple_lineas_de on public.cotizacion_simple_lineas (cotizacion_id, orden, id);
create index if not exists cotizaciones_simples_de_la_orden on public.cotizaciones_simples (orden_cambio_id)
  where orden_cambio_id is not null;

comment on table public.cotizaciones_simples is
  'Cotización de pocas líneas dentro de un proyecto en obra. Aprobada, pasa a orden de cambio (orden_cambio_id).';
comment on column public.cotizaciones_simples.estado is
  'borrador · enviada · aprobada · no_aprobada. La aprobación se anota a mano: la firma formal es la de la orden de cambio.';
comment on table public.cotizacion_simple_lineas is 'Las líneas de una cotización simple: qué, cuánto y a qué precio, sin IVA.';

-- La misma regla que las órdenes de cambio, que viven en la misma pantalla:
-- las ve y las toca el equipo que entró a FOREMAN, y nadie de afuera.
do $$
declare t text;
begin
  foreach t in array array['cotizaciones_simples', 'cotizacion_simple_lineas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "equipo foreman" on public.%I', t);
    execute format('create policy "equipo foreman" on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
