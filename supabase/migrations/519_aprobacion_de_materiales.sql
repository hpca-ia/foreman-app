-- 519 · La aprobación de materiales (submittals).
--
-- Hernán, 17/12/2026: «siguiente tema de el prompt CDE?» —el 4: «Aprobación de
-- materiales (submittals): ficha técnica o muestra ligada a un rubro, ciclo
-- técnico (aprobado, con observaciones, rechazado, reenviar) y luego, si
-- corresponde, la aprobación del cliente con el mecanismo actual»—. Con el
-- diseño dibujado (docs/cde-diagnostico.md, punto 20) definió además que «la
-- del presupuesto no es siempre la final, esta es la final y que se ejecuta,
-- el presupuesto siempre es referencial»; y el 20/12, a qué programar primero,
-- contestó «Las d[os]»: esta es la primera parte, la aprobación. «Dónde va y
-- cuánto» sobre el plano va en otra migración.
--
-- Hoy un material se aprueba por WhatsApp, mirando una foto o una muestra en
-- la obra, y después nadie sabe qué marca se aprobó ni quién lo dijo. Acá cada
-- material tiene número, su rubro, lo que se presentó, lo que contestó quien
-- lo revisa y, si corresponde, lo que contestó el cliente.
--
-- `materiales`               el material: su número corrido por proyecto
--                            (RBG-MAT-001), el nombre, quién lo revisa, para
--                            cuándo, cómo está, la presentación en vigencia,
--                            si también lo aprueba el cliente y su cantidad
--                            final.
-- `material_rubros`          de qué rubros de la obra es, con el número, el
--                            nombre y la unidad copiados.
-- `material_presentaciones`  cada vez que se presentó: la marca, el modelo, el
--                            proveedor, la muestra y la nota; y su respuesta:
--                            cuál de las cuatro, el texto, quién la dio, por
--                            dónde llegó y quién la anotó.
-- `material_archivos`        la ficha técnica, las fotos y los archivos de
--                            cada presentación y de cada respuesta. Cada uno
--                            es un archivo del proyecto (`proyecto_archivos`,
--                            carpeta «Materiales»), como cada revisión de
--                            Documentos: así lo abre el visor de siempre y se
--                            le puede mostrar al cliente sin copiarlo.
-- `material_movimientos`     la historia.
--
-- NADA SE CORRIGE NI SE BORRA. Una presentación queda como se envió y su
-- respuesta también: si cambia algo, se presenta de nuevo con el mismo número
-- y lo anterior queda a la vista, con su fecha y su firma. Un material que no
-- va se anula, con su motivo, y conserva su número.
--
-- LOS ESTADOS: por presentar → en revisión → aprobado, aprobado con
-- observaciones, para reenviar o rechazado. Desde cualquiera de ellos se
-- presenta de nuevo (vuelve a «en revisión», con la presentación siguiente).
-- «Vencido» no es un estado: es uno en revisión con la fecha pasada, y se
-- calcula al mirar.
--
-- EL CLIENTE no tiene estado acá: se le pide con el mecanismo de siempre (un
-- punto del checklist y el registro `aprobaciones_cliente`, migraciones 187,
-- 188 y 191), y acá queda solo CON QUÉ PUNTO se le pidió. Qué contestó se lee
-- de ese registro al mirar: no se copia, y no se agrega ningún disparador a
-- esa tabla, que es de ADMIN.
--
-- LA CANTIDAD FINAL es la que se ejecuta, y la escribe una persona: la base no
-- calcula ni suma nada. La del presupuesto NO se copia: se lee del rubro cada
-- vez, y es solo una referencia. Ninguna pisa a la otra.
--
-- TODO SE ESCRIBE POR FUNCIONES, todo o nada, como en Consultas (516): el
-- equipo lee las cinco tablas pero no escribe en ellas. Así nadie corrige una
-- respuesta por el costado, el número lo da la base y la historia la escribe
-- la misma función que hace el cambio. Corren con permiso propio (security
-- definer).
--
-- QUIÉN FIRMA: desde la app, la persona de la sesión (`usuario_foreman`, 022),
-- no lo que diga la pantalla. Así «quién la anotó» es cierto. Una sesión que
-- no dice quién es no firma con lo que mande la pantalla: no entra. Y la
-- respuesta escrita acá es de quien revisa: otro del proyecto solo puede
-- anotar la que llegó por otro lado, diciendo por dónde.
--
-- SOBRE QUÉ PRESENTACIÓN: responder, sumar un archivo y pedirle al cliente
-- son sobre UNA presentación, la que la persona tenía a la vista. La pantalla
-- la dice, y si mientras tanto se presentó de nuevo, no entra: nadie aprueba
-- lo que no vio.
--
-- QUIÉN LO VE: el equipo. Quién puede presentar de nuevo, cambiar la fecha o
-- anular —quien lo presentó o quien edita el proyecto— lo cuida la pantalla,
-- como en el resto del CDE.
--
-- SIN DISPARADORES: un respaldo que se restaura escribe las filas tal como
-- estaban. Las formas que no pueden darse quedan en los `check`.
--
-- El externo todavía no entra acá (esa es otra entrega): no hay ninguna regla
-- para `anon`.
--
-- No cambia ninguna tabla de ADMIN: a `leads`, `usuarios`, `obra_rubros`,
-- `proveedores`, `tasks` y `proyecto_archivos` solo los lee. Del rubro y del
-- proveedor guarda el nombre copiado, sin atarlos. Un archivo de un material
-- no se puede borrar desde los archivos del proyecto mientras el material lo
-- use, igual que el de una revisión de Documentos (501). No borra nada. Se
-- puede correr más de una vez.

-- ── 1. Las tablas ────────────────────────────────────────────────────────────

