// SUBIR VARIOS DOCUMENTOS DE UNA VEZ: lo que FOREMAN propone para cada archivo.
//
// Un juego de planos son treinta o cuarenta archivos. De a uno, es llenar
// cuarenta veces la misma ventana. Acá se eligen todos juntos, FOREMAN lee de
// cada nombre lo que puede —el código, la disciplina, la revisión, el título—
// y propone el resto; la persona corrige en una tabla y guarda una sola vez.
//
// Si el nombre trae el código de un documento que ya está, ese archivo no es
// un documento nuevo: es su revisión siguiente.
//
// Solo reglas, sin pantalla ni base.
import {
  codigoLimpio, revisionLimpia, siglaLimpia, proponerCodigo, siguienteRevision, revisionRepetida, porQueNoEntra,
} from "./reglas.js";

const sinExtension = nombre => String(nombre || "").replace(/\.[A-Za-z0-9]{1,5}$/, "");
// Guiones bajos, guiones sueltos y espacios de más, que es como vienen los nombres de archivo.
const prolijo = t => String(t || "").replace(/[_]+/g, " ").replace(/\s+-\s+|\s+-|-\s+/g, " ").replace(/\s{2,}/g, " ").replace(/^[\s.\-–]+|[\s.\-–]+$/g, "");

/**
 * Lo que dice el nombre de un archivo.
 *
 *   "RBG-ARQ-101 Planta baja rev B.pdf" → { codigo: "RBG-ARQ-101", disciplina: "ARQ", revision: "B", titulo: "Planta baja" }
 *   "EST_cimentacion.dwg"               → { codigo: "", disciplina: "EST", revision: "", titulo: "cimentacion" }
 *   "planta alta.pdf"                   → { codigo: "", disciplina: "", revision: "", titulo: "planta alta" }
 *
 * @param disciplinas  [{ codigo }] — solo se reconoce una disciplina que exista
 */
export function leerNombre(nombre, disciplinas = []) {
  let resto = sinExtension(nombre);
  const codigos = disciplinas.map(d => siglaLimpia(d.codigo)).filter(Boolean);
  let codigo = "", disciplina = "", revision = "";

  // La revisión: «rev B», «Rev.02», «_revC». Se saca primero para que no quede en el título.
  const rev = resto.match(/(?:^|[\s_\-.(])rev(?:isi[oó]n)?[\s._-]*([A-Za-z]{1,2}|\d{1,2})(?=$|[\s_\-.)])/i);
  if (rev) { revision = revisionLimpia(rev[1]); resto = resto.replace(rev[0], " "); }

  if (codigos.length) {
    const cual = codigos.join("|");
    // El código entero: sigla, disciplina y número.
    const entero = resto.match(new RegExp(`(?:^|[^A-Za-z0-9])([A-Za-z0-9]{2,8})[\\s_-](${cual})[\\s_-]?(\\d{2,4})(?=$|[^0-9])`, "i"));
    if (entero) {
      disciplina = entero[2].toUpperCase();
      codigo = `${entero[1].toUpperCase()}-${disciplina}-${entero[3]}`;
      resto = resto.replace(entero[0], " ");
    } else {
      // Solo la disciplina, suelta: «EST_cimentacion».
      const sola = resto.match(new RegExp(`(?:^|[^A-Za-z0-9])(${cual})(?=$|[^A-Za-z0-9])`, "i"));
      if (sola) { disciplina = sola[1].toUpperCase(); resto = resto.replace(sola[0], " "); }
    }
  }
  return { codigo, disciplina, revision, titulo: prolijo(resto) || prolijo(sinExtension(nombre)) };
}

/**
 * Las filas de la tabla: una por archivo, con lo que FOREMAN propone.
 *
 * @param archivos    [{ name, size }] — los File elegidos
 * @param documentos  los que ya tiene el proyecto, con sus `revisiones`
 * @param disciplinaPorDefecto  el código de la que se usa cuando el nombre no dice ninguna
 * @returns [{ clave, archivo, tipo: "nuevo" | "revision", documentoId, disciplina, codigo, titulo, revision }]
 */
