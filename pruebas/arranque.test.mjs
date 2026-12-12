import { test } from "node:test";
import assert from "node:assert/strict";
import { ejecutar } from "../generador/generar.mjs";

// Así lo llama Actions: sin argumentos. Sin token no debe reventar, solo avisar.
test("ejecutar() sin argumentos no revienta", async () => {
  const guardado = { t: process.env.PERIODICO_TOKEN, d: process.env.PERIODICO_DUENO };
  delete process.env.PERIODICO_TOKEN;
  process.env.PERIODICO_DUENO = "alguien";
  const log = console.log;
  const vistos = [];
  console.log = (m) => vistos.push(String(m));
  try {
    const r = await ejecutar();
    assert.equal(r.hecho, false);
    assert.ok(vistos.some((m) => m.includes("PERIODICO_TOKEN")));
  } finally {
    console.log = log;
    if (guardado.t !== undefined) process.env.PERIODICO_TOKEN = guardado.t;
    if (guardado.d !== undefined) process.env.PERIODICO_DUENO = guardado.d; else delete process.env.PERIODICO_DUENO;
  }
});
