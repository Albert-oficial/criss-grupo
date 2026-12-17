const grid = document.getElementById("productGrid");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const filters = document.getElementById("filters");
const modal = document.getElementById("previewModal");
const frame = document.getElementById("previewFrame");
const toast = document.getElementById("toast");
let products = [], activeFilter = "free", config = {};

const labels = { free: "GRATUITO", premium: "PREMIUM", custom: "PERSONALIZADO" };
const names = { free: "Proyecto gratuito", premium: "Proyecto premium", custom: "Diseño personalizado" };
function escapeHTML(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function notify(message) {
  toast.textContent = message; toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}
function waLink(product) {
  if (product.category === "free") return config.channel || "https://whatsapp.com/channel/0029Vb70AoI17EmulAs9Lp3I";
  const number = (config.whatsapp || "51925341295").replace(/\D/g, "");
  if (!number) return "";
  const message = product.category === "custom"
    ? `Hola, quiero solicitar un HTML personalizado: "${product.title}". Me gustaría explicar mi idea.`
    : `Hola, me interesa el HTML premium "${product.title}" de ALBERT DEV CODE. ¿Me puedes informar sobre precio y disponibilidad?`;
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
function render() {
  const query = searchInput.value.trim().toLowerCase();
  const visible = products.filter(p =>
    (activeFilter === "all" || p.category === activeFilter) &&
    `${p.title} ${p.description}`.toLowerCase().includes(query)
  );
  grid.innerHTML = visible.map(p => `
    <article class="product-card">
      <div class="product-cover">
        ${p.cover ? `<img src="${escapeHTML(p.cover)}" alt="${escapeHTML(p.title)}" loading="lazy">` : `<div class="cover-placeholder">A<span>.</span></div>`}
        <span class="product-badge">${labels[p.category] || "PROYECTO"}</span>
      </div>
      <div class="product-info">
        <span class="product-category">${names[p.category] || "Digital"}</span>
        <h3>${escapeHTML(p.title)}</h3>
        <p>${escapeHTML(p.description || "Descubre este proyecto digital de ALBERT DEV CODE.")}</p>
        <div class="product-bottom"><span class="price">${p.category === "free" ? "Gratis" : escapeHTML(p.price || "Consultar")}</span>
          <div class="product-actions">${p.demo ? `<button class="mini-btn primary" data-preview="${escapeHTML(p.id)}">Ver demo ↗</button>` : ""}<a class="mini-btn ${p.demo ? "" : "primary"}" href="${waLink(p) || '#contacto'}" target="_blank" rel="noopener">${p.category === "free" ? "Obtener gratis ↗" : p.category === "custom" ? "Solicitar diseño ↗" : "Consultar premium ↗"}</a></div>
        </div>
      </div>
    </article>`).join("");
  emptyState.hidden = visible.length !== 0;
  grid.style.display = visible.length ? "grid" : "none";
}
async function load() {
  try {
    const [p, c, b] = await Promise.all([fetch("/api/products"), fetch("/api/config"), fetch("/api/bots")]);
    products = await p.json(); config = await c.json();
    const bots = await b.json();
    const botsGrid = document.getElementById("botsGrid");
    if (botsGrid && bots.length) botsGrid.insertAdjacentHTML("beforeend", bots.map(bot => `<article class="bot-show-card"><div class="bot-symbol">✦</div><div><span class="bot-status">${escapeHTML(bot.status || "DISPONIBLE")}</span><h3>${escapeHTML(bot.name)}</h3><p>${escapeHTML(bot.description || "Asistente de ALBERT DEV CODE.")}</p>${bot.url ? `<a class="mini-btn primary" href="${escapeHTML(bot.url)}" target="_blank" rel="noopener">Conocer bot ↗</a>` : ""}</div></article>`).join(""));
    if (config.group) { const group=document.getElementById("groupBtn"); if(group){group.href=config.group;group.hidden=false;} }
    render();
    const phone = (config.whatsapp || "").replace(/\D/g, "");
    const generalWa = phone ? `https://wa.me/${phone}?text=${encodeURIComponent("Hola, quiero información sobre ALBERT DEV CODE.")}` : "#";
    document.getElementById("whatsappBtn").href = generalWa;

  } catch {
    grid.innerHTML = '<div class="loading-card">No se pudo cargar el catálogo. Inténtalo nuevamente.</div>';
  }
}
function showView(index, button) {
  const previous = Number(document.querySelector(".catalog-tab.active")?.dataset.view || 0);
  filters.querySelectorAll(".catalog-tab").forEach(b => {
    const on = b === button; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on));
  });
  const track = document.getElementById("catalogTrack");
  // Las tres categorías comparten el primer panel; Bots y Contacto ocupan los paneles 2 y 3.
  // Antes se desplazaba por el índice del botón y eso mostraba Contacto al elegir A medida.
  const panelIndex = index < 3 ? 0 : index - 2;
  track.style.transform = `translateX(-${panelIndex * 20}%)`;
  track.classList.remove("moving-left", "moving-right");
  void track.offsetWidth;
  track.classList.add(index >= previous ? "moving-right" : "moving-left");
  const catalog = document.querySelector(".product-view");
  catalog?.classList.toggle("is-current", index < 3);
  document.querySelector(".bots-view")?.classList.toggle("is-current", index === 3);
  document.querySelector(".contact-view")?.classList.toggle("is-current", index === 4);
  if (index < 3) {
    const order = ["free", "premium", "custom"];
    activeFilter = order[index];
    const headings = {
      free:["COLECCIÓN GRATUITA","Proyectos gratuitos","Explora las creaciones que puedes obtener sin costo."],
      premium:["COLECCIÓN PREMIUM","Diseños premium","Proyectos exclusivos. Consulta disponibilidad y precio."],
      custom:["DISEÑOS A TU MEDIDA","Proyectos personalizados","Cuéntanos tu idea y crearemos una experiencia especialmente para ti."]
    };
    const h = headings[activeFilter];
    document.getElementById("catalogEyebrow").textContent=h[0];
    document.getElementById("catalogHeading").textContent=h[1];
    document.getElementById("catalogDescription").textContent=h[2];
    render();
  }
}
filters.addEventListener("click", e => {
  const btn = e.target.closest(".catalog-tab"); if (!btn) return;
  showView(Number(btn.dataset.view), btn);
});
searchInput.addEventListener("input", render);
document.querySelectorAll('a[href="#contacto"]').forEach(link => link.addEventListener("click", e => { e.preventDefault(); const b=filters.querySelector('[data-view="4"]'); showView(4,b); document.getElementById("catalogo").scrollIntoView({behavior:"smooth",block:"start"}); }));
document.querySelectorAll('a[href="#gratuitos"]').forEach(link => link.addEventListener("click", e => { e.preventDefault(); const b=filters.querySelector('[data-view="0"]'); showView(0,b); document.getElementById("catalogo").scrollIntoView({behavior:"smooth",block:"start"}); }));
document.querySelectorAll("[data-jump]").forEach(link => link.addEventListener("click", () => { const target=link.dataset.jump; const button=filters?.querySelector(`[data-filter="${target}"]`); if(button) button.click(); }));
const ideaForm=document.getElementById("ideaForm");
ideaForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const button=document.getElementById("ideaSubmit"), status=document.getElementById("ideaStatus");
  const payload={
    name:document.getElementById("ideaName")?.value.trim() || "",
    email:document.getElementById("ideaEmail")?.value.trim() || "",
    message:document.getElementById("ideaMessage")?.value.trim() || ""
  };
  if(!payload.message) return;
  button.disabled=true; button.textContent="Enviando...";
  status.textContent="Enviando tu mensaje de forma segura...";
  try {
    const response=await fetch("/api/ideas",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const result=await response.json();
    if(!response.ok) throw new Error(result.error || "No se pudo enviar el mensaje.");
    ideaForm.reset(); status.textContent="¡Mensaje enviado! Gracias por compartir tu idea. 💜";
    notify("Tu mensaje fue enviado correctamente.");
  } catch(error) {
    status.textContent=error.message || "No se pudo enviar. Inténtalo nuevamente más tarde.";
  } finally { button.disabled=false; button.textContent="Enviar desde la página ↗"; }
});

