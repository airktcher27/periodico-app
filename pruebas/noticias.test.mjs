import { test } from "node:test";
import assert from "node:assert/strict";
import { claves, notasDe, lasMasCubiertas, htmlNoticias } from "../generador/secciones/noticias.mjs";
import { temasDelDia } from "../generador/secciones/portugues.mjs";
import { bienFormado } from "./falso.mjs";

const item = (t, l, d, fecha = "Sat, 12 Dec 2026 06:00:00 -0500") => `<item><title>${t}</title><link>${l}</link><guid>${l}</guid><pubDate>${fecha}</pubDate><description><![CDATA[<p>${d}</p>]]></description></item>`;
const feed = (...i) => `<rss version="2.0"><channel><title>x</title>${i.join("")}</channel></rss>`;
const ahora = Date.parse("2026-12-12T12:00:00Z");
const desde = ahora - 30 * 36e5;

test("claves ignora palabras vacías y une plurales", () => {
  const c = claves("Los gremios y el Gobierno acuerdan el salario mínimo");
  assert.ok(c.has("gremio") && c.has("salario") && c.has("minimo") && c.has("gobierno"));
  assert.ok(!c.has("los") && !c.has("para"));
});

test("gana la historia que cubren más medios y se filtra el ruido", () => {
  const notas = [
    ...notasDe(feed(item("Petro sanciona la reforma laboral en Barranquilla", "https://a/1", "El presidente Petro sancionó la reforma laboral."), item("Resultado del chance hoy", "https://a/2", "x")), { medio: "A" }, { desde, ahora }),
    ...notasDe(feed(item("Reforma laboral: Petro la sanciona en Barranquilla ante sindicatos", "https://b/1", "Petro sancionó la reforma laboral ante sindicatos."), item("Un perro rescata a un niño en Pasto", "https://b/2", "Historia viral.")), { medio: "B" }, { desde, ahora }),
    ...notasDe(feed(item("Esto cambia con la reforma laboral que sancionó Petro - El Espectador", "https://news.google.com/1", "")), { medio: "Google Noticias", agregador: true }, { desde, ahora }),
    ...notasDe(feed(item("Noticia vieja de la reforma laboral de Petro", "https://c/1", "Vieja.", "Mon, 07 Dec 2026 06:00:00 -0500")), { medio: "C" }, { desde, ahora }),
  ];
  assert.ok(!notas.some((n) => /chance/.test(n.titulo)), "sin chance");
  assert.ok(!notas.some((n) => n.medio === "C"), "sin notas viejas");
  const [primera, segunda] = lasMasCubiertas(notas, { cuantas: 2 });
  assert.deepEqual(primera.medios.sort(), ["A", "B", "El Espectador"]);
  assert.equal(segunda.medios.length, 1);
  // Si ya salió, pesa la mitad.
  const [otra] = lasMasCubiertas(notas, { cuantas: 1, vistos: new Set(["https://a/1"]) });
  assert.equal(otra.medios.length, 3, "con 3 medios a la mitad (1,5) sigue ganándole a 1");
  const h = htmlNoticias({ titulo: "Colombia", grupos: [primera, segunda], agregarImagen: () => null });
  assert.ok(bienFormado(`<div>${h.cuerpo}</div>`));
  assert.match(h.cuerpo, /la cubren 3 medios/);
  assert.match(h.cuerpo, /También la cubren:/);
});

test("los temas en portugués se turnan día a día", () => {
  const t = ["noticias", "games", "anime"];
  const dias = ["2026-12-12", "2026-12-13", "2026-12-14"].map((d) => temasDelDia(t, 2, d));
  for (const d of dias) assert.equal(new Set(d).size, 2);
  const cuenta = {};
  for (const d of dias) for (const x of d) cuenta[x] = (cuenta[x] || 0) + 1;
  assert.deepEqual(cuenta, { noticias: 2, games: 2, anime: 2 });
  assert.deepEqual(temasDelDia(["games"], 3, "2026-12-12"), ["games"]);
  assert.deepEqual(temasDelDia([], 1, "2026-12-12"), ["noticias"]);
});
