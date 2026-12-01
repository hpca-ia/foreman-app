// LA FRANJA «BASE DE PRUEBAS».
//
// Quien abre una vista previa tiene que saber, sin pensarlo, si lo que toca
// es de verdad. Va arriba de todo y en cualquier pantalla —FOREMAN, el portal
// del cliente, las firmas— porque se pone antes de que arranque cualquiera de
// ellas. Y el título de la pestaña lo dice también.
//
// No ocupa lugar en la página: es una cinta angosta que deja pasar los toques
// salvo sobre sí misma.

export const TEXTO_DE_PRUEBAS = "BASE DE PRUEBAS · lo que hagas acá no toca los datos reales";

export function ponerFranjaDePruebas(doc = typeof document !== "undefined" ? document : null) {
  if (!doc?.body || doc.getElementById("franja-de-pruebas")) return null;
  const f = doc.createElement("div");
  f.id = "franja-de-pruebas";
  f.setAttribute("role", "note");
  f.textContent = TEXTO_DE_PRUEBAS;
  Object.assign(f.style, {
    position: "fixed", top: "0", left: "0", right: "0", zIndex: "100000",
    background: "repeating-linear-gradient(135deg, #B45309 0 14px, #9A4708 14px 28px)",
    color: "#fff", font: "700 11px/1.9 Inter, -apple-system, sans-serif", letterSpacing: "0.6px",
    textAlign: "center", padding: "0 8px", paddingTop: "env(safe-area-inset-top)",
    boxShadow: "0 1px 4px rgba(0,0,0,.25)", pointerEvents: "none",
  });
  doc.body.appendChild(f);
  // Lo que había arriba de todo baja lo que mide la franja.
  doc.body.style.paddingTop = "21px";
  if (!/^PRUEBAS · /.test(doc.title)) doc.title = `PRUEBAS · ${doc.title}`;
  // EL ACCESO DIRECTO DEL IPAD (Hernán, 30/11/2026: «voy a crear un acceso
  // directo... ¿podría tener otro color?»). El iPad toma el nombre y el color
  // de estas etiquetas al agregarlo a la pantalla de inicio: se llama PRUEBAS
  // y la barra es naranja, para no confundirlo con el FOREMAN de verdad.
  const meta = (nombre, valor) => {
    let m = doc.querySelector(`meta[name="${nombre}"]`);
    if (!m) { m = doc.createElement("meta"); m.setAttribute("name", nombre); doc.head.appendChild(m); }
    m.setAttribute("content", valor);
  };
  meta("apple-mobile-web-app-title", "PRUEBAS");
  meta("theme-color", "#B45309");
  // Y el ícono: el naranja con rayas y la palabra PRUEBAS (public/iconos), en la
  // pestaña, en el acceso directo del iPad y en la app de Chrome del Dock
  // (Hernán, 30/11/2026: «quiero que sea app en el dock»).
  for (const l of doc.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')) {
    l.setAttribute("href", l.getAttribute("href").replace("/iconos/foreman-", "/iconos/pruebas-"));
  }
  const m = doc.querySelector('link[rel="manifest"]');
  if (m) m.setAttribute("href", "/manifest-pruebas.json");
  return f;
}
