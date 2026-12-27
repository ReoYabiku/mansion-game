// 効果音。音声ファイルは使わず、その場で合成する
(function () {
  let ctx = null, on = true;
  try { on = localStorage.getItem('yuremasu-sound') !== 'off'; } catch (e) {}
  function ac() {
    if (!on) return null;
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; } catch (e) { return null; }
  }
  function tone(f, t, type = 'sine', vol = 0.2, to = f, at = 0) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), s = c.currentTime + at;
    o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t);
    g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.001, s + t);
    o.connect(g).connect(c.destination); o.start(s); o.stop(s + t);
  }
  function noise(t, cut, vol = 0.25, at = 0) {
    const c = ac(); if (!c) return;
    const n = Math.floor(c.sampleRate * t), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol; s.buffer = b;
    s.connect(f).connect(g).connect(c.destination); s.start(c.currentTime + at);
  }
  window.Sound = {
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem('yuremasu-sound', on ? 'on' : 'off'); } catch (e) {} return on; },
    tap() { tone(520, 0.06, 'triangle', 0.12); },
    drill() { tone(90, 0.5, 'sawtooth', 0.07, 160); noise(0.5, 900, 0.12); },
    pile() { for (let k = 0; k < 3; k++) { tone(130, 0.14, 'square', 0.1, 50, k * 0.2); noise(0.1, 1800, 0.2, k * 0.2); } },
    ok() { tone(660, 0.12, 'triangle', 0.16); tone(990, 0.2, 'triangle', 0.16, 990, 0.1); },
    bad() { tone(220, 0.18, 'square', 0.08, 160); tone(150, 0.3, 'square', 0.08, 90, 0.16); },
    pour() { noise(0.7, 600, 0.3); tone(80, 0.25, 'sine', 0.3, 45, 0.5); },
    rain() { noise(1.6, 3500, 0.16); },
    quake(s) { noise(3, 140, Math.min(0.9, s * 0.8)); tone(42, 3, 'sine', 0.4, 30); for (let k = 0; k < 8; k++) noise(0.08, 2500, 0.06 * s, 0.3 + k * 0.3); },
    crash() { noise(1.4, 700, 0.8); tone(70, 1, 'sawtooth', 0.25, 25); },
    stamp(at = 0) { tone(110, 0.16, 'square', 0.18, 50, at); },
    // 打診：浮いたタイルは軽く高く響き、よいタイルは低くすぐ消える
    tile(bad) { if (bad) { tone(1450, 0.16, 'triangle', 0.2, 1250); tone(2300, 0.09, 'sine', 0.08, 2000); } else { tone(420, 0.05, 'triangle', 0.24, 260); noise(0.03, 1200, 0.12); } },
  };
})();
