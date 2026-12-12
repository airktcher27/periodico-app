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

// Quita lo que no es del artículo: logos, "Leia também", "Notícias relacionadas", botones de redes, píxeles.
const SOBRA = /^(leia (também|mais)|saiba mais|veja (também|mais)|not[ií]cias relacionadas|mat[ée]rias relacionadas|assista|siga|acompanhe|receba|entre no canal|clique|compartilhe|edição:|\*?(com informações|matéria ampliada|texto ampliado))/i;
const DATO = /^\*?(edição|com informações|matéria|texto)/i;
export function limpiarArticulo(xhtml) {
  return xhtml
    .replace(/<(p|h[2-6])>(?:(?!<\/\1>)[\s\S])*?<\/\1>/g, (p) => {
      const t = textoPlano(p);
      if (!SOBRA.test(t)) return p;
      if (DATO.test(t)) return `<p class="dato">${esc(t)}</p>`;
      return /^(not[ií]cias|mat[ée]rias) relacionadas|^(leia|veja) (também|mais)/i.test(t) ? "<!--lista-->" : "";
    })
    // La lista de enlaces que sigue a "Notícias relacionadas" o "Leia também".
    .replace(/<!--lista-->\s*<ul>(?:(?!<\/ul>)[\s\S])*?<\/ul>/g, "")
    .replace(/<!--lista-->/g, "")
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

// Si la traducción se parece mucho a la palabra (un cognado: região/región, instalações/instalaciones),
// no vale la pena glosarla. Se acerca el portugués a la ortografía del español y se mide la distancia.
const SIEMPRE_FACILES = new Set(["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
  "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado", "domingo"]);
const aEspanol = (w) => normalizar(w)
  .replace(/coes\b/g, "ciones").replace(/cao\b/g, "cion").replace(/sao\b/g, "sion").replace(/oes\b/g, "ones").replace(/ao\b/g, "on")
  .replace(/dade(s?)\b/g, "dad$1").replace(/vel\b/g, "ble").replace(/veis\b/g, "bles")
  .replace(/lh/g, "ll").replace(/nh/g, "n").replace(/ss/g, "s").replace(/m\b/g, "n").replace(/ou/g, "o").replace(/ei/g, "e");
function distancia(a, b) {
  const fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = fila[0];
    fila[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const arriba = fila[j];
      fila[j] = Math.min(fila[j] + 1, fila[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = arriba;
    }
  }
  return fila[b.length];
}
export function esTransparente(pt, es) {
  if (SIEMPRE_FACILES.has(pt)) return true;
  const a = aEspanol(pt);
  const b = normalizar(es);
  // Si la traducción contiene la palabra (texto → "contexto"), o es igual, se entiende sola.
  if (!b || a === b || b.includes(normalizar(pt)) || b.includes(a)) return true;
  const primera = b.split(/\s+/)[0];
  return [b, primera].some((x) => distancia(a, x) <= Math.max(1, Math.floor(Math.max(a.length, x.length) * 0.25)));
}

// Traducción de una palabra. Se queda con la primera opción y la deja en minúscula y sin puntuación.
export function limpiarTraduccion(t) {
  t = String(t || "").trim();
  if (!t || /MYMEMORY WARNING|INVALID|QUERY LENGTH|PLEASE SELECT/i.test(t) || t.length > 60) return "";
  t = t.split(/\s*[,;/|]\s*|\s+-\s+/)[0].replace(/^[\s"'«“(¿¡]+|[\s"'»”).,:;!?]+$/g, "").toLowerCase();
  return /\p{L}/u.test(t) ? t : "";
}
export async function traducir(palabra, red) {
  const j = await red.json(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(palabra)}&langpair=pt-BR%7Ces`, { intentos: 1 });
  return limpiarTraduccion(j?.responseData?.translatedText);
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
