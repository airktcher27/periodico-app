// Utilidades sin dependencias: fechas en Bogotá, texto seguro para XHTML, azar con semilla, huellas.
import { createHash } from "node:crypto";

export const ZONA = "America/Bogota";
export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "2026-12-12" en la zona dada (por defecto Bogotá).
export function hoyISO(fecha = new Date(), zona = ZONA) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(fecha);
  const v = (t) => p.find((x) => x.type === t).value;
  return `${v("year")}-${v("month")}-${v("day")}`;
}
export function horaLocal(fecha = new Date(), zona = ZONA) {
  return new Intl.DateTimeFormat("es-CO", { timeZone: zona, hour: "2-digit", minute: "2-digit", hour12: false }).format(fecha);
}
// Hora (0 a 23) en la zona dada.
export function horaNum(fecha = new Date(), zona = ZONA) {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: zona, hour: "numeric", hourCycle: "h23" }).format(fecha));
}
export const deISO = (iso) => new Date(`${iso}T12:00:00Z`);
export function sumarDias(iso, n) {
  const d = deISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const diasEntre = (a, b) => Math.round((deISO(b) - deISO(a)) / 864e5);
export const diaSemana = (iso) => deISO(iso).getUTCDay();
export function fechaLarga(iso, { conDia = true, conAnio = true } = {}) {
  const d = deISO(iso);
  return `${conDia ? DIAS[d.getUTCDay()] + " " : ""}${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}${conAnio ? ` de ${d.getUTCFullYear()}` : ""}`;
}
export function fechaCorta(iso) {
  const d = deISO(iso);
  return `${DIAS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MESES[d.getUTCMonth()].slice(0, 3)}`;
}
export function cuandoRelativo(iso, hoy) {
  const n = diasEntre(hoy, iso);
  if (n === 0) return "hoy";
  if (n === 1) return "mañana";
  if (n === -1) return "ayer";
  if (n > 1 && n < 7) return `el ${DIAS[diaSemana(iso)]}`;
  if (n < 0) return `hace ${-n} días`;
  return `en ${n} días (${fechaCorta(iso)})`;
}
export const plural = (n, uno, varios = uno + "s") => `${n} ${n === 1 ? uno : varios}`;

// Texto plano → seguro dentro de XHTML (y de atributos).
export function esc(t) {
  return String(t ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    // XML 1.0 no admite caracteres de control.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "");
}
export const normalizar = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
export const huella = (t) => createHash("sha256").update(String(t)).digest("hex").slice(0, 16);

// Azar reproducible: el mismo día da las mismas elecciones (útil si la edición se regenera).
export function azar(semilla) {
  let h = 2166136261;
  for (const c of String(semilla)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function barajar(lista, rnd) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const recortar = (t, max) => {
  const s = String(t || "").trim();
  return s.length > max ? s.slice(0, max).replace(/\s+\S*$/, "") + "…" : s;
};
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
