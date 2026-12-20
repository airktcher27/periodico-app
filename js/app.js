// Periódico · la página: ver y leer la edición de hoy, elegir qué trae cada sección, los blogs que
// sigues, las ediciones guardadas y el plugin para KOReader. Los ajustes van cifrados a periodico-datos;
// lo que arma el generador (GitHub Actions) se lee de la rama "ediciones" del mismo repo.
import { crearDocumento, ESTADOS } from "./comun/documento.js";
import { aRegistros, desdeRegistros } from "./registros.js";
import { VERSION, $, $$, nuevoId, clonar, escapar, preferencia, guardarPreferencia, temaAleatorio, hoyISO, fechaLarga, hace, tamano } from "./nucleo.js";

// Estilos del sistema de diseño "Apps de Mateo" (los colores están en css/temas.css).
const ESTILOS = [
  { id: "sereno", nombre: "Sereno", muestra: ["#f2ede3", "#33452f", "#dce3d0", "#fbf8f2"],
    letra: "Fraunces, Georgia, serif", peso: 400,
    fuentes: "family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Manrope:wght@400;500;600;700" },
  { id: "daylight", nombre: "Daylight", muestra: ["#f7f5f0", "#7c84d6", "#f7de7e", "#1d2252"],
    letra: "Outfit, system-ui, sans-serif", peso: 500,
    fuentes: "family=Outfit:wght@300;400;500;600" },
  { id: "panel", nombre: "Panel", muestra: ["#161714", "#ee6b2f", "#d6d9c2", "#2e2f29"],
    letra: "'Space Grotesk', system-ui, sans-serif", peso: 600,
    fuentes: "family=Space+Grotesk:wght@400;500;600;700&family=DotGothic16" },
  { id: "gatitos", nombre: "Gatitos", muestra: ["#fbf7f0", "#1e1b33", "#f9c393", "#ffffff"],
    letra: "Fredoka, Nunito, sans-serif", peso: 600,
    fuentes: "family=Fredoka:wght@400;500;600;700&family=Nunito:wght@400;600;700;800" },
  { id: "tinta", nombre: "Tinta", muestra: ["#ffffff", "#111111", "#e4e3de", "#111111"],
    letra: "Montserrat, Nunito, sans-serif", peso: 800,
    fuentes: "family=Montserrat:wght@500;600;700;800&family=Nunito:wght@400;600;700;800" },
  // Sobrio (base común diseno-apps): fuentes: null → la letra viene en css/fuentes-sobrio.css.
  ...(window.Apariencia ? [window.Apariencia.ESTILO_SOBRIO] : []),
];
function estiloCompartido() {
  try { const e = localStorage.getItem("apps:estilo"); if (ESTILOS.some((x) => x.id === e)) return e; } catch {}
  return "sereno";
}

// Los mismos valores por defecto que usa el generador (generador/generar.mjs).
const AJUSTES = () => ({
  titulo: "El Periódico",
  ciudad: { nombre: "Bogotá", lat: 4.61, lon: -74.08 },
  secciones: { agenda: true, semana: true, colombia: true, mundo: true, finanzas: true, finance: true, normas: true, papers: true, subrayado: true, portugues: true, seguir: true, repaso: true },
  noticiasCuantas: 2,
  finanzasCuantas: 2, normasMax: 4,
  papersMax: 5, papersDias: 4,
  subrayadoColores: ["purple", "red"], subrayadoCuantos: 1,
  ptCategorias: ["saude", "educacao", "geral", "internacional", "meio-ambiente"], ptUmbral: 2500,
  ptTemas: ["noticias", "games", "anime"], ptArticulos: 2,
  repasoMax: 5, palabrasMax: 6,
  seguirMax: 10,
  guardar: 14,
  ntfyServidor: "https://ntfy.sh", ntfyTema: "", ntfyToken: "",
  repoApp: "periodico-app",
});
const datosIniciales = () => ({ ajustes: AJUSTES(), fuentes: [] });

function normalizarDatos(d) {
  if (!d || typeof d !== "object") return datosIniciales();
  const a = AJUSTES();
  d.ajustes = { ...a, ...(d.ajustes || {}) };
  d.ajustes.secciones = { ...a.secciones, ...(d.ajustes.secciones || {}) };
  d.ajustes.ciudad = { ...a.ciudad, ...(d.ajustes.ciudad || {}) };
  for (const k of ["subrayadoColores", "ptCategorias", "ptTemas"]) if (!Array.isArray(d.ajustes[k])) d.ajustes[k] = a[k];
  // 0.4.0: «Finanças» entra a «Leer en portugués» una sola vez (el generador hace lo mismo mientras no esté la marca).
  if (!d.ajustes.ptFinanzas) {
    if (!d.ajustes.ptTemas.includes("financas")) d.ajustes.ptTemas = [...d.ajustes.ptTemas, "financas"];
    d.ajustes.ptFinanzas = true;
  }
  d.fuentes = Array.isArray(d.fuentes) ? d.fuentes.filter((f) => f && f.id && f.url) : [];
  for (const f of d.fuentes) { f.nombre ||= dominio(f.url); f.completo = f.completo !== false; f.pausada = !!f.pausada; }
  return d;
}

const dominio = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

// ---------- lo que se puede elegir ----------
const COLORES = {
  purple: ["Idea central", "#9b6bd6"], yellow: ["Definición", "#e5c143"], red: ["Clave para el parcial", "#d9534f"],
  cyan: ["Ejemplo", "#3fb4c4"], gray: ["Extra", "#9a9a9a"],
};
const CATEGORIAS = {
  saude: "Saúde", educacao: "Educação", geral: "Geral", internacional: "Internacional", "meio-ambiente": "Meio ambiente",
  economia: "Economia", politica: "Política", "direitos-humanos": "Direitos humanos", justica: "Justiça", esportes: "Esportes",
  cultura: "Cultura",
};
const TEMAS_PT = { noticias: "Noticias (Agência Brasil)", games: "Games", anime: "Anime", financas: "Finanças" };
const SECCIONES = [
  { id: "agenda", nombre: "Agenda", app: ["semestre", "notas"],
    texto: "Las clases del día, las entregas y parciales que vienen (Semestre) y tus recordatorios (Notas)." },
  { id: "semana", nombre: "La semana", app: ["biblioteca", "paideia"],
    texto: "Solo los domingos: lo que leíste y estudiaste en la semana, y lo que viene." },
  { id: "colombia", nombre: "Colombia",
    texto: "Las noticias de Colombia que más medios están cubriendo desde ayer (El Tiempo, Semana, El Colombiano, Infobae, Caracol Radio, La Silla Vacía y Google Noticias). Sin loterías, deportes ni farándula.",
    controles: [{ tipo: "numero", clave: "noticiasCuantas", etiqueta: "Noticias en cada sección", min: 1, max: 5 }] },
  { id: "mundo", nombre: "El mundo",
    texto: "Lo mismo con el mundo: lo que más cubren BBC Mundo, El País, DW, France 24, RFI, El Mundo, Infobae, El Tiempo y Google Noticias." },
  { id: "finanzas", nombre: "Finanzas",
    texto: "Las noticias de economía y finanzas que más medios están cubriendo desde ayer: Valora Analitik, La República, Portafolio, El Tiempo, Semana, Infobae, El Colombiano, Bloomberg Línea, El País y Google Noticias. Sin el precio del dólar del día.",
    controles: [{ tipo: "numero", clave: "finanzasCuantas", etiqueta: "Noticias en cada sección de finanzas", min: 1, max: 5 }] },
  { id: "finance", nombre: "Finanzas en inglés",
    texto: "Lo mismo, en inglés: CNBC, MarketWatch, BBC, NPR, The New York Times, CBS News y Google News (que suma Reuters, Financial Times, Fortune y otros). Sin transmisiones en vivo ni listas de ofertas." },
  { id: "normas", nombre: "Normas financieras",
    texto: "Decretos, circulares, resoluciones, leyes y proyectos sobre bancos, crédito, impuestos, pensiones e inversión en Colombia (Superfinanciera, URF, Banco de la República, MinHacienda, DIAN y el Congreso), tal como los cuentan Valora Analitik, La República, Portafolio, El Tiempo, Infobae y Ámbito Jurídico. Si un día no hay nada nuevo, no sale.",
    controles: [{ tipo: "numero", clave: "normasMax", etiqueta: "Hasta", min: 1, max: 8, unidad: "normas" }] },
  { id: "papers", nombre: "Papers nuevos", app: ["paideia"],
    texto: "Lo nuevo de las revistas y autores que sigues en Paideia, con el resumen completo. Si subrayas uno en el lector, llega a la bandeja de Paideia.",
    controles: [
      { tipo: "numero", clave: "papersMax", etiqueta: "Cuántos", min: 1, max: 10 },
      { tipo: "numero", clave: "papersDias", etiqueta: "Publicados en los últimos", min: 2, max: 14, unidad: "días" },
    ] },
  { id: "subrayado", nombre: "Un subrayado tuyo", app: ["biblioteca"],
    texto: "Uno de tus subrayados de Biblioteca, con el libro y el capítulo, para volver a pensarlo. No se repite hasta que salgan todos.",
    controles: [
      { tipo: "colores", clave: "subrayadoColores", etiqueta: "De estos colores" },
      { tipo: "numero", clave: "subrayadoCuantos", etiqueta: "Cuántos", min: 1, max: 3 },
    ] },
  { id: "portugues", nombre: "Leer en portugués",
    texto: "Artículos recientes en portugués de Brasil: noticias de Agência Brasil, games (MeuPlayStation, GameHall, GameBlast, Nintendo Blast), anime (JBox, Anime United, IntoxiAnime, AnimeNew) y finanças (Agência Brasil, InfoMoney, Money Times, Seu Dinheiro, E-Investidor, Suno). Los temas se turnan cada día. Las palabras poco comunes llevan su traducción en una nota: tócala en el lector para verla.",
    controles: [
      { tipo: "chips", clave: "ptTemas", etiqueta: "Qué leer", opciones: TEMAS_PT },
      { tipo: "numero", clave: "ptArticulos", etiqueta: "Artículos al día", min: 1, max: 3 },
      { tipo: "chips", clave: "ptCategorias", etiqueta: "Temas de las noticias", opciones: CATEGORIAS },
      { tipo: "segmento", clave: "ptUmbral", etiqueta: "Notas con traducción", opciones: [[1500, "Muchas"], [2500, "Normales"], [5000, "Pocas"]] },
    ] },
  { id: "seguir", nombre: "Lo que sigues",
    texto: "Lo nuevo de los blogs y revistas que sigues, sin repetir lo que ya salió.",
    controles: [{ tipo: "numero", clave: "seguirMax", etiqueta: "Hasta", min: 3, max: 25, unidad: "entradas" }], fuentes: true },
  { id: "repaso", nombre: "Repaso", app: ["paideia"],
    texto: "Las preguntas de Paideia que te tocan hoy y las palabras que buscaste en el lector, con las respuestas al final.",
    controles: [
      { tipo: "numero", clave: "repasoMax", etiqueta: "Preguntas", min: 0, max: 15 },
      { tipo: "numero", clave: "palabrasMax", etiqueta: "Palabras", min: 0, max: 15 },
    ] },
];
const SECRETO = { semestre: "SEMESTRE_CLAVE", notas: "NOTAS_CLAVE", biblioteca: "BIBLIOTECA_CLAVE", paideia: "PAIDEIA_CLAVE", viaje: "VIAJE_CLAVE", inicio: "INICIO_CLAVE" };
const NOMBRE_APP = { semestre: "Semestre", notas: "Notas", biblioteca: "Biblioteca", paideia: "Paideia", viaje: "Viaje", inicio: "Inicio" };

