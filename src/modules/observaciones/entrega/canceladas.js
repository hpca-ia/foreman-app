// LAS CANCELADAS, TAMBIÉN EN EL LISTADO: las reglas.
//
// Hernán, 23/12/2026: «mostrar las actividades canceladas también en el
// listado».
//
// La lista del punch list abre mirando «Lo que falta», y ahí una actividad
// cancelada desaparecía: había que tocar «Cancelada» o «Todos» para verla.
// Ahora va ahí mismo, AL FINAL Y APARTE, tachada y con su motivo: no se hace y
// no cuenta entre lo que falta, pero no se pierde de vista.
//
// Solo trae los estados (estadosDelPunto.js): lo usan la pantalla, la matriz y
// las pruebas.
import { estadoDelPunto, leFaltaAlPunto } from "./estadosDelPunto.js";

/** ¿Está cancelado? */
export const estaCancelado = observacion => !!observacion && estadoDelPunto(observacion) === "cancelada";

/** ¿Se ve mirando «Lo que falta»? Lo que falta, arriba; lo cancelado, al final. Lo cerrado, no. */
export const seVeEnLoQueFalta = observacion => leFaltaAlPunto(observacion) || estaCancelado(observacion);

/** Los cancelados de una lista de puntos, en el orden en que venían. */
export const lasCanceladas = (observaciones = []) => (Array.isArray(observaciones) ? observaciones : []).filter(estaCancelado);

/** El renglón que las separa del resto: «1 CANCELADA · no se hace» / «3 CANCELADAS · no se hacen». */
export const canceladasDice = n => (n === 1 ? "1 CANCELADA · no se hace" : `${n} CANCELADAS · no se hacen`);
