-- DESHACER la 247 · Liquidaciones contra una orden de cambio por aprobar.
--
-- Los renglones que estén contra una orden de cambio por aprobar PIERDEN ese
-- destino: quedan sin rubro, y la planilla vuelve a pedirlo. Los que ya
-- pasaron a su rubro, porque la orden se aprobó, lo conservan. No toca ningún
-- monto. No se corre con `npm run migrar`: está fuera de la carpeta de
-- migraciones a propósito. Se pega a mano en el editor de SQL de Supabase, y
-- solo si Hernán lo pide.
--
-- ANTES de pegar esto hay que volver a pegar ENTERA la 243
-- (243_liq_que_falta_no_se_corta.sql, se puede correr dos veces): deja «qué le
-- falta a la planilla» como estaba, sin leer lo que se borra acá.
-- Después, sacar la 247 de foreman_migraciones.

drop trigger if exists liq_sigue_a_su_partida_al_aprobar on public.obra_rubros;
drop trigger if exists liq_sigue_a_su_partida_al_deshacer on public.obra_rubros;
drop trigger if exists liq_anota_su_partida on public.liq_contrato_rubros;
drop trigger if exists liq_anota_su_partida on public.liq_planilla_lineas;
drop trigger if exists liq_suelta_su_partida on public.orden_cambio_lineas;
drop function if exists public.liq_sigue_a_su_partida();
drop function if exists public.liq_suelta_su_partida();
drop function if exists public.liq_anota_su_partida();
drop function if exists public.liq_partida_espera(bigint);
drop index if exists public.liq_contrato_rubros_linea_oc;
drop index if exists public.liq_planilla_lineas_linea_oc;
alter table public.liq_contrato_rubros drop column if exists orden_cambio_linea_id;
alter table public.liq_planilla_lineas drop column if exists orden_cambio_linea_id;
