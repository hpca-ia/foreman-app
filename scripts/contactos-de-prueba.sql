-- CORREOS Y TELÉFONOS DE PRUEBA EN LA BASE DE PRUEBAS.
--
-- Hernán, 1/12/2026: «reemplaza los correos y teléfonos de clientes,
-- proveedores y externos por direcciones de prueba en la copia (montos y datos
-- de obra intactos). Que el bloqueo de envíos siga, pero como segundo candado».
--
-- Lo corre scripts/refrescar-base.sh, para las dos bases, DENTRO de la misma transacción que
-- carga la copia: en la base de pruebas los contactos reales no se ven nunca,
-- ni un segundo. Si algo falla, se deshace todo y queda como estaba.
--
-- QUÉ SE CAMBIA
--   · Todo correo que no sea del equipo, en cualquier columna de texto, lista o
--     dato estructurado (jsonb): persona-xxxxxxxxxx@pruebas.invalid. «.invalid»
--     está reservado y no existe: ahí no llega nada, aunque falle el bloqueo.
--   · Los teléfonos que no sean del equipo ni de la oficina, por +999 00 xxx
--     xxxx. El 999 no es el código de ningún país. Se buscan en las columnas y
--     campos de teléfono o contacto y, en cualquier texto, si dicen que lo son:
--     «+593…», «Cel: …», «wa.me/…».
--   · El mismo contacto recibe siempre el mismo reemplazo dentro de un
--     refresco, así lo que se cruza por correo o teléfono sigue cruzando.
--
-- QUÉ NO SE TOCA
--   · Números, fechas, llaves y sí/no: solo se miran columnas de texto, listas
--     de texto y jsonb, y en un jsonb los números quedan igual.
--   · Un número suelto de diez dígitos que empieza con 09. PARECE un celular,
--     pero en FOREMAN es una cédula o un RUC: cambiarlo rompería el rol, las
--     facturas y los préstamos.
--   · El equipo (la tabla usuarios y @hcastudio.com) y los datos de la oficina
--     (ajustes_oficina y el membrete). Para ellos protege el bloqueo de envíos.
--
-- Todo lleva su esquema escrito: pg_dump deja el search_path vacío.

set client_min_messages = notice;

-- Al azar en cada refresco: del reemplazo no se puede volver al contacto.
create temporary table contactos_sal on commit drop as select gen_random_uuid()::text as sal;
create temporary table contactos_propios (que text, valor text) on commit drop;

-- ── Reglas ────────────────────────────────────────────────────────────────

create function pg_temp.patron_correo() returns text language sql immutable as $f$
  select '[[:alnum:]._%+''-]+@(?:[[:alnum:]-]+\.)*[[:alnum:]-]*[[:alpha:]][[:alnum:]-]*\.[[:alpha:]]{2,}'
$f$;

-- Un teléfono que se reconoce solo, sin mirar de qué columna es.
create function pg_temp.patron_telefono() returns text language sql immutable as $f$
  select '(?:\+593[ .()-]*(?:[0-9][ .()-]?){7,8}[0-9]'
      || '|(?<=wa\.me/\+?)[0-9]{9,15}|(?<=[?&]phone=\+?)[0-9]{9,15}'
      || '|(?<=\m(?:[Tt]el|[Tt]el[eé]fonos?|[Tt]elfs?|[Tt][Ee][Ll]|[Cc]el|[Cc]elular(?:es)?|[Cc][Ee][Ll]|[Ww]hats?[Aa]pp|[Mm][oó]vil)\.?:? ?)(?:\+?593[ .-]?|\(?0)[0-9 ().-]{6,12}[0-9])(?![0-9])'
$f$;

-- El teléfono sin la forma de escribirlo: 0991234567 = +593 99 123 4567.
create function pg_temp.numero_nacional(t text) returns text language sql immutable as $f$
  select regexp_replace(regexp_replace(t, '\D', '', 'g'), '^(?:(?:00)?593|0)', '')
$f$;

create function pg_temp.correo_de_prueba(c text) returns text language sql stable as $f$
  select case
    -- «Ø12@20cm.según» es un fierro cada 20 cm, no un correo.
    when c ~ '@[0-9]' and c !~* '\.(com|net|org|info|edu|gob|ec|co|es|us)$' then c
    when lower(c) ~ '@(pruebas\.invalid|hcastudio\.com)$' then c
    when exists (select 1 from pg_temp.contactos_propios p where p.que = 'correo' and p.valor = lower(c)) then c
    else 'persona-' || substr(md5((select s.sal from pg_temp.contactos_sal s) || lower(c)), 1, 10) || '@pruebas.invalid'
  end
$f$;

