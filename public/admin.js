const loginCard = document.getElementById("loginCard");
const dashboard = document.getElementById("dashboard");
const loginMessage = document.getElementById("loginMessage");
const formMessage = document.getElementById("formMessage");
const form = document.getElementById("productForm");
async function api(url, options={}) {
  let res;
  try {
    res = await fetch(url, { credentials:"same-origin", ...options });
  } catch (error) {
    console.error(`[ALBERT DEV CODE] No se pudo conectar con ${url}:`, error);
    throw new Error("No se pudo conectar con Render. Revisa los Logs: busca una línea [HTTP] de esta solicitud.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `El servidor respondió con el estado ${res.status}.`);
  return data;
}
function showDashboard() { loginCard.hidden = true; dashboard.hidden = false; refreshList(); refreshStatus(); }
// Lee los archivos antes de enviarlos: evita el fallo de Android con archivos de Drive o WhatsApp.
async function readForm(source) {
  const out = new FormData();
  for (const [key, value] of new FormData(source)) {
    if (!(value instanceof File)) { out.append(key, value); continue; }
    if (!value.name) continue;
    let bytes; try { bytes = await value.arrayBuffer(); } catch { throw new Error(`El teléfono no dejó leer "${value.name}". Cópialo a Descargas y elígelo desde ahí.`); }
    out.append(key, new Blob([bytes], { type: value.type }), value.name);
  }
  return out;
}
async function refreshStatus() {
  const box = document.getElementById("backupStatus");
  try {
    const s = await api("/api/admin/status");
    box.textContent = !s.configured ? "⚠️ Respaldo GitHub sin configurar: al reiniciar se puede perder lo subido." : s.error ? `⚠️ Respaldo con error: ${s.error}` : `✓ Respaldo GitHub activo${s.lastSync ? " · última copia " + new Date(s.lastSync).toLocaleString("es-PE") : ""}`;
  } catch (error) { box.textContent = error.message; }
}
const categorySelect = form.querySelector('[name="category"]');
const projectFile = document.getElementById("projectFile");
function updateProjectRequirement() {
  const isCustom = categorySelect.value === "custom";
  projectFile.required = !isCustom;
  projectFile.disabled = false;
  // No borrar el archivo elegido al cambiar de categoría.
  document.getElementById("projectField").classList.toggle("optional-field", isCustom);
  document.getElementById("projectHelp").textContent = isCustom ? "Opcional: publica solo la ficha o adjunta un HTML/ZIP para que también tenga demo." : "Obligatorio para gratuitos y premium; opcional para personalizados. Para CSS, JS o imágenes, sube un ZIP con index.html.";
}
categorySelect.addEventListener("change", updateProjectRequirement);
updateProjectRequirement();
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
    const groups = [
      {key:"free", title:"🎁 Gratuitos"},
      {key:"premium", title:"👑 Premium"},
      {key:"custom", title:"✨ Personalizados"}
    ];
    document.getElementById("categorySummary").innerHTML = groups.map(g => `<span>${g.title}<b>${items.filter(p=>p.category===g.key).length}</b></span>`).join("");
    list.innerHTML = groups.map(g => {
      const rows = items.filter(p => p.category === g.key);
      return `<section class="admin-category"><h3>${g.title}<small>${rows.length} elemento(s)</small></h3>${rows.length ? rows.map(p => `<article class="admin-item">
        <div class="admin-thumb">${g.key === "custom" ? "✦" : "A."}</div><div class="admin-meta"><strong>${esc(p.title)}</strong><small>${p.published ? "Publicado" : "Oculto"} · ${esc(p.price || (g.key === "free" ? "Gratis" : "Consultar"))}${p.demo ? " · Demo HTML" : g.key === "custom" ? " · Ficha de servicio" : " · HTML"}</small></div>
        <div class="admin-actions"><button data-toggle="${esc(p.id)}">${p.published ? "Ocultar" : "Publicar"}</button><button class="danger" data-delete="${esc(p.id)}">Eliminar</button></div>
      </article>`).join("") : '<p class="muted category-empty">Todavía no hay elementos en esta categoría.</p>'}</section>`;
    }).join("");
  } catch(err) { list.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
form.addEventListener("submit", async e => {
  e.preventDefault(); const btn = document.getElementById("publishBtn");
  btn.disabled = true; btn.textContent = "Publicando..."; formMessage.textContent = "";
  try {
    const selectedProject = projectFile.files?.[0];
    console.info("[ALBERT DEV CODE] Publicando producto", { category: categorySelect.value, htmlName: selectedProject?.name || null, htmlBytes: selectedProject?.size || 0 });
    const data = await api("/api/admin/products", {method:"POST",body: await readForm(form)});
    form.reset(); updateProjectRequirement(); formMessage.textContent = `Publicado: ${data.product.title}. ${data.github?.synced ? "Copia guardada en GitHub ✓" : (data.github?.pending ? "El proyecto se recibió correctamente; la copia de GitHub se está sincronizando en segundo plano." : (data.github?.reason || "Configura GitHub en Render para guardar una copia automática."))}`;
    if (data.warnings?.length) formMessage.textContent += ` ⚠️ Tu HTML pide archivos que no subiste (no sonarán o no se verán): ${data.warnings.join(", ")}`;
    await refreshList(); refreshStatus();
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

const botForm=document.getElementById("botForm");
async function refreshBots(){const bots=await api("/api/admin/bots");const box=document.getElementById("botList");box.innerHTML=bots.map(b=>`<article class="admin-item"><div class="admin-thumb">✦</div><div class="admin-meta"><strong>${esc(b.name)}</strong><small>${esc(b.status||"DISPONIBLE")}</small></div><div class="admin-actions"><button class="danger" data-bot-delete="${esc(b.id)}">Eliminar</button></div></article>`).join("")||'<p class="muted">Aún no hay bots añadidos.</p>'; }
botForm?.addEventListener("submit",async e=>{e.preventDefault();const m=document.getElementById("botMessage");try{const d=await api("/api/admin/bots",{method:"POST",body:new FormData(botForm)});m.textContent=`Bot publicado: ${d.bot.name}. ${d.github?.synced ? "Guardado en GitHub ✓" : (d.github?.reason || "Configura GitHub en Render para sincronizarlo.")}`;botForm.reset();await refreshBots();}catch(err){m.textContent=err.message;}});
document.getElementById("botList")?.addEventListener("click",async e=>{const b=e.target.closest("[data-bot-delete]");if(!b||!confirm("¿Eliminar este bot?"))return;try{await api(`/api/admin/bots/${encodeURIComponent(b.dataset.botDelete)}`,{method:"DELETE"});await refreshBots();}catch(err){alert(err.message);}});
const oldShowDashboard=showDashboard;
showDashboard=function(){oldShowDashboard();refreshBots().catch(()=>{});};
