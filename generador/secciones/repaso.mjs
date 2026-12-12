// Repaso: preguntas de tus tarjetas de Paideia que tocan hoy y palabras que buscaste en KOReader.
// Las respuestas van en un capítulo aparte, al final, para que no se vean antes de pensarlas.
// Esto no marca nada en Paideia: es para repasar en el lector; las tarjetas se califican en la app.
import { esc, recortar, plural } from "../util.mjs";

export function preguntasPaideia(d, est, ahora, max = 5) {
  const cola = est.colaRepaso(d, ahora);
  const tarjetas = [...cola.vencidas, ...cola.nuevas].slice(0, max);
  return {
    vencidas: cola.vencidas.length,
    preguntas: tarjetas.map((t) => {
      const x = est.textoTarjeta(d, t);
      return { frente: String(x.frente || ""), reverso: String(x.reverso || ""), extra: String(x.extra || ""), pista: x.pista || "", nueva: !t.fsrs };
    }).filter((p) => p.frente.trim() && p.reverso.trim()),
  };
}

// Palabras del vocabulario de KOReader que ya tocan repasar (las subió el plugin en lector.json).
export function palabrasParaRepasar(vocab, ahoraSeg, max = 6) {
  return (vocab || []).filter((v) => v.palabra && (v.vence ?? 0) <= ahoraSeg).sort((a, b) => (a.vence ?? 0) - (b.vence ?? 0)).slice(0, max);
}

const parrafos = (t) => String(t).split(/\n{2,}/).map((x) => `<p>${esc(x.trim()).replace(/\n/g, "<br/>")}</p>`).join("");

export function htmlRepaso({ paideia, palabras }) {
  const preguntas = paideia?.preguntas || [];
  if (!preguntas.length && !palabras.length) return null;
  const resp = "{{archivo:respuestas}}";
  const q = [`<h1>Repaso</h1>`];
  const a = [`<h1>Respuestas</h1>`];
  if (preguntas.length) {
    q.push(`<h2>De Paideia</h2><p class="nota">${paideia.vencidas ? `Tienes ${paideia.vencidas} tarjetas vencidas; aquí van algunas.` : "Algunas tarjetas para hoy."} Califícalas después en Paideia.</p>`);
    a.push(`<h2>De Paideia</h2>`);
    preguntas.forEach((p, i) => {
      q.push(`<div class="pregunta" id="p${i + 1}"><p class="antetitulo">${esc(p.pista || "Tarjeta")}${p.nueva ? " · nueva" : ""}</p><p><strong>${i + 1}.</strong> ${esc(recortar(p.frente, 900))}</p><p class="dato"><a href="${resp}#rp${i + 1}">Ver respuesta</a></p></div>`);
      a.push(`<div class="respuesta" id="rp${i + 1}"><p><strong>${i + 1}.</strong> <a href="{{archivo:repaso}}#p${i + 1}">${esc(recortar(p.frente, 140))}</a></p>${parrafos(recortar(p.reverso, 1500))}${p.extra ? `<p class="nota">${esc(recortar(p.extra, 400))}</p>` : ""}</div>`);
    });
  }
  if (palabras.length) {
    q.push(`<h2>Tus palabras</h2><p class="nota">Palabras que buscaste en KOReader y que ya toca repasar. ¿Recuerdas qué significan?</p>`);
    a.push(`<h2>Tus palabras</h2>`);
    palabras.forEach((w, i) => {
      const contexto = w.antes || w.despues ? `${esc(w.antes ? "…" + w.antes.slice(-120) : "")}<strong>${esc(w.palabra)}</strong>${esc(w.despues ? w.despues.slice(0, 120) + "…" : "")}` : "";
      q.push(`<div class="pregunta" id="w${i + 1}"><p><strong>${esc(w.palabra)}</strong></p>${contexto ? `<p>${contexto}</p>` : ""}<p class="dato">${w.libro ? esc(w.libro) + " · " : ""}<a href="${resp}#rw${i + 1}">Ver respuesta</a></p></div>`);
      a.push(`<div class="respuesta" id="rw${i + 1}"><p><strong>${esc(w.palabra)}</strong>: ${w.traduccion ? esc(w.traduccion) : '<span class="vacio">sin traducción automática; tócala para abrir el diccionario</span>'}</p></div>`);
    });
  }
  return {
    preguntas: q.join("\n"), respuestas: a.join("\n"),
    resumen: [preguntas.length ? plural(preguntas.length, "tarjeta") : "", palabras.length ? plural(palabras.length, "palabra") : ""].filter(Boolean).join(" y "),
  };
}
