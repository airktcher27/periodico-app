// Agenda: clases de hoy, tareas atrasadas, de hoy y de la semana, evaluaciones cercanas (Semestre)
// y recordatorios de Notas. Misma lógica que la tarjeta de Semestre en Inicio.
import { esc, sumarDias, diaSemana, cuandoRelativo, plural, fechaCorta } from "../util.mjs";

const TIPOS_EVALUACION = { entrega: "Entrega", parcial: "Parcial" };
const TIPOS_CLASE = { clase: "Clase", laboratorio: "Laboratorio", tutoria: "Tutoría", otro: "Otro" };
const sin = (r) => { const { col, updatedAt, dev, deleted, trash, ...x } = r; return x; };
const porOrden = (a, b) => (a.orden ?? 0) - (b.orden ?? 0) || String(a.creado || a.id).localeCompare(String(b.creado || b.id));

// Los registros de Semestre rearmados como el documento de la app (igual que js/registros.js de Semestre).
export function semestreDesde(registros) {
  const de = (col) => registros.filter((r) => r.col === col && !r.deleted);
  return {
    semestres: de("semestres").sort(porOrden).map((s) => ({
      ...sin(s),
      materias: de("materias").filter((m) => m.semestreId === s.id).sort(porOrden).map(sin),
      horario: de("horario").filter((b) => b.semestreId === s.id).map(sin),
    })),
    listas: de("listas").sort(porOrden).map(sin),
    tareas: de("tareas").map(sin),
  };
}