// ---------- documento sincronizado ----------
let listo = false;
let datos = datosIniciales();
const sync = await crearDocumento({
  app: "periodico",
  version: VERSION,
  inicial: datosIniciales,
  aRegistros,
  desdeRegistros,
  pedirContrasena,
  alCambiar: ({ estado: e, mensaje, datosCambiaron }) => {
    if (!listo) return;
    if (datosCambiaron) {
      datos = normalizarDatos(clonar(sync.datos));
      aplicarApariencia();
      pintar();
    }
    pintarEstadoSync(e, mensaje);
  },
});
datos = normalizarDatos(clonar(sync.datos));

let temporizadorGuardar;
function guardar({ ya = false } = {}) {
  clearTimeout(temporizadorGuardar);
  const hacer = () => sync.guardar(clonar(datos));
  if (ya) hacer(); else temporizadorGuardar = setTimeout(hacer, 500);
}

// ---------- apariencia ----------
const K_TEMA = "periodico:tema";
const TEMAS = ["auto", "claro", "oscuro", "negro"];
function temaDispositivo() {
  try { const t = localStorage.getItem(K_TEMA); if (TEMAS.includes(t)) return t; } catch {}
  return "auto";
}
function aplicarApariencia() {
  if (!ESTILOS.some((x) => x.id === datos.ajustes.estilo)) datos.ajustes.estilo = estiloCompartido();
  const estilo = ESTILOS.find((x) => x.id === datos.ajustes.estilo);
  const tema = temaDispositivo();
  const modo = tema !== "auto" ? tema : matchMedia("(prefers-color-scheme: light)").matches ? "claro" : "oscuro";
  const raiz = document.documentElement;
  raiz.dataset.estilo = estilo.id;
  raiz.dataset.modo = modo;
  raiz.dataset.tema = modo === "claro" ? "claro" : "oscuro";
  const enlace = $("#fuentes-estilo");
  if (enlace && estilo.fuentes) {
    const href = `https://fonts.googleapis.com/css2?${estilo.fuentes}&display=swap`;
    if (enlace.href !== href) enlace.href = href;
  } else if (enlace) enlace.removeAttribute("href");
  const fondo = getComputedStyle(raiz).getPropertyValue("--bg").trim() || "#1a1d18";
  $('meta[name="theme-color"]').setAttribute("content", fondo);
  try {
    localStorage.setItem("periodico:apariencia", JSON.stringify({ tema, estilo: estilo.id, fondo }));
    localStorage.setItem("apps:estilo", estilo.id);
  } catch {}
}
matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => aplicarApariencia());
// Otro tono de Sobrio (aquí o en otra app): el color de la barra del celular sigue al fondo nuevo.
document.addEventListener("apariencia:cambio", () => { if (listo) aplicarApariencia(); });

// ---------- movimiento (base común: js/movimiento.js) ----------
// Al abrir la página, las tarjetas entran escalonadas (efecto 1); después, las de listas largas
// aparecen al llegar a ellas (S1). Lo que se repinta ya a la vista no se vuelve a animar.
const INICIO = performance.now();
function claseEntrada(i) {
  if (i < 6) return performance.now() - INICIO < 1500 ? ` mv-entra" style="--i:${i + 2}` : "";
  return " mv-aparece";
}

// ---------- GitHub: lo que arma el generador ----------
function configGithub() {
  try {
    const c = JSON.parse(localStorage.getItem("periodico:sync"));
    return c && c.owner && c.token ? c : null;
  } catch {
    return null;
  }
}
const repoApp = () => (datos.ajustes.repoApp || "periodico-app").trim();
const cabeceras = (token, extra = {}) => ({
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  ...extra,
});
const urlContenido = (c, ruta, rama) =>
  `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${ruta.split("/").map(encodeURIComponent).join("/")}?ref=${rama}&t=${Date.now()}`;

// Lee un archivo del repo de datos. tipo: "json" | "texto" | "blob". Devuelve null si no existe.
async function leerDatos(ruta, { rama = "ediciones", tipo = "json" } = {}) {
  const c = configGithub();
  if (!c) return null;
  const r = await fetch(urlContenido(c, ruta, rama), { headers: cabeceras(c.token, { Accept: "application/vnd.github.raw" }), cache: "no-store" });
  if (r.status === 404) return null;
  if (r.status === 401 || r.status === 403) throw new Error("El token no puede leer periodico-datos.");
  if (!r.ok) throw new Error(`GitHub respondió ${r.status}.`);
  return tipo === "json" ? r.json() : tipo === "blob" ? r.blob() : r.text();
}

let edicion = { cargado: false }; // { hoy, indice, error }
let rondas = { cargado: false };
let lector = { cargado: false };

async function cargarEdicion() {
  if (!configGithub()) { edicion = { cargado: true, sinConexion: true }; pintarHoy(); pintarEdiciones(); return; }
  try {
    const [hoy, indice] = await Promise.all([leerDatos("hoy.json"), leerDatos("indice.json")]);
    edicion = { cargado: true, hoy, indice: indice?.ediciones || (hoy ? [hoy] : []) };
  } catch (e) {
    edicion = { cargado: true, error: e.message || String(e) };
  }
  if (pedido && edicion.hoy?.pedido === pedido.id) terminarPedido(true);
  pintarHoy();
  pintarEdiciones();
  pintarFuentes();
}

async function consultarRondas() {
  const c = configGithub();
  if (!c) { rondas = { cargado: true }; pintarHoy(); return; }
  const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(repoApp())}/actions/workflows/periodico.yml/runs?per_page=6`;
  try {
    let r = await fetch(url, { headers: cabeceras(c.token), cache: "no-store" });
    if (r.status === 401 || r.status === 403) r = await fetch(url, { headers: cabeceras(null), cache: "no-store" });
    if (!r.ok) { rondas = { cargado: true, fallo: r.status !== 404, noEncontrado: r.status === 404 }; }
    else {
      const lista = (await r.json()).workflow_runs || [];
      const ultima = lista[0];
      rondas = {
        cargado: true,
        ultima: ultima && { estado: ultima.status, resultado: ultima.conclusion, t: Date.parse(ultima.updated_at || ultima.created_at), url: ultima.html_url },
        enCurso: lista.some((x) => x.status !== "completed"),
      };
    }
  } catch {
    rondas = { cargado: true, fallo: true };
  }
  pintarHoy();
  if ($("#dialogo-ajustes").open) pintarAjustesGenerador();
}

async function cargarLector() {
  if (!configGithub()) { lector = { cargado: true }; pintarLector(); return; }
  try {
    lector = { cargado: true, datos: await leerDatos("lector.json", { rama: "main" }) };
  } catch (e) {
    lector = { cargado: true, error: e.message || String(e) };
  }
  pintarLector();
}

// "Hacer la de hoy": pide una ronda al generador y espera a que hoy.json traiga el mismo pedido.
let pedido = null; // { id, desde }
async function hacerHoy() {
  const c = configGithub();
  if (!c) { abrirConectar(); return; }
  if (pedido) return;
  pedido = { id: nuevoId(), desde: Date.now() };
  pintarHoy();
  try {
    await sync.sincronizar({ interactivo: true }); // primero suben los ajustes que acabas de cambiar
    const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(repoApp())}/actions/workflows/periodico.yml/dispatches`, {
      method: "POST",
      headers: cabeceras(c.token, { "Content-Type": "application/json" }),
      body: JSON.stringify({ ref: "main", inputs: { forzar: true, pedido: pedido.id } }),
    });
    if (r.status !== 204) {
      terminarPedido(false);
      mostrarToast(r.status === 403 || r.status === 404
        ? "No pude pedirla: al token le falta «Actions: Read and write» sobre periodico-app, o el generador aún no está en GitHub."
        : `GitHub no aceptó el pedido (${r.status}).`, { largo: true });
      return;
    }
    mostrarToast("Armando la edición… tarda unos minutos");
    setTimeout(seguirPedido, 30000);
  } catch {
    terminarPedido(false);
    mostrarToast("No pude conectar con GitHub.");
  }
}
async function seguirPedido() {
  if (!pedido) return;
  await Promise.all([cargarEdicion(), consultarRondas()]);
  if (!pedido) return;
  const minutos = (Date.now() - pedido.desde) / 60000;
  if (rondas.ultima?.estado === "completed" && rondas.ultima.resultado === "failure" && rondas.ultima.t > pedido.desde) {
    terminarPedido(false);
    mostrarToast("La ronda falló. Mira el detalle en GitHub (en Ajustes).", { largo: true });
    return;
  }
  if (minutos > 15) { terminarPedido(false); mostrarToast("Está tardando más de lo normal; vuelve a mirar en un rato.", { largo: true }); return; }
  setTimeout(seguirPedido, 20000);
}
function terminarPedido(ok) {
  if (!pedido) return;
  pedido = null;
  if (ok) mostrarToast("Lista la edición de hoy");
  pintarHoy();
}

