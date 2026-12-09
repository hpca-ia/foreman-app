// LAS REGLAS DE LOS DOCUMENTOS, sin pantalla y sin base.
//
// Hernán, 1/12/2026: «gestión documental con versiones… estados En curso →
// Compartido → Aprobado → Archivado, reemplazo de versión que conserva el
// historial». Y lo que definió al aprobar el plan: letras mientras el documento
// está en revisión (A, B, C) y números desde que se emite para construcción
// (0, 1, 2); el código lo propone FOREMAN —proyecto-disciplina-número, como
// RBG-ARQ-101— y se puede corregir.
//
// Todo lo que acá se decide es cuenta: qué revisión sigue, a qué estado se
// puede pasar, qué código toca. Por eso va aparte y tiene sus pruebas
// (pruebas/documentos.test.mjs): un plano con la letra equivocada se construye
// igual, y nadie lo nota hasta que está hecho.

const texto = t => String(t ?? "").trim();
const sinTildes = t => texto(t).normalize("NFD").replace(/[̀-ͯ]/g, "");

// ── Los estados ─────────────────────────────────────────────────────────────

export const ESTADOS = {
  en_curso:   { dice: "En curso",   tono: "muted",   nota: "Subida, todavía no se le mostró a nadie de afuera" },
  // Hernán, 9/12/2026: «Compartir» sonaba a mandárselo a alguien, y no manda
  // nada: es la marca de que el plano ya puede salir de la oficina. El equipo
  // lo ve desde que se sube; liberarlo es lo que se lo deja ver a los externos.
  compartido: { dice: "Liberado", tono: "warning", nota: "Ya lo ven los externos que lo tienen elegido" },
  aprobado:   { dice: "Aprobado",   tono: "success", nota: "Es la que vale" },
  archivado:  { dice: "Archivado",  tono: "inkSoft", nota: "Ya no se usa. Queda guardada" },
};
export const ORDEN_DE_ESTADOS = ["en_curso", "compartido", "aprobado", "archivado"];

// A dónde se puede pasar desde cada estado, con lo que dice el botón.
//
// Se avanza de a un paso, y de «compartido» se puede volver a «en curso»
// —vino con observaciones—. Lo aprobado no vuelve atrás: si cambió, es una
// revisión nueva, que es justo lo que este módulo viene a ordenar. Y de
// archivado no se sale: se sube otra revisión.
const PASOS = {
  en_curso:   [{ a: "compartido", dice: "Liberar para externos" }, { a: "archivado", dice: "Archivar" }],
  compartido: [{ a: "aprobado", dice: "Marcar aprobada" }, { a: "en_curso", dice: "Volver a En curso" }, { a: "archivado", dice: "Archivar" }],
  aprobado:   [{ a: "archivado", dice: "Archivar" }],
  archivado:  [],
};

/** Los pasos que se ofrecen desde un estado: [{ a, dice }]. */
export const pasosDesde = estado => PASOS[estado] || [];
/** ¿Se puede pasar de un estado al otro? */
export const puedePasar = (de, a) => pasosDesde(de).some(p => p.a === a);
/** «Liberado», o el texto tal cual si es un estado que no se conoce. */
export const estadoDice = estado => ESTADOS[estado]?.dice || texto(estado) || "—";

// ── Las revisiones ──────────────────────────────────────────────────────────

export const EMISIONES = {
  revision:     { dice: "Para revisión",              corto: "En revisión" },
  construccion: { dice: "Emitida para construcción",  corto: "Para construcción" },
};
const ESQUEMA_DE_FABRICA = { revision: "letras", construccion: "numeros" };

/** Cómo numera esta organización: { revision, construccion }, cada uno 'letras' o 'numeros'. */
export function esquemaDe(organizacion) {
  const r = organizacion?.revisiones || {};
  const vale = v => (v === "letras" || v === "numeros" ? v : null);
  return { revision: vale(r.revision) || ESQUEMA_DE_FABRICA.revision, construccion: vale(r.construccion) || ESQUEMA_DE_FABRICA.construccion };
}

/** A = 1, B = 2 … Z = 26, AA = 27. Lo que no es letras, 0. */
export function numeroDeLetras(t) {
  const s = texto(t).toUpperCase();
  if (!/^[A-Z]+$/.test(s)) return 0;
  return [...s].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0);
}
/** 1 = A … 26 = Z, 27 = AA. */
export function letrasDeNumero(n) {
  let k = Math.floor(Number(n) || 0);
  let s = "";
  while (k > 0) { const r = (k - 1) % 26; s = String.fromCharCode(65 + r) + s; k = Math.floor((k - 1) / 26); }
  return s;
}

