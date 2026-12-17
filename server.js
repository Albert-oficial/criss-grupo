const express = require("express");
const helmet = require("helmet");
const multer = require("multer");
const AdmZip = require("adm-zip");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const fs = require("fs");
const path = require("path");

const demo = require("./demo");
const app = express();

// Diagnóstico temporal de solicitudes: permite saber si el navegador llega a Render.
app.use((req, res, next) => {
  const traceId = crypto.randomBytes(4).toString("hex");
  const startedAt = Date.now();
  req.traceId = traceId;
  console.log(`[HTTP ${traceId}] ${req.method} ${req.originalUrl} inicio; content-length=${req.headers["content-length"] || "desconocido"}`);
  req.on("aborted", () => console.error(`[HTTP ${traceId}] solicitud abortada por el cliente después de ${Date.now() - startedAt} ms`));
  res.on("finish", () => console.log(`[HTTP ${traceId}] respuesta ${res.statusCode} en ${Date.now() - startedAt} ms`));
  res.on("close", () => {
    if (!res.writableEnded) console.error(`[HTTP ${traceId}] conexión cerrada antes de terminar la respuesta (${Date.now() - startedAt} ms)`);
  });
  next();
});
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const STORAGE = path.join(ROOT, "storage");
const PROJECTS = path.join(STORAGE, "projects");
const COVERS = path.join(STORAGE, "covers");
const CATALOG = path.join(STORAGE, "catalog.json");
const BOTS = path.join(STORAGE, "bots.json");

