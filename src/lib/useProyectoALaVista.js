import { useEffect } from "react";
import { ponerProyectoALaVista } from "./proyectoALaVista.js";

/**
 * Para los módulos: avisa qué proyecto se está mirando, y lo retira al
 * cambiar o al salir. `quien` es el nombre del módulo.
 */
export function useProyectoALaVista(quien, leadId) {
  useEffect(() => {
    ponerProyectoALaVista(quien, leadId);
    return () => ponerProyectoALaVista(quien, null);
  }, [quien, leadId]);
}
