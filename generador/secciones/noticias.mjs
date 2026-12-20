// Noticias de Colombia, del mundo y de finanzas (en español y en inglés): las que más medios están
// cubriendo en las últimas 30 horas.
// Se leen los feeds de varios medios, se agrupan los titulares que hablan de lo mismo (comparten las
// palabras que importan: nombres, lugares, el hecho) y gana el grupo que cubren más medios distintos;
// a igual número de medios, el que tiene más notas.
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
  // Finanzas en español: medios económicos de Colombia y de la región.
  finanzas: [
    { medio: "Valora Analitik", url: "https://www.valoraanalitik.com/feed/" },
    { medio: "La República", url: "https://www.larepublica.co/rss" },
    { medio: "Portafolio", url: "https://www.portafolio.co/rss/economia/finanzas.xml" },
    { medio: "Portafolio", url: "https://www.portafolio.co/rss/mis-finanzas.xml" },
    { medio: "Portafolio", url: "https://www.portafolio.co/rss/economia.xml" },
    { medio: "El Tiempo", url: "https://www.eltiempo.com/rss/economia.xml" },
    { medio: "Semana", url: "https://www.semana.com/arc/outboundfeeds/rss/category/economia/?outputType=xml" },
    { medio: "Infobae", url: "https://www.infobae.com/arc/outboundfeeds/rss/category/colombia/economia/?outputType=xml" },
    { medio: "El Colombiano", url: "https://www.elcolombiano.com/rss/negocios.xml" },
    { medio: "Bloomberg Línea", url: "https://www.bloomberglinea.com/arc/outboundfeeds/rss/?outputType=xml" },
    { medio: "El País", url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada" },
    { medio: "Google Noticias", url: "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=es-419&gl=CO&ceid=CO:es-419", agregador: true },
  ],
  // Finanzas en inglés.
  finance: [
    { medio: "CNBC", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
    { medio: "CNBC", url: "https://www.cnbc.com/id/10001147/device/rss/rss.html" },
    { medio: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
    { medio: "BBC", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
    { medio: "NPR", url: "https://feeds.npr.org/1017/rss.xml" },
    { medio: "The New York Times", url: "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml" },
    { medio: "CBS News", url: "https://www.cbsnews.com/latest/rss/moneywatch" },
    { medio: "Google News", url: "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en", agregador: true },
  ],
};
// Idioma de cada sección (el texto de la nota se marca con su idioma en el EPUB).
export const IDIOMA = { finance: "en" };

// Lo que no cuenta como noticia del día: loterías, horóscopo, deportes, farándula, servicios.
const RUIDO = /loter[ií]a|resultado[s]? .*(hoy|noche|tarde)|chance|sinuano|baloto|hor[oó]scopo|deportes?\/|f[uú]tbol|farandula|far[aá]ndula|entretenimiento|tendencias\/|ocio\/|virales?|novela|reality|pico y placa|cartelera|receta|clima (de )?hoy|d[oó]lar hoy|precio del (d[oó]lar|oro)|trm (de )?hoy|cotizaci[oó]n del d[oó]lar|en vivo|minuto a minuto|claves de este|duerma informado|lo que debe saber|resumen de noticias/i;
// En inglés: en vivo, precios del día, ofertas y listas de "los mejores".
const RUIDO_EN = /live updates|\blive:|stock market today|stocks? (to|you should) (buy|watch)|(mortgage|refinance|cd|savings) rates today|\bbest .*(cards?|accounts?|rates|loans?|apps?)\b|\bdeals?\b|coupon|promo code|horoscope|podcast|\bwatch:|\bvideo:|\bquiz\b|crossword/i;
const VACIAS = new Set(("para como pero porque sobre entre desde hasta tras ante bajo contra durante mediante segun sin este esta estos estas ese esa esos esas aquel aquella "
  + "todo toda todos todas otro otra otros otras mismo misma cual cuales quien quienes donde cuando cuanto mucho muchos mucha muchas poco pocos "
  + "tiene tienen tenia habia haber hace hacen hizo dice dijo dicen segun asi ahora tambien solo sola despues antes luego aqui alli "
  + "sera seran fueron fuera esta estan estaba estaban sido siendo puede pueden podria seria nuevo nueva nuevos nuevas gran grandes "
  + "anos dias horas semana millones mil primer primera ultimo ultima mas menos muy bien hoy ayer manana tras cada debe deben "
  + "noticias video videos fotos asi que como cuales porque hacia "
  // Inglés (para la sección de finanzas en inglés).
  + "that this with from have what will would could should their there they about after before over into more most than then them "
  + "when where which while your says said year years week just also been were being does make makes like know only some such very "
  + "news first last could amid here heres says stock stocks market markets trade trading investors investor wall street shares "
  + "money buying buy sell price prices according analyst analysts report").split(" "));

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
// El mismo medio con otro nombre (Google Noticias dice "Revista Semana", "DW.com", "BBC").
const ALIAS = { "revista semana": "Semana", "dw.com": "DW", "dw español": "DW", bbc: "BBC Mundo", "bbc news mundo": "BBC Mundo", "el país américa": "El País", "el pais": "El País", "infobae.com": "Infobae", "el colombiano.com": "El Colombiano" };
const unMedio = (m) => ALIAS[normalizar(m).replace(/^(www\.)/, "")] || ALIAS[m.toLowerCase()] || m;

// Parecido entre dos notas: las palabras que comparten, pesadas por lo raras que son hoy (un apellido o
// un pueblo pesa mucho; "gobierno" o "presidente" casi nada), sobre el total de la nota más corta.
// Primero se arman grupos con notas muy parecidas al promedio del grupo y luego se juntan los grupos
// que hablan de lo mismo con otras palabras. Así no se encadenan historias distintas.
// minComunes: cuántas palabras deben compartir dos notas para poder juntarse (en inglés los titulares
// son cortos y una sola palabra rara, como "double", juntaba historias distintas).
export function agrupar(notas, { umbral = 0.3, umbralGrupos = 0.2, minComunes = 1 } = {}) {
  const N = notas.length;
  const df = new Map();
  for (const n of notas) for (const w of n.claves) df.set(w, (df.get(w) || 0) + 1);
  const idf = (w) => Math.log(N / (df.get(w) || 1));
  const peso = notas.map((n) => [...n.claves].reduce((t, w) => t + idf(w), 0) || 1);
  const memo = new Map();
  const sim = (i, j) => {
    if (i === j) return 1;
    const k = i < j ? i * N + j : j * N + i;
    if (memo.has(k)) return memo.get(k);
    let t = 0;
    let comunes = 0;
    for (const w of notas[i].claves) if (notas[j].claves.has(w)) { t += idf(w); comunes++; }
    const v = comunes < minComunes ? 0 : t / Math.min(peso[i], peso[j]);
    memo.set(k, v);
    return v;
  };
  let grupos = [];
  notas.forEach((_, i) => {
    let mejor = null;
    let mv = 0;
    for (const g of grupos) {
      const prom = g.reduce((t, j) => t + sim(i, j), 0) / g.length;
      if (prom >= umbral && prom > mv) { mv = prom; mejor = g; }
    }
    if (mejor) mejor.push(i); else grupos.push([i]);
  });
  const entre = (a, b) => { let t = 0; for (const x of a) for (const y of b) t += sim(x, y); return t / (a.length * b.length); };
  for (;;) {
    let mejor = null;
    for (let i = 0; i < grupos.length; i++) for (let j = i + 1; j < grupos.length; j++) {
      const v = entre(grupos[i], grupos[j]);
      if (v >= umbralGrupos && (!mejor || v > mejor.v)) mejor = { i, j, v };
    }
    if (!mejor) break;
    grupos[mejor.i] = grupos[mejor.i].concat(grupos[mejor.j]);
    grupos.splice(mejor.j, 1);
  }
  return grupos.map((g) => {
    const ns = g.map((i) => notas[i]);
    return { notas: ns, medios: [...new Set(ns.map((n) => n.medio).filter(Boolean))], nueva: Math.max(...ns.map((n) => Date.parse(n.fecha) || 0)) };
  });
}

export function notasDe(xml, fuente, { desde, ahora = Date.now(), sinAlias = false } = {}) {
  const { entradas } = leerFeed(xml);
  return entradas.map((e) => {
    const { titulo, medio } = fuente.agregador ? separarMedio(e.titulo) : { titulo: e.titulo, medio: fuente.medio };
    const cuerpo = e.html || e.resumen || "";
    const lead = textoPlano(fuente.agregador ? "" : cuerpo).split(/\s+/).slice(0, 25).join(" ");
    return { id: e.id || e.enlace, titulo, medio: sinAlias ? medio : unMedio(medio), enlace: e.enlace, fecha: e.fecha, html: cuerpo, completo: e.completo, imagen: e.imagen, autor: e.autor, claves: claves(`${titulo} ${lead}`), agregador: !!fuente.agregador };
  }).filter((n) => n.titulo && n.medio && !RUIDO.test(`${n.titulo} ${n.enlace}`) && !RUIDO_EN.test(n.titulo) && (!n.fecha || (Date.parse(n.fecha) >= desde && Date.parse(n.fecha) <= ahora + 36e5)));
}

export function lasMasCubiertas(notas, { vistos = new Set(), cuantas = 2, minComunes = 1, umbral = 0.3, umbralGrupos = 0.2 } = {}) {
  const grupos = agrupar(notas, { minComunes, umbral, umbralGrupos }).map((g) => ({
    ...g,
    puntos: g.medios.length * (g.notas.some((n) => vistos.has(n.id)) ? 0.5 : 1) + Math.log2(g.notas.length) * 0.2,
  }));
  return grupos.filter((g) => g.notas.some((n) => !n.agregador)).sort((a, b) => b.puntos - a.puntos || b.nueva - a.nueva).slice(0, cuantas);
}

// La nota que se muestra: la de un medio (no el agregador) con más texto; un video va al final.
const largo = (n) => palabras(n.html) - (/\/videos?\//.test(n.enlace) ? 10000 : 0);
const principal = (g) => [...g.notas].filter((n) => !n.agregador).sort((a, b) => largo(b) - largo(a))[0];

export function htmlNoticias({ titulo, grupos, agregarImagen, maxPalabras = 600, idioma = "" }) {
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
    p.push(`<h2${idioma ? ` lang="${idioma}"` : ""}>${esc(n.titulo)}</h2>`);
    p.push(`<p class="dato">${esc([n.autor && n.autor !== n.medio ? n.autor : "", n.fecha ? fechaCorta(hoyISO(new Date(n.fecha))) : "", `${palabras(cuerpo)} palabras`].filter(Boolean).join(" · "))}</p>`);
    if (portada) p.push(`<figure><img src="${esc(portada)}" alt=""/></figure>`);
    p.push(`<div class="articulo"${idioma ? ` lang="${idioma}" xml:lang="${idioma}"` : ""}>${cuerpo || `<p>${esc(textoPlano(n.html).slice(0, 600))}</p>`}</div>`);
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
    try { notas.push(...notasDe(await red.texto(f.url, { intentos: 1 }), f, { desde, ahora, sinAlias: IDIOMA[donde] === "en" })); }
    catch { fallaron.add(f.medio); log(`noticias (${donde}): un medio no respondió`); }
  }));
  // En inglés hay menos medios por historia y titulares cortos: se pide más parecido para juntar notas.
  const ingles = IDIOMA[donde] === "en";
  const grupos = lasMasCubiertas(notas, { vistos, cuantas, ...(ingles ? { minComunes: 2, umbral: 0.4, umbralGrupos: 0.3 } : {}) });
  if (!grupos.length) return null;
  const h = htmlNoticias({ titulo, grupos, agregarImagen, idioma: IDIOMA[donde] || "" });
  return { ...h, grupos, notas: notas.length, fallaron: [...fallaron] };
}
