// HTML de internet → XHTML limpio para el EPUB. Lista blanca de etiquetas, sin scripts ni estilos,
// siempre bien cerrado (un EPUB con XHTML roto no abre). Sin dependencias.
import { esc } from "./util.mjs";

const ENTIDADES = {
  nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ndash: "–", mdash: "—", hellip: "…",
  laquo: "«", raquo: "»", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", sbquo: "‚", bdquo: "„", bull: "•", middot: "·",
  deg: "°", ordm: "º", ordf: "ª", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£", cent: "¢", sect: "§", para: "¶",
  iexcl: "¡", iquest: "¿", times: "×", divide: "÷", plusmn: "±", frac12: "½", frac14: "¼", frac34: "¾", shy: "",
  Aacute: "Á", aacute: "á", Eacute: "É", eacute: "é", Iacute: "Í", iacute: "í", Oacute: "Ó", oacute: "ó", Uacute: "Ú", uacute: "ú",
  Agrave: "À", agrave: "à", Egrave: "È", egrave: "è", Ograve: "Ò", ograve: "ò", Ugrave: "Ù", ugrave: "ù",
  Acirc: "Â", acirc: "â", Ecirc: "Ê", ecirc: "ê", Icirc: "Î", icirc: "î", Ocirc: "Ô", ocirc: "ô", Ucirc: "Û", ucirc: "û",
  Atilde: "Ã", atilde: "ã", Otilde: "Õ", otilde: "õ", Ntilde: "Ñ", ntilde: "ñ", Ccedil: "Ç", ccedil: "ç",
  Auml: "Ä", auml: "ä", Euml: "Ë", euml: "ë", Iuml: "Ï", iuml: "ï", Ouml: "Ö", ouml: "ö", Uuml: "Ü", uuml: "ü", szlig: "ß",
  thinsp: " ", ensp: " ", emsp: " ", zwj: "", zwnj: "", lrm: "", rlm: "",
};
export function decodificar(t) {
  return String(t ?? "").replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);?/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ""; } catch { return ""; }
    }
    return ENTIDADES[e] ?? (m.endsWith(";") ? "" : m);
  });
}
export const textoPlano = (html) => decodificar(String(html || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n").replace(/<[^>]+>/g, " ")).replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();

const PERMITIDAS = new Set(["p", "br", "strong", "b", "em", "i", "u", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "a", "img", "figure", "figcaption", "sub", "sup", "hr", "small", "code", "pre"]);
const RENOMBRAR = { h1: "h2", h5: "h4", h6: "h4", div: null, span: null, section: null, article: null, header: null, main: null, td: null, th: null, tr: null, table: null, tbody: null, thead: null, center: null, font: null, cite: "em", q: null, dl: null, dt: "strong", dd: null, picture: null, source: null };
const DESCARTAR = new Set(["script", "style", "iframe", "noscript", "svg", "form", "button", "input", "select", "textarea", "object", "embed", "video", "audio", "canvas", "template", "head", "title", "nav", "map", "math"]);
const VACIAS = new Set(["br", "img", "hr"]);
const BLOQUES = new Set(["p", "h2", "h3", "h4", "ul", "ol", "blockquote", "figure", "hr", "pre"]);
const DIVISORES = new Set(["div", "section", "article", "header", "main", "table", "tr", "dl", "dd", "center"]); // sin etiqueta propia, pero separan párrafos

function atributos(s) {
  const a = {};
  for (const m of String(s || "").matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g)) {
    a[m[1].toLowerCase()] = m[2] ? decodificar(m[2].replace(/^["']|["']$/g, "")) : "";
  }
  return a;
}

// opciones.imagen(src, alt) → nombre interno ("img/3.jpg") o null para quitarla.
export function limpiarHTML(html, { base = "", imagen = () => null, enlaces = true } = {}) {
  const fuente = String(html || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const out = [];
  const pila = [];
  let descartando = null; // nombre de la etiqueta cuyo contenido se ignora
  let profundidadDescarte = 0;
  const abierta = (t) => pila.includes(t);
  const cerrarHasta = (t) => {
    if (!abierta(t)) return;
    while (pila.length) {
      const x = pila.pop();
      out.push(`</${x}>`);
      if (x === t) break;
    }
  };
  const abrirP = () => {
    // Texto suelto fuera de un bloque: va dentro de un párrafo.
    const dentroDeBloque = pila.some((t) => ["p", "h2", "h3", "h4", "li", "blockquote", "figcaption", "pre"].includes(t));
    if (!dentroDeBloque) { out.push("<p>"); pila.push("p"); }
  };
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|([^<]+)|(<)/g;
  for (const m of fuente.matchAll(re)) {
    const [entero, nombreCrudo, attrs, texto, menor] = m;
    if (texto !== undefined || menor !== undefined) {
      if (descartando) continue;
      const t = decodificar(texto ?? "<");
      if (!t.trim()) { if (t && out.length && pila.length) out.push(" "); continue; }
      abrirP();
      out.push(esc(t.replace(/\s+/g, " ")));
      continue;
    }
    let tag = nombreCrudo.toLowerCase();
    const cierre = entero[1] === "/";
    if (descartando) {
      if (tag === descartando) profundidadDescarte += cierre ? -1 : entero.endsWith("/>") ? 0 : 1;
      if (profundidadDescarte <= 0) descartando = null;
      continue;
    }
    if (DESCARTAR.has(tag)) {
      if (!cierre && !entero.endsWith("/>")) { descartando = tag; profundidadDescarte = 1; }
      continue;
    }
    if (DIVISORES.has(tag)) { cerrarHasta("p"); continue; }
    if (tag in RENOMBRAR) {
      if (RENOMBRAR[tag] === null) continue;
      tag = RENOMBRAR[tag];
    }
    if (!PERMITIDAS.has(tag)) continue;
    if (cierre) {
      if (tag === "p" && !abierta("p")) continue;
      cerrarHasta(tag);
      continue;
    }
    const a = atributos(attrs);
    if (BLOQUES.has(tag)) cerrarHasta("p");
    if (tag === "li") {
      if (!pila.some((t) => t === "ul" || t === "ol")) { out.push("<ul>"); pila.push("ul"); }
      const i = pila.lastIndexOf("li");
      if (i >= 0 && i > Math.max(pila.lastIndexOf("ul"), pila.lastIndexOf("ol"))) cerrarHasta("li");
    }
    if (tag === "img") {
      const src = a.src || a["data-src"] || "";
      let url = "";
      try { url = new URL(src, base || undefined).href; } catch {}
      const nombre = url ? imagen(url, a.alt || "") : null;
      if (nombre) {
        const enFigura = abierta("figure");
        if (!enFigura) { cerrarHasta("p"); out.push("<figure>"); }
        out.push(`<img src="${esc(nombre)}" alt="${esc(a.alt || "")}"/>`);
        if (!enFigura) out.push("</figure>");
      }
      continue;
    }
    if (tag === "a") {
      let href = "";
      try { href = a.href ? new URL(a.href, base || undefined).href : ""; } catch {}
      abrirP();
      if (enlaces && /^https?:/.test(href)) { out.push(`<a href="${esc(href)}">`); pila.push("a"); }
      continue;
    }
    if (VACIAS.has(tag)) {
      if (tag === "br" && !pila.length) continue;
      out.push(`<${tag}/>`);
      continue;
    }
    if (!BLOQUES.has(tag) && tag !== "li" && tag !== "figcaption") abrirP();
    out.push(`<${tag}>`);
    pila.push(tag);
  }
  while (pila.length) out.push(`</${pila.pop()}>`);
  // Fuera párrafos vacíos y enlaces vacíos.
  let r = out.join("");
  for (let i = 0; i < 3; i++) r = r.replace(/<(p|a[^>]*|strong|em|b|i|figure|li|blockquote)>(\s| |<br\/>)*<\/(p|a|strong|em|b|i|figure|li|blockquote)>/g, "");
  return r.replace(/<a href="[^"]*">([^<]*)<\/a>/g, (m, t) => (t.trim() ? m : ""));
}

// Cuenta palabras de un XHTML (para decidir si un artículo vale la pena).
export const palabras = (html) => textoPlano(html).split(/\s+/).filter(Boolean).length;
