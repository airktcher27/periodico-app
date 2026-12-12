// Papers nuevos de lo que sigues en Paideia (temas y autores en OpenAlex), con el resumen completo.
// Usa las funciones de la propia Paideia (novedades.js), cargadas desde su repo público.
import { esc, recortar, normalizar, fechaCorta, barajar, azar } from "../util.mjs";

export async function buscarPapers({ d, nov, red, hoy, desde, vistos, max = 5, clave = "" }) {
  const fuentes = (d.ajustes?.seguir || []).filter((f) => !f.pausada && (f.tipo === "tema" || f.tipo === "autor"));
  const porFuente = [];
  const errores = [];
  const pedirJSON = (u) => red.json(u, { headers: { "User-Agent": "Periodico personal (lectura diaria)" } });
  for (const f of fuentes) {
    try {
      let fuente = f;
      if (f.tipo === "autor" && !f.ref) {
        const [a] = await nov.buscarAutores(f.valor, { pedirJSON, clave });
        if (!a) throw new Error("autor no encontrado");
        fuente = { ...f, ref: a.ref };
      }
      const json = await pedirJSON(nov.urlOpenAlex(fuente, desde, clave));
      const completos = new Map((json.results || []).map((w) => [`oa-${String(w.id).split("/").pop()}`, nov.resumenDeIndice(w.abstract_inverted_index, 4000)]));
      const lista = nov.leerOpenAlex(json, fuente).map((n) => ({ ...n, resumen: completos.get(n.id) || n.resumen, sigue: nombreFuente(f) }));
      porFuente.push(lista.filter((n) => !vistos.has(n.id) && !yaEnPaideia(d, n, nov)));
    } catch (e) {
      errores.push(nombreFuente(f));
    }
  }
  // Los que traen resumen primero; luego se reparte una por fuente, en ronda, para que haya variedad.
  for (const l of porFuente) l.sort((a, b) => (!!b.resumen - !!a.resumen) || String(b.fecha).localeCompare(String(a.fecha)));
  const elegidos = [];
  const ids = new Set();
  for (let ronda = 0; elegidos.length < max && porFuente.some((l) => l.length > ronda); ronda++) {
    for (const l of porFuente) {
      const n = l[ronda];
      if (n && !ids.has(n.id) && elegidos.length < max) { elegidos.push(n); ids.add(n.id); }
    }
  }
  // Si hoy no salió nada nuevo, completa con lo que la revisión semanal de Paideia dejó sin decidir.
  if (elegidos.length < max) {
    const pendientes = barajar((d.novedades || []).filter((n) => n.estado === "nueva" && n.tipo === "paper" && !vistos.has(n.id) && !ids.has(n.id)), azar(hoy));
    for (const n of pendientes.slice(0, max - elegidos.length)) elegidos.push({ ...n, sigue: "Novedades de Paideia", deLaSemana: true });
  }
  return { papers: elegidos, errores, fuentes: fuentes.length };
}

function yaEnPaideia(d, n, nov) {
  if ((d.novedades || []).some((x) => x.id === n.id && x.estado && x.estado !== "nueva")) return true;
  try { return !!nov.recursoIgual(d, { ...n, isbn: "" }); } catch { return false; }
}
const nombreFuente = (f) => f.nombre || f.valor || "Fuente";

export function htmlPapers({ papers, errores }) {
  if (!papers.length) return null;
  const p = [`<h1>Papers nuevos</h1>`, `<p class="nota">Si subrayas algo de un paper, mañana aparece en la bandeja de Paideia.</p>`];
  for (const n of papers) {
    const datos = [n.autor, n.donde, n.fecha ? fechaCorta(n.fecha) : n.anio, n.acceso === "abierto" ? "acceso abierto" : ""].filter(Boolean).join(" · ");
    p.push(`<div class="paper"><p class="antetitulo">${esc(n.sigue)}${n.deLaSemana ? "" : ""}</p>
<h2>${esc(n.titulo)}</h2>
<p class="dato">${esc(datos)}</p>
${n.resumen ? `<p class="resumen">${esc(n.resumen)}</p>` : `<p class="vacio">Sin resumen en OpenAlex.</p>`}
<p class="dato">${n.doi ? `DOI ${esc(n.doi)}` : esc(recortar(n.url, 90))}</p></div>`);
  }
  if (errores.length) p.push(`<p class="nota">No respondieron: ${esc(errores.join(", "))}.</p>`);
  return { cuerpo: p.join("\n"), resumen: `${papers.length} de lo que sigues` };
}

// Ida y vuelta: ¿de qué paper es este subrayado? Se busca el texto dentro del título y del resumen.
export function paperDeSubrayado(papers, texto) {
  const t = normalizar(texto).replace(/\s+/g, " ").slice(0, 160);
  if (t.length < 4) return null;
  return papers.find((n) => normalizar(`${n.titulo} ${n.resumen || ""}`).replace(/\s+/g, " ").includes(t)) || null;
}
