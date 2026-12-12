// GitHub Pages pasa los archivos por Jekyll, que no publica los que empiezan con «_» (como _meta.lua del
// plugin) salvo que exista .nojekyll en la raíz. Sin él, «Bajar el plugin» falla.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
test("existe .nojekyll para que Pages publique plugin/periodico.koplugin/_meta.lua", () => {
  assert.ok(existsSync(`${raiz}.nojekyll`));
  assert.ok(existsSync(`${raiz}plugin/periodico.koplugin/_meta.lua`));
});
