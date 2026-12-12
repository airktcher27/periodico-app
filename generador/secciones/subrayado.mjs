// El subrayado del día: uno de tus subrayados de KOReader (de los colores que elijas), sin repetir,
// sacado del inventario que la Estación sube a biblioteca-datos.
import { esc, huella, azar, barajar } from "../util.mjs";

export const COLORES = {
  purple: "Idea central", yellow: "Definición", red: "Clave para el parcial", cyan: "Ejemplo", gray: "Extra",
};
const color = (c) => (c === "olive" ? "cyan" : COLORES[c] ? c : "gray");

// Título legible a partir del nombre del archivo (versión corta de desdeNombre de Biblioteca).
export function tituloDeArchivo(archivo) {
  let base = String(archivo || "").split("/").pop().replace(/\.[a-z0-9]{2,5}$/i, "").replace(/_/g, " ").replace(/\s+/g, " ").trim();
  if (base.includes(" -- ")) {
    const p = base.split(" -- ").map((x) => x.trim());
    return { titulo: p[0], autor: p[1] && !/^\d{4}/.test(p[1]) ? p[1].split(/;\s*/)[0] : "" };
  }
  const m = base.match(/^(.+?) \((\d{4}|s\. f\.)\) - (.+)$/) || null;
  if (m) return { titulo: m[3], autor: m[1] };
  return { titulo: base, autor: "" };
}

export function candidatos(inventario, colores = ["purple", "red"]) {
  const archivos = new Map((inventario?.archivos || []).map((a) => [a.huella, a]));
  const lista = [];
  for (const [h, subs] of Object.entries(inventario?.subrayados || {})) {
    const a = archivos.get(h);
    const meta = a?.metadatos || {};
    const nombre = tituloDeArchivo(a?.archivo);
    for (const s of subs || []) {
      const c = color(s.c);
      const texto = String(s.t || "").trim();
      if (!colores.includes(c) || texto.length < 25 || texto.length > 1400) continue;
      lista.push({
        id: huella(`${h}:${texto}`), texto, nota: s.n || "", color: c, pagina: s.p ?? null, capitulo: s.cap || "", fecha: s.f || "",
        libro: meta.titulo || nombre.titulo || "Sin título", autor: (meta.autores || []).slice(0, 2).join(", ") || nombre.autor,
        anio: meta.anio || "", materia: a?.materia || "",
      });
    }
  }
  return lista;
}

// Elige uno que no haya salido; si ya salieron todos, vuelve a empezar.
export function elegir(lista, vistos, hoy, cuantos = 1) {
  const r = azar(`subrayado:${hoy}`);
  let quedan = lista.filter((x) => !vistos.has(x.id));
  let reinicio = false;
  if (!quedan.length && lista.length) { quedan = lista; reinicio = true; }
  return { elegidos: barajar(quedan, r).slice(0, cuantos), reinicio, quedan: quedan.length };
}

export function htmlSubrayado({ elegidos, quedan }) {
  if (!elegidos.length) return null;
  const p = [`<h1>El subrayado del día</h1>`];
  for (const s of elegidos) {
    p.push(`<p><span class="etiqueta ${s.color}">${esc(COLORES[s.color])}</span></p>
<div class="cita ${s.color}"><p>${esc(s.texto)}</p></div>
${s.nota ? `<p class="nota">Tu nota: ${esc(s.nota)}</p>` : ""}
<p class="dato">${esc([s.libro, s.autor, s.anio].filter(Boolean).join(" · "))}${s.capitulo ? ` · ${esc(s.capitulo)}` : ""}${s.pagina ? ` · pág. ${esc(s.pagina)}` : ""}${s.materia ? ` · ${esc(s.materia)}` : ""}</p>`);
  }
  p.push(`<p class="nota">Quedan ${quedan - elegidos.length > 0 ? quedan - elegidos.length : 0} sin salir de estos colores.</p>`);
  return { cuerpo: p.join("\n"), resumen: elegidos[0].libro };
}
