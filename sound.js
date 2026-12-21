// 効果音（Web Audio API で合成。音声ファイルは使わない）
const rand = (a, b) => a + Math.random() * (b - a);

export const Sound = {
  ctx: null, master: null, noise: null, muted: false, vol: 0.8,
  lastCheer: -10, excite: 0,

  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    // マスター（軽いコンプレッサーで音割れを防ぐ）
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master = c.createGain(); this.master.gain.value = this.vol;
    this.comp.connect(this.master).connect(c.destination);
    // 野外の残響
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(2.4, 2.8);
    this.wet = c.createGain(); this.wet.gain.value = 0.35;
    this.verb.connect(this.wet).connect(this.comp);
    // ノイズ素材
    const len = c.sampleRate * 3;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbience();
  },
  out(node, dry = 1, wet = 0.5) {
    const g1 = this.ctx.createGain(); g1.gain.value = dry; node.connect(g1).connect(this.comp);
    const g2 = this.ctx.createGain(); g2.gain.value = wet; node.connect(g2).connect(this.verb);
  },
  impulse(sec, decay) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < c.sampleRate * 0.03 ? i / (c.sampleRate * 0.03) : 1);
    }
    return b;
  },
  toggle() {
    if (!this.ctx) return this.muted;
    this.muted = !this.muted;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol, this.ctx.currentTime, 0.05);
    return this.muted;
  },
  env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); },

  // ---------------------------------------------------------------
  // 観客のざわめき（常時）。excite(0〜1) で「どよめき」が高まる
  // ---------------------------------------------------------------
  startAmbience() {
    const c = this.ctx;
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true;
    this.ambBP = c.createBiquadFilter(); this.ambBP.type = 'bandpass'; this.ambBP.frequency.value = 650; this.ambBP.Q.value = 0.7;
    this.ambG = c.createGain(); this.ambG.gain.value = 0.05;
    // ゆらぎ
    const lfo = c.createOscillator(); lfo.frequency.value = 0.23; const lg = c.createGain(); lg.gain.value = 0.015;
    lfo.connect(lg).connect(this.ambG.gain); lfo.start();
    n.connect(this.ambBP).connect(this.ambG);
    this.out(this.ambG, 1, 0.4);
    n.start();
    // 遠くの話し声（かすかな母音のうなり）
    this.murmur = [];
    for (let i = 0; i < 6; i++) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = rand(120, 260);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rand(500, 900); f.Q.value = 5;
      const g = c.createGain(); g.gain.value = 0;
      const pan = c.createStereoPanner(); pan.pan.value = rand(-0.9, 0.9);
      o.connect(f).connect(g).connect(pan); this.out(pan, 1, 0.6); o.start();
      this.murmur.push({ o, f, g, next: 0 });
    }
  },
  setExcitement(x) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.excite += (x - this.excite) * 0.05;
    const e = this.excite;
    this.ambG.gain.setTargetAtTime(0.05 + e * 0.2, t, 0.3);
    this.ambBP.frequency.setTargetAtTime(650 + e * 650, t, 0.3);
    for (const m of this.murmur) {
      if (t < m.next) continue;
      m.next = t + rand(0.3, 1.4);
      m.o.frequency.setTargetAtTime(rand(110, 280) * (1 + e * 0.3), t, 0.2);
      m.f.frequency.setTargetAtTime(rand(450, 1000), t, 0.2);
      m.g.gain.setTargetAtTime(Math.random() < 0.6 ? rand(0.004, 0.012) * (1 + e * 3) : 0, t, 0.15);
    }
  },

  // ---------------------------------------------------------------
  // 法螺貝（ブオォォー）
  // ---------------------------------------------------------------
  conch(delay = 0, dur = 2.6, vol = 0.5, pitch = 1, pan = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const f0 = 233 * pitch;
    const out = c.createGain(); out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol * 0.7, t + 0.12);
    out.gain.linearRampToValueAtTime(vol, t + 0.5);
    out.gain.linearRampToValueAtTime(vol * 0.9, t + dur - 0.35);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    // 吹き鳴らしの濁り
    const shaper = c.createWaveShaper(); const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.5); }
    shaper.curve = curve;
    const pre = c.createGain(); pre.gain.value = 0.6; pre.connect(shaper);
    // 貝殻の共鳴（フォルマント）
    const sum = c.createGain(); sum.gain.value = 1;
    for (const [fq, q, g] of [[480, 3.5, 1.0], [1050, 5, 0.65], [2300, 6, 0.25]]) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
      const gg = c.createGain(); gg.gain.value = g * 3; shaper.connect(bp).connect(gg).connect(sum);
    }
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const pn = c.createStereoPanner(); pn.pan.value = pan;
    sum.connect(lp).connect(out).connect(pn);
    this.out(pn, 1, 0.9);
    // 音程の動き：低く吹き出し、持ち上がって伸び、最後に落ちる
    const vib = c.createOscillator(); vib.frequency.value = 4.6; const vg = c.createGain(); vg.gain.value = f0 * 0.012; vib.connect(vg);
    for (const [type, mul, g] of [['sawtooth', 1, 0.7], ['square', 1, 0.25], ['sawtooth', 2.005, 0.15]]) {
      const o = c.createOscillator(); o.type = type;
      const fp = o.frequency;
      fp.setValueAtTime(f0 * 0.8 * mul, t);
      fp.exponentialRampToValueAtTime(f0 * 1.025 * mul, t + 0.28);
      fp.exponentialRampToValueAtTime(f0 * mul, t + 0.55);
      fp.setValueAtTime(f0 * mul, t + dur - 0.4);
      fp.exponentialRampToValueAtTime(f0 * 0.86 * mul, t + dur);
      vg.connect(fp);
      const og = c.createGain(); og.gain.value = g; o.connect(og).connect(pre);
      o.start(t); o.stop(t + dur + 0.05);
    }
    vib.start(t); vib.stop(t + dur + 0.05);
    // 息の音
    const n = c.createBufferSource(); n.buffer = this.noise;
    const nb = c.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = f0 * 3; nb.Q.value = 1.2;
    const ng = c.createGain(); ng.gain.value = 0.25; n.connect(nb).connect(ng).connect(sum);
    n.start(t, rand(0, 1)); n.stop(t + dur + 0.05);
  },
  // 陣貝の吹き方（長・短・長 など）
  conchCall(delay = 0, pattern = [2.4, 0.8, 3.0], vol = 0.5, pitch = 1, pan = 0) {
    let t = delay;
    pattern.forEach((d, i) => { this.conch(t, d, vol, pitch * (i % 2 ? 1.06 : 1), pan); t += d + 0.3; });
    return t;
  },

  // ---------------------------------------------------------------
  // 歓声（「おおーっ！」「わあーっ！」＋拍手）
  // ---------------------------------------------------------------
  cheer(intensity = 0.6, dur = 3, delay = 0) {
    if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime + delay;
    if (t0 - this.lastCheer < 0.6 && delay === 0) intensity *= 0.5; // 重なりすぎ防止
    this.lastCheer = t0;
    const bus = c.createGain(); bus.gain.value = 1;
    this.out(bus, 1, 0.55);
    // 群衆の声（母音のフォルマントを持つ多数の声）
    const voices = Math.round(8 + intensity * 22);
    const vowels = [[700, 1150], [750, 1250], [550, 950], [600, 1050], [400, 900]]; // あ・お系
    for (let i = 0; i < voices; i++) {
      const st = t0 + rand(0, 0.45) * (i / voices + 0.3);
      const len = dur * rand(0.45, 1);
      const female = Math.random() < 0.4;
      const f = female ? rand(230, 380) : rand(105, 190);
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.85, st);
      o.frequency.exponentialRampToValueAtTime(f * rand(1.1, 1.3), st + rand(0.15, 0.4));
      o.frequency.exponentialRampToValueAtTime(f * rand(0.8, 0.95), st + len);
      const vib = c.createOscillator(); vib.frequency.value = rand(4.5, 7); const vg = c.createGain(); vg.gain.value = f * rand(0.02, 0.05);
      vib.connect(vg).connect(o.frequency);
      const [F1, F2] = vowels[(Math.random() * vowels.length) | 0];
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(intensity * rand(0.025, 0.05), st + rand(0.08, 0.3));
      g.gain.exponentialRampToValueAtTime(0.0001, st + len + rand(0.3, 0.9));
      const pn = c.createStereoPanner(); pn.pan.value = rand(-1, 1);
      for (const [fq, q, gv] of [[F1 * rand(0.9, 1.1) * (female ? 1.15 : 1), 7, 1], [F2 * rand(0.9, 1.1) * (female ? 1.15 : 1), 9, 0.6]]) {
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = q;
        const gg = c.createGain(); gg.gain.value = gv * 4; o.connect(bp).connect(gg).connect(g);
      }
      g.connect(pn).connect(bus);
      o.start(st); vib.start(st); const end = st + len + 1; o.stop(end); vib.stop(end);
    }
    // ざわっとした群衆のうねり
    const n = c.createBufferSource(); n.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.5;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(intensity * 0.32, t0 + 0.35);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 1.2);
    n.connect(bp).connect(ng).connect(bus); n.start(t0, rand(0, 1.5)); n.stop(t0 + dur + 1.3);
    // 拍手
    if (intensity > 0.35) {
      const claps = Math.round(dur * 30 * intensity);
      for (let i = 0; i < claps; i++) {
        const ct = t0 + 0.2 + Math.random() * dur;
        const s = c.createBufferSource(); s.buffer = this.noise;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rand(1200, 2600); f.Q.value = 1.5;
        const g = c.createGain(); this.env(g, ct, 0.002, intensity * rand(0.03, 0.08), 0.04);
        const pn = c.createStereoPanner(); pn.pan.value = rand(-1, 1);
        s.connect(f).connect(g).connect(pn).connect(bus); s.start(ct, rand(0, 2.5)); s.stop(ct + 0.06);
      }
    }
  },
  // 短い「わっ！」
  gasp(vol = 0.4) { this.cheer(vol, 0.7); },

  // ---------------------------------------------------------------
  // その他
  // ---------------------------------------------------------------
  launch() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const g = c.createGain(); this.env(g, t, 0.005, 0.6, 0.3); o.connect(g); this.out(g, 1, 0.3); o.start(t); o.stop(t + 0.4);
    const w = c.createOscillator(); w.type = 'triangle'; w.frequency.setValueAtTime(900, t + 0.1); w.frequency.linearRampToValueAtTime(1700, t + 2.0);
    const wg = c.createGain(); wg.gain.setValueAtTime(0.0001, t); wg.gain.linearRampToValueAtTime(0.05, t + 0.3); wg.gain.linearRampToValueAtTime(0.0001, t + 2.1);
    w.connect(wg); this.out(wg, 1, 0.3); w.start(t); w.stop(t + 2.2);
  },
  boom(delay, vol) { // 雷（昼花火の炸裂音）
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2500, t); lp.frequency.exponentialRampToValueAtTime(200, t + 1.2);
    const g = c.createGain(); this.env(g, t, 0.004, vol, 1.6); n.connect(lp).connect(g); this.out(g, 1, 0.8); n.start(t); n.stop(t + 2);
    const o = c.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.8);
    const og = c.createGain(); this.env(og, t, 0.004, vol * 1.2, 0.9); o.connect(og); this.out(og, 1, 0.5); o.start(t); o.stop(t + 1);
  },
  hoof(vol) {
    if (!this.ctx || vol < 0.01) return; const c = this.ctx, t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = rand(250, 420); bp.Q.value = 1.5;
    const g = c.createGain(); this.env(g, t, 0.003, vol, 0.07); n.connect(bp).connect(g); this.out(g, 1, 0.1);
    n.start(t, Math.random()); n.stop(t + 0.1);
  },
  whip() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(800, t); hp.frequency.linearRampToValueAtTime(3500, t + 0.15);
    const g = c.createGain(); this.env(g, t, 0.06, 0.18, 0.12); n.connect(hp).connect(g); this.out(g, 1, 0.2); n.start(t, Math.random()); n.stop(t + 0.3);
  },
  taiko(delay = 0, vol = 0.5) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.3);
    const g = c.createGain(); this.env(g, t, 0.004, vol, 0.5); o.connect(g); this.out(g, 1, 0.6); o.start(t); o.stop(t + 0.6);
  },
};
