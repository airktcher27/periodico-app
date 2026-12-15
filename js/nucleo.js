// Periódico · utilidades de la app.

export const VERSION = "0.3.1";

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
export const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID().slice(0, 13) : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
export const clonar = (o) => JSON.parse(JSON.stringify(o));

export function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function preferencia(clave, porDefecto) {
  try {
    const v = localStorage.getItem(`periodico:${clave}`);
    return v === null ? porDefecto : JSON.parse(v);
  } catch {
    return porDefecto;
  }
}
export function guardarPreferencia(clave, valor) {
  try { localStorage.setItem(`periodico:${clave}`, JSON.stringify(valor)); } catch {}
}

export function temaAleatorio() {
  const letras = "abcdefghijkmnpqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(12));
  return "periodico-" + [...b].map((x) => letras[x % letras.length]).join("");
}

// ---------- fechas ----------
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const hora = (d) => d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });

// Hoy en Bogotá como AAAA-MM-DD (igual que el generador).
export function hoyISO(ahora = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

export function fechaLarga(iso) {
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d, 12));
  return `${DIAS[f.getUTCDay()]} ${d} de ${MESES[m - 1]}`;
}

export function hace(ts, ahora = Date.now()) {
  if (!ts) return "";
  const s = Math.round((ahora - ts) / 1000);
  if (s < 60) return "hace un momento";
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 12) return `hace ${h} h`;
  const d = new Date(ts);
  return `${d.getDate()} de ${MESES[d.getMonth()]} ${hora(d)}`;
}

export function tamano(bytes) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
