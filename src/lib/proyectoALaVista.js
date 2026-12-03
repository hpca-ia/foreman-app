// EL PROYECTO QUE SE ESTÁ MIRANDO, para lo que vive fuera de los módulos.
//
// El bloc de notas está en toda la app y tiene una hoja por proyecto: al
// abrirlo tiene que caer en la del proyecto donde la persona está parada. Pero
// cada módulo guarda "su" proyecto a su manera (el presupuesto abierto, la
// obra, el filtro de compras), y el bloc no puede conocerlos a todos.
//
// Entonces cada módulo avisa acá cuál tiene a la vista, con su nombre, y el
// bloc pregunta. Sin React: es una lista en memoria, para poder probarla.

const fuentes = new Map(); // quién avisa → el proyecto (leads.id)

/** Un módulo dice qué proyecto tiene a la vista; sin proyecto, se retira. */
export function ponerProyectoALaVista(quien, leadId) {
  const id = Number(leadId);
  fuentes.delete(quien);
  if (Number.isFinite(id) && id > 0) fuentes.set(quien, id);
}

/** El último que se avisó, o null si nadie tiene uno a la vista. */
export function proyectoALaVista() {
  let ultimo = null;
  for (const id of fuentes.values()) ultimo = id;
  return ultimo;
}