async function bajarEpub(ruta, nombre) {
  try {
    mostrarToast("Bajando…");
    const blob = await leerDatos(ruta, { tipo: "blob" });
    if (!blob) { mostrarToast("Ya no está en GitHub."); return; }
    const url = URL.createObjectURL(new Blob([blob], { type: "application/epub+zip" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (e) {
    mostrarToast(e.message || "No pude bajarla.");
  }
}

async function leerAqui() {
  const h = edicion.hoy;
  if (!h) return;
  try {
    const html = await leerDatos("hoy.html", { tipo: "texto" });
    if (!html) { mostrarToast("Esta edición no tiene versión para leer aquí."); return; }
    const css = getComputedStyle(document.documentElement);
    const v = (n) => css.getPropertyValue(n).trim();
    const estilo = `<style>
      html{background:${v("--bg")};color:${v("--ink")};}
      body{font-family:Georgia,"Times New Roman",serif;font-size:18px;line-height:1.55;max-width:38em;margin:0 auto;padding:18px 18px 60px;}
      a{color:${v("--accent")};} h1,h2,h3{font-family:${v("--font-display") || "Georgia, serif"};line-height:1.2;}
      .antetitulo,.dato,.nota{color:${v("--muted")};font-size:.85em;} hr,section{border-color:${v("--line")};}
      img{max-width:100%;height:auto;} aside{font-size:.9em;color:${v("--muted")};}
    </style><base target="_blank">`;
    const doc = html.includes("</head>") ? html.replace("</head>", `${estilo}</head>`) : estilo + html;
    $("#lectura-titulo").textContent = h.titulo || `N.º ${h.numero}`;
    $("#lectura").srcdoc = doc;
    $("#dialogo-leer").showModal();
  } catch (e) {
    mostrarToast(e.message || "No pude abrirla.");
  }
}

// ---------- pintar ----------
function pintar() {
  pintarHoy();
  pintarSecciones();
  pintarFuentes();
  pintarEdiciones();
  pintarLector();
  pintarVista();
}

let vista = preferencia("vista", "secciones");
function pintarVista() {
  for (const b of $$("#pestanas [data-vista]")) b.setAttribute("aria-pressed", String(b.dataset.vista === vista));
  for (const v of VISTAS) $(`#vista-${v}`).classList.toggle("oculto", v !== vista);
}
const VISTAS = ["secciones", "fuentes", "ediciones", "lector"];
$("#pestanas").addEventListener("click", (e) => {
  const b = e.target.closest("[data-vista]");
  if (!b) return;
  const antes = VISTAS.indexOf(vista);
  vista = b.dataset.vista;
  guardarPreferencia("vista", vista);
  const ahora = VISTAS.indexOf(vista);
  // Cambio de pestaña con un deslizamiento (efecto 4).
  if (window.Movimiento && ahora !== antes) Movimiento.transicion(() => pintarVista(), { direccion: ahora < antes ? "atras" : "adelante" });
  else pintarVista();
});

const plural = (n, uno, varios = uno + "s") => `${n} ${n === 1 ? uno : varios}`;

function pintarHoy() {
  const caja = $("#hoy");
  caja.classList.add("edicion-hoy", "tarjeta-destacada");
  if (!configGithub()) {
    caja.innerHTML = `<p class="antetitulo">${escapar(datos.ajustes.titulo)}</p>
      <h2 class="edicion-titulo">${escapar(capital(fechaLarga(hoyISO())))}</h2>
      <p class="edicion-estado">Cada mañana a las 5:17 se arma tu edición y llega sola a tu lector. Conecta tu repo privado <b>periodico-datos</b> para verla y ajustarla aquí.</p>
      <div class="botones-fila"><button class="boton mv-presiona primario" data-accion-app="conectar">Conectar</button></div>`;
    return;
  }
  if (!edicion.cargado) { caja.innerHTML = `<p class="antetitulo">Edición de hoy</p><p class="edicion-estado">Buscando…</p>`; return; }
  if (edicion.error) {
    caja.innerHTML = `<p class="antetitulo">Edición de hoy</p><p class="edicion-estado texto-alerta">${escapar(edicion.error)}</p>
      <div class="botones-fila"><button class="boton mv-presiona" data-accion-app="recargar">Reintentar</button></div>`;
    return;
  }
  const h = edicion.hoy;
  const esDeHoy = h?.fecha === hoyISO();
  const trabajando = !!pedido || rondas.enCurso;
  const fallo = rondas.ultima?.estado === "completed" && rondas.ultima.resultado === "failure" && (!h || rondas.ultima.t > Date.parse(h.hecho || 0));
  let estado;
  if (trabajando) estado = `<span class="revisor-punto en-linea" data-tono="trabajando"></span> Armando la edición… tarda unos minutos.`;
  else if (fallo) estado = `<span class="revisor-punto en-linea" data-tono="alerta"></span> La última ronda falló${rondas.ultima.url ? ` · <a href="${escapar(rondas.ultima.url)}" target="_blank" rel="noopener">ver en GitHub</a>` : ""}.`;
  else if (esDeHoy) estado = `<span class="revisor-punto en-linea" data-tono="bien"></span> Lista ${escapar(hace(Date.parse(h.hecho)))} · ${escapar(tamano(h.bytes || 0))}. Tu lector la baja solo cuando tenga wifi.`;
  if (!trabajando && !fallo && esDeHoy && h.horarioPendiente && horaBogota() < 7) estado += " La hiciste a mano: a las 5:17 se vuelve a armar con lo más nuevo, y tu lector baja esa.";
  else if (h) estado = `La de hoy todavía no está: sale a las 5:17 (a veces GitHub la demora). La última es del ${escapar(fechaLarga(h.fecha))}.`;
  else estado = "Todavía no hay ninguna edición. Toca «Hacer la de hoy» cuando hayas puesto los secretos del repo (mira Ajustes).";
  const secciones = h?.secciones?.length
    ? `<ul class="secciones-hoy">${h.secciones.filter((s) => s.id !== "portada" && s.id !== "respuestas").map((s) => `<li><b>${escapar(s.titulo)}</b>${s.resumen ? `<span>${escapar(s.resumen)}</span>` : ""}</li>`).join("")}</ul>`
    : "";
  const avisos = [...(h?.avisos || []), ...(h?.fuentesFallaron?.length ? [`No respondieron: ${h.fuentesFallaron.join(", ")}.`] : [])];
  caja.innerHTML = `<p class="antetitulo">${escapar(esDeHoy ? "Edición de hoy" : "Última edición")}${h ? ` · N.º ${escapar(h.numero)}` : ""}</p>
    <h2 class="edicion-titulo">${escapar(capital(fechaLarga(h?.fecha || hoyISO())))}</h2>
    <p class="edicion-estado">${estado}</p>
    ${secciones}
    ${avisos.length ? `<div class="avisos-edicion">${avisos.map((a) => `<p>${escapar(a)}</p>`).join("")}</div>` : ""}
    <div class="botones-fila">
      ${h ? `<button class="boton mv-presiona primario" data-accion-app="leer">Leer aquí</button>
      <button class="boton mv-presiona" data-accion-app="bajar-hoy">Bajar el EPUB</button>` : ""}
      <button class="boton mv-presiona" data-accion-app="hacer-hoy" ${trabajando ? "disabled" : ""}>${esDeHoy ? "Rehacer la de hoy" : "Hacer la de hoy"}</button>
    </div>`;
}
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const horaBogota = () => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", hour: "numeric", hourCycle: "h23" }).format(new Date()));

// --- secciones ---
function controlHTML(c) {
  const a = datos.ajustes;
  if (c.tipo === "numero") {
    const v = Number(a[c.clave]);
    return `<div class="control"><span>${escapar(c.etiqueta)}</span>
      <div class="numero" data-clave="${c.clave}" data-min="${c.min}" data-max="${c.max}">
        <button type="button" data-paso="-1" aria-label="Menos" ${v <= c.min ? "disabled" : ""}>−</button>
        <output>${v}${c.unidad ? `<small>${escapar(c.unidad)}</small>` : ""}</output>
        <button type="button" data-paso="1" aria-label="Más" ${v >= c.max ? "disabled" : ""}>+</button>
      </div></div>`;
  }
  if (c.tipo === "chips" || c.tipo === "colores") {
    const opciones = c.tipo === "colores" ? Object.fromEntries(Object.entries(COLORES).map(([k, [n]]) => [k, n])) : c.opciones;
    const elegidos = new Set(a[c.clave]);
    return `<div class="control ancho"><span>${escapar(c.etiqueta)}</span><div class="chips" data-lista="${c.clave}">
      ${Object.entries(opciones).map(([k, n]) => `<button type="button" class="chip" data-valor="${k}" aria-pressed="${elegidos.has(k)}">${c.tipo === "colores" ? `<i class="punto-color" style="background:${COLORES[k][1]}"></i>` : ""}${escapar(n)}</button>`).join("")}
    </div></div>`;
  }
  if (c.tipo === "segmento") {
    return `<div class="control"><span>${escapar(c.etiqueta)}</span><div class="segmentado" data-segmento="${c.clave}">
      ${c.opciones.map(([v, n]) => `<button type="button" data-valor="${v}" aria-pressed="${Number(a[c.clave]) === v}">${escapar(n)}</button>`).join("")}
    </div></div>`;
  }
  return "";
}

function pintarSecciones() {
  const a = datos.ajustes;
  $("#general").className = "tarjeta tarjeta-general";
  $("#general").innerHTML = `
    <div class="fila-campos">
      <label class="campo"><span>Nombre del periódico</span><input type="text" id="campo-titulo" maxlength="40" value="${escapar(a.titulo)}" autocomplete="off"></label>
      <div class="campo"><span>Ciudad del clima</span>
        <span class="con-boton"><input type="text" id="campo-ciudad" value="${escapar(a.ciudad.nombre)}" autocomplete="off"><button type="button" class="boton mv-presiona" id="boton-buscar-ciudad">Buscar</button></span>
        <div class="resultados-ciudad" id="resultados-ciudad"></div></div>
    </div>
    <div class="ts-controles" style="margin-top:0">${controlHTML({ tipo: "numero", clave: "guardar", etiqueta: "Ediciones que se guardan en GitHub", min: 3, max: 30 })}</div>`;
  $("#lista-secciones").innerHTML = SECCIONES.map((s, i) => {
    const on = a.secciones[s.id] !== false;
    const fuentes = s.fuentes ? (datos.fuentes.filter((f) => !f.pausada).length
      ? `<p class="ts-texto">Sigues ${plural(datos.fuentes.filter((f) => !f.pausada).length, "fuente")}. <button type="button" class="enlace" data-ir="fuentes">Ver y agregar</button></p>`
      : `<p class="ts-falta">Todavía no sigues ningún blog ni revista. <button type="button" class="enlace" data-ir="fuentes">Agregar uno</button></p>`) : "";
    return `<article class="tarjeta tarjeta-seccion${claseEntrada(i)}" data-seccion="${s.id}" data-apagada="${!on}">
      <div class="ts-cabeza"><span class="ts-nombre">${escapar(s.nombre)}</span>
        <label class="interruptor" title="${on ? "Sale" : "No sale"}"><input type="checkbox" data-encender="${s.id}" ${on ? "checked" : ""} aria-label="${escapar(s.nombre)}"><span></span></label></div>
      <p class="ts-texto">${escapar(s.texto)}</p>
      ${s.app ? `<p class="ts-texto sutil">Necesita ${s.app.map((x) => `<code>${SECRETO[x]}</code>`).join(" y ")} en los secretos del repo.</p>` : ""}
      ${fuentes}
      ${s.controles?.length ? `<div class="ts-controles">${s.controles.map(controlHTML).join("")}</div>` : ""}
    </article>`;
  }).join("");
}

document.addEventListener("click", (e) => {
  const paso = e.target.closest(".numero [data-paso]");
  if (paso) {
    const n = paso.closest(".numero");
    const clave = n.dataset.clave;
    const v = Math.min(Number(n.dataset.max), Math.max(Number(n.dataset.min), Number(datos.ajustes[clave]) + Number(paso.dataset.paso)));
    datos.ajustes[clave] = v;
    const c = [...SECCIONES.flatMap((s) => s.controles || []), { tipo: "numero", clave: "guardar", etiqueta: "Ediciones que se guardan en GitHub", min: 3, max: 30 }].find((x) => x.clave === clave);
    n.parentElement.outerHTML = controlHTML(c);
    guardar();
    return;
  }
  const chip = e.target.closest("[data-lista] .chip");
  if (chip) {
    const clave = chip.parentElement.dataset.lista;
    const lista = new Set(datos.ajustes[clave]);
    if (lista.has(chip.dataset.valor)) {
      if (lista.size === 1) { mostrarToast("Deja al menos uno."); return; }
      lista.delete(chip.dataset.valor);
    } else lista.add(chip.dataset.valor);
    datos.ajustes[clave] = [...lista];
    chip.setAttribute("aria-pressed", String(lista.has(chip.dataset.valor)));
    guardar();
    return;
  }
  const seg = e.target.closest("[data-segmento] [data-valor]");
  if (seg) {
    datos.ajustes[seg.parentElement.dataset.segmento] = Number(seg.dataset.valor);
    for (const b of seg.parentElement.children) b.setAttribute("aria-pressed", String(b === seg));
    guardar();
    return;
  }
  const ir = e.target.closest("[data-ir]");
  if (ir) { vista = ir.dataset.ir; guardarPreferencia("vista", vista); pintarVista(); scrollTo({ top: 0, behavior: "smooth" }); }
});

document.addEventListener("change", (e) => {
  const sw = e.target.closest("[data-encender]");
  if (!sw) return;
  datos.ajustes.secciones[sw.dataset.encender] = sw.checked;
  const t = sw.closest(".tarjeta-seccion");
  t.dataset.apagada = String(!sw.checked);
  sw.parentElement.title = sw.checked ? "Sale" : "No sale";
  guardar();
});

document.addEventListener("input", (e) => {
  if (e.target.id === "campo-titulo") { datos.ajustes.titulo = e.target.value.trim() || "El Periódico"; guardar(); }
});

// Ciudad: busca con el geocodificador de Open-Meteo (el mismo servicio del clima).
async function buscarCiudad() {
  const q = $("#campo-ciudad").value.trim();
  const caja = $("#resultados-ciudad");
  if (q.length < 2) return;
  caja.innerHTML = `<span class="ayuda">Buscando…</span>`;
  try {
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=es&format=json`);
    const lista = (await r.json()).results || [];
    if (!lista.length) { caja.innerHTML = `<span class="ayuda">No la encontré. Prueba con otro nombre.</span>`; return; }
    caja.innerHTML = lista.map((c, i) => `<button type="button" class="chip" data-ciudad="${i}">${escapar(c.name)}<span class="sutil"> · ${escapar([c.admin1, c.country].filter(Boolean).join(", "))}</span></button>`).join("");
    caja.onclick = (ev) => {
      const b = ev.target.closest("[data-ciudad]");
      if (!b) return;
      const c = lista[Number(b.dataset.ciudad)];
      datos.ajustes.ciudad = { nombre: c.name, lat: Math.round(c.latitude * 100) / 100, lon: Math.round(c.longitude * 100) / 100 };
      $("#campo-ciudad").value = c.name;
      caja.innerHTML = "";
      guardar();
      mostrarToast(`El clima será el de ${c.name}`);
    };
  } catch {
    caja.innerHTML = `<span class="ayuda">No pude buscar ahora.</span>`;
  }
}
document.addEventListener("click", (e) => { if (e.target.id === "boton-buscar-ciudad") buscarCiudad(); });
document.addEventListener("keydown", (e) => { if (e.target.id === "campo-ciudad" && e.key === "Enter") { e.preventDefault(); buscarCiudad(); } });

// --- fuentes ---
// Periódicos y revistas con un RSS que funciona (comprobados el 12 de diciembre de 2026).
const SUGERIDOS = [
  { grupo: "Periódicos y revistas", nombre: "La Silla Vacía", url: "https://www.lasillavacia.com/feed/", completo: true, texto: "Política y poder en Colombia." },
  { grupo: "Periódicos y revistas", nombre: "Vorágine", url: "https://voragine.co/feed/", completo: true, texto: "Periodismo de investigación colombiano, textos largos." },
  { grupo: "Periódicos y revistas", nombre: "Razón Pública", url: "https://razonpublica.com/feed/", completo: true, texto: "Análisis de académicos sobre Colombia, cada semana." },
  { grupo: "Periódicos y revistas", nombre: "Semana · Opinión", url: "https://www.semana.com/arc/outboundfeeds/rss/category/opinion/?outputType=xml", completo: true, texto: "Las columnas de Semana." },
  { grupo: "Periódicos y revistas", nombre: "Cerosetenta", url: "https://cerosetenta.uniandes.edu.co/feed/", completo: false, texto: "Revista de la Universidad de los Andes: sociedad y cultura." },
  { grupo: "Periódicos y revistas", nombre: "Revista Anfibia", url: "https://www.revistaanfibia.com/feed/", completo: true, texto: "Ensayos y crónicas latinoamericanas (UNSAM, Argentina)." },
  { grupo: "Periódicos y revistas", nombre: "Letras Libres", url: "https://letraslibres.com/feed/", completo: false, texto: "Cultura, ideas y política en español." },
  { grupo: "Periódicos y revistas", nombre: "The Atlantic", url: "https://www.theatlantic.com/feed/all/", completo: true, texto: "En inglés: política, ciencia y cultura." },
  { grupo: "Periódicos y revistas", nombre: "The New York Times · Mundo", url: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml", completo: false, texto: "En inglés: la sección internacional." },
  { grupo: "Periódicos y revistas", nombre: "The New Yorker", url: "https://www.newyorker.com/feed/everything", completo: false, texto: "En inglés: reportajes, crítica y ficción." },
  { grupo: "Psicología", nombre: "PsyPost", url: "https://www.psypost.org/feed/", completo: true, texto: "En inglés: estudios nuevos de psicología contados en una nota, varios al día." },
  { grupo: "Psicología", nombre: "The Conversation · Psicología", url: "https://theconversation.com/global/topics/psychology-71/articles.atom", completo: true, texto: "En inglés: investigadores escriben sobre su propio trabajo." },
  { grupo: "Psicología", nombre: "Mad in America", url: "https://www.madinamerica.com/feed/", completo: true, texto: "En inglés: mirada crítica a la psiquiatría y los psicofármacos." },
  { grupo: "Psicología", nombre: "Colegio Colombiano de Psicólogos", url: "https://www.colpsic.org.co/feed/", completo: true, texto: "Noticias cortas del Colpsic, pocas al mes." },
  { grupo: "Psicología forense y justicia", nombre: "Behavioral Sciences & the Law", url: "https://onlinelibrary.wiley.com/feed/10990798/most-recent", completo: true, texto: "En inglés: revista de psicología y derecho, el resumen de cada artículo nuevo." },
  { grupo: "Psicología forense y justicia", nombre: "Dejusticia", url: "https://www.dejusticia.org/feed/", completo: true, texto: "Derechos, justicia y política de drogas en Colombia." },
  { grupo: "Psicología forense y justicia", nombre: "The Marshall Project", url: "https://www.themarshallproject.org/rss/recent.rss", completo: false, texto: "En inglés: periodismo sobre el sistema penal de Estados Unidos." },
  { grupo: "Psicología forense y justicia", nombre: "CrimeReads", url: "https://www.crimereads.com/feed/", completo: true, texto: "En inglés: crimen real y novela negra." },
  { grupo: "Psicoanálisis", nombre: "Topía", url: "https://www.topia.com.ar/rss.xml", completo: true, texto: "Revista argentina de psicoanálisis, sociedad y cultura; artículos largos, pocos al mes." },
  { grupo: "Datos, estadística y Python", nombre: "Experimental History", url: "https://www.experimental-history.com/feed", completo: true, texto: "En inglés: ensayos de un psicólogo sobre cómo se hace (y se deshace) la ciencia." },
  { grupo: "Datos, estadística y Python", nombre: "Statistical Modeling (Gelman)", url: "https://statmodeling.stat.columbia.edu/feed/", completo: true, texto: "En inglés: el blog de Andrew Gelman sobre estadística en ciencias sociales." },
  { grupo: "Datos, estadística y Python", nombre: "PyCoder's Weekly", url: "https://pycoders.com/feed", completo: true, texto: "En inglés: lo mejor de Python de la semana, una vez por semana." },
  { grupo: "Datos, estadística y Python", nombre: "Real Python", url: "https://realpython.com/atom.xml", completo: false, texto: "En inglés: tutoriales de Python." },
  { grupo: "Filosofía y política", nombre: "The Marginalian", url: "https://www.themarginalian.org/feed/", completo: true, texto: "En inglés: ensayos sobre libros, filosofía y arte." },
  { grupo: "Filosofía y política", nombre: "Daily Nous", url: "https://dailynous.com/feed/", completo: true, texto: "En inglés: noticias y debates del mundo de la filosofía académica." },
  { grupo: "Filosofía y política", nombre: "First Things", url: "https://www.firstthings.com/rss", completo: true, texto: "En inglés: revista conservadora de religión y vida pública." },
  { grupo: "Filosofía y política", nombre: "The American Conservative", url: "https://www.theamericanconservative.com/feed/", completo: true, texto: "En inglés: conservadurismo estadounidense, crítico de la política exterior." },
  { grupo: "Filosofía y política", nombre: "Compact", url: "https://www.compactmag.com/rss", completo: true, texto: "En inglés: revista que cruza ideas de izquierda y derecha." },
  { grupo: "Filosofía y política", nombre: "Jacobin América Latina", url: "https://jacobinlat.com/feed/", completo: false, texto: "La izquierda socialista, en español." },
  { grupo: "Cine", nombre: "RogerEbert.com", url: "https://www.rogerebert.com/feed", completo: true, texto: "En inglés: críticas y ensayos de cine." },
  { grupo: "Cine", nombre: "MUBI Notebook", url: "https://mubi.com/notebook/posts.atom", completo: true, texto: "En inglés: ensayos largos de cine de autor." },
  { grupo: "Cine", nombre: "Letterboxd Journal", url: "https://letterboxd.com/journal/rss/", completo: false, texto: "En inglés: entrevistas y listas de Letterboxd." },
  { grupo: "Juegos de PC", nombre: "PC Gamer", url: "https://www.pcgamer.com/rss/", completo: true, texto: "En inglés: noticias y análisis de juegos de PC, muchas al día." },
  { grupo: "Juegos de PC", nombre: "AnaitGames", url: "https://www.anaitgames.com/feed", completo: true, texto: "Juegos y cultura del videojuego, en español." },
  { grupo: "Juegos de PC", nombre: "Aftermath", url: "https://aftermath.site/rss", completo: true, texto: "En inglés: periodismo independiente de videojuegos." },
  { grupo: "Anime y manga", nombre: "Sakugabooru Blog", url: "https://blog.sakugabooru.com/feed/", completo: true, texto: "En inglés: ensayos largos sobre animación y animadores japoneses." },
  { grupo: "Anime y manga", nombre: "Anime News Network", url: "https://www.animenewsnetwork.com/news/rss.xml", completo: false, texto: "En inglés: noticias de anime, manga y novelas ligeras; solo titulares." },
  { grupo: "Anime y manga", nombre: "Ramen Para Dos", url: "https://ramenparados.com/feed/", completo: false, texto: "Noticias de manga y anime en español." },
  { grupo: "Producción musical", nombre: "Attack Magazine", url: "https://www.attackmagazine.com/feed/", completo: true, texto: "En inglés: técnicas de producción y música electrónica." },
  { grupo: "Producción musical", nombre: "MusicRadar", url: "https://www.musicradar.com/rss", completo: true, texto: "En inglés: producción, equipos y software." },
  { grupo: "Producción musical", nombre: "Gearnews", url: "https://www.gearnews.com/feed/", completo: true, texto: "En inglés: sintetizadores, plugins y equipos nuevos." },
  { grupo: "Producción musical", nombre: "Sound On Sound", url: "https://www.soundonsound.com/latest_news.xml", completo: false, texto: "En inglés: noticias de la revista clásica de grabación." },
  { grupo: "En portugués", nombre: "Agência Pública", url: "https://apublica.org/feed/", completo: true, texto: "Periodismo de investigación brasileño. Llega sin glosario." },
  { grupo: "En portugués", nombre: "Intercept Brasil", url: "https://www.intercept.com.br/feed/", completo: true, texto: "Investigación y política en Brasil. Llega sin glosario." },
  { grupo: "En portugués", nombre: "Revista Pesquisa FAPESP", url: "https://revistapesquisa.fapesp.br/feed/", completo: true, texto: "Ciencia brasileña bien contada. Llega sin glosario." },
  { grupo: "En portugués", nombre: "Quatro Cinco Um", url: "https://quatrocincoum.com.br/feed", completo: true, texto: "Revista de libros brasileña. Llega sin glosario." },
];

function pintarSugeridos() {
  const sigo = new Set(datos.fuentes.map((f) => dominio(f.url)));
  const libres = SUGERIDOS.filter((s) => !datos.fuentes.some((f) => f.url === s.url) && !(sigo.has(dominio(s.url)) && !/semana|nytimes|theconversation/.test(s.url)));
  const grupos = [...new Set(libres.map((s) => s.grupo))];
  $("#sugeridos").innerHTML = libres.length ? `<h2 class="subtitulo-sugeridos">Sugeridos</h2>${grupos.map((g) => `<h3 class="grupo-sugeridos">${escapar(g)}</h3>
    <div class="lista-fuentes">${libres.filter((s) => s.grupo === g).map((s) => `<div class="tarjeta tarjeta-fuente">
      <span class="tf-info"><span class="tf-nombre">${escapar(s.nombre)}</span>
        <span class="tf-meta">${escapar(s.texto)} ${s.completo ? "Texto completo." : "Solo el comienzo."}</span></span>
      <button type="button" class="boton mv-presiona" data-sugerido="${escapar(s.url)}">Seguir</button></div>`).join("")}</div>`).join("")}` : "";
}
$("#sugeridos").addEventListener("click", (e) => {
  const b = e.target.closest("[data-sugerido]");
  const s = b && SUGERIDOS.find((x) => x.url === b.dataset.sugerido);
  if (!s) return;
  datos.fuentes.push({ id: nuevoId(), url: s.url, nombre: s.nombre, completo: s.completo, pausada: false });
  guardar();
  pintarFuentes();
  mostrarToast(`Sigues ${s.nombre}.`);
});

function pintarFuentes() {
  pintarSugeridos();
  const caja = $("#lista-fuentes");
  const fallaron = new Set(edicion.hoy?.fuentesFallaron || []);
  if (!datos.fuentes.length) {
    caja.innerHTML = `<div class="vacio-grande"><p><b>Todavía no sigues nada.</b></p><p>Agrega blogs, revistas o boletines (Substack, Aeon, Psyche, el blog de tu profe…) y lo nuevo te llega cada mañana en «Lo que sigues».</p></div>`;
    return;
  }
  caja.innerHTML = datos.fuentes.map((f, i) => `<button type="button" class="tarjeta tarjeta-fuente mv-vivo${claseEntrada(i)}" data-fuente="${escapar(f.id)}" data-pausada="${f.pausada}">
    <span class="tf-info"><span class="tf-nombre">${escapar(f.nombre)}</span>
      <span class="tf-meta">${escapar(dominio(f.url))} · ${f.completo ? "texto completo" : "solo el comienzo"}${f.pausada ? " · en pausa" : ""}${fallaron.has(f.nombre) ? ` · <span class="tf-error">no respondió hoy</span>` : ""}</span></span>
    <span class="pildora">${f.pausada ? "Pausada" : "Editar"}</span></button>`).join("");
}

let editandoFuente = null;
let completoElegido = true;
function abrirFuente(id = null) {
  const f = $("#form-fuente");
  const fuente = id ? datos.fuentes.find((x) => x.id === id) : null;
  editandoFuente = fuente?.id || null;
  f.reset();
  f.url.value = fuente?.url || "";
  f.nombre.value = fuente?.nombre || "";
  completoElegido = fuente ? fuente.completo : true;
  for (const b of $("#opciones-completo").children) b.setAttribute("aria-pressed", String((b.dataset.completo === "si") === completoElegido));
  $("#titulo-fuente").textContent = fuente ? "Editar" : "Seguir un blog o revista";
  $("#boton-borrar-fuente").classList.toggle("oculto", !fuente);
  $("#boton-borrar-fuente").textContent = "Dejar de seguir";
  $("#error-fuente").textContent = "";
  let pausa = $("#boton-pausar-fuente");
  if (!pausa) {
    pausa = Object.assign(document.createElement("button"), { type: "button", className: "boton mv-presiona", id: "boton-pausar-fuente" });
    $("#boton-borrar-fuente").after(pausa);
  }
  pausa.classList.toggle("oculto", !fuente);
  pausa.textContent = fuente?.pausada ? "Reanudar" : "Pausar";
  $("#dialogo-fuente").showModal();
}
$("#boton-nueva-fuente").addEventListener("click", () => abrirFuente());
$("#lista-fuentes").addEventListener("click", (e) => { const b = e.target.closest("[data-fuente]"); if (b) abrirFuente(b.dataset.fuente); });
$("#opciones-completo").addEventListener("click", (e) => {
  const b = e.target.closest("[data-completo]");
  if (!b) return;
  completoElegido = b.dataset.completo === "si";
  for (const x of $("#opciones-completo").children) x.setAttribute("aria-pressed", String(x === b));
});
$("#form-fuente").url.addEventListener("change", (e) => {
  const f = $("#form-fuente");
  if (!f.nombre.value.trim()) f.nombre.value = dominio(normalizarUrl(e.target.value)).replace(/\.(com|org|net|co|substack\.com)$/, "");
});
const normalizarUrl = (u) => { u = u.trim(); return /^https?:\/\//i.test(u) ? u : `https://${u}`; };
$("#form-fuente").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  const url = normalizarUrl(f.url.value);
  try { new URL(url); } catch { $("#error-fuente").textContent = "Ese enlace no se ve bien."; return; }
  const repetida = datos.fuentes.find((x) => x.url === url && x.id !== editandoFuente);
  if (repetida) { $("#error-fuente").textContent = `Ya la sigues como «${repetida.nombre}».`; return; }
  const nombre = f.nombre.value.trim() || dominio(url);
  if (editandoFuente) Object.assign(datos.fuentes.find((x) => x.id === editandoFuente), { url, nombre, completo: completoElegido });
  else datos.fuentes.push({ id: nuevoId(), url, nombre, completo: completoElegido, pausada: false });
  guardar({ ya: true });
  $("#dialogo-fuente").close();
  pintarFuentes();
  pintarSecciones();
  mostrarToast(editandoFuente ? "Guardada" : `Desde mañana sigues ${nombre}`);
});
document.addEventListener("click", (e) => {
  if (e.target.id === "boton-borrar-fuente" && editandoFuente) {
    const f = datos.fuentes.find((x) => x.id === editandoFuente);
    if (!confirm(`¿Dejar de seguir ${f.nombre}?`)) return;
    datos.fuentes = datos.fuentes.filter((x) => x.id !== editandoFuente);
    guardar({ ya: true });
    $("#dialogo-fuente").close();
    pintarFuentes();
    pintarSecciones();
  }
  if (e.target.id === "boton-pausar-fuente" && editandoFuente) {
    const f = datos.fuentes.find((x) => x.id === editandoFuente);
    f.pausada = !f.pausada;
    guardar({ ya: true });
    $("#dialogo-fuente").close();
    pintarFuentes();
    pintarSecciones();
  }
});

// --- ediciones ---
function pintarEdiciones() {
  const caja = $("#lista-ediciones");
  if (!configGithub()) { caja.innerHTML = `<div class="vacio-grande"><p>Conecta tu repo para ver las ediciones guardadas.</p></div>`; return; }
  if (!edicion.cargado) { caja.innerHTML = `<p class="ayuda">Buscando…</p>`; return; }
  const lista = edicion.indice || [];
  if (!lista.length) { caja.innerHTML = `<div class="vacio-grande"><p>Todavía no hay ediciones.</p></div>`; return; }
  caja.innerHTML = lista.map((e, i) => `<div class="tarjeta fila-edicion${claseEntrada(i)}">
    <span class="fe-info"><span class="fe-titulo">${escapar(capital(fechaLarga(e.fecha)))}</span>
      <span class="fe-meta">N.º ${escapar(e.numero)} · ${plural((e.secciones || []).filter((s) => s.id !== "portada" && s.id !== "respuestas").length, "sección", "secciones")} · ${escapar(tamano(e.bytes || 0))}</span></span>
    <button type="button" class="boton mv-presiona" data-bajar="${escapar(e.nombre)}">Bajar</button></div>`).join("")
    + `<p class="ayuda">Se guardan las últimas ${escapar(datos.ajustes.guardar)} en GitHub; en el lector, las que elijas en el plugin.</p>`;
}
$("#lista-ediciones").addEventListener("click", (e) => {
  const b = e.target.closest("[data-bajar]");
  if (b) bajarEpub(`ediciones/${b.dataset.bajar}`, b.dataset.bajar);
});

// --- lector (plugin de KOReader) ---
function pintarLector() {
  const c = configGithub();
  const l = lector.datos;
  const resumen = !c ? "" : !lector.cargado ? `<p class="ayuda">Buscando…</p>`
    : lector.error ? `<p class="texto-alerta">${escapar(lector.error)}</p>`
    : l ? `<div class="dato-lector">
        <span><b>${(l.subrayados || []).length}</b>subrayados</span>
        <span><b>${(l.vocabulario || []).length}</b>palabras</span>
        <span><b>${escapar(hace((l.enviado || 0) * 1000))}</b>último envío</span></div>
        <p class="ayuda">Los subrayados que hagas en un periódico vuelven aquí cuando cierras el libro o al bajar el siguiente. Si subrayas un paper, entra a la bandeja de Paideia; las palabras que buscas salen en el repaso.</p>`
    : `<p class="ayuda">Tu lector todavía no ha mandado nada. Se conecta solo la primera vez que tenga wifi después de instalar el plugin.</p>`;
  $("#lector").innerHTML = `
    <article class="tarjeta tarjeta-lector">
      <h2>Lo que manda tu lector</h2>
      ${resumen || `<p class="ayuda">Conecta tu repo para verlo.</p>`}
    </article>
    <article class="tarjeta tarjeta-lector">
      <h2>Instalar el plugin en KOReader</h2>
      <p>El plugin baja la edición del día apenas el lector tiene wifi, guarda las últimas que elijas y devuelve tus subrayados y las palabras que buscas.</p>
      <ol class="pasos">
        <li>Crea un token solo para el lector en <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → Fine-grained tokens</a>: acceso solo a <b>periodico-datos</b>, permiso <b>Contents: Read and write</b>. Que sea distinto del de esta página: si pierdes el lector, borras ese y nada más.</li>
        <li>Pégalo aquí para que vaya dentro del plugin y no tengas que escribirlo en el lector. No se guarda en esta página ni se sube a ningún lado:
          <label class="campo" style="margin-top:6px"><span class="con-boton"><input type="password" id="token-lector" placeholder="github_pat_…" autocomplete="off" spellcheck="false"><button type="button" class="boton mv-presiona primario" id="boton-plugin">Bajar el plugin</button></span></label></li>
        <li>Conecta el PocketBook al computador por USB y descomprime el zip dentro de <code>applications/koreader/plugins/</code> (queda la carpeta <code>periodico.koplugin</code>).</li>
        <li>Desconéctalo y reinicia KOReader. Lo encuentras en <b>🛠 Herramientas → Más herramientas → Periódico</b>.</li>
      </ol>
      <p class="ayuda">Las ediciones quedan en la carpeta <code>Periódico</code>, aparte de tus lecturas. Desde el menú del plugin eliges cuántas guardar, si abrir la nueva apenas llegue y puedes bajarla a mano.</p>
    </article>`;
}

// Arma periodico.koplugin.zip en el navegador con los archivos del plugin de este mismo sitio.
async function bajarPlugin() {
  const c = configGithub();
  const token = $("#token-lector")?.value.trim();
  if (!c) { abrirConectar(); return; }
  if (!token) { mostrarToast("Pega primero el token del lector."); $("#token-lector").focus(); return; }
  let archivo = "";
  try {
    const base = new URL("plugin/periodico.koplugin/", location.href);
    const archivos = [];
    for (const n of ["_meta.lua", "main.lua"]) {
      archivo = n;
      const r = await fetch(new URL(n, base), { cache: "no-cache" });
      if (!r.ok) throw new Error(`${r.status}`);
      archivos.push({ nombre: `periodico.koplugin/${n}`, bytes: new Uint8Array(await r.arrayBuffer()) });
    }
    archivo = "";
    archivos.push({ nombre: "periodico.koplugin/configuracion.json", bytes: new TextEncoder().encode(JSON.stringify({ dueno: c.owner, repo: c.repo, token })) });
    const url = URL.createObjectURL(new Blob([zip(archivos)], { type: "application/zip" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "periodico.koplugin.zip" });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    $("#token-lector").value = "";
    mostrarToast("Listo. Ese zip lleva tu token: bórralo del computador después de copiarlo.", { largo: true });
  } catch (err) {
    mostrarToast(archivo ? `No pude bajar ${archivo} del plugin (${/^\d+$/.test(err.message) ? `error ${err.message}` : "sin conexión"}).` : "No pude armar el plugin ahora.", { largo: true });
  }
}
document.addEventListener("click", (e) => { if (e.target.id === "boton-plugin") bajarPlugin(); });

// Zip sin compresión (suficiente para tres archivos pequeños).
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = TABLA_CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(archivos) {
  const partes = [], central = [];
  let pos = 0;
  for (const a of archivos) {
    const nombre = new TextEncoder().encode(a.nombre);
    const crc = crc32(a.bytes);
    const cab = new DataView(new ArrayBuffer(30));
    cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true); cab.setUint16(6, 0x0800, true);
    cab.setUint32(14, crc, true); cab.setUint32(18, a.bytes.length, true); cab.setUint32(22, a.bytes.length, true);
    cab.setUint16(26, nombre.length, true);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, a.bytes.length, true); cen.setUint32(24, a.bytes.length, true);
    cen.setUint16(28, nombre.length, true); cen.setUint32(42, pos, true);
    partes.push(new Uint8Array(cab.buffer), nombre, a.bytes);
    central.push(new Uint8Array(cen.buffer), nombre);
    pos += 30 + nombre.length + a.bytes.length;
  }
  const tamCentral = central.reduce((s, x) => s + x.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, pos, true);
  return new Blob([...partes, ...central, new Uint8Array(fin.buffer)]);
}

// ---------- estado de sincronización ----------
const TEXTO_SYNC = {
  [ESTADOS.SIN_CONFIGURAR]: "Sin conectar",
  [ESTADOS.BLOQUEADO]: "Falta contraseña",
  [ESTADOS.SINCRONIZADO]: "Sincronizado",
  [ESTADOS.PENDIENTE]: "Guardando…",
  [ESTADOS.SINCRONIZANDO]: "Sincronizando…",
  [ESTADOS.ERROR]: "Error",
  [ESTADOS.SIN_CONEXION]: "Sin conexión",
};

function pintarEstadoSync(e, mensaje) {
  const b = $("#boton-sync");
  const punto = $(".punto", b);
  if (e === ESTADOS.SINCRONIZADO) {
    // El check se dibuja cada vez que termina de sincronizar (efecto 12).
    if (b.dataset.estado !== e || !punto.firstChild) punto.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true"><path class="mv-trazo" pathLength="1" d="M2.4 6.3 4.9 8.7 9.6 3.5"/></svg>`;
  } else punto.textContent = "";
  b.dataset.estado = e;
  $(".texto", b).textContent = TEXTO_SYNC[e] || e;
  b.title = mensaje || TEXTO_SYNC[e] || "";
  const avisos = $("#avisos");
  if (e === ESTADOS.ERROR) {
    avisos.innerHTML = `<div class="mv-aviso aviso alerta"><p><b>No se pudo sincronizar.</b> ${escapar(mensaje)}</p>
      <button class="boton mv-presiona" data-accion-app="reintentar">Reintentar</button></div>`;
  } else if (e === ESTADOS.BLOQUEADO) {
    avisos.innerHTML = `<div class="mv-aviso aviso alerta"><p>${escapar(mensaje || "Escribe tu contraseña de cifrado para sincronizar en este dispositivo.")}</p>
      <button class="boton mv-presiona primario" data-accion-app="desbloquear">Escribir contraseña</button></div>`;
  } else avisos.innerHTML = "";
  if ($("#dialogo-ajustes").open) { pintarAjustesSync(); pintarAjustesGenerador(); }
}

// ---------- toast ----------
let temporizadorToast;
function mostrarToast(texto, { largo = false } = {}) {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div");
  t.className = "toast mv-aviso";
  t.setAttribute("role", "status");
  t.innerHTML = `<span>${escapar(texto)}</span>`;
  (document.querySelector("dialog[open]") || document.body).append(t);
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(() => (window.Movimiento ? Movimiento.quitar(t) : t.remove()), largo ? 7000 : 3500);
}

// ---------- clics generales ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-accion-app]");
  if (b) {
    switch (b.dataset.accionApp) {
      case "conectar": abrirConectar(); break;
      case "desbloquear": sync.sincronizar({ interactivo: true }); break;
      case "reintentar": case "sincronizar-ya": sync.sincronizar({ interactivo: true }); break;
      case "recargar": recargarTodo(); break;
      case "leer": leerAqui(); break;
      case "bajar-hoy": if (edicion.hoy) bajarEpub("hoy.epub", edicion.hoy.nombre || `Periodico-${edicion.hoy.fecha}.epub`); break;
      case "hacer-hoy": hacerHoy(); break;
      case "olvidar-clave":
        if (confirm("¿Olvidar la contraseña en este dispositivo? Se pedirá otra vez al sincronizar.")) sync.olvidarContrasena();
        break;
      case "desconectar":
        if (confirm("¿Desconectar este dispositivo de GitHub? Tus ajustes siguen en GitHub y el periódico sigue saliendo; solo este dispositivo deja de sincronizar.")) sync.desconectar().then(recargarTodo);
        break;
    }
  }
  if (e.target.matches("[data-cerrar]")) e.target.closest("dialog").close();
});

// Cerrar un diálogo tocando el fondo oscuro.
document.querySelectorAll("dialog").forEach((d) =>
  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  })
);

