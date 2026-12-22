// El cajón «Más» del menú, en el teléfono.
//
// Hernán, 11/12/2026: «En móvil no se ve completo el menú de opciones de
// observaciones, revisa». Al recorrer la pantalla en tamaño de teléfono salió,
// entre otras cosas, el cajón que abre «Más» en la barra de abajo: era una
// lista de una columna con tope en el 80% del alto. Con las trece secciones
// del Director medía 722, y de un teléfono se ven entre 450 y 675. Lo último
// —Gestión técnica, con Documentos y Observaciones— quedaba abajo sin nada que
// dijera que había que deslizar, y en un teléfono de 390 × 844 lo único
// cortado era, justo, Observaciones.
//
// Se le dibujaron dos salidas y eligió la A («Sí, la A»): DE A DOS POR FILA.
// Los grupos, los nombres y el orden son los mismos. Cambia que cada grupo va
// en dos columnas, que el número de lo que espera va sobre el dibujito (al
// lado del nombre no entra) y que el tope es la pantalla menos una franja.
//
// Acá se cuida la cuenta: que con las secciones que haya el cajón siga
// entrando entero en el teléfono más chico. Cómo se ve de verdad se midió en
// un navegador, en tamaño de teléfono y con toques; eso no está en estas
// pruebas, que no dibujan nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const menu = leer("../src/components/Sidebar.jsx");

// El cajón: lo que se dibuja cuando se toca «Más».
const desde = menu.indexOf("{verTodo && (");
const hasta = menu.indexOf('<div className="app-sidebar-spacer"');
const cajon = menu.slice(desde, hasta);
// El botón de cada sección, adentro del cajón.
const boton = cajon.slice(cajon.indexOf("<button key={m.v}"), cajon.indexOf("</button>", cajon.indexOf("<button key={m.v}")));

