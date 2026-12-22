-- DESHACER la 237 · Liquidaciones a proveedores (fase 1a).
--
-- BORRA los contratos y las planillas de liquidación que se hayan cargado. No
-- se corre con `npm run migrar`: está fuera de la carpeta de migraciones a
-- propósito. Se pega a mano en el editor de SQL de Supabase, y solo si Hernán
-- lo pide. Después hay que sacar la 237 de foreman_migraciones.

drop function if exists public.liq_pagar_anticipo(bigint, numeric, date, text, bigint);
drop function if exists public.liq_avisar(public.liq_planillas);
drop function if exists public.liq_puede_el(bigint, text);
drop function if exists public.liq_plata(numeric);
drop function if exists public.liq_pagar(bigint, numeric, date, text, bigint);
drop function if exists public.liq_factura_de_la_obra(bigint, bigint);
drop function if exists public.liq_facturas_del_proveedor(bigint);
drop function if exists public.liq_aprobar_precio(bigint, numeric);
drop function if exists public.liq_observar(bigint, text);
drop function if exists public.liq_aprobar(bigint);
drop function if exists public.liq_enviar(bigint);
drop function if exists public.liq_tomar(bigint);
drop function if exists public.liq_planilla_nueva(bigint, date, date);
drop function if exists public.liq_contrato_nuevo(bigint, bigint, text, text, text, date);
drop function if exists public.liq_resumen(bigint[]);
drop function if exists public.liq_contrato(bigint);
drop function if exists public.liq_planilla(bigint);
drop function if exists public.liq_que_falta(bigint);
drop function if exists public.liq_cuentas(bigint);
drop function if exists public.liq_aprobada(text);
drop function if exists public.liq_contrato_total(bigint);

drop table if exists public.liq_historial;
drop table if exists public.liq_archivos;
drop table if exists public.liq_planilla_lineas;
drop table if exists public.liq_planillas;
drop table if exists public.liq_contrato_rubros;
drop table if exists public.liq_contratos;

drop function if exists public.liq_anotar_cambios();
drop function if exists public.liq_contratos_reglas();
drop function if exists public.liq_contrato_rubros_reglas();
drop function if exists public.liq_lineas_reglas();
drop function if exists public.liq_planillas_reglas();
drop function if exists public.liq_contrato_en_uso(bigint);
drop function if exists public.liq_anota(bigint, bigint, text, text);
drop function if exists public.liq_desde_funcion();
drop function if exists public.liq_firma();
drop function if exists public.liq_es_residente();
drop function if exists public.liquidaciones_puede(text);

delete from public.usuario_permisos where permiso like 'liquidaciones.%';
delete from public.permisos_rol where permiso like 'liquidaciones.%';
