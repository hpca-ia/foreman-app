// Dos bases de pruebas, una para ADMIN y otra para el CDE (Hernán, 1/12/2026:
// «quiero que los dos trabajen en paralelo, de forma independiente»).
//
// Lo que cuidan: ninguna vista previa usa producción ni la base del otro chat,
// aunque falte una variable o esté mal cargada; la llave de una base no viaja
// a la otra; y cada refresco escribe en una sola.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, cpSync, rmSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { BASES, PRODUCCION, SIN_BASE, baseDeVistaPrevia, cualBase, direccionDe, esDePruebas, esRamaDelCde } from "../src/lib/ambiente.js";
import { CARAS, ponerFranjaDePruebas } from "../src/lib/franjaDePruebas.js";

const codigo = r => readFileSync(new URL(r, import.meta.url), "utf8");
const raiz = fileURLToPath(new URL("..", import.meta.url));
const ADMIN = "https://kmjvowggbuvukzskyopz.supabase.co";

/** ambiente.js con otro identificador del CDE: uno inventado, o ninguno. */
const conCde = async (ref = "abcdefghijklmnopqrst") => {
  const c = codigo("../src/lib/ambiente.js").replace(/(cde: \{ nombre: "foreman-cde", ref: )"[a-z]*"/, `$1"${ref}"`);
  return { ref, url: `https://${ref}.supabase.co`, ...await import(`data:text/javascript,${encodeURIComponent(c)}`) };
};

test("la pantalla, el servidor y los comandos tienen los mismos identificadores", () => {
  assert.equal(codigo("../api/_ambiente.js"), codigo("../src/lib/ambiente.js"));
  const sh = codigo("../scripts/bases.sh");
  const ref = n => sh.match(new RegExp(`^${n}="([a-z]*)"$`, "m"))?.[1];
  assert.equal(`https://${ref("REF_PRODUCCION")}.supabase.co`, PRODUCCION);
  assert.equal(ref("REF_ADMIN"), BASES.admin.ref);
  assert.equal(ref("REF_CDE"), BASES.cde.ref);
  const refs = [ref("REF_PRODUCCION"), BASES.admin.ref, BASES.cde.ref];
  for (const r of refs) assert.match(r, /^[a-z]{20}$/);
  assert.equal(new Set(refs).size, 3, "las tres son distintas");
});

test("la rama cde y sus hijas son del CDE; las demás, de ADMIN", () => {
  for (const r of ["cde", "cde-documentos", "cde-1b"]) assert.equal(esRamaDelCde(r), true, r);
  for (const r of ["main", "pruebas", "dos-bases", "cdelta", "mi-cde", "cde_x", "CDE", "cde-", "", undefined, null]) assert.equal(esRamaDelCde(r), false, String(r));
});

test("cada rama usa su base, y ninguna otra", async () => {
  const c = await conCde();
  const variables = { url: ADMIN, llave: "llave-admin", llaveCde: "llave-cde" };
  for (const rama of ["cde", "cde-documentos"]) {
    assert.deepEqual(c.baseDeVistaPrevia({ rama, ...variables }), { url: c.url, llave: "llave-cde" }, rama);
  }
  for (const rama of ["pruebas", "dos-bases", undefined]) {
    assert.deepEqual(c.baseDeVistaPrevia({ rama, ...variables }), { url: ADMIN, llave: "llave-admin" }, String(rama));
  }
  assert.equal(c.cualBase(c.url), "cde");
  assert.equal(c.esDePruebas(c.url), true);
});

test("si falta algo o está mal, se queda sin base: ni producción, ni la del otro, ni la llave del otro", async () => {
  const c = await conCde();
  const casos = [
    { rama: "cde", url: ADMIN, llave: "llave-admin", llaveCde: "" },
    { rama: "cde-x", url: PRODUCCION, llave: "llave-admin", llaveCde: undefined },
    { rama: "pruebas", url: "", llave: "", llaveCde: "llave-cde" },
    { rama: "pruebas", url: PRODUCCION, llave: "llave", llaveCde: "llave-cde" },
    { rama: "pruebas", url: c.url, llave: "llave-cde", llaveCde: "llave-cde" },
    { rama: "pruebas", url: ADMIN + ".otro.com", llave: "llave" },
    { rama: "pruebas", url: ADMIN, llave: "  ", llaveCde: "llave-cde" },
  ];
  for (const caso of casos) {
    const b = c.baseDeVistaPrevia(caso);
    assert.equal(b.url, SIN_BASE, JSON.stringify(caso));
    assert.equal(b.llave, "");
    assert.ok(b.falta, "dice por qué");
  }
  // Sin identificador, el CDE no usa ninguna, aunque tenga llave.
  const sinRef = await conCde("");
  assert.equal(sinRef.baseDeVistaPrevia({ rama: "cde", url: ADMIN, llave: "a", llaveCde: "b" }).url, SIN_BASE);
  assert.equal(sinRef.direccionDe("cde"), SIN_BASE);
  // Con el de verdad, va a la suya.
  assert.deepEqual(baseDeVistaPrevia({ rama: "cde", url: ADMIN, llave: "a", llaveCde: "b" }), { url: direccionDe("cde"), llave: "b" });
});

test("una base vacía no se confunde con ninguna, y el bloqueo de envíos cubre las dos", async () => {
  assert.equal(cualBase(""), "otra");
  assert.equal(cualBase(SIN_BASE), "otra");
  assert.equal(cualBase(`${PRODUCCION}/`), "produccion");
  assert.equal(esDePruebas(PRODUCCION), false);
  assert.equal(esDePruebas(`${ADMIN}/`), true);
  const { noSaleNada } = await import("../api/_vistaPrevia.js");
  assert.equal(noSaleNada({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "cde" }), true);
  assert.equal(noSaleNada({ SUPABASE_URL: ADMIN }), true);
  assert.equal(noSaleNada({ SUPABASE_URL: PRODUCCION }), false);
  assert.equal(noSaleNada({ SUPABASE_URL: direccionDe("cde") }), true);
  assert.match(codigo("../api/_vistaPrevia.js"), /return esDePruebas\(env\.SUPABASE_URL\)/);
});

test("el servidor: la dirección y la llave salen juntas, y nadie más lee la llave", () => {
  for (const f of readdirSync(new URL("../api", import.meta.url)).filter(x => x.endsWith(".js") && x !== "_supabase.js")) {
    assert.ok(!codigo(`../api/${f}`).includes("process.env.SUPABASE_SECRET_KEY"), f);
  }
  const correr = env => {
    const r = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e",
      'const { SUPABASE_URL, llaveSecreta, configurado } = await import("./api/_supabase.js"); console.log(JSON.stringify([SUPABASE_URL, llaveSecreta(), configurado()]));'],
      { cwd: raiz, encoding: "utf8", env: { PATH: process.env.PATH, ...env } });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const v = { SUPABASE_URL: ADMIN, SUPABASE_SECRET_KEY: "admin" };
  assert.deepEqual(correr({ ...v, VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "pruebas" }), [ADMIN, "admin", true]);
  assert.deepEqual(correr({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "pruebas", SUPABASE_SECRET_KEY: "prod" }), [SIN_BASE, "", false]);
  assert.deepEqual(correr({ ...v, VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "cde" }), [SIN_BASE, "", false], "sin su llave, el CDE no usa la de ADMIN");
  assert.deepEqual(correr({ ...v, SUPABASE_SECRET_KEY_CDE: "cde", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "cde" }), [direccionDe("cde"), "cde", true]);
  // Production, igual que siempre, aunque la llave del CDE estuviera ahí.
  assert.deepEqual(correr({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main", SUPABASE_SECRET_KEY: "prod", SUPABASE_SECRET_KEY_CDE: "cde" }), [PRODUCCION, "prod", true]);
  assert.deepEqual(correr({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main", SUPABASE_SECRET_KEY: "prod" }), [PRODUCCION, "prod", true]);
  assert.deepEqual(correr({ SUPABASE_SECRET_KEY: "x" }), [PRODUCCION, "x", true]);
});

test("la pantalla elige igual, y fuera de una vista previa no cambia", () => {
  const s = codigo("../src/lib/supabase.js");
  assert.match(s, /process\.env\.REACT_APP_ENTORNO === "preview"\s+\? baseDeVistaPrevia\(\{/);
  assert.match(s, /rama: process\.env\.REACT_APP_RAMA/);
  assert.match(s, /llaveCde: process\.env\.REACT_APP_SUPABASE_KEY_CDE/);
  assert.match(s, /export const SUPABASE_URL = deVistaPrevia \? deVistaPrevia\.url : usarDeAfuera \? deAfuera : PRODUCCION;/);
  const { build, prebuild } = JSON.parse(codigo("../package.json")).scripts;
  assert.match(build, /REACT_APP_RAMA="\$\{VERCEL_GIT_COMMIT_REF:-\}"/);
  assert.equal(prebuild, "node scripts/version.mjs && node scripts/base-del-build.mjs");
});

test("una vista previa sin su base no se arma, y dice qué falta; producción ni lo mira", () => {
  const armar = env => spawnSync(process.execPath, ["scripts/base-del-build.mjs"], { cwd: raiz, encoding: "utf8", env: { PATH: process.env.PATH, ...env } });
  const bien = { SUPABASE_URL: ADMIN, SUPABASE_SECRET_KEY: "s", REACT_APP_SUPABASE_URL: ADMIN, REACT_APP_SUPABASE_KEY: "p" };
  let r = armar({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "pruebas", ...bien });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /«pruebas» con la base foreman-pruebas/);
  r = armar({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "pruebas", ...bien, SUPABASE_SECRET_KEY: "" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /para el servidor, falta la llave de foreman-pruebas/);
  assert.doesNotMatch(r.stderr, /para la pantalla/);
  r = armar({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "cde-x", ...bien });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /«cde-x» va con la base foreman-cde/);
  assert.match(r.stderr, /para el servidor, falta la llave de foreman-cde/);
  r = armar({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "cde-x", ...bien, SUPABASE_SECRET_KEY_CDE: "s", REACT_APP_SUPABASE_KEY_CDE: "p" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /«cde-x» con la base foreman-cde/);
  for (const env of [{ VERCEL_ENV: "production" }, {}]) assert.equal(armar(env).status, 0);
});

test("la franja dice cuál es, con su color, su nombre y su ícono", () => {
  const ver = cual => {
    const { window } = new JSDOM('<!doctype html><head><title>FOREMAN</title><link rel="icon" href="/iconos/foreman-32.png"><link rel="apple-touch-icon" href="/iconos/foreman-180.png"><link rel="manifest" href="/manifest.json"></head><body></body>');
    const d = window.document, f = ponerFranjaDePruebas(cual, d);
    return { texto: f.textContent, titulo: d.title, color: d.querySelector('meta[name="theme-color"]').content,
      nombre: d.querySelector('meta[name="apple-mobile-web-app-title"]').content, icono: d.querySelector('link[rel="icon"]').getAttribute("href"),
      manifiesto: d.querySelector('link[rel="manifest"]').getAttribute("href") };
  };
  assert.deepEqual(ver("admin"), { texto: CARAS.admin.texto, titulo: "PRUEBAS ADMIN · FOREMAN", color: "#B45309", nombre: "PRUEBAS", icono: "/iconos/pruebas-32.png", manifiesto: "/manifest-pruebas.json" });
  assert.deepEqual(ver("cde"), { texto: CARAS.cde.texto, titulo: "PRUEBAS CDE · FOREMAN", color: "#6D28D9", nombre: "PRUEBAS CDE", icono: "/iconos/pruebas-cde-32.png", manifiesto: "/manifest-pruebas-cde.json" });
  assert.match(CARAS.admin.texto, /^BASE DE PRUEBAS · ADMIN/);
  assert.match(CARAS.cde.texto, /^BASE DE PRUEBAS · CDE/);
  // Una copia sin su base no dice que es de pruebas.
  assert.equal(ver("otra").texto, CARAS.otra.texto);
  assert.doesNotMatch(CARAS.otra.texto, /BASE DE PRUEBAS/);
  assert.match(codigo("../src/index.js"), /if \(esBaseDePruebas\) ponerFranjaDePruebas\(baseActual\);/);
  for (const n of ["32", "180", "192", "512", "512-maskable"]) {
    assert.ok(existsSync(new URL(`../public/iconos/pruebas-cde-${n}.png`, import.meta.url)), n);
  }
  const m = JSON.parse(codigo("../public/manifest-pruebas-cde.json"));
  assert.equal(m.short_name, "PRUEBAS CDE");
  for (const i of m.icons) assert.match(i.src, /^\/iconos\/pruebas-cde-/);
});

// ── El refresco, de verdad, con programas de mentira ──────────────────────
//
// Corre el comando entero en carpetas temporales. psql, pg_dump, brew y npm son
// de mentira: anotan a qué base los llamaron, y ninguno usa la red.

const PROD_REF = "qxoincfvscvbqvoxamdi", ADMIN_REF = BASES.admin.ref, CDE_REF = "abcdefghijklmnopqrst";
const con = ref => `postgresql://postgres.${ref}:clave@aws.pooler.supabase.com:5432/postgres`;

function escenario({ admin = {}, cde = {}, refCde = CDE_REF, anotado = "", falla = "" } = {}) {
  const d = mkdtempSync(join(tmpdir(), "dos-bases-"));
  const A = join(d, "foreman-app"), C = join(d, "foreman-cde"), B = join(d, "bin"), L = join(d, "libpq", "bin");
  for (const x of [A, C, B, L]) mkdirSync(x, { recursive: true });
  cpSync(join(raiz, "scripts"), join(A, "scripts"), { recursive: true });
  const bases = join(A, "scripts", "bases.sh");
  writeFileSync(bases, readFileSync(bases, "utf8").replace(/^REF_CDE=.*$/m, `REF_CDE="${refCde}"`));
  const env = o => Object.entries(o).map(([k, v]) => `${k}=${v}\n`).join("");
  writeFileSync(join(A, ".env.local"), env({ DATABASE_URL: con(PROD_REF), DATABASE_URL_PRUEBAS: con(ADMIN_REF), ...admin }));
  writeFileSync(join(C, ".env.local"), env({ DATABASE_URL: con(CDE_REF), ...cde }));
  writeFileSync(join(C, "package.json"), '{ "scripts": { "cde-en-pruebas": "x" } }');
  const registro = join(d, "registro"), sql = join(d, "sql");
  writeFileSync(registro, "");
  const programa = (ruta, texto) => writeFileSync(ruta, `#!/bin/bash\n${texto}\n`, { mode: 0o755 });
  const anotar = n => `case "$*" in *${PROD_REF}*) b=PROD;; *${ADMIN_REF}*) b=ADMIN;; *${CDE_REF}*) b=CDE;; *) b=ninguna;; esac`;
  programa(join(B, "brew"), `echo "${join(d, "libpq")}"`);
  programa(join(B, "git"), `printf 'worktree ${A}\\nbranch refs/heads/main\\n\\nworktree ${C}\\nbranch refs/heads/cde\\n'`);
  programa(join(B, "npm"), `case "$DATABASE_URL" in *${PROD_REF}*) b=PROD;; *${ADMIN_REF}*) b=ADMIN;; *${CDE_REF}*) b=CDE;; *) b=ninguna;; esac; echo "npm $* $b $(basename "$PWD")" >> "${registro}"`);
  programa(join(L, "pg_dump"), `${anotar()}; echo "pg_dump $b" >> "${registro}"; echo "select 'copia';"`);
  programa(join(L, "psql"), `${anotar()}
for a in "$@"; do f="$s"; s="$a"; [ "$f" = "-f" ] && archivo="$a"; done
if [ -n "$archivo" ]; then echo "ESCRIBE $b" >> "${registro}"; cp "$archivo" "${sql}"; ${falla === "carga" ? 'echo "ERROR: x" >&2; exit 3' : 'echo "NOTICE: CONTACTOS total: 1 filas"'}; exit 0; fi
echo "lee $b" >> "${registro}"
case "$*" in *obj_description*) echo "${anotado}";; *) echo "tasks=5";; esac`);
  return {
    correr: (...args) => {
      const r = spawnSync("bash", [join(A, "scripts", "refrescar-base.sh"), ...args], { cwd: A, encoding: "utf8", env: { PATH: `${B}:${process.env.PATH}`, TMPDIR: d, HOME: d } });
      return { codigo: r.status, dijo: r.stdout + r.stderr, registro: readFileSync(registro, "utf8"), sql: existsSync(sql) ? readFileSync(sql, "utf8") : "" };
    },
    limpiar: () => rmSync(d, { recursive: true, force: true }),
  };
}
const probar = (op, hacer) => { const e = escenario(op); try { hacer(e); } finally { e.limpiar(); } };
const escribio = r => [...r.registro.matchAll(/^ESCRIBE (\w+)$/gm)].map(m => m[1]);

test("refrescar-cde escribe solo en foreman-cde, reemplaza los contactos y vuelve a correr lo del CDE", () => probar({}, e => {
  const r = e.correr("cde");
  assert.equal(r.codigo, 0, r.dijo);
  assert.deepEqual(escribio(r), ["CDE"]);
  assert.doesNotMatch(r.registro, /ADMIN/, "foreman-pruebas ni se lee");
  assert.match(r.registro, /^npm run -s cde-en-pruebas CDE foreman-cde$/m, "con la conexión de su base, en su carpeta");
  assert.ok(r.registro.indexOf("ESCRIBE CDE") < r.registro.indexOf("npm run"), "primero la copia");
  assert.match(r.sql, /contactos_propios/);
  assert.match(r.sql, /insert into storage\.buckets/);
  assert.ok(r.sql.indexOf("select 'copia'") < r.sql.indexOf("contactos_propios"));
  assert.ok(r.sql.indexOf("contactos_propios") < r.sql.indexOf("alter publication"));
}));

test("refrescar-pruebas escribe solo en foreman-pruebas y no corre nada del CDE", () => probar({}, e => {
  const r = e.correr("admin");
  assert.equal(r.codigo, 0, r.dijo);
  assert.deepEqual(escribio(r), ["ADMIN"]);
  assert.doesNotMatch(r.registro, /CDE|npm/);
  assert.match(r.registro, /^pg_dump PROD\n/, "no pregunta nada antes de copiar: ya no se niega por lo del CDE");
  assert.match(r.sql, /comment on table public\.foreman_migraciones is 'REFRESCO \d\d\/\d\d\/\d{4} a las \d\d:\d\d';/);
  assert.match(r.dijo, /tiene los datos del \d\d\/\d\d\/\d{4} a las \d\d:\d\d\./);
  assert.match(r.sql, /contactos_propios/);
  assert.doesNotMatch(r.sql, /storage\.buckets/);
}));

// Hernán, 3/12/2026: «refrescar solo cuando yo lo pida o una vez al día como
// máximo». Para saber de cuándo son los datos sin refrescar.
test("--cuando dice de cuándo son los datos de esa base y no escribe ni lee producción", () => {
  for (const [cual, base] of [["admin", "ADMIN"], ["cde", "CDE"]]) {
    probar({ anotado: "03/12/2026 a las 09:40" }, e => {
      const r = e.correr(cual, "--cuando");
      assert.equal(r.codigo, 0, r.dijo);
      assert.match(r.dijo, /tiene los datos del 03\/12\/2026 a las 09:40\./);
      assert.equal(r.registro, `lee ${base}\n`, "una sola lectura, en su base");
    });
  }
  probar({}, e => {
    const r = e.correr("admin", "--cuando");
    assert.equal(r.codigo, 0, r.dijo);
    assert.match(r.dijo, /no tiene anotado de cuándo son sus datos/);
    assert.deepEqual(escribio(r), []);
  });
});

test("con una conexión cruzada, de producción o que falta, no lee ni escribe nada", () => {
  const malos = [
    [{ cde: { DATABASE_URL: con(ADMIN_REF) } }, "cde"],
    [{ cde: { DATABASE_URL: con(PROD_REF) } }, "cde"],
    [{ cde: { DATABASE_URL: "" } }, "cde"],
    [{ cde: { DATABASE_URL: con(CDE_REF).replace("clave", PROD_REF) } }, "cde"],
    [{ admin: { DATABASE_URL_PRUEBAS: con(CDE_REF) } }, "admin"],
    [{ admin: { DATABASE_URL_PRUEBAS: con(PROD_REF) } }, "admin"],
    [{ admin: { DATABASE_URL_PRUEBAS: "" } }, "admin"],
    [{ admin: { DATABASE_URL: con(ADMIN_REF) } }, "cde"],
    [{ refCde: "" }, "cde"],
    [{}, "cde", "--sacar-cde"],
    [{}, "admin", "--sacar-cde"],
    [{ admin: { DATABASE_URL_PRUEBAS: con(CDE_REF) } }, "admin", "--cuando"],
    [{}, "otra"],
    [{}],
  ];
  for (const [op, ...args] of malos) {
    probar(op, e => {
      const r = e.correr(...args);
      assert.equal(r.codigo, 1, JSON.stringify([op, args]));
      assert.equal(r.registro, "", JSON.stringify([op, args]));
    });
  }
});

test("si la carga falla, no corre las migraciones del CDE y dice que quedó como estaba", () => probar({ falla: "carga" }, e => {
  const r = e.correr("cde");
  assert.equal(r.codigo, 1);
  assert.match(r.dijo, /la base quedó como estaba/);
  assert.doesNotMatch(r.registro, /npm/);
}));

test("los comandos: cada uno con su base, y migrar-pruebas no puede ir a producción", () => {
  const s = JSON.parse(codigo("../package.json")).scripts;
  assert.equal(s["refrescar-pruebas"], "bash scripts/refrescar-base.sh admin");
  assert.equal(s["refrescar-cde"], "bash scripts/refrescar-base.sh cde");
  assert.equal(s["migrar-pruebas"], "bash scripts/migrar-pruebas.sh");
  const m = codigo("../scripts/migrar-pruebas.sh");
  const seguro = m.indexOf('[[ "$URL" == *"postgres.$REF_ADMIN:"* && "$URL" != *"$REF_PRODUCCION"* ]]');
  assert.ok(seguro > 0 && seguro < m.indexOf("exec node"));
});

// ── Guardar la conexión del CDE sin que la clave pase por el chat ─────────
test("conexion-cde: escribe solo la conexión de foreman-cde, y no acepta la llave secreta", async () => {
  const { refDelCde, carpetaDelCde, llaveMala, archivoNuevo } = await import("../scripts/conexion-cde.mjs");
  const ref = refDelCde(codigo("../scripts/bases.sh"));
  assert.equal(ref, BASES.cde.ref);
  assert.equal(carpetaDelCde("worktree /a/foreman-app\nbranch refs/heads/main\n\nworktree /a/foreman-cde\nbranch refs/heads/cde\n"), "/a/foreman-cde");
  assert.equal(carpetaDelCde("worktree /a/foreman-app\nbranch refs/heads/main\n"), null, "sin carpeta de CDE no escribe en la de ADMIN");
  assert.match(llaveMala("sb_secret_abc"), /SECRETA/);
  assert.match(llaveMala("cualquier cosa"), /publishable/);
  assert.match(llaveMala(""), /No pegaste/);
  assert.equal(llaveMala("sb_publishable_Abc-12_x"), null);
  const antes = `# nota\nOTRA=1\nDATABASE_URL=postgresql://postgres.${BASES.admin.ref}:vieja@x/postgres\nREACT_APP_SUPABASE_URL=https://${BASES.admin.ref}.supabase.co\nREACT_APP_SUPABASE_KEY=sb_publishable_vieja\n`;
  const nuevo = archivoNuevo(antes, { ref, clave: "a b/c@d'e", llave: "sb_publishable_nueva" });
  assert.doesNotMatch(nuevo, new RegExp(BASES.admin.ref), "no queda nada de la base de ADMIN");
  assert.doesNotMatch(nuevo, /qxoincfvscvbqvoxamdi|vieja/);
  assert.match(nuevo, /^# nota\nOTRA=1\n/, "lo demás se conserva");
  assert.match(nuevo, new RegExp(`^DATABASE_URL=postgresql://postgres\\.${ref}:a%20b%2Fc%40d'e@aws-1-us-west-2\\.pooler\\.supabase\\.com:5432/postgres$`, "m"));
  assert.match(nuevo, new RegExp(`^REACT_APP_SUPABASE_URL=https://${ref}\\.supabase\\.co$`, "m"));
  assert.match(nuevo, /^REACT_APP_SUPABASE_KEY=sb_publishable_nueva$/m);
  for (const n of ["DATABASE_URL", "REACT_APP_SUPABASE_URL", "REACT_APP_SUPABASE_KEY"]) {
    assert.equal(nuevo.split("\n").filter(l => l.startsWith(n + "=")).length, 1, n);
  }
  // Prueba la contraseña antes de escribir, y el archivo que escribe es el de la carpeta de CDE.
  const fuente = codigo("../scripts/conexion-cde.mjs");
  assert.ok(fuente.indexOf("await cliente.connect()") < fuente.indexOf("writeFileSync(archivo"));
  assert.match(fuente, /const archivo = join\(carpeta, "\.env\.local"\);/);
  assert.doesNotMatch(fuente, /qxoincfvscvbqvoxamdi|kmjvowggbuvukzskyopz/);
  assert.equal(JSON.parse(codigo("../package.json")).scripts["conexion-cde"], "node scripts/conexion-cde.mjs");
});
