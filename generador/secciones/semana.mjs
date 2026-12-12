// Edición del domingo: cómo fue tu semana de lectura y estudio, y lo que viene en Semestre.
import { esc, sumarDias, plural, cuandoRelativo } from "../util.mjs";

export function resumenSemana({ inventario, paideia, sem, hoy }) {
  const desde = sumarDias(hoy, -7);
  const r = { subrayados: 0, porLibro: [], lecturas: [], minutos: 0, dias: 0, repasadas: 0, proximas: [], evaluaciones: [] };
  if (inventario) {
    const nombres = new Map((inventario.archivos || []).map((a) => [a.huella, a.metadatos?.titulo || String(a.archivo || "").split("/").pop().replace(/\.[^.]+$/, "")]));
    const cuenta = new Map();
    for (const [h, subs] of Object.entries(inventario.subrayados || {})) {
      const n = (subs || []).filter((s) => String(s.f || "").slice(0, 10) >= desde).length;
      if (n) { cuenta.set(h, n); r.subrayados += n; }
    }
    r.porLibro = [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h, n]) => ({ libro: nombres.get(h) || "Sin título", n }));
    r.lecturas = (inventario.archivos || []).filter((a) => String(a.lectura?.ultima_vez || "").slice(0, 10) >= desde)
      .map((a) => ({ libro: nombres.get(a.huella), avance: a.lectura?.avance ?? null, estado: a.lectura?.estado || "" }))
      .sort((a, b) => (b.avance ?? 0) - (a.avance ?? 0)).slice(0, 6);
  }
  if (paideia) {
    const ses = (paideia.sesiones || []).filter((s) => (s.fecha || "") >= desde);
    r.minutos = ses.reduce((t, s) => t + (Number(s.minutos) || 0), 0);
    r.dias = new Set(ses.map((s) => s.fecha)).size;
    r.repasadas = (paideia.tarjetas || []).reduce((t, x) => t + (x.historial || []).filter((h) => (h.f || "") >= desde).length, 0);
  }
  if (sem) {
    r.proximas = sem.proximas;
    r.evaluaciones = sem.evaluaciones;
  }
  return r;
}

export function htmlSemana(r, hoy) {
  const p = [`<h1>Tu semana</h1>`];
  const lineas = [];
  if (r.minutos) lineas.push(`<li>Estudiaste ${r.minutos} minutos en Paideia, repartidos en ${plural(r.dias, "día")}.</li>`);
  if (r.repasadas) lineas.push(`<li>Repasaste ${plural(r.repasadas, "tarjeta")}.</li>`);
  if (r.subrayados) lineas.push(`<li>Hiciste ${plural(r.subrayados, "subrayado")}${r.porLibro.length ? `, sobre todo en ${r.porLibro.slice(0, 3).map((x) => `${esc(x.libro)} (${x.n})`).join(", ")}` : ""}.</li>`);
  if (lineas.length) p.push(`<h2>Los últimos 7 días</h2><ul>${lineas.join("")}</ul>`);
  if (r.lecturas.length) p.push(`<h2>Lo que estuviste leyendo</h2><ul>${r.lecturas.map((l) => `<li>${esc(l.libro)}${l.avance != null ? ` · ${Math.round(l.avance * (l.avance <= 1 ? 100 : 1))} %` : ""}${l.estado === "terminado" ? " · terminado" : ""}</li>`).join("")}</ul>`);
  if (r.evaluaciones.length || r.proximas.length) {
    p.push(`<h2>Lo que viene</h2><ul>${[
      ...r.evaluaciones.map((t) => `<li><strong>${esc(t.tipoEval)} ${esc(cuandoRelativo(t.fecha, hoy))}</strong>: ${esc(t.titulo)} · ${esc(t.dest)}</li>`),
      ...r.proximas.map((t) => `<li>${esc(t.titulo)} · ${esc(t.dest)} · ${esc(cuandoRelativo(t.fecha, hoy))}</li>`),
    ].join("")}</ul>`);
  }
  if (p.length === 1) return null;
  return { cuerpo: p.join("\n"), resumen: r.minutos ? `${r.minutos} min de estudio` : r.subrayados ? plural(r.subrayados, "subrayado") : "lo que viene" };
}