create table if not exists public.materiales (
  id                  bigserial primary key,
  organizacion_id     bigint not null default public.organizacion_actual() references public.organizaciones(id),
  lead_id             bigint not null references public.leads(id) on delete cascade,
  numero              integer not null,
  codigo              text not null,
  nombre              text not null,
  estado              text not null default 'por_presentar',
  -- Si además de la revisión técnica lo aprueba el cliente.
  con_cliente         boolean not null default false,
  -- Quién lo revisa: alguien del equipo, un externo con enlace en el proyecto,
  -- u otra persona, de la que queda el nombre. Se dice al presentar.
  revisor_id          bigint,
  acceso_id           bigint references public.documento_accesos(id) on delete set null,
  revisor_nombre      text,
  revisor_empresa     text,
  -- Para cuándo se necesita la respuesta.
  fecha_limite        date,
  -- La presentación en vigencia. Sin atar: un respaldo escribe tabla por
  -- tabla, y dos tablas atadas entre sí no entran. Con su número de orden,
  -- quién la presentó y cuándo, para que la lista no tenga que ir a buscarla.
  presentacion_id     bigint,
  presentacion_numero integer not null default 0,
  presento_id         bigint,
  presento_nombre     text,
  presentado_at       timestamptz,
  -- Cuándo dejó de esperar la revisión: con eso se sabe si llegó a tiempo.
  respondido_at       timestamptz,
  -- Con qué punto del checklist se le pidió al cliente la presentación en
  -- vigencia. Se vacía al presentar de nuevo: lo nuevo hay que pedírselo otra vez.
  aprobacion_task_id  bigint references public.tasks(id) on delete set null,
  -- La cantidad final, la que se ejecuta: con su unidad, de dónde salió y
  -- quién la dio. «mano»: la escribió una persona. «plano» y «revit» llegan
  -- con las entregas que siguen.
  cantidad_final      numeric(14, 4),
  cantidad_unidad     text,
  cantidad_origen     text,
  cantidad_nota       text,
  cantidad_por        bigint,
  cantidad_nombre     text,
  cantidad_at         timestamptz,
  creado_por          bigint,
  creado_nombre       text,
  created_at          timestamptz not null default now(),
  anulado_por         bigint,
  anulado_nombre      text,
  anulado_at          timestamptz,
  anulado_motivo      text,
  unique (lead_id, numero)
);

create index if not exists materiales_del_proyecto on public.materiales (lead_id, numero);
create index if not exists materiales_de_quien_revisa on public.materiales (revisor_id) where estado = 'en_revision';
create index if not exists materiales_de_quien_presento on public.materiales (presento_id) where estado = 'para_reenviar';

alter table public.materiales drop constraint if exists materiales_numero;
alter table public.materiales add constraint materiales_numero check (numero > 0 and presentacion_numero >= 0);
alter table public.materiales drop constraint if exists materiales_textos;
alter table public.materiales add constraint materiales_textos check (
  length(btrim(nombre)) between 1 and 200
  and (revisor_nombre is null or length(btrim(revisor_nombre)) between 1 and 200)
  and (revisor_empresa is null or length(revisor_empresa) <= 200)
  and (anulado_motivo is null or length(anulado_motivo) <= 1000)
  and (cantidad_nota is null or length(cantidad_nota) <= 500));
-- Una sola persona.
alter table public.materiales drop constraint if exists materiales_quien_revisa;
alter table public.materiales add constraint materiales_quien_revisa check (revisor_id is null or acceso_id is null);
-- Por presentar no tiene presentación; en revisión la tiene, con quién la
-- revisa y para cuándo; con respuesta, además, cuándo llegó; anulado dice por qué.
alter table public.materiales drop constraint if exists materiales_estado;
alter table public.materiales add constraint materiales_estado check (
  case estado
    when 'por_presentar' then presentacion_id is null and anulado_at is null
    when 'en_revision'   then presentacion_id is not null and revisor_nombre is not null and fecha_limite is not null
                              and respondido_at is null and anulado_at is null
    when 'aprobado'                   then presentacion_id is not null and respondido_at is not null and anulado_at is null
    when 'aprobado_con_observaciones' then presentacion_id is not null and respondido_at is not null and anulado_at is null
    when 'para_reenviar'              then presentacion_id is not null and respondido_at is not null and anulado_at is null
    when 'rechazado'                  then presentacion_id is not null and respondido_at is not null and anulado_at is null
    when 'anulado'       then anulado_at is not null and length(btrim(coalesce(anulado_motivo, ''))) > 0
    else false end);
-- La cantidad final va entera o no va: el número, mayor que cero, con su
-- unidad y de dónde salió. (Cada parte dice «is not null»: en un `check`, una
-- comparación con un vacío no da falso, y dejaría pasar una cantidad a medias.)
alter table public.materiales drop constraint if exists materiales_cantidad;
alter table public.materiales add constraint materiales_cantidad check (
  (cantidad_final is null and cantidad_unidad is null and cantidad_origen is null and cantidad_nota is null)
  or (cantidad_final is not null and cantidad_final > 0
      and length(btrim(coalesce(cantidad_unidad, ''))) between 1 and 20
      and cantidad_origen is not null and cantidad_origen in ('mano', 'plano', 'revit')));

create table if not exists public.material_rubros (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  material_id     bigint not null references public.materiales(id) on delete cascade,
  -- El rubro de la obra, sin atar: es de ADMIN. El número, el nombre y la
  -- unidad se copian: el material sigue diciendo de qué rubro era aunque
  -- después cambie el presupuesto. La cantidad NO se copia: se lee cada vez.
  obra_rubro_id   bigint not null,
  rubro_numero    text,
  rubro_nombre    text,
  rubro_unidad    text,
  created_at      timestamptz not null default now(),
  unique (material_id, obra_rubro_id)
);
create index if not exists material_rubros_del_rubro on public.material_rubros (obra_rubro_id);

create table if not exists public.material_presentaciones (
  id                       bigserial primary key,
  organizacion_id          bigint not null default public.organizacion_actual() references public.organizaciones(id),
  material_id              bigint not null references public.materiales(id) on delete cascade,
  numero                   integer not null,
  -- Lo que se presenta. La marca, el modelo y el proveedor son de la
  -- presentación y no del material: si se rechaza una marca, la siguiente
  -- propone otra y la historia dice cuál fue cada una.
  marca                    text,
  modelo                   text,
  proveedor_id             bigint,
  proveedor_nombre         text,
  muestra                  boolean not null default false,
  muestra_donde            text,
  nota                     text,
  -- A quién se le presentó y para cuándo: se copian del material, para que
  -- cada presentación diga quién la revisó aunque la siguiente la revise otro.
  revisor_nombre           text,
  revisor_empresa          text,
  fecha_limite             date,
  presentado_por           bigint,
  presentado_nombre        text,
  created_at               timestamptz not null default now(),
  -- La respuesta: cuál de las cuatro, el texto, quién la dio, por dónde llegó
  -- y quién la anotó. «foreman»: la escribió acá quien revisa.
  respuesta                text,
  respuesta_texto          text,
  respuesta_de_nombre      text,
  respuesta_de_empresa     text,
  respuesta_por_donde      text,
  respuesta_anotada_por    bigint,
  respuesta_anotada_nombre text,
  respuesta_at             timestamptz,
  -- Dejó de ser la que vale: se presentó otra después.
  reemplazada_at           timestamptz,
  -- Con qué punto del checklist se le pidió al cliente ESTA presentación.
  aprobacion_task_id       bigint references public.tasks(id) on delete set null,
  pedido_al_cliente_por    bigint,
  pedido_al_cliente_nombre text,
  pedido_al_cliente_at     timestamptz,
  unique (material_id, numero)
);
create index if not exists material_presentaciones_del_material on public.material_presentaciones (material_id, numero);

