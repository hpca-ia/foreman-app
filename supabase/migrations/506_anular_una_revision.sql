-- 506 · Anular una revisión subida por error.
--
-- Hernán, 1/12/2026: «¿qué pasa si un residente sube mal un plano con
-- correcciones? ¿lo borra?». No se borra: se ANULA, como las TR de ADMIN.
--
-- Una revisión anulada:
--   · deja de ser la vigente, y la anterior vuelve a serlo;
--   · no se muestra en la lista ni la ve ningún externo;
--   · queda en el documento, con quién la anuló, cuándo y por qué, y su
--     archivo no se pierde;
--   · libera su letra o su número: la correcta se puede volver a subir como «B».
--
-- QUIÉN PUEDE. Mientras la revisión está «En curso», quien ve el documento.
-- Si ya está compartida, aprobada o archivada, solo el Director: alguien de
-- afuera ya pudo haberla visto, y sacarla es una decisión.
--
-- Solo se anula la vigente. Para sacar una más vieja no hace falta: ya está
-- reemplazada.
--
-- Todo de una vez, en la base (documento_anular_revision): no puede quedar un
-- documento apuntando a una revisión anulada.
--
-- No cambia ninguna revisión existente. Se puede correr más de una vez.

alter table public.documento_revisiones add column if not exists anulada_at     timestamptz;
alter table public.documento_revisiones add column if not exists anulada_por    bigint;
alter table public.documento_revisiones add column if not exists anulada_nombre text;
alter table public.documento_revisiones add column if not exists anulada_motivo text;

-- La letra de una anulada queda libre: «una sola revisión B por documento»
-- pasa a valer para las que no están anuladas.
alter table public.documento_revisiones drop constraint if exists documento_revisiones_documento_id_revision_key;
create unique index if not exists documento_revisiones_documento_id_revision_key
  on public.documento_revisiones (documento_id, revision) where anulada_at is null;

-- La historia aprende a decir «anuló».
alter table public.documento_movimientos drop constraint if exists documento_movimientos_que_check;
alter table public.documento_movimientos add constraint documento_movimientos_que_check
  check (que in ('creado', 'revision', 'estado', 'datos', 'aprobacion', 'anulada'));

create or replace function public.documento_anular_revision(
  p_revision_id  bigint,
  p_motivo       text,
  p_autor_id     bigint default null,
  p_autor_nombre text   default null
) returns public.documento_revisiones
language plpgsql
as $$
declare
  esta     public.documento_revisiones;
  doc      public.documentos;
  anterior public.documento_revisiones;
  ahora    timestamptz := now();
begin
  if length(trim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'Falta el motivo de la anulación.';
  end if;
  select * into esta from public.documento_revisiones where id = p_revision_id;
  if not found then raise exception 'Esa revisión ya no existe.'; end if;
  -- El documento se toma con candado: dos personas no lo cambian a la vez.
  select * into doc from public.documentos where id = esta.documento_id for update;
  if not found then raise exception 'Ese documento ya no existe.'; end if;
  if esta.anulada_at is not null then raise exception 'Esa revisión ya está anulada.'; end if;
  if esta.reemplazada_at is not null then
    raise exception 'Solo se anula la revisión vigente. La % ya fue reemplazada.', esta.revision;
  end if;
  if esta.estado <> 'en_curso' and public.cde_cargo() <> 'owner' then
    raise exception 'La revisión % ya salió de la oficina: solo el Director puede anularla.', esta.revision;
  end if;

  update public.documento_revisiones
     set anulada_at = ahora, anulada_por = p_autor_id, anulada_nombre = p_autor_nombre,
         anulada_motivo = trim(p_motivo), reemplazada_at = ahora
   where id = esta.id
   returning * into esta;

  -- Vuelve a ser vigente la última que no está anulada.
  select * into anterior from public.documento_revisiones
   where documento_id = doc.id and anulada_at is null
   order by created_at desc, id desc limit 1;
  if found then
    update public.documento_revisiones set reemplazada_at = null where id = anterior.id;
  end if;
  update public.documentos set revision_vigente_id = anterior.id, updated_at = ahora where id = doc.id;

  insert into public.documento_movimientos (documento_id, revision_id, revision, que, de, a, detalle, autor_id, autor_nombre)
  values (doc.id, esta.id, esta.revision, 'anulada', esta.revision, anterior.revision, trim(p_motivo), p_autor_id, p_autor_nombre);

  return esta;
end;
$$;

revoke all on function public.documento_anular_revision(bigint, text, bigint, text) from public, anon;
grant execute on function public.documento_anular_revision(bigint, text, bigint, text) to authenticated, service_role;
