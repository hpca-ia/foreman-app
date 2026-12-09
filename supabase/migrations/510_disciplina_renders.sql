-- 510 · La disciplina «Renders» (REN).
--
-- Hernán, 9/12/2026: «en la disciplina, ¿puedes poner también un REN…
-- renders?». Las imágenes del proyecto —renders, perspectivas, recorridos—
-- llevan su código como un plano: RBG-REN-101.
--
-- Va después de Interiores, con lo que es presentación del proyecto. Si la
-- oficina ya tenía una disciplina REN (agregada a mano en los Ajustes), no se
-- toca. Se puede correr más de una vez.

insert into public.documento_disciplinas (codigo, nombre, orden)
select 'REN', 'Renders', 85
 where not exists (select 1 from public.documento_disciplinas where codigo = 'REN');
