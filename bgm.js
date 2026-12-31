// BGM：その場で合成する。選択画面＝シティポップ風、リザルト＝明るいループ、クリア／見合わせ＝短いジングル
window.BGM = (() => {
  let getAc = null, on = () => true, ac = null, bus = null, cur = null, timer = 0, nextT = 0, idx = 0, noise = null, jt = 0, want = null;
  const mf = m => 440 * 2 ** ((m - 69) / 12);
  const env = (g, at, a, peak, len) => { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(.0008, at + len); };
  function osc(type, f, at, len, vol, dest, filt) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; env(g, at, .005, vol, len);
    let n = o; if (filt) { const b = ac.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(filt[0], at); b.frequency.exponentialRampToValueAtTime(filt[1], at + len * .8); b.Q.value = filt[2] || 1; o.connect(b); n = b; }
    n.connect(g).connect(dest); o.start(at); o.stop(at + len + .05);
  }
  function noiseHit(at, len, vol, type, f, dest) {
    if (!noise) { noise = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.frequency.value = f; env(g, at, .002, vol, len); s.connect(b).connect(g).connect(dest); s.start(at); s.stop(at + len + .05);
  }
  const I = { // 楽器
    ep: (at, m, len, v = .1) => { osc('sine', mf(m), at, len, v, bus); osc('sine', mf(m) * 2, at, len * .5, v * .25, bus); osc('triangle', mf(m) * 3, at, .08, v * .12, bus); },
    bell: (at, m, len, v = .09) => { osc('sine', mf(m), at, len + .6, v, bus); osc('sine', mf(m) * 2.76, at, .5, v * .3, bus); osc('sine', mf(m) * 5.4, at, .15, v * .12, bus); },
    pluck: (at, m, len, v = .06) => osc('square', mf(m), at, len, v, bus, [3200, 500, 2]),
    bass: (at, m, len, v = .2) => { osc('triangle', mf(m), at, len, v, bus); osc('sine', mf(m), at, len, v * .7, bus); },
    pad: (at, m, len, v = .025) => { for (const d of [-7, 7]) { const o = ac.createOscillator(), g = ac.createGain(), b = ac.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = mf(m); o.detune.value = d; b.type = 'lowpass'; b.frequency.value = 1400; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + len * .3); g.gain.linearRampToValueAtTime(0, at + len); o.connect(b).connect(g).connect(bus); o.start(at); o.stop(at + len + .05); } },
    brass: (at, m, len, v = .07) => { osc('sawtooth', mf(m), at, len, v, bus, [900, 2600, 1]); osc('sawtooth', mf(m) * 1.005, at, len, v * .6, bus, [900, 2600, 1]); },
    kick: (at, v = .5) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(45, at + .12); env(g, at, .002, v, .3); o.connect(g).connect(bus); o.start(at); o.stop(at + .35); },
    snare: (at, v = .14) => { noiseHit(at, .16, v, 'bandpass', 1900, bus); osc('triangle', 190, at, .08, v * .6, bus); },
    hat: (at, v = .045, open) => noiseHit(at, open ? .22 : .045, v, 'highpass', 7500, bus),
    crash: (at, v = .12) => noiseHit(at, 1.4, v, 'highpass', 5000, bus),
  };
  // ---- 曲 ----
  const MENU_CH = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59], [46, 50, 53, 57], [45, 48, 52, 55], [43, 46, 50, 53], [48, 52, 55, 58]];
  const MEL = [[[0, 72, 2], [2, 77, 2], [4, 81, 2], [6, 84, 4], [12, 81, 2], [14, 79, 2], [16, 76, 6], [24, 74, 2], [26, 76, 2], [28, 79, 4], [32, 77, 6], [40, 72, 2], [42, 74, 2], [44, 76, 4], [48, 74, 8]],
    [[0, 70, 2], [2, 74, 2], [4, 77, 2], [6, 81, 4], [12, 79, 2], [14, 77, 2], [16, 76, 6], [24, 72, 2], [26, 76, 2], [28, 79, 4], [32, 81, 4], [36, 79, 2], [38, 77, 2], [40, 76, 4], [44, 74, 2], [46, 76, 2], [48, 79, 12]]];
  const RES_CH = [[62, 66, 69], [61, 64, 69], [59, 62, 66], [55, 59, 62]], RES_B = [38, 33, 35, 31];
  const T = {
    menu: { bpm: 100, vol: .42, step(i, t, s) { // 発車メロディ風のシティポップ
      const bar = (i >> 4) % 8, st = i % 16, ch = MENU_CH[bar], loop = i >> 7;
      if (st === 0) { ch.forEach(m => I.ep(t, m, s * 7)); I.pad(t, ch[0] + 12, s * 16); }
      if (st === 10) ch.forEach(m => I.ep(t, m, s * 5, .07));
      if ([0, 6, 8, 14].includes(st)) I.bass(t, ch[0] - 12 + (st === 14 ? 12 : 0), s * (st === 0 ? 5 : 2));
      if (loop > 0 || bar >= 4) { if (st === 0 || st === 8) I.kick(t, .35); if (st === 4 || st === 12) I.snare(t, .08); if (st % 2 === 0) I.hat(t, st % 4 ? .025 : .04, st === 14); }
      if (loop % 2 === 0) for (const [p, m, l] of MEL[bar >> 2]) if (p === (bar % 4) * 16 + st) I.bell(t, m, s * l);
    } },
    result: { bpm: 124, vol: .38, step(i, t, s) { // 明るいループ
      const bar = (i >> 4) % 4, st = i % 16, ch = RES_CH[bar], arp = [0, 1, 2, 1];
      if (st % 4 === 0) I.kick(t, .42); if (st === 4 || st === 12) I.snare(t, .12); if (st % 4 === 2) I.hat(t, .05, st === 14);
      I.pluck(t, ch[arp[st % 4]] + 12 + (st >= 8 ? 12 * (st % 8 === 6) : 0), s * 1.8);
      if (st % 2 === 0) I.bass(t, RES_B[bar] + (st % 4 === 2 ? 12 : 0), s * 1.6, .17);
      if (st === 0) I.pad(t, ch[0], s * 16, .02);
    } },
  };
  const J = {
    clear: { dur: 3.1, run(t) { // ファンファーレ
      [[0, 60], [.13, 64], [.26, 67]].forEach(([d, m]) => I.brass(t + d, m, .14)); I.brass(t + .39, 72, .45);
      [[65, 69, 72], [67, 71, 74]].forEach((c, k) => c.forEach(m => I.brass(t + .95 + k * .3, m, .28, .05))); I.snare(t + .95); I.snare(t + 1.25);
      [72, 76, 79, 84].forEach(m => I.brass(t + 1.55, m, 1.3, .05)); I.kick(t + 1.55, .6); I.crash(t + 1.55, .05);
      [84, 88, 91, 96, 100].forEach((m, k) => I.bell(t + 1.6 + k * .07, m, .2, .05)); I.bass(t + 1.55, 36, 1.2, .25);
    } },
    fail: { dur: 2.6, run(t) { [[0, 67], [.36, 63], [.72, 60]].forEach(([d, m]) => I.ep(t + d, m, .5, .12)); [59, 62, 65].forEach(m => I.ep(t + 1.08, m, 1.4, .09)); I.bass(t + 1.08, 31, 1.3, .2); } },
  };
  function newBus(v) { const g = ac.createGain(); g.gain.value = v; g.connect(ac.destination); return g; }
  function fade(b, f) { if (!b) return; const t = ac.currentTime; b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + f); setTimeout(() => b.disconnect(), f * 1000 + 3000); }
  function pump() { const tr = T[cur]; if (!tr) return; const s = 60 / tr.bpm / 4; if (nextT < ac.currentTime - .1) nextT = ac.currentTime + .05; while (nextT < ac.currentTime + .25) { tr.step(idx++, nextT, s); nextT += s; } }
  function stop(f = .3) { want = null; clearInterval(timer); clearTimeout(jt); timer = 0; cur = null; if (ac && bus) fade(bus, f); bus = null; }
  function play(name) {
    want = name; if (!on() || document.hidden) return; ac = getAc(); if (cur === name) return; stop(.4); want = name;
    cur = name; bus = newBus(T[name].vol); idx = 0; nextT = ac.currentTime + .1; timer = setInterval(pump, 40); pump();
  }
  function jingle(name, then) {
    stop(.15); if (!on()) { then && then(); return; } ac = getAc(); bus = newBus(.32); J[name].run(ac.currentTime + .05); jt = setTimeout(() => { bus && fade(bus, .2); bus = null; then && then(); }, J[name].dur * 1000);
  }
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { const w = cur || want; stop(.05); want = w; } else if (want && !cur) play(want); });
  async function render(name, sec) { // 確認用：音をファイルにせず計算だけで作る
    const keep = [ac, bus]; ac = new OfflineAudioContext(1, 44100 * sec, 44100); bus = newBus(1);
    if (J[name]) J[name].run(.05); else { const tr = T[name], s = 60 / tr.bpm / 4; bus.gain.value = tr.vol; for (let i = 0, t = .05; t < sec; i++, t += s) tr.step(i, t, s); }
    const r = await ac.startRendering(); [ac, bus] = keep; return r.getChannelData(0);
  }
  return { init(a, o) { getAc = a; on = o; }, play, stop, jingle, render, get name() { return cur; } };
})();
