// Un GitHub y un internet de mentira para probar el generador entero sin red.
import { deriveKey, encryptJson, newSalt } from "../js/comun/crypto.js";
import { inflateRawSync } from "node:zlib";

export async function cifrar(clave, obj) {
  const salt = newSalt();
  const key = await deriveKey(clave, salt, 1000);
  return JSON.stringify(await encryptJson(key, salt, 1000, obj));
}

const respuesta = (cuerpo, { status = 200, tipo = "application/json" } = {}) => {
  const bytes = typeof cuerpo === "string" ? new TextEncoder().encode(cuerpo) : cuerpo instanceof Uint8Array ? cuerpo : new TextEncoder().encode(JSON.stringify(cuerpo));
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: (k) => (k.toLowerCase() === "content-type" ? tipo : null) },
    async json() { return JSON.parse(new TextDecoder().decode(bytes)); },
    async text() { return new TextDecoder().decode(bytes); },
    async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); },
  };
};

// archivos: { "dueño/repo@rama:ruta": string|Uint8Array }; web: [[RegExp, (url) => respuesta | cuerpo]]
export function crearFalso({ archivos = {}, web = [] } = {}) {
  const blobs = new Map();
  const arboles = new Map();
  const commits = new Map();
  const refs = new Map(); // "dueño/repo:rama" → sha del commit
  let n = 0;
  const pedidos = [];
  const sha = () => `s${++n}`.padEnd(40, "0");
  const contenido = (repo, rama, ruta) => {
    const c = refs.get(`${repo}:${rama}`);
    if (c) {
      const item = arboles.get(commits.get(c).tree).find((x) => x.path === ruta);
      return item ? blobs.get(item.sha) : undefined;
    }
    return archivos[`${repo}@${rama}:${ruta}`];
  };
  async function fetchFn(url, op = {}) {
    const metodo = op.method || "GET";
    pedidos.push(`${metodo} ${url}`);
    const u = new URL(url);
    if (u.hostname === "api.github.com") {
      const m = u.pathname.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/);
      if (!m) return respuesta({}, { status: 404 });
      const repo = `${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}`;
      const resto = m[3] || "";
      const cuerpo = op.body ? JSON.parse(op.body) : null;
      if (!resto) return respuesta({ name: m[2] });
      let x;
      if ((x = resto.match(/^\/contents\/(.+)$/))) {
        const ruta = decodeURIComponent(x[1]);
        const rama = u.searchParams.get("ref") || "main";
        if (metodo === "PUT") {
          archivos[`${repo}@${cuerpo.branch || "main"}:${ruta}`] = Buffer.from(cuerpo.content, "base64").toString("utf8");
          return respuesta({ content: { sha: sha() } });
        }
        const c = contenido(repo, rama, ruta);
        if (c === undefined) return respuesta({ message: "Not Found" }, { status: 404 });
        const bytes = typeof c === "string" ? new TextEncoder().encode(c) : c;
        if (/raw/.test(op.headers?.Accept || "")) return respuesta(bytes, { tipo: "application/octet-stream" });
        return respuesta({ sha: "f" + ruta.length, encoding: "base64", content: Buffer.from(bytes).toString("base64") });
      }
      if (resto === "/git/blobs" && metodo === "POST") { const s = sha(); blobs.set(s, new Uint8Array(Buffer.from(cuerpo.content, "base64"))); return respuesta({ sha: s }); }
      if (resto === "/git/trees" && metodo === "POST") { const s = sha(); arboles.set(s, cuerpo.tree); return respuesta({ sha: s }); }
      if (resto === "/git/commits" && metodo === "POST") { const s = sha(); commits.set(s, cuerpo); return respuesta({ sha: s }); }
      if ((x = resto.match(/^\/git\/ref\/heads\/(.+)$/))) {
        const c = refs.get(`${repo}:${decodeURIComponent(x[1])}`);
        return c ? respuesta({ object: { sha: c } }) : respuesta({}, { status: 404 });
      }
      if ((x = resto.match(/^\/git\/refs\/heads\/(.+)$/)) && metodo === "PATCH") { refs.set(`${repo}:${decodeURIComponent(x[1])}`, cuerpo.sha); return respuesta({}); }
      if (resto === "/git/refs" && metodo === "POST") { refs.set(`${repo}:${cuerpo.ref.replace("refs/heads/", "")}`, cuerpo.sha); return respuesta({}); }
      if ((x = resto.match(/^\/git\/trees\/(.+)$/))) {
        const c = commits.get(x[1]);
        const arbol = c ? arboles.get(c.tree) : null;
        return arbol ? respuesta({ tree: arbol.map((t) => ({ ...t, size: blobs.get(t.sha)?.length || 0 })) }) : respuesta({}, { status: 404 });
      }
      if (resto.startsWith("/commits")) return respuesta([]);
      return respuesta({}, { status: 404 });
    }
    for (const [re, fn] of web) if (re.test(url)) {
      const r = fn(url, op);
      return r && typeof r.ok === "boolean" ? r : respuesta(r, { tipo: typeof r === "string" ? "text/xml" : r instanceof Uint8Array ? "image/jpeg" : "application/json" });
    }
    return respuesta("no", { status: 404, tipo: "text/plain" });
  }
  return { fetchFn, pedidos, archivos, leer: (repo, rama, ruta) => contenido(repo, rama, ruta), respuesta };
}

// Descomprime un zip (para revisar el EPUB que salió).
export function deszip(bytes) {
  const b = Buffer.from(bytes);
  const fin = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const total = b.readUInt16LE(fin + 10);
  let pos = b.readUInt32LE(fin + 16);
  const out = [];
  for (let i = 0; i < total; i++) {
    const metodo = b.readUInt16LE(pos + 10);
    const tam = b.readUInt32LE(pos + 20);
    const largoNombre = b.readUInt16LE(pos + 28);
    const extra = b.readUInt16LE(pos + 30);
    const coment = b.readUInt16LE(pos + 32);
    const local = b.readUInt32LE(pos + 42);
    const nombre = b.subarray(pos + 46, pos + 46 + largoNombre).toString("utf8");
    const ini = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const datos = b.subarray(ini, ini + tam);
    out.push({ nombre, metodo, local, datos: metodo === 8 ? inflateRawSync(datos) : datos });
    pos += 46 + largoNombre + extra + coment;
  }
  return out;
}

// ¿Está bien formado? (etiquetas balanceadas y entidades válidas en XML).
export function bienFormado(xml) {
  const pila = [];
  const sinDecl = xml.replace(/<\?xml[^>]*\?>/, "").replace(/<!DOCTYPE[^>]*>/, "").replace(/<!--[\s\S]*?-->/g, "");
  for (const m of sinDecl.matchAll(/<(\/?)([a-zA-Z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|<|&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi)) {
    if (m[0] === "<") return `"<" suelto cerca de: ${sinDecl.slice(m.index, m.index + 60)}`;
    if (m[0] === "&") return `"&" suelto cerca de: ${sinDecl.slice(m.index, m.index + 40)}`;
    const [, cierre, tag, , vacia] = m;
    if (vacia) continue;
    if (cierre) {
      const t = pila.pop();
      if (t !== tag) return `cierra </${tag}> pero estaba abierta <${t}>`;
    } else pila.push(tag);
  }
  return pila.length ? `quedó abierta <${pila.at(-1)}>` : true;
}
