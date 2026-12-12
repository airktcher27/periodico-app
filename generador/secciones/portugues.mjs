// Leer en portugués: un artículo completo de Agência Brasil (sus textos se pueden reproducir citando
// la fuente), con las palabras poco frecuentes glosadas al español como notas emergentes de KOReader.
import { readFileSync } from "node:fs";
import { esc, normalizar, azar, barajar, fechaLarga, hoyISO } from "../util.mjs";
import { limpiarHTML, textoPlano, palabras } from "../html.mjs";
import { leerFeed } from "../rss.mjs";

export const CATEGORIAS = {
  saude: "Saúde", educacao: "Educação", geral: "Geral", internacional: "Internacional", "meio-ambiente": "Meio ambiente",
  economia: "Economia", politica: "Política", "direitos-humanos": "Direitos humanos", justica: "Justiça", esportes: "Esportes",
  cultura: "Cultura", ultimasnoticias: "Últimas notícias",
};
export const urlCategoria = (c) => `https://agenciabrasil.ebc.com.br/rss/${c}/feed.xml`;

let RANGOS = null;
export function rangos() {
  if (!RANGOS) {
    RANGOS = new Map();
    const lineas = readFileSync(new URL("../datos/pt-frecuentes.txt", import.meta.url), "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
    lineas.forEach((p, i) => RANGOS.set(p.trim().toLowerCase(), i + 1));
  }
  return RANGOS;
}

// Quita lo que no es del artículo: logos, "Leia também", botones de redes, píxeles de seguimiento.
export function limpiarArticulo(xhtml) {
  return xhtml
    .replace(/<p>(?:(?!<\/p>)[\s\S])*?<\/p>/g, (p) => (/^(leia (também|mais)|saiba mais|veja (também|mais)|assista|siga|acompanhe|receba|entre no canal|clique|compartilhe|edição:|\*?(com informações|matéria ampliada|texto ampliado))/i.test(textoPlano(p)) ? (/^\*?(edição|com informações|matéria|texto)/i.test(textoPlano(p)) ? `<p class="dato">${esc(textoPlano(p))}</p>` : "") : p))
    .replace(/<ul>(?:(?!<\/ul>)[\s\S])*?agenciabrasil(?:(?!<\/ul>)[\s\S])*?<\/ul>/g, "");
}

export function elegirArticulo(entradas, { vistos, hoy, min = 250, max = 1400 }) {
  const buenas = entradas.filter((e) => e.html && !vistos.has(e.id)).map((e) => ({ ...e, palabras: palabras(e.html) })).filter((e) => e.palabras >= min && e.palabras <= max);
  const r = azar(`pt:${hoy}`);
  // Lo de las últimas 48 horas primero.
  const recientes = buenas.filter((e) => !e.fecha || Date.parse(e.fecha) > Date.now() - 2 * 864e5);
  return barajar(recientes.length ? recientes : buenas, r)[0] || null;
}

const LETRAS = /[\p{L}]+(?:-[\p{L}]+)*/gu;
// Palabras para glosar: poco frecuentes (o fuera de la lista), que no parecen nombres propios.
export function palabrasDificiles(texto, { umbral = 2500, max = 12, excluir = new Set() } = {}) {
  const r = rangos();
  const minus = new Set();
  const vistas = new Map();
  for (const m of texto.matchAll(LETRAS)) {
    const w = m[0];
    if (w === w.toLowerCase()) minus.add(w);
    const k = w.toLowerCase();
    if (!vistas.has(k)) vistas.set(k, { palabra: k, pos: m.index });
  }
  const lista = [];
  for (const { palabra, pos } of vistas.values()) {
    if (palabra.length < 5 || !minus.has(palabra) || excluir.has(palabra) || /\d/.test(palabra)) continue;
    const rango = r.get(palabra) ?? Infinity;
    if (rango <= umbral) continue;
    lista.push({ palabra, rango, pos });
  }
  // Primero las que están en la lista (palabras reales poco comunes), luego las que no aparecen.
  lista.sort((a, b) => (a.rango === Infinity) - (b.rango === Infinity) || a.pos - b.pos);
  return lista.slice(0, max);
}

// Si la traducción es casi igual a la palabra (un cognado), no vale la pena glosarla.
export function esTransparente(pt, es) {
  const a = normalizar(pt), b = normalizar(es);
  if (!b || a === b) return true;
  if (a.length > 5 && b.length > 5 && a.slice(0, 5) === b.slice(0, 5) && Math.abs(a.length - b.length) <= 2) return true;
  return false;
}

export async function traducir(palabra, red) {
  const j = await red.json(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(palabra)}&langpair=pt%7Ces`, { intentos: 1 });
  const t = String(j?.responseData?.translatedText || "").trim();
  if (!t || /MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(t) || t.length > 60) return "";
  return t.toLowerCase() === t ? t : t.charAt(0).toLowerCase() + t.slice(1);
}

// Pone una nota emergente en la primera aparición de cada palabra (solo dentro del texto, nunca en etiquetas).
export function glosar(xhtml, glosas) {
  const pendientes = new Map(glosas.map((g, i) => [g.palabra, { ...g, n: i + 1 }]));
  const partes = xhtml.split(/(<[^>]+>)/);
  let dentroDeEnlace = false;
  for (let i = 0; i < partes.length && pendientes.size; i++) {
    const p = partes[i];
    if (p.startsWith("<")) { if (/^<a\b/.test(p)) dentroDeEnlace = true; else if (p === "</a>") dentroDeEnlace = false; continue; }
    if (dentroDeEnlace) continue;
    partes[i] = p.replace(LETRAS, (w) => {
      const g = pendientes.get(w.toLowerCase());
      if (!g) return w;
      pendientes.delete(w.toLowerCase());
      return `${w}<a epub:type="noteref" class="nota-ref" href="#g${g.n}" id="r${g.n}">${g.n}</a>`;
    });
  }
  return partes.join("");
}

export function htmlPortugues({ art, cuerpoArticulo, glosas, imagenPortada, categoria }) {
  const p = [`<p class="antetitulo">Leer en portugués · ${esc(CATEGORIAS[categoria] || "Agência Brasil")}</p>`, `<h1 lang="pt-BR">${esc(art.titulo)}</h1>`];
  p.push(`<p class="dato">${esc([art.autor && art.autor !== "Agência Brasil" ? art.autor : "", "Agência Brasil", art.fecha ? fechaLarga(hoyISO(new Date(art.fecha))) : "", `${art.palabras} palabras`].filter(Boolean).join(" · "))}</p>`);
  if (imagenPortada) p.push(`<figure><img src="${esc(imagenPortada)}" alt=""/></figure>`);
  p.push(`<div class="articulo" lang="pt-BR" xml:lang="pt-BR">${cuerpoArticulo}</div>`);
  p.push(`<p class="dato">Fuente: Agência Brasil (EBC), ${esc(art.enlace)}. Reproducido para lectura personal.</p>`);
  if (glosas.length) {
    p.push(`<h2>Glosario</h2><p class="nota">Toca el número junto a una palabra para ver su significado sin salir del texto.</p>`);
    p.push(glosas.map((g, i) => `<aside epub:type="footnote" id="g${i + 1}" class="glosa"><p><a href="#r${i + 1}">${i + 1}</a>. <strong lang="pt-BR">${esc(g.palabra)}</strong>: ${esc(g.es)}</p></aside>`).join("\n"));
  }
  return p.join("\n");
}

export async function seccionPortugues({ red, hoy, vistos, glosadas, categorias, umbral, agregarImagen, log = () => {} }) {
  const entradas = [];
  for (const c of categorias) {
    try {
      const { entradas: e } = leerFeed(await red.texto(urlCategoria(c)));
      entradas.push(...e.map((x) => ({ ...x, categoria: c })));
    } catch { log(`portugués: la categoría ${c} no respondió`); }
  }
  const vistosIds = new Set();
  const unicas = entradas.filter((e) => (vistosIds.has(e.id) ? false : vistosIds.add(e.id)));
  const art = elegirArticulo(unicas, { vistos, hoy });
  if (!art) return null;
  const imagenes = [];
  let cuerpo = limpiarArticulo(limpiarHTML(art.html, {
    base: art.enlace,
    imagen: (url, alt) => (/logo|pixel|tracking|1x1|gravatar|whatsapp/i.test(url + alt) || imagenes.length >= 3 ? null : (imagenes.push(url), agregarImagen(url))),
    enlaces: false,
  }));
  const portada = art.imagen && !imagenes.includes(art.imagen) ? agregarImagen(art.imagen) : null;
  const texto = textoPlano(cuerpo);
  const candidatas = palabrasDificiles(texto, { umbral, max: 18, excluir: glosadas });
  const glosas = [];
  for (const c of candidatas) {
    if (glosas.length >= 12) break;
    try {
      const es = await traducir(c.palabra, red);
      if (es && !esTransparente(c.palabra, es)) glosas.push({ palabra: c.palabra, es });
    } catch { break; } // si el traductor no responde, se sigue sin glosas
  }
  cuerpo = glosar(cuerpo, glosas);
  return {
    art, glosas,
    cuerpo: htmlPortugues({ art, cuerpoArticulo: cuerpo, glosas, imagenPortada: portada, categoria: art.categoria }),
    resumen: art.titulo,
  };
}
