// Sondea una lista de feeds candidatos: responde o no, cuántas entradas, si traen el texto completo,
// palabras por entrada y la fecha más nueva. Solo para decidir qué fuentes usar.
// Uso: node pruebas/sondear.mjs pruebas/candidatos.json
import { readFileSync } from "node:fs";
import { crearRed } from "../generador/red.mjs";
import { leerFeed } from "../generador/rss.mjs";
import { palabras } from "../generador/html.mjs";
import { descubrirFeed } from "../generador/secciones/seguir.mjs";

const red = crearRed(fetch, { timeout: 15000 });
const grupos = JSON.parse(readFileSync(process.argv[2] || "pruebas/candidatos.json", "utf8"));
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
for (const [grupo, urls] of Object.entries(grupos)) {
  console.log(`\n=== ${grupo}`);
  await Promise.all(urls.map(async (url) => {
    try {
      let texto = await red.texto(url, { intentos: 1 });
      if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(texto.slice(0, 3000))) {
        const otro = descubrirFeed(texto, url);
        if (!otro) throw new Error("no es feed");
        texto = await red.texto(otro, { intentos: 1 });
        url += ` -> ${otro}`;
      }
      const { entradas } = leerFeed(texto);
      const pal = entradas.map((e) => palabras(e.html || ""));
      const completos = entradas.filter((e) => e.completo).length;
      const fechas = entradas.map((e) => e.fecha).filter(Boolean).sort();
      const nueva = fechas.at(-1) || "";
      const horas = nueva ? Math.round((Date.now() - Date.parse(nueva)) / 36e5) : "?";
      console.log(`ok  ${url} | ${entradas.length} entradas | completo ${completos}/${entradas.length} | mediana ${mediana(pal)} palabras | última hace ${horas} h | «${(entradas[0]?.titulo || "").slice(0, 70)}»`);
    } catch (e) {
      console.log(`XX  ${url} | ${e?.message || e}`);
    }
  }));
}
