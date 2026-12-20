// Prueba de punta a punta: datos cifrados de mentira → EPUB en la rama "ediciones" → paper subrayado en Paideia.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { crearFalso, cifrar, deszip, bienFormado } from "./falso.mjs";
import { ejecutar, sinLoDeHoy, enVentanaProgramada, yaSalioASuHora } from "../generador/generar.mjs";
import { deriveKey, decryptJson } from "../js/comun/crypto.js";

const PAIDEIA = resolve(process.env.PAIDEIA_APP_DIR || "../paideia-app");
const HOY = "2026-12-12"; // sábado
const R = (col, id, x) => ({ col, id, updatedAt: 1, dev: "prueba", deleted: false, ...x });
const palabrasPt = "O Ministério da Saúde anunciou nesta sexta-feira uma nova campanha de vacinação contra a gripe nas escolas públicas do país. Segundo os especialistas, a quarentena preventiva não será necessária, mas a vigilância epidemiológica continuará reforçada nos próximos meses, sobretudo nas regiões mais afetadas pela estiagem.";
const articulo = `<p><img src="https://agenciabrasil.ebc.com.br/logo.png" alt="Logo Agência Brasil"/></p>${Array.from({ length: 9 }, (_, i) => `<p>${palabrasPt} Parágrafo ${i + 1} &amp; mais <strong>destaque</strong>.</p>`).join("")}<p><img src="https://imagens.ebc.com.br/foto.jpg" alt="Foto"/></p><p>Leia também: outra notícia</p><p>Edição: Fulano</p>`;
const rss = `<?xml version="1.0"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Feed</title>
<item><title>Campanha de vacinação nas escolas</title><link>https://agenciabrasil.ebc.com.br/saude/noticia/1</link><guid>1712055</guid><pubDate>Fri, 11 Dec 2026 17:07:00 -0300</pubDate><dc:creator>Agência Brasil</dc:creator><description><![CDATA[${articulo}]]></description><imagem-destaque>https://imagens.ebc.com.br/destaque.jpg</imagem-destaque></item>
</channel></rss>`;
const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Un blog</title>
<entry><id>tag:blog,1</id><title>Sobre la memoria &amp; el olvido</title><link rel="alternate" href="https://blog.ejemplo/1"/><published>2026-12-11T12:00:00Z</published><author><name>Autora</name></author><content type="html">&lt;p&gt;Un texto largo sobre la memoria. ${"Palabras de relleno para que sea un artículo completo. ".repeat(30)}&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;</content></entry>
</feed>`;
const juego = `<p>${"O novo jogo de aventura chegou ao console com gráficos impressionantes e uma trilha sonora memorável. ".repeat(14)}</p>`;
const rssJogos = `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Jogos</title>
<item><title>Aventura espacial ganha data de lançamento</title><link>https://meups.com.br/noticias/aventura</link><guid>meups-1</guid><pubDate>Fri, 11 Dec 2026 20:00:00 -0300</pubDate><description>Resumo</description><content:encoded><![CDATA[${juego}]]></content:encoded></item>
</channel></rss>`;
const nota = (titulo, link, cuerpo) => `<item><title>${titulo}</title><link>${link}</link><guid>${link}</guid><pubDate>Sat, 12 Dec 2026 06:00:00 -0500</pubDate><description><![CDATA[<p>${cuerpo}</p>]]></description></item>`;
const feed = (...items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>Medio</title>${items.join("")}</channel></rss>`;
const COLOMBIA = {
  "eltiempo.com/rss/colombia": feed(nota("Gobierno y gremios acuerdan el salario mínimo para 2027", "https://www.eltiempo.com/1", "El Gobierno, los gremios y las centrales obreras acordaron el salario mínimo de 2027 tras la mesa de concertación."), nota("Resultado lotería de Boyacá hoy", "https://www.eltiempo.com/2", "Números ganadores.")),
  "semana.com": feed(nota("Salario mínimo 2027: centrales obreras y gremios cierran acuerdo en la concertación", "https://www.semana.com/1", "Las centrales obreras y los gremios cerraron el acuerdo del salario mínimo 2027 en la mesa de concertación con el Gobierno."), nota("Alcalde de Cali anuncia nueva ciclovía", "https://www.semana.com/2", "La alcaldía de Cali anunció una ciclovía en el sur.")),
  "caracol.com.co": feed(nota("Así quedó el salario mínimo de 2027 tras el acuerdo de la concertación", "https://caracol.com.co/1", `${"Detalles del acuerdo del salario mínimo entre gremios, centrales obreras y Gobierno en la mesa de concertación. ".repeat(10)}`)),
};
const MUNDO = {
  "bbci.co.uk": feed(nota("Israel tiene nuevo primer ministro tras la salida de Netanyahu", "https://www.bbc.com/mundo/1", "Eisenkot asumió como primer ministro de Israel tras la salida de Netanyahu.")),
  "dw.com": feed(nota("Eisenkot asume como primer ministro de Israel y llama a la unidad", "https://www.dw.com/1", "El nuevo primer ministro de Israel, Eisenkot, pidió unidad tras la salida de Netanyahu.")),
  "france24.com": feed(nota("Un volcán entra en erupción en Islandia", "https://www.france24.com/1", "Erupción en la península de Reykjanes.")),
};
const FINANZAS = {
  "valoraanalitik.com": feed(nota("Superfinanciera expide circular sobre la tasa de usura para tarjetas de crédito", "https://www.valoraanalitik.com/1", "La Superintendencia Financiera expidió una circular externa que cambia el cálculo de la tasa de usura para tarjetas de crédito desde enero."), nota("Bolsa de Colombia cierra la semana con ganancias", "https://www.valoraanalitik.com/2", "El índice MSCI Colcap subió por quinta sesión."), nota("MinHacienda publica proyecto de decreto para retirar cesantías en vivienda", "https://www.valoraanalitik.com/3", "El Ministerio de Hacienda publicó para comentarios un proyecto de decreto sobre el retiro de cesantías para vivienda.")),
  "larepublica.co/rss": feed(nota("Así cambia la tasa de usura de las tarjetas de crédito con la circular de la Superfinanciera", "https://www.larepublica.co/finanzas/1", "La circular de la Superfinanciera modifica la tasa de usura de las tarjetas de crédito."), nota("Colcap sube por quinta sesión y la bolsa cierra con ganancias", "https://www.larepublica.co/finanzas/2", "La bolsa de Colombia cerró con ganancias y el Colcap subió."), nota("Decreto de cesantías para vivienda: lo que propone Hacienda", "https://www.larepublica.co/finanzas/3", "Hacienda propone en un proyecto de decreto cambiar el retiro de cesantías para comprar vivienda.")),
};
const FINANCE = {
  "cnbc.com": feed(nota("Fed holds interest rates steady as inflation cools", "https://www.cnbc.com/1", "The Federal Reserve held interest rates steady on Friday as inflation cooled for a third month."), nota("Stock market today: Dow rises", "https://www.cnbc.com/2", "Live.")),
  "theguardian.com/business": feed(nota("Federal Reserve keeps interest rates on hold as inflation eases", "https://www.theguardian.com/1", "The Federal Reserve kept interest rates on hold as inflation eased again.")),
};
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const TRADUCCIONES = { quarentena: "cuarentena", estiagem: "sequía", vigilância: "vigilancia", sobretudo: "sobre todo", afetadas: "afectadas", reforçada: "reforzada", preventiva: "preventiva", especialistas: "especialistas", campanha: "campaña" };