// ---------- ajustes ----------
$("#boton-ajustes").addEventListener("click", abrirAjustes);
$("#boton-sync").addEventListener("click", () => {
  if (sync.estado === ESTADOS.SIN_CONFIGURAR) abrirConectar();
  else sync.sincronizar({ interactivo: true });
});

function abrirAjustes() {
  $("#version").textContent = VERSION;
  pintarAjustesApariencia();
  pintarAjustesNtfy();
  pintarAjustesGenerador();
  pintarAjustesSync();
  if (!$("#dialogo-ajustes").open) $("#dialogo-ajustes").showModal();
}

function pintarAjustesApariencia() {
  for (const b of $("#opciones-tema").children) b.setAttribute("aria-pressed", String(b.dataset.tema === temaDispositivo()));
  $("#seccion-tono").classList.toggle("oculto", datos.ajustes.estilo !== "sobrio" || !window.Apariencia);
  if (window.Apariencia) {
    Apariencia.pintarTonos($("#opciones-tono"));
    Apariencia.pintarMovimiento($("#opciones-movimiento"));
  }
  $("#opciones-estilo").innerHTML = ESTILOS.map((x) => `<button type="button" class="estilo-opcion" data-estilo="${x.id}" aria-pressed="${x.id === datos.ajustes.estilo}">
    <span class="mini" style="background:${x.muestra[0]}" aria-hidden="true"><i style="background:${x.muestra[1]}"></i><i style="background:${x.muestra[2]}"></i><i style="background:${x.muestra[3]}"></i></span>
    <span class="nombre-estilo" style="font-family:${x.letra};font-weight:${x.peso}">${x.nombre}</span></button>`).join("");
}
// El estilo o modo nuevo se extiende en círculo desde el botón (efecto 11).
function conCirculo(evento, cambio) {
  if (window.Movimiento) Movimiento.cambiarTema(evento, cambio);
  else cambio();
}

