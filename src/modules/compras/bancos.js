// LOS BANCOS DEL ECUADOR, para elegir a cuál se transfiere.
//
// Hernán, 14/12/2026: «primero un dropdown para elegir el banco, seguro los
// puedes buscar en EC cuáles son».
//
// Los 23 bancos privados en actividad y BanEcuador, las 44 cooperativas del
// segmento 1 —las grandes— y las 4 mutualistas. Nombres según los listados con
// datos de la Superintendencia de Bancos y de la SEPS de junio a noviembre de
// 2026. Las cooperativas chicas son más de 300: van por «Otro», escritas.
//
// Se guarda el nombre, no un número: si un banco cambia de nombre, lo ya
// guardado se sigue leyendo.

export const BANCOS = [
  { grupo: "Los más usados", nombres: [
    "Banco Pichincha", "Banco Guayaquil", "Banco del Pacífico", "Produbanco", "Banco Bolivariano", "Banco Internacional", "Banco del Austro",
  ] },
  { grupo: "Otros bancos", nombres: [
    "Banco Amazonas", "Banco Atlántida", "Banco Capital", "Banco Codesarrollo", "Banco Comercial de Manabí", "Banco Coopnacional", "Banco de Loja",
    "Banco de Machala", "Banco del Litoral", "Banco Delbank", "Banco Diners Club", "Banco General Rumiñahui", "Banco ProCredit", "Banco Solidario",
    "Banco VisionFund", "BanEcuador", "Citibank",
  ] },
  { grupo: "Cooperativas", nombres: [
    "15 de Abril", "23 de Julio", "29 de Octubre", "9 de Octubre", "Alfonso Jaramillo León (CAJA)", "Alianza del Valle", "Ambato", "Andalucía", "Atuntaqui",
    "CACPE Biblián", "CACPE Gualaquiza", "CACPE Loja", "CACPE Pastaza", "CACPECO", "CACSPMEC", "Calceta", "Chibuleo", "Chone", "Comercio", "Cooprogreso",
    "El Sagrario", "ERCO", "Fernando Daquilema", "Guaranda", "Indígena SAC", "Jardín Azuayo", "JEP (Juventud Ecuatoriana Progresista)", "Kullki Wasi", "La Merced",
    "Lucha Campesina", "Manuel Esteban Godoy (CoopMego)", "Mushuc Runa", "Once de Junio", "OSCUS", "Pablo Muñoz Vega", "Padre Julián Lorente", "Pilahuín Tío",
    "Policía Nacional", "Riobamba", "San Francisco", "San José", "Santa Rosa", "Tulcán", "Virgen del Cisne",
  ].map(n => `Cooperativa ${n}`) },
  { grupo: "Mutualistas", nombres: ["Mutualista Ambato", "Mutualista Azuay", "Mutualista Imbabura", "Mutualista Pichincha"] },
];

const TODOS = new Set(BANCOS.flatMap(g => g.nombres));

/** ¿Está en la lista? Lo que no, se escribe por «Otro». */
export const estaEnLaLista = nombre => TODOS.has(String(nombre ?? "").trim());

// EL DE LA LISTA, para lo que NOVA lee de una foto (Hernán, 16/12/2026). En la
// foto viene «BANCO DE LA PRODUCCIÓN S.A. PRODUBANCO» o «Coop. de Ahorro y
// Crédito Jardín Azuayo Ltda.»: se le saca lo que no distingue y se busca. Una
// cooperativa se busca solo entre las cooperativas y una mutualista entre las
// mutualistas, porque «Pichincha» es un banco y también una mutualista.
const SOBRA = new Set(["banco", "del", "de", "la", "el", "los", "las", "y", "sa", "ca", "s", "a", "c", "cia", "ltda", "cooperativa", "coop",
  "ahorro", "ahorros", "credito", "cooperativo", "mutualista", "ecuador", "cuenta"]);
const nucleo = n => String(n ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ")
  .split(" ").filter(p => p && !SOBRA.has(p)).join(" ");
const clase = n => (/coop|cacpe|ahorro y cr[eé]dito/i.test(n) ? "Cooperativas" : /mutualista/i.test(n) ? "Mutualistas" : "bancos");
// Cada nombre con sus claves: entero, y lo de afuera y lo de adentro del paréntesis.
const CLAVES = BANCOS.flatMap(g => g.nombres.map(nombre => ({
  nombre, clase: g.grupo === "Cooperativas" || g.grupo === "Mutualistas" ? g.grupo : "bancos",
  claves: [nombre, nombre.replace(/\(.*\)/, ""), (nombre.match(/\((.*)\)/) || [])[1]].map(nucleo).filter(Boolean),
})));

/** El nombre de la lista que corresponde a lo escrito, o lo escrito si no se reconoce uno solo. */
export function bancoDeLaLista(escrito) {
  const dicho = String(escrito ?? "").trim();
  const suyo = nucleo(dicho);
  if (!suyo) return dicho;
  const candidatos = CLAVES.filter(c => c.clase === clase(dicho));
  const iguales = candidatos.filter(c => c.claves.includes(suyo));
  if (iguales.length === 1) return iguales[0].nombre;
  // Si no es igual, el que está entero adentro de lo escrito, palabra por palabra. El más largo.
  const adentro = candidatos.flatMap(c => c.claves.filter(k => ` ${suyo} `.includes(` ${k} `)).map(k => ({ nombre: c.nombre, largo: k.length })))
    .sort((a, b) => b.largo - a.largo);
  if (adentro.length && (adentro.length === 1 || adentro[0].largo > adentro[1].largo || adentro[0].nombre === adentro[1].nombre)) return adentro[0].nombre;
  return dicho;
}
