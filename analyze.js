// 曲の解析と譜面づくり。analyzeSong(mono 22050Hz) -> 譜面4段階
const SR = 22050, N = 1024, HOP = 220, FPS = SR / HOP;
const LEVELS = [
  { key: 'local',   name: '各停',   nps: 1.5, gap: .42,  w: [1.4, .45, 0],  dbl: 0,   hold: 0,   win: 1.35, limit: 20, fl: 0, hf: 0 },
  { key: 'express', name: '急行',   nps: 2.7, gap: .22,  w: [1.3, 1, 0],    dbl: .06, hold: .05, win: 1.15, limit: 16, fl: .05, hf: .2 },
  { key: 'limited', name: '特急',   nps: 4.4, gap: .13,  w: [1.2, 1, .7],   dbl: .16, hold: .10, win: 1,    limit: 14, fl: .08, hf: .3 },
  { key: 'bullet',  name: '新幹線', nps: 7.2, gap: .085, w: [1.1, 1, .9],   dbl: .24, hold: .12, win: 1,    limit: 12, fl: .11, hf: .35 },
];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function makeFFT(n) {
  const bits = Math.log2(n), rev = new Uint16Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i >> b & 1) r |= 1 << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { const a = re[i], b = im[i]; re[i] = re[j]; re[j] = a; im[i] = im[j]; im[j] = b; } }

    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, st = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, xr = re[b] * cos[k] - im[b] * sin[k], xi = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  };
}
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