$("#opciones-tema").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tema]");
  if (!b) return;
  try { localStorage.setItem(K_TEMA, b.dataset.tema); } catch {}
  conCirculo(e, aplicarApariencia);
  pintarAjustesApariencia();
});
$("#opciones-estilo").addEventListener("click", (e) => {
  const b = e.target.closest("[data-estilo]");
  if (!b) return;
  datos.ajustes.estilo = b.dataset.estilo;
  conCirculo(e, aplicarApariencia);
  pintarAjustesApariencia();
  guardar();
});

// --- ntfy ---
function pintarAjustesNtfy() {
  const f = $("#form-ntfy");
  const a = datos.ajustes;
  f.servidor.value = a.ntfyServidor || "https://ntfy.sh";
  f.tema.value = a.ntfyTema || "";
  f.tema.placeholder = "Sin aviso";
  f.token.value = a.ntfyToken || "";
  $("#boton-generar-tema").textContent = a.ntfyTema ? "Generar un tema nuevo" : "Generar mi tema";
  $("#info-ntfy").textContent = "";
}
let temporizadorNtfy;
$("#form-ntfy").addEventListener("input", () => {
  clearTimeout(temporizadorNtfy);
  temporizadorNtfy = setTimeout(() => {
    const f = $("#form-ntfy");
    datos.ajustes.ntfyServidor = f.servidor.value.trim() || "https://ntfy.sh";
    datos.ajustes.ntfyTema = f.tema.value.trim();
    datos.ajustes.ntfyToken = f.token.value.trim();
    guardar();
  }, 600);
});
$("#form-ntfy").addEventListener("submit", (e) => e.preventDefault());
$("#boton-generar-tema").addEventListener("click", () => {
  if (datos.ajustes.ntfyTema && !confirm("¿Cambiar de tema? Tendrás que suscribirte al nuevo en el celular.")) return;
  datos.ajustes.ntfyTema = temaAleatorio();
  guardar();
  pintarAjustesNtfy();
});
$("#boton-copiar-tema").addEventListener("click", async () => {
  const tema = $("#form-ntfy").tema.value.trim();
  if (!tema) return;
  try { await navigator.clipboard.writeText(tema); mostrarToast("Tema copiado"); }
  catch { $("#form-ntfy").tema.select(); }
});
$("#boton-probar-aviso").addEventListener("click", async () => {
  clearTimeout(temporizadorNtfy);
  const f = $("#form-ntfy");
  const servidor = (f.servidor.value.trim() || "https://ntfy.sh").replace(/\/+$/, "");
  const tema = f.tema.value.trim();
  const info = $("#info-ntfy");
  if (!tema) { info.textContent = "Primero genera o escribe un tema."; return; }
  Object.assign(datos.ajustes, { ntfyServidor: servidor, ntfyTema: tema, ntfyToken: f.token.value.trim() });
  guardar();
  info.textContent = "Enviando…";
  try {
    const headers = { "Content-Type": "application/json" };
    if (datos.ajustes.ntfyToken) headers.Authorization = `Bearer ${datos.ajustes.ntfyToken}`;
    const r = await fetch(servidor + "/", {
      method: "POST",
      headers,
      body: JSON.stringify({ topic: tema, title: datos.ajustes.titulo, message: "Así te avisaré cada mañana cuando llegue la edición.", tags: ["newspaper"] }),
    });
    info.textContent = r.ok ? "Enviado. Si no te llegó, revisa que estés suscrito a ese mismo tema y servidor." : `El servidor respondió ${r.status}.${r.status === 401 || r.status === 403 ? " Revisa el token de acceso." : ""}`;
  } catch {
    info.textContent = "No pude conectar con el servidor de ntfy.";
  }
});

