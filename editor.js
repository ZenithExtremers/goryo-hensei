// 創作譜面：作る・直す・コードでやりとり
{
const $ = id => document.getElementById(id), ecv = $('ecv'), c = ecv.getContext('2d'), R = window.GR;
const DIVS = [1, 2, 3, 4, 6, 8], RATES = [1, .75, .5], TOOLS = { tap: 'タップ', hold: '長押し', flick: 'フリック', hflick: '長押し＋フリック', sel: '範囲を選ぶ' };
const HINT = { tap: '線の上をタップして置く。音符をタップすると消える', flick: '線の上をタップして置く。音符をタップすると消える', hold: '始まり→終わりの順にタップ', hflick: '始まり→終わりの順にタップ（終わりではじく）', sel: '範囲の始まり→終わりの順にタップ' };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mmss = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
let E = null, P = null, saveT = 0, clip = null;

// ---- 拍の線 ----
function beatT(i) { const B = E.s.beats, n = B.length, per = (B[n - 1] - B[0]) / (n - 1); return i < 0 ? B[0] + i * per : i >= n ? B[n - 1] + (i - n + 1) * per : B[i]; }
function beatAt(t) { const B = E.s.beats; if (t < B[0]) return Math.floor((t - B[0]) / (beatT(1) - beatT(0))); let a = 0, b = B.length - 1; if (t >= B[b]) return b + Math.floor((t - B[b]) / (beatT(b + 1) - beatT(b))); while (b - a > 1) { const m = (a + b) >> 1; if (B[m] <= t) a = m; else b = m; } return a; }
function snap(t) { const i = beatAt(t), a = beatT(i), u = (beatT(i + 1) - a) / E.div; return +clamp(a + Math.round((t - a) / u) * u, 0, E.s.dur).toFixed(3); }

// ---- 置く・消す ----
const sortN = () => E.notes.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
function keep() { E.hist.push(JSON.stringify(E.notes)); if (E.hist.length > 100) E.hist.shift(); E.redo = []; }
function changed() { sortN(); E.ch.notes = E.notes; E.ch.at = Date.now(); clearTimeout(saveT); saveT = setTimeout(() => R.putMeta(E.s), 600); }
function put(n) { // 同じレーンで重なる音符は消してから置く
  const a = n[0] - .02, b = n[0] + n[2] + .02; E.notes = E.notes.filter(m => m[1] !== n[1] || m[0] + m[2] < a || m[0] > b); E.notes.push(n);
}
const inSel = n => E.sel && n[0] >= E.sel[0] - 1e-3 && n[0] <= E.sel[1] + 1e-3;
function say(m) { E.msg = m; E.mt = performance.now(); }

// ---- 画面の割り付け ----
function lay() { const { W, H } = R.dims(); return { W, H, x0: W * .165, x1: W * .625, lw: W * .46 / 6, yP: H * .8, top: H * .13, pps: H * .45 * E.zoom }; }
const yOf = (L, t) => L.yP - (t - E.cur) * L.pps;

function draw() {
  const { W, H, dpr } = R.dims(); if (ecv.width !== Math.round(W * dpr) || ecv.height !== Math.round(H * dpr)) { ecv.width = W * dpr; ecv.height = H * dpr; }
  const L = lay(); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#0a0c26'; c.fillRect(0, 0, W, H);
  c.save(); c.beginPath(); c.rect(L.x0 - 40, L.top, L.x1 - L.x0 + 40, H - L.top); c.clip();
  for (let i = 0; i < 6; i++) { c.fillStyle = COL[i]; c.globalAlpha = .2; c.fillRect(L.x0 + i * L.lw, L.top, L.lw, H); } c.globalAlpha = 1;
  const t0 = E.cur - (H - L.yP) / L.pps - .2, t1 = E.cur + (L.yP - L.top) / L.pps + .2;
  if (E.sel) { const ya = yOf(L, E.sel[0]), yb = yOf(L, E.sel[1]); c.fillStyle = 'rgba(255,216,74,.22)'; c.fillRect(L.x0, yb - 6, L.x1 - L.x0, ya - yb + 12); }
  c.font = '800 12px "M PLUS 1",sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
  for (let i = beatAt(Math.max(-4, t0)); beatT(i) < t1; i++) for (let k = 0; k < E.div; k++) {
    const t = beatT(i) + (beatT(i + 1) - beatT(i)) * k / E.div; if (t < 0 || t > E.s.dur) continue; const y = yOf(L, t), bar = k === 0 && i % 4 === 0;
    c.fillStyle = bar ? '#fff' : k === 0 ? 'rgba(255,255,255,.55)' : 'rgba(150,170,255,.28)'; c.fillRect(L.x0, y - (bar ? 1.5 : .5), L.x1 - L.x0, bar ? 3 : k === 0 ? 1.5 : 1);
    if (bar) { c.fillStyle = '#c3c8ef'; c.fillText(i / 4 + 1, L.x0 - 6, y); }
  }
  c.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i <= 6; i++) c.fillRect(L.x0 + i * L.lw - .5, L.top, 1, H);
  const nh = Math.max(10, H * .028), vis = E.notes.filter(n => n[0] + n[2] >= t0 && n[0] <= t1);
  for (let k = 0; k < vis.length; k++) { let m = k; while (m + 1 < vis.length && Math.abs(vis[m + 1][0] - vis[k][0]) < .003) m++; if (m > k) { const y = yOf(L, vis[k][0]), xs = vis.slice(k, m + 1).map(n => L.x0 + (n[1] + .5) * L.lw); c.fillStyle = '#ffd84a'; c.strokeStyle = INK; c.lineWidth = 1.5; rr(c, Math.min(...xs), y - nh * .2, Math.max(...xs) - Math.min(...xs), nh * .4, nh * .2); c.fill(); c.stroke(); } k = m; }
  for (const n of vis) {
    const x = L.x0 + n[1] * L.lw, y = yOf(L, n[0]), s = inSel(n);
    if (n[2]) { const y2 = yOf(L, n[0] + n[2]); c.fillStyle = LITE[n[1]]; c.globalAlpha = .75; c.fillRect(x + L.lw * .26, y2, L.lw * .48, y - y2); c.globalAlpha = 1; if (n[3]) arrowE(x + L.lw / 2, y2 - 2, L.lw); else { c.fillStyle = '#fff'; c.fillRect(x + L.lw * .2, y2 - 3, L.lw * .6, 6); }
      const h = nh * 1.4; c.fillStyle = COL[n[1]]; c.strokeStyle = s ? '#ffd84a' : '#fff'; c.lineWidth = 3; rr(c, x + L.lw * .05, y - h / 2, L.lw * .9, h, h * .45); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.arc(x + L.lw / 2, y, h * .26, 0, 7); c.fill(); c.stroke(); continue; }
    c.fillStyle = n[3] ? '#ff4fb0' : '#fff'; c.strokeStyle = s ? '#ffd84a' : INK; c.lineWidth = s ? 4 : 2; rr(c, x + L.lw * .08, y - nh / 2, L.lw * .84, nh, nh * .4); c.fill(); c.stroke();
    if (n[3]) arrowE(x + L.lw / 2, y - nh * .6, L.lw); else { c.fillStyle = COL[n[1]]; c.fillRect(x + L.lw * .2, y - nh * .14, L.lw * .6, nh * .28); }
  }
  if (E.pend) { const x = L.x0 + E.pend.l * L.lw, y = yOf(L, E.pend.t); c.setLineDash([5, 4]); c.strokeStyle = '#ffd84a'; c.lineWidth = 3; c.strokeRect(x + 3, y - nh / 2 - 3, L.lw - 6, nh + 6); c.setLineDash([]); }
  if (E.selA != null) { const y = yOf(L, E.selA); c.fillStyle = '#ffd84a'; c.fillRect(L.x0, y - 1.5, L.x1 - L.x0, 3); }
  for (const [id, r] of E.rp) { c.fillStyle = LITE[r.l]; c.globalAlpha = .5; c.fillRect(L.x0 + r.l * L.lw, L.yP - 8, L.lw, H - L.yP + 8); c.globalAlpha = 1; }
  c.restore();
  c.fillStyle = '#ff4a3a'; c.fillRect(L.x0 - 8, L.yP - 2, L.x1 - L.x0 + 16, 4);
  // 上：全体のバーと、時刻・個数・ヒント
  const bx = L.x0, bw = L.x1 - L.x0, by = 6; c.fillStyle = '#1d2250'; rr(c, bx, by, bw, 12, 6); c.fill();
  c.fillStyle = 'rgba(255,255,255,.35)'; for (const n of E.notes) c.fillRect(bx + n[0] / E.s.dur * bw, by + 2, 1, 8);
  c.fillStyle = '#ffd84a'; c.beginPath(); c.arc(bx + clamp(E.cur / E.s.dur, 0, 1) * bw, by + 6, 7, 0, 7); c.fill();
  c.font = '800 13px "M PLUS 1",sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
  c.fillText(`${mmss(E.cur)}　${E.notes.length}個` + (E.rec ? '　●記録中' : ''), bx, by + 27); c.textAlign = 'right'; c.fillStyle = '#c3c8ef'; c.fillText(E.rec ? 'レーンをたたくと記録' : HINT[E.tool], bx + bw, by + 27, bw * .62);
  if (E.msg && performance.now() - E.mt < 1800) { c.font = '800 15px "M PLUS 1",sans-serif'; const w = c.measureText(E.msg).width + 28, x = (L.x0 + L.x1) / 2; c.fillStyle = '#000c'; rr(c, x - w / 2, H * .55 - 17, w, 34, 8); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(E.msg, x, H * .55); }
}
function arrowE(x, y, w) { const s = w * .14; c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 1.5; for (const k of [0, 1]) { const yy = y - k * s * .9; c.beginPath(); c.moveTo(x - s * 1.3, yy); c.lineTo(x, yy - s); c.lineTo(x + s * 1.3, yy); c.lineTo(x + s * .8, yy + s * .35); c.lineTo(x, yy - s * .35); c.lineTo(x - s * .8, yy + s * .35); c.closePath(); c.fill(); c.stroke(); } }

