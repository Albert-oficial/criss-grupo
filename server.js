const express = require("express");
const helmet = require("helmet");
const multer = require("multer");
const AdmZip = require("adm-zip");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const STORAGE = path.join(ROOT, "storage");
const PROJECTS = path.join(STORAGE, "projects");
const COVERS = path.join(STORAGE, "covers");
const CATALOG = path.join(STORAGE, "catalog.json");

for (const dir of [STORAGE, PROJECTS, COVERS, path.join(STORAGE, "tmp")]) fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(CATALOG)) fs.writeFileSync(CATALOG, JSON.stringify([
  {
    "id": "carta-stitch-demo",
    "title": "Carta Romántica de Ejemplo",
    "description": "Una carta interactiva de muestra con detalles y animaciones suaves.",
    "category": "free",
    "price": "Gratis",
    "cover": "/media/covers/demo-free.jpg",
    "demo": "/demos/carta-stitch-demo/index.html",
    "published": true,
    "createdAt": "2026-12-10T00:00:00.000Z"
  },
  {
    "id": "carta-premium-demo",
    "title": "Carta Premium Corazón",
    "description": "Un diseño de muestra con ambiente especial y presentación luminosa.",
    "category": "premium",
    "price": "Consultar",
    "cover": "/media/covers/demo-premium.jpg",
    "demo": "/demos/carta-premium-demo/index.html",
    "published": true,
    "createdAt": "2026-12-10T00:00:00.000Z"
  },
  {
    "id": "custom-demo",
    "title": "Carta Personalizada",
    "description": "Solicita un diseño a medida con el tema que más te guste.",
    "category": "custom",
    "price": "A pedido",
    "cover": "/media/covers/demo-custom.jpg",
    "demo": "/demos/custom-demo/index.html",
    "published": true,
    "createdAt": "2026-12-10T00:00:00.000Z"
  }
], null, 2));

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      frameSrc: ["'self'"],
      objectSrc: ["'none'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(ROOT, "public")));

function readCatalog() {
  try { return JSON.parse(fs.readFileSync(CATALOG, "utf8")); }
  catch { return []; }
}
function writeCatalog(items) {
  fs.writeFileSync(CATALOG, JSON.stringify(items, null, 2));
}
function safeId(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    .slice(0, 48) || crypto.randomBytes(4).toString("hex");
}
function sign(value) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET || "change-this-secret")
    .update(value).digest("hex");
}
function makeCookie(value) {
  const token = `${value}.${sign(value)}`;
  return `ac_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}
function isAdmin(req) {
  const raw = (req.headers.cookie || "").split(";").map(x => x.trim())
    .find(x => x.startsWith("ac_admin="))?.slice("ac_admin=".length);
  if (!raw) return false;
  const dot = raw.lastIndexOf(".");
  if (dot < 1) return false;
  const value = raw.slice(0, dot), mac = raw.slice(dot + 1);
  const expected = sign(value);
  return value === "admin" && mac.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected));
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: "Inicia sesión para continuar." });
  next();
}
function cleanText(value, max = 180) {
  return String(value || "").trim().replace(/[<>]/g, "").slice(0, max);
}

const upload = multer({
  dest: path.join(STORAGE, "tmp"),
  limits: { fileSize: 35 * 1024 * 1024, files: 2 }
});

app.get("/api/config", (req, res) => {
  res.json({
    whatsapp: process.env.WHATSAPP_NUMBER || "",
    channel: process.env.CHANNEL_URL || "",
    group: process.env.GROUP_URL || ""
  });
});

const chatRateLimits = new Map();
app.post("/api/shirley/chat", async (req, res) => {
  const now = Date.now(); const key = req.ip || "unknown";
  const recent = (chatRateLimits.get(key) || []).filter(t => now - t < 60_000);
  if (recent.length >= 12) return res.status(429).json({ error: "Has enviado varias consultas seguidas. Espera un minuto y vuelve a intentarlo." });
  recent.push(now); chatRateLimits.set(key, recent);
  const message = String(req.body.message || "").trim().slice(0, 1200);
  const sessionId = String(req.body.sessionId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 70);
  if (!message || !sessionId) return res.status(400).json({ error: "Escribe tu consulta para continuar." });
  const botUrl = String(process.env.SHIRLEY_BOT_URL || "").replace(/\/$/, "");
  const apiKey = process.env.SHIRLEY_WEB_API_KEY || "";
  if (!botUrl || !apiKey) return res.status(503).json({ error: "El chat de Shirley todavía no está conectado. Puedes volver a intentarlo más tarde." });
  try {
    const upstream = await fetch(`${botUrl}/api/web-chat`, {
      method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
      body: JSON.stringify({ message, sessionId, catalog: readCatalog().filter(p => p.published !== false).slice(0, 30).map(p => ({ title: p.title, description: p.description, category: p.category, price: p.price, demo: p.demo, cover: p.cover })), channelUrl: process.env.CHANNEL_URL || "" }), signal: AbortSignal.timeout(25_000)
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return res.status(upstream.status >= 500 ? 502 : upstream.status).json({ error: data.error || "Shirley no pudo responder en este momento." });
    const reply = String(data.reply || "").slice(0, 5000);
    // Devuelve fichas visuales para los productos que Shirley menciona.
    const replyLower = reply.toLocaleLowerCase("es");
    const mentionedProducts = readCatalog().filter(p => p.published !== false && p.title && replyLower.includes(String(p.title).toLocaleLowerCase("es"))).slice(0, 4).map(p => ({
      id: String(p.id || ""), title: String(p.title || "").slice(0, 90),
      description: String(p.description || "").slice(0, 220), category: p.category,
      price: String(p.price || "Consultar").slice(0, 40), cover: String(p.cover || ""), demo: String(p.demo || "")
    }));
    res.json({ reply, products: mentionedProducts });
  } catch (error) {
    console.error("Error conectando con SHIRLEY AI:", error.message);
    res.status(502).json({ error: "No se pudo conectar con Shirley. Inténtalo nuevamente en unos minutos." });
  }
});

app.get("/api/products", (req, res) => {
  const items = readCatalog().filter(p => p.published !== false);
  res.json(items);
});

app.post("/api/admin/login", (req, res) => {
  const password = String(req.body.password || "");
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: "Falta configurar ADMIN_PASSWORD en las variables de entorno." });
  }
  const a = Buffer.from(password);
  const b = Buffer.from(process.env.ADMIN_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Contraseña incorrecta." });
  }
  res.setHeader("Set-Cookie", makeCookie("admin"));
  res.json({ ok: true });
});

app.post("/api/admin/logout", (req, res) => {
  res.setHeader("Set-Cookie", "ac_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/admin/products", requireAdmin, (req, res) => res.json(readCatalog()));

app.post("/api/admin/products", requireAdmin, upload.fields([
  { name: "project", maxCount: 1 },
  { name: "cover", maxCount: 1 }
]), (req, res) => {
  const projectFile = req.files?.project?.[0];
  const coverFile = req.files?.cover?.[0];

  const title = cleanText(req.body.title, 90);
  const description = cleanText(req.body.description, 500);
  const category = ["free", "premium", "custom"].includes(req.body.category) ? req.body.category : "free";
  const price = cleanText(req.body.price, 30);
  if (!title) return res.status(400).json({ error: "Escribe el nombre del producto." });
  if (category !== "custom" && !projectFile) return res.status(400).json({ error: "Para proyectos gratuitos o premium, selecciona un archivo .html o .zip." });

  const id = `${safeId(title)}-${crypto.randomBytes(3).toString("hex")}`;
  const destination = path.join(PROJECTS, id);
  if (projectFile) fs.mkdirSync(destination, { recursive: true });

  try {
    if (projectFile) {
    const original = projectFile.originalname.toLowerCase();
    if (original.endsWith(".html") || original.endsWith(".htm")) {
      fs.copyFileSync(projectFile.path, path.join(destination, "index.html"));
    } else if (original.endsWith(".zip")) {
      const zip = new AdmZip(projectFile.path);
      const entries = zip.getEntries();
      if (entries.length > 250) throw new Error("El ZIP contiene demasiados archivos (máximo 250).");
      let total = 0;
      for (const entry of entries) {
        const name = entry.entryName.replace(/\\/g, "/");
        if (name.startsWith("/") || name.split("/").includes("..")) throw new Error("El ZIP contiene una ruta no permitida.");
        if (!entry.isDirectory) {
          total += entry.header.size || 0;
          if (total > 80 * 1024 * 1024) throw new Error("El proyecto descomprimido supera 80 MB.");
        }
      }
      zip.extractAllTo(destination, true);
      const indexPath = findIndex(destination);
      if (!indexPath) throw new Error("El ZIP debe incluir un archivo index.html en la raíz o dentro de una carpeta.");
      const relative = path.relative(destination, indexPath).split(path.sep).join("/");
      if (relative !== "index.html") {
        const nested = path.dirname(indexPath);
        const temp = path.join(destination, "__site");
        fs.renameSync(nested, temp);
        for (const entry of fs.readdirSync(temp)) fs.renameSync(path.join(temp, entry), path.join(destination, entry));
        fs.rmSync(temp, { recursive: true, force: true });
      }
    } else {
      throw new Error("El archivo debe ser .html o .zip.");
    }

    if (projectFile && !fs.existsSync(path.join(destination, "index.html"))) throw new Error("No se encontró index.html.");
    }
    let cover = "";
    if (coverFile) {
      const ext = path.extname(coverFile.originalname).toLowerCase();
      if (![".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext)) throw new Error("La portada debe ser PNG, JPG, WEBP o GIF.");
      const coverName = `${id}${ext}`;
      fs.copyFileSync(coverFile.path, path.join(COVERS, coverName));
      cover = `/media/covers/${coverName}`;
    }

    const item = {
      id, title, description, category, price,
      cover,
      demo: projectFile ? `/demos/${id}/index.html` : "",
      published: true,
      createdAt: new Date().toISOString()
    };
    const catalog = readCatalog();
    catalog.unshift(item);
    writeCatalog(catalog);
    res.json({ ok: true, product: item });
  } catch (error) {
    fs.rmSync(destination, { recursive: true, force: true });
    res.status(400).json({ error: error.message || "No se pudo procesar el proyecto." });
  } finally {
    if (projectFile) try { fs.unlinkSync(projectFile.path); } catch {}
    if (coverFile) try { fs.unlinkSync(coverFile.path); } catch {}
  }
});

function findIndex(dir) {
  const direct = path.join(dir, "index.html");
  if (fs.existsSync(direct)) return direct;
  const children = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory());
  if (children.length === 1) return findIndex(path.join(dir, children[0].name));
  return null;
}

app.patch("/api/admin/products/:id", requireAdmin, (req, res) => {
  const catalog = readCatalog();
  const item = catalog.find(p => p.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Producto no encontrado." });
  if (typeof req.body.published === "boolean") item.published = req.body.published;
  if (req.body.title !== undefined) item.title = cleanText(req.body.title, 90);
  if (req.body.description !== undefined) item.description = cleanText(req.body.description, 500);
  if (req.body.price !== undefined) item.price = cleanText(req.body.price, 30);
  writeCatalog(catalog);
  res.json({ ok: true, product: item });
});

app.delete("/api/admin/products/:id", requireAdmin, (req, res) => {
  const catalog = readCatalog();
  const item = catalog.find(p => p.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Producto no encontrado." });
  writeCatalog(catalog.filter(p => p.id !== item.id));
  fs.rmSync(path.join(PROJECTS, item.id), { recursive: true, force: true });
  if (item.cover) {
    const coverPath = path.join(ROOT, "public", item.cover.replace(/^\//, ""));
    try { fs.unlinkSync(coverPath); } catch {}
    const storedCover = path.join(COVERS, path.basename(item.cover));
    try { fs.unlinkSync(storedCover); } catch {}
  }
  res.json({ ok: true });
});

app.use("/media/covers", express.static(COVERS));
app.use("/demos", express.static(PROJECTS, {
  setHeaders(res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=300");
  }
}));

app.get("/health", (req, res) => res.json({ ok: true }));
app.use((req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

app.listen(PORT, () => console.log(`ALBERT DEV CODE activo en puerto ${PORT}`));
