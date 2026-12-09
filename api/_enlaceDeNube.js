// EL ENLACE DE UN ARCHIVO EN LA NUBE: de dónde es y por dónde se baja.
//
// Hernán, 1/12/2026: «de donde se trabaja activamente entrás a FOREMAN y
// descargás a FOREMAN». La oficina trabaja en Dropbox; las empresas que
// colaboran, en Drive o en OneDrive. En vez de bajar el plano a la computadora
// y volver a subirlo, se pega su enlace de compartir y FOREMAN lo trae.
//
// Acá están solo las reglas, sin red: qué enlaces se aceptan, cómo se convierte
// el de «ver» en el de «bajar», y a qué direcciones se deja ir al servidor.
// Sirve con enlaces abiertos —«cualquiera con el enlace»—: el servidor no tiene
// la cuenta de nadie.
//
// POR QUÉ UNA LISTA CERRADA DE SITIOS. Esta función hace que el servidor de
// FOREMAN vaya a buscar una dirección que escribió una persona. Sin lista, esa
// persona podría mandarlo a direcciones de adentro —la base, las claves de la
// nube— y leer la respuesta como si fuera un plano. Con la lista, el servidor
// solo va a Dropbox, Google y Microsoft, y a ningún otro lado, tampoco cuando
// uno de ellos lo redirige.

/** Los sitios a los que el servidor puede ir, también al seguir una redirección. */
const SITIOS = {
  dropbox: ["dropbox.com", "dropboxusercontent.com"],
  drive: ["google.com", "googleusercontent.com"],
  onedrive: ["1drv.ms", "live.com", "onedrive.com", "1drv.com", "sharepoint.com", "live.net", "svc.ms"],
};

export const NOMBRE_DEL_SERVICIO = { dropbox: "Dropbox", drive: "Google Drive", onedrive: "OneDrive" };

const esDe = (host, sitio) => host === sitio || host.endsWith(`.${sitio}`);

function leer(enlace) {
  try {
    const u = new URL(String(enlace || "").trim());
    // Solo https, sin usuario ni puerto: lo demás no es un enlace de compartir.
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    return u;
  } catch { return null; }
}

/** ¿De qué servicio es esta dirección? "dropbox" | "drive" | "onedrive" | null */
export function servicioDe(enlace) {
  const u = leer(enlace);
  if (!u) return null;
  const host = u.hostname.toLowerCase();
  return Object.keys(SITIOS).find(s => SITIOS[s].some(sitio => esDe(host, sitio))) || null;
}

/** ¿Se puede ir a esta dirección? Se pregunta en cada salto de una redirección. */
export const sePuedeIr = direccion => !!servicioDe(direccion);

const base64url = texto => Buffer.from(texto, "utf8").toString("base64").replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");

/**
 * Del enlace que se copia con «Compartir» a la dirección que baja el archivo.
 *
 * @returns { servicio, url } o { error }
 */
