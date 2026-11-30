#!/usr/bin/env node
//
// TRAER A ESTA CARPETA LO QUE SE APROBÓ EN ADMIN.
//
//   npm run traer-admin
//
// Se corre en la carpeta de CDE (foreman-cde, rama «cde»). Trae de GitHub la
// rama main —lo aprobado y publicado desde ADMIN— y la junta con la rama en
// que está esta carpeta. Ver COMO-TRABAJAR.md.
//
// No se arriesga nada:
//   · Si hay cambios sin guardar, no hace nada y lo dice.
//   · Si ADMIN y esta rama cambiaron las mismas líneas, no trae nada, deja la
//     carpeta como estaba y dice en qué archivos: eso lo resuelve Claude.
//   · Si cambiaron las librerías, las instala.
//   · No sube nada a GitHub: lo traído queda en esta computadora.

import { execFileSync, spawnSync } from "node:child_process";

const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const intentar = (...a) => spawnSync("git", a, { encoding: "utf8" });
const salir = (texto, codigo = 1) => { console.log(`\n${texto}\n`); process.exit(codigo); };

const rama = git("branch", "--show-current");
if (!rama) salir("Esta carpeta no está en ninguna rama. No se trajo nada: pedile a Claude que lo mire.");
if (rama === "main") salir("Esto se corre en la carpeta de CDE (foreman-cde), no en la de ADMIN: ADMIN ya es main.");

const sinGuardar = git("status", "--porcelain");
if (sinGuardar) {
  salir(`Hay cambios sin guardar en esta carpeta:\n${sinGuardar}\n\nNo se trajo nada. Pedile a Claude que los guarde (commit) primero.`);
}

console.log("Buscando en GitHub lo aprobado en ADMIN…");
let traido = intentar("fetch", "-q", "origin", "main");
// Si la dirección de siempre no contesta (hay redes que cierran el puerto de
// SSH), la misma por el puerto 443.
if (traido.status !== 0) traido = intentar("fetch", "-q", "ssh://git@ssh.github.com:443/hpca-ia/foreman-app.git", "main");
if (traido.status !== 0) salir(`No pude hablar con GitHub:\n${traido.stderr}\nNo se trajo nada.`);

const nuevos = git("log", "--reverse", "--format=· %s", "HEAD..FETCH_HEAD");
if (!nuevos) salir("Ya estaba al día: no hay nada nuevo aprobado en ADMIN.", 0);
const cuantos = nuevos.split("\n").length;

const lockAntes = intentar("rev-parse", "HEAD:package-lock.json").stdout.trim();

// El autor del commit que junta las dos ramas: el configurado, o si no hay,
// el mismo de lo que se trae.
const conAutor = git("config", "--default", "", "user.name")
  ? []
  : ["-c", `user.name=${git("log", "-1", "--format=%an", "FETCH_HEAD")}`, "-c", `user.email=${git("log", "-1", "--format=%ae", "FETCH_HEAD")}`];
const junta = spawnSync("git", [...conAutor, "merge", "--no-edit", "-m", `Traer lo aprobado en ADMIN (main) a ${rama}`, "FETCH_HEAD"], { encoding: "utf8" });
if (junta.status !== 0) {
  const choques = intentar("diff", "--name-only", "--diff-filter=U").stdout.trim();
  intentar("merge", "--abort");
  salir(`ADMIN y «${rama}» cambiaron las mismas líneas${choques ? ` en:\n${choques.split("\n").map(f => `  · ${f}`).join("\n")}` : "."}\n\n`
    + "No se trajo nada: la carpeta quedó como estaba. Pedile a Claude que lo resuelva en esta carpeta.");
}

const lista = nuevos.split("\n");
console.log(`\nSe ${cuantos === 1 ? "trajo 1 cambio aprobado" : `trajeron ${cuantos} cambios aprobados`} en ADMIN a «${rama}»:`);
console.log(lista.slice(0, 25).map(l => `  ${l.length > 140 ? `${l.slice(0, 139)}…` : l}`).join("\n"));
if (lista.length > 25) console.log(`  … y ${lista.length - 25} más.`);

const lockAhora = intentar("rev-parse", "HEAD:package-lock.json").stdout.trim();
if (lockAntes !== lockAhora) {
  console.log("\nCambiaron las librerías: instalando (npm install)…");
  const npm = spawnSync("npm", ["install"], { stdio: "inherit" });
  if (npm.status !== 0) salir("La instalación de librerías falló. Lo traído está; pedile a Claude que lo mire.");
}
console.log("\nListo. Quedó en esta computadora; no se subió nada a GitHub.\n");
