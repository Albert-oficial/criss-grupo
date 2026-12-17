// Respaldo en GitHub: restaura al arrancar y NUNCA borra algo que no hayas eliminado tú.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
module.exports = (STORAGE) => {
  const status = { configured: false, restored: false, lastSync: null, error: null };
  const pending = new Set();
  let queue = Promise.resolve();
  const env = () => ({ ...process.env, branch: process.env.GITHUB_BRANCH || "main",
    prefix: (process.env.GITHUB_STORAGE_PATH || "data").replace(/^\/+|\/+$/g, "") });
  async function gh(url, body, method = body ? "POST" : "GET") {
    const e = env();
    const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(e.GITHUB_OWNER)}/${encodeURIComponent(e.GITHUB_REPO)}${url}`, {
      method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(60000),
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${e.GITHUB_TOKEN}`, "Content-Type": "application/json" } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`GitHub ${r.status}: ${data.message || "error"}`);
    return data;
  }
  async function head() {
    const ref = await gh(`/git/ref/heads/${encodeURIComponent(env().branch)}`);
    const commit = await gh(`/git/commits/${ref.object.sha}`);
    const tree = await gh(`/git/trees/${commit.tree.sha}?recursive=1`);
    if (tree.truncated) throw new Error("El repositorio es demasiado grande para leerlo completo.");
    return { sha: ref.object.sha, tree: commit.tree.sha, files: tree.tree.filter(f => f.type === "blob" && f.path.startsWith(env().prefix + "/")) };
  }
  function configured() {
    const e = env();
    return status.configured = !!(e.GITHUB_TOKEN && e.GITHUB_OWNER && e.GITHUB_REPO);
  }
  // Solo descarga lo que falta en el servidor (no pisa archivos más nuevos).
  async function restore() {
    if (!configured()) return;
    try {
      for (const f of (await head()).files) {
        const target = path.resolve(STORAGE, f.path.slice(env().prefix.length + 1));
        if (!target.startsWith(STORAGE + path.sep) || target.startsWith(path.join(STORAGE, "tmp")) || fs.existsSync(target)) continue;
        const blob = await gh(`/git/blobs/${f.sha}`);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, Buffer.from(blob.content, "base64"));
      }
      status.restored = true; status.error = null;
    } catch (error) { status.error = error.message; console.error("[Respaldo] no se pudo restaurar:", error.message); }
  }
  function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
      const full = path.join(dir, d.name);
      if (full === path.join(STORAGE, "tmp") || d.name === ".gitkeep") return [];
      return d.isDirectory() ? walk(full) : [full];
    });
  }
  async function push() {
    if (!configured()) return { synced: false, reason: "GitHub no está configurado." };
    // Si no se pudo restaurar, no subimos nada: evita pisar el respaldo con datos vacíos.
    if (!status.restored) await restore();
    if (!status.restored) throw new Error(status.error);
    const { prefix, branch } = env(), now = await head();
    const remote = new Map(now.files.map(f => [f.path, f.sha]));
    const entries = [], done = [...pending];
    for (const file of walk(STORAGE)) {
      const content = fs.readFileSync(file);
      const name = `${prefix}/${path.relative(STORAGE, file).split(path.sep).join("/")}`;
      const sha = crypto.createHash("sha1").update(`blob ${content.length}\0`).update(content).digest("hex");
      if (remote.get(name) === sha) continue;
      const blob = await gh("/git/blobs", { content: content.toString("base64"), encoding: "base64" });
      entries.push({ path: name, mode: "100644", type: "blob", sha: blob.sha });
    }
    for (const name of remote.keys()) if (done.some(p => name === `${prefix}/${p}` || (p.endsWith("/") && name.startsWith(`${prefix}/${p}`))))
      entries.push({ path: name, mode: "100644", type: "blob", sha: null });
    if (entries.length) {
      const tree = await gh("/git/trees", { base_tree: now.tree, tree: entries });
      // [skip render]: el commit de respaldo no debe reiniciar la web.
      const next = await gh("/git/commits", { message: "[skip render] Respaldo ALBERT DEV CODE", tree: tree.sha, parents: [now.sha] });
      await gh(`/git/refs/heads/${encodeURIComponent(branch)}`, { sha: next.sha }, "PATCH");
    }
    done.forEach(p => pending.delete(p));
    status.lastSync = new Date().toISOString(); status.error = null;
    return { synced: true };
  }
  function sync(deleted = []) {
    deleted.forEach(p => pending.add(p));
    const job = queue.then(push);
    queue = job.catch(error => { status.error = error.message; console.error("[Respaldo]", error.message); });
    return job;
  }
  return { restore, sync, status };
};
