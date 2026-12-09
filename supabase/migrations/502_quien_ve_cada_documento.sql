-- 502 · Quién ve cada documento, por cargo.
--
-- Hernán, 1/12/2026: «los internos tampoco ven todo: el residente no tiene que
-- ver un presupuesto que sí puede ver un PM». Y cómo se marca: «por cargo».
--
-- Cada documento lleva la lista de cargos que lo ven (`cargos`). Vacía quiere
-- decir todo el equipo, que es lo normal: planos, detalles, especificaciones.
-- El Director lo ve siempre.
--
-- La disciplina —la «carpeta»— también tiene su lista: es la que se le pone al
-- documento cuando nace sin una propia, y cuando el Director la cambia, la app
-- se la cambia también a los documentos que ya tiene adentro (datos.js). Así
-- «PRE · Presupuestos» queda restringida entera y nadie tiene que acordarse de
-- marcar cada archivo.
--
-- ES EL PRIMER CANDADO DE VERDAD DEL CDE. Hasta acá las tablas de Documentos
-- usaban la regla del resto de FOREMAN («equipo foreman»: entra cualquiera con
-- sesión), y esconder algo era cosa de la pantalla. Desde acá es la base la
-- que no entrega la fila a quien no tiene el cargo: ni el documento, ni sus
-- revisiones, ni su historia. El cargo viaja en la sesión —lo pone el servidor
-- al entrar con el PIN, nadie lo escribe desde la app—, igual que en la 022.
--
-- LO QUE NO CUBRE: el archivo en sí está en el depósito compartido, y su fila
-- en `proyecto_archivos`; las reglas de los dos son de ADMIN
-- (docs/cde-diagnostico.md, punto 10). Quien tenga sesión y la ruta exacta
-- todavía puede bajar el archivo. La ruta solo se le muestra a quien ve el
-- documento.
--
-- No cambia ningún dato: los documentos que ya están quedan para todo el
-- equipo, como hasta ahora. Se puede correr más de una vez.

alter table public.documentos            add column if not exists cargos text[] not null default '{}';
alter table public.documento_disciplinas add column if not exists cargos text[] not null default '{}';

-- El cargo de quien pregunta, según su sesión.
create or replace function public.cde_cargo() returns text
  language sql stable as $$
  select coalesce(current_setting('request.jwt.claims', true)::jsonb -> 'app_metadata' ->> 'rol', '');
$$;

-- ¿Quien pregunta ve algo restringido a estos cargos? Sin lista lo ve todo el
-- equipo; el Director, siempre.
create or replace function public.cde_ve(p_cargos text[]) returns boolean
  language sql stable as $$
  select coalesce(cardinality(p_cargos), 0) = 0
      or public.cde_cargo() = 'owner'
      or public.cde_cargo() = any(p_cargos);
$$;

-- El documento que nace sin lista propia toma la de su disciplina.
create or replace function public.documento_toma_los_cargos() returns trigger
  language plpgsql as $$
begin
  if coalesce(cardinality(new.cargos), 0) = 0 and new.disciplina_id is not null then
    select d.cargos into new.cargos from public.documento_disciplinas d where d.id = new.disciplina_id;
    new.cargos := coalesce(new.cargos, '{}');
  end if;
  return new;
end;
$$;

drop trigger if exists documento_toma_los_cargos on public.documentos;
create trigger documento_toma_los_cargos before insert on public.documentos
  for each row execute function public.documento_toma_los_cargos();

-- ── Las reglas ───────────────────────────────────────────────────────────────

-- El documento: se lee y se cambia solo si el cargo lo ve. Tampoco se puede
-- dejar un documento en un estado que uno mismo ya no vería: nadie se deja
-- afuera, ni sube algo a donde no entra.
drop policy if exists "equipo foreman" on public.documentos;
drop policy if exists "por cargo" on public.documentos;
create policy "por cargo" on public.documentos for all to authenticated
  using (public.cde_ve(cargos)) with check (public.cde_ve(cargos));

-- Las revisiones y la historia siguen a su documento: adentro de la regla, la
-- consulta a `documentos` ya pasa por la regla de arriba.
drop policy if exists "equipo foreman" on public.documento_revisiones;
drop policy if exists "por cargo" on public.documento_revisiones;
create policy "por cargo" on public.documento_revisiones for all to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id))
  with check (exists (select 1 from public.documentos d where d.id = documento_id));

drop policy if exists "equipo foreman lee" on public.documento_movimientos;
drop policy if exists "equipo foreman anota" on public.documento_movimientos;
drop policy if exists "por cargo lee" on public.documento_movimientos;
drop policy if exists "por cargo anota" on public.documento_movimientos;
create policy "por cargo lee" on public.documento_movimientos for select to authenticated
  using (exists (select 1 from public.documentos d where d.id = documento_id));
create policy "por cargo anota" on public.documento_movimientos for insert to authenticated
  with check (exists (select 1 from public.documentos d where d.id = documento_id));

-- Las disciplinas las lee todo el equipo —hacen falta para subir—, pero cómo
-- nace restringida cada una lo decide el Director.
drop policy if exists "equipo foreman" on public.documento_disciplinas;
drop policy if exists "equipo foreman lee" on public.documento_disciplinas;
drop policy if exists "el director las cambia" on public.documento_disciplinas;
drop policy if exists "el director las agrega" on public.documento_disciplinas;
create policy "equipo foreman lee" on public.documento_disciplinas for select to authenticated using (true);
create policy "el director las agrega" on public.documento_disciplinas for insert to authenticated with check (public.cde_cargo() = 'owner');
create policy "el director las cambia" on public.documento_disciplinas for update to authenticated
  using (public.cde_cargo() = 'owner') with check (public.cde_cargo() = 'owner');

revoke all on function public.cde_cargo() from public, anon;
revoke all on function public.cde_ve(text[]) from public, anon;
grant execute on function public.cde_cargo() to authenticated, service_role;
grant execute on function public.cde_ve(text[]) to authenticated, service_role;