export function armarLote(archivos = [], { sigla = "", disciplinas = [], documentos = [], emision = "revision", esquema, disciplinaPorDefecto = "" } = {}) {
  const usados = documentos.map(d => d.codigo);
  return archivos.map((archivo, i) => {
    const leido = leerNombre(archivo.name, disciplinas);
    const ya = leido.codigo ? documentos.find(d => codigoLimpio(d.codigo) === codigoLimpio(leido.codigo)) : null;
    if (ya) {
      const disciplina = disciplinas.find(d => d.id === ya.disciplina_id)?.codigo || leido.disciplina;
      return { clave: `${i}-${archivo.name}`, archivo, tipo: "revision", documentoId: ya.id, disciplina, codigo: ya.codigo, titulo: ya.titulo,
        revision: leido.revision || siguienteRevision(ya.revisiones || [], emision, esquema) };
    }
    const disciplina = leido.disciplina || siglaLimpia(disciplinaPorDefecto) || siglaLimpia(disciplinas[0]?.codigo);
    const codigo = leido.codigo || proponerCodigo({ sigla, disciplina, codigos: usados });
    if (codigo) usados.push(codigo);
    return { clave: `${i}-${archivo.name}`, archivo, tipo: "nuevo", documentoId: null, disciplina, codigo, titulo: leido.titulo,
      revision: leido.revision || siguienteRevision([], emision, esquema) };
  });
}

/**
 * Por qué una fila no se puede guardar, o "" si está bien. Mira también a las
 * otras filas: dos archivos del lote no pueden terminar en el mismo código.
 */
export function porQueNoVa(fila, filas = [], documentos = [], topeMb) {
  const pesa = porQueNoEntra(fila.archivo, topeMb);
  if (pesa) return pesa;
  if (!revisionLimpia(fila.revision)) return "Falta la revisión.";
  const codigo = codigoLimpio(fila.codigo);
  const gemelas = filas.filter(f => f.clave !== fila.clave && codigoLimpio(f.codigo) === codigo);
  if (fila.tipo === "revision") {
    const documento = documentos.find(d => d.id === fila.documentoId);
    if (!documento) return "Ese documento ya no está.";
    if (revisionRepetida(documento.revisiones || [], fila.revision)) return `${documento.codigo} ya tiene una revisión ${revisionLimpia(fila.revision)}.`;
    if (gemelas.length) return `Hay dos archivos para ${documento.codigo}. Se sube una revisión por vez.`;
    return "";
  }
  if (!codigo) return "Falta el código.";
  if (!String(fila.titulo || "").trim()) return "Falta el título.";
  if (documentos.some(d => codigoLimpio(d.codigo) === codigo)) return `Ya hay un documento con el código ${codigo}.`;
  if (gemelas.length) return `El código ${codigo} está dos veces en esta lista.`;
  return "";
}

/**
 * Cambia un dato de una fila. Si lo que cambia es el código y ahora es el de
 * un documento que ya está, la fila pasa a ser su revisión siguiente; si deja
 * de serlo, vuelve a ser un documento nuevo.
 */
export function corregirFila(fila, cambio, { documentos = [], disciplinas = [], emision = "revision", esquema } = {}) {
  const nueva = { ...fila, ...cambio };
  if (!("codigo" in cambio)) return nueva;
  const ya = documentos.find(d => codigoLimpio(d.codigo) === codigoLimpio(nueva.codigo));
  if (ya) {
    return { ...nueva, tipo: "revision", documentoId: ya.id, titulo: ya.titulo,
      disciplina: disciplinas.find(d => d.id === ya.disciplina_id)?.codigo || nueva.disciplina,
      revision: siguienteRevision(ya.revisiones || [], emision, esquema) };
  }
  return fila.tipo === "revision" ? { ...nueva, tipo: "nuevo", documentoId: null, revision: siguienteRevision([], emision, esquema) } : nueva;
}

/** «3 documentos nuevos y 2 revisiones», para el botón y para el resumen. */
export function cuentaDelLote(filas = []) {
  const nuevos = filas.filter(f => f.tipo === "nuevo").length;
  const revisiones = filas.length - nuevos;
  const partes = [
    nuevos ? `${nuevos} ${nuevos === 1 ? "documento nuevo" : "documentos nuevos"}` : "",
    revisiones ? `${revisiones} ${revisiones === 1 ? "revisión" : "revisiones"}` : "",
  ].filter(Boolean);
  return partes.join(" y ");
}