alter table public.material_presentaciones drop constraint if exists material_presentaciones_forma;
alter table public.material_presentaciones add constraint material_presentaciones_forma check (
  numero > 0
  and (marca is null or length(marca) <= 200)
  and (modelo is null or length(modelo) <= 200)
  and (proveedor_nombre is null or length(proveedor_nombre) <= 200)
  and (muestra_donde is null or length(muestra_donde) <= 300)
  and (nota is null or length(nota) <= 6000));
-- La respuesta va entera o no va. El texto es obligatorio salvo en «aprobado».
alter table public.material_presentaciones drop constraint if exists material_presentaciones_respuesta;
alter table public.material_presentaciones add constraint material_presentaciones_respuesta check (
  (respuesta is null and respuesta_texto is null and respuesta_de_nombre is null and respuesta_de_empresa is null
   and respuesta_por_donde is null and respuesta_anotada_por is null and respuesta_anotada_nombre is null and respuesta_at is null)
  or (respuesta is not null and respuesta in ('aprobado', 'aprobado_con_observaciones', 'reenviar', 'rechazado')
      and respuesta_at is not null
      and length(btrim(coalesce(respuesta_de_nombre, ''))) between 1 and 200
      and respuesta_por_donde is not null and respuesta_por_donde in ('foreman', 'whatsapp', 'telefono', 'correo', 'obra', 'reunion', 'otro')
      and (respuesta_texto is null or length(respuesta_texto) <= 6000)
      and (respuesta = 'aprobado' or length(btrim(coalesce(respuesta_texto, ''))) > 0)));

create table if not exists public.material_archivos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  material_id     bigint not null references public.materiales(id) on delete cascade,
  presentacion_id bigint not null references public.material_presentaciones(id) on delete cascade,
  -- De la presentación (la ficha, las fotos) o de su respuesta (la captura
  -- del WhatsApp, la ficha con anotaciones).
  de_la_respuesta boolean not null default false,
  -- El archivo, en `proyecto_archivos`. Mientras un material lo use, no se
  -- borra desde los archivos del proyecto (como el de una revisión, 501). Se
  -- comprueba AL TERMINAR TODO EL CAMBIO («deferrable initially deferred») y
  -- no en el momento: así, si un día se borra el proyecto entero, sus
  -- materiales y sus archivos se van juntos y esta regla no lo traba. Probado
  -- en seco el 22/12/2026: comprobada en el momento («restrict» o «no action»
  -- a secas), borrar el proyecto fallaba, porque los archivos se van antes
  -- que los materiales.
  archivo_id      bigint not null unique references public.proyecto_archivos(id) on delete no action deferrable initially deferred,
  subido_por      bigint,
  subido_nombre   text,
  created_at      timestamptz not null default now()
);
create index if not exists material_archivos_del_material on public.material_archivos (material_id);

create table if not exists public.material_movimientos (
  id              bigserial primary key,
  organizacion_id bigint not null default public.organizacion_actual() references public.organizaciones(id),
  material_id     bigint not null references public.materiales(id) on delete cascade,
  que             text not null,
  de              text,
  a               text,
  detalle         text,
  autor_id        bigint,
  autor_nombre    text,
  created_at      timestamptz not null default now()
);
create index if not exists material_movimientos_del_material on public.material_movimientos (material_id, created_at);

alter table public.material_movimientos drop constraint if exists material_movimientos_que;
alter table public.material_movimientos add constraint material_movimientos_que check (
  que in ('creado', 'nombre', 'rubros', 'presentado', 'respuesta', 'revisor', 'fecha', 'con_cliente', 'pedido_al_cliente',
          'cantidad', 'anulado', 'aviso'));

-- ── 2. Quién llama, quién firma y qué se toma ────────────────────────────────

-- ¿Quien llama es una persona del equipo, desde la app? El servidor —que en
-- otra entrega anotará lo que responde un externo— no lo es.
create or replace function public.material_desde_la_app() returns boolean
  language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'authenticated';
$$;

-- Quién firma: desde la app, la persona de la sesión, con su nombre de la
-- lista del equipo, y NUNCA lo que diga la pantalla: una sesión que no dice
-- quién es, o de alguien que ya no está en el equipo, no firma. Fuera de la
-- app —el servidor, una conexión directa—, lo que diga quien llama. La sesión
-- se mira SOLO si quien llama viene de la app: una conexión directa puede no
-- traer ninguna.
create or replace function public.material_firma(p_autor_id bigint, p_autor_nombre text, out id bigint, out nombre text)
  language plpgsql stable security definer set search_path = public as $$
declare
  yo bigint;
begin
  if public.material_desde_la_app() then
    yo := public.usuario_foreman();
    select u.id, u.nombre into id, nombre from public.usuarios u where u.id = yo and u.activo is not false;
    if not found then
      raise exception 'No se pudo saber quién sos por tu sesión: salí y volvé a entrar con tu PIN.';
    end if;
  else
    id := p_autor_id;
    nombre := nullif(btrim(coalesce(p_autor_nombre, '')), '');
  end if;
end;
$$;

-- Responder, sumar un archivo y pedirle al cliente son sobre UNA presentación:
-- la que la persona tenía a la vista. Si mientras tanto se presentó de nuevo,
-- lo que iba a hacer era sobre otra cosa: no entra, y se le dice. Desde la app
-- la pantalla la dice siempre.
create or replace function public.material_misma_presentacion(p_vigente bigint, p_vista bigint) returns void
  language plpgsql as $$
begin
  if p_vista is null then
    if public.material_desde_la_app() then
      raise exception 'Falta decir sobre qué presentación es. Cerrá el material y volvé a abrirlo.';
    end if;
    return;
  end if;
  if p_vista is distinct from p_vigente then
    raise exception 'El material se presentó de nuevo mientras lo tenías abierto: lo que estabas viendo ya no es lo que vale. Miralo de nuevo antes de seguir.';
  end if;
end;
$$;

-- El material, tomado para cambiarlo: con candado, así dos personas a la vez
-- pasan de a una.
create or replace function public.material_tomar(p_material bigint) returns public.materiales
  language plpgsql security definer set search_path = public as $$
declare
  m public.materiales;
begin
  select * into m from public.materiales x where x.id = p_material for update;
  if not found then raise exception 'No se encontró el material.'; end if;
  return m;
end;
$$;

-- Quién lo revisa, comprobado: alguien del equipo que sigue activo, un externo
-- con enlace en ese proyecto, u otra persona por su nombre.
create or replace function public.material_quien_revisa(p_lead_id bigint, p_revisor_id bigint, p_acceso_id bigint, p_nombre text, p_empresa text,
  out o_revisor_id bigint, out o_acceso_id bigint, out o_nombre text, out o_empresa text)
  language plpgsql stable security definer set search_path = public as $$
