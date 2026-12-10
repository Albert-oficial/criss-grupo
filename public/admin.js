const loginCard = document.getElementById("loginCard");
const dashboard = document.getElementById("dashboard");
const loginMessage = document.getElementById("loginMessage");
const formMessage = document.getElementById("formMessage");
const form = document.getElementById("productForm");
async function api(url, options={}) {
  const res = await fetch(url, { credentials:"same-origin", ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Ocurrió un error.");
  return data;
}
function showDashboard() { loginCard.hidden = true; dashboard.hidden = false; refreshList(); }
document.getElementById("loginForm").addEventListener("submit", async e => {
  e.preventDefault(); loginMessage.textContent = "Verificando...";
  try {
    await api("/api/admin/login", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({password:document.getElementById("password").value}) });
    showDashboard();
  } catch(err) { loginMessage.textContent = err.message; }
});
async function refreshList() {
  const list = document.getElementById("adminList");
  try {
    const items = await api("/api/admin/products");
    document.getElementById("productCount").textContent = items.length;
    list.innerHTML = items.length ? items.map(p => `<article class="admin-item">
      <div class="admin-thumb">A.</div><div class="admin-meta"><strong>${esc(p.title)}</strong><small>${esc(p.category)} · ${p.published ? "Publicado" : "Oculto"} · ${esc(p.price || "Sin precio")}</small></div>
      <div class="admin-actions"><button data-toggle="${esc(p.id)}">${p.published ? "Ocultar" : "Publicar"}</button><button class="danger" data-delete="${esc(p.id)}">Eliminar</button></div>
    </article>`).join("") : '<p class="muted">Todavía no has publicado ningún proyecto.</p>';
  } catch(err) { list.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
form.addEventListener("submit", async e => {
  e.preventDefault(); const btn = document.getElementById("publishBtn");
  btn.disabled = true; btn.textContent = "Publicando..."; formMessage.textContent = "";
  try {
    const data = await api("/api/admin/products", {method:"POST",body:new FormData(form)});
    form.reset(); formMessage.textContent = `Publicado: ${data.product.title}`;
    await refreshList();
  } catch(err) { formMessage.textContent = err.message; }
  finally { btn.disabled = false; btn.textContent = "Publicar en el catálogo ↗"; }
});
document.getElementById("adminList").addEventListener("click", async e => {
  const toggle = e.target.closest("[data-toggle]");
  const del = e.target.closest("[data-delete]");
  try {
    if (toggle) {
      const items = await api("/api/admin/products");
      const item = items.find(p => p.id === toggle.dataset.toggle);
      await api(`/api/admin/products/${encodeURIComponent(item.id)}`, {method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({published:!item.published})});
      await refreshList();
    }
    if (del && confirm("¿Eliminar este proyecto definitivamente?")) {
      await api(`/api/admin/products/${encodeURIComponent(del.dataset.delete)}`, {method:"DELETE"});
      await refreshList();
    }
  } catch(err) { alert(err.message); }
});
document.getElementById("logoutBtn").addEventListener("click", async () => {
  await api("/api/admin/logout",{method:"POST"}); dashboard.hidden=true; loginCard.hidden=false;
});