/**
 * La revisión que sigue.
 *
 * Mira solo las del mismo tipo de emisión: un documento que va por la C en
 * revisión y se emite para construcción arranca en 0, no en D. Y dentro de
 * esas, solo las que están escritas como manda el esquema: si alguien corrigió
 * una a mano y puso «B1», no rompe la cuenta de las demás.
 *
 * @param revisiones  las que ya tiene el documento: [{ revision, emision }]
 * @param emision     'revision' o 'construccion'
 * @param esquema     el de la organización (esquemaDe)
 */
export function siguienteRevision(revisiones = [], emision = "revision", esquema = ESQUEMA_DE_FABRICA) {
  const como = esquema?.[emision] || ESQUEMA_DE_FABRICA[emision] || "letras";
  // Una anulada libera su letra: no cuenta.
  const suyas = (Array.isArray(revisiones) ? revisiones : []).filter(r => r && !r.anulada_at && (r.emision || "revision") === emision).map(r => texto(r.revision));
  if (como === "numeros") {
    const usados = suyas.filter(r => /^\d+$/.test(r)).map(Number);
    return String(usados.length ? Math.max(...usados) + 1 : 0);
  }
  const usados = suyas.map(numeroDeLetras).filter(n => n > 0);
  return letrasDeNumero(usados.length ? Math.max(...usados) + 1 : 1);
}

/**
 * Qué emisión se propone al subir una revisión nueva: si el documento ya se
 * emitió para construcción, sigue en construcción. No se vuelve a letras solo.
 */
export function emisionQueSigue(revisiones = []) {
  return (Array.isArray(revisiones) ? revisiones : []).some(r => r?.emision === "construccion" && !r.anulada_at) ? "construccion" : "revision";
}

/** Cómo se guarda una revisión escrita a mano: sin espacios y en mayúsculas. */
export const revisionLimpia = t => texto(t).toUpperCase().replace(/\s+/g, "");

/** ¿Ese documento ya tiene una revisión que se llama así? */
export function revisionRepetida(revisiones = [], revision) {
  const r = revisionLimpia(revision);
  return !!r && (Array.isArray(revisiones) ? revisiones : []).some(x => !x?.anulada_at && revisionLimpia(x?.revision) === r);
}

/** La vigente: la que nadie reemplazó. Si hay más de una sin reemplazar, la última. */
export function vigenteDe(revisiones = []) {
  const vivas = (Array.isArray(revisiones) ? revisiones : []).filter(r => r && !r.reemplazada_at);
  return enOrden(vivas)[0] || null;
}

/** Las revisiones, de la más nueva a la más vieja. */
export function enOrden(revisiones = []) {
  return [...(Array.isArray(revisiones) ? revisiones : [])].filter(Boolean)
    .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || Number(b.id || 0) - Number(a.id || 0));
}

// ── El código ───────────────────────────────────────────────────────────────

/**
 * La sigla que se propone para un proyecto, a partir de su nombre.
 *
 * Las iniciales de cada palabra, y la última palabra entera si es corta:
 * «RES BG» da RBG, «Casa Machala» da CM. De una sola palabra, sus tres
 * primeras letras: «Aeropuerto» da AER. Es una propuesta: se corrige al crear
 * el primer documento y queda guardada.
 */
export function siglaDe(nombre) {
  const palabras = sinTildes(nombre).toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").split(/\s+/).filter(Boolean)
    .filter(p => !["DE", "DEL", "LA", "EL", "LOS", "LAS", "Y"].includes(p));
  if (!palabras.length) return "PRY";
  if (palabras.length === 1) return palabras[0].slice(0, 3).padEnd(2, "X");
  const ultima = palabras[palabras.length - 1];
  const sigla = palabras.slice(0, -1).map(p => p[0]).join("") + (ultima.length <= 3 ? ultima : ultima[0]);
  return sigla.slice(0, 8);
}

/** Una sigla escrita a mano, como se guarda: letras y números, en mayúsculas, hasta 8. */
export const siglaLimpia = t => sinTildes(t).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

