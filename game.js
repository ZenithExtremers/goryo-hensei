{
const $ = id => document.getElementById(id), app = $('app'), cv = $('cv'), g = cv.getContext('2d');
const set = Object.assign({ theme: 'night', speed: 5, offset: 0, sfx: true, level: 1, song: null, follow: 'sing', cid: null }, read('goryo-set') || {}), best = read('goryo-best') || {};
function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function save() { try { localStorage.setItem('goryo-set', JSON.stringify(set)); localStorage.setItem('goryo-best', JSON.stringify(best)); } catch {} }

// ---- 曲の保存（この端末の中だけ） ----
let songs = [], db = null; const mem = new Map();
const req = r => new Promise((a, b) => { r.onsuccess = () => a(r.result); r.onerror = () => b(r.error); });
async function openDb() { try { const r = indexedDB.open('goryo', 1); r.onupgradeneeded = () => { r.result.createObjectStore('song', { keyPath: 'id' }); r.result.createObjectStore('data'); }; db = await req(r); songs = await req(db.transaction('song').objectStore('song').getAll()); songs.sort((a, b) => b.at - a.at); } catch { db = null; } }
async function putSong(s, buf) { mem.set(s.id, buf); if (!db) return false; try { const t = db.transaction(['song', 'data'], 'readwrite'); t.objectStore('song').put(s); t.objectStore('data').put(buf, s.id); await new Promise((a, b) => { t.oncomplete = a; t.onerror = t.onabort = () => b(t.error); }); mem.delete(s.id); return true; } catch { return false; } }
async function putMeta(s) { if (!db) return; try { const t = db.transaction('song', 'readwrite'); t.objectStore('song').put(s); await new Promise(a => { t.oncomplete = t.onerror = t.onabort = a; }); } catch {} }
async function getData(id) { return mem.get(id) || await req(db.transaction('data').objectStore('data').get(id)); }
async function delSong(id) { mem.delete(id); songs = songs.filter(s => s.id !== id); if (set.song === id) set.song = songs[0]?.id ?? null; try { const t = db.transaction(['song', 'data'], 'readwrite'); t.objectStore('song').delete(id); t.objectStore('data').delete(id); } catch {} save(); menu(); }

// ---- 音 ----
let ac = null, out = null, src = null;
function audio() { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.connect(ac.destination); } if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; }
function tone(f, at, len, v, type = 'sine') { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(v, at + .004); a.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(a).connect(ac.destination); o.start(at); o.stop(at + len + .02); }
BGM.init(audio, () => set.bgm !== false);
document.addEventListener('pointerdown', () => { if (!G && !$('menu').hidden && !BGM.name) BGM.play('menu'); }, true);
const chime = () => { const t = ac.currentTime; tone(880, t, .5, .13); tone(698, t + .22, .7, .13); };
const tick = () => { if (set.sfx) { const t = ac.currentTime; tone(1900, t, .035, .12, 'triangle'); tone(1250, t, .05, .08, 'triangle'); } };
const decode = (c, b) => new Promise((a, r) => { const p = c.decodeAudioData(b, a, r); p && p.catch && p.catch(r); });

async function makeCharts(ab, name) { // 左右の音を22050Hzにして解析する
  const oc = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(2, Math.ceil(ab.duration * SR), SR), s = oc.createBufferSource(); s.buffer = ab; s.connect(oc.destination); s.start();
  const r = await new Promise((a, b) => { oc.oncomplete = e => a(e.renderedBuffer); const p = oc.startRendering(); p && p.catch && p.catch(b); }); prog(.3);
  let seed = ab.length; for (const ch of name) seed = (seed * 31 + ch.codePointAt(0)) >>> 0;
  const a = await analyzeSong(r.getChannelData(0), r.getChannelData(1), seed, p => prog(.3 + p * .65)); delete a.voc; return a;
}
function id3Title(u) { // mp3 の曲名（ID3v2 の TIT2）を読む
  if (u[0] !== 73 || u[1] !== 68 || u[2] !== 51) return ''; const v = u[3], size = (u[6] << 21) | (u[7] << 14) | (u[8] << 7) | u[9]; let i = 10;
  while (i + 10 < Math.min(u.length, size + 10)) {
    const id = String.fromCharCode(u[i], u[i + 1], u[i + 2], u[i + 3]), n = v === 4 ? (u[i + 4] << 21) | (u[i + 5] << 14) | (u[i + 6] << 7) | u[i + 7] : (u[i + 4] << 24) | (u[i + 5] << 16) | (u[i + 6] << 8) | u[i + 7]; if (!n || !/^[A-Z0-9]{4}$/.test(id)) break;
    if (id === 'TIT2') { const e = u[i + 10], b = u.subarray(i + 11, i + 10 + n); return new TextDecoder(e === 1 ? 'utf-16' : e === 2 ? 'utf-16be' : e === 3 ? 'utf-8' : 'shift_jis').decode(b).replace(/\0/g, '').trim(); }
    i += 10 + n;
  } return '';
}
async function addFiles(files) {
  audio(); $('err').hidden = true; $('add').disabled = true; $('work').hidden = false; $('go').disabled = true; let msg = '';
  for (const f of files) {
    let name = f.name.replace(/\.[^.]+$/, '') || '曲'; try { name = id3Title(new Uint8Array(await f.slice(0, 262144).arrayBuffer())) || name; } catch {} $('wmsg').textContent = `「${name}」の譜面を作っています`; prog(.03);
    try {
      const buf = await f.arrayBuffer(); let ab; try { ab = await decode(ac, buf.slice(0)); } catch { throw new Error('decode'); }
      if (ab.duration < 12) throw new Error('short'); if (ab.duration > 900) throw new Error('long'); prog(.2);
      const a = await makeCharts(ab, name);
      const id = name + '|' + f.size, song = { id, name, dur: ab.duration, at: Date.now(), ...a }; songs = [song, ...songs.filter(x => x.id !== id)]; set.song = id;
      if (!await putSong(song, buf)) msg = '端末に保存できなかったので、ページを閉じると曲が消えます。';
    } catch (e) { msg = `「${name}」は使えませんでした。` + ({ decode: '対応していない形式か、コピー防止のかかった曲です。', short: '12秒より長い曲を選んでください。', long: '15分より短い曲を選んでください。', silent: '音が入っていません。' }[e.message] || 'もう一度ためしてください。'); }
  }
  $('work').hidden = true; $('add').disabled = false; if (msg) { $('err').textContent = msg; $('err').hidden = false; } save(); menu();
}
const prog = p => { $('bar').firstElementChild.style.width = p * 100 + '%'; };