async function montar() {
  const dia = new Date(`${HOY}T12:00:00Z`).getUTCDay();
  const archivos = {
    "u/semestre-datos@main:datos.enc.json": await cifrar("c-sem", { records: [
      R("semestres", "s1", { nombre: "2026-2", orden: 0 }),
      R("materias", "m1", { semestreId: "s1", nombre: "Psicología social", color: "#f00" }),
      R("horario", "b1", { semestreId: "s1", dia, inicio: "07:00", fin: "09:00", materiaId: "m1", tipo: "clase" }),
      R("tareas", "t1", { titulo: "Leer capítulo 3", fecha: "2026-12-10", destino: { tipo: "materia", id: "m1", semestreId: "s1" } }),
      R("tareas", "t2", { titulo: "Ensayo <final>", fecha: HOY, hora: "18:00", destino: { tipo: "bandeja" } }),
      R("tareas", "t3", { titulo: "Parcial 2", fecha: "2026-12-15", evaluacion: { tipo: "parcial" }, destino: { tipo: "materia", id: "m1", semestreId: "s1" } }),
      R("tareas", "t4", { titulo: "Ya hecha", fecha: HOY, hecha: true }),
    ] }),
    "u/notas-datos@main:datos.enc.json": await cifrar("c-notas", { records: [R("notas", "n1", { md: "# Llamar a la EPS\nhoy", recordatorio: { fecha: HOY, hora: "10:00" } })] }),
    "u/inicio-datos@main:datos.enc.json": await cifrar("c-ini", { records: [R("cuentas", "k1", { nombre: "Fin de semestre", fecha: "2026-12-22" })] }),
    "u/viaje-datos@main:datos.enc.json": await cifrar("c-via", { records: [R("viajes", "v1", { nombre: "Cusco", inicio: "2027-01-02", fin: "2027-01-10" })] }),
    "u/biblioteca-datos@main:inventario.enc.json": await cifrar("c-bib", { inventario: {
      archivos: [{ huella: "h1", archivo: "Lecturas/Psicología social -- David Myers.epub", metadatos: { titulo: "Psicología social", autores: ["David Myers"] } }],
      subrayados: { h1: [{ t: "La conformidad es un cambio de conducta o creencia a fin de coincidir con los demás & no destacar.", c: "purple", p: 12, cap: "Capítulo 6", n: "ver Asch" }, { t: "corto", c: "purple" }, { t: "Una definición amarilla que no entra porque no es de los colores elegidos.", c: "yellow" }] },
    } }),
    "u/paideia-datos@main:datos.enc.json": await cifrar("c-pai", { records: [
      R("ajustes", "general", { seguir: [{ id: "f1", tipo: "tema", valor: "apego adulto", nombre: "Apego adulto", area: "psico" }], nuevasPorDia: 5 }),
      R("tarjetas", "t1", { frente: "¿Qué mide la Situación Extraña?", reverso: "La calidad del apego\n\nen la infancia.", tipo: "pregunta", creada: 1 }),
    ] }),
    "u/periodico-datos@main:datos.enc.json": await cifrar("c-per", { records: [
      R("ajustes", "general", { titulo: "El Periódico de prueba", ntfyTema: "tema-prueba" }),
      R("fuentes", "b1", { url: "https://blog.ejemplo/feed", nombre: "Un blog" }),
      R("fuentes", "b2", { url: "https://otro.ejemplo/", nombre: "Otro blog", completo: false }),
      R("fuentes", "b3", { url: "https://pausado.ejemplo/feed", nombre: "Pausado", pausada: true }),
    ] }),
    "u/periodico-datos@main:lector.json": JSON.stringify({ v: 1, subrayados: [{ edicion: "2026-12-11", texto: "las relaciones adultas reproducen", color: "yellow" }, { edicion: "2026-12-11", texto: "algo que no es de un paper" }],
      vocabulario: [{ palabra: "saudade", libro: "Um livro", vence: 1, antes: "sentia uma ", despues: " enorme" }, { palabra: "futuro", libro: "Otro", vence: 99999999999 }] }),
    "u/periodico-datos@ediciones:estado.json": JSON.stringify({ numero: 7, ultima: "2026-12-11", papers: ["oa-W1"], ediciones: { "2026-12-11": { papers: [{ id: "oa-W1", titulo: "Attachment in adulthood", autor: "Ana", anio: "2026", url: "https://doi.org/10.1/x", doi: "10.1/x", area: "psico", resumen: "We show that las relaciones adultas reproducen early patterns." }] } } }),
  };
  const ntfy = [];
  const falso = crearFalso({
    archivos,
    web: [
      [/api\.openalex\.org\/works/, () => ({ results: [
        { id: "https://openalex.org/W2", display_name: "Adult attachment and <i>memory</i>", publication_date: "2026-12-10", authorships: [{ author: { display_name: "Rosa Pérez" } }], primary_location: { source: { display_name: "J. Psych" } }, open_access: { is_oa: true, oa_url: "https://x.org/p.pdf" }, doi: "https://doi.org/10.2/y", type: "article", abstract_inverted_index: { Attachment: [0], shapes: [1], memory: [2], "&": [3], recall: [4] } },
        { id: "https://openalex.org/W1", display_name: "Attachment in adulthood", publication_date: "2026-12-09", authorships: [], type: "article" },
      ] })],
      [/agenciabrasil\.ebc\.com\.br\/rss\//, () => rss],
      [/meups\.com\.br\/feed/, () => rssJogos],
      ...Object.entries({ ...COLOMBIA, ...MUNDO, ...FINANZAS, ...FINANCE }).map(([k, v]) => [new RegExp(k.replace(/\./g, "\\.")), () => v]),
      [/\.(jpg|png)$/, () => JPG],
      [/api\.open-meteo\.com/, () => ({ daily: { time: [HOY, "2026-12-13"], weather_code: [61, 3], temperature_2m_max: [19.4, 20], temperature_2m_min: [8.2, 9], precipitation_probability_max: [70, 20], precipitation_sum: [3, 0], uv_index_max: [9, 7], sunrise: [`${HOY}T05:45`, ""], sunset: [`${HOY}T17:50`, ""] }, hourly: { time: Array.from({ length: 24 }, (_, h) => `${HOY}T${String(h).padStart(2, "0")}:00`), precipitation_probability: Array.from({ length: 24 }, (_, h) => (h >= 14 && h <= 17 ? 80 : 10)), temperature_2m: Array(24).fill(12) } })],
      [/api\.mymemory\.translated\.net/, (url) => ({ responseData: { translatedText: TRADUCCIONES[new URL(url).searchParams.get("q")] || new URL(url).searchParams.get("q") } })],
      [/blog\.ejemplo\/feed/, () => atom],
      [/otro\.ejemplo\/rss\.xml/, () => `<?xml version="1.0"?><rss version="2.0"><channel><title>Otro</title><item><guid>otro-1</guid><title>Una entrada del otro blog</title><link>https://otro.ejemplo/1</link><pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;El comienzo de la entrada.&lt;/p&gt;</description></item></channel></rss>`],
      [/otro\.ejemplo\/$/, () => `<!doctype html><html><head><link rel="alternate" type="application/rss+xml" title="RSS" href="/rss.xml"></head><body>Hola</body></html>`],
      [/pausado\.ejemplo/, () => { throw new Error("no debía pedirse"); }],
      [/ntfy\.sh/, (url, op) => { ntfy.push(JSON.parse(op.body)); return {}; }],
    ],
  });
  const env = {
    PERIODICO_TOKEN: "tok", PERIODICO_DUENO: "u", PERIODICO_FECHA: HOY,
    SEMESTRE_CLAVE: "c-sem", NOTAS_CLAVE: "c-notas", INICIO_CLAVE: "c-ini", VIAJE_CLAVE: "c-via", BIBLIOTECA_CLAVE: "c-bib", PAIDEIA_CLAVE: "c-pai", PERIODICO_CLAVE: "c-per",
  };
  return { falso, env, ntfy };
}

test("arma la edición entera y la deja en la rama ediciones", { skip: !existsSync(`${PAIDEIA}/web/js/novedades.js`) && "falta paideia-app al lado" }, async () => {
  const { falso, env, ntfy } = await montar();
  const logs = [];
  const r = await ejecutar({ env, ahora: new Date(`${HOY}T10:00:00Z`), fetchFn: falso.fetchFn, log: (m) => logs.push(m), paideiaDir: PAIDEIA });
  assert.equal(r.hecho, true, logs.join("\n"));
  assert.equal(r.numero, 8);
  assert.deepEqual(r.avisos.filter((a) => !/Paideia/.test(a)), [], "sin avisos de error");
  for (const s of ["agenda", "colombia", "mundo", "finanzas", "finance", "normas", "papers", "subrayado", "portugues", "seguir", "repaso", "respuestas"]) assert.ok(r.secciones.includes(s), `falta ${s}: ${r.secciones}`);

  // El EPUB: mimetype primero y sin comprimir; todo el XHTML bien formado.
  const epub = falso.leer("u/periodico-datos", "ediciones", "hoy.epub");
  if (process.env.GUARDAR_EPUB) (await import("node:fs")).writeFileSync(process.env.GUARDAR_EPUB, epub);
  const z = deszip(epub);
  assert.equal(z[0].nombre, "mimetype");
  assert.equal(z[0].metodo, 0);
  assert.equal(z[0].datos.toString(), "application/epub+zip");
  for (const f of z.filter((x) => /\.(xhtml|opf|ncx|xml)$/.test(x.nombre))) assert.equal(bienFormado(f.datos.toString("utf8")), true, f.nombre);
  const texto = z.filter((x) => x.nombre.endsWith(".xhtml")).map((x) => x.datos.toString("utf8")).join("\n");
  assert.match(texto, /Psicología social/);
  assert.match(texto, /Ensayo &lt;final&gt;/);
  assert.match(texto, /Parcial el martes/);
  assert.match(texto, /Llamar a la EPS/);
  assert.match(texto, /Faltan 10 días: Fin de semestre/);
  assert.match(texto, /Faltan 21 días para Cusco/);
  assert.match(texto, /Lleva sombrilla: 70 % de lluvia entre las 14:00 y las 18:00/);
  assert.match(texto, /Adult attachment and memory/);
  assert.doesNotMatch(texto, /Attachment in adulthood<\/h2>/, "el paper de ayer no se repite");
  assert.match(texto, /La conformidad es un cambio/);
  assert.doesNotMatch(texto, /Una definición amarilla/);
  assert.match(texto, /epub:type="noteref"/);
  assert.match(texto, /<strong lang="pt-BR">estiagem<\/strong>: sequía/);
  assert.doesNotMatch(texto, /Leia também|Logo Agência/);
  assert.match(texto, /Sobre la memoria &amp; el olvido/);
  // Finanzas en español y en inglés, y la norma financiera (que cubren dos medios).
  assert.match(texto, /<h1>Finanzas<\/h1>/);
  assert.match(texto, /<h2 lang="en">(Fed holds|Federal Reserve keeps)/);
  assert.doesNotMatch(texto, /Stock market today/, "sin el minuto a minuto de la bolsa");
  // La norma de la usura sale una sola vez (en Finanzas, porque la cubren dos medios); la de cesantías, en Normas.
  assert.equal((texto.match(/<h2>[^<]*tasa de usura/g) || []).length, 1);
  assert.match(texto, /<h1>Normas financieras<\/h1>[\s\S]*la cubren 2 medios[\s\S]*cesantías/);
  assert.match(texto, /Una entrada del otro blog/, "encuentra el RSS desde la página del blog");
  // «Lo que sigues» va separado por fuente, cada una con su entrada en el índice.
  const nav = z.find((x) => x.nombre === "OEBPS/nav.xhtml").datos.toString("utf8");
  const ncx = z.find((x) => x.nombre === "OEBPS/toc.ncx").datos.toString("utf8");
  const seguir = z.find((x) => /OEBPS\/c\d\d-seguir\.xhtml$/.test(x.nombre));
  const archivoSeguir = seguir.nombre.replace("OEBPS/", "");
  for (const [n, nombre] of [[1, "Un blog"], [2, "Otro blog"]]) {
    assert.match(nav, new RegExp(`<a href="${archivoSeguir}#fuente${n}">${nombre} \\(1\\)</a>`), `índice: ${nombre}`);
    assert.match(ncx, new RegExp(`<text>${nombre} \\(1\\)</text></navLabel><content src="${archivoSeguir}#fuente${n}"/>`));
    assert.match(seguir.datos.toString("utf8"), new RegExp(`<h2 class="fuente" id="fuente${n}">${nombre}</h2>`));
  }
  assert.match(ncx, /dtb:depth" content="2"/);
  const ordenes = [...ncx.matchAll(/playOrder="(\d+)"/g)].map((m) => Number(m[1]));
  assert.deepEqual(ordenes, ordenes.map((_, i) => i + 1), "playOrder seguido y sin repetir");
  assert.doesNotMatch(texto, /Pausado/);
  assert.doesNotMatch(texto, /alert\(1\)/);
  assert.match(texto, /¿Qué mide la Situación Extraña\?/);
  assert.match(texto, /saudade/);
  assert.doesNotMatch(texto, /futuro/);
  assert.ok(z.some((x) => /^OEBPS\/img\/\d\.jpg$/.test(x.nombre)), "imágenes incluidas");
  assert.match(texto, /href="c\d\d-respuestas\.xhtml#rp1"/);

  // La ida y vuelta: el paper subrayado ayer entró a la bandeja de Paideia.
  const archivo = JSON.parse(falso.archivos["u/paideia-datos@main:datos.enc.json"]);
  const datos = await decryptJson(await deriveKey("c-pai", archivo.salt, archivo.iter), archivo);
  const rec = datos.records.find((x) => x.col === "recursos");
  assert.ok(rec, "hay un recurso nuevo en Paideia");
  assert.equal(rec.titulo, "Attachment in adulthood");
  assert.equal(rec.enBandeja, true);
  assert.equal(rec.origen, "periodico");
  assert.equal(rec.dev, "periodico");
  assert.match(rec.motivo, /las relaciones adultas reproducen/);

  // Estado, índice, aviso y registro sin datos privados.
  const estado = JSON.parse(Buffer.from(falso.leer("u/periodico-datos", "ediciones", "estado.json")).toString());
  assert.equal(estado.ultima, HOY);
  assert.equal(estado.lectorProcesados.length, 2);
  // Noticias: gana la historia que cubren tres medios, la lotería no aparece.
  assert.ok(texto.includes("la cubren 3 medios"), "salario mínimo en tres medios");
  assert.ok(texto.includes("Así quedó el salario mínimo de 2027"), "se muestra la nota con más texto");
  assert.ok(!texto.includes("lotería de Boyacá"));
  assert.ok(texto.includes("la cubren 2 medios") && texto.includes("primer ministro de Israel"));
  // Portugués: dos artículos, uno de noticias y otro de games.
  assert.ok(texto.includes("Campanha de vacinação nas escolas"));
  assert.ok(texto.includes("Aventura espacial ganha data de lançamento"));
  assert.ok(texto.includes("Games · MeuPlayStation"));
  const hoyJson = JSON.parse(Buffer.from(falso.leer("u/periodico-datos", "ediciones", "hoy.json")).toString());
  assert.equal(hoyJson.nombre, `Periodico-${HOY}.epub`);
  assert.ok(falso.leer("u/periodico-datos", "ediciones", `ediciones/Periodico-${HOY}.epub`));
  assert.equal(ntfy.length, 1);
  assert.equal(ntfy[0].topic, "tema-prueba");
  const registro = logs.join("\n");
  for (const privado of ["Psicología", "Ensayo", "Cusco", "conformidad", "Attachment", "EPS"]) assert.ok(!registro.includes(privado), `el registro no debe decir «${privado}»`);

  // Segunda corrida el mismo día: no rehace nada sin "forzar".
  const r2 = await ejecutar({ env, ahora: new Date(`${HOY}T11:00:00Z`), fetchFn: falso.fetchFn, log: () => {}, paideiaDir: PAIDEIA });
  assert.equal(r2.yaEstaba, true);
  // Con "forzar" la rehace con el mismo número y sin volver a mandar al Paideia ni avisar.
  const r3 = await ejecutar({ env: { ...env, PERIODICO_FORZAR: "1" }, ahora: new Date(`${HOY}T11:00:00Z`), fetchFn: falso.fetchFn, log: () => {}, paideiaDir: PAIDEIA });
  assert.equal(r3.numero, 8);
  assert.equal(ntfy.length, 1);
  const estadoDe = () => JSON.parse(Buffer.from(falso.leer("u/periodico-datos", "ediciones", "estado.json")).toString());
  const e3 = estadoDe();
  assert.equal(JSON.parse(Buffer.from(falso.leer("u/periodico-datos", "ediciones", "hoy.json")).toString()).programada, false);

  // La del horario se rehace aunque ya haya una hecha a mano, con lo mismo disponible (no la deja sin noticias).
  const r4 = await ejecutar({ env: { ...env, PERIODICO_PROGRAMADA: "true" }, ahora: new Date(`${HOY}T10:17:00Z`), fetchFn: falso.fetchFn, log: () => {}, paideiaDir: PAIDEIA });
  assert.equal(r4.hecho, true);
  assert.equal(r4.numero, 8);
  assert.deepEqual(r4.secciones, r3.secciones);
  const e4 = estadoDe();
  for (const k of ["noticias", "papers", "subrayados", "portugues", "seguir", "glosadas"]) assert.deepEqual([...(e4[k] || [])].sort(), [...(e3[k] || [])].sort(), `${k} no se duplica ni se pierde`);
  assert.equal(e4.programada, HOY);
  assert.equal(JSON.parse(Buffer.from(falso.leer("u/periodico-datos", "ediciones", "hoy.json")).toString()).programada, true);
  assert.equal(ntfy.length, 1, "no vuelve a avisar");
  // La de respaldo (6:17) ya no hace nada.
  const r5 = await ejecutar({ env: { ...env, PERIODICO_PROGRAMADA: "true" }, ahora: new Date(`${HOY}T11:17:00Z`), fetchFn: falso.fetchFn, log: () => {}, paideiaDir: PAIDEIA });
  assert.equal(r5.yaEstaba, true);
  // A mano con "forzar" se puede seguir rehaciendo.
  const r6 = await ejecutar({ env: { ...env, PERIODICO_FORZAR: "true" }, ahora: new Date(`${HOY}T12:00:00Z`), fetchFn: falso.fetchFn, log: () => {}, paideiaDir: PAIDEIA });
  assert.equal(r6.hecho, true);
  assert.equal(estadoDe().programada, HOY);
});

test("una corrida del horario que llega de madrugada no hace nada y no le quita el turno a la de las 5:17", { skip: !existsSync(`${PAIDEIA}/web/js/novedades.js`) && "falta paideia-app al lado" }, async () => {
  const { falso, env, ntfy } = await montar();
  const prog = { ...env, PERIODICO_PROGRAMADA: "true" };
  const correr = (e, utc) => ejecutar({ env: e, ahora: new Date(`${HOY}T${utc}Z`), fetchFn: falso.fetchFn, log: () => {}, paideiaDir: PAIDEIA });
  const estadoTexto = () => Buffer.from(falso.leer("u/periodico-datos", "ediciones", "estado.json")).toString();
  const antes = estadoTexto();
  // 2:40 a. m. de Bogotá: la de GitHub atrasada desde ayer.
  const tarde = await correr(prog, "07:40:00");
  assert.equal(tarde.fueraDeHora, true);
  assert.equal(estadoTexto(), antes, "no toca nada");
  assert.equal(ntfy.length, 0, "no avisa");
  // 5:17: la del disparo sí la hace.
  const r = await correr(prog, "10:17:00");
  assert.equal(r.hecho, true);
  const estado = JSON.parse(Buffer.from(falso.leer("u/periodico-datos", "ediciones", "estado.json")).toString());
  assert.equal(estado.programada, HOY);
  assert.equal(estado.programadaHecha, `${HOY}T10:17:00.000Z`);
  // 6:17: la de respaldo ya no hace nada.
  assert.equal((await correr(prog, "11:17:00")).yaEstaba, true);
});

test("solo cuenta como la de las 5:17 una corrida de la mañana de Bogotá", () => {
  assert.equal(enVentanaProgramada(new Date("2026-12-15T07:40:00Z")), false); // 2:40 a. m.
  assert.equal(enVentanaProgramada(new Date("2026-12-15T10:17:00Z")), true); // 5:17 a. m.
  assert.equal(enVentanaProgramada(new Date("2026-12-15T17:30:00Z")), false); // 12:30 p. m.
  const hoy = "2026-12-15";
  assert.equal(yaSalioASuHora({ programada: hoy }, hoy), false, "estado viejo sin hora: la de las 5:17 la rehace");
  assert.equal(yaSalioASuHora({ programada: hoy, programadaHecha: "2026-12-15T07:38:00Z" }, hoy), false);
  assert.equal(yaSalioASuHora({ programada: hoy, programadaHecha: "2026-12-15T10:17:00Z" }, hoy), true);
  assert.equal(yaSalioASuHora({ programada: "2026-12-14", programadaHecha: "2026-12-14T10:17:00Z" }, hoy), false);
});

test("sinLoDeHoy quita solo lo que agregó la edición anterior del mismo día", () => {
  const e = { noticias: ["a", "b", "c", "b"], papers: ["p"], lectorProcesados: ["x"], hoyAgregado: { fecha: "2026-12-13", noticias: ["c", "b"], lectorProcesados: ["x"] } };
  const r = sinLoDeHoy(e, "2026-12-13");
  assert.deepEqual(r.noticias, ["a", "b"]);
  assert.deepEqual(r.papers, ["p"]);
  assert.deepEqual(r.lectorProcesados, ["x"]);
  assert.equal(sinLoDeHoy(e, "2026-12-14"), e);
});

test("sin contraseñas de las apps igual sale una edición, con avisos", { skip: !existsSync(`${PAIDEIA}/web/js/novedades.js`) && "falta paideia-app al lado" }, async () => {
  const { falso } = await montar();
  const r = await ejecutar({ env: { PERIODICO_TOKEN: "tok", PERIODICO_DUENO: "u", PERIODICO_FECHA: HOY }, ahora: new Date(`${HOY}T10:00:00Z`), fetchFn: falso.fetchFn, log: () => {}, paideiaDir: PAIDEIA });
  assert.equal(r.hecho, true);
  assert.ok(r.avisos.some((a) => /Semestre/.test(a)));
  assert.ok(r.secciones.includes("portugues"));
});

test("sin token no hace nada", async () => {
  const logs = [];
  const r = await ejecutar({ env: {}, log: (m) => logs.push(m) });
  assert.equal(r.hecho, false);
  assert.match(logs[0], /PERIODICO_TOKEN/);
});
