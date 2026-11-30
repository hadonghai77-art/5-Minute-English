/* Nhân vật ảnh thật: thay hình vẽ Tân (và thầy cô) bằng một tấm ảnh chân dung biết nói.
   - Miệng mở theo từng âm (lấy từ khau-hinh.js), môi dưới và cằm hạ xuống, thấy răng và lưỡi;
   - mắt chớp ngẫu nhiên, đầu khẽ chuyển động khi nói, gật đầu, nghiêng đầu khi thắc mắc;
   - chạy hoàn toàn trên điện thoại, không gửi ảnh hay giọng nói đi đâu, không tốn phí.
   Ảnh và vị trí mắt, miệng nằm trong nhan-vat-anh.js (cho cả trường) hoặc lưu riêng trên máy
   (trang cai-anh-that.html). Chưa có ảnh thì app vẫn dùng hình vẽ như cũ. */
(function(){
"use strict";
if(window.AnhThat) return;
const KEY = "anh-that-v1", OFF = "anh-that-tat";
const rd = (k, d)=>{ try{ const v = localStorage.getItem(k); return v == null ? d : v; }catch(e){ return d; } };
const wr = (k, v)=>{ try{ v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }catch(e){} };
function localCfg(){ try{ return JSON.parse(rd(KEY, "{}")) || {}; }catch(e){ return {}; } }
function cfgFor(role){ const L = localCfg(); return L[role] || (window.ANH_THAT || {})[role] || null; }
const isOff = ()=> rd(OFF, "") === "1";
const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

/* Hình miệng: [độ há 0..1, độ rộng 0..1, kiểu phụ] */
const VIS = {X:[0,1,""], A:[1,.92,"t"], E:[.42,1,"t"], O:[.7,.62,""], U:[.36,.46,""], FV:[.16,.92,"fv"],
  TH:[.3,.86,"th"], MBP:[0,1,"p"], L:[.55,.86,"l"], S:[.22,.96,"s"], OPEN:[.6,.9,"t"]};

/* ---------- Bộ máy làm ảnh cử động ---------- */
function Puppet(canvas, cfg, getSource){
  this.cv = canvas; this.ctx = canvas.getContext("2d"); this.cfg = cfg; this.src = getSource;
  this.o = 0; this.w = 1; this.kind = ""; this.rot = 0; this.dy = 0; this.sc = 1;
  this.blinkAt = performance.now() + 1200; this.blinkT = -1; this.nodT = -1; this.last = 0; this.alive = true;
  this.img = new Image();
  this.img.onload = ()=>{ this.prep(); this.loop(); };
  this.img.onerror = ()=>{ this.alive = false; canvas.dispatchEvent(new Event("anhloi")); };
  this.img.src = cfg.src;
}
Puppet.prototype.prep = function(){
  const c = this.cfg, W = this.img.naturalWidth, H = this.img.naturalHeight;
  const P = a=>[a[0]*W, a[1]*H];
  this.le = P(c.le); this.re = P(c.re); this.ml = P(c.ml); this.mr = P(c.mr);
  this.mx = (this.ml[0] + this.mr[0]) / 2; this.my = (this.ml[1] + this.mr[1]) / 2;
  this.hw = Math.hypot(this.mr[0]-this.ml[0], this.mr[1]-this.ml[1]) / 2;
  this.iod = Math.hypot(this.re[0]-this.le[0], this.re[1]-this.le[1]);
  this.W = W; this.H = H;
};
Puppet.prototype.fit = function(){
  const cv = this.cv, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(1, Math.round(cv.clientWidth * dpr)), ch = Math.max(1, Math.round(cv.clientHeight * dpr));
  if(cv.width !== cw || cv.height !== ch){ cv.width = cw; cv.height = ch; }
  // khuôn mặt chiếm khoảng 45% chiều cao khung, tâm mặt ở 46% từ trên xuống
  const fx = (this.le[0] + this.re[0] + this.mx*2) / 4, fy = ((this.le[1] + this.re[1]) / 2 + this.my) / 2;
  const faceH = (this.my - (this.le[1] + this.re[1]) / 2) * 3.1;
  let k = Math.max(cw / this.W, ch / this.H, (ch * (this.cfg.zoom || .5)) / Math.max(faceH, 1));
  let ox = cw/2 - fx*k, oy = ch*.46 - fy*k;
  ox = Math.min(0, Math.max(cw - this.W*k, ox)); oy = Math.min(0, Math.max(ch - this.H*k, oy));
  this.k = k; this.ox = ox; this.oy = oy; this.cw = cw; this.ch = ch;
};
Puppet.prototype.state = function(){
  const el = this.src();
  if(!el) return {v:"X", talk:false, cls:""};
  const cls = " " + el.getAttribute("class") + " ";
  let v = "X";
  if(cls.includes(" kh-on ")) v = el.getAttribute("data-kh") || "X";
  else if(cls.includes(" mopen ")) v = "OPEN";
  const talk = /\s(kh-on|speaking|talking)\s/.test(cls);
  return {v: VIS[v] ? v : "X", talk, cls};
};
Puppet.prototype.loop = function(){
  if(!this.alive) return;
  const step = now=>{
    if(!this.alive) return;
    if(!this.cv.isConnected){ this.alive = false; return; }
    requestAnimationFrame(step);
    const st = this.state();
    const gap = st.talk ? 33 : 66; // nói: 30 hình/giây; nghỉ: 15 hình/giây cho đỡ tốn pin
    if(now - this.last < gap || document.hidden) return;
    this.last = now;
    this.draw(now, st);
  };
  requestAnimationFrame(step);
};
Puppet.prototype.draw = function(now, st){
  this.fit();
  const ctx = this.ctx, t = now / 1000, T = VIS[st.v];
  // làm mượt hình miệng
  this.o += (T[0] - this.o) * .5; this.w += (T[1] - this.w) * .5; this.kind = T[2];
  // cử động đầu
  let rot = Math.sin(t*.9)*.004, dy = Math.sin(t*1.3)*.003, sc = 1 + Math.sin(t*.7)*.004;
  if(st.talk){ rot += Math.sin(t*3.1)*.011 + Math.sin(t*5.3)*.005; dy -= this.o*.004; }
  if(/ confused /.test(st.cls)) rot -= .055;
  if(/ (happy|cheer) /.test(st.cls)){ sc += .015; dy -= .006; }
  if(/ act-(wave|open|go|point) /.test(st.cls)) rot += Math.sin(t*5)*.012;
  if(/ act-nod /.test(st.cls)){ if(this.nodT < 0) this.nodT = now; } else this.nodT = -1;
  if(this.nodT >= 0 && now - this.nodT < 1100) dy += Math.max(0, Math.sin((now - this.nodT)/1100*Math.PI*2))*.022;
  if(reduce){ rot = 0; dy = 0; sc = 1; }
  this.rot += (rot - this.rot)*.25; this.dy += (dy - this.dy)*.25; this.sc += (sc - this.sc)*.25;

  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle = "#2a2a2a"; ctx.fillRect(0, 0, this.cw, this.ch);
  const k = this.k, px = this.ox + this.mx*k, py = this.oy + (this.my + this.hw*3)*k;
  ctx.translate(px, py + this.dy*this.ch); ctx.rotate(this.rot); ctx.scale(this.sc*1.03, this.sc*1.03); ctx.translate(-px, -py);
  ctx.translate(this.ox, this.oy); ctx.scale(k, k);
  ctx.drawImage(this.img, 0, 0);
  this.mouth();
  this.eyes(now);
};
Puppet.prototype.mouth = function(){
  const ctx = this.ctx, img = this.img, mx = this.mx, my = this.my, hw = this.hw;
  const kind = this.kind, s = this.o * hw * .62, L = hw * Math.min(1, this.w);
  if(kind === "p"){ // mím môi
    ctx.strokeStyle = "rgba(70,25,25,.35)"; ctx.lineWidth = hw*.07; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(mx - hw*.85, my); ctx.quadraticCurveTo(mx, my + hw*.03, mx + hw*.85, my); ctx.stroke();
    return;
  }
  if(s < hw*.02) return;
  const up = s*.35;
  const lens = ()=>{ ctx.beginPath(); ctx.moveTo(mx - L, my); ctx.quadraticCurveTo(mx, my - up, mx + L, my); ctx.quadraticCurveTo(mx, my + 2*s, mx - L, my); ctx.closePath(); };
  // trong miệng
  ctx.save(); lens();
  const g = ctx.createLinearGradient(0, my - up/2, 0, my + s);
  g.addColorStop(0, "#1c0809"); g.addColorStop(1, "#4a1618");
  ctx.fillStyle = g; ctx.fill(); ctx.clip();
  const teethH = Math.min(s*.55, hw*.2);
  if(kind === "t" || kind === "s" || kind === "fv" || kind === "th" || kind === "l"){
    ctx.fillStyle = "rgba(236,230,220,.92)";
    ctx.beginPath(); ctx.ellipse(mx, my - up/2, L*.78, teethH, 0, 0, Math.PI); ctx.fill();
  }
  if(kind === "s"){ ctx.fillStyle = "rgba(225,218,206,.85)"; ctx.beginPath(); ctx.ellipse(mx, my + s*.95, L*.66, teethH*.8, 0, Math.PI, 0); ctx.fill(); }
  if(kind === "t" || kind === "l" || kind === "th"){
    ctx.fillStyle = kind === "t" ? "rgba(170,70,78,.8)" : "rgba(190,85,92,.95)";
    const ty = kind === "l" ? my + s*.35 : kind === "th" ? my + s*.1 : my + s*1.15;
    ctx.beginPath(); ctx.ellipse(mx, ty, L*.48, Math.max(s*.42, 1), 0, 0, Math.PI*2); ctx.fill();
  }
  ctx.restore();
  // kéo môi trên lên một chút, môi dưới và cằm hạ xuống theo đường cong của miệng
  const cw = Math.max(1, hw / 28), Hu = hw*.55, Hd = hw*1.6;
  for(let x = mx - L; x < mx + L; x += cw){
    const tt = (x + cw/2 - mx) / L, f = Math.max(0, 1 - tt*tt);
    const u = up*.5*f, d = s*f;
    if(u > .3) ctx.drawImage(img, x, my - Hu, cw, Hu, x, my - Hu, cw + .6, Hu - u);
    if(d > .3) ctx.drawImage(img, x, my, cw, Hd, x, my + d, cw + .6, Hd - d);
  }
  ctx.save(); lens(); ctx.strokeStyle = "rgba(90,35,35,.35)"; ctx.lineWidth = Math.max(1, hw*.025); ctx.stroke(); ctx.restore();
};
Puppet.prototype.eyes = function(now){
  if(reduce) return;
  if(this.blinkT < 0 && now > this.blinkAt){ this.blinkT = now; }
  if(this.blinkT < 0) return;
  const p = (now - this.blinkT) / 150;
  if(p >= 1){ this.blinkT = -1; this.blinkAt = now + (Math.random() < .2 ? 180 : 2000 + Math.random()*4000); return; }
  const c = Math.sin(p*Math.PI), ctx = this.ctx, img = this.img;
  const rx = this.iod*.24, ry = this.iod*.13;
  [this.le, this.re].forEach(e=>{
    ctx.save();
    ctx.beginPath(); ctx.ellipse(e[0], e[1], rx*1.15, ry*1.35, 0, 0, Math.PI*2); ctx.clip();
    const top = e[1] - ry*1.35, src = ry*1.1;
    ctx.drawImage(img, e[0] - rx*1.2, top - src, rx*2.4, src, e[0] - rx*1.2, top, rx*2.4, ry*2.7*c);
    if(c > .55){
      ctx.strokeStyle = "rgba(35,18,14," + ((c - .55)*1.4).toFixed(2) + ")"; ctx.lineWidth = ry*.22;
      ctx.beginPath(); ctx.moveTo(e[0] - rx, top + ry*2.7*c*.92); ctx.quadraticCurveTo(e[0], top + ry*2.7*c*1.05, e[0] + rx, top + ry*2.7*c*.92); ctx.stroke();
    }
    ctx.restore();
  });
};
Puppet.prototype.blink = function(){ this.blinkAt = 0; };
Puppet.prototype.stop = function(){ this.alive = false; };

/* ---------- Kiểu dáng ---------- */
const css = document.createElement("style");
css.textContent = `.at-tile{position:absolute;left:44%;top:5%;width:42%;height:90%;border-radius:14px;overflow:hidden;background:#2a2a2a;box-shadow:0 6px 18px rgba(0,0,0,.28);line-height:1.2;z-index:1}
.at-tile canvas{width:100%;height:100%;display:block}
.at-on #charg{visibility:hidden}
.at-live{position:absolute;left:8px;top:8px;background:rgba(0,0,0,.55);color:#fff;font:600 11px system-ui,sans-serif;border-radius:99px;padding:3px 8px;display:flex;gap:5px;align-items:center}
.at-live i{width:7px;height:7px;border-radius:50%;background:#3ad07a;display:inline-block}
.at-sw{position:absolute;right:8px;top:8px;z-index:2;font:600 12px system-ui,sans-serif;border:0;border-radius:99px;padding:5px 10px;background:rgba(255,255,255,.9);color:#1c2b27;cursor:pointer;line-height:1.2}
.at-fig{position:relative}
.at-fig.at-on svg{visibility:hidden}
.at-fig canvas.at-mini{position:absolute;left:0;top:0;width:100%;height:100%;border-radius:14px;display:block}`;
(document.head || document.documentElement).appendChild(css);

/* ---------- Gắn vào các trang ---------- */
const live = new Map(); // khung -> Puppet
function roleOfStage(){
  try{ if(typeof SCENES !== "undefined" && typeof sceneIx !== "undefined") return SCENES[sceneIx].look === "teacher" ? "thay" : "ban"; }catch(e){}
  return "ban";
}
function mountStage(){
  const stage = document.getElementById("stage"), g = document.getElementById("charg");
  if(!stage || !g) return;
  const role = roleOfStage(), cfg = cfgFor(role), want = !!cfg && !isOff();
  const key = cfg ? role + ":" + String(cfg.src).slice(-40) : "";
  let tile = stage.querySelector(".at-tile"), sw = stage.querySelector(".at-sw");
  if(tile && (!want || tile.dataset.key !== key)){ const p = live.get(tile); p && p.stop(); live.delete(tile); tile.remove(); tile = null; }
  if(stage.classList.contains("at-on") !== want) stage.classList.toggle("at-on", want);
  if(!cfg){ if(sw) sw.remove(); return; }
  if(!sw){
    sw = document.createElement("button"); sw.className = "at-sw"; sw.type = "button";
    sw.onclick = ()=>{ wr(OFF, isOff() ? null : "1"); mountStage(); };
    stage.appendChild(sw);
  }
  const label = want ? "✏️ Hình vẽ" : "📷 Ảnh thật";
  if(sw.textContent !== label){ sw.textContent = label; sw.title = want ? "Chuyển về nhân vật hình vẽ (nhẹ máy hơn)" : "Dùng nhân vật ảnh thật"; }
  if(!want || tile) return;
  tile = document.createElement("div");
  tile.className = "at-tile"; tile.dataset.key = key;
  tile.innerHTML = `<canvas role="img" aria-label="Nhân vật ảnh thật đang trò chuyện"></canvas><span class="at-live"><i></i>Đang gọi</span>`;
  stage.appendChild(tile);
  const cv = tile.querySelector("canvas");
  cv.addEventListener("anhloi", ()=>{ tile.remove(); stage.classList.remove("at-on"); });
  live.set(tile, new Puppet(cv, cfg, ()=>document.getElementById("charg")));
}
function mountFig(){
  const fig = document.getElementById("tanfig");
  if(!fig || fig.querySelector("canvas.at-mini")) return;
  const cfg = cfgFor("ban");
  if(!cfg || isOff()) return;
  fig.classList.add("at-fig", "at-on");
  const cv = document.createElement("canvas"); cv.className = "at-mini";
  cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "Tân");
  fig.appendChild(cv);
  cv.addEventListener("anhloi", ()=>{ cv.remove(); fig.classList.remove("at-on"); });
  new Puppet(cv, cfg, ()=>document.getElementById("tanfig"));
}
let pend = false;
function scan(){
  if(pend) return; pend = true;
  requestAnimationFrame(()=>{ pend = false; mountStage(); mountFig(); });
}
function boot(){
  scan();
  const root = document.getElementById("stage") || document.getElementById("app") || document.body;
  new MutationObserver(scan).observe(root === document.body ? root : root.parentNode || root, {childList: true, subtree: true});
}
function ready(){
  if(document.body) boot(); else document.addEventListener("DOMContentLoaded", boot);
}
/* Nạp file ảnh dùng chung cho cả trường (nếu có) rồi mới bắt đầu */
if(typeof window.ANH_THAT === "undefined"){
  const sc = document.createElement("script"); sc.src = "nhan-vat-anh.js";
  sc.onload = sc.onerror = ready;
  (document.head || document.documentElement).appendChild(sc);
}else ready();

window.AnhThat = {Puppet, cfgFor, localCfg, KEY, OFF, refresh: scan,
  saveLocal(role, cfg){ const L = localCfg(); if(cfg) L[role] = cfg; else delete L[role]; wr(KEY, JSON.stringify(L)); },
  setOff(v){ wr(OFF, v ? "1" : null); }};
})();
