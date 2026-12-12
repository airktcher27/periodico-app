// Portada: cabecera, el clima del día, cuentas regresivas (Inicio), el próximo viaje (Viaje)
// y lo que trae la edición. Se arma al final, cuando ya se sabe qué secciones salieron.
import { esc, fechaLarga, diasEntre, plural, sumarDias, horaLocal } from "../util.mjs";

// Códigos WMO de Open-Meteo.
const CIELO = {
  0: "Despejado", 1: "Mayormente despejado", 2: "Parcialmente nublado", 3: "Nublado", 45: "Niebla", 48: "Niebla con escarcha",
  51: "Llovizna débil", 53: "Llovizna", 55: "Llovizna fuerte", 56: "Llovizna helada", 57: "Llovizna helada fuerte",
  61: "Lluvia débil", 63: "Lluvia", 65: "Lluvia fuerte", 66: "Lluvia helada", 67: "Lluvia helada fuerte",
  71: "Nieve débil", 73: "Nieve", 75: "Nieve fuerte", 77: "Granizo fino", 80: "Chubascos débiles", 81: "Chubascos", 82: "Chubascos fuertes",
  85: "Chubascos de nieve", 86: "Chubascos de nieve fuertes", 95: "Tormenta", 96: "Tormenta con granizo", 99: "Tormenta fuerte con granizo",
};

