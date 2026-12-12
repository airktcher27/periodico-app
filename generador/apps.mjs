// Lectura de los datos cifrados de tus otras apps (solo lectura, salvo Paideia en la ida y vuelta).
// Cada app tiene su repo privado <app>-datos con datos.enc.json, cifrado con SU contraseña.
// Si falta el secreto de una app, esa parte del periódico se salta con una nota; nunca se imprime contenido.
import { createGithub } from "../js/comun/github.js";
import { deriveKey, decryptJson } from "../js/comun/crypto.js";

export const APPS = {
  semestre: { clave: "SEMESTRE_CLAVE", repo: "semestre-datos", nombre: "Semestre" },
  notas: { clave: "NOTAS_CLAVE", repo: "notas-datos", nombre: "Notas" },
  biblioteca: { clave: "BIBLIOTECA_CLAVE", repo: "biblioteca-datos", nombre: "Biblioteca" },
  paideia: { clave: "PAIDEIA_CLAVE", repo: "paideia-datos", nombre: "Paideia" },
  viaje: { clave: "VIAJE_CLAVE", repo: "viaje-datos", nombre: "Viaje" },
  inicio: { clave: "INICIO_CLAVE", repo: "inicio-datos", nombre: "Inicio" },
  periodico: { clave: "PERIODICO_CLAVE", repo: "periodico-datos", nombre: "Periódico" },
};

export function crearLector({ env = process.env, owner, token = env.PERIODICO_TOKEN, fetchFn = fetch } = {}) {
  const claves = new Map(); // repo:archivo → clave derivada (la derivación tarda; se reutiliza)
  const gh = (app, path = "datos.enc.json", branch = "main") =>
    createGithub({ owner, repo: env[`${app.toUpperCase()}_DATOS`] || APPS[app].repo, branch, path, token, fetchFn });

  async function descifrar(app, texto) {
    const archivo = JSON.parse(texto);
    const id = `${app}:${archivo.salt}:${archivo.iter}`;
    if (!claves.has(id)) claves.set(id, await deriveKey(env[APPS[app].clave], archivo.salt, archivo.iter));
    return decryptJson(claves.get(id), archivo);
  }

  return {
    tiene: (app) => !!(token && env[APPS[app].clave]),
    clave: (app) => env[APPS[app].clave],
    github: gh,
    // Registros vivos de una app, o null si no hay datos todavía.
    async registros(app) {
      const f = await gh(app).get();
      if (!f) return null;
      const p = await descifrar(app, f.text);
      return (p.records || []).filter((r) => !r.deleted);
    },
    // Otro archivo cifrado del mismo repo (p. ej. el inventario de Biblioteca).
    async archivo(app, path) {
      const f = await gh(app, path).get();
      return f ? descifrar(app, f.text) : null;
    },
  };
}

// Almacén en memoria con la forma que espera runSync (igual que en los revisores de Vigía y Paideia).
export function memoria(iniciales = []) {
  const registros = new Map(iniciales.map((r) => [`${r.col}/${r.id}`, { ...r }]));
  const meta = new Map();
  return {
    async getAllRecords() { return [...registros.values()].map((r) => ({ ...r })); },
    async putRecords(lista) { for (const r of lista) registros.set(`${r.col}/${r.id}`, { ...r }); },
    async getMeta(k) { return meta.get(k); },
    async setMeta(k, v) { meta.set(k, v); },
    async delMeta(k) { meta.delete(k); },
  };
}
