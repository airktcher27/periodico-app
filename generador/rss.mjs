// Lector mínimo de RSS 2.0 y Atom (sin dependencias). Devuelve entradas con el HTML tal cual;
// la limpieza la hace html.mjs.
import { decodificar } from "./html.mjs";

const cdata = (s) => String(s ?? "").replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
function etiqueta(xml, nombres) {
  for (const n of [].concat(nombres)) {
    const re = new RegExp(`<${n.replace(":", "\\:")}(\\s[^>]*)?>([\\s\\S]*?)</${n.replace(":", "\\:")}>`, "i");
    const m = xml.match(re);
    if (m) {
      const v = cdata(m[2]);
      return /<!\[CDATA\[/.test(m[2]) ? v.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1") : v;
    }
  }
  return "";
}
const atributo = (tag, nombre) => {
  const m = String(tag || "").match(new RegExp(`\\s${nombre}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  return m ? decodificar(m[2] ?? m[3]) : "";
};

export function leerFeed(xml) {
  const texto = String(xml || "");
  const esAtom = /<feed[\s>]/i.test(texto) && !/<rss[\s>]/i.test(texto);
  const titulo = decodificar(etiqueta(texto.split(/<(item|entry)[\s>]/i)[0], "title")).trim();
  const bloques = [...texto.matchAll(esAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi)].map((m) => m[0]);
  const entradas = bloques.map((b) => {
    let enlace = "";
    if (esAtom) {
      const links = [...b.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
      const alt = links.find((l) => !/rel=/.test(l) || /rel=["']alternate["']/.test(l)) || links[0];
      enlace = atributo(alt, "href");
    } else enlace = decodificar(etiqueta(b, "link")).trim() || atributo(b.match(/<link\b[^>]*>/i)?.[0], "href");
    const contenido = esAtom ? etiqueta(b, ["content", "summary"]) : etiqueta(b, ["content:encoded", "description"]);
    const resumen = esAtom ? etiqueta(b, "summary") : etiqueta(b, "description");
    const fechaTxt = decodificar(etiqueta(b, esAtom ? ["published", "updated"] : ["pubDate", "dc:date", "published"])).trim();
    const fecha = fechaTxt ? new Date(fechaTxt) : null;
    const imagenTag = b.match(/<(media:content|media:thumbnail|enclosure)\b[^>]*>/i)?.[0];
    const imagen = (imagenTag && (/image|\.jpe?g|\.png/i.test(imagenTag)) ? atributo(imagenTag, "url") : "") || decodificar(etiqueta(b, "imagem-destaque")).trim();
    return {
      id: decodificar(etiqueta(b, esAtom ? "id" : "guid")).trim() || enlace,
      titulo: decodificar(etiqueta(b, "title").replace(/<[^>]+>/g, "")).trim(),
      enlace,
      fecha: fecha && !isNaN(fecha) ? fecha.toISOString() : "",
      autor: decodificar(etiqueta(b, ["dc:creator", "author"]).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
      html: desescaparSiHaceFalta(contenido),
      resumen: desescaparSiHaceFalta(resumen),
      imagen: imagen.startsWith("http") ? imagen : "",
      completo: esAtom ? /<content[\s>]/i.test(b) : /<content:encoded[\s>]/i.test(b),
    };
  });
  return { titulo, entradas };
}

// Muchos feeds mandan el HTML escapado (&lt;p&gt;) en lugar de CDATA.
function desescaparSiHaceFalta(s) {
  const t = String(s || "");
  return !/<[a-z]/i.test(t) && /&lt;[a-z]/i.test(t) ? decodificar(t) : t;
}