export function urlClima({ lat, lon }) {
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,uv_index_max,sunrise,sunset&hourly=precipitation_probability,temperature_2m&timezone=America%2FBogota&forecast_days=2`;
}

export function leerClima(j, hoy) {
  const d = j?.daily;
  if (!d?.time) return null;
  const i = d.time.indexOf(hoy);
  if (i < 0) return null;
  const horas = (j.hourly?.time || []).map((t, k) => ({ t, p: j.hourly.precipitation_probability?.[k] ?? 0, temp: j.hourly.temperature_2m?.[k] })).filter((h) => h.t.startsWith(hoy));
  // Franjas con más de 50 % de lluvia, entre las 6 y las 22.
  const lluviosas = horas.filter((h) => h.p >= 50 && +h.t.slice(11, 13) >= 6 && +h.t.slice(11, 13) <= 22).map((h) => +h.t.slice(11, 13));
  let franja = "";
  if (lluviosas.length) franja = `entre las ${lluviosas[0]}:00 y las ${lluviosas[lluviosas.length - 1] + 1}:00`;
  const manana = horas.find((h) => h.t.endsWith("07:00"))?.temp;
  return {
    cielo: CIELO[d.weather_code[i]] || "—",
    max: Math.round(d.temperature_2m_max[i]),
    min: Math.round(d.temperature_2m_min[i]),
    lluvia: d.precipitation_probability_max?.[i] ?? null,
    mm: d.precipitation_sum?.[i] ?? null,
    uv: d.uv_index_max?.[i] ?? null,
    salida: (d.sunrise?.[i] || "").slice(11, 16),
    puesta: (d.sunset?.[i] || "").slice(11, 16),
    franja,
    temprano: manana != null ? Math.round(manana) : null,
  };
}

export function htmlClima(c, ciudad) {
  if (!c) return "";
  const partes = [];
  if (c.lluvia != null) partes.push(c.lluvia >= 50 ? `Lleva sombrilla: ${c.lluvia} % de lluvia${c.franja ? ` ${c.franja}` : ""}.` : `Lluvia: ${c.lluvia} %.`);
  if (c.temprano != null) partes.push(`A las 7 de la mañana: ${c.temprano} °C.`);
  if (c.uv != null && c.uv >= 8) partes.push(`Índice UV muy alto (${Math.round(c.uv)}).`);
  return `<div class="clima"><p class="antetitulo">El tiempo en ${esc(ciudad)}</p>
<p><span class="grande">${c.max}°</span> / ${c.min}° · ${esc(c.cielo)}</p>
<p class="dato">${esc(partes.join(" "))}${c.salida ? ` Sol: ${c.salida}–${c.puesta}.` : ""}</p></div>`;
}

// Cuentas regresivas de Inicio: las que vienen en los próximos 120 días.
export function cuentas(registros, hoy) {
  return (registros || []).filter((r) => r.col === "cuentas" && r.fecha && r.fecha >= hoy)
    .map((r) => ({ nombre: r.nombre || r.titulo || "Cuenta regresiva", dias: diasEntre(hoy, r.fecha), fecha: r.fecha }))
    .filter((c) => c.dias <= 120).sort((a, b) => a.dias - b.dias).slice(0, 4);
}

// Viaje: el que está en curso o el próximo (hasta 60 días).
export function viaje(registros, hoy) {
  const viajes = (registros || []).filter((r) => r.col === "viajes" && r.inicio).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const enCurso = viajes.find((v) => v.inicio <= hoy && hoy <= (v.fin || v.inicio));
  if (enCurso) {
    const eventos = (registros || []).filter((r) => r.col === "eventos" && r.viajeId === enCurso.id && r.fecha === hoy && r.tipo !== "pendiente")
      .sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99")).slice(0, 6);
    return { enCurso: true, nombre: enCurso.nombre || enCurso.destino || "tu viaje", dia: diasEntre(enCurso.inicio, hoy) + 1, eventos };
  }
  const proximo = viajes.find((v) => v.inicio > hoy && diasEntre(hoy, v.inicio) <= 60);
  return proximo ? { enCurso: false, nombre: proximo.nombre || proximo.destino || "tu viaje", dias: diasEntre(hoy, proximo.inicio) } : null;
}

export function portada({ titulo, hoy, ahora, numero, clima, ciudad, cuentasLista, viajeInfo, indice, avisos }) {
  const p = [];
  p.push(`<div class="cabecera"><p class="nombre">${esc(titulo)}</p><p class="fecha">${esc(fechaLarga(hoy))} · N.º ${numero}</p></div>`);
  p.push(htmlClima(clima, ciudad));
  const recuadro = [];
  if (viajeInfo?.enCurso) {
    recuadro.push(`<li>Día ${viajeInfo.dia} de ${esc(viajeInfo.nombre)}.${viajeInfo.eventos.length ? " Hoy: " + viajeInfo.eventos.map((e) => `${e.hora ? e.hora + " " : ""}${esc(e.titulo || "")}`).join("; ") + "." : ""}</li>`);
  } else if (viajeInfo) {
    recuadro.push(`<li>Faltan ${plural(viajeInfo.dias, "día")} para ${esc(viajeInfo.nombre)}.</li>`);
  }
  for (const c of cuentasLista || []) recuadro.push(`<li>${c.dias === 0 ? "Hoy" : c.dias === 1 ? "Mañana" : `Faltan ${c.dias} días`}: ${esc(c.nombre)}.</li>`);
  if (recuadro.length) p.push(`<p class="antetitulo">Cuenta regresiva</p><ul>${recuadro.join("")}</ul>`);
  if (indice?.length) {
    p.push(`<p class="antetitulo">En esta edición</p><ul>${indice.map((x) => `<li><a href="${x.archivo}">${esc(x.titulo)}</a>${x.resumen ? ` · ${esc(x.resumen)}` : ""}${x.sub?.length ? `<br/>${x.sub.map((y) => `<a href="${y.archivo}">${esc(y.titulo)}</a>`).join(" · ")}` : ""}</li>`).join("")}</ul>`);
  }
  if (avisos?.length) p.push(`<p class="nota">${avisos.map(esc).join(" ")}</p>`);
  p.push(`<p class="nota">Hecho a las ${esc(horaLocal(ahora))} de Bogotá. Para mañana: ${esc(fechaLarga(sumarDias(hoy, 1), { conAnio: false }))}.</p>`);
  return p.join("\n");
}