async function features(x, progress) {
  const F = Math.max(1, Math.floor((x.length - N) / HOP)), B = 24, fft = makeFFT(N);
  const win = Float32Array.from({ length: N }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / N));
  const edge = Array.from({ length: B + 1 }, (_, i) => Math.round(2 * Math.pow(420 / 2, i / B)));
  for (let i = 1; i <= B; i++) if (edge[i] <= edge[i - 1]) edge[i] = edge[i - 1] + 1;
  const on = new Float32Array(F), low = new Float32Array(F), cen = new Float32Array(F), rms = new Float32Array(F);
  const hist = [0, 1, 2].map(() => new Float32Array(B)), re = new Float32Array(N), im = new Float32Array(N);
  let last = performance.now();
  for (let f = 0; f < F; f++) {
    const o = f * HOP; let e = 0;
    for (let i = 0; i < N; i++) { const v = x[o + i]; e += v * v; re[i] = v * win[i]; }
    rms[f] = Math.sqrt(e / N); im.fill(0); fft(re, im);
    const cur = hist[f % 3], old = hist[(f + 1) % 3]; let s = 0, l = 0, c = 0;
    for (let b = 0; b < B; b++) {
      let m = 0; for (let k = edge[b]; k < edge[b + 1]; k++) m += Math.hypot(re[k], im[k]);
      cur[b] = Math.log1p(4 * m / (edge[b + 1] - edge[b]));
      const d = f > 1 ? Math.max(0, cur[b] - old[b]) : 0; s += d; c += d * b; if (b < 7) l += d;
    }
    on[f] = s; low[f] = l; cen[f] = s > 0 ? c / s : 0;
    if ((f & 127) === 0 && performance.now() - last > 30) { progress && progress(f / F); await new Promise(r => setTimeout(r)); last = performance.now(); }
  }
  return { F, on, low, cen, rms };
}
function flatten(a, r) { // まわりの平均を引いて、ばらつきをそろえる
  const n = a.length, ps = new Float64Array(n + 1), out = new Float32Array(n); let q = 0;
  for (let i = 0; i < n; i++) ps[i + 1] = ps[i] + a[i];
  for (let i = 0; i < n; i++) { const lo = Math.max(0, i - r), hi = Math.min(n, i + r); out[i] = Math.max(0, a[i] - (ps[hi] - ps[lo]) / (hi - lo)); q += out[i] ** 2; }
  q = Math.sqrt(q / n) || 1; for (let i = 0; i < n; i++) out[i] /= q; return out;
}
function tempo(o) {
  const n = o.length, at = lag => { const i = Math.floor(lag), f = lag - i, M = Math.min(n - i - 1, 24000); let a = 0, b = 0; for (let t = 0; t < M; t++) { a += o[t] * o[t + i]; b += o[t] * o[t + i + 1]; } return (a * (1 - f) + b * f) / Math.max(1, M); };
  let best = 0, p = 48;
  for (let lag = 30; lag <= 100; lag++) {
    const bpm = 60 * FPS / lag, w = Math.exp(-.5 * (Math.log2(bpm / 128) / .75) ** 2), s = w * (at(lag) + .5 * at(lag * 2) + .6 * at(lag * 3) + .5 * at(lag * 4));
    if (s > best) { best = s; p = lag; }
  }
  for (const mul of [4, 16]) { // 何拍も先で合わせて細かく決める
    const span = mul === 4 ? 1.2 : .3; let b = -1, q = p;
    for (let d = -span; d <= span; d += span / 12) { const s = at((p + d) * mul); if (s > b) { b = s; q = p + d; } }
    p = q;
  }
  return p;
}
function beats(o, p) {
  const n = o.length, C = new Float32Array(n), P = new Int32Array(n).fill(-1), a = Math.round(p / 2), b = Math.round(p * 2), pen = new Float32Array(b + 1);
  for (let d = a; d <= b; d++) pen[d] = -60 * Math.log(d / p) ** 2 * 5;
  for (let i = 0; i < n; i++) {
    let m = 0, k = -1; for (let d = a; d <= b && d <= i; d++) { const s = C[i - d] + pen[d]; if (s > m) { m = s; k = i - d; } }
    C[i] = o[i] + m; P[i] = k;
  }
  let e = n - 1; for (let i = Math.max(0, n - b); i < n; i++) if (C[i] > C[e]) e = i;
  const r = []; for (let i = e; i >= 0; i = P[i]) r.push(i); r.reverse();
  while (r[0] - p > 0) r.unshift(r[0] - p);
  while (r[r.length - 1] + p < n) r.push(r[r.length - 1] + p);
  return r.map((_, i) => { // 近くの拍に直線をあてて、ゆれをならす
    let c = 0, sx = 0, sy = 0, xx = 0, xy = 0;
    for (let j = Math.max(0, i - 10); j <= Math.min(r.length - 1, i + 10); j++) { const x = j - i; c++; sx += x; sy += r[j]; xx += x * x; xy += x * r[j]; }
    const k = (c * xy - sx * sy) / (c * xx - sx * sx || 1); return (sy - k * sx) / c;
  });
}
// ---- 歌を追う：左右の真ん中にある音から、のびのある音程のついた音（歌・主旋律）を探す ----
async function melody(L, R, progress) {
  const n = 2048, hop = HOP * 2, F = Math.max(0, Math.floor((L.length - n) / hop)), fft = makeFFT(n), K = 430, C = 73, df = SR / n;
  const win = Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n)), re = new Float32Array(n), im = new Float32Array(n), V = new Float32Array(K + 2), E = new Float32Array(K + 2), S = new Float32Array(F * C);
  const bins = Array.from({ length: C }, (_, c) => Array.from({ length: 8 }, (_, h) => Math.round((h + 1) * 130 * 2 ** (c / 24) / df)).filter(b => b < K));
  let last = performance.now();
  for (let f = 0; f < F; f++) {
    const o = f * hop; for (let i = 0; i < n; i++) { re[i] = L[o + i] * win[i]; im[i] = R[o + i] * win[i]; } fft(re, im);
    for (let k = 4; k <= K; k++) { // 左右を分けて、真ん中の成分だけ残す
      const a = re[k], b = im[k], c = re[n - k], d = im[n - k], lr = (a + c) / 2, li = (b - d) / 2, rr = (b + d) / 2, ri = (c - a) / 2;
      V[k] = Math.max(0, Math.hypot(lr + rr, li + ri) - 1.5 * Math.hypot(lr - rr, li - ri)) / 2;
    }
    let run = 0; for (let k = 4; k < 17; k++) run += V[k];
    for (let k = 10; k < K - 7; k++) { E[k] = Math.sqrt(Math.max(0, V[k] - 1.3 * run / 13)); run += V[k + 7] - V[k - 6]; } // 太鼓のような広がった音を引く
    for (let c = 0; c < C; c++) { let s = 0, w = 1; for (const b of bins[c]) { s += w * Math.max(E[b], .8 * E[b - 1], .8 * E[b + 1]); w *= .86; } S[f * C + c] = s; }
    if ((f & 63) === 0 && performance.now() - last > 30) { progress && progress(f / F); await new Promise(r => setTimeout(r)); last = performance.now(); }
  }
  if (F < 20) return [];
  const tops = new Float32Array(F); for (let f = 0; f < F; f++) { let m = 0; for (let c = 0; c < C; c++) m = Math.max(m, S[f * C + c]); tops[f] = m; }
  const ref = Float32Array.from(tops).sort()[Math.floor(F * .9)] || 1; let A = new Float32Array(C), B = new Float32Array(C); const from = new Uint8Array(F * C);
  for (let f = 0; f < F; f++) { // 音程がむやみに飛ばない道すじを選ぶ
    let g = 0; for (let c = 1; c < C; c++) if (A[c] > A[g]) g = c;
    for (let c = 0; c < C; c++) { let m = A[g] - .7, k = g; for (let d = -10; d <= 10; d++) { const q = c + d; if (q >= 0 && q < C) { const v = A[q] - .05 * Math.abs(d); if (v > m) { m = v; k = q; } } } B[c] = m + S[f * C + c] / ref; from[f * C + c] = k; }
    [A, B] = [B, A]; if ((f & 511) === 0) { const m = Math.max(...A); for (let c = 0; c < C; c++) A[c] -= m; }
  }
  const path = new Uint8Array(F); let c = 0; for (let q = 1; q < C; q++) if (A[q] > A[c]) c = q; for (let f = F - 1; f >= 0; f--) { path[f] = c; c = from[f * C + c]; }
  const en = new Float32Array(F), med = (a, i) => { const x = [a[Math.max(0, i - 1)], a[i], a[Math.min(F - 1, i + 1)]].sort((p, q) => p - q); return x[1]; };
  for (let f = 0; f < F; f++) en[f] = S[f * C + path[f]] / ref;
  const notes = []; let cur = null; const close = f => { if (cur && f - cur.a >= 4) { cur.b = f; notes.push(cur); } cur = null; };
  for (let f = 1; f < F - 3; f++) {
    const e = med(en, f), p = med(path, f); if (e < (cur ? .3 : .4)) { close(f); continue; }
    let cut = !cur;
    if (cur) {
      const j = k => Math.abs(path[f + k] - cur.p) >= 2; if (j(0) && j(1) && j(2)) cut = true; // 音程が変わった
      if (f - cur.a > 5) { let lo = 9; for (let k = 1; k <= 5; k++) lo = Math.min(lo, en[f - k]); if (lo < .55 && en[f] > lo * 1.7 && en[f + 1] > lo * 1.7 && en[f] > .5) cut = true; } // 同じ高さで歌い直した
    }
    if (cut) { close(f); cur = { a: f, p, e: 0, n: 0 }; }
    if (f - cur.a < 6) cur.p = cur.n ? Math.round((cur.p * cur.n + p) / (cur.n + 1)) : p; cur.n++; cur.e = Math.max(cur.e, e);
  }
  close(F - 3); return notes.map(v => ({ t: (v.a * hop + n / 2) / SR, end: (v.b * hop + n / 2) / SR, p: v.p, e: v.e }));
}
const T0 = (N * .5 + HOP) / SR - .007; // 枠の番号から音の立ち上がりの時刻へ
function chart(f, o, bt, lv, seed, voc) {
  const L = LEVELS[lv], R = rng(seed + lv * 7919), slots = [], peak = t => { let m = 0, k = 0; for (let i = Math.max(0, Math.round(t) - 3); i <= Math.min(f.F - 1, Math.round(t) + 3); i++) if (o[i] >= m) { m = o[i]; k = i; } return [m, k]; };
  const srt = Float32Array.from(f.rms).sort(), loud = srt[Math.floor(srt.length * .7)] || 1e-6;
  let ph = 0, bp = -1; for (let q = 0; q < 4; q++) { let s = 0; for (let i = q; i < bt.length; i += 4) s += f.low[clamp(Math.round(bt[i]), 0, f.F - 1)]; if (s > bp) { bp = s; ph = q; } }
  for (let i = 0; i < bt.length - 1; i++) for (let q = 0; q < 4; q++) {
    const w = L.w[q === 0 ? 0 : q === 2 ? 1 : 2]; if (!w && !voc) continue;
    const t = bt[i] + (bt[i + 1] - bt[i]) * q / 4, [s, k] = peak(t);
    slots.push({ b: i, q, t: t / FPS + T0, s: s * w, raw: s, c: f.cen[k], e: f.rms[k] / loud, bar: (i - ph) % 4 === 0 && q === 0 });
  }
  const end = f.F / FPS - .6, pick = [], beat = 60 / bpmOf(bt);
  if (voc) { // 歌の音を、いちばん近い4分の1拍の線に置く
    let i = 0; const used = new Map();
    for (const v of voc) {
      while (i < slots.length - 1 && Math.abs(slots[i + 1].t - v.t) <= Math.abs(slots[i].t - v.t)) i++;
      const s = slots[i]; if (!s || Math.abs(s.t - v.t) > beat / 4) continue; const len = v.end - v.t, sc = 5 + v.e + Math.min(1.6, len / beat) + (s.q === 0 ? .7 : s.q === 2 ? .35 : 0);
      if (!used.has(s) || used.get(s).sc < sc) used.set(s, { sc, v, len });
    }
    for (const [s, u] of used) {
      let lo = 99, hi = 0; for (const v of voc) if (Math.abs(v.t - s.t) < beat * 8) { lo = Math.min(lo, v.p); hi = Math.max(hi, v.p); }
      s.sing = 1; s.s = u.sc; s.raw = 9; s.e = Math.max(s.e, .5); s.want = hi - lo < 3 ? 2.5 : (u.v.p - lo) / (hi - lo) * 5; s.len = u.len; s.p = u.v.p;
    }
    const near = t => voc.some(v => v.t < t + beat * .9 && v.end > t - beat * .9);
    for (const s of slots) if (!s.sing) { if (!L.w[s.q === 0 ? 0 : s.q === 2 ? 1 : 2]) s.raw = 0; else if (near(s.t)) { if (lv < 3 || s.q % 2) s.raw = 0; else s.s *= .5; } }
  }
  for (let g = 0; g < bt.length; g += 8) {
    const c = slots.filter(s => s.b >= g && s.b < g + 8 && s.t > 1 && s.t < end && s.e > .06 && s.raw > .25); if (!c.length) continue;
    const dur = (bt[Math.min(bt.length - 1, g + 8)] - bt[g]) / FPS, act = clamp(c.reduce((a, s) => a + s.e, 0) / c.length, voc ? .8 : .35, 1.15);
    let k = Math.round(L.nps * dur * act); c.sort((a, b) => b.s - a.s);
    for (const s of c) { if (!k) break; if (pick.every(p => Math.abs(p.t - s.t) >= L.gap)) { pick.push(s); k--; } }
  }
  pick.sort((a, b) => a.t - b.t);
  const cs = pick.map(s => s.c).sort((a, b) => a - b), notes = [], busy = [0, 0, 0, 0, 0, 0], per = 60 / bpmOf(bt);
  let p1 = -1, p2 = -1, pt = -9, pp = -1;
  pick.forEach((s, i) => {
    let lo = 0; while (lo < cs.length && cs[lo] < s.c) lo++;
    const want = s.sing ? s.want : lo / Math.max(1, cs.length) * 5.99 - .5, held = busy.findIndex(b => b > s.t - .05), dt = s.t - pt;
    const ok = l => busy[l] < s.t - .12 && (held < 0 || l !== held && (held < 3 ? l >= 3 : l <= 2));
    const choose = no => { const w = [0, 1, 2, 3, 4, 5].map(l => !ok(l) || l === no ? 0 : Math.exp(-Math.abs(l - want) / (s.sing ? .45 : 1.3)) * (l === p1 ? (dt < .16 ? .02 : s.sing && s.p === pp ? 1 : dt < .3 ? .04 : .3) : 1) * (l === p2 ? .6 : 1) * (dt < .2 && p1 >= 0 && (l < 3) === (p1 < 3) ? .35 : 1)); let r = R() * w.reduce((a, b) => a + b, 0); for (let l = 0; l < 6; l++) if ((r -= w[l]) < 0) return l; return w.findIndex(v => v); };
    const l = choose(-1); if (l < 0) return;
    const gap = (pick[i + 1]?.t ?? end) - s.t; let d = 0;
    const a = Math.round((s.t - T0) * FPS), z = Math.min(f.F - 1, a + Math.round(per * 1.5 * FPS)); let sus = 0; for (let j = a; j < z; j++) sus += f.rms[j]; sus /= Math.max(1, (z - a)) * (f.rms[clamp(a + 2, 0, f.F - 1)] || 1);
    if (s.sing) { const m = Math.floor(Math.min(s.len / per + .2, gap / per - .5) * 2) / 2; if (m >= 1 && m * per > .4) d = Math.min(8, m) * per; }
    else if (gap > per * 1.4 && sus > .55) d = Math.min(4, Math.floor((gap / per - .5) * 2) / 2) * per;
    else if (held < 0 && s.q % 2 === 0 && R() < L.hold) d = per * (R() < .5 ? 2 : 1);
    if (s.t + d > end) d = 0;
    let fl = 0; if (lv && gap - d > .15 && R() < (d ? L.hf : L.fl * (s.bar || s.q === 0 ? 2.5 : 1) * (s.sing ? .7 : 1))) fl = 1; // フリック
    notes.push({ t: s.t, l, d, f: fl }); if (d) busy[l] = s.t + d;
    if (!fl && held < 0 && !d && (s.bar || s.q === 0) && dt > .14 && gap > .14 && R() < L.dbl * (s.bar ? 2.5 : 1)) { const m = choose(l); if (m >= 0 && m !== l) notes.push({ t: s.t, l: m, d: 0, f: 0 }); }
    p2 = p1; p1 = l; pt = s.t; pp = s.sing ? s.p : -1;
  });
  return notes.map(n => [+n.t.toFixed(3), n.l, +n.d.toFixed(3), n.f]);
}
const bpmOf = bt => 60 * FPS * (bt.length - 1) / (bt[bt.length - 1] - bt[0]);
async function analyzeSong(Lc, Rc, seed, progress) {
  const x = Lc === Rc ? Lc : Lc.map((v, i) => (v + Rc[i]) / 2), f = await features(x, p => progress && progress(p * .45));
  if (f.F < 800) throw new Error('short');
  if (f.rms.every(v => v < 1e-4)) throw new Error('silent');
  const o = flatten(f.on, 50), lo = flatten(f.low, 50), bt0 = beats(o, tempo(o.map((v, i) => v + lo[i])));
  const bt = bpmOf(bt0) < 88 ? bt0.flatMap((b, i) => i < bt0.length - 1 ? [b, (b + bt0[i + 1]) / 2] : [b]) : bt0; // 遅く数えたときは倍に割る
  const voc = await melody(Lc, Rc, p => progress && progress(.45 + p * .5));
  return { v: 4, bpm: Math.round(bpmOf(bt)), beats: bt.map(b => +(b / FPS + T0).toFixed(3)), charts: LEVELS.map((_, i) => chart(f, o, bt, i, seed)), sing: LEVELS.map((_, i) => chart(f, o, bt, i, seed, voc)), voc };
}
if (typeof module !== 'undefined') module.exports = { analyzeSong, LEVELS, SR };
