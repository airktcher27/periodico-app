// El plugin sube lector.json desde KOReader, que convierte las listas vacías de Lua en {}.
// Así llegó la primera vez y tumbó la edición: «(… || []).filter is not a function».
import { test } from "node:test";
import assert from "node:assert/strict";
import { comoLista, subrayadosNuevos, vocabulario } from "../generador/secciones/lector.mjs";

test("lector.json con listas vacías codificadas como {} no rompe nada", () => {
  const lector = { v: 1, enviado: 1765500000, subrayados: {}, vocabulario: {} };
  assert.deepEqual(subrayadosNuevos(lector, new Set()), []);
  assert.deepEqual(vocabulario(lector), []);
});

test("comoLista acepta listas, objetos con claves numéricas y basura", () => {
  assert.deepEqual(comoLista([1, 2]), [1, 2]);
  assert.deepEqual(comoLista({ 2: "b", 1: "a", 10: "c" }), ["a", "b", "c"]);
  assert.deepEqual(comoLista(null), []);
  assert.deepEqual(comoLista("texto"), []);
  const v = vocabulario({ vocabulario: { 1: { palabra: "saudade", vence: 5 } } });
  assert.equal(v[0].palabra, "saudade");
});
