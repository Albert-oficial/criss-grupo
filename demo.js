// Sirve las demos aisladas (sandbox) y con soporte de audio.
const fs = require("fs"), path = require("path");
const HELPER = `<script>(()=>{
for(const k of ["localStorage","sessionStorage"]){try{window[k].length}catch{const m=new Map;Object.defineProperty(window,k,{configurable:true,value:{getItem:x=>m.has(x)?m.get(x):null,setItem:(x,v)=>m.set(x,String(v)),removeItem:x=>m.delete(x),clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}})}}
const blocked=new Set,play=HTMLMediaElement.prototype.play;let btn;
function show(el){blocked.add(el);if(btn||!document.body)return;btn=document.createElement("button");btn.textContent="🔊 Tocar para activar sonido";btn.style.cssText="position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483647;padding:13px 20px;border:1px solid #e7c98a;border-radius:99px;background:#160d24ee;color:#fff;font:600 14px system-ui;cursor:pointer;white-space:nowrap";document.body.appendChild(btn)}
HTMLMediaElement.prototype.play=function(){const p=play.call(this);p&&p.catch(e=>{if(e.name==="NotAllowedError")show(this)});return p};
function unlock(){for(const el of blocked)play.call(el).then(()=>blocked.delete(el)).catch(()=>{});setTimeout(()=>{if(!blocked.size&&btn){btn.remove();btn=null}},150)}
["pointerup","touchend","keydown"].forEach(t=>addEventListener(t,unlock,true));
addEventListener("load",()=>document.querySelectorAll("audio[autoplay],video[autoplay]:not([muted])").forEach(el=>{if(el.paused)el.play()}));
})()</script>`;
function headers(res) {
  res.setHeader("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups allow-modals allow-popups-to-escape-sandbox; default-src * data: blob: 'unsafe-inline' 'unsafe-eval'; frame-ancestors 'self'");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-cache");
}
module.exports = (express, PROJECTS, canSee) => [
  (req, res, next) => {
    let rel; try { rel = decodeURIComponent(req.path).slice(1); } catch { return res.sendStatus(400); }
    const file = path.resolve(PROJECTS, rel);
    if (!file.startsWith(PROJECTS + path.sep) || !canSee(rel.split("/")[0], req)) return res.sendStatus(404);
    if (!/\.html?$/i.test(file) || !fs.existsSync(file)) return next();
    const html = fs.readFileSync(file, "utf8");
    const at = html.match(/<head[^>]*>/i) || html.match(/<!doctype[^>]*>/i);
    const i = at ? at.index + at[0].length : 0;
    headers(res);
    res.type("html").send(html.slice(0, i) + HELPER + html.slice(i));
  },
  express.static(PROJECTS, { setHeaders: headers }),
  (req, res) => res.status(404).type("text").send("Esta demo no está disponible. Vuelve a publicarla desde el panel.")
];
