// LAS CANCELADAS, TAMBIÉN EN EL LISTADO: las reglas.
//
// Hernán, 23/12/2026: «mostrar las actividades canceladas también en el
// listado».
//
// La lista del punch list abre mirando «Lo que falta», y ahí una actividad
// cancelada desaparecía: había que tocar «Cancelada» o «Todos» para verla.
// Ahora va ahí mismo, tachada y con su motivo: no se hace y no cuenta entre lo
// que falta, pero no se pierde de vista.
//
// Hasta el 26/12/2026 iba al final y aparte, después de un renglón que decía
// cuántas eran. Ese día Hernán pidió: «Poner el listado en el mismo orden
// siempre, debería ser en su orden numérico». Desde entonces cada cancelada va
// EN EL LUGAR DE SU NÚMERO, y el renglón que las separaba ya no está.
//
// Solo trae los estados (estadosDelPunto.js): lo usan la pantalla, la matriz y
// las pruebas.
import { estadoDelPunto, leFaltaAlPunto } from "./estadosDelPunto.js";

/** ¿Está cancelado? */
export const estaCancelado = observacion => !!observacion && estadoDelPunto(observacion) === "cancelada";

/** ¿Se ve mirando «Lo que falta»? Lo que falta y lo cancelado, cada uno en el lugar de su número. Lo cerrado, no. */
export const seVeEnLoQueFalta = observacion => leFaltaAlPunto(observacion) || estaCancelado(observacion);

/** Los cancelados de una lista de puntos, en el orden en que venían. */
export const lasCanceladas = (observaciones = []) => (Array.isArray(observaciones) ? observaciones : []).filter(estaCancelado);
