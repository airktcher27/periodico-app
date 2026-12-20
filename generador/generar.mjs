// Periódico · el generador. Lo corre GitHub Actions cada madrugada (y cuando lo pides desde la página).
//
// 1. Lee tus datos cifrados de Semestre, Notas, Biblioteca, Paideia, Viaje e Inicio (cada uno con su
//    contraseña, guardada como secreto del repo). Si falta una, esa sección se salta con una nota.
// 2. Trae lo de afuera: clima, papers de OpenAlex, un artículo en portugués y tus blogs.
// 3. Arma un EPUB y lo deja en la rama "ediciones" de periodico-datos, que el plugin de KOReader baja.
// 4. Lo que subrayaste ayer en el periódico pasa a Paideia, y te avisa por ntfy si lo configuraste.
//
// Este repositorio es público: el registro de cada ejecución lo puede ver cualquiera, así que aquí solo
// se imprimen cuentas (cuántos papers, cuántas tareas), nunca títulos ni textos.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { crearLector, memoria } from "./apps.mjs";
import { crearRed } from "./red.mjs";
import { crearRama } from "./rama.mjs";
import { armarEpub, archivoDe } from "./epub.mjs";
import { hoyISO, horaLocal, horaNum, fechaLarga, diaSemana, sumarDias, esc, huella, plural } from "./util.mjs";
import { urlClima, leerClima, cuentas, viaje, portada } from "./secciones/portada.mjs";
import { semestreDesde, agendaSemestre, recordatoriosNotas, htmlAgenda } from "./secciones/agenda.mjs";
import { buscarPapers, htmlPapers } from "./secciones/papers.mjs";
import { candidatos, elegir, htmlSubrayado } from "./secciones/subrayado.mjs";
import { seccionPortugues, rangos } from "./secciones/portugues.mjs";
import { preguntasPaideia, palabrasParaRepasar, htmlRepaso } from "./secciones/repaso.mjs";
import { seccionSeguir } from "./secciones/seguir.mjs";
import { seccionNoticias } from "./secciones/noticias.mjs";
import { seccionNormas } from "./secciones/normas.mjs";
import { resumenSemana, htmlSemana } from "./secciones/semana.mjs";
import { subrayadosNuevos, papersSubrayados, recursosParaPaideia, vocabulario } from "./secciones/lector.mjs";
import { runSync } from "../js/comun/sync.js";

export const VERSION = "0.4.0";
// Ventana en que una corrida del horario (cron-job.org a las 5:17) cuenta como la edición del día: 5:00 a 11:59 de Bogotá.
export const enVentanaProgramada = (fecha) => { const h = horaNum(fecha); return h >= 5 && h < 12; };
// ¿Una corrida del horario ya hizo hoy la edición, en la mañana? Los estados viejos no guardaban la hora: no cuentan.
export function yaSalioASuHora(guardado, hoy) {
  if (guardado?.programada !== hoy || !guardado.programadaHecha) return false;
  const hecha = new Date(guardado.programadaHecha);
  return !Number.isNaN(hecha.getTime()) && hoyISO(hecha) === hoy && enVentanaProgramada(hecha);
}

export const AJUSTES = () => ({
  titulo: "El Periódico",
  ciudad: { nombre: "Bogotá", lat: 4.61, lon: -74.08 },
  secciones: { agenda: true, colombia: true, mundo: true, finanzas: true, finance: true, normas: true, papers: true, subrayado: true, portugues: true, seguir: true, repaso: true, semana: true },
  noticiasCuantas: 2,
  finanzasCuantas: 2, normasMax: 4,
  papersMax: 5, papersDias: 4,
  subrayadoColores: ["purple", "red"], subrayadoCuantos: 1,
  ptCategorias: ["saude", "educacao", "geral", "internacional", "meio-ambiente"], ptUmbral: 2500,
  ptTemas: ["noticias", "games", "anime"], ptArticulos: 2,
  repasoMax: 5, palabrasMax: 6,
  seguirMax: 10,
  guardar: 14,
  ntfyServidor: "", ntfyTema: "", ntfyToken: "",
});

