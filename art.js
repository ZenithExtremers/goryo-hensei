// 5人と背景の絵。すべて canvas に線で描く
const INK = '#1b1d33', SKIN = '#f0c3a4', HAIR = '#7d5233';
const COL = ['#dbb823', '#014abb', '#ce1b0e', '#057125', '#be4a56', '#f07a12'];
const LITE = ['#ffe36b', '#5b9bff', '#ff6a5a', '#45cf72', '#ff9aa8', '#ffb35a'];
const NUM = [3, 2, 1, 4, 5, 6];
const THEMES = {
  night:  { name: '夜行列車', sky: ['#0a0c26', '#272c6b'], body: '#3b427f', rim: '#6871bd', glass: '#8fd8ff', floor: '#161a42', deco: 'stars' },
  euro:   { name: 'ユーロビート', sky: ['#3a0030', '#c4104e'], body: '#7a1240', rim: '#ffcf3f', glass: '#ffe9a0', floor: '#2c0524', deco: 'rays' },
  morning:{ name: '朝のホーム', sky: ['#3fa9ee', '#c9efff'], body: '#f4f6f8', rim: '#1c7a4a', glass: '#2c4460', floor: '#58636f', deco: 'clouds' },
  city:   { name: '終電の街', sky: ['#1c1147', '#f0718c'], body: '#e6dccb', rim: '#e2603e', glass: '#ffd892', floor: '#251845', deco: 'city' },
  techno: { name: 'テクノ地下鉄', sky: ['#000', '#06282d'], body: '#10191c', rim: '#19e6cf', glass: '#19e6cf', floor: '#030808', deco: 'grid' },
};
const P = s => new Path2D(s);
const HEADP = {
  hair: P('M-29 -74L-37 -84L-33 -92L-41 -102L-35 -110L-38 -124L-28 -128L-24 -142L-12 -139L-2 -149L8 -141L21 -143L26 -131L37 -126L35 -112L41 -102L33 -93L37 -84L29 -74Z'),
  face: P('M-25 -112H25V-78Q22 -54 0 -52Q-22 -54 -25 -78Z'),
  bang: P('M-27 -92L-29 -112L-24 -124H24L29 -112L27 -92L22 -108L13 -101L8 -112L-3 -101L-9 -111L-20 -100Z'),
  bangL: P('M-26 -94L-21 -101L-9 -111L-3 -101L8 -112L13 -101L22 -108L26 -94'),
  shine: P('M-22 -120Q-14 -132 -4 -134M6 -133Q18 -130 22 -118M-8 -120L-4 -128'),
  bar: P('M-28 -98H28'),
  lens: P('M-3 -99H-26Q-28 -78 -15 -78Q-4 -79 -3 -99ZM3 -99H26Q28 -78 15 -78Q4 -79 3 -99Z'),
  glint: P('M8 -94L13 -84M-20 -94L-15 -84'), mouth: P('M-7 -63H7'),
};
const BODY = P('M-17 -44Q0 -30 17 -44L42 -50L41 -12L39 74Q0 80 -39 74L-41 -12L-42 -50Z'), NECK = P('M-12 -62H12V-34H-12Z');
const RAILS = [P('M-36 -3H2'), P('M9 13L-9 34'), P('M26 -20L33 -38'), P('M34 -3H40')];
function st(g, p, c, w) { g.strokeStyle = c; g.lineWidth = w; g.stroke(p); }
function drawBody(g, i) {
  const c = COL[i]; g.lineJoin = 'round'; g.lineCap = 'butt';
  g.fillStyle = '#dba987'; g.fill(NECK); st(g, NECK, INK, 4); g.fillStyle = c; g.fill(BODY); st(g, BODY, INK, 4);
  for (const r of RAILS) { st(g, r, INK, 11); g.setLineDash([9, 6]); g.lineDashOffset = -3; st(g, r, '#fff', 6.5); g.setLineDash([]); g.lineDashOffset = 0; }
  const o = new Path2D(); o.arc(18, -3, 18, 0, 7); g.fill(o); st(g, o, INK, 11); g.setLineDash([11, 7.85]); st(g, o, '#fff', 6.5); g.setLineDash([]);
  g.fillStyle = '#ffd84a'; g.fillRect(-22, -6.2, 9, 6.4);
  g.font = '900 24px Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.strokeStyle = INK; g.lineWidth = 5; g.strokeText(NUM[i], 18, 5.5); g.fillStyle = '#fff'; g.fillText(NUM[i], 18, 5.5);
}
function drawHead(g) {
  const h = HEADP; g.lineJoin = 'round'; g.lineCap = 'butt';
  g.fillStyle = HAIR; g.fill(h.hair); st(g, h.hair, INK, 4); g.fillStyle = SKIN; g.fill(h.face); st(g, h.face, INK, 4);
  g.fillStyle = HAIR; g.fill(h.bang); st(g, h.bangL, INK, 3); g.lineCap = 'round'; st(g, h.shine, '#a87849', 4);
  st(g, h.bar, INK, 9); st(g, h.lens, INK, 8); g.fillStyle = '#20222e'; g.fill(h.lens); st(g, h.lens, '#f4f1ea', 4); st(g, h.bar, '#f4f1ea', 4);
  g.lineCap = 'butt'; st(g, h.glint, '#8b93ab', 3); g.lineCap = 'round'; st(g, h.mouth, '#a5604f', 4);
}
let sprites = null;
function makeSprites(k) { // 体と頭は先に絵にしておく
  const mk = (x, y, w, h, f) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); const g = c.getContext('2d'); g.scale(k, k); g.translate(-x, -y); f(g); return { c, x, y, w, h }; };
  sprites = { body: COL.map((_, i) => mk(-50, -70, 100, 155, g => drawBody(g, i))), head: mk(-48, -156, 96, 112, drawHead) };
}
// ポーズ：[左ひじx,y, 左手x,y, 右ひじx,y, 右手x,y, 腰のずれ, 傾き, ひざ, 腕が前か]
const POSES = {
  base: [-88, -74, -32, -88, 88, -74, 32, -88, 0, 0, 0, 0],
  up: [-72, -98, -62, -158, 72, -98, 62, -158, 0, 0, 6, 0],
  ptR: [-78, -4, -38, 26, 80, -86, 122, -136, 8, .07, 10, 1],
  ptL: [-80, -86, -122, -136, 78, -4, 38, 26, -8, -.07, 10, 1],
  wide: [-90, -44, -142, -50, 90, -44, 142, -50, 0, 0, 22, 1],
  pisA: [-78, 4, -24, 10, 78, -10, 108, 22, 8, 0, 16, 1],
  pisB: [-78, -10, -108, 22, 78, 4, 24, 10, -8, 0, 16, 1],
  down: [-66, 14, -102, 60, 66, 14, 102, 60, 0, 0, 26, 1],
  wave: [-88, -60, -132, -20, 86, -74, 132, -116, 0, .05, 8, 1],
};
const HITS = ['ptR', 'wide', 'up', 'pisA', 'ptL', 'down', 'pisB', 'wave'];
function drawMan(g, x, y, s, i, p, bob, glow) { // x,y は足もとの真ん中
  const hip = p[8], sq = p[10] + bob * 9, sh = sq;
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 2, 58, 9, 0, 0, 7); g.fill();
  if (glow > 0) { const r = g.createRadialGradient(0, -170, 20, 0, -170, 200); r.addColorStop(0, LITE[i]); r.addColorStop(1, LITE[i] + '00'); g.globalAlpha = glow * .75; g.fillStyle = r; g.fillRect(-200, -370, 400, 400); g.globalAlpha = 1; }
  g.translate(0, -190); g.lineJoin = 'round';
  const leg = k => { g.beginPath(); g.moveTo(k * 18 + hip, 66 + sh); g.lineTo(k * (22 + sq * .9) + hip * .5, 128 + sq * .4); g.lineTo(k * 23, 184); };
  g.lineCap = 'butt';
  for (const k of [-1, 1]) { g.fillStyle = INK; g.beginPath(); g.ellipse(k * 26, 185, 19, 8, 0, 0, 7); g.fill(); leg(k); g.strokeStyle = INK; g.lineWidth = 37; g.stroke(); leg(k); g.strokeStyle = '#f7f7f4'; g.lineWidth = 29; g.stroke(); }
  g.translate(hip, sh); g.rotate(p[9]);
  g.fillStyle = '#f7f7f4'; g.fillRect(-32, 58, 64, 26);
  const arms = () => {
    for (const k of [0, 1]) {
      const o = k * 4, d = k ? 1 : -1, sx = d * 34, sy = -38, ex = p[o], ey = p[o + 1], hx = p[o + 2], hy = p[o + 3], mx = sx + (ex - sx) * .55, my = sy + (ey - sy) * .55;
      const arm = () => { g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.lineTo(hx, hy); }, slv = () => { g.beginPath(); g.moveTo(sx - d * 6, sy + 4); g.lineTo(mx, my); };
      g.lineCap = 'round'; arm(); g.strokeStyle = INK; g.lineWidth = 25; g.stroke(); arm(); g.strokeStyle = SKIN; g.lineWidth = 17; g.stroke();
      g.fillStyle = SKIN; g.beginPath(); g.arc(hx, hy, 12, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
      g.lineCap = 'butt'; slv(); g.strokeStyle = INK; g.lineWidth = 40; g.stroke(); slv(); g.strokeStyle = COL[i]; g.lineWidth = 32; g.stroke();
    }
  };
  const put = a => g.drawImage(a.c, a.x, a.y, a.w, a.h);
  if (p[11] < .5) arms(); put(sprites.body[i]); if (p[11] >= .5) arms(); put(sprites.head);
  g.restore();
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
function drawBack(g, W, H, yT, th) { // 動かない背景（1回だけ描く）
  const T = THEMES[th] || THEMES.night, R = rng(77), sky = g.createLinearGradient(0, 0, 0, yT);
  sky.addColorStop(0, T.sky[0]); sky.addColorStop(1, T.sky[1]); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const cx = W / 2;
  if (T.deco === 'stars') for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(255,255,255,${.3 + R() * .6})`; g.fillRect(R() * W, R() * yT * .9, 1.6, 1.6); }
  if (T.deco === 'rays') for (let i = 0; i < 14; i++) { const a = Math.PI + i * Math.PI / 14; g.fillStyle = 'rgba(255,207,63,.34)'; g.beginPath(); g.moveTo(cx, yT); g.lineTo(cx + W * Math.cos(a), yT + W * Math.sin(a)); g.lineTo(cx + W * Math.cos(a + .11), yT + W * Math.sin(a + .11)); g.fill(); }
  if (T.deco === 'clouds') { g.fillStyle = '#fff'; for (const [x, y, s] of [[.1, .25, 1], [.88, .18, 1.2], [.2, .62, .7]]) for (const [a, b, r] of [[-30, 4, 16], [-8, -6, 24], [18, 0, 20], [38, 6, 13]]) { g.beginPath(); g.arc(x * W + a * s, y * yT + b * s, r * s, 0, 7); g.fill(); } }
  if (T.deco === 'city') { g.fillStyle = '#ffd1a8'; g.beginPath(); g.arc(W * .86, yT * .5, yT * .2, 0, 7); g.fill(); for (let x = 0; x < W; x += 34) { const h = yT * (.3 + R() * .5); g.fillStyle = '#2a1a58'; g.fillRect(x, yT - h, 32, h); g.fillStyle = '#ffd892'; for (let y = yT - h + 7; y < yT - 8; y += 12) for (let k = 5; k < 28; k += 9) if (R() < .4) g.fillRect(x + k, y, 4, 6); } }
  if (T.deco === 'grid') { g.strokeStyle = 'rgba(25,230,207,.4)'; g.lineWidth = 1.5; for (let i = 1; i < 9; i++) { const a = i / 8; g.strokeRect(cx - cx * a, yT * (1 - a) * .6, W * a, yT * 2); } for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(cx, yT * .6); g.lineTo(i * W / 8, 0); g.stroke(); } }
  g.fillStyle = T.floor; g.fillRect(0, yT, W, H - yT);
  const tw = Math.min(W * .46, yT * 2.6), tx = cx - tw / 2, ty = yT * .05; // 列車の顔
  g.fillStyle = T.body; g.strokeStyle = T.rim; g.lineWidth = Math.max(3, yT * .022);
  g.beginPath(); g.moveTo(tx, yT + 6); g.lineTo(tx, ty + yT * .3); g.quadraticCurveTo(tx, ty, cx, ty); g.quadraticCurveTo(tx + tw, ty, tx + tw, ty + yT * .3); g.lineTo(tx + tw, yT + 6); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#0b0c1f'; rr(g, cx - tw * .2, ty + yT * .05, tw * .4, yT * .11, 5); g.fill();
  COL.forEach((c, i) => { g.fillStyle = LITE[i]; g.beginPath(); g.arc(cx + (i - 2.5) * tw * .058, ty + yT * .105, yT * .027, 0, 7); g.fill(); });
  g.fillStyle = T.glass; rr(g, tx + tw * .08, ty + yT * .2, tw * .84, yT * .4, 10); g.fill();
  g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(tx + tw * .16, ty + yT * .6); g.lineTo(tx + tw * .3, ty + yT * .2); g.lineTo(tx + tw * .4, ty + yT * .2); g.lineTo(tx + tw * .26, ty + yT * .6); g.fill();
}
