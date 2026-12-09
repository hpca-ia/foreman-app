// LA FRANJA «BASE DE PRUEBAS».
//
// Quien abre una vista previa tiene que saber, sin pensarlo, si lo que toca
// es de verdad. Va arriba de todo y en cualquier pantalla —FOREMAN, el portal
// del cliente, las firmas— porque se pone antes de que arranque cualquiera de
// ellas. Y el título de la pestaña lo dice también.
//
// No ocupa lugar en la página: es una cinta angosta que deja pasar los toques
// salvo sobre sí misma.

// HAY DOS BASES DE PRUEBAS (Hernán, 1/12/2026), y la franja dice cuál es: la de
// ADMIN es naranja y la del CDE, violeta. Cada una con su ícono y su nombre.
const NARANJA = { color: "#B45309", raya: "#9A4708", nombre: "PRUEBAS", icono: "pruebas", manifiesto: "/manifest-pruebas.json" };
export const CARAS = {
  admin: { ...NARANJA, titulo: "PRUEBAS ADMIN", texto: "BASE DE PRUEBAS · ADMIN · lo que hagas acá no toca los datos reales" },
  cde: {
    color: "#6D28D9", raya: "#5B21B6", nombre: "PRUEBAS CDE", icono: "pruebas-cde", manifiesto: "/manifest-pruebas-cde.json",
    titulo: "PRUEBAS CDE", texto: "BASE DE PRUEBAS · CDE · lo que hagas acá no toca los datos reales",
  },
  // Ni producción ni una de las dos: una vista previa a la que le falta su base
  // (ambiente.js) o una dirección puesta a mano en una computadora.
  otra: { ...NARANJA, titulo: "PRUEBAS", texto: "ESTA COPIA NO USA LA BASE DE ADMIN NI LA DEL CDE · avisale a Claude" },
};

export function ponerFranjaDePruebas(cual, doc = typeof document !== "undefined" ? document : null) {
  const cara = CARAS[cual] || CARAS.otra;
  if (!doc?.body || doc.getElementById("franja-de-pruebas")) return null;
  const f = doc.createElement("div");
  f.id = "franja-de-pruebas";
  f.setAttribute("role", "note");
  f.textContent = cara.texto;
  Object.assign(f.style, {
    position: "fixed", top: "0", left: "0", right: "0", zIndex: "100000",
    background: `repeating-linear-gradient(135deg, ${cara.color} 0 14px, ${cara.raya} 14px 28px)`,
    color: "#fff", font: "700 11px/1.9 Inter, -apple-system, sans-serif", letterSpacing: "0.6px",
    textAlign: "center", padding: "0 8px", paddingTop: "env(safe-area-inset-top)",
    boxShadow: "0 1px 4px rgba(0,0,0,.25)", pointerEvents: "none",
  });
  doc.body.appendChild(f);
  // Lo que había arriba de todo baja lo que mide la franja.
  doc.body.style.paddingTop = "21px";
  if (!doc.title.startsWith(cara.titulo)) doc.title = `${cara.titulo} · ${doc.title}`;
  // EL ACCESO DIRECTO DEL IPAD (Hernán, 30/11/2026: «voy a crear un acceso
  // directo... ¿podría tener otro color?»). El iPad toma el nombre y el color
  // de estas etiquetas al agregarlo a la pantalla de inicio: se llama PRUEBAS
  // (o PRUEBAS CDE) y la barra es del color de la franja, para no confundirlo
  // con el FOREMAN de verdad.
  const meta = (nombre, valor) => {
    let m = doc.querySelector(`meta[name="${nombre}"]`);
    if (!m) { m = doc.createElement("meta"); m.setAttribute("name", nombre); doc.head.appendChild(m); }
    m.setAttribute("content", valor);
  };
  meta("apple-mobile-web-app-title", cara.nombre);
  meta("theme-color", cara.color);
  // Y el ícono, con rayas y la palabra PRUEBAS o CDE (public/iconos), en la
  // pestaña, en el acceso directo del iPad y en la app de Chrome del Dock
  // (Hernán, 30/11/2026: «quiero que sea app en el dock»).
  for (const l of doc.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')) {
    l.setAttribute("href", l.getAttribute("href").replace("/iconos/foreman-", `/iconos/${cara.icono}-`));
  }
  const m = doc.querySelector('link[rel="manifest"]');
  if (m) m.setAttribute("href", cara.manifiesto);
  return f;
}
