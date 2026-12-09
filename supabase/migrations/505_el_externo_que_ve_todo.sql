-- 505 · El externo que ve todo el proyecto, o una disciplina entera.
--
-- Hernán, 1/12/2026: «parece que hay que escoger uno a uno los archivos que
-- puede ver… ¿se puede "seleccionar todo", a que vea todo?». Y que valga
-- también para lo que se suba después, sin volver a tildarlo.
--
-- `ve_todo`      ve todos los documentos del proyecto, los de hoy y los que vengan.
-- `disciplinas`  ve enteras estas disciplinas, también lo que se les sume.
--
-- Lo elegido uno por uno (`documento_acceso_items`) sigue valiendo y se suma.
--
-- DOS COSAS QUE ESTO NO ABRE, y las aplica el servidor (api/_externo.js):
--   · un documento RESTRINGIDO a ciertos cargos no entra por «ve todo»: a un
--     externo solo se le muestra si se lo eligieron a mano, uno por uno;
--   · lo que todavía no se compartió no aparece. De lo que entra por «ve todo»
--     el externo ve cada documento recién cuando tiene una revisión compartida
--     o aprobada.
--
-- No cambia ningún acceso que ya esté: nacen en falso y sin disciplinas.
-- Se puede correr más de una vez.

alter table public.documento_accesos add column if not exists ve_todo     boolean  not null default false;
alter table public.documento_accesos add column if not exists disciplinas bigint[] not null default '{}';
