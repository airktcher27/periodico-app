// La rama "ediciones" de periodico-datos: se reemplaza entera cada día con un solo commit sin historia,
// así el repo no crece y las ediciones viejas (sin cifrar) no quedan guardadas para siempre.
const API = "https://api.github.com";

export function crearRama({ owner, repo, token, rama = "ediciones", fetchFn = fetch } = {}) {
  const base = `${API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
  async function pedir(ruta, { method = "GET", body, aceptar } = {}) {
    const r = await fetchFn(`${base}${ruta}`, { method, headers: { ...headers, ...(aceptar ? { Accept: aceptar } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404 || r.status === 409) return null;
    if (!r.ok) {
      const e = new Error(`GitHub respondió ${r.status} en ${method} ${ruta.split("?")[0]}`);
      e.code = r.status === 401 ? "BAD_TOKEN" : r.status === 403 ? "FORBIDDEN" : "HTTP";
      throw e;
    }
    return aceptar?.includes("raw") ? new Uint8Array(await r.arrayBuffer()) : r.json();
  }
  const ruta = (p) => p.split("/").map(encodeURIComponent).join("/");
  return {
    // Contenido de un archivo de la rama (bytes), o null.
    async leer(path, ref = rama) {
      return pedir(`/contents/${ruta(path)}?ref=${encodeURIComponent(ref)}`, { aceptar: "application/vnd.github.raw+json" });
    },
    async leerJSON(path, ref = rama) {
      const b = await this.leer(path, ref);
      if (!b) return null;
      try { return JSON.parse(new TextDecoder().decode(b)); } catch { return null; }
    },
    // Nombres de los archivos que hay en la rama.
    async lista() {
      const ref = await pedir(`/git/ref/heads/${encodeURIComponent(rama)}`);
      if (!ref) return [];
      const arbol = await pedir(`/git/trees/${ref.object.sha}?recursive=1`);
      return (arbol?.tree || []).filter((x) => x.type === "blob").map((x) => ({ path: x.path, sha: x.sha, size: x.size }));
    },
    // archivos: [{ path, bytes } | { path, sha }] (sha = reutilizar un archivo que ya está en GitHub)
    async publicar(archivos, mensaje) {
      const arbol = [];
      for (const a of archivos) {
        let sha = a.sha;
        if (!sha) {
          const blob = await pedir("/git/blobs", { method: "POST", body: { content: Buffer.from(a.bytes).toString("base64"), encoding: "base64" } });
          sha = blob.sha;
        }
        arbol.push({ path: a.path, mode: "100644", type: "blob", sha });
      }
      const t = await pedir("/git/trees", { method: "POST", body: { tree: arbol } });
      const c = await pedir("/git/commits", { method: "POST", body: { message: mensaje, tree: t.sha, parents: [] } });
      const ya = await pedir(`/git/ref/heads/${encodeURIComponent(rama)}`);
      if (ya) await pedir(`/git/refs/heads/${encodeURIComponent(rama)}`, { method: "PATCH", body: { sha: c.sha, force: true } });
      else await pedir("/git/refs", { method: "POST", body: { ref: `refs/heads/${rama}`, sha: c.sha } });
      return c.sha;
    },
  };
}