begin
  if p_revisor_id is not null and p_acceso_id is not null then
    raise exception 'El material lo revisa una sola persona.';
  end if;
  if p_revisor_id is not null then
    select u.id, u.nombre into o_revisor_id, o_nombre from public.usuarios u where u.id = p_revisor_id and u.activo is not false;
    if not found then raise exception 'Esa persona ya no está en el equipo.'; end if;
  elsif p_acceso_id is not null then
    select a.id, a.nombre, nullif(btrim(coalesce(a.empresa, '')), '') into o_acceso_id, o_nombre, o_empresa
      from public.documento_accesos a where a.id = p_acceso_id and a.lead_id = p_lead_id;
    if not found then raise exception 'Ese externo no tiene enlace en este proyecto.'; end if;
  else
    o_nombre := nullif(left(btrim(coalesce(p_nombre, '')), 200), '');
    o_empresa := nullif(left(btrim(coalesce(p_empresa, '')), 200), '');
  end if;
  if o_nombre is null then raise exception 'Falta quién lo revisa.'; end if;
end;
$$;

-- La historia: una línea por cada cosa que pasó.
create or replace function public.material_anota(p_material bigint, p_que text, p_de text, p_a text, p_detalle text, p_autor_id bigint, p_autor_nombre text)
  returns void language sql security definer set search_path = public as $$
  insert into public.material_movimientos (material_id, que, de, a, detalle, autor_id, autor_nombre)
  values (p_material, p_que, p_de, p_a, nullif(btrim(coalesce(p_detalle, '')), ''), p_autor_id, p_autor_nombre);
$$;

-- Por qué un material en ese estado no admite lo que se le pide.
create or replace function public.material_no_admite(p_estado text) returns text
  language sql immutable as $$
  select case p_estado
    when 'anulado'       then 'El material está anulado.'
    when 'por_presentar' then 'El material todavía no se presentó.'
    when 'en_revision'   then 'El material está en revisión: todavía no tiene respuesta.'
    else 'El material ya tiene respuesta: si cambia algo, se presenta de nuevo.' end;
$$;

-- Los rubros que se piden, comprobados: cada uno tiene que ser de la obra de
-- ese proyecto. Devuelve lo que se copia de cada uno.
create or replace function public.material_rubros_de(p_lead_id bigint, p_rubros bigint[])
  returns table (obra_rubro_id bigint, rubro_numero text, rubro_nombre text, rubro_unidad text)
  language plpgsql stable security definer set search_path = public as $$
declare
  pedidos bigint[] := array(select distinct x from unnest(coalesce(p_rubros, '{}'::bigint[])) x where x is not null);
  hay     integer;
begin
  if coalesce(array_length(pedidos, 1), 0) = 0 then return; end if;
  if array_length(pedidos, 1) > 60 then raise exception 'Son demasiados rubros para un solo material.'; end if;
  select count(*) into hay
    from public.obra_rubros r join public.leads l on l.obra_id = r.obra_id
   where l.id = p_lead_id and r.id = any (pedidos);
  if hay <> array_length(pedidos, 1) then raise exception 'Alguno de esos rubros no es de la obra de este proyecto.'; end if;
  return query
    select r.id, nullif(btrim(coalesce(r.numero::text, '')), ''), left(btrim(coalesce(r.descripcion, '')), 300), nullif(left(btrim(coalesce(r.unidad, '')), 20), '')
      from public.obra_rubros r join public.leads l on l.obra_id = r.obra_id
     where l.id = p_lead_id and r.id = any (pedidos)
     order by r.capitulo_orden nulls last, r.orden nulls last, r.id;
end;
$$;

-- ── 3. Anotar un material ────────────────────────────────────────────────────

-- Con el nombre alcanza: queda «por presentar». Sirve para armar, al empezar
-- la obra, la lista de lo que habrá que aprobar.
create or replace function public.material_nuevo(
  p_lead_id      bigint,
  p_nombre       text,
  p_rubros       bigint[] default null,
  p_con_cliente  boolean  default false,
  p_autor_id     bigint   default null,
  p_autor_nombre text     default null
) returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m        public.materiales;
  firma    record;
  la_sigla text;
  n        integer;
begin
  if length(btrim(coalesce(p_nombre, ''))) = 0 then raise exception 'Falta el nombre del material.'; end if;
  if not exists (select 1 from public.leads l where l.id = p_lead_id) then raise exception 'No se encontró el proyecto.'; end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);

  -- Uno por vez en cada proyecto: así el número no se repite ni saltea.
  perform pg_advisory_xact_lock(hashtext('materiales'), p_lead_id::integer);
  select coalesce(max(x.numero), 0) + 1 into n from public.materiales x where x.lead_id = p_lead_id;
  select p.sigla into la_sigla from public.documento_proyectos p where p.lead_id = p_lead_id;

  insert into public.materiales (lead_id, numero, codigo, nombre, con_cliente, creado_por, creado_nombre)
  values (p_lead_id, n, coalesce(nullif(btrim(coalesce(la_sigla, '')), ''), 'PR' || p_lead_id) || '-MAT-' || lpad(n::text, greatest(3, length(n::text)), '0'),
          left(btrim(p_nombre), 200), coalesce(p_con_cliente, false), firma.id, firma.nombre)
  returning * into m;

  insert into public.material_rubros (material_id, obra_rubro_id, rubro_numero, rubro_nombre, rubro_unidad)
  select m.id, r.obra_rubro_id, r.rubro_numero, r.rubro_nombre, r.rubro_unidad from public.material_rubros_de(p_lead_id, p_rubros) r;

  perform public.material_anota(m.id, 'creado', null, null, null, firma.id, firma.nombre);
  return m;
end;
$$;

