-- 235 · Las facturas que el SRI dice que le emitieron a la empresa.
--
-- Hernán, 16/12/2026: «¿para qué se conecta al SRI? ¿Puede verificar si ahí
-- ya estaban las facturas electrónicas y empatar?» y, al proponerle subir el
-- archivo de «Comprobantes electrónicos recibidos» de SRI en línea: «Sí,
-- subir el archivo del SRI».
--
-- La clave de la empresa en SRI en línea no pasa por FOREMAN: el archivo lo
-- baja una persona y lo sube. Cada comprobante queda una vez, por su clave de
-- acceso de 49 dígitos; volver a subir el mismo mes no repite nada. Con esto
-- FOREMAN empata cada documento del control con su factura del SRI.
--
-- Solo crea la tabla. No cambia ningún dato existente. Se puede correr más de
-- una vez.

create table if not exists public.sri_recibidos (
  clave_acceso   text primary key check (clave_acceso ~ '^[0-9]{49}$'),
  tipo           text,            -- factura, nota_credito, nota_debito, liquidacion, retencion, guia
  numero         text,            -- 001-001-000000123
  ruc_emisor     text,
  razon_social   text,
  fecha_emision  date,
  total          numeric(14,2),   -- vacío si el archivo no lo traía
  archivo_nombre text,
  subido_por     bigint,
  subido_nombre  text,
  subido_at      timestamptz not null default now()
);

create index if not exists sri_recibidos_ruc on public.sri_recibidos (ruc_emisor);

comment on table public.sri_recibidos is
  'Los comprobantes electrónicos que el SRI dice que recibió la empresa, del archivo de «Comprobantes electrónicos recibidos» de SRI en línea. Uno por clave de acceso.';

alter table public.sri_recibidos enable row level security;
drop policy if exists "equipo foreman" on public.sri_recibidos;
create policy "equipo foreman" on public.sri_recibidos for all to authenticated using (true) with check (true);