create function pg_temp.telefono_de_prueba(t text) returns text language sql stable as $f$
  select case
    when length(regexp_replace(t, '\D', '', 'g')) < 7 then t
    when regexp_replace(t, '\D', '', 'g') ~ '^99900[0-9]{7}$' then t
    when exists (select 1 from pg_temp.contactos_propios p where p.que = 'telefono' and p.valor = pg_temp.numero_nacional(t)) then t
    -- Escrito solo con dígitos (así los guarda WhatsApp) sigue solo con dígitos.
    when t ~ '^[0-9]+$' then '99900' || n.siete
    else '+999 00 ' || substr(n.siete, 1, 3) || ' ' || substr(n.siete, 4)
  end
  from (select lpad((('x' || substr(md5((select s.sal from pg_temp.contactos_sal s) || pg_temp.numero_nacional(t)), 1, 8))::bit(32)::bigint % 10000000)::text, 7, '0') as siete) n
$f$;

-- Cambia cada pedazo que calza con el patrón y deja lo de alrededor igual.
create function pg_temp.cambiar(v text, patron text, es_correo boolean) returns text language sql stable as $f$
  select string_agg(coalesce(s.parte, '') || coalesce(
           case when es_correo then pg_temp.correo_de_prueba(h.m[1]) else pg_temp.telefono_de_prueba(h.m[1]) end, ''), '' order by s.n)
  from regexp_split_to_table(v, patron) with ordinality as s(parte, n)
  left join regexp_matches(v, patron, 'g') with ordinality as h(m, n) on h.n = s.n
$f$;

-- Qué es una columna o un campo, por su nombre: 'correo', 'telefono' o ''.
create function pg_temp.clase(nombre text) returns text language sql immutable as $f$
  select case
    when nombre ~* '(^|_)(e-?mails?|correos?)$' then 'correo'
    when nombre ~* '(^|_)(tels?|telefonos?|teléfonos?|cel|celular|celulares|movil|móvil|whatsapp|fono|phones?|contactos?)$' then 'telefono'
    else '' end
$f$;

create function pg_temp.sin_contactos(v text, clase text) returns text language plpgsql stable as $f$
declare r text := v;
begin
  if v is null or v !~ '[@0-9]' or left(v, 5) = 'data:' then return v; end if;
  if position('@' in r) > 0 then
    r := pg_temp.cambiar(r, pg_temp.patron_correo(), true);
    -- Una columna de correo con algo mal escrito («ana@empresa») tampoco queda.
    if clase = 'correo' and exists (
      select 1 from regexp_split_to_table(r, '[\s,;<>()]+') x
      where x like '%@%' and lower(x) !~ '@(pruebas\.invalid|hcastudio\.com)$'
        and not exists (select 1 from pg_temp.contactos_propios p where p.que = 'correo' and p.valor = lower(x))
    ) then
      r := 'persona-' || substr(md5((select s.sal from pg_temp.contactos_sal s) || lower(v)), 1, 10) || '@pruebas.invalid';
    end if;
  end if;
  r := pg_temp.cambiar(r, pg_temp.patron_telefono(), false);
  if clase = 'telefono' then
    r := pg_temp.cambiar(r, '[+(]?[0-9](?:[ ().-]{0,2}[0-9]){6,14}', false);
  end if;
  return r;
end $f$;

