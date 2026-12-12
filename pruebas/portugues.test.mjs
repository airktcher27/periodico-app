import { test } from "node:test";
import assert from "node:assert/strict";
import { esTransparente, limpiarTraduccion, limpiarArticulo } from "../generador/secciones/portugues.mjs";

test("los cognados y los meses no se glosan", () => {
  for (const [pt, es] of [["dezembro", "diciembre"], ["região", "región"], ["instalações", "instalaciones"], ["cidade", "ciudad"], ["possível", "posible"], ["críticas", "críticas"], ["texto", "contexto"]]) {
    assert.ok(esTransparente(pt, es), `${pt} = ${es}`);
  }
  for (const [pt, es] of [["elétrico", "tranvía"], ["perícia", "destreza"], ["enchente", "inundación"], ["desabafo", "desahogo emocional"], ["prefeitura", "alcaldía"]]) {
    assert.ok(!esTransparente(pt, es), `${pt} ≠ ${es}`);
  }
});

test("la traducción queda limpia y en minúscula", () => {
  assert.equal(limpiarTraduccion("pLAZA"), "plaza");
  assert.equal(limpiarTraduccion("instalaciones,"), "instalaciones");
  assert.equal(limpiarTraduccion("alcaldía, ayuntamiento"), "alcaldía");
  assert.equal(limpiarTraduccion("crítica / reseña"), "crítica");
  assert.equal(limpiarTraduccion("MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS"), "");
  assert.equal(limpiarTraduccion("..."), "");
});

test("se van las noticias relacionadas y su lista", () => {
  const html = "<p>O governo anunciou.</p><p><strong>Notícias relacionadas:</strong></p><ul><li>Responsáveis por obra são presos</li><li>Outra</li></ul><p>Fim do texto.</p><p>Notícias relacionadas: Responsáveis por algo</p><h3>Leia também</h3><ul><li>Uma</li></ul>";
  const limpio = limpiarArticulo(html);
  assert.ok(limpio.includes("O governo anunciou."));
  assert.ok(limpio.includes("Fim do texto."));
  assert.ok(!/relacionadas|Responsáveis|Leia|Uma|Outra/.test(limpio), limpio);
});
