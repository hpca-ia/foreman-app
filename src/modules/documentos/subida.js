// SUBIR UN ARCHIVO AL DEPÓSITO, reanudando si se corta.
//
// Lo liviano va de una (lib/archivos.js → subirArchivo). Lo pesado va en
// pedazos con tus-js-client: si la conexión se cae, reintenta solo y sigue
// desde el último pedazo que llegó; y si la persona cierra y vuelve a elegir
// el mismo archivo, también sigue desde ahí.
//
// La librería se carga recién cuando hace falta: solo para lo pesado.
import { supabase, SUPABASE_URL } from "../../lib/supabase";
import { subirArchivo } from "../../lib/archivos";
import { PEDAZO, vaEnPedazos, direccionDeSubida, porcentaje, errorDeSubidaDice } from "./subidaReglas";

const DEPOSITO = "task-files";

/**
 * @param ruta       dónde queda en el depósito
 * @param archivo    el File
 * @param alAvanzar  (porcentaje 0–99) => void
 * @returns { error } — null si subió, o el motivo en palabras
 */
export async function subirPesado(ruta, archivo, alAvanzar = () => {}) {
  if (!vaEnPedazos(archivo)) {
    const r = await subirArchivo(ruta, archivo);
    return { error: r.error ? errorDeSubidaDice(r.error, archivo) : null };
  }
  const [{ Upload }, { data }] = await Promise.all([import("tus-js-client"), supabase.auth.getSession()]);
  const token = data?.session?.access_token;
  if (!token) return { error: "Tu sesión venció. Volvé a entrar a FOREMAN y subilo de nuevo." };

  return new Promise(resolver => {
    const subida = new Upload(archivo, {
      endpoint: direccionDeSubida(SUPABASE_URL),
      // Reintenta solo, cada vez con más espera: una caída corta ni se nota.
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      headers: { authorization: `Bearer ${token}`, "x-upsert": "false", ...(supabase.supabaseKey ? { apikey: supabase.supabaseKey } : {}) },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: PEDAZO,
      metadata: { bucketName: DEPOSITO, objectName: ruta, contentType: archivo.type || "application/octet-stream", cacheControl: "3600" },
      onProgress: (enviado, total) => alAvanzar(porcentaje(enviado, total)),
      onError: error => resolver({ error: errorDeSubidaDice(error, archivo) }),
      onSuccess: () => resolver({ error: null }),
    });
    // Si este mismo archivo quedó a medias antes, sigue desde ahí.
    subida.findPreviousUploads().then(previas => {
      if (previas.length) subida.resumeFromPreviousUpload(previas[0]);
      subida.start();
    }).catch(() => subida.start());
  });
}