/** Un código escrito a mano, como se guarda: en mayúsculas y con guiones en vez de espacios. */
export const codigoLimpio = t => texto(t).toUpperCase().replace(/\s+/g, "-").replace(/-{2,}/g, "-");

const PRIMER_NUMERO = 101;

/**
 * El código que se propone: SIGLA-DISCIPLINA-NÚMERO.
 *
 * El número es el que sigue al más alto que ya tenga ese proyecto en esa
 * disciplina, y arranca en 101. Los códigos corregidos a mano que no siguen el
 * formato no cuentan, y no estorban.
 *
 * @param codigos  los que ya existen en el proyecto
 */
export function proponerCodigo({ sigla, disciplina, codigos = [] } = {}) {
  const s = siglaLimpia(sigla);
  const d = siglaLimpia(disciplina);
  if (!s || !d) return "";
  const base = `${s}-${d}-`;
  const usados = (Array.isArray(codigos) ? codigos : []).map(codigoLimpio)
    .filter(c => c.startsWith(base) && /^\d+$/.test(c.slice(base.length))).map(c => Number(c.slice(base.length)));
  return `${base}${usados.length ? Math.max(...usados) + 1 : PRIMER_NUMERO}`;
}

/** ¿Ese código ya lo usa otro documento del proyecto? */
export function codigoRepetido(documentos = [], codigo, exceptoId = null) {
  const c = codigoLimpio(codigo);
  return !!c && (Array.isArray(documentos) ? documentos : []).some(d => d && d.id !== exceptoId && codigoLimpio(d.codigo) === c);
}

// ── Los archivos ────────────────────────────────────────────────────────────

const MB = 1024 * 1024;
export const TOPE_DE_FABRICA_MB = 50;

// Las mismas clases que usan los archivos del proyecto (`proyecto_archivos.tipo`).
const CLASES = [
  [/\.(dwg|dxf|rvt|skp|3dm|ifc|step|stp|nwd|nwc)$/i, "cad"],
  [/\.(pdf)$/i, "pdf"],
  [/\.(jpe?g|png|webp|gif|heic|avif|tiff?)$/i, "imagen"],
  [/\.(xlsx?|csv|docx?|pptx?)$/i, "hoja"],
];
/** cad | pdf | imagen | hoja | otro */
export const claseDeArchivo = nombre => (CLASES.find(([re]) => re.test(texto(nombre)))?.[1]) || "otro";

/**
 * ¿Esta revisión se puede VER en el navegador? Un PDF o una imagen, sí; un CAD
 * o un modelo, solo si se le subió su PDF al lado. Lo demás se descarga: un
 * botón «Ver» que baja un DWG no es ver (Hernán, 9/12/2026).
 */
export const seVe = revision => !!revision?.vista || ["pdf", "imagen"].includes(revision?.archivo?.tipo);

