// Va PRIMERO en index.js: lo que falle al cargar el resto también se avisa.
//
// Tres candados para que pruebas no avise: Vercel tiene que decir que es
// producción (el build lo deja en REACT_APP_ENTORNO), la base no puede ser la
// de pruebas, y la dirección de Sentry está cargada solo en Production.
import { esBaseDePruebas } from "./supabase";
import { encenderAvisos } from "./avisoDeErrores";

encenderAvisos({
  dsn: process.env.REACT_APP_SENTRY_DSN,
  entorno: process.env.REACT_APP_ENTORNO,
  pruebas: esBaseDePruebas,
  version: String(process.env.REACT_APP_BUILD || "").slice(0, 7),
});