/** Cuántas secciones tiene escritas cada grupo del menú, en orden: hoy 2, 3, 7 y 5. */
function seccionesPorGrupo(codigo) {
  const grupos = codigo.slice(codigo.indexOf("const grupos = ["), codigo.indexOf("].map(([titulo, hijos])"));
  const inicios = [...grupos.matchAll(/\[(null|"[^"]+"), \[/g)].map(m => m.index);
  return inicios.map((i, n) => (grupos.slice(i, inicios[n + 1] ?? grupos.length).match(/\bitem\("/g) || []).length);
}
/**
 * Cuántas se ven A LA VEZ, como mucho, en cada grupo. En Gestión técnica hay cinco escritas y se
 * ven cuatro: «Consultas» sale solo para quien NO ve «Observaciones» (14/12/2026: las consultas van
 * adentro de Observaciones), así que nunca están las dos juntas.
 */
function seVenALaVez(codigo) {
  const escritas = seccionesPorGrupo(codigo);
  const nuncaJuntas = /puede\("observaciones\.ver"\) && item\("observaciones"/.test(codigo)
    && /puede\("cde\.ver"\) && !puede\("observaciones\.ver"\) && item\("consultas"/.test(codigo);
  return escritas.map((n, i) => (i === escritas.length - 1 && nuncaJuntas ? n - 1 : n));
}
const numero = (texto, patron, que) => { const m = patron.exec(texto); assert.ok(m, `no encontré ${que}`); return Number(m[1]); };

/** Lo que mide el cajón, sacado de los números que están escritos en el código. */
function altoDelCajon(porGrupo) {
  const [arriba, abajo] = (() => { const m = /padding: "(\d+)px \d+px (\d+)px", overflowY: "auto"/.exec(cajon); assert.ok(m, "el relleno de la lista"); return [Number(m[1]), Number(m[2])]; })();
  // El título «Ir a…» con su X: el relleno de arriba y de abajo, y el alto del botón.
  const titulo = (() => { const m = /padding: "(\d+)px \d+px (\d+)px" \}\}>\s*<span[^>]*>Ir a…/.exec(cajon); assert.ok(m, "el renglón del título"); return Number(m[1]) + Number(m[2]) + numero(cajon, /width: 30, height: (\d+)/, "el alto de la X"); })();
  // El nombre de cada grupo: su relleno y un renglón de letra chica, que en el navegador mide 11.
  const nombreDeGrupo = (() => { const m = /letterSpacing: 0\.5, padding: "(\d+)px \d+px (\d+)px"/.exec(cajon); assert.ok(m, "el nombre del grupo"); return Number(m[1]) + Number(m[2]) + 11; })();
  const fila = numero(boton, /minHeight: (\d+)/, "el alto del botón");
  const conNombre = porGrupo.length - 1;      // el primero (Tablero) no lleva nombre de grupo
  const filas = porGrupo.reduce((t, n) => t + Math.ceil(n / 2), 0);
  return arriba + titulo + conNombre * nombreDeGrupo + filas * fila + abajo;
}

test("el cajón va de a dos por fila, y ya no es una lista con tope en el 80% del alto", () => {
  assert.ok(desde > 0 && hasta > desde, "el cajón está, antes del perfil");
  assert.match(cajon, /display: "grid", gridTemplateColumns: "1fr 1fr"/, "cada grupo, en dos columnas iguales");
  assert.doesNotMatch(cajon, /80vh/, "el tope viejo");
  assert.doesNotMatch(cajon, /maxHeight: "\d+vh"/, "en `vh` el Safari del iPhone cuenta también lo que tapa su barra");
  assert.match(cajon, /maxHeight: "calc\(100% - 24px\)"/, "el tope es la pantalla menos una franja arriba, para tocar y cerrarlo");
  // La franja de arriba sirve porque el fondo oscuro cierra el cajón, y el cajón no se cierra a sí mismo.
  assert.match(cajon, /<div onClick=\{\(\) => setVerTodo\(false\)\}\s+style=\{\{ position: "fixed", inset: 0/);
  assert.match(cajon, /<div onClick=\{e => e\.stopPropagation\(\)\}/);
});

test("los grupos, los nombres y el orden son los de siempre: lo dibuja la misma lista que la barra", () => {
  assert.match(cajon, /\{grupos\.map\(\(\[titulo, hijos\]\) => \(/, "los mismos grupos que el menú de la computadora");
  assert.match(cajon, /<span style=\{\{ minWidth: 0 \}\}>\{m\.label\}<\/span>/, "el nombre completo, no el corto de la barra");
  assert.doesNotMatch(cajon, /m\.corto/);
  assert.match(boton, /onClick=\{\(\) => \{ setVista\(m\.v\); setVerTodo\(false\); \}\}/, "elegir lleva a la sección y cierra el cajón");
  // Arriba, Tablero y Oficina (13/12/2026). Gestión técnica: Documentos, Observaciones, Punch list, Materiales y Consultas.
  // Obra tiene ocho desde «Liquidaciones» (22/12/2026), que va al lado de la séptima: no abre otra fila.
  assert.deepEqual(seccionesPorGrupo(menu), [2, 3, 8, 5], "Tablero y Oficina · Proyectos · Obra · Gestión técnica");
  // Pero «Consultas» va adentro de Observaciones (14/12/2026, «La A»): en el menú sale solo para quien
  // no ve Observaciones. A la vez, en Gestión técnica se ven cuatro.
  assert.match(menu, /puede\("cde\.ver"\) && !puede\("observaciones\.ver"\) && item\("consultas", "Consultas"/);
  assert.deepEqual(seVenALaVez(menu), [2, 3, 8, 4]);
  // «Punch list» tiene su entrada (16/12/2026: «quería decir que lo pongas en el menú principal»), al lado de Observaciones.
  assert.match(menu, /tieneElPunchList\(puede\) && item\("punchList", "Punch list", ListChecks, "Punch"\),/);
  // «Materiales» (20/12/2026, el módulo 4 del CDE) va debajo de «Punch list», detrás del mismo permiso.
  assert.match(menu, /item\("punchList", "Punch list", ListChecks, "Punch"\),\s*(?:\/\/[^\n]*\n\s*)*puede\("cde\.ver"\) && item\("materiales", "Materiales", PackageCheck, "Material\."\),/);
});

test("LA CUENTA: con las diecisiete secciones que se ven a la vez entra entero en el teléfono más chico, sin deslizar", () => {
  const TELEFONO_MAS_CHICO = 568;     // 320 × 568
  const franja = numero(cajon, /maxHeight: "calc\(100% - (\d+)px\)"/, "la franja de arriba");
  const alto = altoDelCajon(seVenALaVez(menu));
  // Con «Consultas» en el menú (12/12/2026) Gestión técnica había abierto una fila más: 544, justo lo que
  // deja el teléfono más chico. Con las consultas adentro de Observaciones (14/12/2026) volvió a 500. Y con
  // «Punch list» en el menú (16/12/2026) esa fila se abre de nuevo: 544, justo. Ya no queda lugar para otra.
  // «Materiales» (20/12/2026) fue al lado de «Punch list», en la media fila que sobraba: sigue en 544.
  assert.equal(alto, 544);
  assert.ok(alto <= TELEFONO_MAS_CHICO - franja,
    `el cajón mide ${alto} y en el teléfono más chico hay ${TELEFONO_MAS_CHICO - franja}: ya no entra entero. `
    + "Si se agregó una sección, o se achica algo o se acepta que ahí haya que deslizar (lo avisa «Hay más abajo»): preguntarle a Hernán.");
  // Lo que era antes: una columna, un renglón de 44 por sección. Hoy son diecisiete secciones en nueve filas.
  const seVen = seVenALaVez(menu);
  assert.equal(seVen.reduce((t, n) => t + n, 0), 17);
  assert.equal(seVen.reduce((t, n) => t + Math.ceil(n / 2), 0), 9);
  const enUnaColumna = alto + (17 - 9) * 44;
  assert.ok(enUnaColumna > 675, "en una columna no entraba ni en un teléfono de 390 × 844, que deja 675");
});

test("una sección más en el hueco que queda no agranda el cajón; la que abre otra fila, sí, y la cuenta lo avisa", () => {
  const hoy = altoDelCajon([2, 3, 8, 4]);
  assert.equal(hoy, altoDelCajon(seVenALaVez(menu)), "lo que se ve a la vez hoy");
  assert.equal(altoDelCajon([1, 3, 8, 4]), hoy, "Oficina fue al lado de Tablero (13/12/2026)");
  // Proyectos tiene tres: queda media fila libre. Arriba, en Obra (ocho) y en Gestión técnica (cuatro a la vez), las filas están llenas.
  assert.equal(altoDelCajon([2, 4, 8, 4]), hoy, "una cuarta en Proyectos va al lado de Presupuestos");
  assert.equal(altoDelCajon([2, 3, 7, 4]), hoy, "la octava de Obra, «Liquidaciones» (22/12/2026), fue al lado de la séptima");
  assert.equal(altoDelCajon([2, 3, 8, 3]), hoy, "«Materiales» (20/12/2026) fue al lado de Punch list: con tres medía lo mismo");
  // La tercera de Gestión técnica abrió otra fila: pasó con «Consultas» en el menú (12/12/2026), hasta que fue
  // adentro de Observaciones (14/12/2026), y de nuevo con «Punch list» (16/12/2026).
  assert.equal(altoDelCajon([2, 3, 7, 2]), hoy - 44, "antes de «Punch list» medía una fila menos");
  // En el teléfono más chico ya no queda lugar para otra fila: la que la abra hace caer la prueba de arriba, a propósito.
  const disponible = 568 - 24;
  assert.equal(hoy, disponible, "hoy entra justo");
  assert.ok(altoDelCajon([3, 3, 7, 4]) > disponible, "una fila más ya no entra");
  assert.ok(altoDelCajon([2, 3, 7, 5]) > disponible, "una quinta en Gestión técnica ya abre otra fila");
  assert.ok(altoDelCajon([2, 3, 9, 4]) > disponible);
  // Un grupo nuevo suma su nombre además de sus filas.
  assert.equal(altoDelCajon([2, 3, 7, 4, 1]), hoy + 24 + 44);
});

test("un nombre largo baja a un segundo renglón dentro del mismo alto: la fila no crece", () => {
  const alto = numero(boton, /minHeight: (\d+)/, "el alto mínimo");
  const renglon = numero(boton, /lineHeight: "(\d+)px"/, "el alto del renglón");
  const relleno = numero(boton, /padding: "(\d+)px \d+px"/, "el relleno de arriba y de abajo");
  assert.equal(alto, 44, "el alto de siempre, el mínimo para acertarle con el dedo");
  assert.equal(2 * renglon + 2 * relleno, alto, "dos renglones y el relleno miden lo mismo que un botón de un renglón");
  assert.match(boton, /width: "100%", minWidth: 0, display: "flex", alignItems: "center"/, "el botón no se ensancha por un nombre largo");
  // En el teléfono más angosto la letra baja un punto, para que «Observaciones» —una sola palabra, en negrita— entre.
  assert.match(boton, /fontSize: "clamp\(13px, 3\.9vw, 14px\)"/);
  assert.ok(320 * 0.039 < 13 && 360 * 0.039 > 14, "13 en 320 de ancho; 14 de 360 para arriba");
});

test("el número de lo que espera va sobre el dibujito, no al lado del nombre", () => {
  assert.match(boton, /<span style=\{\{ position: "relative", display: "inline-flex", flexShrink: 0 \}\}>\s*<m\.Icon size=\{18\} \/>\s*\{esperan > 0 && \(\s*<span style=\{\{ position: "absolute", top: -8, right: -4/,
    "el globito va encima del dibujito, en su esquina");
  assert.doesNotMatch(boton, /marginLeft: "auto"/, "al final del renglón no entra: «Observaciones» con su número pide más que media fila");
  assert.match(boton, /\{esperan > 99 \? "99\+" : esperan\}/);
  assert.match(cajon, /const esperan = pendientes\[m\.v\] > 0 \? pendientes\[m\.v\] : 0;/);
  // Como el número queda antes del nombre, a quien le leen la pantalla se le dice bien.
  assert.match(boton, /aria-label=\{esperan \? `\$\{m\.label\}, \$\{esperan\} \$\{esperan === 1 \? "pendiente" : "pendientes"\}` : undefined\}/);
  // En la computadora el menú no cambió: ahí el número sigue al final del nombre.
  const deLaBarra = menu.slice(menu.indexOf("const Boton = ({ m }) => ("), menu.indexOf("// Cada grupo con lo que de verdad tenga"));
  assert.match(deLaBarra, /pendientes\[m\.v\] > 0 && \(\s*<span style=\{\{ marginLeft: "auto"/);
});

test("si no entra entero —el teléfono acostado—, abajo dice «Hay más abajo»", () => {
  const quedaAbajo = new Function(`return ${/const quedaAbajo = (.+);/.exec(menu)[1]}`)();
  // Acostado, 667 × 375: el cajón tiene 351 de alto para 500.
  assert.equal(quedaAbajo({ scrollHeight: 500, scrollTop: 0, clientHeight: 351 }), true);
  assert.equal(quedaAbajo({ scrollHeight: 500, scrollTop: 80, clientHeight: 351 }), true);
  assert.equal(quedaAbajo({ scrollHeight: 500, scrollTop: 149, clientHeight: 351 }), false, "deslizado hasta abajo");
  assert.equal(quedaAbajo({ scrollHeight: 500, scrollTop: 143, clientHeight: 351 }), false, "lo que falta es solo el relleno del final");
  // Parado entra entero.
  assert.equal(quedaAbajo({ scrollHeight: 500, scrollTop: 0, clientHeight: 500 }), false);
  assert.equal(quedaAbajo(null), false, "con el cajón cerrado no hay nada que mirar");

  assert.match(cajon, /<div ref=\{listaDelCajon\} onScroll=\{e => setHayMasAbajo\(quedaAbajo\(e\.currentTarget\)\)\}/, "se mira al deslizar");
  assert.match(menu, /if \(!verTodo\) return undefined;\s*const mirar = \(\) => setHayMasAbajo\(quedaAbajo\(listaDelCajon\.current\)\);\s*mirar\(\);\s*window\.addEventListener\("resize", mirar\);\s*return \(\) => window\.removeEventListener\("resize", mirar\);\s*\}, \[verTodo\]\);/,
    "y al abrirlo, y cuando se gira el teléfono");
  assert.match(cajon, /\{hayMasAbajo && \(\s*<div style=\{\{ position: "absolute", left: 0, right: 0, bottom: 0, height: 54, pointerEvents: "none"/, "es un cartel: no tapa los toques");
  assert.match(cajon, /Hay más abajo/);
  // La lista es lo que se desliza; la caja de afuera sostiene el cartel y recorta las esquinas.
  assert.match(cajon, /position: "relative", background: colors\.surface, width: "100%"[\s\S]{0,160}display: "flex",\s*flexDirection: "column", overflow: "hidden"/);
  assert.match(cajon, /overflowY: "auto", minHeight: 0 \}\}/);
});

test("el cajón sigue siendo solo del teléfono: en la computadora el botón «Más» no está", () => {
  const css = leer("../src/theme/tokens.css");
  const telefono = css.indexOf("@media (max-width: 768px) {");
  assert.ok(css.indexOf(".nav-mas { display: none; }") > 0 && css.indexOf(".nav-mas { display: none; }") < telefono, "escondido de entrada");
  assert.ok(css.indexOf(".nav-mas { display: flex; }") > telefono, "y a la vista con la barra de abajo");
  assert.match(menu, /\{escondidos\.length > 0 && \(\s*<button onClick=\{\(\) => setVerTodo\(true\)\} className="app-nav-item nav-mas"/, "si todo entra en la barra, no hay «Más»");
});