// --- generador ---
function pintarAjustesGenerador() {
  const c = configGithub();
  const dueno = c?.owner || "tu-usuario";
  const u = rondas.ultima;
  const estado = !rondas.cargado ? "Buscando…"
    : rondas.noEncontrado ? "Todavía no encuentro el generador en GitHub."
    : rondas.fallo ? "No pude consultar GitHub."
    : !u ? "Todavía no ha corrido."
    : u.estado !== "completed" ? "Está armando una edición ahora."
    : u.resultado === "success" ? `Última ronda bien, ${hace(u.t)}.` : `La última ronda falló, ${hace(u.t)}.`;
  const tono = !u ? "" : u.estado !== "completed" ? "trabajando" : u.resultado === "success" ? "bien" : "alerta";
  const secretos = ["PERIODICO_TOKEN", "PERIODICO_CLAVE", ...Object.values(SECRETO)];
  $("#ajustes-generador").innerHTML = `
    <p class="info-sync"><span class="revisor-punto en-linea" data-tono="${tono}"></span> ${escapar(estado)}${u?.url ? ` · <a href="${escapar(u.url)}" target="_blank" rel="noopener">ver en GitHub</a>` : ""}</p>
    <ol class="pasos">
      <li>Abre <a href="https://github.com/${encodeURIComponent(dueno)}/${encodeURIComponent(repoApp())}/settings/secrets/actions" target="_blank" rel="noopener">${escapar(repoApp())} → Settings → Secrets and variables → Actions</a>.</li>
      <li>Crea <code>PERIODICO_TOKEN</code>: un token fino con <b>Contents: Read</b> en semestre, notas, biblioteca, viaje e inicio-datos, y <b>Contents: Read and write</b> en paideia-datos y periodico-datos.</li>
      <li>Crea <code>PERIODICO_CLAVE</code> con la contraseña de esta página y, por cada app que quieras en el periódico, su contraseña: ${secretos.slice(2).map((s) => `<code>${s}</code>`).join(", ")}.</li>
      <li>Vuelve aquí y toca <b>Hacer la de hoy</b> para probarlo.</li>
    </ol>
    <p class="ayuda">Si falta una contraseña, esa sección no sale y la portada te lo dice. El registro de cada ronda es público, pero solo dice cuántas cosas salieron, nunca cuáles; todo lo demás queda en periodico-datos, que es privado.</p>`;
}

