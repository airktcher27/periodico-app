// Ida y vuelta: lo que subrayaste y buscaste en el periódico vuelve a tus apps.
// El plugin de KOReader sube lector.json a periodico-datos (rama main) con:
//   { v: 1, enviado, subrayados: [{ edicion, texto, nota, color, capitulo, fecha, pagina }],
//     vocabulario: [{ palabra, libro, creada, vence, repasos, antes, despues }] }
// Un subrayado sobre un paper → ese paper entra a la bandeja de Paideia (una sola vez).
import { huella, recortar } from "../util.mjs";
import { paperDeSubrayado } from "./papers.mjs";

// KOReader codifica en JSON una tabla de Lua vacía como {} y no como [], así que una lista vacía llega
// como objeto (y una con huecos, como objeto con claves "1", "2"…). Esto la deja siempre como lista.
export function comoLista(x) {
  if (Array.isArray(x)) return x;
  if (x && typeof x === "object") return Object.keys(x).sort((a, b) => Number(a) - Number(b)).map((k) => x[k]);
  return [];
}

export function subrayadosNuevos(lector, procesados) {
  return comoLista(lector?.subrayados).filter((s) => s?.texto && s.edicion).map((s) => ({ ...s, id: huella(`${s.edicion}:${s.texto}`) })).filter((s) => !procesados.has(s.id));
}

// Empareja cada subrayado nuevo con el paper de su edición. Devuelve [{ subrayado, paper }].
export function papersSubrayados(nuevos, ediciones) {
  const out = [];
  const ya = new Set();
  for (const s of nuevos) {
    const papers = ediciones?.[s.edicion]?.papers || [];
    const p = paperDeSubrayado(papers, s.texto);
    if (p && !ya.has(p.id)) { out.push({ subrayado: s, paper: p }); ya.add(p.id); }
  }
  return out;
}

// Registros de Paideia para los papers subrayados (con las funciones de la propia Paideia).
export function recursosParaPaideia(d, pares, { modelo, ahora = Date.now() }) {
  const registros = [];
  const agregados = [];
  for (const { subrayado, paper } of pares) {
    const { recurso, nuevo } = modelo.agregarRecurso(d, {
      tipo: "paper", titulo: paper.titulo, autor: paper.autor || "", anio: paper.anio || String(paper.fecha || "").slice(0, 4),
      url: paper.url || "", doi: paper.doi || "", areas: paper.area ? [paper.area] : [], enBandeja: true, origen: "periodico",
      motivo: `Subrayado en el periódico del ${subrayado.edicion}: «${recortar(subrayado.texto, 220)}»${subrayado.nota ? ` (tu nota: ${recortar(subrayado.nota, 200)})` : ""}`,
      resumen: recortar(paper.resumen || "", 600), estado: "por-ver",
    });
    if (!nuevo) continue;
    const { id, ...campos } = recurso;
    registros.push({ ...campos, col: "recursos", id, updatedAt: ahora, dev: "periodico", deleted: false });
    agregados.push(paper.titulo);
  }
  return { registros, agregados };
}

// Palabras que buscaste dentro del periódico: no se vuelven a glosar como si fueran nuevas, pero sí
// se repasan. Las de tus libros entran al repaso cuando KOReader dice que toca.
export function vocabulario(lector) {
  return comoLista(lector?.vocabulario).filter((v) => v?.palabra).map((v) => ({
    palabra: String(v.palabra).trim(), libro: v.libro || "", creada: Number(v.creada) || 0, vence: Number(v.vence) || 0,
    repasos: Number(v.repasos) || 0, antes: v.antes || "", despues: v.despues || "",
  }));
}