// ---- 再生 ----
async function play() {
  if (P) return stop(); const ab = await R.getBuf(E.s), ac = R.audio(), s = ac.createBufferSource(); s.buffer = ab; s.playbackRate.value = E.rate; s.connect(R.out());
  if (E.cur >= E.s.dur - .2) E.cur = 0; const at = ac.currentTime + .05; s.start(at, E.cur); P = { s, at, off: E.cur, last: E.cur }; s.onended = () => P && P.s === s && stop(); ui();
}
function stop() { if (P) { const s = P.s; P = null; try { s.stop(); } catch {} s.disconnect(); } if (E.rec) { E.rec = false; E.rp.clear(); changed(); say('記録しました'); } ui(); }
function heard() { const ac = R.audio(); return P ? Math.max(P.off, P.off + (ac.currentTime - P.at - R.lag()) * E.rate) : E.cur; }

// ---- 操作 ----
let drag = null;
ecv.addEventListener('pointerdown', e => {
  if (!E) return; e.preventDefault(); const [x, y] = R.pt(e), L = lay();
  if (y < 26 && x > L.x0 - 10 && x < L.x1 + 10) { if (P) stop(); drag = { id: e.pointerId, seek: 1 }; E.cur = clamp((x - L.x0) / (L.x1 - L.x0), 0, 1) * E.s.dur; return; }
  if (E.rec && P && x > L.x0 && x < L.x1 && y > L.top) { const l = clamp(Math.floor((x - L.x0) / L.lw), 0, 5); E.rp.set(e.pointerId, { l, t: heard() }); R.tick(); return; }
  drag = { id: e.pointerId, x, y, cur: E.cur, moved: 0 }; try { ecv.setPointerCapture(e.pointerId); } catch {}
});
ecv.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return; const [x, y] = R.pt(e), L = lay();
  if (drag.seek) { E.cur = clamp((x - L.x0) / (L.x1 - L.x0), 0, 1) * E.s.dur; return; }
  if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) > 9) { drag.moved = 1; if (P && !E.rec) stop(); }
  if (drag.moved) E.cur = clamp(drag.cur + (y - drag.y) / L.pps, 0, E.s.dur);
});
const up = e => {
  if (!E) return; const r = E.rp.get(e.pointerId);
  if (r) { E.rp.delete(e.pointerId); const t1 = heard(), a = snap(r.t), u = (beatT(beatAt(a) + 1) - beatT(beatAt(a))) / E.div; let d = 0; if (t1 - r.t >= Math.max(.3, u * 2)) { const b = snap(t1); if (b > a + .05) d = +(b - a).toFixed(3); } put([a, r.l, d, 0]); return; }
  if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null; if (d.seek || d.moved || e.type === 'pointercancel') return; tap(d.x, d.y);
};
ecv.addEventListener('pointerup', up); ecv.addEventListener('pointercancel', up);
ecv.addEventListener('wheel', e => { if (!E) return; e.preventDefault(); E.cur = clamp(E.cur - e.deltaY / lay().pps, 0, E.s.dur); }, { passive: false });
function tap(x, y) {
  const L = lay(); if (x < L.x0 || x > L.x1 || y < L.top) return; const l = clamp(Math.floor((x - L.x0) / L.lw), 0, 5), raw = E.cur + (L.yP - y) / L.pps, tol = 14 / L.pps;
  if (E.tool !== 'sel') { const hit = E.notes.find(n => n[1] === l && (Math.abs(n[0] - raw) < tol || n[2] && Math.abs(n[0] + n[2] - raw) < tol)); if (hit) { keep(); E.notes = E.notes.filter(n => n !== hit); E.pend = null; changed(); return; } }
  const t = snap(raw);
  if (E.tool === 'tap' || E.tool === 'flick') { keep(); put([t, l, 0, E.tool === 'flick' ? 1 : 0]); changed(); }
  else if (E.tool === 'sel') { if (E.selA == null) { E.selA = t; E.sel = null; } else { E.sel = [Math.min(E.selA, t), Math.max(E.selA, t)]; E.selA = null; say(`${E.notes.filter(inSel).length}個を選びました`); } }
  else if (E.pend && E.pend.l === l && t > E.pend.t + .01) { keep(); put([E.pend.t, l, +(t - E.pend.t).toFixed(3), E.tool === 'hflick' ? 1 : 0]); E.pend = null; changed(); }
  else { E.pend = { t, l }; say('終わりの位置をタップ'); }
  ui();
}
function ui() {
  if (!E) return; for (const b of document.querySelectorAll('[data-t]')) b.setAttribute('aria-pressed', b.dataset.t === E.tool);
  $('eplay').textContent = P && !E.rec ? '❚❚ 止める' : '▶ 再生'; $('erec').textContent = E.rec ? '■ 止める' : '●記録'; $('erate').textContent = `速さ ${E.rate}倍`; $('ediv').textContent = `細かさ 1/${E.div}`;
  $('ejd').textContent = '判定：' + R.LEVELS[E.ch.lv].name; $('eundo').disabled = !E.hist.length; $('eredo').disabled = !E.redo.length; for (const id of ['ecopy', 'emir', 'edel']) $(id).disabled = !E.sel; $('epaste').disabled = !clip;
}
for (const b of document.querySelectorAll('[data-t]')) b.onclick = () => { E.tool = b.dataset.t; E.pend = null; if (E.tool !== 'sel') E.selA = null; ui(); };
$('eplay').onclick = () => { if (E.rec) stop(); play(); };
$('erate').onclick = () => { E.rate = RATES[(RATES.indexOf(E.rate) + 1) % RATES.length]; if (P) { stop(); play(); } ui(); };
$('ediv').onclick = () => { E.div = DIVS[(DIVS.indexOf(E.div) + 1) % DIVS.length]; R.set.ediv = E.div; R.save(); ui(); };
$('ezi').onclick = () => { E.zoom = Math.min(4, E.zoom * 1.4); }; $('ezo').onclick = () => { E.zoom = Math.max(.35, E.zoom / 1.4); };
$('eundo').onclick = () => { if (!E.hist.length) return; E.redo.push(JSON.stringify(E.notes)); E.notes = JSON.parse(E.hist.pop()); changed(); ui(); };
$('eredo').onclick = () => { if (!E.redo.length) return; E.hist.push(JSON.stringify(E.notes)); E.notes = JSON.parse(E.redo.pop()); changed(); ui(); };
$('ecopy').onclick = () => { const a = E.sel[0]; clip = E.notes.filter(inSel).map(n => [n[0] - a, n[1], n[2], n[3]]); say(`${clip.length}個コピーしました。赤い線の位置に貼り付けます`); ui(); };
$('epaste').onclick = () => { if (!clip) return; keep(); const a = snap(E.cur); for (const n of clip) put([+(a + n[0]).toFixed(3), n[1], n[2], n[3]]); E.sel = [a, a + Math.max(0, ...clip.map(n => n[0]))]; changed(); say(`${clip.length}個貼り付けました`); ui(); };
$('emir').onclick = () => { keep(); for (const n of E.notes) if (inSel(n)) n[1] = 5 - n[1]; changed(); say('左右を入れかえました'); };
$('edel').onclick = () => { keep(); const k = E.notes.length; E.notes = E.notes.filter(n => !inSel(n)); changed(); say(`${k - E.notes.length}個消しました`); E.sel = null; ui(); };
$('erec').onclick = () => { if (E.rec) return stop(); if (P) stop(); keep(); E.rec = true; play(); };
$('etest').onclick = () => { stop(); R.putMeta(E.s); R.startTest(E.s, E.ch, Math.max(0, E.cur - 1.5)); };
$('ejd').onclick = () => { E.ch.lv = (E.ch.lv + 1) % 4; changed(); ui(); };
$('ename').oninput = e => { E.ch.name = e.target.value.trim() || '名前なし'; changed(); };
$('eclose').onclick = () => { stop(); clearTimeout(saveT); R.putMeta(E.s); E = null; $('ed').hidden = true; $('menu').hidden = false; BGM.play('menu'); R.menu(); };
async function open(s, ch, rec) {
  BGM.stop(.2); await R.getBuf(s); E = { s, ch, notes: ch.notes, cur: 0, zoom: 1, div: R.set.ediv || 4, rate: 1, tool: 'tap', pend: null, sel: null, selA: null, hist: [], redo: [], rp: new Map(), rec: false, msg: '', mt: 0 };
  $('ename').value = ch.name; $('menu').hidden = true; $('ed').hidden = false; ui(); if (rec) { E.rec = true; play(); say('曲に合わせてレーンをたたいてください'); }
}
(function loop() { requestAnimationFrame(loop); if (!E || $('ed').hidden) return; if (P) { const t = heard(); for (const n of E.notes) if (n[0] > P.last && n[0] <= t) { R.tick(); break; } P.last = t; E.cur = Math.min(t, E.s.dur); } draw(); })();