// Listas de "ya salió" que una edición rehecha el mismo día debe poder volver a usar.
// (Lo que el lector mandó a Paideia no se deshace: eso ya se hizo.)
const DE_HOY = ["noticias", "papers", "subrayados", "portugues", "seguir", "glosadas", "normas"];

export function sinLoDeHoy(estado, hoy) {
  const previo = estado.hoyAgregado;
  if (!previo || previo.fecha !== hoy) return estado;
  const r = { ...estado };
  for (const k of DE_HOY) {
    if (!Array.isArray(previo[k]) || !previo[k].length || !Array.isArray(estado[k])) continue;
    // Se quita cada id tantas veces como se agregó hoy, desde el final (por si ya había salido antes).
    const quitar = new Map();
    for (const id of previo[k]) quitar.set(id, (quitar.get(id) || 0) + 1);
    const lista = [...estado[k]];
    for (let i = lista.length - 1; i >= 0 && quitar.size; i--) {
      const id = lista[i];
      const n = quitar.get(id);
      if (!n) continue;
      lista.splice(i, 1);
      if (n > 1) quitar.set(id, n - 1); else quitar.delete(id);
    }
    r[k] = lista;
  }
  return r;
}

export function leerConfig(registros) {
  const a = AJUSTES();
  const g = (registros || []).find((r) => r.col === "ajustes" && r.id === "general") || {};
  const cfg = { ...a, ...Object.fromEntries(Object.entries(g).filter(([k, v]) => v !== undefined && v !== null && !["col", "id", "updatedAt", "dev", "deleted"].includes(k))) };
  cfg.secciones = { ...a.secciones, ...(g.secciones || {}) };
  cfg.ciudad = { ...a.ciudad, ...(g.ciudad || {}) };
  cfg.fuentes = (registros || []).filter((r) => r.col === "fuentes" && !r.deleted);
  // 0.4.0: «Finanças» entra a «Leer en portugués» una vez; si después la quitas en la página, queda quitada.
  if (!g.ptFinanzas && Array.isArray(cfg.ptTemas) && !cfg.ptTemas.includes("financas")) cfg.ptTemas = [...cfg.ptTemas, "financas"];
  return cfg;
}

// Imágenes: las secciones reservan un nombre al limpiar el HTML; al final se bajan y las que fallan se quitan.
export function crearImagenes({ red, max = 14, maxBytes = 700 * 1024 } = {}) {
  const pedidas = [];
  return {
    reservar(url) {
      const ya = pedidas.find((p) => p.url === url);
      if (ya) return ya.marca;
      if (pedidas.length >= max) return null;
      const marca = `img/__${pedidas.length}__`;
      pedidas.push({ url, marca });
      return marca;
    },
    async resolver(textos) {
      const listas = [];
      let i = 0;
      for (const p of pedidas) {
        try {
          const { bytes } = await red.bytes(p.url, { maxBytes, intentos: 1 });
          const ext = bytes[0] === 0xff && bytes[1] === 0xd8 ? "jpg" : bytes[0] === 0x89 && bytes[1] === 0x50 ? "png" : bytes[0] === 0x47 && bytes[1] === 0x49 ? "gif" : null;
          if (ext) { p.nombre = `img/${++i}.${ext}`; listas.push({ nombre: p.nombre, bytes }); }
        } catch {}
      }
      const cambiar = (t) => {
        let r = t;
        for (const p of pedidas) {
          if (p.nombre) r = r.split(p.marca).join(p.nombre);
          else r = r.replace(new RegExp(`<figure>\\s*<img src="${p.marca}"[^>]*/>\\s*(<figcaption>[\\s\\S]*?</figcaption>)?\\s*</figure>|<img src="${p.marca}"[^>]*/>`, "g"), "");
        }
        return r;
      };
      return { imagenes: listas, textos: textos.map(cambiar) };
    },
  };
}

async function avisar(cfg, { titulo, mensaje, url }, fetchFn) {
  const tema = String(cfg.ntfyTema || "").trim();
  if (!tema) return false;
  const servidor = String(cfg.ntfyServidor || "https://ntfy.sh").replace(/\/+$/, "");
  const headers = { "Content-Type": "application/json" };
  if (cfg.ntfyToken) headers.Authorization = `Bearer ${cfg.ntfyToken}`;
  try {
    const r = await fetchFn(servidor, { method: "POST", headers, body: JSON.stringify({ topic: tema, title: titulo, message: mensaje, tags: ["newspaper"], priority: 2, ...(url ? { click: url } : {}) }) });
    return r.ok;
  } catch { return false; }
}

