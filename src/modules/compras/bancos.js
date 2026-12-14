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