// ---- メニュー：新しく作る・編集・消す ----
let from = 'blank';
R.LEVELS.forEach((l, i) => { $('nlv').add(new Option(l.name, i)); $('njd').add(new Option(l.name, i)); });
for (const b of document.querySelectorAll('[data-n]')) b.onclick = () => { from = b.dataset.n; for (const x of document.querySelectorAll('[data-n]')) x.setAttribute('aria-pressed', x === b); $('nauto').hidden = from !== 'auto'; };
$('cnew').onclick = () => { const s = R.cur(); $('nname').value = '創作譜面' + (R.charts(s).length + 1); $('nlv').value = R.set.level; $('njd').value = 2; $('nfol').value = R.set.follow === 'beat' ? 'beat' : 'sing'; $('newc').hidden = false; };
$('nno').onclick = () => { $('newc').hidden = true; };
$('nok').onclick = async () => {
  const s = R.cur(); let notes = [];
  if (from === 'auto') { const lv = +$('nlv').value, ch = ($('nfol').value === 'sing' && s.sing || s.charts)?.[lv]; notes = (ch || []).map(n => [n[0], n[1], n[2], n[3] | 0]); }
  const ch = { id: Date.now().toString(36), name: $('nname').value.trim() || '創作譜面', lv: +$('njd').value, notes, at: Date.now() };
  R.charts(s).unshift(ch); R.set.cid = ch.id; R.save(); await R.putMeta(s); $('newc').hidden = true; open(s, ch, from === 'rec');
};
$('cedit').onclick = () => { const s = R.cur(), ch = R.charts(s).find(c => c.id === R.set.cid); if (ch) open(s, ch, false); };
let sureT = 0;
$('cdel').onclick = () => { const s = R.cur(), cs = R.charts(s), i = cs.findIndex(c => c.id === R.set.cid); if (i < 0) return; if (Date.now() - sureT > 3000) { sureT = Date.now(); $('cdel').textContent = '本当に消す？'; return; } sureT = 0; cs.splice(i, 1); R.set.cid = cs[0]?.id ?? null; R.save(); R.putMeta(s); R.menu(); };

