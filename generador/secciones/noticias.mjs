// Noticias de Colombia y del mundo: las que más medios están cubriendo en las últimas horas.
// Se leen los feeds de varios medios, se agrupan los titulares que hablan de lo mismo (comparten las
// palabras que importan: nombres, lugares, el hecho) y gana el grupo que cubren más medios distintos.
// Lo que ya salió en ediciones anteriores pesa la mitad, para no repetir la misma historia cada día.
import { esc, normalizar, fechaCorta, hoyISO } from "../util.mjs";
import { leerFeed } from "../rss.mjs";
import { limpiarHTML, textoPlano, palabras } from "../html.mjs";

export const MEDIOS = {
  colombia: [
    { medio: "El Tiempo", url: "https://www.eltiempo.com/rss/colombia.xml" },
    { medio: "El Tiempo", url: "https://www.eltiempo.com/rss/politica.xml" },
    { medio: "El Tiempo", url: "https://www.eltiempo.com/rss/justicia.xml" },
    { medio: "Semana", url: "https://www.semana.com/arc/outboundfeeds/rss/category/nacion/?outputType=xml" },
    { medio: "El Colombiano", url: "https://www.elcolombiano.com/rss/colombia.xml" },
    { medio: "Infobae", url: "https://www.infobae.com/arc/outboundfeeds/rss/category/colombia/?outputType=xml" },
    { medio: "Caracol Radio", url: "https://caracol.com.co/arc/outboundfeeds/rss/?outputType=xml" },
    { medio: "La Silla Vacía", url: "https://www.lasillavacia.com/feed/" },
    { medio: "Google Noticias", url: "https://news.google.com/rss?hl=es-419&gl=CO&ceid=CO:es-419", agregador: true },
  ],
  mundo: [
    { medio: "BBC Mundo", url: "https://feeds.bbci.co.uk/mundo/rss.xml" },
    { medio: "El País", url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/internacional/portada" },
    { medio: "El País", url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/america/portada" },
    { medio: "DW", url: "https://rss.dw.com/rdf/rss-sp-all" },
    { medio: "France 24", url: "https://www.france24.com/es/rss" },
    { medio: "RFI", url: "https://www.rfi.fr/es/rss" },
    { medio: "El Mundo", url: "https://e00-elmundo.uecdn.es/elmundo/rss/internacional.xml" },
    { medio: "Infobae", url: "https://www.infobae.com/arc/outboundfeeds/rss/category/america/?outputType=xml" },
    { medio: "El Tiempo", url: "https://www.eltiempo.com/rss/mundo.xml" },
    { medio: "Google Noticias", url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=es-419&gl=CO&ceid=CO:es-419", agregador: true },
  ],
};

// Lo que no cuenta como noticia del día: loterías, horóscopo, deportes, farándula, servicios.
const RUIDO = /loter[ií]a|resultado[s]? .*(hoy|noche|tarde)|chance|sinuano|baloto|hor[oó]scopo|deportes?\/|f[uú]tbol|farandula|far[aá]ndula|entretenimiento|tendencias\/|virales?|novela|reality|pico y placa|cartelera|receta|clima (de )?hoy|d[oó]lar hoy|precio del (d[oó]lar|oro)|en vivo|minuto a minuto|claves de este|duerma informado|lo que debe saber|resumen de noticias/i;
const VACIAS = new Set(("para como pero porque sobre entre desde hasta tras ante bajo contra durante mediante segun sin este esta estos estas ese esa esos esas aquel aquella "
  + "todo toda todos todas otro otra otros otras mismo misma cual cuales quien quienes donde cuando cuanto mucho muchos mucha muchas poco pocos "
  + "tiene tienen tenia habia haber hace hacen hizo dice dijo dicen segun asi ahora tambien solo sola despues antes luego aqui alli "
  + "sera seran fueron fuera esta estan estaba estaban sido siendo puede pueden podria seria nuevo nueva nuevos nuevas gran grandes "
  + "anos dias horas semana millones mil primer primera ultimo ultima mas menos muy bien hoy ayer manana tras cada debe deben "
  + "noticias video videos fotos asi que como cuales porque hacia").split(" "));

export function claves(texto) {
  const set = new Set();
  for (const w of normalizar(texto).split(/[^a-z0-9ñ]+/)) {
    if (w.length < 4 || VACIAS.has(w) || /^\d+$/.test(w) && w.length !== 4) continue;
    set.add(w.length > 5 ? w.replace(/(es|s)$/, "") : w);
  }
  return set;
}

// Google Noticias pone el medio al final del titular: "Titular - El Espectador".
function separarMedio(titulo) {
  const m = titulo.match(/^(.*) - ([^-]{2,40})$/);
  return m ? { titulo: m[1].trim(), medio: m[2].trim() } : { titulo, medio: "" };
}

export function parecidas(a, b) {
  let comunes = 0;
  for (const w of a.claves) if (b.claves.has(w)) comunes++;
  const titulo = [...a.tit].filter((w) => b.tit.has(w)).length;
  return (comunes >= 3 && comunes / Math.min(a.claves.size, b.claves.size) >= 0.25) || titulo >= 3 || (titulo >= 2 && comunes >= 4);
}

// Agrupa las notas que hablan de lo mismo. Cada nota entra al grupo del miembro con quien más se parece.
export function agrupar(notas) {
  const grupos = [];
  for (const n of notas) {
    const destino = grupos.find((g) => g.notas.some((m) => parecidas(n, m)));
    if (destino) destino.notas.push(n);
    else grupos.push({ notas: [n] });
  }
  for (const g of grupos) {
    g.medios = [...new Set(g.notas.map((n) => n.medio).filter(Boolean))];
    g.nueva = Math.max(...g.notas.map((n) => Date.parse(n.fecha) || 0));
  }
  return grupos;
}

export function notasDe(xml, fuente, { desde, ahora = Date.now() } = {}) {
  const { entradas } = leerFeed(xml);
  return entradas.map((e) => {
    let { titulo, medio } = fuente.agregador ? separarMedio(e.titulo) : { titulo: e.titulo, medio: fuente.medio };
    const cuerpo = e.html || e.resumen || "";
    const lead = textoPlano(fuente.agregador ? "" : cuerpo).split(/\s+/).slice(0, 40).join(" ");
    return { id: e.id || e.enlace, titulo, medio, enlace: e.enlace, fecha: e.fecha, html: cuerpo, completo: e.completo, imagen: e.imagen, autor: e.autor, tit: claves(titulo), claves: claves(`${titulo} ${lead}`), agregador: !!fuente.agregador };
  }).filter((n) => n.titulo && n.medio && !RUIDO.test(`${n.titulo} ${n.enlace}`) && (!n.fecha || (Date.parse(n.fecha) >= desde && Date.parse(n.fecha) <= ahora + 36e5)));
}

export function lasMasCubiertas(notas, { vistos = new Set(), cuantas = 2 } = {}) {
  const grupos = agrupar(notas).map((g) => ({
    ...g,
    puntos: g.medios.length * (g.notas.some((n) => vistos.has(n.id)) ? 0.5 : 1) + Math.min(g.notas.length, 6) * 0.05,
  }));
  return grupos.filter((g) => g.notas.some((n) => !n.agregador)).sort((a, b) => b.puntos - a.puntos || b.nueva - a.nueva).slice(0, cuantas);
}

// La nota que se muestra: la de un medio (no el agregador) con más texto.
const principal = (g) => [...g.notas].filter((n) => !n.agregador).sort((a, b) => palabras(b.html) - palabras(a.html))[0];

export function htmlNoticias({ titulo, grupos, agregarImagen, maxPalabras = 600 }) {
  const p = [`<h1>${esc(titulo)}</h1>`];
  const ids = [];
  grupos.forEach((g, i) => {
    const n = principal(g);
    let imagenes = 0;
    let cuerpo = limpiarHTML(n.html, { base: n.enlace, imagen: (url) => (imagenes < 1 && !/pixel|logo|1x1|tracking/i.test(url) ? (imagenes++, agregarImagen(url)) : null) });
    const total = palabras(cuerpo);
    if (total > maxPalabras) {
      const parrafos = cuerpo.match(/<(p|h[2-6]|blockquote|ul|ol|figure)\b[\s\S]*?<\/\1>/g) || [];
      let cuenta = 0;
      cuerpo = parrafos.filter((x) => (cuenta += palabras(x)) <= maxPalabras || cuenta - palabras(x) === 0).join("\n");
    }
    const portada = !imagenes && n.imagen ? agregarImagen(n.imagen) : null;
    const otros = g.medios.filter((m) => m !== n.medio);
    p.push(`<p class="antetitulo">${esc(n.medio)}${g.medios.length > 1 ? ` · la cubren ${g.medios.length} medios` : ""}</p>`);
    p.push(`<h2>${esc(n.titulo)}</h2>`);
    p.push(`<p class="dato">${esc([n.autor && n.autor !== n.medio ? n.autor : "", n.fecha ? fechaCorta(hoyISO(new Date(n.fecha))) : "", `${palabras(cuerpo)} palabras`].filter(Boolean).join(" · "))}</p>`);
    if (portada) p.push(`<figure><img src="${esc(portada)}" alt=""/></figure>`);
    p.push(`<div class="articulo">${cuerpo || `<p>${esc(textoPlano(n.html).slice(0, 600))}</p>`}</div>`);
    if (total > palabras(cuerpo) || !n.completo || total < 120) p.push(`<p class="nota">Sigue en ${esc(n.medio)}: ${esc(n.enlace)}</p>`);
    if (otros.length) p.push(`<p class="nota">También la cubren: ${esc(otros.join(", "))}.</p>`);
    if (i < grupos.length - 1) p.push("<hr/>");
    ids.push(...g.notas.map((x) => x.id));
  });
  return { cuerpo: p.join("\n"), ids, resumen: grupos.map((g) => principal(g).titulo).join(" · ") };
}

export async function seccionNoticias({ donde, titulo, red, vistos, cuantas = 2, horas = 30, agregarImagen, ahora = Date.now(), log = () => {}, medios = MEDIOS[donde] }) {
  const desde = ahora - horas * 36e5;
  const notas = [];
  const fallaron = new Set();
  await Promise.all(medios.map(async (f) => {
    try { notas.push(...notasDe(await red.texto(f.url, { intentos: 1 }), f, { desde, ahora })); }
    catch { fallaron.add(f.medio); log(`noticias (${donde}): un medio no respondió`); }
  }));
  const grupos = lasMasCubiertas(notas, { vistos, cuantas });
  if (!grupos.length) return null;
  const h = htmlNoticias({ titulo, grupos, agregarImagen });
  return { ...h, grupos, notas: notas.length, fallaron: [...fallaron] };
}
