// SUBIR UN ARCHIVO AL DEPÓSITO, reanudando si se corta.
//
// Lo liviano va de una (lib/archivos.js → subirArchivo). Lo pesado va en
// pedazos con tus-js-client: si la conexión se cae, reintenta solo y sigue
// desde el último pedazo que llegó; y si se corta del todo y la persona vuelve
// a subir el mismo archivo, también sigue desde ahí.
//
// AL RETOMAR, EL ARCHIVO QUEDA DONDE IBA LA SUBIDA DE ANTES (9/12/2026). Cada
// intento arma una ruta nueva —lleva la hora—, pero una subida a medias ya
// tiene la suya, y la que se retoma termina ahí. Por eso esto devuelve la ruta
// donde quedó de verdad, y es la que se anota en los archivos del proyecto: si
// se anotara la del intento nuevo, «Ver» y «Descargar» no lo encontrarían.
//
// La librería se carga recién cuando hace falta: solo para lo pesado.
import { supabase, SUPABASE_URL } from "../../lib/supabase";
import { subirArchivo } from "../../lib/archivos";
import { PEDAZO, vaEnPedazos, direccionDeSubida, porcentaje, errorDeSubidaDice, previaQueSirve } from "./subidaReglas";

const DEPOSITO = "task-files";

/**
 * @param ruta       dónde se quiere dejar en el depósito
 * @param archivo    el File
 * @param alAvanzar  (porcentaje 0–99) => void
 * @returns { error, ruta } — error: null si subió, o el motivo en palabras;
 *          ruta: dónde quedó de verdad (la pedida, o la de la subida que se retomó)
 */
export async function subirPesado(ruta, archivo, alAvanzar = () => {}) {
  if (!vaEnPedazos(archivo)) {
    const r = await subirArchivo(ruta, archivo);
    return { error: r.error ? errorDeSubidaDice(r.error, archivo) : null, ruta };
  }
  const [{ Upload }, { data }] = await Promise.all([import("tus-js-client"), supabase.auth.getSession()]);
  const token = data?.session?.access_token;
  if (!token) return { error: "Tu sesión venció. Volvé a entrar a FOREMAN y subilo de nuevo.", ruta };

  // El mismo objeto que usa la subida: si se retoma una de antes, se cambia acá.
  const metadata = { bucketName: DEPOSITO, objectName: ruta, contentType: archivo.type || "application/octet-stream", cacheControl: "3600" };
  return new Promise(resolver => {
    const subida = new Upload(archivo, {
      endpoint: direccionDeSubida(SUPABASE_URL),
      // Reintenta solo, cada vez con más espera: una caída corta ni se nota.
      retryDelays: [0, 2000, 5000, 10000, 20000, 30000],
      headers: { authorization: `Bearer ${token}`, "x-upsert": "false", ...(supabase.supabaseKey ? { apikey: supabase.supabaseKey } : {}) },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: PEDAZO,
      metadata,
      onProgress: (enviado, total) => alAvanzar(porcentaje(enviado, total)),
      onError: error => resolver({ error: errorDeSubidaDice(error, archivo), ruta: metadata.objectName }),
      onSuccess: () => resolver({ error: null, ruta: metadata.objectName }),
    });
    // Si este mismo archivo quedó a medias antes, en este proyecto, sigue desde ahí.
    subida.findPreviousUploads().then(previas => {
      const previa = previaQueSirve(previas, ruta, DEPOSITO);
      if (previa) {
        metadata.objectName = previa.metadata.objectName;
        subida.options.metadata = metadata;
        subida.resumeFromPreviousUpload(previa);
      }
      subida.start();
    }).catch(() => subida.start());
  });
}