grid.addEventListener("click", e => {
  const btn = e.target.closest("[data-preview]"); if (!btn) return;
  const product = products.find(p => p.id === btn.dataset.preview); if (!product) return;
  document.getElementById("modalTitle").textContent = product.title;
  frame.src = "about:blank";
  requestAnimationFrame(() => { frame.src = product.demo; });
  const link = waLink(product);
  const contact = document.getElementById("previewContact");
  contact.href = link || "#contacto";
  contact.style.display = link ? "" : "none";
  modal.classList.add("open"); modal.setAttribute("aria-hidden", "false");
});
function closePreview() {
  modal.classList.remove("open"); modal.setAttribute("aria-hidden", "true"); frame.src = "about:blank";
  document.querySelector(".preview-stage").classList.remove("mobile");
  document.getElementById("desktopView").classList.add("active");
  document.getElementById("mobileView").classList.remove("active");
}
document.getElementById("reloadDemo").addEventListener("click", () => { frame.src = frame.src; });
document.getElementById("fullDemo").addEventListener("click", () => document.querySelector(".preview-stage").requestFullscreen?.());
document.querySelector(".bot-chat-trigger")?.addEventListener("click", () => document.getElementById("shirleyChatLaunch").click());
grid.addEventListener("pointermove", e => { const card = e.target.closest(".product-card"); if (!card) return; const r = card.getBoundingClientRect(); card.style.setProperty("--x", `${e.clientX - r.left}px`); card.style.setProperty("--y", `${e.clientY - r.top}px`); });
document.getElementById("closeModal").addEventListener("click", closePreview);
modal.addEventListener("click", e => { if (e.target === modal) closePreview(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closePreview(); });
document.getElementById("desktopView").addEventListener("click", () => {
  document.querySelector(".preview-stage").classList.remove("mobile");
  document.getElementById("desktopView").classList.add("active"); document.getElementById("mobileView").classList.remove("active");
});
document.getElementById("mobileView").addEventListener("click", () => {
  document.querySelector(".preview-stage").classList.add("mobile");
  document.getElementById("mobileView").classList.add("active"); document.getElementById("desktopView").classList.remove("active");
});
document.getElementById("year").textContent = new Date().getFullYear();

load();
// Chat web integrado con SHIRLEY AI (la clave nunca se expone al navegador).
(() => {
  const launch = document.getElementById("shirleyChatLaunch");
  const panel = document.getElementById("shirleyChat");
  const close = document.getElementById("shirleyChatClose");
  const form = document.getElementById("shirleyChatForm");
  const input = document.getElementById("shirleyChatInput");
  const messages = document.getElementById("shirleyChatMessages");
  if (!launch || !panel || !form) return;
  // Botón flotante arrastrable: permite apartarlo del acceso al panel administrativo.
  const savedPos = (() => { try { return JSON.parse(localStorage.getItem("ac_shirley_position") || "null"); } catch { return null; } })();
  const applyPos = (x, y) => {
    const maxX = Math.max(8, window.innerWidth - launch.offsetWidth - 8);
    const maxY = Math.max(8, window.innerHeight - launch.offsetHeight - 8);
    x = Math.min(maxX, Math.max(8, x)); y = Math.min(maxY, Math.max(8, y));
    launch.style.left = `${x}px`; launch.style.top = `${y}px`; launch.style.right = "auto"; launch.style.bottom = "auto";
    panel.style.left = `${Math.min(Math.max(8, x + launch.offsetWidth - panel.offsetWidth), window.innerWidth - panel.offsetWidth - 8)}px`;
    panel.style.top = `${Math.max(8, y - panel.offsetHeight - 12)}px`; panel.style.right = "auto"; panel.style.bottom = "auto";
    try { localStorage.setItem("ac_shirley_position", JSON.stringify({x,y})); } catch {}
  };
  if (savedPos && Number.isFinite(savedPos.x) && Number.isFinite(savedPos.y)) applyPos(savedPos.x, savedPos.y);
  let dragStart = null, moved = false;
  launch.addEventListener("pointerdown", e => { if (e.button !== 0) return; dragStart = {x:e.clientX,y:e.clientY,left:launch.getBoundingClientRect().left,top:launch.getBoundingClientRect().top}; moved = false; launch.setPointerCapture(e.pointerId); });
  launch.addEventListener("pointermove", e => { if (!dragStart) return; const dx=e.clientX-dragStart.x, dy=e.clientY-dragStart.y; if (Math.abs(dx)+Math.abs(dy)>7) moved=true; if (moved) applyPos(dragStart.left+dx, dragStart.top+dy); });
  launch.addEventListener("pointerup", () => { if (moved) setTimeout(()=>{ moved=false; },80); dragStart=null; });
  window.addEventListener("resize", () => { if (launch.style.left) applyPos(parseFloat(launch.style.left)||8, parseFloat(launch.style.top)||8); });
  let sessionId = localStorage.getItem("ac_shirley_session");
  if (!sessionId) { sessionId = (crypto.randomUUID ? crypto.randomUUID() : `web-${Date.now()}-${Math.random().toString(36).slice(2)}`); localStorage.setItem("ac_shirley_session", sessionId); }
  const removeRawLinks = (value) => String(value || "")
    .replace(/\bhttps?:\/\/[^\s<>()]+/gi, "")
    .replace(/\bwww\.[^\s<>()]+/gi, "")
    .replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const add = (text, who) => { const el = document.createElement("div"); el.className = `chat-bubble ${who === "user" ? "user-bubble" : "shirley-bubble"}`; el.textContent = who === "user" ? text : removeRawLinks(text); messages.appendChild(el); messages.scrollTop = messages.scrollHeight; return el; };
  const addProductCards = (items) => {
    if (!Array.isArray(items) || !items.length) return;
    const wrap = document.createElement("div"); wrap.className = "chat-product-list";
    items.slice(0, 4).forEach((p) => {
      const card = document.createElement("article"); card.className = "chat-product-card";
      if (p.cover && /^\/(?!\/)/.test(p.cover)) { const img = document.createElement("img"); img.src = p.cover; img.alt = p.title || "Proyecto ALBERT DEV CODE"; img.loading = "lazy"; card.appendChild(img); }
      const info = document.createElement("div"); info.className = "chat-product-info";
      const title = document.createElement("strong"); title.textContent = p.title || "Proyecto ALBERT DEV CODE";
      const desc = document.createElement("p"); desc.textContent = p.description || "Conoce este proyecto de ALBERT DEV CODE.";
      const price = document.createElement("small"); price.textContent = p.category === "free" ? "GRATUITO" : (p.price || "Consultar");
      info.append(title, desc, price); card.appendChild(info);
      if (p.demo && /^\/(?!\/)/.test(p.demo)) { const btn = document.createElement("button"); btn.type = "button"; btn.className = "chat-product-open"; btn.textContent = "Ver proyecto"; btn.addEventListener("click", () => { const modal = document.getElementById("previewModal"); const frame = document.getElementById("previewFrame"); const heading = document.getElementById("modalTitle"); if (modal && frame) { heading.textContent = p.title || "Proyecto"; frame.src = p.demo; modal.classList.add("open"); modal.setAttribute("aria-hidden", "false"); } }); card.appendChild(btn); }
      wrap.appendChild(card);
    });
    messages.appendChild(wrap); messages.scrollTop = messages.scrollHeight;
  };
  const addAction = (action) => {
    if (!action || !action.url) return;
    const link = document.createElement("a"); link.className = "chat-contact-action";
    link.href = action.url; link.target = "_blank"; link.rel = "noopener noreferrer";
    link.textContent = action.label || (action.type === "channel" ? "Ir al canal de WhatsApp" : "Hablar con Albert por WhatsApp");
    messages.appendChild(link); messages.scrollTop = messages.scrollHeight;
  };
  launch.addEventListener("click", (e) => { if (moved) { e.preventDefault(); moved=false; return; } panel.hidden = false; launch.hidden = true; document.body.classList.add("chat-open");
    if (window.innerWidth > 760) requestAnimationFrame(() => { const x = parseFloat(launch.style.left); const y = parseFloat(launch.style.top); if (Number.isFinite(x) && Number.isFinite(y)) { panel.style.left = `${Math.min(Math.max(8, x + launch.offsetWidth - panel.offsetWidth), window.innerWidth - panel.offsetWidth - 8)}px`; panel.style.top = `${Math.max(8, y - panel.offsetHeight - 12)}px`; } });
    if (window.innerWidth > 760) input.focus(); });
  const closeChat = () => { panel.hidden = true; launch.hidden = false; document.body.classList.remove("chat-open"); input.blur(); };
  close.addEventListener("click", closeChat);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) closeChat(); });
  const updateChatViewport = () => { if (window.visualViewport && window.innerWidth <= 760) document.documentElement.style.setProperty("--chat-vh", `${window.visualViewport.height}px`); };
  window.visualViewport?.addEventListener("resize", updateChatViewport); window.visualViewport?.addEventListener("scroll", updateChatViewport); window.addEventListener("resize", updateChatViewport); updateChatViewport();
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); const message = input.value.trim(); if (!message) return;
    add(message, "user"); input.value = ""; input.disabled = true;
    const typing = document.createElement("div"); typing.className = "chat-typing"; typing.textContent = "Shirley está escribiendo…"; messages.appendChild(typing); messages.scrollTop = messages.scrollHeight;
    try {
      const response = await fetch("/api/shirley/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, sessionId }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "No pude responder en este momento.");
      const rawReply = String(data.reply || "No recibí una respuesta. Inténtalo otra vez.");
      add(rawReply, "shirley");
      addProductCards(data.products);
      addAction(data.action);
      if (!data.action && /\bhttps?:\/\/|\bwww\./i.test(rawReply)) {
        const phone = String(config.whatsapp || "").replace(/\D/g, "");
        if (phone) { const contact = document.createElement("a"); contact.className = "chat-contact-action"; contact.href = `https://wa.me/${phone}?text=${encodeURIComponent("Hola, necesito ayuda con ALBERT DEV CODE.")}`; contact.target = "_blank"; contact.rel = "noopener"; contact.textContent = "Contactar con el equipo"; messages.appendChild(contact); messages.scrollTop = messages.scrollHeight; }
      }
    } catch (error) { add(error.message || "No pude conectar con Shirley. Inténtalo más tarde.", "shirley"); }
    finally { typing.remove(); input.disabled = false; input.focus(); }
  });
})();
