import { test } from "node:test";
import assert from "node:assert/strict";
import { esNorma, elegirNormas, htmlNormas } from "../generador/secciones/normas.mjs";
import { notasDe } from "../generador/secciones/noticias.mjs";
import { leerConfig } from "../generador/generar.mjs";
import { bienFormado } from "./falso.mjs";

const item = (t, l, d) => `<item><title>${t}</title><link>${l}</link><guid>${l}</guid><pubDate>Sat, 12 Dec 2026 06:00:00 -0500</pubDate><description><![CDATA[<p>${d}</p>]]></description></item>`;
const feed = (...i) => `<rss version="2.0"><channel><title>x</title>${i.join("")}</channel></rss>`;
const ahora = Date.parse("2026-12-12T12:00:00Z");
const desde = ahora - 30 * 36e5;
const n = (titulo, html = "", enlace = "https://x/1") => ({ titulo, html: `<p>${html}</p>`, enlace });

test("una norma financiera sí; una norma sin finanzas o una noticia financiera sin norma, no", () => {
  assert.ok(esNorma(n("Superfinanciera expide circular sobre libranzas")) > 0);
  assert.ok(esNorma(n("Congreso aprueba en plenaria la exención del 4x1.000 entre cuentas del mismo titular")) > 0);
  assert.ok(esNorma(n("URF publica proyecto de decreto para el mercado de valores")) > esNorma(n("Senado aprueba ley de impuestos")), "un regulador pesa más");
  assert.equal(esNorma(n("Nuevo decreto sobre el tránsito en Bogotá")), 0);
  assert.equal(esNorma(n("El Colcap sube por quinta sesión")), 0);
  assert.equal(esNorma(n("Columna: la reforma tributaria", "", "https://x/opinion/1")), 0);
});

test("las normas se agrupan y lo que ya salió en Finanzas no se repite", () => {
  const notas = [
    { ...n("Superfinanciera cambia la tasa de usura de tarjetas de crédito con nueva circular", "", "https://a/1"), id: "a1", medio: "A", fecha: "2026-12-12T10:00:00Z", claves: new Set(["superfinanciera", "usura", "tarjeta", "circular"]) },
    { ...n("Nueva circular de la Superfinanciera sobre usura en tarjetas", "", "https://b/1"), id: "b1", medio: "B", fecha: "2026-12-12T09:00:00Z", claves: new Set(["superfinanciera", "usura", "tarjeta", "circular"]) },
    { ...n("DIAN expide resolución sobre factura electrónica", "", "https://c/1"), id: "c1", medio: "C", fecha: "2026-12-12T08:00:00Z", claves: new Set(["dian", "resolucion", "factura", "electronica"]) },
    { ...n("Un volcán entra en erupción", "", "https://d/1"), id: "d1", medio: "D", fecha: "2026-12-12T08:00:00Z", claves: new Set(["volcan", "erupcion"]) },
  ];
  const g = elegirNormas(notas, { max: 4 });
  assert.equal(g.length, 2);
  assert.deepEqual(g[0].medios.sort(), ["A", "B"]);
  assert.equal(elegirNormas(notas, { yaSalieron: new Set(["a1"]) }).length, 1);
  assert.equal(elegirNormas(notas, { vistos: new Set(["a1", "b1", "c1"]) }).length, 0);
  assert.ok(bienFormado(`<div>${htmlNormas(g).cuerpo}</div>`));
});

test("en inglés se van el minuto a minuto y las ofertas, y el medio no se cambia por su alias en español", () => {
  const notas = notasDe(feed(
    item("Fed holds rates steady - BBC", "https://news.google.com/1", ""),
    item("Stock market today: Dow rises", "https://news.google.com/2", ""),
    item("Best credit cards of December - CNBC", "https://news.google.com/3", ""),
  ), { medio: "Google News", agregador: true }, { desde, ahora, sinAlias: true });
  assert.deepEqual(notas.map((x) => x.medio), ["BBC"]);
});

test("Finanças entra una vez a «Leer en portugués» y después se respeta si la quitas", () => {
  assert.ok(leerConfig([{ col: "ajustes", id: "general", ptTemas: ["games"] }]).ptTemas.includes("financas"));
  assert.deepEqual(leerConfig([{ col: "ajustes", id: "general", ptTemas: ["games"], ptFinanzas: true }]).ptTemas, ["games"]);
  const c = leerConfig([]);
  assert.ok(c.secciones.finanzas && c.secciones.finance && c.secciones.normas);
});

test("en inglés una sola palabra en común no junta dos historias", async () => {
  const { lasMasCubiertas } = await import("../generador/secciones/noticias.mjs");
  const notas = notasDe(feed(
    item("The top stocks to double up on for 2027", "https://a/1", ""),
    item("SpaceX stacks Starship ahead of double-catch mission", "https://b/1", ""),
  ), { medio: "X" }, { desde, ahora, sinAlias: true }).map((x, i) => ({ ...x, medio: i ? "B" : "A" }));
  assert.equal(lasMasCubiertas(notas, { cuantas: 1, minComunes: 2 })[0].medios.length, 1);
});
