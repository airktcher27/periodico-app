// Normas financieras de Colombia: decretos, circulares, resoluciones, leyes y proyectos que tocan bancos,
// crédito, impuestos, pensiones, inversión y pagos, tal como los cuentan medios económicos y jurídicos.
// Se queda con las notas de las últimas 48 horas que hablan a la vez de una norma y de algo financiero,
// junta las que cuentan lo mismo y pone primero las que nombran a un regulador (Superfinanciera, URF,
// Banco de la República, MinHacienda, DIAN) o que más medios cubren.
import { esc, fechaCorta, hoyISO } from "../util.mjs";
import { limpiarHTML, textoPlano, palabras } from "../html.mjs";
import { notasDe, agrupar } from "./noticias.mjs";

export const FUENTES = [
  { medio: "Valora Analitik", url: "https://www.valoraanalitik.com/feed/" },
  { medio: "La República", url: "https://www.larepublica.co/rss" },
  { medio: "Portafolio", url: "https://www.portafolio.co/rss/economia/finanzas.xml" },
  { medio: "Portafolio", url: "https://www.portafolio.co/rss/economia/impuestos.xml" },
  { medio: "Portafolio", url: "https://www.portafolio.co/rss/economia/gobierno.xml" },
  { medio: "Portafolio", url: "https://www.portafolio.co/rss/mis-finanzas.xml" },
  { medio: "El Tiempo", url: "https://www.eltiempo.com/rss/economia.xml" },
  { medio: "Infobae", url: "https://www.infobae.com/arc/outboundfeeds/rss/category/colombia/economia/?outputType=xml" },
  { medio: "Ámbito Jurídico", url: "https://www.ambitojuridico.com/rss.xml" },
];

// Que hable de una norma (o de su trámite)...
const NORMA = /\b(decretos?|circular(es)?( externas?)?|resoluci[oó]n(es)?|proyectos? de (ley|decreto|norma|resoluci[oó]n)|leyes?|reforma|regulaci[oó]n|regulator[ia]|reglament\w*|normas?|normativ\w*|sancion[oó]|sanciona|expidi[oó]|expide|entra(r[aá])? en vigencia|entra en vigor|en firme|conciliaci[oó]n|plenaria|senado|c[aá]mara de representantes|corte constitucional|consejo de estado)\b/i;
// ...y de algo financiero.
const FINANZAS = /\b(superfinanciera|superintendencia financiera|urf|unidad de regulaci[oó]n financiera|banco de la rep[uú]blica|banrep|emisor|minhacienda|ministerio de hacienda|hacienda|dian|bancos?|bancari\w*|financier\w*|cr[eé]ditos?|usura|4x1\.?000|gmf|impuestos?|tributari\w*|retenci[oó]n|renta|iva|pensi[oó]n(es)?|pensional|colpensiones|cesant[ií]as|ahorro|ahorradores|inversi[oó]n|inversionistas|valores|bolsa|fiduciari\w*|fiducia|seguros?|aseguradoras?|cooperativas?|fintech|finanzas abiertas|pagos?|bre-?b|cripto\w*|cambiari\w*|divisas|sarlaft|lavado de activos|deudas?|deudores|tarjetas? de cr[eé]dito|hipotecari\w*|leasing|factoring|libranzas?|remesas|tasas? de inter[eé]s)\b/i;
// Lo que hace un regulador financiero pesa más que una mención de paso en el Congreso.
const REGULADOR = /superfinanciera|superintendencia financiera|\burf\b|unidad de regulaci[oó]n financiera|banco de la rep[uú]blica|banrep|junta directiva del (banco|emisor)|minhacienda|ministerio de hacienda|\bdian\b/i;
// Opinión, resúmenes y servicios no son la noticia de una norma.
const FUERA = /\/opinion\/|\/analistas\/|columna|editorial|podcast|en vivo|minuto a minuto|d[oó]lar hoy|trm (de )?hoy|loter[ií]a/i;

export function esNorma(n) {
  const lead = textoPlano(n.html || "").split(/\s+/).slice(0, 60).join(" ");
  const texto = `${n.titulo} ${lead}`;
  if (FUERA.test(`${n.titulo} ${n.enlace}`)) return 0;
  if (!NORMA.test(texto) || !FINANZAS.test(texto)) return 0;
  let p = 1;
  if (NORMA.test(n.titulo)) p += 1;
  if (FINANZAS.test(n.titulo)) p += 1;
  if (REGULADOR.test(texto)) p += 1.5;
  if (REGULADOR.test(n.titulo)) p += 0.5;
  return p;
}

