// Prueba con las fuentes de verdad (Open-Meteo, OpenAlex, Agência Brasil, MyMemory y un par de blogs).
// No usa ningún dato tuyo: arma un EPUB solo con esas secciones para revisarlo a mano.
// Uso: PAIDEIA_APP_DIR=../paideia-app node pruebas/fuentes-reales.mjs salida.epub
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { crearRed } from "../generador/red.mjs";
import { crearImagenes } from "../generador/generar.mjs";
import { urlClima, leerClima, htmlClima } from "../generador/secciones/portada.mjs";
import { buscarPapers, htmlPapers } from "../generador/secciones/papers.mjs";
import { seccionPortugues } from "../generador/secciones/portugues.mjs";
import { seccionSeguir } from "../generador/secciones/seguir.mjs";
import { armarEpub } from "../generador/epub.mjs";
import { hoyISO, sumarDias } from "../generador/util.mjs";
import { bienFormado } from "./falso.mjs";

const red = crearRed(fetch);
const hoy = hoyISO();
const imagenes = crearImagenes({ red });
const agregarImagen = (u) => imagenes.reservar(u);
const caps = [];
const fallas = [];
const probar = async (nombre, f) => {
  try { const r = await f(); console.log(`ok   ${nombre}`); return r; }
  catch (e) { fallas.push(nombre); console.log(`FALLA ${nombre}: ${e?.message || e}`); return null; }
};

const clima = await probar("clima", async () => leerClima(await red.json(urlClima({ lat: 4.61, lon: -74.08 })), hoy));
if (clima) caps.push({ id: "clima", titulo: "Clima", cuerpo: `<h1>Clima</h1>${htmlClima(clima, "Bogotá")}` });

const base = pathToFileURL(resolve(process.env.PAIDEIA_APP_DIR || "../paideia-app") + "/web/js/").href;
const [modelo, novedades] = await Promise.all([import(base + "modelo.js"), import(base + "novedades.js")]);
const d = modelo.normalizarDatos({ ajustes: { seguir: [
  { id: "t1", tipo: "tema", valor: "adult attachment", nombre: "Apego adulto" },
  { id: "t2", tipo: "tema", valor: "working memory", nombre: "Memoria de trabajo" },
] } });
const papers = await probar("papers (OpenAlex)", () => buscarPapers({ d, nov: { ...novedades, recursoIgual: modelo.recursoIgual }, red, hoy, desde: sumarDias(hoy, -7), vistos: new Set(), max: 4 }));
if (papers) {
  console.log(`     ${papers.papers.length} papers, ${papers.papers.filter((p) => p.resumen).length} con resumen`);
  const h = htmlPapers(papers);
  if (h) caps.push({ id: "papers", titulo: "Papers nuevos", ...h });
}

const pt = await probar("portugués (Agência Brasil + MyMemory)", () => seccionPortugues({ red, hoy, vistos: new Set(), glosadas: new Set(), categorias: ["saude", "educacao", "geral"], umbral: 2500, agregarImagen, log: (m) => console.log(`     ${m}`) }));
if (pt?.cuerpo) {
  console.log(`     ${pt.art.palabras} palabras, ${pt.glosas.length} notas`);
  caps.push({ id: "portugues", titulo: "Leer en portugués", cuerpo: pt.cuerpo, idioma: "pt-BR" });
} else if (pt !== null) fallas.push("portugués sin artículo");

const seguir = await probar("lo que sigues (RSS)", () => seccionSeguir({ fuentes: [
  { url: "https://aeon.co/feed.rss", nombre: "Aeon" },
  { url: "https://psyche.co/", nombre: "Psyche (desde la página)" },
  { url: "https://www.astralcodexten.com/feed", nombre: "Astral Codex Ten", completo: false },
], red, vistos: new Set(), agregarImagen, total: 6, dias: 30 }));
if (seguir) {
  console.log(`     ${seguir.salieron.length} entradas, ${seguir.errores.length} fuentes sin responder`);
  if (seguir.cuerpo) caps.push({ id: "seguir", titulo: "Lo que sigues", cuerpo: seguir.cuerpo });
}

const { imagenes: listas, textos } = await imagenes.resolver(caps.map((c) => c.cuerpo));
console.log(`     ${listas.length} imágenes`);
caps.forEach((c, i) => { c.cuerpo = textos[i]; });
for (const c of caps) if (!bienFormado(`<div>${c.cuerpo}</div>`)) { fallas.push(`${c.id} mal formado`); console.log(`FALLA ${c.id}: XHTML mal formado`); }
const epub = armarEpub({ id: `prueba-${hoy}`, titulo: `Prueba ${hoy}`, autor: "Periódico", fecha: hoy, idioma: "es", capitulos: caps, imagenes: listas });
if (process.argv[2]) writeFileSync(process.argv[2], epub);
// Con DETALLE=1 muestra un trozo de cada sección (todo es contenido público de las fuentes).
if (process.env.DETALLE) {
  const { textoPlano } = await import("../generador/html.mjs");
  for (const c of caps) {
    const t = textoPlano(c.cuerpo).replace(/\s+/g, " ").trim();
    console.log(`\n--- ${c.id} (${t.length} caracteres)\n${t.slice(0, 900)}${t.length > 900 ? " […] " + t.slice(-500) : ""}`);
  }
  if (pt?.glosas) console.log("\n--- notas: " + pt.glosas.map((g) => `${g.palabra} = ${g.es}`).join(" · "));
}
console.log(fallas.length ? `\n${fallas.length} fallas` : "\nTodo bien");
process.exit(fallas.length ? 1 : 0);
