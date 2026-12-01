// En una vista previa, o sobre la base de pruebas, no sale ningún correo ni
// WhatsApp de verdad (30/11/2026: la base de pruebas es una copia de los datos
// reales, con los correos y teléfonos de clientes y proveedores).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { noSaleNada, PRODUCCION } from "../api/_vistaPrevia.js";

const codigoDe = r => readFileSync(new URL(r, import.meta.url), "utf8");

test("producción manda; una vista previa o la base de pruebas, no", () => {
  assert.equal(noSaleNada({ VERCEL_ENV: "production" }), false);
  assert.equal(noSaleNada({ VERCEL_ENV: "production", SUPABASE_URL: PRODUCCION }), false);
  assert.equal(noSaleNada({ VERCEL_ENV: "production", SUPABASE_URL: `${PRODUCCION}/` }), false);
  assert.equal(noSaleNada({ VERCEL_ENV: "preview" }), true, "una vista previa, aunque todavía tenga la base de producción");
  assert.equal(noSaleNada({ VERCEL_ENV: "preview", SUPABASE_URL: PRODUCCION }), true);
  assert.equal(noSaleNada({ VERCEL_ENV: "development", SUPABASE_URL: "https://kmjvowggbuvukzskyopz.supabase.co" }), true);
  assert.equal(noSaleNada({}), false, "sin nada dicho, es producción como siempre");
  // Una base inventada —la de las pruebas automáticas— no es la de pruebas.
  assert.equal(noSaleNada({ SUPABASE_URL: "http://base.prueba.invalid" }), false);
});

test("el freno está antes de cada envío: correo, correo de caja chica y WhatsApp", () => {
  const correo = codigoDe("../api/_correo.js");
  assert.ok(correo.indexOf("if (noSaleNada())") > 0 && correo.indexOf("if (noSaleNada())") < correo.indexOf('fetch("https://api.resend.com/emails"'));
  const caja = codigoDe("../api/email.js");
  const enviar = caja.slice(caja.indexOf("async function enviarEmail("));
  assert.ok(enviar.indexOf("if (noSaleNada())") > 0 && enviar.indexOf("if (noSaleNada())") < enviar.indexOf('fetch("https://api.resend.com/emails"'));
  const wa = codigoDe("../api/_whatsapp.js");
  for (const f of ["export async function enviar(", "export async function enviarPlantilla(", "export async function marcarLeido("]) {
    const cuerpo = wa.slice(wa.indexOf(f), wa.indexOf("fetch(", wa.indexOf(f)));
    assert.match(cuerpo, /noSaleNada\(\)/, f);
  }
});