export function enlaceParaBajar(enlace) {
  const u = leer(enlace);
  const servicio = servicioDe(enlace);
  if (!u || !servicio) {
    return { error: "Pegá el enlace de compartir de Dropbox, Google Drive o OneDrive. Tiene que empezar con https://." };
  }
  const host = u.hostname.toLowerCase();
  const ruta = u.pathname;

  if (servicio === "dropbox") {
    // /sh/… y /scl/fo/… son carpetas: bajarían un zip con todo adentro.
    if (/^\/(sh|scl\/fo)\//.test(ruta)) return { error: "Ese enlace es de una carpeta de Dropbox. Pegá el de un archivo." };
    u.searchParams.set("dl", "1");
    return { servicio, url: u.toString() };
  }

  if (servicio === "drive") {
    if (/\/folders\//.test(ruta)) return { error: "Ese enlace es de una carpeta de Drive. Pegá el de un archivo." };
    // Los documentos hechos en Google no son un archivo: se piden convertidos.
    const propio = ruta.match(/^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/);
    if (host === "docs.google.com" && propio) {
      const formato = propio[1] === "spreadsheets" ? "xlsx" : "pdf";
      return { servicio, url: `https://docs.google.com/${propio[1]}/d/${propio[2]}/export?format=${formato}` };
    }
    const id = (ruta.match(/\/file\/d\/([\w-]+)/) || [])[1] || u.searchParams.get("id");
    if (!id || !/^[\w-]+$/.test(id)) return { error: "No reconozco ese enlace de Drive. Usá «Compartir → Copiar enlace» sobre el archivo." };
    // confirm=t: Drive no interpone su aviso de «no se pudo revisar si tiene virus» en los archivos grandes.
    return { servicio, url: `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t` };
  }

  // OneDrive personal: Microsoft da el archivo de un enlace de compartir por esta puerta.
  if (esDe(host, "1drv.ms") || esDe(host, "live.com")) {
    return { servicio, url: `https://api.onedrive.com/v1.0/shares/u!${base64url(u.toString())}/root/content` };
  }
  // OneDrive de empresa (SharePoint): el mismo enlace, pidiendo la descarga.
  u.searchParams.set("download", "1");
  return { servicio, url: u.toString() };
}

/**
 * El nombre del archivo, de lo que contesta el servicio. Primero el que viene
 * en la cabecera —es el nombre con que lo guardó quien lo subió—; si no, el
 * último tramo de la dirección.
 */
export function nombreDeLaRespuesta(disposicion, direccion) {
  const d = String(disposicion || "");
  const conTildes = d.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/);
  if (conTildes) { try { return limpiar(decodeURIComponent(conTildes[1].trim())); } catch { /* sigue con el otro */ } }
  const simple = d.match(/filename\s*=\s*"([^"]+)"/) || d.match(/filename\s*=\s*([^;]+)/);
  if (simple) return limpiar(simple[1].trim());
  try {
    const ultimo = decodeURIComponent(new URL(direccion).pathname.split("/").filter(Boolean).pop() || "");
    if (/\.\w{2,5}$/.test(ultimo)) return limpiar(ultimo);
  } catch { /* sin nombre */ }
  return "";
}

// Sin barras ni caracteres de control: un nombre no puede salirse de su carpeta.
// eslint-disable-next-line no-control-regex
const limpiar = nombre => String(nombre).replace(/[\u0000-\u001f\\/]/g, "_").replace(/^\.+/, "").trim().slice(-120);

/**
 * Dónde queda en el depósito lo que se trae. Una ruta nueva cada vez —lleva la
 * hora—: nunca pisa nada.
 */
export function rutaDeLoTraido(leadId, nombre, ahora = Date.now()) {
  const limpio = String(nombre).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]/g, "_").slice(-80) || "archivo";
  return `proyecto-${leadId}/documentos/traidos/${ahora}-${limpio}`;
}

/** Si lo que contestó el servicio no es un archivo, por qué. "" = es un archivo. */
export function porQueNoEsArchivo({ estado, tipo, servicio }) {
  const quien = NOMBRE_DEL_SERVICIO[servicio] || "El servicio";
  if (estado === 404 || estado === 410) return `${quien} dice que ese archivo no existe o que el enlace ya no sirve.`;
  if (estado === 401 || estado === 403) return `${quien} no deja bajar ese archivo. El enlace tiene que ser de los que abre cualquiera que lo tenga, sin entrar a una cuenta.`;
  if (estado === 429) return `${quien} dice que se bajó demasiadas veces. Probá en un rato.`;
  if (!(estado >= 200 && estado < 300)) return `${quien} no entregó el archivo (respondió ${estado}).`;
  // Una página en vez de un archivo: casi siempre es la de «iniciá sesión».
  if (/^text\/html/i.test(String(tipo || ""))) {
    return `${quien} mostró una página en vez del archivo. Casi siempre es porque el enlace pide entrar a una cuenta: compartilo como «cualquiera con el enlace» y volvé a pegarlo.`;
  }
  return "";
}