export function agendaSemestre(d, hoy) {
  const semestres = d.semestres || [];
  const s = [...semestres].reverse().find((x) => !x.archivado) || null;
  const listas = new Map((d.listas || []).map((l) => [l.id, l]));
  const destino = (t) => {
    const x = t.destino || { tipo: "bandeja" };
    if (x.tipo === "lista") return listas.get(x.id)?.nombre || (x.id === "personal" ? "Personal" : "Lista");
    if (x.tipo === "materia") {
      const sem = semestres.find((y) => y.id === x.semestreId) || s;
      return sem?.materias?.find((m) => m.id === x.id)?.nombre || "Materia";
    }
    return "Bandeja";
  };
  const pendientes = (d.tareas || []).filter((t) => !t.hecha).map((t) => ({ ...t, dest: destino(t) }));
  const porMomento = (a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999") || (a.hora || "99").localeCompare(b.hora || "99") || (a.prioridad || 4) - (b.prioridad || 4);
  const vencidas = pendientes.filter((t) => t.fecha && t.fecha < hoy).sort(porMomento);
  const deHoy = pendientes.filter((t) => t.fecha === hoy).sort(porMomento);
  const proximas = pendientes.filter((t) => !t.evaluacion && t.fecha && t.fecha > hoy && t.fecha <= sumarDias(hoy, 7)).sort(porMomento);
  const evaluaciones = pendientes.filter((t) => t.evaluacion && t.fecha && t.fecha >= hoy && t.fecha <= sumarDias(hoy, 14)).sort(porMomento)
    .map((t) => ({ ...t, tipoEval: TIPOS_EVALUACION[t.evaluacion.tipo] || "Evaluación" }));
  const dia = diaSemana(hoy);
  const clasesDe = (diaN) => (s && !s.archivado ? (s.horario || []) : []).filter((b) => b.dia === diaN).map((b) => {
    const m = (s.materias || []).find((x) => x.id === b.materiaId);
    return m && !m.cancelada ? { ...b, materia: m.nombre, tipoNombre: b.tipo && b.tipo !== "clase" ? TIPOS_CLASE[b.tipo] : "" } : null;
  }).filter(Boolean).sort((a, b) => String(a.inicio).localeCompare(String(b.inicio)));
  return { semestre: s?.nombre || "", vencidas, deHoy, proximas, evaluaciones, clasesHoy: clasesDe(dia), clasesManana: clasesDe((dia + 1) % 7) };
}

// Notas con recordatorio que vence hoy o antes (y no se ha marcado hecho) o mañana.
export function recordatoriosNotas(registros, hoy) {
  const titulo = (n) => n.titulo?.trim() || String(n.md || "").split("\n").map((l) => l.replace(/^[#>*\-\s]+/, "").trim()).find(Boolean) || "Nota sin título";
  return (registros || []).filter((r) => r.col === "notas" && !r.papelera && r.recordatorio?.fecha && !r.recordatorio.hecho && r.recordatorio.fecha <= sumarDias(hoy, 1))
    .map((n) => ({ titulo: titulo(n), fecha: n.recordatorio.fecha, hora: n.recordatorio.hora || "" }))
    .sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
}

const tarea = (t, hoy, { conFecha = false } = {}) =>
  `<li>${t.hora ? `<span class="hora">${esc(t.hora)}</span> ` : ""}${esc(t.titulo || "Sin título")} <span class="dato">· ${esc(t.dest)}${conFecha && t.fecha ? ` · ${esc(cuandoRelativo(t.fecha, hoy))}` : ""}${t.prioridad === 1 ? " · prioridad alta" : ""}</span></li>`;

export function htmlAgenda({ sem, notas, hoy, semana = false }) {
  const p = [];
  let total = 0;
  if (sem) {
    if (sem.clasesHoy.length) {
      p.push(`<h2>Clases de hoy</h2><ul>${sem.clasesHoy.map((c) => `<li><span class="hora">${esc(c.inicio)}${c.fin ? "–" + esc(c.fin) : ""}</span> ${esc(c.materia)}${c.tipoNombre ? ` (${esc(c.tipoNombre)})` : ""}${c.salon ? ` <span class="dato">· ${esc(c.salon)}</span>` : ""}</li>`).join("")}</ul>`);
    } else if (sem.semestre) p.push(`<p class="dato">Hoy no tienes clases en ${esc(sem.semestre)}.</p>`);
    if (sem.evaluaciones.length) {
      p.push(`<h2>Evaluaciones cercanas</h2><ul>${sem.evaluaciones.map((t) => `<li><strong>${esc(t.tipoEval)} ${esc(cuandoRelativo(t.fecha, hoy))}</strong>: ${esc(t.titulo)} <span class="dato">· ${esc(t.dest)}${t.hora ? " · " + esc(t.hora) : ""}</span></li>`).join("")}</ul>`);
    }
    if (sem.vencidas.length) p.push(`<h2>Atrasadas (${sem.vencidas.length})</h2><ul>${sem.vencidas.slice(0, 12).map((t) => tarea(t, hoy, { conFecha: true })).join("")}</ul>${sem.vencidas.length > 12 ? `<p class="dato">Y ${sem.vencidas.length - 12} más en Semestre.</p>` : ""}`);
    if (sem.deHoy.length) p.push(`<h2>Para hoy</h2><ul>${sem.deHoy.map((t) => tarea(t, hoy)).join("")}</ul>`);
    if (sem.proximas.length) p.push(`<h2>${semana ? "La semana que viene" : "Esta semana"}</h2><ul>${sem.proximas.map((t) => tarea(t, hoy, { conFecha: true })).join("")}</ul>`);
    if (sem.clasesManana.length && !semana) p.push(`<p class="dato">Mañana: ${sem.clasesManana.map((c) => `${esc(c.inicio)} ${esc(c.materia)}`).join(" · ")}.</p>`);
    total += sem.vencidas.length + sem.deHoy.length + sem.evaluaciones.length;
  }
  if (notas?.length) {
    p.push(`<h2>Recordatorios de Notas</h2><ul>${notas.map((n) => `<li>${n.fecha < hoy ? `<strong>Desde ${esc(fechaCorta(n.fecha))}</strong> ` : n.fecha > hoy ? "Mañana " : ""}${n.hora ? `<span class="hora">${esc(n.hora)}</span> ` : ""}${esc(n.titulo)}</li>`).join("")}</ul>`);
    total += notas.length;
  }
  if (!p.length) return null;
  const partes = [];
  if (sem?.clasesHoy.length) partes.push(plural(sem.clasesHoy.length, "clase"));
  if (sem?.deHoy.length) partes.push(`${plural(sem.deHoy.length, "tarea")} para hoy`);
  if (sem?.vencidas.length) partes.push(`${sem.vencidas.length} atrasada${sem.vencidas.length === 1 ? "" : "s"}`);
  if (sem?.evaluaciones.length) partes.push(plural(sem.evaluaciones.length, "evaluación", "evaluaciones"));
  if (notas?.length) partes.push(plural(notas.length, "recordatorio"));
  return { cuerpo: `<h1>Tu día</h1>\n${p.join("\n")}`, resumen: partes.join(", "), total };
}