// ---- コード ----
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
async function pipe(u, T) { const r = new Response(new Blob([u]).stream().pipeThrough(new T('deflate-raw'))); return new Uint8Array(await r.arrayBuffer()); }
async function encode(s, ch) {
  const o = { g: 'goryo', v: 1, n: ch.name, s: s.name, d: Math.round(s.dur * 10) / 10, lv: ch.lv, x: ch.notes.map(n => [Math.round(n[0] * 1000), n[1], Math.round(n[2] * 1000), n[3] | 0]) }, u = new TextEncoder().encode(JSON.stringify(o));
  try { if (window.CompressionStream) return 'GR1.' + b64(await pipe(u, CompressionStream)); } catch {} return 'GR0.' + b64(u);
}
async function decodeCode(t) {
  t = t.replace(/\s+/g, ''); const m = /^GR([01])\.([A-Za-z0-9_-]+)$/.exec(t); if (!m) throw 0; let u = unb64(m[2]); if (m[1] === '1') u = await pipe(u, DecompressionStream);
  const o = JSON.parse(new TextDecoder().decode(u)); if (o.g !== 'goryo' || !Array.isArray(o.x)) throw 0; return o;
}
let mode = '', code = '';
$('ccode').onclick = async () => {
  const s = R.cur(), ch = R.charts(s).find(c => c.id === R.set.cid); if (!ch) return; code = await encode(s, ch); mode = 'out';
  $('ctitle').textContent = `「${ch.name}」のコード`; $('cnote').textContent = '曲そのものは入っていません。もらった人は、同じ曲を自分で入れてから「コードを読む」で貼りつけます。'; $('ctext').value = code; $('ctext').readOnly = true; $('cact').textContent = 'コピー'; $('cmsg').textContent = `${code.length.toLocaleString()}文字`; $('codeb').hidden = false;
};
$('cimp').onclick = () => { mode = 'in'; $('ctitle').textContent = 'コードを読む'; $('cnote').textContent = `今選んでいる曲「${R.cur().name}」に入ります。ちがう曲なら、先に曲えらびで選び直してください。`; $('ctext').value = ''; $('ctext').readOnly = false; $('cact').textContent = '読み込む'; $('cmsg').textContent = ''; $('codeb').hidden = false; };
$('cclose').onclick = () => { $('codeb').hidden = true; };
$('cact').onclick = async () => {
  if (mode === 'out') { try { await navigator.clipboard.writeText(code); $('cmsg').textContent = 'コピーしました'; } catch { $('ctext').focus(); $('ctext').select(); $('cmsg').textContent = 'コピーできなかったので、文字を長押ししてコピーしてください'; } return; }
  const s = R.cur(); let o; try { o = await decodeCode($('ctext').value); } catch { $('cmsg').textContent = '読めないコードです。最後まで全部貼りつけたか確かめてください。'; return; }
  const notes = o.x.filter(n => n[1] >= 0 && n[1] <= 5 && n[0] >= 0).map(n => [n[0] / 1000, n[1] | 0, Math.max(0, n[2] / 1000), n[3] ? 1 : 0]).sort((a, b) => a[0] - b[0]);
  const ch = { id: Date.now().toString(36), name: String(o.n || 'もらった譜面').slice(0, 30), lv: clamp(o.lv | 0, 0, 3), notes, at: Date.now() };
  R.charts(s).unshift(ch); R.set.cid = ch.id; R.save(); await R.putMeta(s); R.menu();
  const warn = Math.abs((o.d || s.dur) - s.dur) > 1.5 ? `ただし曲の長さがちがいます（コードの曲は${Math.floor(o.d / 60)}分${Math.round(o.d % 60)}秒）。同じ曲か確かめてください。` : '';
  $('cmsg').textContent = `「${ch.name}」（${notes.length}個）を入れました。` + (o.s && o.s !== s.name ? `元の曲名は「${o.s}」です。` : '') + warn;
};
window.__e = { get E() { return E; }, tap, snap, open };
}
