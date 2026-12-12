// Pedidos a internet con tiempo límite y un reintento. Nunca imprimen lo que traen.
import { espera } from "./util.mjs";

const AGENTE = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Periodico/0.1";

export function crearRed(fetchFn = fetch, { timeout = 25000 } = {}) {
  async function pedir(url, { tipo = "texto", headers = {}, maxBytes = 8 * 1024 * 1024, intentos = 2 } = {}) {
    let ultimo;
    for (let i = 0; i < intentos; i++) {
      const ctrl = new AbortController();
      const reloj = setTimeout(() => ctrl.abort(), timeout);
      try {
        const r = await fetchFn(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": AGENTE, "Accept-Language": "es-CO,es;q=0.9,pt;q=0.7,en;q=0.6", ...headers } });
        if (!r.ok) {
          ultimo = new Error(`HTTP ${r.status}`);
          if (r.status < 500 && r.status !== 429) break;
        } else {
          const buf = new Uint8Array(await r.arrayBuffer());
          if (buf.length > maxBytes) throw new Error("demasiado grande");
          if (tipo === "bytes") return { bytes: buf, tipo: r.headers.get("content-type") || "" };
          const texto = new TextDecoder("utf-8").decode(buf);
          return tipo === "json" ? JSON.parse(texto) : texto;
        }
      } catch (e) {
        ultimo = e?.name === "AbortError" ? new Error("no respondió a tiempo") : e;
      } finally {
        clearTimeout(reloj);
      }
      await espera(1500);
    }
    throw ultimo || new Error("falló");
  }
  return {
    texto: (url, o) => pedir(url, { ...o, tipo: "texto" }),
    json: (url, o) => pedir(url, { ...o, tipo: "json", headers: { Accept: "application/json", ...(o?.headers || {}) } }),
    bytes: (url, o) => pedir(url, { ...o, tipo: "bytes" }),
  };
}
