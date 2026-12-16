import { LECTURA, pedirANova, porQueFallo, textoDeNova } from "../../lib/modelos";
import { datosDeLaFoto, cuentasDeLaFoto } from "./transferencia.js";

// NOVA LEE LA FOTO CON LOS DATOS DE LA CUENTA de a quién se le paga (Hernán,
// 16/12/2026). Devuelve lo que leyó y no guarda nada: los casilleros quedan a
// la vista para corregirlos. Es plata: un número que no se lee con certeza
// vuelve vacío y se escribe a mano. La foto no se guarda: quedan los datos.

const PEDIDO = `Eres NOVA. Lees una foto o una captura con los datos de una cuenta bancaria de Ecuador, la que alguien mandó para que le transfieran, y devuelves SOLO JSON, sin markdown:
{"titular":"","identificacion":"","tipo_identificacion":"","cuentas":[{"banco":"","tipo_cuenta":"","cuenta":""}],"correo":"","telefono":""}
"titular" es a nombre de quién está la cuenta, persona o empresa, tal como está escrito.
"identificacion" es el número de RUC o de cédula del titular, solo los dígitos.
"tipo_identificacion" es "ruc", "cedula" o "".
"cuentas" son TODAS las cuentas que aparecen, en el orden de la imagen: muchas veces vienen dos o más, de bancos distintos. Devuélvelas todas; quien paga elige una. Cada una con:
  "banco": el banco o la cooperativa, tal como está escrito;
  "tipo_cuenta": "ahorros", "corriente" o "" si no lo dice ("Cta. Cte." es corriente);
  "cuenta": el número de la cuenta, solo los dígitos, COPIADO DÍGITO POR DÍGITO, incluido el que va después de un guion. Es plata: si algún dígito de esa cuenta no se lee con certeza, su "cuenta" va "".
Si no hay ninguna cuenta, "cuentas" va [].
"correo" y "telefono", si están; si no, "".
Lo que no esté en la imagen o no se lea con seguridad va vacío. Un dato inventado es peor que uno en blanco: el blanco se ve y se completa.`;

const base64 = archivo => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(",")[1]);
  r.onerror = () => rej(new Error("No se pudo abrir el archivo."));
  r.readAsDataURL(archivo);
});

/** @returns { datos, cuentas }: los casilleros que se llenan y todas las cuentas leídas; o { error } */
export async function leerDatosDeCuenta(archivo) {
  try {
    const b64 = await base64(archivo);
    const esPdf = archivo.type === "application/pdf";
    const { res, data } = await pedirANova({
      model: LECTURA, max_tokens: 1000, system: PEDIDO,
      messages: [{ role: "user", content: [
        esPdf ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
          : { type: "image", source: { type: "base64", media_type: archivo.type || "image/jpeg", data: b64 } },
        { type: "text", text: "Los datos de esta cuenta. Solo JSON." },
      ] }],
    });
    if (!res.ok || data?.error || data?.type === "error") return { error: porQueFallo(res, data, "leerla") };
    const txt = textoDeNova(data);
    const json = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
    return { datos: datosDeLaFoto(json), cuentas: cuentasDeLaFoto(json) };
  } catch (e) {
    return { error: e instanceof SyntaxError ? "NOVA devolvió algo que no se entiende. Probá de nuevo o escribilos a mano." : "Sin señal: no se pudo leer la foto." };
  }
}