// Se agrupa con todas las notas del día (así las palabras comunes pesan poco) y se quedan los grupos
// que tienen al menos una nota sobre una norma financiera. Lo que ya salió hoy en otra sección no se repite.
export function elegirNormas(notas, { vistos = new Set(), yaSalieron = new Set(), max = 4 } = {}) {
  const conPuntos = notas.map((n) => ({ ...n, puntos: esNorma(n) }));
  if (!conPuntos.some((n) => n.puntos > 0)) return [];
  return agrupar(conPuntos)
    .map((g) => {
      const ns = g.notas.filter((n) => n.puntos > 0);
      return { notas: ns, medios: [...new Set(ns.map((n) => n.medio))], nueva: Math.max(0, ...ns.map((n) => Date.parse(n.fecha) || 0)), todas: g.notas };
    })
    .filter((g) => g.notas.length && !g.notas.every((n) => vistos.has(n.id)) && !g.todas.some((n) => yaSalieron.has(n.id)))
    .map(({ todas, ...g }) => ({ ...g, puntos: Math.max(...g.notas.map((n) => n.puntos)) + (g.medios.length - 1) * 0.75 }))
    .sort((a, b) => b.puntos - a.puntos || b.nueva - a.nueva)
    .slice(0, max);
}

// La nota que se muestra de cada grupo: la que más puntos tiene y, a igual puntaje, la más larga.
const principal = (g) => [...g.notas].sort((a, b) => b.puntos - a.puntos || palabras(b.html) - palabras(a.html))[0];

export function htmlNormas(grupos, { maxPalabras = 180 } = {}) {
  const p = ["<h1>Normas financieras</h1>", `<p class="nota">Decretos, circulares, leyes y proyectos sobre bancos, crédito, impuestos, pensiones e inversión en Colombia, según los medios que los cubrieron. Antes de decidir algo con base en una norma, revisa el texto oficial.</p>`];
  grupos.forEach((g, i) => {
    const n = principal(g);
    let cuerpo = limpiarHTML(n.html || "", { base: n.enlace, imagen: () => null });
    const parrafos = cuerpo.match(/<(p|ul|ol|blockquote)\b[\s\S]*?<\/\1>/g) || [];
    let cuenta = 0;
    cuerpo = parrafos.filter((x) => (cuenta += palabras(x)) <= maxPalabras || cuenta - palabras(x) === 0).join("\n");
    const otros = g.medios.filter((m) => m !== n.medio);
    p.push(`<p class="antetitulo">${esc(n.medio)}${g.medios.length > 1 ? ` · la cubren ${g.medios.length} medios` : ""}</p>`);
    p.push(`<h2>${esc(n.titulo)}</h2>`);
    if (n.fecha) p.push(`<p class="dato">${esc(fechaCorta(hoyISO(new Date(n.fecha))))}</p>`);
    p.push(`<div class="articulo">${cuerpo || `<p>${esc(textoPlano(n.html || "").slice(0, 600))}</p>`}</div>`);
    p.push(`<p class="nota">Sigue en ${esc(n.medio)}: ${esc(n.enlace)}</p>`);
    if (otros.length) p.push(`<p class="nota">También la cubren: ${esc(otros.join(", "))}.</p>`);
    if (i < grupos.length - 1) p.push("<hr/>");
  });
  return { cuerpo: p.join("\n"), ids: grupos.flatMap((g) => g.notas.map((n) => n.id)), resumen: grupos.map((g) => principal(g).titulo).join(" · ") };
}

export async function seccionNormas({ red, vistos = new Set(), yaSalieron = new Set(), max = 4, horas = 48, ahora = Date.now(), log = () => {}, fuentes = FUENTES }) {
  const desde = ahora - horas * 36e5;
  const notas = [];
  await Promise.all(fuentes.map(async (f) => {
    try { notas.push(...notasDe(await red.texto(f.url, { intentos: 1 }), f, { desde, ahora })); }
    catch { log("normas: una fuente no respondió"); }
  }));
  // El mismo enlace puede venir en dos feeds del mismo medio.
  const unicas = [...new Map(notas.map((n) => [n.enlace || n.id, n])).values()];
  const grupos = elegirNormas(unicas, { vistos, yaSalieron, max });
  if (!grupos.length) return null;
  return { ...htmlNormas(grupos), cuantas: grupos.length };
}