for (const dir of [STORAGE, PROJECTS, COVERS, path.join(STORAGE, "tmp")]) fs.mkdirSync(dir, { recursive: true });
const SEED = [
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
];

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.disable("x-powered-by");
app.use(helmet({
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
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

function readBots(){try{return JSON.parse(fs.readFileSync(BOTS,"utf8"));}catch{return [];}}
function writeBots(items){fs.writeFileSync(BOTS,JSON.stringify(items,null,2));}
const backup = require("./backup")(STORAGE);

function safeId(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
    .slice(0, 48) || crypto.randomBytes(4).toString("hex");
}
const SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString("hex");
function sign(value) {
  return crypto.createHmac("sha256", SECRET + (process.env.ADMIN_PASSWORD || "")).update(value).digest("hex");
}
function makeCookie() {
  const value = `admin-${Date.now() + 43200000}`;
  return `ac_admin=${value}.${sign(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}
function isAdmin(req) {
  const raw = (req.headers.cookie || "").split(";").map(x => x.trim()).find(x => x.startsWith("ac_admin="))?.slice(9) || "";
  const [value, mac = ""] = raw.split(".");
  const a = Buffer.from(mac), b = Buffer.from(sign(value));
  return a.length === b.length && crypto.timingSafeEqual(a, b) && Number(value.split("-")[1]) > Date.now();
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: "Inicia sesión para continuar." });
  const origin = req.headers.origin;
  if (req.method !== "GET" && origin && origin.replace(/^https?:\/\//, "") !== req.headers.host) return res.status(403).json({ error: "Origen no permitido." });
  next();
}
const attempts = new Map();
function loginLimit(req, res, next) {
  const now = Date.now(), list = (attempts.get(req.ip) || []).filter(t => now - t < 900000);
  if (list.length >= 8) return res.status(429).json({ error: "Demasiados intentos. Espera 15 minutos." });
  list.push(now); attempts.set(req.ip, list); next();
}
function cleanText(value, max = 180) {
  return String(value || "").trim().replace(/[<>]/g, "").slice(0, max);
}

const upload = multer({ dest: path.join(STORAGE, "tmp"), limits: { fileSize: 35 * 1024 * 1024, files: 22 } });

app.get("/api/config", (req, res) => {
  res.json({
    whatsapp: process.env.WHATSAPP_NUMBER || "51925341295",
    channel: process.env.CHANNEL_URL || "https://whatsapp.com/channel/0029Vb70AoI17EmulAs9Lp3I",
    group: process.env.GROUP_URL || "https://chat.whatsapp.com/JUTbzqEtGb6DjTBSk9ZPI0?s=cl&p=a&iam=2"
  });
});

// Buzón de ideas: el correo se envía desde el servidor, sin abrir Gmail/mail app.
const ideaSendLimits = new Map();
app.post("/api/ideas", async (req, res) => {
  const ip = req.ip || "unknown";
  const now = Date.now();
  const previous = ideaSendLimits.get(ip) || 0;
  if (now - previous < 60_000) return res.status(429).json({ error: "Espera un minuto antes de enviar otro mensaje." });
  const name = cleanText(req.body.name, 80);
  const email = String(req.body.email || "").trim().slice(0, 120);
  const message = String(req.body.message || "").trim().replace(/[<>]/g, "").slice(0, 2500);
  if (!message) return res.status(400).json({ error: "Escribe tu idea o comentario." });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Revisa el correo que escribiste." });
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return res.status(503).json({ error: "El formulario aún necesita configurar el envío SMTP en Render. No se abrió ninguna aplicación de correo." });
  }
  try {
    const smtpPort = Number(process.env.SMTP_PORT || 587);
    if (![465, 587].includes(smtpPort)) {
      return res.status(503).json({ error: "Usa el puerto SMTP 465 o 587 y configura el modo TLS correspondiente." });
    }
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: smtpPort,
      secure: smtpPort === 465,
      connectionTimeout: 12000,
      greetingTimeout: 12000,
      socketTimeout: 20000,
      auth: {
        user: String(process.env.SMTP_USER).trim(),
        pass: String(process.env.SMTP_PASS).replace(/\s+/g, "")
      }
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: "aldomacalopu@gmail.com",
      replyTo: email || undefined,
      subject: "Nueva idea para ALBERT DEV CODE",
      text: `Nuevo mensaje desde ALBERT DEV CODE\n\nNombre: ${name || "No indicado"}\nCorreo: ${email || "No indicado"}\n\nMensaje:\n${message}`
    });
    ideaSendLimits.set(ip, now);
    if (ideaSendLimits.size > 1000) for (const [key, time] of ideaSendLimits) if (now - time > 3_600_000) ideaSendLimits.delete(key);
    res.json({ ok: true });
  } catch (error) {
    // Registrar diagnóstico técnico sin exponer usuario, contraseña ni contenido del mensaje.
    console.error("Error enviando sugerencia:", {
      code: error.code || "UNKNOWN",
      responseCode: error.responseCode || null,
      command: error.command || null,
      message: error.message || "Error desconocido"
    });
    const code = String(error.code || "");
    if (["ETIMEDOUT", "ECONNECTION", "ESOCKET"].includes(code)) {
      return res.status(502).json({ error: "El servidor no pudo conectarse al servicio de correo. Si tu web está en Render Free, Render bloquea los puertos SMTP 465 y 587; no es necesariamente un problema con tu contraseña de aplicación. Necesitarás un plan que permita SMTP o cambiar a un servicio de correo mediante API HTTPS." });
    }
    if (code === "EAUTH" || error.responseCode === 535) {
      return res.status(502).json({ error: "Gmail rechazó la autenticación. Comprueba que SMTP_USER sea tu Gmail y que SMTP_PASS sea la contraseña de aplicación vigente, sin espacios." });
    }
    res.status(502).json({ error: `No se pudo enviar el mensaje (${code || "error SMTP"}). Revisa los Logs de Render para ver el diagnóstico.` });
  }
});

const chatRateLimits = new Map();
const chatSessions = new Map();
const quickReplyCache = new Map();
let geminiKeyCursor = 0;
const DEFAULT_CHANNEL = "https://whatsapp.com/channel/0029Vb70AoI17EmulAs9Lp3I";
const DEFAULT_PHONE = "51925341295";
const normalize = value => String(value || "").toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function routeQuickIntent(message, catalog) {
  const text = normalize(message);
  const channel = process.env.CHANNEL_URL || DEFAULT_CHANNEL;
  const phone = String(process.env.WHATSAPP_NUMBER || DEFAULT_PHONE).replace(/\D/g, "");
  if (/\b(gratis|gratuito|gratuita|free|obtener gratis|conseguir gratis|html gratis)\b/.test(text)) {
    return { reply: `¡Claro! 💜 Los proyectos gratuitos de ALBERT DEV CODE se comparten directamente en nuestro canal oficial de WhatsApp. Entra aquí para conseguirlos: ${channel}`, action: { type: "channel", url: channel, label: "Obtener HTML gratis en el canal" }, products: catalog.filter(p => p.category === "free").slice(0, 3) };
  }
  if (/\b(premium|primion|personalizad[oa]s?|a medida|encargar|comprar|adquirir|quiero uno|hacerme un html|crear un html para mi|precio|pedido)\b/.test(text)) {
    const detail = /personalizad|a medida|encargar|hacerme|crear un html/.test(text) ? "Hola, quiero solicitar un HTML personalizado de ALBERT DEV CODE. Me gustaría explicar mi idea." : "Hola, me interesa un HTML premium de ALBERT DEV CODE. Quisiera consultar disponibilidad y precio.";
    const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(detail)}` : "";
    return { reply: "¡Perfecto! 💜 Para coordinar un HTML premium o personalizado, escríbele directamente a Albert por WhatsApp. Allí podrán conversar sobre tu idea, precio y detalles.", action: url ? { type: "contact", url, label: "Hablar con Albert por WhatsApp" } : null, products: [] };
  }
  if (/\b(hola|buenas|buenos dias|buenas tardes|buenas noches|hey)\b/.test(text) && text.length < 55) {
    return { reply: "¡Hola! 💜 Soy Shirley, la asistente de ALBERT DEV CODE. Puedo ayudarte a encontrar HTML gratuitos, conocer diseños premium o solicitar un proyecto personalizado. ¿Qué te gustaría explorar?", action: null, products: [] };
  }
  if (/\b(canal|whatsapp|donde consigo|donde encuentro)\b/.test(text) && /gratis|html|proyecto|conseguir|obtener/.test(text)) {
    return { reply: `Los HTML gratuitos se publican en nuestro canal oficial. Puedes entrar directamente aquí: ${channel}`, action: { type: "channel", url: channel, label: "Ir al canal de WhatsApp" }, products: catalog.filter(p => p.category === "free").slice(0, 3) };
  }
  return null;
}

function catalogContext(items) {
  return items.slice(0, 24).map(p => `- ${p.title} | categoría: ${p.category} | precio: ${p.price || "Consultar"} | descripción: ${p.description || "Sin descripción"}`).join("\n");
}

// Base de conocimiento viva: relee la página pública, el catálogo y las demos.
// Así Shirley responde con el contenido real publicado, sin entrenar un modelo ni inventar datos.
let pageKnowledgeCache = { at: 0, value: "" };
function getPageKnowledge(catalog) {
  const now = Date.now();
  if (pageKnowledgeCache.value && now - pageKnowledgeCache.at < 30_000) return pageKnowledgeCache.value;
  const cleanHtml = (html) => String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(br|\/p|\/div|\/section|\/article|\/h[1-6]|\/li)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  const pieces = [];
  try { pieces.push("CONTENIDO DE LA PÁGINA PRINCIPAL:\n" + cleanHtml(fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8")).slice(0, 12_000)); } catch {}
  try {
    for (const product of catalog.slice(0, 40)) {
      pieces.push(`PRODUCTO: ${product.title} | categoría: ${product.category} | precio: ${product.price || "Consultar"} | descripción: ${product.description || "Sin descripción"} | demo: ${product.demo || "No disponible"}`);
      const demoPath = typeof product.demo === "string" && product.demo.startsWith("/demos/")
        ? path.join(PROJECTS, path.basename(path.dirname(product.demo)), "index.html") : "";
      if (demoPath && fs.existsSync(demoPath)) pieces.push(`DETALLES DE ${product.title}:\n${cleanHtml(fs.readFileSync(demoPath, "utf8")).slice(0, 1800)}`);
    }
  } catch (error) { console.warn("No se pudo leer una demo para la base de Shirley:", error.message); }
  pageKnowledgeCache = { at: now, value: pieces.join("\n\n").slice(0, 20_000) };
  return pageKnowledgeCache.value;
}

app.post("/api/shirley/chat", async (req, res) => {
  const now = Date.now(); const key = req.ip || "unknown";
  const recent = (chatRateLimits.get(key) || []).filter(t => now - t < 60_000);
  if (recent.length >= 20) return res.status(429).json({ error: "Has enviado varias consultas seguidas. Espera un momento y vuelve a intentarlo." });
  recent.push(now); chatRateLimits.set(key, recent);
  if (chatSessions.size > 500) chatSessions.delete(chatSessions.keys().next().value);
  if (chatRateLimits.size > 2000) chatRateLimits.clear();
  const message = String(req.body.message || "").trim().slice(0, 1200);
  const sessionId = String(req.body.sessionId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 70);
  if (!message || !sessionId) return res.status(400).json({ error: "Escribe tu consulta para continuar." });

  const catalog = readCatalog().filter(p => p.published !== false);
  const quick = routeQuickIntent(message, catalog);
  if (quick) return res.json(quick);
  const cacheKey = normalize(message);
  const cached = (chatSessions.get(sessionId) || []).length === 0 ? quickReplyCache.get(`${sessionId}:${cacheKey}`) : null;
  if (cached && cached.expires > now) return res.json(cached.data);

  // Pool de hasta 8 claves. Se rota entre ellas y solo se pasa a la siguiente
  // cuando Gemini indica cuota/límite agotado (HTTP 429 o RESOURCE_EXHAUSTED).
  // Las claves nunca se envían al navegador ni se escriben en los logs.
  const numberedKeys = Array.from({ length: 8 }, (_, i) => process.env[`GEMINI_API_KEY_${i + 1}`] || "")
    .map(value => value.trim()).filter(Boolean);
  const configuredKeys = [...new Set(numberedKeys)];
  // Compatibilidad con la instalación anterior de una sola clave.
  if (!configuredKeys.length && process.env.GEMINI_API_KEY?.trim()) configuredKeys.push(process.env.GEMINI_API_KEY.trim());
  if (!configuredKeys.length) return res.status(503).json({ error: "Shirley necesita que configures GEMINI_API_KEY_1 a GEMINI_API_KEY_8 en Render." });
  const primaryModel = process.env.GEMINI_MODEL || "gemini-3.6-flash";
  // Modelos alternativos solo se prueban si el identificador principal no existe
  // o no admite generateContent. No se usan para ocultar errores de autenticación.
  const fallbackModels = (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.6-flash,gemini-3.5-flash-lite")
    .split(",").map(x => x.trim()).filter(Boolean);
  const modelsToTry = [...new Set([primaryModel, ...fallbackModels])];
  const history = (chatSessions.get(sessionId) || []).slice(-12);
  const pageKnowledge = getPageKnowledge(catalog);
  const system = `IDENTIDAD Y OBJETIVO\nEres SHIRLEY AI, la asistente virtual de ALBERT DEV CODE. Atiendes a visitantes de esta web y les ayudas a descubrir proyectos digitales, resolver dudas y avanzar con una compra o solicitud. Habla en español natural, amable y profesional.\n\nREGLAS DE CONVERSACIÓN\n1. Responde exactamente a lo que preguntan; no reinicies el saludo en cada mensaje ni repitas el menú de bienvenida.\n2. Ten en cuenta el historial reciente para entender frases como “¿dónde?”, “ese”, “paso algo” o “muéstrame”. Si falta un dato, pregunta solo lo necesario.\n3. Da respuestas completas pero fáciles de leer: normalmente 2 a 5 frases. No cortes palabras ni termines a mitad de una oración. Usa listas breves cuando ayuden.\n4. No inventes productos, precios, características, disponibilidad, enlaces ni políticas. Si un dato no aparece en la información de la página, dilo con claridad.\n5. Cuando pregunten por cartas de amor, busca en el catálogo los proyectos que correspondan y explica cómo verlos u obtenerlos; no respondas con frases genéricas.\n6. Para proyectos gratuitos, comparte el canal oficial: ${process.env.CHANNEL_URL || DEFAULT_CHANNEL}. Para premium o personalizados, ofrece contactar a Albert: https://wa.me/${String(process.env.WHATSAPP_NUMBER || DEFAULT_PHONE).replace(/\D/g, "")}. No confirmes pagos ni pedidos.\n7. Eres la asistente de la web. El bot de WhatsApp es un servicio separado; no afirmes ejecutar sus comandos ni administrar grupos desde aquí.\n8. Si una consulta no tiene relación con la página, responde brevemente y vuelve a ofrecer ayuda sobre ALBERT DEV CODE.\n\nCATÁLOGO ACTUAL PUBLICADO\n${catalogContext(catalog)}\n\nCONTENIDO APRENDIDO DE ESTA VERSIÓN DE LA PÁGINA\n${pageKnowledge}\n\nUsa esta información como fuente prioritaria. La página y el catálogo pueden cambiar; no supongas información que no esté aquí.`;
  try {
    const contents = [...history, { role: "user", parts: [{ text: message }] }];
    let data = null;
    let lastApiError = "";
    let lastStatus = 0;
    const startIndex = geminiKeyCursor % configuredKeys.length;

    // Recorre claves y, ante un modelo no disponible (404), prueba el modelo alternativo.
    // Una clave inválida o sin permiso tampoco bloquea las otras siete.
    outer: for (const modelName of modelsToTry) {
      for (let attempt = 0; attempt < configuredKeys.length; attempt++) {
        const keyIndex = (startIndex + attempt) % configuredKeys.length;
        const apiKey = configuredKeys[keyIndex];
        let upstream;
        try {
          upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`, {
            method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: 700, temperature: 0.45 } }),
            signal: AbortSignal.timeout(25_000)
          });
        } catch (networkError) {
          console.error("No se pudo contactar Gemini:", networkError.message);
          return res.status(504).json({ error: "No se pudo alcanzar el servicio de IA. Revisa la conexión del servidor e inténtalo nuevamente." });
        }
        const responseData = await upstream.json().catch(() => ({}));
        if (upstream.ok) {
          data = responseData;
          geminiKeyCursor = (keyIndex + 1) % configuredKeys.length;
          break outer;
        }
        const apiStatus = String(responseData.error?.status || "").toUpperCase();
        const apiMessage = String(responseData.error?.message || "Error desconocido de Gemini");
        lastStatus = upstream.status;
        lastApiError = apiMessage;
        const quotaExceeded = upstream.status === 429 || apiStatus === "RESOURCE_EXHAUSTED" || /quota|rate.?limit|resource.?exhausted/i.test(apiMessage);
        const authOrPermission = upstream.status === 401 || upstream.status === 403 || /api key not valid|invalid api key|permission.?denied|key not valid/i.test(apiMessage);
        const modelUnavailable = upstream.status === 404 || /model.*(not found|not available|does not exist)|not supported for generateContent/i.test(apiMessage);
        if (quotaExceeded || authOrPermission || upstream.status >= 500) {
          console.warn(`Gemini key slot ${keyIndex + 1} failed (${upstream.status}); trying another configured key.`);
          continue;
        }
        if (modelUnavailable) {
          console.warn(`Gemini model ${modelName} is unavailable; trying configured fallback model.`);
          break;
        }
        console.error("Gemini API request rejected:", upstream.status, apiMessage);
        return res.status(502).json({ error: `Gemini rechazó la consulta (${upstream.status}). Revisa el modelo y la configuración de la API en Render.` });
      }
      // Si todas las claves fallaron por cuota/autorización/servidor, se permite
      // intentar el siguiente modelo; si fue 404, también se continúa al alternativo.
    }
    if (!data) {
      console.error(`Gemini no respondió con ninguna combinación de modelo/clave. Último estado: ${lastStatus}.`, lastApiError);
      if (lastStatus === 401 || lastStatus === 403) return res.status(503).json({ error: "Gemini rechazó todas las claves configuradas. Comprueba que sean válidas y que tengan acceso a Gemini API." });
      if (lastStatus === 429) return res.status(503).json({ error: "Todas las claves Gemini configuradas alcanzaron su límite de uso. Inténtalo más tarde." });
      return res.status(503).json({ error: "Shirley no pudo obtener respuesta de Gemini. Revisa GEMINI_MODEL y las claves configuradas en Render." });
    }

    const reply = String(data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("\n") || "").trim();
    if (!reply) return res.status(502).json({ error: "Gemini no devolvió una respuesta. Inténtalo otra vez." });
    chatSessions.set(sessionId, [...history, { role: "user", parts: [{ text: message }] }, { role: "model", parts: [{ text: reply }] }].slice(-10));
    const lower = normalize(reply);
    const mentionedProducts = catalog.filter(p => p.title && lower.includes(normalize(p.title))).slice(0, 4).map(p => ({
      id: String(p.id || ""), title: String(p.title || "").slice(0, 90), description: String(p.description || "").slice(0, 220), category: p.category,
      price: String(p.price || "Consultar").slice(0, 40), cover: String(p.cover || ""), demo: String(p.demo || "")
    }));
    const payload = { reply, products: mentionedProducts };
    quickReplyCache.set(`${sessionId}:${cacheKey}`, { data: payload, expires: now + 2 * 60_000 });
    if (quickReplyCache.size > 250) {
      for (const [k, v] of quickReplyCache) if (v.expires <= now) quickReplyCache.delete(k);
      if (quickReplyCache.size > 300) quickReplyCache.delete(quickReplyCache.keys().next().value);
    }
    res.json(payload);
  } catch (error) {
    console.error("Error conectando con Gemini para SHIRLEY:", error.message);
    res.status(504).json({ error: "La respuesta está tardando más de lo esperado. Vuelve a intentarlo." });
  }
});

app.get("/api/products", (req, res) => {
  const items = readCatalog().filter(p => p.published !== false);
  res.json(items);
});

app.post("/api/admin/login", loginLimit, (req, res) => {
  const password = String(req.body.password || "");
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: "Falta configurar ADMIN_PASSWORD en las variables de entorno." });
  }
  const a = Buffer.from(password);
  const b = Buffer.from(process.env.ADMIN_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Contraseña incorrecta." });
  }
  res.setHeader("Set-Cookie", makeCookie());
  res.json({ ok: true });
});

app.post("/api/admin/logout", (req, res) => {
  res.setHeader("Set-Cookie", "ac_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/admin/products", requireAdmin, (req, res) => res.json(readCatalog()));

app.post("/api/admin/products", requireAdmin, (req, res, next) => {
  console.log(`[Subida ${req.traceId}] autenticación correcta; iniciando recepción multipart.`);
  upload.fields([
    { name: "project", maxCount: 1 },
    { name: "cover", maxCount: 1 },
    { name: "assets", maxCount: 20 }
  ])(req, res, error => {
    if (error) {
      console.error(`[Subida ${req.traceId}] error de Multer:`, error.stack || error);
      const message = error.code === "LIMIT_FILE_SIZE"
        ? "El archivo supera el límite permitido de 35 MB."
        : error.message || "No se pudieron recibir los archivos.";
      return res.status(400).json({ error: message });
    }
    const project = req.files?.project?.[0];
    const cover = req.files?.cover?.[0];
    console.log(`[Subida ${req.traceId}] recepción multipart completa; HTML/ZIP=${project ? `${project.originalname} (${project.size} bytes)` : "no adjunto"}; portada=${cover ? `${cover.originalname} (${cover.size} bytes)` : "no adjunta"}.`);
    next();
  });
}, async (req, res) => {
  const projectFile = req.files?.project?.[0];
  const coverFile = req.files?.cover?.[0];

  const title = cleanText(req.body.title, 90);
  const description = cleanText(req.body.description, 500);
  const category = ["free", "premium", "custom"].includes(req.body.category) ? req.body.category : "free";
  const price = cleanText(req.body.price, 30);
  const assets = req.files?.assets || [];
  res.on("close", () => [projectFile, coverFile, ...assets].forEach(f => f && fs.rm(f.path, { force: true }, () => {})));
  if (!title) return res.status(400).json({ error: "Escribe el nombre del producto." });
  if (category !== "custom" && !projectFile) return res.status(400).json({ error: "Para proyectos gratuitos o premium, selecciona un archivo .html o .zip." });

  const id = `${safeId(title)}-${crypto.randomBytes(3).toString("hex")}`;
  const destination = path.join(PROJECTS, id);

  try {
    console.log(`[Subida ${req.traceId}] procesando producto ${id}; categoría=${category}.`);
    if (projectFile) {
      fs.mkdirSync(destination, { recursive: true });
    const original = projectFile.originalname.toLowerCase();
    const start = fs.readFileSync(projectFile.path).subarray(0, 600).toString("utf8");
    if (/\.html?$/.test(original) || /^\uFEFF?\s*(<!--[\s\S]*?-->\s*)*<(!doctype html|html)/i.test(start)) {
      fs.copyFileSync(projectFile.path, path.join(destination, "index.html"));
      console.log(`[Subida ${req.traceId}] HTML guardado en almacenamiento local (${projectFile.size} bytes).`);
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
      let real = 0;
      for (const entry of entries) {
        if (entry.isDirectory) continue;
        const target = path.resolve(destination, entry.entryName.replace(/\\/g, "/"));
        if (!target.startsWith(destination + path.sep)) throw new Error("El ZIP contiene una ruta no permitida.");
        const data = entry.getData();
        if ((real += data.length) > 80 * 1024 * 1024) throw new Error("El proyecto descomprimido supera 80 MB.");
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, data);
      }
      console.log(`[Subida ${req.traceId}] ZIP extraído; ${entries.length} entradas.`);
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
    const warnings = [];
    if (projectFile) {
      for (const f of assets) {
        const name = path.basename(Buffer.from(f.originalname, "latin1").toString("utf8"));
        if (name.startsWith(".") || name.toLowerCase() === "index.html") continue;
        fs.copyFileSync(f.path, path.join(destination, name));
      }
      const html = fs.readFileSync(path.join(destination, "index.html"), "utf8");
      for (const [, ref] of html.matchAll(/(?:\bsrc\s*=\s*|new Audio\(\s*)["']([^"'<>]{1,200}\.(?:mp3|m4a|ogg|wav|aac|mp4|webm|png|jpe?g|gif|webp))["']/gi)) {
        if (/^(https?:|data:|blob:|\/\/)/i.test(ref)) continue;
        let local = ref; try { local = decodeURIComponent(ref); } catch {}
        if (/^(file:|content:)/i.test(ref) || !fs.existsSync(path.resolve(destination, local))) warnings.push(ref.slice(0, 120));
      }
    }
    let cover = "";
    if (coverFile) {
      const ext = path.extname(coverFile.originalname).toLowerCase();
      if (![".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(ext)) throw new Error("La portada debe ser PNG, JPG, WEBP o GIF.");
      const coverName = `${id}${ext}`;
      fs.copyFileSync(coverFile.path, path.join(COVERS, coverName));
      cover = `/media/covers/${coverName}`;
      console.log(`[Subida ${req.traceId}] portada guardada.`);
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
    console.log(`[Subida ${req.traceId}] catálogo actualizado; demo=${item.demo || "sin demo"}.`);
    // Responder al navegador inmediatamente: la subida del HTML ya quedó guardada
    // en el almacenamiento local. La sincronización con GitHub continúa en segundo plano.
    res.status(201).json({
      ok: true,
      product: item,
      warnings: [...new Set(warnings)],
      github: { synced: false, pending: true, reason: "Proyecto recibido. Sincronizando copia en GitHub en segundo plano." }
    });
    console.log(`[Subida ${req.traceId}] respuesta 201 enviada al navegador.`);
    setImmediate(async () => {
      try {
        console.log(`[GitHub ${req.traceId}] comienza sincronización en segundo plano.`);
        const result = await backup.sync();
        if (result.synced) console.log(`[GitHub ${req.traceId}] proyecto ${id} sincronizado correctamente.`);
        else console.warn(`[GitHub ${req.traceId}] proyecto ${id}: ${result.reason || "sin sincronización"}`);
      } catch (error) {
        console.error(`[GitHub ${req.traceId}] error al sincronizar proyecto ${id}:`, error.stack || error);
      }
    });
  } catch (error) {
    console.error(`[Subida ${req.traceId}] fallo durante el procesamiento:`, error.stack || error);
    fs.rmSync(destination, { recursive: true, force: true });
    if (!res.headersSent) res.status(400).json({ error: error.message || "No se pudo procesar el proyecto." });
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

app.patch("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const catalog = readCatalog();
  const item = catalog.find(p => p.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Producto no encontrado." });
  if (typeof req.body.published === "boolean") item.published = req.body.published;
  if (req.body.title !== undefined) item.title = cleanText(req.body.title, 90);
  if (req.body.description !== undefined) item.description = cleanText(req.body.description, 500);
  if (req.body.price !== undefined) item.price = cleanText(req.body.price, 30);
  writeCatalog(catalog);
  const github=await backup.sync().catch(error=>({synced:false,reason:error.message}));
  res.json({ ok: true, product: item, github });
});

app.delete("/api/admin/products/:id", requireAdmin, async (req, res) => {
  const catalog = readCatalog();
  const item = catalog.find(p => p.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Producto no encontrado." });
  writeCatalog(catalog.filter(p => p.id !== item.id));
  const removed = [`projects/${item.id}/`, ...(item.cover ? [`covers/${path.basename(item.cover)}`] : [])];
  fs.rmSync(path.join(PROJECTS, item.id), { recursive: true, force: true });
  if (item.cover) {
    const coverPath = path.join(ROOT, "public", item.cover.replace(/^\//, ""));
    try { fs.unlinkSync(coverPath); } catch {}
    const storedCover = path.join(COVERS, path.basename(item.cover));
    try { fs.unlinkSync(storedCover); } catch {}
  }
  const github=await backup.sync(removed).catch(error=>({synced:false,reason:error.message}));
  res.json({ ok: true, github });
});

app.get("/api/admin/status",requireAdmin,(req,res)=>res.json(backup.status));
app.get("/api/bots",(req,res)=>res.json(readBots()));
app.get("/api/admin/bots",requireAdmin,(req,res)=>res.json(readBots()));
app.post("/api/admin/bots",requireAdmin,upload.none(),async(req,res)=>{
  const name=cleanText(req.body.name,60);if(!name)return res.status(400).json({error:"Escribe el nombre del bot."});
  const bot={id:`${safeId(name)}-${crypto.randomBytes(3).toString("hex")}`,name,description:cleanText(req.body.description,350),status:cleanText(req.body.status,35)||"DISPONIBLE",url:String(req.body.url||"").trim().slice(0,300)};
  if(bot.url&&!/^https:\/\//i.test(bot.url))return res.status(400).json({error:"El enlace debe comenzar con https://"});
  const bots=readBots();bots.push(bot);writeBots(bots);const github=await backup.sync().catch(error=>({synced:false,reason:error.message}));res.json({ok:true,bot,github});
});
app.delete("/api/admin/bots/:id",requireAdmin,async(req,res)=>{const bots=readBots();const next=bots.filter(b=>b.id!==req.params.id);if(next.length===bots.length)return res.status(404).json({error:"Bot no encontrado."});writeBots(next);const github=await backup.sync().catch(error=>({synced:false,reason:error.message}));res.json({ok:true,github});});

app.use("/media/covers", express.static(COVERS), (req, res) => res.sendStatus(404));
app.use("/demos", demo(express, PROJECTS, (id, req) => isAdmin(req) || readCatalog().find(p => p.id === id)?.published !== false));

app.get("/health", (req, res) => res.json({ ok: true }));
app.use((req, res) => res.sendFile(path.join(ROOT, "public", "index.html")));

function seed() {
  if (!fs.existsSync(BOTS)) fs.writeFileSync(BOTS, "[]");
  if (!fs.existsSync(CATALOG)) writeCatalog(SEED);
}
backup.restore().then(() => { seed(); app.listen(PORT, () => console.log(`ALBERT DEV CODE activo en puerto ${PORT}`)); });
