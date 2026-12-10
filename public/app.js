const grid = document.getElementById("productGrid");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const filters = document.getElementById("filters");
const modal = document.getElementById("previewModal");
const frame = document.getElementById("previewFrame");
const toast = document.getElementById("toast");
let products = [], activeFilter = "all", config = {};

const labels = { free: "GRATUITO", premium: "PREMIUM", custom: "PERSONALIZADO" };
const names = { free: "Proyecto gratuito", premium: "Proyecto premium", custom: "A pedido" };
function escapeHTML(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function notify(message) {
  toast.textContent = message; toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}
function waLink(product) {
  const number = (config.whatsapp || "").replace(/\D/g, "");
  if (!number) return "";
  const message = `Hola, me interesa "${product.title}" de ALBERT CODE. ¿Me puedes dar más información?`;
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
        <p>${escapeHTML(p.description || "Descubre este proyecto digital de ALBERT CODE.")}</p>
        <div class="product-bottom"><span class="price">${p.category === "free" ? "Gratis" : escapeHTML(p.price || "Consultar")}</span>
          <div class="product-actions"><button class="mini-btn primary" data-preview="${escapeHTML(p.id)}">Ver demo ↗</button><a class="mini-btn" href="${waLink(p) || '#contacto'}" ${waLink(p) ? 'target="_blank" rel="noopener"' : ''}>Consultar</a></div>
        </div>
      </div>
    </article>`).join("");
  emptyState.hidden = visible.length !== 0;
  grid.style.display = visible.length ? "grid" : "none";
}
async function load() {
  try {
    const [p, c] = await Promise.all([fetch("/api/products"), fetch("/api/config")]);
    products = await p.json(); config = await c.json();
    render();
    const phone = (config.whatsapp || "").replace(/\D/g, "");
    const generalWa = phone ? `https://wa.me/${phone}?text=${encodeURIComponent("Hola, quiero información sobre ALBERT CODE.")}` : "#";
    document.getElementById("whatsappBtn").href = generalWa;
    document.getElementById("heroWhatsApp").href = generalWa;
    document.getElementById("communityHint").hidden = Boolean(config.channel || config.group);
    for (const [id, url] of [["channelBtn", config.channel], ["groupBtn", config.group]]) {
      const el = document.getElementById(id);
      if (url) { el.href = url; el.hidden = false; }
    }
  } catch {
    grid.innerHTML = '<div class="loading-card">No se pudo cargar el catálogo. Inténtalo nuevamente.</div>';
  }
}
filters.addEventListener("click", e => {
  const btn = e.target.closest("[data-filter]"); if (!btn) return;
  activeFilter = btn.dataset.filter;
  filters.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === btn));
  render();
});
searchInput.addEventListener("input", render);
grid.addEventListener("click", e => {
  const btn = e.target.closest("[data-preview]"); if (!btn) return;
  const product = products.find(p => p.id === btn.dataset.preview); if (!product) return;
  document.getElementById("modalTitle").textContent = product.title;
  frame.src = product.demo;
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
  let sessionId = localStorage.getItem("ac_shirley_session");
  if (!sessionId) { sessionId = (crypto.randomUUID ? crypto.randomUUID() : `web-${Date.now()}-${Math.random().toString(36).slice(2)}`); localStorage.setItem("ac_shirley_session", sessionId); }
  const add = (text, who) => { const el = document.createElement("div"); el.className = `chat-bubble ${who === "user" ? "user-bubble" : "shirley-bubble"}`; el.textContent = text; messages.appendChild(el); messages.scrollTop = messages.scrollHeight; return el; };
  launch.addEventListener("click", () => { panel.hidden = false; launch.hidden = true; input.focus(); });
  close.addEventListener("click", () => { panel.hidden = true; launch.hidden = false; });
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); const message = input.value.trim(); if (!message) return;
    add(message, "user"); input.value = ""; input.disabled = true;
    const typing = document.createElement("div"); typing.className = "chat-typing"; typing.textContent = "Shirley está escribiendo…"; messages.appendChild(typing); messages.scrollTop = messages.scrollHeight;
    try {
      const response = await fetch("/api/shirley/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, sessionId }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || "No pude responder en este momento.");
      add(data.reply || "No recibí una respuesta. Inténtalo otra vez.", "shirley");
    } catch (error) { add(error.message || "No pude conectar con Shirley. Inténtalo más tarde.", "shirley"); }
    finally { typing.remove(); input.disabled = false; input.focus(); }
  });
})();