-- El nombre se corrige mientras no se presentó: después es lo que se revisó.
create or replace function public.material_renombrar(p_material bigint, p_nombre text, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  firma  record;
  estaba text;
  nuevo  text := left(btrim(coalesce(p_nombre, '')), 200);
begin
  m := public.material_tomar(p_material);
  if m.estado <> 'por_presentar' then raise exception 'El nombre se cambia mientras el material no se presentó.'; end if;
  if length(nuevo) = 0 then raise exception 'Falta el nombre del material.'; end if;
  if nuevo = m.nombre then return m; end if;
  estaba := m.nombre;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.materiales set nombre = nuevo where id = m.id returning * into m;
  perform public.material_anota(m.id, 'nombre', estaba, nuevo, null, firma.id, firma.nombre);
  return m;
end;
$$;

-- De qué rubros es: se reemplaza la lista entera. En la historia quedan los
-- números de antes y los de ahora.
create or replace function public.material_poner_rubros(p_material bigint, p_rubros bigint[], p_autor_id bigint default null, p_autor_nombre text default null)
returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  firma  record;
  antes  text;
  ahora  text;
  iguales boolean;
  -- Sin vacíos: con uno solo en la lista, «no está entre estos» no daría ni sí ni no, y no se quitaría ninguno.
  pedidos bigint[] := array(select distinct x from unnest(coalesce(p_rubros, '{}'::bigint[])) x where x is not null);
begin
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  -- Comprueba que sean de la obra antes de tocar nada.
  perform 1 from public.material_rubros_de(m.lead_id, pedidos);
  select not exists (select 1 from (select r.obra_rubro_id from public.material_rubros r where r.material_id = m.id) a
                      full join (select n.obra_rubro_id from public.material_rubros_de(m.lead_id, pedidos) n) b using (obra_rubro_id)
                      where a.obra_rubro_id is null or b.obra_rubro_id is null) into iguales;
  if iguales then return m; end if;
  select string_agg(coalesce(r.rubro_numero, '—'), ', ' order by r.id) into antes from public.material_rubros r where r.material_id = m.id;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  delete from public.material_rubros r
   where r.material_id = m.id and not (r.obra_rubro_id = any (pedidos));
  insert into public.material_rubros (material_id, obra_rubro_id, rubro_numero, rubro_nombre, rubro_unidad)
  select m.id, n.obra_rubro_id, n.rubro_numero, n.rubro_nombre, n.rubro_unidad from public.material_rubros_de(m.lead_id, pedidos) n
  on conflict (material_id, obra_rubro_id) do nothing;
  select string_agg(coalesce(r.rubro_numero, '—'), ', ' order by r.id) into ahora from public.material_rubros r where r.material_id = m.id;
  perform public.material_anota(m.id, 'rubros', antes, ahora, null, firma.id, firma.nombre);
  return m;
end;
$$;

-- Si también lo aprueba el cliente. Una vez que se le pidió —por la
-- presentación en vigencia o por una anterior—, no se cambia: el pedido ya
-- salió, y lo que el cliente contestó no se deja de lado destildando.
create or replace function public.material_con_cliente(p_material bigint, p_con boolean, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m     public.materiales;
  firma record;
  con   boolean := coalesce(p_con, false);
begin
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  if con = m.con_cliente then return m; end if;
  if m.aprobacion_task_id is not null
     or exists (select 1 from public.material_presentaciones x where x.material_id = m.id and x.pedido_al_cliente_at is not null) then
    raise exception 'Ya se le pidió al cliente que lo apruebe: eso no se cambia.';
  end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.materiales set con_cliente = con where id = m.id returning * into m;
  perform public.material_anota(m.id, 'con_cliente', null, case when con then 'si' else 'no' end, null, firma.id, firma.nombre);
  return m;
end;
$$;

-- ── 4. Presentar, y presentar de nuevo ───────────────────────────────────────

-- Una presentación: la primera, o la que sigue. Dice quién la revisa y para
-- cuándo, y deja el material «en revisión». La anterior —con respuesta o sin
-- ella— queda a la vista, marcada como reemplazada.
create or replace function public.material_presentar(
  p_material         bigint,
  p_fecha_limite     date,
  p_revisor_id       bigint  default null,
  p_acceso_id        bigint  default null,
  p_revisor_nombre   text    default null,
  p_revisor_empresa  text    default null,
  p_marca            text    default null,
  p_modelo           text    default null,
  p_proveedor_id     bigint  default null,
  p_proveedor_nombre text    default null,
  p_muestra          boolean default false,
  p_muestra_donde    text    default null,
  p_nota             text    default null,
  p_autor_id         bigint  default null,
  p_autor_nombre     text    default null
) returns public.material_presentaciones
language plpgsql security definer set search_path = public
as $$
declare
  m         public.materiales;
  p         public.material_presentaciones;
  firma     record;
  quien     record;
  proveedor text := nullif(left(btrim(coalesce(p_proveedor_nombre, '')), 200), '');
  n         integer;
begin
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  if p_fecha_limite is null then raise exception 'Falta para cuándo se necesita la respuesta.'; end if;
  select * into quien from public.material_quien_revisa(m.lead_id, p_revisor_id, p_acceso_id, p_revisor_nombre, p_revisor_empresa);
  if p_proveedor_id is not null then
    select v.nombre into proveedor from public.proveedores v where v.id = p_proveedor_id;
    if not found then raise exception 'Ese proveedor ya no está en la lista.'; end if;
  end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);

  select coalesce(max(x.numero), 0) + 1 into n from public.material_presentaciones x where x.material_id = m.id;
  update public.material_presentaciones set reemplazada_at = now() where material_id = m.id and reemplazada_at is null;

  insert into public.material_presentaciones
    (material_id, numero, marca, modelo, proveedor_id, proveedor_nombre, muestra, muestra_donde, nota,
     revisor_nombre, revisor_empresa, fecha_limite, presentado_por, presentado_nombre)
  values
    (m.id, n, nullif(left(btrim(coalesce(p_marca, '')), 200), ''), nullif(left(btrim(coalesce(p_modelo, '')), 200), ''),
     p_proveedor_id, proveedor, coalesce(p_muestra, false),
     case when coalesce(p_muestra, false) then nullif(left(btrim(coalesce(p_muestra_donde, '')), 300), '') end,
     nullif(left(btrim(coalesce(p_nota, '')), 6000), ''),
     quien.o_nombre, quien.o_empresa, p_fecha_limite, firma.id, firma.nombre)
  returning * into p;

  update public.materiales
     set estado = 'en_revision', revisor_id = quien.o_revisor_id, acceso_id = quien.o_acceso_id, revisor_nombre = quien.o_nombre,
         revisor_empresa = quien.o_empresa, fecha_limite = p_fecha_limite,
         presentacion_id = p.id, presentacion_numero = p.numero, presento_id = firma.id, presento_nombre = firma.nombre, presentado_at = p.created_at,
         respondido_at = null, aprobacion_task_id = null
   where id = m.id;

  perform public.material_anota(m.id, 'presentado', m.estado, quien.o_nombre, p.numero::text || '|' || to_char(p_fecha_limite, 'YYYY-MM-DD'), firma.id, firma.nombre);
  return p;
end;
$$;

-- ── 5. La respuesta de quien revisa ──────────────────────────────────────────

-- Una de las cuatro: aprobado, aprobado con observaciones, reenviar o
-- rechazado. La escribe acá quien lo revisa; si llegó por otro lado
-- —WhatsApp, teléfono, mirando la muestra en la obra—, la anota cualquiera del
-- proyecto y queda quién la dio, por dónde y quién la anotó. No se corrige:
-- si cambia, se presenta de nuevo.
create or replace function public.material_responder(
  p_material     bigint,
  p_respuesta    text,
  p_texto        text   default null,
  p_de_nombre    text   default null,
  p_de_empresa   text   default null,
  p_por_donde    text   default 'foreman',
  p_autor_id     bigint default null,
  p_autor_nombre text   default null,
  p_presentacion bigint default null
) returns public.material_presentaciones
language plpgsql security definer set search_path = public
as $$
declare
  m     public.materiales;
  p     public.material_presentaciones;
  firma record;
  por   text := coalesce(nullif(btrim(coalesce(p_por_donde, '')), ''), 'foreman');
  dicho text := nullif(left(btrim(coalesce(p_texto, '')), 6000), '');
  quien text := nullif(left(btrim(coalesce(p_de_nombre, '')), 200), '');
  donde text := nullif(left(btrim(coalesce(p_de_empresa, '')), 200), '');
begin
  m := public.material_tomar(p_material);
  if m.estado <> 'en_revision' then raise exception '%', public.material_no_admite(m.estado); end if;
  perform public.material_misma_presentacion(m.presentacion_id, p_presentacion);
  if p_respuesta is null or p_respuesta not in ('aprobado', 'aprobado_con_observaciones', 'reenviar', 'rechazado') then
    raise exception 'La respuesta es una de las cuatro: aprobado, aprobado con observaciones, reenviar o rechazado.';
  end if;
  if por not in ('foreman', 'whatsapp', 'telefono', 'correo', 'obra', 'reunion', 'otro') then raise exception 'Falta por dónde llegó la respuesta.'; end if;
  if dicho is null and p_respuesta <> 'aprobado' then
    raise exception '%', case p_respuesta when 'aprobado_con_observaciones' then 'Faltan las observaciones.'
                                           when 'reenviar' then 'Falta qué hay que corregir o completar.'
                                           else 'Falta por qué se rechaza.' end;
  end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  if por = 'foreman' then
    -- Escrita acá, es de quien revisa. Otro del proyecto anota la que llegó por otro lado.
    if public.material_desde_la_app() and m.revisor_id is distinct from firma.id then
      raise exception 'Acá responde quien lo revisa. Si la respuesta llegó por otro lado, anotá por dónde llegó.';
    end if;
    quien := coalesce(firma.nombre, quien, m.revisor_nombre);
    donde := null;
  elsif quien is null then
    quien := m.revisor_nombre;
    donde := m.revisor_empresa;
  end if;

  update public.material_presentaciones
     set respuesta = p_respuesta, respuesta_texto = dicho, respuesta_de_nombre = quien, respuesta_de_empresa = donde,
         respuesta_por_donde = por, respuesta_anotada_por = firma.id, respuesta_anotada_nombre = firma.nombre, respuesta_at = now()
   where id = m.presentacion_id and respuesta is null
  returning * into p;
  if not found then raise exception 'Esa presentación ya tiene respuesta.'; end if;

  update public.materiales
     set estado = case p_respuesta when 'reenviar' then 'para_reenviar' else p_respuesta end, respondido_at = p.respuesta_at
   where id = m.id;

  perform public.material_anota(m.id, 'respuesta', p.numero::text, p_respuesta, quien || '|' || por, firma.id, firma.nombre);
  return p;
end;
$$;

-- ── 6. Quién lo revisa y para cuándo, mientras está en revisión ──────────────

create or replace function public.material_cambiar_revisor(
  p_material        bigint,
  p_revisor_id      bigint default null,
  p_acceso_id       bigint default null,
  p_revisor_nombre  text   default null,
  p_revisor_empresa text   default null,
  p_autor_id        bigint default null,
  p_autor_nombre    text   default null
) returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  firma  record;
  quien  record;
  estaba text;
begin
  m := public.material_tomar(p_material);
  if m.estado <> 'en_revision' then raise exception 'Quién lo revisa se cambia mientras el material está en revisión.'; end if;
  select * into quien from public.material_quien_revisa(m.lead_id, p_revisor_id, p_acceso_id, p_revisor_nombre, p_revisor_empresa);
  if quien.o_revisor_id is not distinct from m.revisor_id and quien.o_acceso_id is not distinct from m.acceso_id
     and quien.o_nombre = m.revisor_nombre and quien.o_empresa is not distinct from m.revisor_empresa then
    return m;
  end if;
  estaba := m.revisor_nombre;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.materiales
     set revisor_id = quien.o_revisor_id, acceso_id = quien.o_acceso_id, revisor_nombre = quien.o_nombre, revisor_empresa = quien.o_empresa
   where id = m.id returning * into m;
  update public.material_presentaciones set revisor_nombre = quien.o_nombre, revisor_empresa = quien.o_empresa where id = m.presentacion_id;
  perform public.material_anota(m.id, 'revisor', estaba, m.revisor_nombre, null, firma.id, firma.nombre);
  return m;
end;
$$;

create or replace function public.material_cambiar_fecha(p_material bigint, p_fecha_limite date, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  firma  record;
  estaba date;
begin
  m := public.material_tomar(p_material);
  if m.estado <> 'en_revision' then raise exception 'La fecha se cambia mientras el material está en revisión.'; end if;
  if p_fecha_limite is null then raise exception 'Falta para cuándo se necesita la respuesta.'; end if;
  if p_fecha_limite = m.fecha_limite then return m; end if;
  estaba := m.fecha_limite;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.materiales set fecha_limite = p_fecha_limite where id = m.id returning * into m;
  update public.material_presentaciones set fecha_limite = p_fecha_limite where id = m.presentacion_id;
  perform public.material_anota(m.id, 'fecha', to_char(estaba, 'YYYY-MM-DD'), to_char(p_fecha_limite, 'YYYY-MM-DD'), null, firma.id, firma.nombre);
  return m;
end;
$$;

-- ── 7. El cliente ────────────────────────────────────────────────────────────

-- Queda anotado con qué punto del checklist se le pidió al cliente que apruebe
-- la presentación en vigencia. El pedido en sí lo arma la pantalla con lo que
-- FOREMAN ya tiene (el punto, sus archivos y el registro de aprobaciones).
-- Solo después de la aprobación técnica, y solo en un material marcado
-- «también lo aprueba el cliente».
create or replace function public.material_pedido_al_cliente(
  p_material     bigint,
  p_task_id      bigint,
  p_hasta        date   default null,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null,
  p_presentacion bigint default null
) returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m     public.materiales;
  firma record;
begin
  m := public.material_tomar(p_material);
  if m.estado not in ('aprobado', 'aprobado_con_observaciones') then
    raise exception 'Al cliente se le pide después de la aprobación de quien lo revisa.';
  end if;
  if not m.con_cliente then raise exception 'Este material no está marcado para que lo apruebe el cliente.'; end if;
  perform public.material_misma_presentacion(m.presentacion_id, p_presentacion);
  if p_task_id is null or not exists (select 1 from public.tasks t where t.id = p_task_id and t.lead_id = m.lead_id) then
    raise exception 'Ese punto no es del checklist de este proyecto.';
  end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.material_presentaciones
     set aprobacion_task_id = p_task_id, pedido_al_cliente_por = firma.id, pedido_al_cliente_nombre = firma.nombre, pedido_al_cliente_at = now()
   where id = m.presentacion_id;
  update public.materiales set aprobacion_task_id = p_task_id where id = m.id returning * into m;
  perform public.material_anota(m.id, 'pedido_al_cliente', null, m.presentacion_numero::text, to_char(p_hasta, 'YYYY-MM-DD'), firma.id, firma.nombre);
  return m;
end;
$$;

-- ── 8. La cantidad final ─────────────────────────────────────────────────────

-- La que se ejecuta, escrita por una persona, con su unidad. Vacía, se quita.
-- En la historia quedan el antes y el después, como datos: la pantalla los dice.
create or replace function public.material_cantidad(
  p_material     bigint,
  p_cantidad     numeric,
  p_unidad       text   default null,
  p_nota         text   default null,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  firma  record;
  cuanto numeric(14, 4) := nullif(round(p_cantidad, 4), 0);
  unidad text := nullif(left(btrim(coalesce(p_unidad, '')), 20), '');
  nota   text := nullif(left(btrim(coalesce(p_nota, '')), 500), '');
  antes  jsonb;
  ahora  jsonb;
  ultimo public.material_movimientos;
begin
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  if cuanto is not null and cuanto < 0 then raise exception 'La cantidad no puede ser negativa.'; end if;
  if cuanto is not null and unidad is null then raise exception 'Falta la unidad de la cantidad.'; end if;
  -- Sin número no queda nada: ni la unidad ni la nota.
  if cuanto is null then unidad := null; nota := null; end if;
  if m.cantidad_final is not distinct from cuanto and m.cantidad_unidad is not distinct from unidad and m.cantidad_nota is not distinct from nota
     and (cuanto is null or m.cantidad_origen = 'mano') then
    return m;
  end if;
  antes := jsonb_build_object('cantidad', m.cantidad_final, 'unidad', m.cantidad_unidad, 'origen', m.cantidad_origen);
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.materiales
     set cantidad_final = cuanto, cantidad_unidad = unidad, cantidad_nota = nota,
         cantidad_origen = case when cuanto is null then null else 'mano' end,
         cantidad_por = case when cuanto is null then null else firma.id end,
         cantidad_nombre = case when cuanto is null then null else firma.nombre end,
         cantidad_at = case when cuanto is null then null else now() end
   where id = m.id returning * into m;
  ahora := jsonb_build_object('cantidad', m.cantidad_final, 'unidad', m.cantidad_unidad, 'origen', m.cantidad_origen);
  -- Se guarda sola, mientras se escribe: primero el número, después la unidad,
  -- después la nota. Lo que la misma persona cambia de seguido es UNA línea de
  -- la historia —de dónde partió y en qué quedó— y no una por paso.
  select * into ultimo from public.material_movimientos where material_id = m.id order by id desc limit 1;
  if ultimo.que = 'cantidad' and ultimo.autor_id is not distinct from firma.id and ultimo.created_at > now() - interval '10 minutes' then
    update public.material_movimientos set a = ahora::text, detalle = nota where id = ultimo.id;
  else
    perform public.material_anota(m.id, 'cantidad', antes::text, ahora::text, nota, firma.id, firma.nombre);
  end if;
  return m;
end;
$$;

-- ── 9. Los archivos ──────────────────────────────────────────────────────────

-- Une un archivo del proyecto —ya subido y anotado en `proyecto_archivos`— a
-- la presentación en vigencia, o a su respuesta. A la presentación se le
-- agregan mientras nadie respondió; a la respuesta, cuando ya la tiene.
-- Ninguno se quita.
create or replace function public.material_adjuntar(
  p_material        bigint,
  p_archivo_id      bigint,
  p_de_la_respuesta boolean default false,
  p_autor_id        bigint  default null,
  p_autor_nombre    text    default null,
  p_presentacion    bigint  default null
) returns public.material_archivos
language plpgsql security definer set search_path = public
as $$
declare
  m     public.materiales;
  a     public.material_archivos;
  firma record;
  de_r  boolean := coalesce(p_de_la_respuesta, false);
begin
  m := public.material_tomar(p_material);
  if m.estado in ('anulado', 'por_presentar') then raise exception '%', public.material_no_admite(m.estado); end if;
  if de_r and m.estado = 'en_revision' then raise exception '%', public.material_no_admite(m.estado); end if;
  if not de_r and m.estado <> 'en_revision' then
    raise exception 'La presentación ya tuvo respuesta: lo que falte va en una presentación nueva.';
  end if;
  perform public.material_misma_presentacion(m.presentacion_id, p_presentacion);
  if p_archivo_id is null or not exists (select 1 from public.proyecto_archivos f where f.id = p_archivo_id and f.lead_id = m.lead_id) then
    raise exception 'Ese archivo no es de este proyecto.';
  end if;
  if exists (select 1 from public.material_archivos x where x.archivo_id = p_archivo_id) then
    raise exception 'Ese archivo ya está en un material.';
  end if;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  insert into public.material_archivos (material_id, presentacion_id, de_la_respuesta, archivo_id, subido_por, subido_nombre)
  values (m.id, m.presentacion_id, de_r, p_archivo_id, firma.id, firma.nombre)
  returning * into a;
  return a;
end;
$$;

-- ── 10. Anular ───────────────────────────────────────────────────────────────

create or replace function public.material_anular(p_material bigint, p_motivo text, p_autor_id bigint default null, p_autor_nombre text default null)
returns public.materiales
language plpgsql security definer set search_path = public
as $$
declare
  m      public.materiales;
  firma  record;
  estaba text;
begin
  m := public.material_tomar(p_material);
  if m.estado = 'anulado' then raise exception '%', public.material_no_admite(m.estado); end if;
  if length(btrim(coalesce(p_motivo, ''))) = 0 then raise exception 'Falta por qué se anula.'; end if;
  estaba := m.estado;
  select * into firma from public.material_firma(p_autor_id, p_autor_nombre);
  update public.materiales
     set estado = 'anulado', anulado_por = firma.id, anulado_nombre = firma.nombre, anulado_at = now(), anulado_motivo = left(btrim(p_motivo), 1000)
   where id = m.id returning * into m;
  perform public.material_anota(m.id, 'anulado', estaba, null, m.anulado_motivo, firma.id, firma.nombre);
  return m;
end;
$$;

-- ── Las reglas ───────────────────────────────────────────────────────────────
-- Leer, el equipo. Escribir, nadie desde la app: todo pasa por las funciones
-- de arriba.

alter table public.materiales enable row level security;
drop policy if exists "equipo foreman lee" on public.materiales;
create policy "equipo foreman lee" on public.materiales for select to authenticated using (true);

alter table public.material_rubros enable row level security;
drop policy if exists "equipo foreman lee" on public.material_rubros;
create policy "equipo foreman lee" on public.material_rubros for select to authenticated using (true);

alter table public.material_presentaciones enable row level security;
drop policy if exists "equipo foreman lee" on public.material_presentaciones;
create policy "equipo foreman lee" on public.material_presentaciones for select to authenticated using (true);

alter table public.material_archivos enable row level security;
drop policy if exists "equipo foreman lee" on public.material_archivos;
create policy "equipo foreman lee" on public.material_archivos for select to authenticated using (true);

alter table public.material_movimientos enable row level security;
drop policy if exists "equipo foreman lee" on public.material_movimientos;
create policy "equipo foreman lee" on public.material_movimientos for select to authenticated using (true);

-- Supabase le da todo a todos al crear una tabla: acá se saca y se deja solo
-- lo que va.
revoke all on public.materiales, public.material_rubros, public.material_presentaciones, public.material_archivos, public.material_movimientos from public, anon, authenticated;
grant select on public.materiales, public.material_rubros, public.material_presentaciones, public.material_archivos, public.material_movimientos to authenticated;
grant select, insert, update, delete on public.materiales, public.material_rubros, public.material_presentaciones, public.material_archivos, public.material_movimientos to service_role;
revoke all on sequence public.materiales_id_seq, public.material_rubros_id_seq, public.material_presentaciones_id_seq, public.material_archivos_id_seq, public.material_movimientos_id_seq from public, anon, authenticated;
grant usage, select on sequence public.materiales_id_seq, public.material_rubros_id_seq, public.material_presentaciones_id_seq, public.material_archivos_id_seq, public.material_movimientos_id_seq to service_role;

-- Las de adentro: las usan las demás, nadie las llama desde afuera.
revoke all on function public.material_desde_la_app() from public, anon;
revoke all on function public.material_no_admite(text) from public, anon;
grant execute on function public.material_desde_la_app() to authenticated, service_role;
grant execute on function public.material_no_admite(text) to authenticated, service_role;
revoke all on function public.material_firma(bigint, text) from public, anon, authenticated;
revoke all on function public.material_misma_presentacion(bigint, bigint) from public, anon, authenticated;
revoke all on function public.material_tomar(bigint) from public, anon, authenticated;
revoke all on function public.material_quien_revisa(bigint, bigint, bigint, text, text) from public, anon, authenticated;
revoke all on function public.material_anota(bigint, text, text, text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.material_rubros_de(bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.material_firma(bigint, text) to service_role;
grant execute on function public.material_misma_presentacion(bigint, bigint) to service_role;
grant execute on function public.material_tomar(bigint) to service_role;
grant execute on function public.material_quien_revisa(bigint, bigint, bigint, text, text) to service_role;
grant execute on function public.material_anota(bigint, text, text, text, text, bigint, text) to service_role;
grant execute on function public.material_rubros_de(bigint, bigint[]) to service_role;

-- Las que llama la pantalla.
revoke all on function public.material_nuevo(bigint, text, bigint[], boolean, bigint, text) from public, anon;
revoke all on function public.material_renombrar(bigint, text, bigint, text) from public, anon;
revoke all on function public.material_poner_rubros(bigint, bigint[], bigint, text) from public, anon;
revoke all on function public.material_con_cliente(bigint, boolean, bigint, text) from public, anon;
revoke all on function public.material_presentar(bigint, date, bigint, bigint, text, text, text, text, bigint, text, boolean, text, text, bigint, text) from public, anon;
revoke all on function public.material_responder(bigint, text, text, text, text, text, bigint, text, bigint) from public, anon;
revoke all on function public.material_cambiar_revisor(bigint, bigint, bigint, text, text, bigint, text) from public, anon;
revoke all on function public.material_cambiar_fecha(bigint, date, bigint, text) from public, anon;
revoke all on function public.material_pedido_al_cliente(bigint, bigint, date, bigint, text, bigint) from public, anon;
revoke all on function public.material_cantidad(bigint, numeric, text, text, bigint, text) from public, anon;
revoke all on function public.material_adjuntar(bigint, bigint, boolean, bigint, text, bigint) from public, anon;
revoke all on function public.material_anular(bigint, text, bigint, text) from public, anon;
grant execute on function public.material_nuevo(bigint, text, bigint[], boolean, bigint, text) to authenticated, service_role;
grant execute on function public.material_renombrar(bigint, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_poner_rubros(bigint, bigint[], bigint, text) to authenticated, service_role;
grant execute on function public.material_con_cliente(bigint, boolean, bigint, text) to authenticated, service_role;
grant execute on function public.material_presentar(bigint, date, bigint, bigint, text, text, text, text, bigint, text, boolean, text, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_responder(bigint, text, text, text, text, text, bigint, text, bigint) to authenticated, service_role;
grant execute on function public.material_cambiar_revisor(bigint, bigint, bigint, text, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_cambiar_fecha(bigint, date, bigint, text) to authenticated, service_role;
grant execute on function public.material_pedido_al_cliente(bigint, bigint, date, bigint, text, bigint) to authenticated, service_role;
grant execute on function public.material_cantidad(bigint, numeric, text, text, bigint, text) to authenticated, service_role;
grant execute on function public.material_adjuntar(bigint, bigint, boolean, bigint, text, bigint) to authenticated, service_role;
grant execute on function public.material_anular(bigint, text, bigint, text) to authenticated, service_role;

comment on table public.materiales is
  'Los materiales que se someten a aprobación en cada proyecto (submittals), con su número corrido, quién los revisa, para cuándo, cómo están, si también los aprueba el cliente y su cantidad final, que es la que se ejecuta (la del presupuesto es solo referencia y no se copia).';
comment on table public.material_rubros is 'De qué rubros de la obra es cada material, con el número, el nombre y la unidad copiados. La cantidad del presupuesto se lee del rubro cada vez.';
comment on table public.material_presentaciones is
  'Cada presentación de un material —marca, modelo, proveedor, muestra y nota— y su respuesta: cuál de las cuatro, el texto, quién la dio, por dónde llegó y quién la anotó. No se cambia: si algo cambia, se presenta de nuevo.';
comment on table public.material_archivos is 'La ficha técnica, las fotos y los archivos de cada presentación de un material y de su respuesta. Cada uno es una fila de proyecto_archivos.';
comment on table public.material_movimientos is 'La historia de cada material. No se corrige: solo la cantidad final que una misma persona va guardando de seguido (diez minutos) queda en una sola línea, con de dónde partió y en qué quedó.';