// ---- 曲えらびの画面 ----
const cur = () => songs.find(s => s.id === set.song) || songs[0];
const charts = s => s.custom || (s.custom = []), chosen = s => s && charts(s).find(c => c.id === set.cid);
const opts = () => set.follow === 'custom' ? { chart: chosen(cur()) } : {};
const chartOf = (s, i) => (set.follow === 'sing' && s.sing || s.charts)[i], key = (s, i) => s.id + '|' + i + (set.follow === 'sing' ? '|s' : '');
const mmss = d => Math.floor(d / 60) + ':' + String(Math.floor(d % 60)).padStart(2, '0');
let sure = null, sureC = 0, renId = null;
$('rno').onclick = () => { $('ren').hidden = true; };
$('rok').onclick = () => { const s = songs.find(x => x.id === renId), v = $('rname').value.trim(); if (s && v) { s.name = v.slice(0, 60); putMeta(s); } $('ren').hidden = true; menu(); };
$('rname').onkeydown = e => { if (e.key === 'Enter') $('rok').click(); };
function menu() {
  const c = cur(), cus = set.follow === 'custom', ch = chosen(c); $('empty').hidden = songs.length > 0; $('go').disabled = !c || cus && !ch; $('go').textContent = !c ? '発車' : cus ? (ch ? '「' + ch.name + '」で発車' : '譜面を選んでください') : LEVELS[set.level].name + 'で発車';
  $('levels').hidden = cus; $('cpanel').hidden = !cus || !c; for (const id of ['cedit', 'ccode', 'cdel']) $(id).disabled = !ch; $('cdel').textContent = sureC ? '本当に消す？' : '消す';
  if (c && cus) $('clist').replaceChildren(...(charts(c).length ? charts(c).map(x => { const b = document.createElement('button'), m = document.createElement('small'), hi = best[c.id + '|c|' + x.id]; b.className = 'chart'; b.setAttribute('aria-pressed', x === ch); b.append(x.name, m); m.textContent = `　${x.notes.length}個・判定は${LEVELS[x.lv].name}` + (hi ? `・最高 ${hi.toLocaleString()}` : ''); b.onclick = () => { set.cid = x.id; sureC = 0; save(); menu(); }; return b; }) : [Object.assign(document.createElement('p'), { className: 'note', textContent: 'この曲の創作譜面はまだありません。「新しく作る」か、もらったコードを読み込んでください。' })]));
  $('songs').replaceChildren(...songs.map(s => {
    const d = document.createElement('div'), b = document.createElement('button'), n = document.createElement('span'), m = document.createElement('small'), x = document.createElement('button'), hi = best[key(s, set.level)];
    d.className = 'song'; d.setAttribute('aria-current', s === c); n.textContent = s.name; m.textContent = `${mmss(s.dur)}　BPM ${s.bpm}` + (hi ? `　最高 ${hi.toLocaleString()}` : ''); b.append(n, m); b.onclick = () => { set.song = s.id; sure = null; save(); menu(); };
    const rn = document.createElement('button'); rn.className = 'ren'; rn.textContent = '✎'; rn.setAttribute('aria-label', s.name + 'の曲名を変える'); rn.onclick = () => { renId = s.id; $('rname').value = s.name; $('ren').hidden = false; $('rname').focus(); }; x.textContent = sure === s.id ? '消す？' : '×'; x.setAttribute('aria-label', s.name + 'を消す'); x.onclick = () => { if (sure === s.id) { sure = null; delSong(s.id); } else { sure = s.id; menu(); } }; d.append(b, rn, x); return d;
  }));
  $('levels').replaceChildren(...LEVELS.map((l, i) => { const b = document.createElement('button'), m = document.createElement('small'); b.append(l.name, m); m.textContent = c ? (c.v === 4 ? chartOf(c, i).length + '個' : '作り直し') : '—'; b.setAttribute('aria-pressed', i === set.level); b.onclick = () => { set.level = i; save(); menu(); }; return b; }));
  for (const b of document.querySelectorAll('[data-f]')) b.setAttribute('aria-pressed', b.dataset.f === set.follow);
  $('o-speed').textContent = set.speed; $('o-offset').textContent = (set.offset > 0 ? '+' : '') + set.offset + 'ms'; $('sfx').textContent = set.sfx ? 'あり' : 'なし'; $('bgm').textContent = set.bgm !== false ? 'あり' : 'なし'; $('theme').value = set.theme;
}
for (const k in THEMES) $('theme').add(new Option(THEMES[k].name, k));
$('theme').onchange = e => { set.theme = e.target.value; save(); size(true); };
$('add').onclick = () => { audio(); $('file').click(); };
$('file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f); };
$('sfx').onclick = () => { set.sfx = !set.sfx; save(); menu(); };
$('bgm').onclick = () => { set.bgm = set.bgm === false; save(); if (set.bgm) BGM.play('menu'); else BGM.stop(.2); menu(); };
for (const b of document.querySelectorAll('[data-f]')) b.onclick = () => { set.follow = b.dataset.f; save(); menu(); };
for (const b of document.querySelectorAll('[data-k]')) b.onclick = () => { const k = b.dataset.k, [a, z] = k === 'speed' ? [1, 10] : [-300, 300]; set[k] = clamp(set[k] + +b.dataset.d, a, z); save(); menu(); };

// ---- 画面の大きさ。スマホを縦に持っているときは90度回して横画面にする ----
let W = 0, H = 0, rot = false, dpr = 1, back = null, yT, yJ, ms;
function size(force) {
  const w = innerWidth, h = innerHeight, r = h > w && matchMedia('(pointer:coarse)').matches; let nw = r ? h : w, nh = r ? w : h;
  if (!r) nh = Math.min(nh, Math.round(nw * .7)); if (!force && nw === W && nh === H && r === rot) return;
  W = nw; H = nh; rot = r; app.style.width = W + 'px'; app.style.height = H + 'px'; app.style.transform = r ? `translateX(${w}px) rotate(90deg)` : h > nh ? `translateY(${(h - nh) / 2}px)` : '';
  dpr = Math.min(2, devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; yT = H * .3; yJ = H * .86; ms = H * .27 / 340; makeSprites(ms * 1.35 * dpr);
  back = document.createElement('canvas'); back.width = cv.width; back.height = cv.height; const b = back.getContext('2d'); b.scale(dpr, dpr); drawBack(b, W, H, yT, set.theme); lanes(b);
}
const pt = e => { const r = e.target === document ? null : 0, top = rot ? 0 : Math.max(0, (innerHeight - H) / 2); return rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY - top]; };
const NL = 6, ex = (i, y) => { const f = (y - yT) / (H - yT), a = W * (.33 + .34 / NL * i), b = W * (.15 + .7 / NL * i); return a + (b - a) * f; };
const quad = (c, i, y1, y2) => { c.beginPath(); c.moveTo(ex(i, y1), y1); c.lineTo(ex(i + 1, y1), y1); c.lineTo(ex(i + 1, y2), y2); c.lineTo(ex(i, y2), y2); c.closePath(); };
function lanes(c) {
  for (let i = 0; i < NL; i++) { quad(c, i, yT, H); c.fillStyle = COL[i]; c.fill(); c.fillStyle = 'rgba(8,10,34,.42)'; c.fill(); }
  c.strokeStyle = '#fff'; c.lineWidth = 2.5; for (let i = 0; i <= NL; i++) { c.beginPath(); c.moveTo(ex(i, yT), yT); c.lineTo(ex(i, H), H); c.stroke(); }
}
function fitTitle() { // タイトルは左の欄の幅に1行で収まる大きさにする
  const h = document.querySelector('#logo h1'), box = $('logo'); if (!h || !box.clientWidth) return; const room = box.clientWidth - 26; let z = 44; h.style.fontSize = z + 'px';
  while (h.scrollWidth > room && z > 14) h.style.fontSize = --z + 'px';
}
addEventListener('resize', () => { size(); fitTitle(); }); document.fonts && document.fonts.ready.then(fitTitle); setTimeout(fitTitle, 1500);
 addEventListener('orientationchange', () => setTimeout(size, 250));

// ---- 遊ぶ ----
const JUDGE = [['定時！', '#ffe36b', .05, 1], ['良好', '#8ff0a4', .095, .7], ['ギリギリ', '#9fc6ff', .14, .35], ['遅延', '#ff8a7d', 0, 0]];
let G = null, buffers = { id: null, ab: null };
const men = COL.map(() => ({ p: POSES.base.slice(), to: POSES.base, back: 0, n: 0, glow: 0 }));
async function getBuf(s) { audio(); if (buffers.id !== s.id) { const d = await getData(s.id); buffers = { id: s.id, ab: await decode(ac, d.slice(0)) }; } return buffers.ab; }
async function start(o = {}) { BGM.stop(.3); men.forEach(m => { m.back = 1; });
  const s = o.song || cur(); if (!s) return; audio(); $('go').disabled = true; $('go').textContent = '乗車中…';
  try { await getBuf(s);
    if (!o.chart && s.v !== 4) { $('wmsg').textContent = `「${s.name}」の譜面を作り直しています`; $('work').hidden = false; prog(.1); const buf = await getData(s.id); Object.assign(s, await makeCharts(buffers.ab, s.name)); await putSong(s, buf); $('work').hidden = true; } }
  catch { $('work').hidden = true; $('err').textContent = 'この曲のデータが見つかりません。もう一度入れてください。'; $('err').hidden = false; menu(); return; }
  for (const id of ['menu', 'res', 'halt', 'ed']) $(id).hidden = true; $('pause').hidden = false;
  const off = o.off || 0, L = LEVELS[o.chart ? o.chart.lv : set.level], notes = (o.chart ? o.chart.notes : chartOf(s, set.level)).filter(n => n[0] >= off + .05).map(([t, l, d, f]) => ({ t, l, d, f: f | 0, hit: 0, hold: 0, done: 0 }));
  stopSrc(); out.gain.cancelScheduledValues(0); out.gain.value = 1; src = ac.createBufferSource(); src.buffer = buffers.ab; src.connect(out);
  const lead = off ? 1.4 : 2.6, at = ac.currentTime + lead; src.start(at, off);
  G = { s, L, o, notes, at: at - off, i0: 0, combo: 0, max: 0, sum: 0, cnt: [0, 0, 0, 0], units: notes.length + notes.filter(n => n.d).length, delay: 0, rec: 0, fx: [], err: [], say: { t: o.test ? 'ここから試運転' : '出発進行！', at: off - lead + .2, d: 1.5 }, told: 0, down: new Map(), press: [0, 0, 0, 0, 0, 0], st: 'play', pop: null, bi: 0, lt: off - lead, lp: 0, end: s.dur };
}
function stopSrc() { if (src) { try { src.stop(); } catch {} src.disconnect(); src = null; } }
function now() { // 曲の時刻。音の時計は粗いので画面の時計でなめらかにする
  const a = ac.currentTime - G.at, p = performance.now() / 1000; let t = G.lt + (p - G.lp);
  if (ac.state !== 'running') return G.lt; if (!G.lp || Math.abs(t - a) > .05) t = a; else t += (a - t) * .06;
  G.lt = t; G.lp = p; return t;
}
const lag = () => (ac.outputLatency || ac.baseLatency || 0) + set.offset / 1000;
function judge(l, k, err) {
  const J = JUDGE[k]; G.cnt[k]++; G.sum += J[3]; G.pop = { k, l, at: performance.now(), e: err };
  if (k < 3) {
    G.combo++; G.max = Math.max(G.max, G.combo); const m = men[l]; m.to = POSES[HITS[(m.n++ + l) % HITS.length]]; m.back = performance.now() + 430; m.glow = 1; G.fx.push({ l, k, at: performance.now() });
    if (k < 2 && ++G.rec >= 12) { G.rec = 0; G.delay = Math.max(0, G.delay - 1); }
    if (G.combo % 50 === 0) { const q = HITS[(G.combo / 50) % HITS.length]; men.forEach(m => { m.to = POSES[q]; m.back = performance.now() + 1300; m.glow = 1; }); G.say = { t: `${G.combo}コンボ`, at: G.lt, d: 1.4 }; }
  } else {
    G.combo = 0; G.rec = 0; G.delay++; const step = Math.floor(G.delay / 3);
    if (step > G.told) { G.told = step; chime(); G.say = { t: `ただいま${G.delay}分遅れで運転しています`, at: G.lt, d: 2.4 }; }
    if (G.delay >= G.L.limit) fail();
  }
  if (Math.floor(G.delay / 3) < G.told) G.told = Math.floor(G.delay / 3);
}
function fail() { G.st = 'fail'; chime(); const t = ac.currentTime; out.gain.setValueAtTime(1, t); out.gain.linearRampToValueAtTime(0, t + 1.6); G.say = { t: '運転を見合わせます', at: G.lt, d: 9 }; $('pause').hidden = true; const me = G; setTimeout(() => G === me && result(false), 2300); }
const FL = () => H * .045; // はじいたとみなす指の動き
function press(l, id, x, y) {
  if (!G || G.st !== 'play') return; const kb = x === undefined, D = { l, x0: x, y0: y, kb, fp: null, anc: null }; G.down.set(id, D); G.press[l] = 1; tick(); const t = now() - lag(), w = G.L.win; let b = null;
  for (let i = G.i0; i < G.notes.length; i++) { const n = G.notes[i]; if (n.t > t + .2) break; if (n.l === l && !n.hit && Math.abs(n.t - t) < .14 * w) { b = n; break; } }
  if (!b) return; const e = t - b.t, a = Math.abs(e) / w, k = a < .05 ? 0 : a < .095 ? 1 : 2; b.hit = 1; G.err.push(e);
  if (b.f && !b.d && !kb) { b.fp = { k, e, at: t }; D.fp = b; return; } // フリック：はじくまで判定を待つ
  if (b.d) b.hold = 1; else b.done = 1; judge(l, k, e);
}
function flickOk(n, k, e) { n.done = 1; n.hold = 0; judge(n.l, k, e); const f = G.fx[G.fx.length - 1]; if (f) f.fl = 1; }
const endK = (n, u) => { const a = Math.abs(u - n.t - n.d) / G.L.win; return a < .05 ? 0 : a < .095 ? 1 : a < .14 ? 2 : 3; };
function move(id, x, y) {
  const D = G && G.down.get(id); if (!D || G.st !== 'play') return; D.x = x; D.y = y; const far = p => Math.hypot(x - p.x, y - p.y) > FL();
  if (D.fp) { if (!D.fp.done && far({ x: D.x0, y: D.y0 })) { flickOk(D.fp, D.fp.fp.k, D.fp.fp.e); D.fp = null; } return; }
  const u = now() - lag(); for (let i = G.i0; i < G.notes.length; i++) { const n = G.notes[i]; if (n.t > u) break; if (n.l === D.l && n.hold && n.f && !n.done && u >= n.t + n.d - .14 * G.L.win) { if (!D.anc) D.anc = { x, y }; else if (far(D.anc)) flickOk(n, endK(n, u)); } }
}
function release(id) {
  if (!G || !G.down.has(id)) return; const D = G.down.get(id), l = D.l; G.down.delete(id); if (G.st !== 'play') return;
  if (D.fp && !D.fp.done) { if (D.kb) flickOk(D.fp, D.fp.fp.k, D.fp.fp.e); else { D.fp.done = 1; judge(l, 3); } }
  if ([...G.down.values()].some(d => d.l === l)) return; G.press[l] = 0;
  const t = now() - lag(); for (let i = G.i0; i < G.notes.length; i++) { const n = G.notes[i]; if (n.t > t + .2) break; if (n.l === l && n.hold && !n.done) { if (n.f) { const k = endK(n, t); D.kb && k < 3 ? flickOk(n, k) : (n.done = 1, n.hold = 0, judge(l, 3)); } else { n.done = 1; n.hold = 0; judge(l, n.t + n.d - t < .22 ? 0 : 3); } } }
}
function step(t) {
  const u = t - lag(), N = G.notes; while (G.i0 < N.length && N[G.i0].done) G.i0++;
  for (let i = G.i0; i < N.length && N[i].t < u; i++) {
    const n = N[i]; if (!n.hit && u - n.t > .14 * G.L.win) { n.hit = 2; n.done = 1; judge(n.l, 3); if (n.d && G.st === 'play') { G.cnt[3]++; } }
    else if (n.fp && !n.done) { if (u - n.fp.at > .3) { n.done = 1; judge(n.l, 3); } }
    else if (n.hold && !n.done) { men[n.l].back = performance.now() + 120; men[n.l].glow = Math.max(men[n.l].glow, .6); if (n.f ? u > n.t + n.d + .14 * G.L.win : u >= n.t + n.d) { n.done = 1; n.hold = 0; judge(n.l, n.f ? 3 : 0); } }
    if (G.st !== 'play') return;
  }
  if (t > G.end + .5) result(true);
}
const score = () => G.units ? Math.round(1e6 * (.9 * G.sum / G.units + .1 * G.max / G.units)) : 0;
const RANKS = [['完全定時運行', '#c9910c'], ['定時運行', '#057125'], ['ほぼ定時', '#014abb'], ['少し遅れて到着', '#6a3ea1'], ['なんとか到着', '#555a78'], ['運転見合わせ', '#ce1b0e']];
let resT = 0;
function result(ok) {
  G.st = 'end'; stopSrc(); $('pause').hidden = true; const p = score(), k = G.o.chart ? G.s.id + '|c|' + G.o.chart.id : key(G.s, set.level), old = best[k] || 0, hi = ok && !G.o.test && p > old; if (hi) best[k] = p; save();
  const r = !ok ? 5 : G.cnt[3] === 0 ? 0 : p >= 9e5 ? 1 : p >= 75e4 ? 2 : p >= 5e5 ? 3 : 4, d = new Date();
  $('rsong').textContent = G.s.name; $('rmeta').textContent = (G.o.chart ? `創作譜面「${G.o.chart.name}」・判定は${G.L.name}` : `${G.L.name}・${set.follow === 'sing' ? '歌に合わせる' : 'リズムに合わせる'}`) + (G.o.test ? '・試運転' : '');
  $('rdate').textContent = `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  $('back').textContent = $('quit').textContent = G.o.test ? 'エディタに戻る' : '曲えらび';
  $('rank').textContent = RANKS[r][0]; $('rank').style.color = RANKS[r][1];
  $('rnote').textContent = !ok ? `${Math.round(clamp(G.lt / G.end, 0, 1) * 100)}%の地点で止まりました` : hi ? (old ? `最高点を更新！（+${(p - old).toLocaleString()}）` : '初めての記録！') : old && !G.o.test ? `最高 ${old.toLocaleString()}点` : '';
  const tot = Math.max(1, G.cnt.reduce((a, b) => a + b, 0));
  $('tab').innerHTML = JUDGE.map((j, i) => `<div class="jr"><span style="color:${['#b8860b', '#2a9b4e', '#2f6fd6', '#d8433a'][i]}">${j[0]}</span><div class="jb"><i style="background:${['#ffd84a', '#45cf72', '#5b9bff', '#ff8a7d'][i]}" data-w="${G.cnt[i] / tot * 100}"></i></div><span>${G.cnt[i]}</span></div>`).join('');
  $('rmax').textContent = G.max; $('racc').textContent = (G.units ? G.sum / G.units * 100 : 0).toFixed(1) + '%'; $('rlate').textContent = G.delay + '分';
  const e = G.err.slice().sort((a, b) => a - b), m = e.length > 15 ? Math.round(e[e.length >> 1] * 100) * 10 : 0; $('fix').hidden = Math.abs(m) < 20; $('fix').disabled = false; $('fix').textContent = `ずれを直す（${m > 0 ? '+' : ''}${m}ms）`;
  $('fix').onclick = () => { set.offset = clamp(set.offset + m, -300, 300); save(); $('fix').disabled = true; $('fix').textContent = '直しました'; };
  const tk = $('res').firstElementChild; tk.style.animation = 'none'; tk.offsetWidth; tk.style.animation = ''; const st = $('rank'); st.style.animation = 'none'; st.offsetWidth; st.style.animation = '';
  BGM.jingle(ok ? 'clear' : 'fail', () => { if (!$('res').hidden) BGM.play('result'); });
  $('res').hidden = false; requestAnimationFrame(() => { for (const b of $('tab').querySelectorAll('i')) b.style.width = b.dataset.w + '%'; });
  const t0 = performance.now(), slow = !matchMedia('(prefers-reduced-motion:reduce)').matches; cancelAnimationFrame(resT);
  const up = () => { const q = slow ? Math.min(1, (performance.now() - t0) / 1100) : 1; $('pts').textContent = Math.round(p * (1 - (1 - q) ** 3)).toLocaleString() + '点'; if (q < 1) resT = requestAnimationFrame(up); }; up();
  men.forEach((mm, i) => setTimeout(() => { mm.to = POSES[ok ? HITS[(i + r) % HITS.length] : 'down']; mm.back = performance.now() + (ok ? 1e7 : 1e7); mm.glow = ok ? 1 : 0; }, 120 * i));
}
function pause() { if (!G || G.st !== 'play') return; $('quit').textContent = G.o.test ? 'エディタに戻る' : 'やめる'; G.st = 'pause'; for (const id of [...G.down.keys()]) G.down.delete(id); G.press.fill(0); ac.suspend(); $('pause').hidden = true; $('halt').hidden = false; }
function toMenu() { men.forEach(m => { m.back = 1; }); const t = G && G.o.test; stopSrc(); G = null; ac.resume(); for (const id of ['res', 'halt', 'pause']) $(id).hidden = true; if (t) { BGM.stop(.2); $('ed').hidden = false; return; } BGM.play('menu'); $('menu').hidden = false; menu(); fitTitle(); }
$('go').onclick = () => start(opts()); $('again').onclick = () => start(G.o); $('retry').onclick = () => { ac.resume(); start(G.o); }; $('quit').onclick = $('back').onclick = toMenu; $('pause').onclick = pause;
$('resume').onclick = () => { $('halt').hidden = true; G.st = 'count'; G.cnt3 = performance.now(); ac.resume().then(() => ac.suspend()); const me = G; setTimeout(() => { if (G !== me || G.st !== 'count') return; ac.resume().then(() => { if (G !== me) return; G.lp = 0; for (const n of G.notes) if (n.hold && !n.done) { n.done = 1; n.hold = 0; G.cnt[0]++; G.sum++; } G.st = 'play'; $('pause').hidden = false; }); }, 2400); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G && G.st === 'count') { G.st = 'play'; } pause(); } });
cv.addEventListener('pointerdown', e => { e.preventDefault(); const [x, y] = pt(e); if (y < yT - H * .04) return; let l = 0; while (l < NL - 1 && x > ex(l + 1, yJ)) l++; press(l, e.pointerId, x, y); });
addEventListener('pointermove', e => { if (G && G.down.has(e.pointerId)) { const [x, y] = pt(e); move(e.pointerId, x, y); } });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => release(e.pointerId));
cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); document.addEventListener('contextmenu', e => e.preventDefault());
const KEYS = { KeyS: 0, KeyD: 1, KeyF: 2, KeyJ: 3, KeyK: 4, KeyL: 5 };
addEventListener('keydown', e => { if (!G || G.st !== 'play') return; if (e.code === 'Escape') return pause(); if (e.code in KEYS) { e.preventDefault(); if (!e.repeat) press(KEYS[e.code], e.code); } }); addEventListener('keyup', e => release(e.code));

// ---- 描く ----
const FONT = s => `400 ${s}px "Dela Gothic One","M PLUS 1",sans-serif`;
function text(s, x, y, z, c, a = 'center') { g.font = FONT(z); g.textAlign = a; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = '#0a0c26'; g.lineWidth = z * .22; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); }
function arrow(x, y, w) { const s = w * .16; g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = Math.max(1.5, w * .025); for (const k of [0, 1]) { const yy = y - k * s * .9; g.beginPath(); g.moveTo(x - s * 1.3, yy); g.lineTo(x, yy - s); g.lineTo(x + s * 1.3, yy); g.lineTo(x + s * .8, yy + s * .35); g.lineTo(x, yy - s * .35); g.lineTo(x - s * .8, yy + s * .35); g.closePath(); g.fill(); g.stroke(); } }
const yAt = p => yT + (yJ - yT) * Math.pow(Math.max(0, p), 2.1);
let prev = performance.now();
function frame(ts) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (ts - prev) / 1000), P = performance.now(); prev = ts; size();
  const play = G && G.st !== 'end', t = G ? (G.st === 'play' || G.st === 'fail' ? now() : G.lt) : P / 1000; if (G && G.st === 'play') step(t);
  if (G && G.st === 'end' && $('res').hidden) return; const u = G ? t - lag() : t;
  let ph = t * 2 % 1, bn = Math.floor(t * 2); if (G) { const b = G.s.beats; while (G.bi < b.length - 2 && b[G.bi + 1] <= u) G.bi++; ph = clamp((u - b[G.bi]) / (b[G.bi + 1] - b[G.bi]), 0, 1); bn = G.bi; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); if (!G) { g.fillStyle = THEMES[set.theme].sky[0]; g.fillRect(0, 0, W, H); g.translate(-W * .1, H * .24); g.scale(.72, .72); } g.drawImage(back, 0, 0, W, H);
  const beat = Math.pow(1 - ph, 2);
  if (play) {
    const ap = 2.9 / (1 + set.speed * .38); // 音符が出てから届くまでの秒
    for (let i = 0; i < NL; i++) if (G.press[i]) { quad(g, i, yT, H); g.fillStyle = LITE[i]; g.globalAlpha = .45; g.fill(); g.globalAlpha = 1; }
    g.fillStyle = `rgba(255,255,255,${.8 + beat * .2})`; g.fillRect(ex(0, yJ) - 6, yJ - 1.5, ex(NL, yJ) - ex(0, yJ) + 12, 3); // 判定線は線だけ
    for (let i = 0; i < NL; i++) if (G.press[i]) { g.fillStyle = LITE[i]; g.fillRect(ex(i, yJ), yJ - 2.5, ex(i + 1, yJ) - ex(i, yJ), 5); }
    let last = G.i0; while (last < G.notes.length && G.notes[last].t < u + ap) last++;
    for (let k = G.i0; k < last; k++) { // 同時押し：同じ時刻の音符を金色の帯でつなぐ
      const n = G.notes[k]; if (n.done || n.hold || n.fp) continue; let m = k; while (m + 1 < last && Math.abs(G.notes[m + 1].t - n.t) < .003) m++; if (m === k) continue;
      const grp = G.notes.slice(k, m + 1).filter(q => !q.done && !q.hold && !q.fp); k = m; if (grp.length < 2) continue; const y = yAt(1 - (n.t - u) / ap); if (y > H + 20) continue;
      const cx = q => (ex(q.l, y) + ex(q.l + 1, y)) / 2, x1 = Math.min(...grp.map(cx)), x2 = Math.max(...grp.map(cx)), h = (ex(1, y) - ex(0, y)) * .11;
      g.fillStyle = '#ffd84a'; g.strokeStyle = INK; g.lineWidth = Math.max(1.5, h * .25); rr(g, x1, y - h / 2, x2 - x1, h, h / 2); g.fill(); g.stroke();
    }
    for (let k = last - 1; k >= G.i0; k--) {
      const n = G.notes[k]; if (n.done) continue; const p = 1 - (n.t - u) / ap, y = n.hold || n.fp ? yJ : yAt(p); if (y > H + 20) continue;
      const a = ex(n.l, y), b = ex(n.l + 1, y), w = b - a, h = w * .2;
      if (n.d) { // 長押し：太い帯と、色つきの大きな始まり
        const y2 = yAt(1 - (n.t + n.d - u) / ap), a2 = ex(n.l, y2), b2 = ex(n.l + 1, y2), q = .24; g.beginPath(); g.moveTo(a + w * q, y); g.lineTo(a2 + (b2 - a2) * q, y2); g.lineTo(b2 - (b2 - a2) * q, y2); g.lineTo(b - w * q, y); g.closePath(); g.fillStyle = LITE[n.l]; g.globalAlpha = n.hold ? .95 : .72; g.fill(); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
        if (n.f) arrow((a2 + b2) / 2, y2, b2 - a2); else { const w2 = b2 - a2, h2 = w2 * .12; g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5; rr(g, a2 + w2 * .18, y2 - h2 / 2, w2 * .64, h2, h2 / 2); g.fill(); g.stroke(); }
        if (n.hold) continue; const H2 = h * 1.45; g.fillStyle = COL[n.l]; g.strokeStyle = '#fff'; g.lineWidth = Math.max(2.5, w * .05); rr(g, a + w * .06, y - H2 / 2, w * .88, H2, H2 * .45); g.fill(); g.stroke();
        g.strokeStyle = INK; g.lineWidth = Math.max(1.5, w * .025); rr(g, a + w * .06, y - H2 / 2, w * .88, H2, H2 * .45); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc((a + b) / 2, y, H2 * .26, 0, 7); g.fill(); g.stroke(); continue;
      }
      g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = Math.max(1.5, w * .03); rr(g, a + w * .1, y - h / 2, w * .8, h, h * .4); g.fill(); g.stroke(); if (n.f) { g.fillStyle = '#ff4fb0'; rr(g, a + w * .1, y - h / 2, w * .8, h, h * .4); g.fill(); g.stroke(); arrow((a + b) / 2, y - h * .55, w); } else { g.fillStyle = COL[n.l]; g.fillRect(a + w * .2, y - h * .14, w * .6, h * .28); }
    }
  }
  for (const i of [0, 5, 1, 4, 2, 3]) {
    const m = men[i]; if (m.back && P > m.back) { m.to = POSES.base; m.back = 0; } if (!G && !m.back && bn % 4 === 0 && ph < .1) { m.to = POSES[HITS[(Math.floor(bn / 4) + Math.round(Math.abs(i - 2.5) - .5)) % HITS.length]]; m.back = P + 900; }
    const k = 1 - Math.exp(-dt * 26); for (let j = 0; j < 12; j++) m.p[j] += (m.to[j] - m.p[j]) * k; m.glow = Math.max(0, m.glow - dt * 3);
    const d = Math.round(Math.abs(i - 2.5) - .5), q = m.p.slice(); q[8] += (bn % 2 ? 5 : -5) * (1 - beat) * (m.back ? .3 : 1); drawMan(g, W * (.2 + .12 * i), yT + H * [.03, .01, -.012][d], ms * [1.2, 1.05, .92][d], i, q, beat, m.glow);
  }
  if (!play) return;
  G.fx = G.fx.filter(f => { const q = (P - f.at) / 320; if (q > 1) return false; const a = ex(f.l, yJ), b = ex(f.l + 1, yJ); g.globalAlpha = 1 - q; g.strokeStyle = JUDGE[f.k][1]; g.lineWidth = 4 * (1 - q) + 1; g.beginPath(); g.ellipse((a + b) / 2, yJ, (b - a) * (.3 + q * .3), H * (.02 + q * .05), 0, 0, 7); g.stroke(); g.globalAlpha = 1; return true; });
  if (G.pop) { const q = (P - G.pop.at) / 480; if (q < 1) { const a = (ex(G.pop.l, yJ) + ex(G.pop.l + 1, yJ)) / 2; g.globalAlpha = 1 - q * q; text(JUDGE[G.pop.k][0], clamp(a, W * .08, W * .92), yJ - H * (.1 + .04 * Math.min(1, q * 4)), H * .06, JUDGE[G.pop.k][1]); g.globalAlpha = 1; } }
  const L = Math.max(14, W * .02), z = H * .052, late = G.delay / G.L.limit; // 左上：点と遅れ、右：コンボ
  text(score().toLocaleString(), L, H * .065, z * 1.15, '#fff', 'left'); text(G.delay ? `${G.delay}分遅れ` : '定時運行中', L, H * .145, z, late > .6 ? '#ff8a7d' : late > .3 ? '#ffe36b' : '#8ff0a4', 'left');
  g.fillStyle = '#0a0c26'; rr(g, L, H * .19, W * .15, H * .026, 4); g.fill(); g.fillStyle = late > .6 ? '#ff5a48' : '#ffe36b'; g.fillRect(L, H * .19, W * .15 * Math.min(1, late), H * .026);
  g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(0, 0, W, 4); g.fillStyle = '#ffe36b'; g.fillRect(0, 0, W * clamp(t / G.end, 0, 1), 4);
  if (G.combo > 4) { text(G.combo, W * .91, H * .36, H * .1, '#fff'); text('コンボ', W * .91, H * .435, H * .04, '#fff'); }
  if (G.say && t - G.say.at < G.say.d && t >= G.say.at) { const h = H * .105, y = H * .075; g.font = FONT(H * .052); const w = Math.min(W * .5, g.measureText(G.say.t).width + H * .12); g.fillStyle = '#0b0c1f'; rr(g, W / 2 - w / 2, y - h / 2, w, h, 6); g.fill(); g.strokeStyle = '#ff9d2e'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ff9d2e'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(G.say.t, W / 2, y + 2, w - H * .05); }
  if (G.st === 'count') text(Math.max(1, 3 - Math.floor((P - G.cnt3) / 800)), W / 2, H * .6, H * .24, '#ffe36b');
}
size(true); fitTitle(); menu(); openDb().then(menu); requestAnimationFrame(frame);
window.GR = { NL, dims: () => ({ W, H, dpr }), pt, audio, out: () => out, lag, tick, getBuf, putMeta, LEVELS, cur, set, save, charts, chartOf, menu, startTest: (s, ch, off) => start({ song: s, chart: ch, off, test: true }) };
window.__t = { men, move, get G() { return G; }, press, release, now, lag };
}