// Traducción de una palabra suelta del vocabulario de KOReader (idioma de origen adivinado).
async function traducirPalabra(palabra, red) {
  const pt = rangos().has(palabra.toLowerCase());
  for (const par of pt ? ["pt|es"] : ["en|es", "pt|es"]) {
    try {
      const j = await red.json(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(palabra)}&langpair=${encodeURIComponent(par)}`, { intentos: 1 });
      const t = String(j?.responseData?.translatedText || "").trim();
      if (t && !/MYMEMORY|INVALID/i.test(t) && t.toLowerCase() !== palabra.toLowerCase() && t.length < 60) return t;
    } catch { return ""; }
  }
  return "";
}

export async function ejecutar({ env = process.env, ahora = new Date(), fetchFn = fetch, log = console.log, paideiaDir } = {}) {
  const owner = env.PERIODICO_DUENO || env.GITHUB_REPOSITORY_OWNER;
  const token = env.PERIODICO_TOKEN;
  if (!token || !owner) {
    log("::notice::Falta el secreto PERIODICO_TOKEN (ver README). No se hizo la edición.");
    return { hecho: false };
  }
  const hoy = env.PERIODICO_FECHA || hoyISO(ahora);
  const forzar = env.PERIODICO_FORZAR === "1" || env.PERIODICO_FORZAR === "true";
  // Solo cuenta como «la de las 5:17» si de verdad corre en la mañana de Bogotá: una corrida que llega
  // tarde y cae en la madrugada (GitHub las ha atrasado hasta 21 h) no le quita el turno a la de las 5:17.
  const pidioProgramada = env.PERIODICO_PROGRAMADA === "1" || env.PERIODICO_PROGRAMADA === "true";
  const programada = pidioProgramada && enVentanaProgramada(ahora);
  if (pidioProgramada && !programada) {
    log(`Llegó una corrida del horario fuera de la mañana (${horaLocal(ahora)} en Bogotá): no hace nada, la edición sale a las 5:17.`);
    return { hecho: false, fueraDeHora: true };
  }
  const lector = crearLector({ env, owner, token, fetchFn });
  const rama = crearRama({ owner, repo: env.PERIODICO_DATOS_REPO || "periodico-datos", token, fetchFn });
  const red = crearRed(fetchFn);
  const guardado = (await rama.leerJSON("estado.json")) || {};
  // La corrida del horario siempre arma la edición del día, aunque ya hayas hecho una a mano;
  // solo se salta si otra corrida del horario ya la hizo hoy (la de las 6:17 es de respaldo).
  if (guardado.ultima === hoy) {
    // La de hoy ya salió a su hora solo si la hizo una corrida de la mañana (las viejas no guardaban la hora: no cuentan).
    if (programada && yaSalioASuHora(guardado, hoy)) {
      log(`La edición de hoy ya salió a su hora (N.º ${guardado.numero}).`);
      return { hecho: false, yaEstaba: true };
    }
    if (!programada && !forzar) {
      log(`La edición de hoy ya salió (N.º ${guardado.numero}). Para rehacerla, usa "forzar".`);
      return { hecho: false, yaEstaba: true };
    }
  }
  const rehecha = guardado.ultima === hoy;
  // Al rehacerla, lo que puso la edición anterior de hoy vuelve a estar disponible (si no, la nueva saldría sin eso).
  const estado = rehecha ? sinLoDeHoy(guardado, hoy) : guardado;
  const avisos = [];
  const fuentesFallaron = [];
  const falta = (app, seccion) => avisos.push(`Falta la contraseña de ${app} en los secretos del repo: ${seccion} no salió.`);
  const intentar = async (nombre, fn) => {
    try { return await fn(); } catch (e) {
      log(`::warning::${nombre}: ${e?.code || "falló"}`);
      avisos.push(`${nombre} no salió hoy (${e?.code === "WRONG_KEY" ? "la contraseña no abre los datos" : e?.code === "BAD_TOKEN" || e?.code === "FORBIDDEN" ? "el token no tiene permiso" : "error"}).`);
      return null;
    }
  };

  // ---------- Configuración y datos ----------
  const regPeriodico = lector.tiene("periodico") ? await intentar("La configuración", () => lector.registros("periodico")) : null;
  const cfg = leerConfig(regPeriodico);
  const on = cfg.secciones;
  const conjunto = (k, max = 3000) => new Set((estado[k] || []).slice(-max));
  const nuevoEstado = { ...estado, version: VERSION };
  const deHoy = {};
  const agregarA = (k, ids, max = 3000) => {
    nuevoEstado[k] = [...(nuevoEstado[k] || []), ...ids].slice(-max);
    if (DE_HOY.includes(k)) deHoy[k] = [...(deHoy[k] || []), ...ids];
  };
  const datosLector = await intentar("Lo que mandó el lector", () => rama.leerJSON("lector.json", "main"));

  const leer = async (app, seccion) => {
    if (!lector.tiene(app)) { falta(app.charAt(0).toUpperCase() + app.slice(1), seccion); return null; }
    return intentar(seccion, () => lector.registros(app));
  };
  const [regSemestre, regNotas, regInicio, regViaje, inventario] = await Promise.all([
    on.agenda ? leer("semestre", "La agenda de Semestre") : null,
    on.agenda && lector.tiene("notas") ? intentar("Los recordatorios de Notas", () => lector.registros("notas")) : null,
    lector.tiene("inicio") ? intentar("Las cuentas regresivas", () => lector.registros("inicio")) : null,
    lector.tiene("viaje") ? intentar("El viaje", () => lector.registros("viaje")) : null,
    (on.subrayado || on.semana) && lector.tiene("biblioteca") ? intentar("Los subrayados de Biblioteca", async () => (await lector.archivo("biblioteca", "inventario.enc.json"))?.inventario || null) : (on.subrayado ? (falta("Biblioteca", "El subrayado del día"), null) : null),
  ]);

  // Paideia: sus propias funciones, desde su repo público (el flujo lo baja al lado de este).
  let P = null;
  let d = null;
  const quierePaideia = on.papers || on.repaso || on.semana;
  if (quierePaideia && lector.tiene("paideia")) {
    P = await intentar("Las funciones de Paideia", async () => {
      const base = pathToFileURL(resolve(paideiaDir || env.PAIDEIA_APP_DIR || "../paideia-app") + "/web/js/").href;
      const [registros, modelo, novedades, estudio] = await Promise.all(["registros.js", "modelo.js", "novedades.js", "estudio.js"].map((f) => import(base + f)));
      return { registros, modelo, novedades, estudio };
    });
  } else if (quierePaideia) falta("Paideia", "Los papers y el repaso");

  // ---------- Ida y vuelta: lo subrayado en el periódico → Paideia ----------
  const procesados = conjunto("lectorProcesados", 5000);
  const nuevosSub = subrayadosNuevos(datosLector, procesados);
  let alPaideia = [];
  if (P) {
    await intentar("Paideia", async () => {
      const gh = lector.github("paideia");
      if (!(await gh.get())) return;
      const store = memoria();
      const getPassphrase = async () => lector.clave("paideia");
      await runSync({ store, gh, getPassphrase });
      const vivos = (await store.getAllRecords()).filter((r) => !r.deleted);
      d = P.modelo.normalizarDatos(P.registros.desdeRegistros(vivos));
      const pares = papersSubrayados(nuevosSub, estado.ediciones);
      if (pares.length) {
        const { registros, agregados } = recursosParaPaideia(d, pares, { modelo: P.modelo, ahora: ahora.getTime() });
        if (registros.length) {
          await store.putRecords(registros);
          await runSync({ store, gh, getPassphrase });
          alPaideia = agregados;
        }
      }
    });
  }
  agregarA("lectorProcesados", nuevosSub.map((s) => s.id), 5000);

  // ---------- Secciones ----------
  const imagenes = crearImagenes({ red });
  const agregarImagen = (url) => imagenes.reservar(url);
  const caps = []; // { id, titulo, cuerpo, resumen, enIndice }
  const meta = { fecha: hoy, papers: [], articulo: null, conteos: {} };
  const domingo = diaSemana(hoy) === 0;

  let sem = null;
  if (regSemestre) sem = agendaSemestre(semestreDesde(regSemestre), hoy);
  const notas = regNotas ? recordatoriosNotas(regNotas, hoy) : [];
  if (on.agenda) {
    const a = htmlAgenda({ sem, notas, hoy });
    if (a) { caps.push({ id: "agenda", titulo: "Tu día", ...a }); meta.conteos.agenda = a.total; }
  }
  if (domingo && on.semana) {
    const s = htmlSemana(resumenSemana({ inventario, paideia: d, sem, hoy }), hoy);
    if (s) caps.push({ id: "semana", titulo: "Tu semana", ...s });
  }
  const salieronHoy = new Set(); // lo que ya salió en esta edición, para no repetirlo en «Normas financieras»
  for (const [donde, titulo, nombre, cuantas] of [
    ["colombia", "Colombia", "Las noticias de Colombia", cfg.noticiasCuantas],
    ["mundo", "El mundo", "Las noticias de el mundo", cfg.noticiasCuantas],
    ["finanzas", "Finanzas", "Las noticias de finanzas", cfg.finanzasCuantas],
    ["finance", "Finanzas en inglés", "Las noticias de finanzas en inglés", cfg.finanzasCuantas],
  ]) {
    if (!on[donde]) continue;
    const r = await intentar(nombre.replace("de el", "del"), () => seccionNoticias({ donde, titulo, red, vistos: conjunto("noticias", 3000), cuantas, agregarImagen, ahora: ahora.getTime(), log }));
    if (r) {
      caps.push({ id: donde, titulo, cuerpo: r.cuerpo, resumen: r.resumen });
      agregarA("noticias", r.ids, 3000);
      for (const id of r.ids) salieronHoy.add(id);
      meta.conteos[donde] = r.grupos.length;
    }
  }
  if (on.normas) {
    const r = await intentar("Las normas financieras", () => seccionNormas({ red, vistos: conjunto("normas", 3000), yaSalieron: salieronHoy, max: cfg.normasMax, ahora: ahora.getTime(), log }));
    if (r) {
      caps.push({ id: "normas", titulo: "Normas financieras", cuerpo: r.cuerpo, resumen: r.resumen });
      agregarA("normas", r.ids, 3000);
      meta.conteos.normas = r.cuantas;
    }
  }
  if (on.papers && P && d) {
    const vistos = conjunto("papers");
    const r = await intentar("Los papers", () => buscarPapers({ d, nov: { ...P.novedades, recursoIgual: P.modelo.recursoIgual }, red, hoy, desde: sumarDias(hoy, -cfg.papersDias), vistos, max: cfg.papersMax, clave: d.ajustes?.claves?.openalex || "" }));
    if (r) {
      const h = htmlPapers(r);
      if (h) caps.push({ id: "papers", titulo: "Papers nuevos", ...h });
      else if (r.fuentes) log("Papers: nada nuevo hoy.");
      meta.papers = r.papers.map((n) => ({ id: n.id, titulo: n.titulo, autor: n.autor, anio: n.anio, fecha: n.fecha, url: n.url, doi: n.doi, area: n.area, resumen: n.resumen }));
      agregarA("papers", r.papers.map((n) => n.id));
      meta.conteos.papers = r.papers.length;
    }
  }
  if (on.subrayado && inventario) {
    const lista = candidatos(inventario, cfg.subrayadoColores);
    const r = elegir(lista, conjunto("subrayados", 20000), hoy, cfg.subrayadoCuantos);
    const h = htmlSubrayado(r);
    if (h) caps.push({ id: "subrayado", titulo: "El subrayado del día", ...h });
    if (r.reinicio) nuevoEstado.subrayados = [];
    agregarA("subrayados", r.elegidos.map((s) => s.id), 20000);
    meta.conteos.subrayados = lista.length;
  }
  if (on.portugues) {
    const vocab = vocabulario(datosLector);
    const buscadas = new Set(vocab.filter((v) => /peri[oó]dico/i.test(v.libro)).map((v) => v.palabra.toLowerCase()));
    const glosadas = new Set([...(estado.glosadas || []).slice(-1500)].filter((w) => !buscadas.has(w)));
    const r = await intentar("El artículo en portugués", () => seccionPortugues({ red, hoy, vistos: conjunto("portugues", 500), glosadas, categorias: cfg.ptCategorias, temas: cfg.ptTemas, cuantos: cfg.ptArticulos, umbral: cfg.ptUmbral, agregarImagen, log }));
    if (r) {
      caps.push({ id: "portugues", titulo: "Leer en portugués", cuerpo: r.cuerpo, resumen: r.resumen, idioma: "es" });
      agregarA("portugues", r.arts.map((a) => a.id), 500);
      agregarA("glosadas", r.glosas.map((g) => g.palabra), 1500);
      meta.articulo = { titulo: r.art.titulo, url: r.art.enlace, glosas: r.glosas.length };
      meta.articulos = r.arts.map((a) => ({ titulo: a.titulo, url: a.enlace, tema: a.tema }));
    }
  }
  if (on.seguir && cfg.fuentes.length) {
    const r = await intentar("Lo que sigues", () => seccionSeguir({ fuentes: cfg.fuentes, red, vistos: conjunto("seguir", 4000), agregarImagen, total: cfg.seguirMax, ahora: ahora.getTime(), log }));
    if (r?.cuerpo) caps.push({ id: "seguir", titulo: "Lo que sigues", cuerpo: r.cuerpo, resumen: r.resumen, sub: r.sub });
    if (r) agregarA("seguir", r.salieron, 4000);
    if (r?.errores?.length) fuentesFallaron.push(...r.errores);
  }
  if (on.repaso) {
    const paideia = P && d ? await intentar("El repaso", async () => preguntasPaideia(d, P.estudio, ahora, cfg.repasoMax)) : null;
    const palabras = palabrasParaRepasar(vocabulario(datosLector), Math.floor(ahora.getTime() / 1000), cfg.palabrasMax);
    for (const w of palabras) w.traduccion = await traducirPalabra(w.palabra, red);
    const h = htmlRepaso({ paideia, palabras });
    if (h) {
      caps.push({ id: "repaso", titulo: "Repaso", cuerpo: h.preguntas, resumen: h.resumen });
      caps.push({ id: "respuestas", titulo: "Respuestas", cuerpo: h.respuestas });
    }
  }

  // ---------- Portada (al final: ya se sabe qué salió) ----------
  const numero = rehecha ? estado.numero || 1 : (estado.numero || 0) + 1;
  const clima = await intentar("El clima", async () => leerClima(await red.json(urlClima(cfg.ciudad)), hoy));
  if (alPaideia.length) avisos.unshift(`Mandé a la bandeja de Paideia ${plural(alPaideia.length, "paper")} que subrayaste.`);
  const todos = [{ id: "portada", titulo: "Portada" }, ...caps];
  const indice = caps.filter((c) => c.id !== "respuestas").map((c) => ({ titulo: c.titulo, resumen: c.resumen, archivo: archivoDe(todos, c.id), sub: (c.sub || []).map((x) => ({ titulo: x.titulo, archivo: `${archivoDe(todos, c.id)}#${x.ancla}` })) }));
  todos[0].cuerpo = portada({ titulo: cfg.titulo, hoy, ahora, numero, clima, ciudad: cfg.ciudad.nombre, cuentasLista: cuentas(regInicio, hoy), viajeInfo: viaje(regViaje, hoy), indice, avisos });

  // Enlaces entre capítulos e imágenes.
  const conEnlaces = todos.map((c) => c.cuerpo.replace(/\{\{archivo:([a-z]+)\}\}/g, (m, id) => archivoDe(todos, id)));
  const { imagenes: listas, textos } = await imagenes.resolver(conEnlaces);
  todos.forEach((c, i) => { c.cuerpo = textos[i]; });

  const titulo = `${cfg.titulo} · ${fechaLarga(hoy, { conAnio: false })}`;
  const epub = armarEpub({ id: `urn:periodico:${hoy}`, titulo, autor: cfg.titulo, fecha: hoy, idioma: "es", capitulos: todos, imagenes: listas }, ahora);
  const html = `<article class="edicion">${todos.map((c) => `<section id="${c.id}">${c.cuerpo.replace(/<figure>\s*<img [^>]*\/>\s*<\/figure>|<img [^>]*\/>/g, "").replace(/href="c\d\d-([a-z]+)\.xhtml(#[^"]*)?"/g, (m, id, ancla) => `href="${ancla || "#" + id}"`)}</section>`).join("\n")}</article>`;

  // ---------- Publicar en la rama "ediciones" ----------
  const nombre = `Periodico-${hoy}.epub`;
  const anteriores = (await rama.lista()).filter((a) => /^ediciones\/Periodico-\d{4}-\d{2}-\d{2}\.epub$/.test(a.path) && !a.path.endsWith(nombre))
    .sort((a, b) => b.path.localeCompare(a.path)).slice(0, Math.max(0, cfg.guardar - 1));
  const hoyJson = { fecha: hoy, numero, nombre, titulo, bytes: epub.length, sha: huella(Buffer.from(epub)), programada, horarioPendiente: !programada && guardado.programada !== hoy, secciones: caps.map((c) => ({ id: c.id, titulo: c.titulo, resumen: c.resumen || "" })), hecho: ahora.toISOString(), pedido: env.PERIODICO_PEDIDO || "", version: VERSION, avisos, fuentesFallaron };
  nuevoEstado.ultima = hoy;
  nuevoEstado.numero = numero;
  if (programada) { nuevoEstado.programada = hoy; nuevoEstado.programadaHecha = ahora.toISOString(); }
  nuevoEstado.hoyAgregado = { fecha: hoy, ...deHoy };
  // Si se rehízo, los papers de la edición anterior de hoy siguen contando (por si subrayaste alguno en ella).
  const antes = rehecha ? guardado.ediciones?.[hoy]?.papers || [] : [];
  meta.papers = [...meta.papers, ...antes.filter((p) => !meta.papers.some((n) => n.id === p.id))];
  nuevoEstado.ediciones = Object.fromEntries(Object.entries({ ...(estado.ediciones || {}), [hoy]: meta }).sort(([a], [b]) => b.localeCompare(a)).slice(0, 21));
  const indiceJson = { ediciones: [hoyJson, ...((await rama.leerJSON("indice.json"))?.ediciones || []).filter((e) => e.fecha !== hoy && anteriores.some((a) => a.path.endsWith(e.nombre)))] };
  const json = (o) => new TextEncoder().encode(JSON.stringify(o, null, 1));
  await rama.publicar([
    { path: "hoy.epub", bytes: epub },
    { path: "hoy.json", bytes: json(hoyJson) },
    { path: "hoy.html", bytes: new TextEncoder().encode(html) },
    { path: `ediciones/${nombre}`, bytes: epub },
    ...anteriores.map((a) => ({ path: a.path, sha: a.sha })),
    { path: "indice.json", bytes: json(indiceJson) },
    { path: "estado.json", bytes: json(nuevoEstado) },
  ], `Edición del ${hoy}`);

  log(`Edición N.º ${numero} lista: ${caps.length} secciones · ${meta.conteos.papers || 0} papers · ${listas.length} imágenes · ${Math.round(epub.length / 1024)} KB${alPaideia.length ? ` · ${alPaideia.length} a Paideia` : ""}${avisos.length ? ` · ${avisos.length} avisos` : ""}.`);
  if (!rehecha) {
    const ok = await avisar(cfg, { titulo: `${cfg.titulo} del ${fechaLarga(hoy, { conAnio: false })}`, mensaje: caps.map((c) => c.titulo).filter((t) => t !== "Respuestas").join(" · ") || "Lista para leer.", url: env.PERIODICO_URL || `https://${owner.toLowerCase()}.github.io/periodico-app/` }, fetchFn);
    if (cfg.ntfyTema && !ok) log("::warning::ntfy no recibió el aviso.");
  }
  return { hecho: true, numero, secciones: caps.map((c) => c.id), bytes: epub.length, avisos, epub, html };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  ejecutar().then(
    () => process.exit(0),
    (e) => {
      const pistas = { BAD_TOKEN: "El token (PERIODICO_TOKEN) no es válido o venció.", FORBIDDEN: "El token no tiene permiso de escritura sobre periodico-datos." };
      console.log(`::error::${pistas[e.code] || `Falló la edición (${e.code || e.message || "error"}).`}`);
      process.exit(1);
    }
  );
}