create function pg_temp.json_sin_contactos(j jsonb, clase text) returns jsonb language plpgsql stable as $f$
begin
  case jsonb_typeof(j)
    when 'string' then return to_jsonb(pg_temp.sin_contactos(j #>> '{}', clase));
    when 'number' then
      return case when clase = 'telefono' and (j #>> '{}') ~ '^[0-9]{7,15}$'
        then to_jsonb(pg_temp.telefono_de_prueba(j #>> '{}')::numeric) else j end;
    when 'array' then
      return coalesce((select jsonb_agg(pg_temp.json_sin_contactos(e.v, clase) order by e.n)
        from jsonb_array_elements(j) with ordinality as e(v, n)), '[]'::jsonb);
    when 'object' then
      return coalesce((select jsonb_object_agg(pg_temp.sin_contactos(e.key, ''),
          -- El membrete es de la oficina. Lo de adentro de «telefonos: {…}» sigue siendo teléfono.
          case when e.key = 'membrete' then e.value
               else pg_temp.json_sin_contactos(e.value, coalesce(nullif(pg_temp.clase(e.key), ''), clase)) end)
        from jsonb_each(j) e), '{}'::jsonb);
    else return j;
  end case;
end $f$;

create function pg_temp.lista_sin_contactos(a text[], clase text) returns text[] language sql stable as $f$
  select case when a is null then null else array(
    select pg_temp.sin_contactos(e.v, clase) from unnest(a) with ordinality as e(v, n) order by e.n) end
$f$;

-- ── Lo que es nuestro ─────────────────────────────────────────────────────

insert into pg_temp.contactos_propios
  select 'correo', lower(btrim(u.email)) from public.usuarios u where coalesce(btrim(u.email), '') <> ''
  union select 'telefono', pg_temp.numero_nacional(u.telefono) from public.usuarios u
    where length(regexp_replace(coalesce(u.telefono, ''), '\D', '', 'g')) >= 7;

insert into pg_temp.contactos_propios
  select 'correo', lower(m[1]) from public.ajustes_oficina a, regexp_matches(a.valor::text, pg_temp.patron_correo(), 'g') m
  union select 'telefono', pg_temp.numero_nacional(m[1]) from public.ajustes_oficina a, regexp_matches(a.valor::text, pg_temp.patron_telefono(), 'g') m;

-- ── El cambio ─────────────────────────────────────────────────────────────

do $$
declare
  col record; tr record; n bigint; quedan bigint; total bigint := 0; cambio text;
begin
  -- Sin disparadores: ponen fechas de cambio y números de trámite, y frenan
  -- lo que se escribe en un libro cerrado. Es un reemplazo, no trabajo nuevo.
  create temporary table contactos_disparadores on commit drop as
    select c.relname::text as tabla, t.tgname::text as nombre
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace s on s.oid = c.relnamespace
    where s.nspname = 'public' and not t.tgisinternal and t.tgenabled = 'O';
  for tr in select * from pg_temp.contactos_disparadores loop
    execute format('alter table public.%I disable trigger %I', tr.tabla, tr.nombre);
  end loop;

  create temporary table contactos_columnas on commit drop as
    select c.relname::text as tabla, a.attname::text as columna, pg_temp.clase(a.attname::text) as clase,
           case when t.typname = 'jsonb' then 'json' when t.typname = '_text' then 'lista' else 'texto' end as forma
    from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace s on s.oid = c.relnamespace
      join pg_type t on t.oid = a.atttypid
    where s.nspname = 'public' and c.relkind in ('r', 'p') and a.attnum > 0 and not a.attisdropped
      and a.attgenerated = '' and t.typname in ('text', 'varchar', 'jsonb', '_text')
      and c.relname not in ('usuarios', 'ajustes_oficina', 'foreman_migraciones');

  for col in select * from pg_temp.contactos_columnas order by tabla, columna loop
    cambio := format(case col.forma
      when 'json' then 'pg_temp.json_sin_contactos(%I, %L)'
      when 'lista' then 'pg_temp.lista_sin_contactos(%I, %L)'
      else 'pg_temp.sin_contactos(%I, %L)' end, col.columna, col.clase);
    execute format('update public.%I set %I = %s where %I is not null and %s is distinct from %I',
      col.tabla, col.columna, cambio, col.columna, cambio, col.columna);
    get diagnostics n = row_count;
    if n > 0 then
      raise notice 'CONTACTOS %.%: % filas', col.tabla, col.columna, n;
      total := total + n;
    end if;
    -- Si quedó alguno, no se guarda nada: ni este cambio ni la copia.
    execute format('select count(*) from public.%I where %I is not null and %s is distinct from %I',
      col.tabla, col.columna, cambio, col.columna) into quedan;
    if quedan > 0 then
      raise exception 'Quedaron contactos sin reemplazar en %.% (% filas). No se guardó nada.', col.tabla, col.columna, quedan;
    end if;
  end loop;

  -- Y una segunda cuenta, por otro camino: en una columna de correo no queda
  -- ninguna dirección que no sea de prueba o del equipo.
  for col in select * from pg_temp.contactos_columnas where clase = 'correo' and forma = 'texto' loop
    execute format('select count(*) from public.%I where %I like ''%%@%%'' and lower(btrim(%I)) !~ ''@(pruebas\.invalid|hcastudio\.com)$''
        and lower(btrim(%I)) not in (select p.valor from pg_temp.contactos_propios p where p.que = ''correo'')',
      col.tabla, col.columna, col.columna, col.columna) into quedan;
    if quedan > 0 then
      raise exception 'Quedaron correos reales en %.% (% filas). No se guardó nada.', col.tabla, col.columna, quedan;
    end if;
  end loop;

  for tr in select * from pg_temp.contactos_disparadores loop
    execute format('alter table public.%I enable trigger %I', tr.tabla, tr.nombre);
  end loop;
  raise notice 'CONTACTOS total: % filas', total;
end $$;

set client_min_messages = warning;
