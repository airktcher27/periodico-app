// Lo que sigues: entradas nuevas de los blogs y revistas que agregues (RSS o Atom), con el texto completo
// cuando el feed lo trae. Cada entrada sale una sola vez.
import { esc, fechaCorta, hoyISO } from "../util.mjs";
import { leerFeed } from "../rss.mjs";
import { limpiarHTML, palabras, textoPlano } from "../html.mjs";

// Si te dan la página y no el RSS, lo busca en sus <link rel="alternate">.
export function descubrirFeed(html, base) {
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    if (!/rel=["']?alternate/i.test(tag) || !/type=["']?application\/(rss|atom)\+xml/i.test(tag)) continue;
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (href) { try { return new URL(href.replace(/&amp;/g, "&"), base).href; } catch {} }
  }
  return null;
}
const esFeed = (texto) => /<(rss|feed|rdf:RDF)[\s>]/i.test(texto.slice(0, 3000));

export async function seccionSeguir({ fuentes, red, vistos, agregarImagen, porFuente = 3, total = 10, dias = 4, ahora = Date.now(), log = () => {} }) {
  const activas = (fuentes || []).filter((f) => f.url && !f.pausada);
  if (!activas.length) return null;
  const limite = ahora - dias * 864e5;
  const grupos = [];
  const errores = [];
  for (const f of activas) {
    try {
      let texto = await red.texto(f.url);
      if (!esFeed(texto)) {
        const otro = descubrirFeed(texto, f.url);
        if (!otro) throw new Error("sin RSS");
        texto = await red.texto(otro);
      }
      const { titulo, entradas } = leerFeed(texto);
      const nuevas = entradas.filter((e) => !vistos.has(e.id) && (!e.fecha || Date.parse(e.fecha) >= limite)).slice(0, porFuente);
      if (nuevas.length) grupos.push({ nombre: f.nombre || titulo || new URL(f.url).hostname, entradas: nuevas, completo: f.completo !== false });
    } catch {
      errores.push(f.nombre || "una fuente");
      log("lo que sigues: una fuente no respondió");
    }
  }
  let quedan = total;
  const p = [`<h1>Lo que sigues</h1>`];
  const salieron = [];
  const sub = []; // una entrada del índice por fuente
  for (const g of grupos) {
    if (quedan <= 0) break;
    const ancla = `fuente${sub.length + 1}`;
    const cuantas = Math.min(g.entradas.length, quedan);
    sub.push({ titulo: g.nombre, ancla });
    p.push(`<h2 class="fuente" id="${ancla}">${esc(g.nombre)}</h2>`);
    for (const e of g.entradas) {
      if (quedan-- <= 0) break;
      let imagenes = 0;
      const cuerpo = limpiarHTML(e.html || e.resumen, {
        base: e.enlace,
        imagen: (url) => (g.completo && imagenes < 4 && !/pixel|feeds\.|tracking|1x1|gravatar|emoji/i.test(url) ? (imagenes++, agregarImagen(url)) : null),
      });
      const corto = palabras(cuerpo) < 120 || !e.completo;
      p.push(`<h3>${esc(e.titulo || "Sin título")}</h3>`);
      p.push(`<p class="dato">${esc([e.autor, e.fecha ? fechaCorta(hoyISO(new Date(e.fecha))) : "", `${palabras(cuerpo)} palabras`].filter(Boolean).join(" · "))}</p>`);
      p.push(`<div class="articulo">${cuerpo || `<p>${esc(textoPlano(e.resumen).slice(0, 600))}</p>`}</div>`);
      if (corto && e.enlace) p.push(`<p class="nota">El feed solo trae un adelanto. Completo en: ${esc(e.enlace)}</p>`);
      p.push(`<hr/>`);
      salieron.push(e.id);
    }
    sub[sub.length - 1].titulo = `${g.nombre} (${cuantas})`;
  }
  if (!salieron.length) return errores.length ? { cuerpo: null, salieron, errores } : null;
  if (errores.length) p.push(`<p class="nota">No respondieron: ${esc(errores.join(", "))}.</p>`);
  return { cuerpo: p.join("\n"), salieron, errores, sub, resumen: `${salieron.length} ${salieron.length === 1 ? "entrada" : "entradas"}` };
}
