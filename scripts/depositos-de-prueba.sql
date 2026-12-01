-- Los depósitos de archivos y sus reglas, iguales a los de producción. Los
-- archivos no se copian: solo el lugar donde van los que se suban en pruebas.
insert into storage.buckets (id, name, public)
  values ('task-files', 'task-files', false), ('publico', 'publico', true)
  on conflict (id) do nothing;
drop policy if exists "equipo foreman archivos" on storage.objects;
create policy "equipo foreman archivos" on storage.objects for all to authenticated
  using (bucket_id = any (array['task-files'::text, 'publico'::text]))
  with check (bucket_id = any (array['task-files'::text, 'publico'::text]));
drop policy if exists "logo publico" on storage.objects;
create policy "logo publico" on storage.objects for select to anon using (bucket_id = 'publico'::text);