function pintarAjustesSync() {
  const c = sync.config;
  const info = $("#info-sync");
  const botones = $("#botones-sync");
  if (!c) {
    info.textContent = "No está conectada: tus ajustes viven solo en este dispositivo y el generador no los ve.";
    botones.innerHTML = `<button class="boton mv-presiona primario" data-accion-app="conectar">Conectar con GitHub</button>`;
    return;
  }
  const cuandoSync = sync.ultimaSincronizacion ? new Date(sync.ultimaSincronizacion).toLocaleString("es-CO") : "aún no";
  info.innerHTML = `Conectada a <code>${escapar(c.usuario)}/${escapar(c.repo)}</code> · ${escapar(TEXTO_SYNC[sync.estado])} · última revisión: ${escapar(cuandoSync)}`;
  botones.innerHTML = `
    <button class="boton mv-presiona" data-accion-app="sincronizar-ya">Sincronizar ahora</button>
    ${sync.estado === ESTADOS.BLOQUEADO ? `<button class="boton mv-presiona" data-accion-app="desbloquear">Escribir contraseña</button>` : ""}
    <button class="boton mv-presiona" data-accion-app="conectar">Cambiar conexión</button>
    <button class="boton mv-presiona" data-accion-app="olvidar-clave">Olvidar contraseña aquí</button>
    <button class="boton mv-presiona peligro" data-accion-app="desconectar">Desconectar</button>`;
}