/** «2,5 GB», «3,4 MB», «812 KB». */
export function pesoDice(bytes) {
  const n = Number(bytes) || 0;
  if (!n) return "";
  if (n >= 1024 * MB) return `${(n / (1024 * MB)).toFixed(n >= 10 * 1024 * MB ? 0 : 1).replace(".", ",")} GB`;
  return n >= MB ? `${(n / MB).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** El tope de un archivo para esta organización, en MB. */
export const topeDe = organizacion => (Number(organizacion?.tope_archivo_mb) > 0 ? Number(organizacion.tope_archivo_mb) : TOPE_DE_FABRICA_MB);

/** Por qué un archivo no se puede subir, o "" si entra. */
export function porQueNoEntra(archivo, topeMb = TOPE_DE_FABRICA_MB) {
  if (!archivo) return "Falta elegir el archivo.";
  if (!(Number(archivo.size) > 0)) return `«${archivo.name}» está vacío.`;
  if (archivo.size > topeMb * MB) return `«${archivo.name}» pesa ${pesoDice(archivo.size)} y el tope es ${topeMb} MB.`;
  return "";
}

/**
 * Dónde se guarda el archivo de una revisión. Siempre una ruta nueva —lleva la
 * hora—: una revisión jamás pisa el archivo de otra, que es lo que hace que lo
 * aprobado siga siendo lo que se aprobó.
 */
export function rutaDeRevision({ leadId, documentoId, revision, nombre, ahora = Date.now(), sufijo = "" }) {
  const limpio = sinTildes(nombre).replace(/[^\w.-]/g, "_").slice(-80) || "archivo";
  const rev = revisionLimpia(revision).replace(/[^A-Z0-9]/g, "") || "X";
  return `proyecto-${leadId}/documentos/${documentoId}/rev-${rev}-${ahora}${sufijo ? `-${sufijo}` : ""}-${limpio}`;
}

/**
 * Con qué nombre se descarga el archivo de una revisión: el código y la
 * revisión adelante, y después el nombre con que se subió. Afuera de FOREMAN
 * —en la carpeta de quien lo bajó, en un correo— se sigue sabiendo qué
 * documento es y cuál de sus revisiones. Si el nombre ya empieza con el
 * código, no se repite.
 *
 * nombreDeDescarga("RBG-ARQ-101", "B", "planta baja.pdf") → "RBG-ARQ-101 rev B - planta baja.pdf"
 */
export function nombreDeDescarga(codigo, revision, nombre) {
  const c = codigoLimpio(codigo);
  const r = revisionLimpia(revision);
  let n = String(nombre || "").trim() || "archivo";
  const adelante = [c, r && `rev ${r}`].filter(Boolean).join(" ");
  if (c && n.toUpperCase().startsWith(c)) {
    const resto = n.slice(c.length);
    // El archivo se llamaba como el código y nada más: queda «RBG-ARQ-101 rev 0.pdf».
    if (/^\.\w+$/.test(resto)) return `${adelante}${resto}`;
    n = resto.replace(/^[\s_-]+/, "") || n;
  }
  return adelante ? `${adelante} - ${n}` : n;
}

// ── Quién lo ve ─────────────────────────────────────────────────────────────
//
// Hernán, 1/12/2026: «el residente no tiene que ver un presupuesto que sí puede
// ver un PM», y se marca «por cargo». Sin lista lo ve todo el equipo; el
// Director, siempre. La base aplica la misma regla (migración 502).

/** La lista de cargos, sin repetidos, sin el Director —que ve siempre— y solo con cargos que existan. */
export function cargosLimpios(cargos, validos = null) {
  const lista = [...new Set((Array.isArray(cargos) ? cargos : []).map(c => texto(c)).filter(c => c && c !== "owner"))];
  return validos ? lista.filter(c => validos.includes(c)) : lista;
}

/** ¿Alguien con este cargo ve algo restringido a estos cargos? */
export const loVe = (cargos, cargo) => !cargosLimpios(cargos).length || cargo === "owner" || cargosLimpios(cargos).includes(cargo);

/**
 * Al guardar, quien restringe queda adentro: nadie se deja afuera de un
 * documento por error (y la base tampoco lo deja).
 */
export function cargosAlGuardar(cargos, miCargo, validos = null) {
  const lista = cargosLimpios(cargos, validos);
  if (!lista.length || miCargo === "owner" || !miCargo || lista.includes(miCargo)) return lista;
  return [...lista, miCargo];
}

/** ¿Dos listas de cargos dicen lo mismo? El orden no importa. */
export const mismosCargos = (a, b) => [...cargosLimpios(a)].sort().join() === [...cargosLimpios(b)].sort().join();

/**
 * Al cambiar quién ve una disciplina, qué documentos suyos cambian con ella:
 * los que tenían lo mismo que la disciplina. El que se marcó distinto a mano
 * —más abierto o más cerrado— se queda como está.
 *
 * Hernán, 1/12/2026: «todo el equipo puede ver todo excepto las carpetas o
 * archivos restringidos, que en ese caso se escoge quién sí los puede ver».
 * Restringir la carpeta restringe lo que tiene adentro, no solo lo que venga.
 *
 * @returns los ids de los documentos que siguen a la disciplina
 */
export function losQueSiguenALaDisciplina(documentos = [], disciplinaId, cargosDeAntes = []) {
  return documentos.filter(d => d.disciplina_id === disciplinaId && mismosCargos(d.cargos, cargosDeAntes)).map(d => d.id);
}

/** «Todo el equipo» o «Solo Gerente de Proyecto y Arquitecto». */
export function quienLoVeDice(cargos, etiquetas = {}) {
  const lista = cargosLimpios(cargos).map(c => etiquetas[c] || c);
  if (!lista.length) return "Todo el equipo";
  return `Solo ${lista.length === 1 ? lista[0] : `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}`}`;
}

/** ¿Este archivo del proyecto es de una revisión de Documentos? Se sabe por dónde está guardado. */
export const esDeDocumentos = archivo => /^proyecto-\d+\/documentos\//.test(texto(archivo?.storage_path));

/**
 * Los archivos del proyecto, sin los de documentos que esta persona no ve.
 *
 * El archivo de cada revisión es también un archivo del proyecto, y esa lista
 * la ve todo el que entra al proyecto: sin esto, el presupuesto restringido
 * aparecería ahí con su nombre. Se sacan los que son de Documentos y no están
 * entre las revisiones que la base le entregó a esta persona.
 *
 * @param idsQueVe  los ids de archivo de las revisiones que sí ve
 */
export function sinLosRestringidos(archivos = [], idsQueVe = []) {
  const ve = new Set(idsQueVe);
  return archivos.filter(a => !esDeDocumentos(a) || ve.has(a.id));
}

// ── Los de afuera ───────────────────────────────────────────────────────────

/**
 * En qué está el enlace de alguien de afuera. Vale todo el día en que vence.
 * @param hoy  «2026-12-01»
 * @returns { vale, dice, tono }
 */
export function estadoDelAcceso(acceso, hoy) {
  if (acceso?.cortado_at) return { vale: false, dice: "Desactivado", tono: "muted" };
  const vence = texto(acceso?.vence_el).slice(0, 10);
  if (vence && vence < hoy) return { vale: false, dice: `Venció el ${vence.split("-").reverse().join("/")}`, tono: "warning" };
  return { vale: true, dice: vence ? `Vale hasta el ${vence.split("-").reverse().join("/")}` : "Sin vencimiento", tono: "success" };
}

/** Los estados en que una revisión ya salió de la oficina: es lo que ve un externo. */
export const yaSalio = revision => !revision?.anulada_at && ["compartido", "aprobado"].includes(revision?.estado);

/**
 * De los documentos que se le eligen a un externo, las revisiones que hay que
 * compartir para que los vea: la vigente «En curso» de los que todavía no
 * tienen ninguna compartida. Elegirle un documento a alguien de afuera ES
 * compartírselo (Hernán, 1/12/2026: «compartí un link y… no puede ver archivos»).
 * Si el documento ya tiene una compartida, se le sigue mostrando esa: la que
 * está en preparación no se toca.
 */
export function porCompartir(documentos = [], elegidos = []) {
  return documentos.filter(d => elegidos.includes(d.id) && d.vigente?.estado === "en_curso" && !(d.revisiones || []).some(yaSalio)).map(d => d.vigente);
}

/**
 * Los documentos que ve un externo, para mostrarlo en FOREMAN: la misma regla
 * que aplica el servidor (api/_externo.js → documentosDelAcceso). Los elegidos
 * a mano, más los que entran por «ve todo» o por una disciplina entera: de
 * esos, no los restringidos a ciertos cargos ni los que no tienen nada compartido.
 * @returns ids
 */
export function loQueVeElExterno(acceso, documentos = []) {
  const aMano = new Set(acceso?.elegidos || []);
  const enteras = new Set(acceso?.disciplinas || []);
  return documentos.filter(d => aMano.has(d.id)
    || ((acceso?.ve_todo || enteras.has(d.disciplina_id)) && !cargosLimpios(d.cargos).length && (d.revisiones || []).some(yaSalio))).map(d => d.id);
}

/** «Todo el proyecto», «ARQ y EST enteras y 2 más», «3 documentos». */
export function alcanceDice(acceso, disciplinas = []) {
  if (acceso?.ve_todo) return "Ve todo el proyecto";
  const enteras = (acceso?.disciplinas || []).map(id => disciplinas.find(d => d.id === id)?.codigo).filter(Boolean);
  const n = (acceso?.elegidos || []).length;
  const sueltos = n ? `${n} ${n === 1 ? "documento" : "documentos"}` : "";
  if (enteras.length) return `Ve ${enteras.join(", ")} ${enteras.length === 1 ? "entera" : "enteras"}${sueltos ? ` y ${sueltos} más` : ""}`;
  return sueltos ? `Ve ${sueltos}` : "No ve ningún documento";
}

/** La fecha de acá a tantos días, «2026-12-31», para proponer el vencimiento. */
export function fechaEn(dias, desde = new Date()) {
  const f = new Date(desde.getTime() + dias * 86400000);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
}

/** Qué cambiar para que lo elegido quede como se marcó: { agregar, sacar }. */
export function cambioDeElegidos(antes = [], ahora = []) {
  const a = new Set(antes), b = new Set(ahora);
  return { agregar: [...b].filter(x => !a.has(x)), sacar: [...a].filter(x => !b.has(x)) };
}

// ── Quién aprobó ────────────────────────────────────────────────────────────
//
// Hernán, 1/12/2026: «lo puedo aprobar yo como director, o también un cliente».
// Son dos aprobaciones y cada una deja su firma (migración 507).

/**
 * Las firmas de una revisión: [{ quien: "interna" | "cliente", dice, cuando }].
 * Una aprobada de antes de la 507 no tiene ninguna: no se inventa.
 */
export function aprobacionesDe(revision) {
  const lista = [];
  if (revision?.aprobada_at) lista.push({ quien: "interna", dice: `Aprobada por ${texto(revision.aprobada_nombre) || "el equipo"}`, cuando: revision.aprobada_at });
  if (revision?.cliente_aprobo_at) lista.push({ quien: "cliente", dice: "Aprobada por el cliente", cuando: revision.cliente_aprobo_at });
  return lista.sort((a, b) => String(a.cuando).localeCompare(String(b.cuando)));
}

/** Los pasos que esta persona puede dar desde un estado: aprobar, solo con su permiso. */
export const pasosPara = (estado, puedeAprobar) => pasosDesde(estado).filter(p => p.a !== "aprobado" || puedeAprobar);

// ── El espacio ──────────────────────────────────────────────────────────────
//
// Hernán, 9/12/2026: ver cuánto ocupa la empresa y cada proyecto, ponerle un
// tope, avisar antes de llegar y no dejar subir al pasarlo. Y las versiones
// viejas, «solo marcarlas». Los números los da la base (migración 509).

export const GB = 1024 * MB;
/** Desde qué parte del cupo se avisa. */
export const AVISO_DESDE = 0.8;

/**
 * En qué está el espacio.
 * @param usado  bytes
 * @param cupo   bytes, o null/0 si no hay tope
 * @returns { hayCupo, parte (0–1), nivel: "bien" | "aviso" | "lleno", dice }
 */
export function espacioDe(usado, cupo) {
  const u = Math.max(0, Number(usado) || 0);
  const c = Number(cupo) > 0 ? Number(cupo) : 0;
  if (!c) return { hayCupo: false, parte: 0, nivel: "bien", dice: `${pesoDice(u) || "Nada"} en uso, sin tope` };
  const parte = u / c;
  const nivel = parte >= 1 ? "lleno" : parte >= AVISO_DESDE ? "aviso" : "bien";
  const cuanto = `${pesoDice(u) || "0 KB"} de ${pesoDice(c)} (${Math.min(999, Math.floor(parte * 100))} %)`;
  return { hayCupo: true, parte, nivel, dice: nivel === "lleno" ? `El espacio está lleno: ${cuanto}` : nivel === "aviso" ? `Queda poco espacio: ${cuanto}` : cuanto };
}

/** La suma de lo que devuelve cde_espacio(): { bytes, viejas_bytes, viejas, recibidos_bytes }. */
export function totalDeEspacio(filas = []) {
  const t = { bytes: 0, viejas_bytes: 0, viejas: 0, recibidos_bytes: 0 };
  for (const f of Array.isArray(filas) ? filas : []) for (const k of Object.keys(t)) t[k] += Number(f?.[k]) || 0;
  return t;
}

/** El cupo que escribió la persona, en GB, a bytes. "" o 0 = sin tope (null). Algo que no es un número = undefined. */
export function cupoEnBytes(gb) {
  const t = String(gb ?? "").trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n === 0 ? null : Math.round(n * GB);
}

/** ¿Esta revisión es una versión vieja? Reemplazada o anulada hace más de tantos meses. */
export function esVersionVieja(revision, meses = 6, ahora = new Date()) {
  if (!revision?.reemplazada_at) return false;
  const limite = new Date(ahora);
  limite.setMonth(limite.getMonth() - (Number(meses) > 0 ? Number(meses) : 6));
  return new Date(revision.reemplazada_at) < limite;
}

// ── Anular ──────────────────────────────────────────────────────────────────
//
// Hernán, 1/12/2026: «¿qué pasa si un residente sube mal un plano? ¿lo borra?».
// No se borra: se anula (migración 506). La anterior vuelve a ser la vigente,
// la anulada queda a la vista con su motivo, y su letra queda libre.

/** ¿El documento se quedó sin ninguna revisión viva? (se le anuló todo) */
export const sinNada = d => !d?.vigente && (d?.revisiones || []).length > 0 && d.revisiones.every(r => r.anulada_at);

/**
 * ¿Esta persona puede anular esta revisión? Solo la vigente. En curso, quien
 * puede editar el proyecto; si ya salió de la oficina, solo el Director. La
 * base aplica la misma regla.
 * @returns "" si puede, o por qué no
 */
export function porQueNoAnula(revision, { esVigente = false, editable = false, cargo = "" } = {}) {
  if (!revision || revision.anulada_at) return "Ya está anulada.";
  if (!esVigente) return "Solo se anula la revisión vigente.";
  if (!editable) return "No podés cambiar los documentos de este proyecto.";
  if (revision.estado !== "en_curso" && cargo !== "owner") return "Ya salió de la oficina: solo el Director puede anularla.";
  return "";
}

// ── Todos los proyectos ─────────────────────────────────────────────────────
//
// Hernán, 9/12/2026: «me gustaría una opción que podamos ver los archivos de
// todos los proyectos, no escogerlos individualmente».

/**
 * Los documentos de todos los proyectos, agrupados por proyecto en el orden de
 * la lista de proyectos (los aprobados primero). Un proyecto sin nada que
 * mostrar no aparece; uno que no está en la lista, tampoco. Dentro de cada uno,
 * por código: las disciplinas quedan juntas.
 * @returns [{ proyecto, documentos }]
 */
export function porProyecto(documentos = [], proyectos = []) {
  const de = {};
  for (const d of Array.isArray(documentos) ? documentos : []) (de[d.lead_id] = de[d.lead_id] || []).push(d);
  return (Array.isArray(proyectos) ? proyectos : []).filter(p => de[p.id]?.length)
    .map(p => ({ proyecto: p, documentos: de[p.id].slice().sort((a, b) => String(a.codigo).localeCompare(String(b.codigo))) }));
}

/** Una lista partida en tandas de a tantos. */
export function enTandas(lista = [], tam = 100) {
  const l = Array.isArray(lista) ? lista : [];
  const n = Math.max(1, Math.floor(Number(tam)) || 1);
  return Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));
}

// ── La lista ────────────────────────────────────────────────────────────────

/**
 * Los documentos de un proyecto, por disciplina y en el orden de la lista de
 * disciplinas. Los que no tienen disciplina van al final.
 *
 * @returns [{ disciplina: { id, codigo, nombre } | null, documentos: [] }]
 */
export function porDisciplina(documentos = [], disciplinas = []) {
  const orden = [...(Array.isArray(disciplinas) ? disciplinas : [])]
    .sort((a, b) => Number(a.orden || 0) - Number(b.orden || 0) || texto(a.codigo).localeCompare(texto(b.codigo)));
  const grupos = orden.map(d => ({ disciplina: d, documentos: [] }));
  const sueltos = { disciplina: null, documentos: [] };
  for (const doc of Array.isArray(documentos) ? documentos : []) {
    (grupos.find(g => g.disciplina.id === doc?.disciplina_id) || sueltos).documentos.push(doc);
  }
  const porCodigo = (a, b) => texto(a.codigo).localeCompare(texto(b.codigo), "es", { numeric: true });
  return [...grupos, sueltos].filter(g => g.documentos.length).map(g => ({ ...g, documentos: [...g.documentos].sort(porCodigo) }));
}

/**
 * Lo que se busca en la lista: por texto (código, título) y por estado de la
 * revisión vigente. `estado` vacío deja todo menos lo archivado, que solo sale
 * si se lo pide: lo que ya no se usa no tiene que estorbar a lo que sí.
 *
 * @param documentos  cada uno con su `vigente` (la revisión) ya puesta
 */
export function filtrar(documentos = [], { texto: q = "", estado = "" } = {}) {
  const busca = sinTildes(q).toLowerCase();
  return (Array.isArray(documentos) ? documentos : []).filter(d => {
    // El documento al que se le anuló todo no tiene vigente: va con lo archivado.
    const suyo = sinNada(d) ? "archivado" : d?.vigente?.estado || "en_curso";
    if (estado ? suyo !== estado : suyo === "archivado") return false;
    // En «Todos los proyectos» también se busca por el nombre del proyecto.
    return !busca || sinTildes(`${d.codigo} ${d.titulo} ${d.proyecto || ""}`).toLowerCase().includes(busca);
  });
}

/** Cuántos hay en cada estado: { en_curso, compartido, aprobado, archivado, total }. */
export function cuentaPorEstado(documentos = []) {
  const c = { en_curso: 0, compartido: 0, aprobado: 0, archivado: 0, total: 0 };
  for (const d of Array.isArray(documentos) ? documentos : []) {
    const e = sinNada(d) ? "archivado" : d?.vigente?.estado;
    if (e in c) c[e]++;
    c.total++;
  }
  return c;
}

// ── La historia ─────────────────────────────────────────────────────────────

/** Un renglón de la historia, en una frase. */
export function movimientoDice(m) {
  const rev = texto(m?.revision);
  const conRev = rev ? ` la revisión ${rev}` : "";
  if (m?.que === "creado") return `Creó el documento con la revisión ${texto(m.a) || rev}`;
  if (m?.que === "revision") return `Subió la revisión ${texto(m.a) || rev}${m.de ? `, que reemplaza a la ${texto(m.de)}` : ""}`;
  if (m?.que === "estado") return `Pasó${conRev} de ${estadoDice(m.de)} a ${estadoDice(m.a)}`;
  if (m?.que === "envio") return `Se envió${conRev} a ${texto(m.detalle) || "—"} (${texto(m.a)})`;
  if (m?.que === "cliente") return `El cliente aprobó${conRev}`;
  if (m?.que === "anulada") return `Anuló la revisión ${rev || texto(m.de)}${m.a ? `: la vigente vuelve a ser la ${texto(m.a)}` : ": el documento quedó sin revisión"}`;
  if (m?.que === "aprobacion") return `Le pidió al cliente que apruebe${conRev}`;
  if (m?.que === "datos") return texto(m.detalle) || "Corrigió los datos del documento";
  return texto(m?.detalle) || "—";
}

// ── La aprobación del cliente ───────────────────────────────────────────────

/** El título del punto con que se le pide al cliente aprobar una revisión. */
export const tituloDelPedido = (documento, revision) =>
  `Aprobar ${texto(documento?.codigo)} rev. ${texto(revision?.revision)} · ${texto(documento?.titulo)}`;

/**
 * Qué contestó el cliente sobre una revisión, leyendo el registro de
 * aprobaciones que FOREMAN ya lleva (`aprobaciones_cliente`).
 *
 * Una fila habla de esta revisión si es del punto con que se pidió y, además,
 * su archivo está entre los que se pidieron (esperando) o entre los que el
 * cliente tenía delante al contestar. El último pedido es el que vale.
 *
 * @param filas     las de `aprobaciones_cliente` del proyecto
 * @param revision  la revisión, con `aprobacion_task_id` y `archivo_id`
 * @returns null si nunca se le pidió · { estado: pendiente|aprobado|observado|retirado, cuando, nota, vence_el }
 */
export function aprobacionDe(filas = [], revision) {
  if (!revision?.aprobacion_task_id) return null;
  const id = Number(revision.archivo_id);
  const suyas = (Array.isArray(filas) ? filas : []).filter(f => {
    if (!f || f.task_id !== revision.aprobacion_task_id) return false;
    if (f.respuesta) return (Array.isArray(f.archivos) ? f.archivos : []).some(a => Number(a?.id) === id);
    const pide = Array.isArray(f.pide_archivos) ? f.pide_archivos.map(Number) : [];
    return !pide.length || pide.includes(id);
  }).sort((a, b) => String(a.pedida_at || "").localeCompare(String(b.pedida_at || "")) || Number(a.id) - Number(b.id));
  const f = suyas[suyas.length - 1];
  if (!f) return null;
  const estado = ["aprobado", "observado"].includes(f.respuesta) ? f.respuesta : f.retirada_at ? "retirado" : "pendiente";
  return {
    estado, pedida_at: f.pedida_at || null,
    cuando: estado === "retirado" ? f.retirada_at : f.respuesta_at || null,
    nota: texto(f.respuesta_nota), vence_el: f.vence_el ? String(f.vence_el).slice(0, 10) : null,
  };
}