// ---------- conectar / contraseña ----------
function abrirConectar() {
  const f = $("#form-conectar");
  const c = sync.config;
  if (c) { f.usuario.value = c.usuario; f.repo.value = c.repo; }
  $("#error-conectar").textContent = "";
  $("#dialogo-conectar").showModal();
}

$("#form-conectar").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const boton = $("#boton-conectar-ok");
  boton.disabled = true;
  boton.textContent = "Probando…";
  $("#error-conectar").textContent = "";
  try {
    $("#dialogo-conectar").close();
    await sync.configurar({ usuario: f.usuario.value, repo: f.repo.value, token: f.token.value });
    f.token.value = "";
    if (sync.estado === ESTADOS.SINCRONIZADO) mostrarToast("Conectado con GitHub");
    recargarTodo();
  } catch (err) {
    $("#error-conectar").textContent = err.message || String(err);
    $("#dialogo-conectar").showModal();
  } finally {
    boton.disabled = false;
    boton.textContent = "Conectar";
  }
});

function pedirContrasena({ isNew }) {
  return new Promise((resolver) => {
    const dlg = $("#dialogo-desbloquear");
    const f = $("#form-desbloquear");
    f.reset();
    $("#titulo-contrasena").textContent = isNew ? "Crea una contraseña de cifrado" : "Escribe tu contraseña de cifrado";
    $("#texto-contrasena").textContent = isNew
      ? "Cifra tus ajustes y fuentes antes de subirlos a GitHub. Usa una solo para el Periódico: también la vas a poner como secreto PERIODICO_CLAVE. Si la pierdes, no se puede recuperar."
      : "Es la contraseña con la que cifraste el Periódico en tu otro dispositivo.";
    $("#repetir-contrasena").classList.toggle("oculto", !isNew);
    f.repetir.required = !!isNew;
    $("#error-desbloquear").textContent = "";
    const terminar = (valor) => {
      f.removeEventListener("submit", enviar);
      dlg.removeEventListener("close", cerrar);
      if (dlg.open) dlg.close();
      resolver(valor);
    };
    const enviar = (e) => {
      e.preventDefault();
      if (isNew && f.contrasena.value.length < 8) { $("#error-desbloquear").textContent = "Usa al menos 8 caracteres."; return; }
      if (isNew && f.contrasena.value !== f.repetir.value) { $("#error-desbloquear").textContent = "Las contraseñas no coinciden."; return; }
      terminar(f.contrasena.value);
    };
    const cerrar = () => terminar(null);
    f.addEventListener("submit", enviar);
    dlg.addEventListener("close", cerrar);
    dlg.showModal();
    f.contrasena.focus();
  });
}

// ---------- arranque ----------
function recargarTodo() {
  edicion = { cargado: false };
  lector = { cargado: false };
  pintar();
  cargarEdicion();
  consultarRondas();
  cargarLector();
}

aplicarApariencia();
listo = true;
pintar();
pintarEstadoSync(sync.estado, sync.mensaje);
sync.iniciar();
recargarTodo();

// Mientras la página está abierta: se mantiene al día.
setInterval(() => {
  if (document.visibilityState !== "visible" || pedido) return;
  consultarRondas();
}, 120 * 1000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !pedido) { cargarEdicion(); consultarRondas(); }
});

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
