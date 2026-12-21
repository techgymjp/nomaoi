// 効果音
// すべての音はゲーム開始前に OfflineAudioContext で合成して AudioBuffer にしておき、
// 鳴らすときは再生するだけにする（途切れ・もたつきを防ぐ）。
const rand = (a, b) => a + Math.random() * (b - a);
const SR = 44100;

// ---------------------------------------------------------------------
// 合成器（オフライン描画用）
// ---------------------------------------------------------------------
class Synth {
  constructor(ctx, reverb = 0.35) {
    this.ctx = ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -10; this.comp.ratio.value = 3;
    this.comp.connect(ctx.destination);
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(2.2, 2.6);
    const wet = ctx.createGain(); wet.gain.value = reverb; this.verb.connect(wet).connect(this.comp);
    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  impulse(sec, decay) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * Math.min(1, i / (c.sampleRate * 0.02));
    }
    return b;
  }
  out(node, dry = 1, wet = 0.5) {
    const g1 = this.ctx.createGain(); g1.gain.value = dry; node.connect(g1).connect(this.comp);
    const g2 = this.ctx.createGain(); g2.gain.value = wet; node.connect(g2).connect(this.verb);
  }
  env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  src(t, dur, off = 0) { const n = this.ctx.createBufferSource(); n.buffer = this.noise; n.loop = true; n.start(t, off); n.stop(t + dur); return n; }

  // 法螺貝：低く太い「ブオォーー」。吹き出しで少し低く入り、持ち上がって伸び、最後に落ちる
  conch(t, dur, f0 = 112) {
    const c = this.ctx;
    const amp = c.createGain(); amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(0.6, t + 0.14);
    amp.gain.linearRampToValueAtTime(1.0, t + 0.6);
    amp.gain.linearRampToValueAtTime(0.85, t + dur - 0.35);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    // 吹き込みで明るさが開き、終わりに閉じる
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(1500, t + 0.35);
    lp.frequency.exponentialRampToValueAtTime(1100, t + 0.9); lp.frequency.setValueAtTime(1100, t + dur - 0.4);
    lp.frequency.exponentialRampToValueAtTime(300, t + dur);
    // 貝殻の胴鳴り（フォルマント）
    let last = lp;
    for (const [f, g, q] of [[360, 9, 1.6], [720, 5, 2.5], [1500, 3, 3]]) {
      const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = f; pk.gain.value = g; pk.Q.value = q;
      last.connect(pk); last = pk;
    }
    const sat = c.createWaveShaper(); const cv = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) { const x = i / 1024 - 1; cv[i] = Math.tanh(x * 1.6); }
    sat.curve = cv;
    last.connect(sat).connect(amp);
    this.out(amp, 0.9, 0.8);
    const pitch = (fp, mul) => {
      fp.setValueAtTime(f0 * 0.84 * mul, t);
      fp.exponentialRampToValueAtTime(f0 * 1.015 * mul, t + 0.3);
      fp.exponentialRampToValueAtTime(f0 * mul, t + 0.6);
      fp.setValueAtTime(f0 * mul, t + dur - 0.35);
      fp.exponentialRampToValueAtTime(f0 * 0.88 * mul, t + dur);
    };
    const vib = c.createOscillator(); vib.frequency.value = 4.2;
    const vg = c.createGain(); vg.gain.value = f0 * 0.006; vib.connect(vg); vib.start(t); vib.stop(t + dur + 0.1);
    for (const [type, mul, g] of [['sawtooth', 1, 0.32], ['sawtooth', 1.004, 0.22], ['triangle', 1, 0.5], ['sine', 0.5, 0.25]]) {
      const o = c.createOscillator(); o.type = type; pitch(o.frequency, mul); vg.connect(o.frequency);
      const og = c.createGain(); og.gain.value = g; o.connect(og).connect(lp);
      o.start(t); o.stop(t + dur + 0.1);
    }
    // 息の音（吹き始めに強い）
    const nb = c.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = 700; nb.Q.value = 0.9;
    const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.2, t + 0.05);
    ng.gain.exponentialRampToValueAtTime(0.05, t + 0.4); ng.gain.setValueAtTime(0.05, t + dur - 0.2); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.src(t, dur + 0.1, rand(0, 2)).connect(nb).connect(ng).connect(amp);
  }

  // 歓声：母音の響きを持つ群衆のどよめき＋大勢の声＋拍手
  cheer(t, dur, intensity = 1) {
    const c = this.ctx;
    const bus = c.createGain();
    bus.gain.setValueAtTime(0.0001, t); bus.gain.exponentialRampToValueAtTime(1, t + 0.35);
    bus.gain.setValueAtTime(1, t + dur * 0.6); bus.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1.4);
    this.out(bus, 1, 0.45);
    // うねる群衆の声（ノイズに母音フォルマント）
    const vowels = [[800, 1200], [550, 900], [700, 1100], [450, 1000], [650, 1700]];
    for (let k = 0; k < 6; k++) {
      const [F1, F2] = vowels[k % vowels.length];
      const g = c.createGain(); g.gain.value = 0.0;
      const lfo = c.createOscillator(); lfo.frequency.value = rand(0.6, 2.2);
      const lg = c.createGain(); lg.gain.value = 0.25; lfo.connect(lg).connect(g.gain);
      const base = c.createConstantSource(); base.offset.value = 0.55; base.connect(g.gain);
      const pan = c.createStereoPanner(); pan.pan.value = rand(-0.9, 0.9);
      for (const [f, q, gv] of [[F1 * rand(0.9, 1.1), 3, 1], [F2 * rand(0.9, 1.1), 5, 0.6]]) {
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
        const gg = c.createGain(); gg.gain.value = gv * 1.2;
        this.src(t, dur + 1.5, rand(0, 2)).connect(bp).connect(gg).connect(g);
      }
      g.connect(pan).connect(bus);
      lfo.start(t); lfo.stop(t + dur + 1.5); base.start(t); base.stop(t + dur + 1.5);
    }
    // 一人ひとりの「おおーっ」「わあーっ」
    const voices = Math.round(14 + intensity * 20);
    for (let i = 0; i < voices; i++) {
      const st = t + rand(0, 0.5), len = dur * rand(0.5, 1);
      const female = Math.random() < 0.4, f = female ? rand(220, 360) : rand(110, 190);
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.85, st);
      o.frequency.exponentialRampToValueAtTime(f * rand(1.15, 1.35), st + rand(0.15, 0.4));
      o.frequency.exponentialRampToValueAtTime(f * rand(0.8, 0.95), st + len);
      const vib = c.createOscillator(); vib.frequency.value = rand(4.5, 7);
      const vg = c.createGain(); vg.gain.value = f * rand(0.02, 0.05); vib.connect(vg).connect(o.frequency);
      const [F1, F2] = vowels[(Math.random() * vowels.length) | 0];
      const g = c.createGain(); this.env(g, st, rand(0.08, 0.3), rand(0.05, 0.1), len);
      const pn = c.createStereoPanner(); pn.pan.value = rand(-1, 1);
      for (const [fq, q, gv] of [[F1 * (female ? 1.15 : 1), 6, 1], [F2 * (female ? 1.15 : 1), 8, 0.5]]) {
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq * rand(0.92, 1.08); bp.Q.value = q;
        const gg = c.createGain(); gg.gain.value = gv * 3; o.connect(bp).connect(gg).connect(g);
      }
      g.connect(pn).connect(bus);
      o.start(st); vib.start(st); o.stop(st + len + 1.2); vib.stop(st + len + 1.2);
    }
    // 拍手
    const claps = Math.round(dur * 40 * intensity);
    for (let i = 0; i < claps; i++) {
      const ct = t + 0.25 + Math.random() * dur;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rand(1200, 2600); f.Q.value = 1.4;
      const g = c.createGain(); this.env(g, ct, 0.002, rand(0.03, 0.08), 0.05);
      const pn = c.createStereoPanner(); pn.pan.value = rand(-1, 1);
      this.src(ct, 0.08, rand(0, 2.5)).connect(f).connect(g).connect(pn).connect(bus);
    }
  }

  // 観客のざわめき（ループ用）
  crowd(t, dur, excite) {
    const c = this.ctx;
    const bus = c.createGain(); bus.gain.value = 1; this.out(bus, 1, 0.5);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600 + excite * 500; bp.Q.value = 0.6;
    const g = c.createGain(); g.gain.value = 0.5 + excite * 0.5;
    this.src(t, dur, 0).connect(bp).connect(g).connect(bus);
    const n = Math.round(30 + excite * 60);
    for (let i = 0; i < n; i++) { // 話し声のかけら
      const st = t + Math.random() * dur, len = rand(0.2, excite ? 1.5 : 0.8);
      const f = Math.random() < 0.4 ? rand(200, 330) : rand(100, 180);
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, st); o.frequency.linearRampToValueAtTime(f * rand(0.85, 1.25), st + len);
      const bp2 = c.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = rand(450, 1000); bp2.Q.value = 5;
      const gg = c.createGain(); this.env(gg, st, 0.05, rand(0.05, 0.12) * (0.6 + excite), len);
      const pn = c.createStereoPanner(); pn.pan.value = rand(-1, 1);
      o.connect(bp2).connect(gg).connect(pn).connect(bus); o.start(st); o.stop(st + len + 0.2);
    }
  }
  boom(t) {
    const c = this.ctx;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2500, t); lp.frequency.exponentialRampToValueAtTime(180, t + 1.2);
    const g = c.createGain(); this.env(g, t, 0.004, 1, 1.8); this.src(t, 2.2).connect(lp).connect(g); this.out(g, 1, 0.9);
    const o = c.createOscillator(); o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.8);
    const og = c.createGain(); this.env(og, t, 0.004, 1.2, 0.9); o.connect(og); this.out(og, 1, 0.5); o.start(t); o.stop(t + 1.1);
  }
  launch(t) {
    const c = this.ctx;
    const o = c.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const g = c.createGain(); this.env(g, t, 0.005, 0.9, 0.3); o.connect(g); this.out(g, 1, 0.3); o.start(t); o.stop(t + 0.4);
    const w = c.createOscillator(); w.type = 'triangle'; w.frequency.setValueAtTime(900, t + 0.1); w.frequency.linearRampToValueAtTime(1700, t + 2.0);
    const wg = c.createGain(); wg.gain.setValueAtTime(0.0001, t); wg.gain.linearRampToValueAtTime(0.08, t + 0.3); wg.gain.linearRampToValueAtTime(0.0001, t + 2.1);
    w.connect(wg); this.out(wg, 1, 0.3); w.start(t); w.stop(t + 2.2);
  }
  // 蹄：「パカッ」。硬い蹄が地面を打つ乾いた打撃音＋低い響き＋土の擦れ
  hoof(t, hard = 1) {
    const c = this.ctx;
    // 乾いた「カッ」（中空の共鳴を2つ）
    for (const [f, q, g] of [[rand(700, 900), 9, 0.9], [rand(1500, 1900), 12, 0.5]]) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const gg = c.createGain(); this.env(gg, t, 0.0015, g * 6 * hard, 0.045);
      this.src(t, 0.1, rand(0, 2)).connect(bp).connect(gg); this.out(gg, 1, 0.12);
    }
    // 「パ」の胴鳴り
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(rand(230, 290), t); o.frequency.exponentialRampToValueAtTime(110, t + 0.05);
    const og = c.createGain(); this.env(og, t, 0.002, 0.8, 0.07); o.connect(og); this.out(og, 1, 0.08); o.start(t); o.stop(t + 0.12);
    // 土を蹴る擦れ
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const ng = c.createGain(); this.env(ng, t + 0.005, 0.01, 0.25, 0.09);
    this.src(t, 0.15, rand(0, 2)).connect(lp).connect(ng); this.out(ng, 1, 0.1);
  }
  whip(t) {
    const c = this.ctx;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.setValueAtTime(800, t); hp.frequency.linearRampToValueAtTime(3500, t + 0.15);
    const g = c.createGain(); this.env(g, t, 0.06, 1, 0.12); this.src(t, 0.3, rand(0, 2)).connect(hp).connect(g); this.out(g, 1, 0.2);
  }
  taiko(t) {
    const c = this.ctx;
    const o = c.createOscillator(); o.frequency.setValueAtTime(105, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.35);
    const g = c.createGain(); this.env(g, t, 0.004, 1, 0.6); o.connect(g); this.out(g, 1, 0.7); o.start(t); o.stop(t + 0.8);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    const ng = c.createGain(); this.env(ng, t, 0.002, 0.4, 0.15); this.src(t, 0.2).connect(lp).connect(ng); this.out(ng, 1, 0.4);
  }
}

// 描画して音量をそろえる（RMS 基準、ピークは 0.98 まで）
async function render(dur, draw, targetRms) {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * dur), SR);
  const s = new Synth(ctx);
  draw(s);
  const buf = await ctx.startRendering();
  let sum = 0, peak = 0, n = 0;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) { const v = d[i]; sum += v * v; n++; if (Math.abs(v) > peak) peak = Math.abs(v); }
  }
  const rms = Math.sqrt(sum / n) || 1e-6;
  const k = Math.min(targetRms / rms, 0.98 / (peak || 1));
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] *= k; }
  return buf;
}
// ループの継ぎ目を馴染ませる
function makeLoop(buf, fade = 1.0) {
  const f = Math.floor(fade * buf.sampleRate), L = buf.length - f;
  const out = new AudioBuffer({ length: L, numberOfChannels: 2, sampleRate: buf.sampleRate });
  for (let ch = 0; ch < 2; ch++) {
    const a = buf.getChannelData(ch), o = out.getChannelData(ch);
    for (let i = 0; i < L; i++) o[i] = i < f ? a[i] * (i / f) + a[L + i] * (1 - i / f) : a[i];
  }
  return out;
}

const CONCH_DURS = [0.9, 1.4, 1.6, 2.0, 2.2, 2.6, 3.0, 3.2, 3.6];

// ---------------------------------------------------------------------
// 再生側
// ---------------------------------------------------------------------
export const Sound = {
  ctx: null, master: null, muted: false, vol: 0.9, buf: {}, ready: false, excite: 0, lastCheer: -10,

  // ゲーム開始前に全ての音を作っておく
  async preload(onProgress = () => {}) {
    if (this.ready) return;
    if (typeof OfflineAudioContext === 'undefined') { this.ready = true; return; }
    const jobs = [];
    for (const d of CONCH_DURS) jobs.push(['conch' + d, d + 2.5, (s) => s.conch(0.05, d), 0.2]);
    for (let v = 0; v < 2; v++) {
      jobs.push([`cheerBig${v}`, 7.5, (s) => s.cheer(0.05, 5, 1.0), 0.2]);
      jobs.push([`cheerMid${v}`, 5.5, (s) => s.cheer(0.05, 3, 0.65), 0.16]);
    }
    jobs.push(['gasp', 3, (s) => s.cheer(0.02, 0.7, 0.5), 0.14]);
    jobs.push(['crowd0', 11, (s) => s.crowd(0, 11, 0), 0.06]);
    jobs.push(['crowd1', 11, (s) => s.crowd(0, 11, 1), 0.12]);
    jobs.push(['boom', 3.5, (s) => s.boom(0.02), 0.25]);
    jobs.push(['launch', 2.5, (s) => s.launch(0.02), 0.08]);
    jobs.push(['taiko', 1.8, (s) => s.taiko(0.02), 0.2]);
    for (let v = 0; v < 2; v++) jobs.push([`whip${v}`, 0.8, (s) => s.whip(0.02), 0.08]);
    for (let v = 0; v < 6; v++) jobs.push([`hoof${v}`, 0.4, (s) => s.hoof(0.01, rand(0.8, 1.1)), 0.1]);
    let done = 0;
    onProgress(0);
    // 少しずつ並列に描画する
    const queue = jobs.slice();
    const worker = async () => {
      while (queue.length) {
        const [name, dur, draw, rms] = queue.shift();
        try { this.buf[name] = await render(dur, draw, rms); } catch (e) { console.warn('sound', name, e); }
        done++; onProgress(done / jobs.length);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    this.buf.crowd0 && (this.buf.crowd0 = makeLoop(this.buf.crowd0));
    this.buf.crowd1 && (this.buf.crowd1 = makeLoop(this.buf.crowd1));
    this.ready = true;
  },

  // 「出陣」ボタンで呼ぶ（ユーザー操作で音声を有効化）
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    this.ctx = new AC();
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -8; this.comp.ratio.value = 3;
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.vol;
    this.comp.connect(this.master).connect(this.ctx.destination);
    this.ctx.resume();
    // ざわめきのループ（平常／興奮）を常に流し、音量の配分で盛り上がりを表す
    this.amb = [];
    for (const k of ['crowd0', 'crowd1']) {
      if (!this.buf[k]) continue;
      const s = this.ctx.createBufferSource(); s.buffer = this.buf[k]; s.loop = true;
      const g = this.ctx.createGain(); g.gain.value = k === 'crowd0' ? 1 : 0;
      s.connect(g).connect(this.comp); s.start(this.ctx.currentTime + Math.random() * 0.1, Math.random() * 5);
      this.amb.push(g);
    }
  },
  // 広告の表示中・アプリが裏に回ったときに音を止める
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); },
  resume() { if (this.ctx && !document.hidden) this.ctx.resume(); },
  toggle() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol, this.ctx.currentTime, 0.05);
    return this.muted;
  },
  play(name, { delay = 0, vol = 1, rate = 1, pan = 0 } = {}) {
    if (!this.ctx || !this.buf[name] || vol <= 0.001) return;
    const c = this.ctx, s = c.createBufferSource();
    s.buffer = this.buf[name]; s.playbackRate.value = rate;
    const g = c.createGain(); g.gain.value = vol;
    let node = s.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(this.comp);
    s.start(c.currentTime + Math.max(0, delay));
  },
  setExcitement(x) {
    if (!this.ctx || !this.amb || this.amb.length < 2) return;
    this.excite += (x - this.excite) * 0.05;
    const t = this.ctx.currentTime;
    this.amb[0].gain.setTargetAtTime(1 - this.excite * 0.5, t, 0.3);
    this.amb[1].gain.setTargetAtTime(this.excite * 1.1, t, 0.3);
  },

  // ---- 呼び出し側の API ----
  conch(delay = 0, dur = 2.6, vol = 0.5, pitch = 1, pan = 0) {
    let best = CONCH_DURS[0];
    for (const d of CONCH_DURS) if (Math.abs(d - dur) < Math.abs(best - dur)) best = d;
    this.play('conch' + best, { delay, vol: vol * 1.6, rate: pitch, pan });
  },
  conchCall(delay = 0, pattern = [2.6, 0.9, 3.2], vol = 0.5, pitch = 1, pan = 0) {
    let t = delay;
    pattern.forEach((d, i) => { this.conch(t, d, vol, pitch * (i % 2 ? 1.04 : 1), pan); t += d / pitch + 0.3; });
    return t;
  },
  cheer(intensity = 0.6, dur = 3, delay = 0) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    if (now - this.lastCheer < 0.6) intensity *= 0.5; // 重なりすぎ防止
    this.lastCheer = now;
    const v = Math.random() < 0.5 ? 0 : 1;
    const name = dur < 1.2 ? 'gasp' : intensity >= 0.8 || dur >= 4 ? `cheerBig${v}` : `cheerMid${v}`;
    this.play(name, { delay, vol: Math.min(1.4, 0.6 + intensity * 0.8), rate: rand(0.97, 1.03) });
  },
  gasp(vol = 0.45) { this.play('gasp', { vol: 0.5 + vol, rate: rand(0.95, 1.05) }); },
  launch() { this.play('launch', { vol: 0.9 }); },
  boom(delay, vol) { this.play('boom', { delay, vol: vol * 1.3, rate: rand(0.9, 1.1) }); },
  hoof(vol, pan = 0) { this.play('hoof' + ((Math.random() * 6) | 0), { vol: vol * 1.8, rate: rand(0.92, 1.08), pan }); },
  whip() { this.play('whip' + ((Math.random() * 2) | 0), { vol: 0.9 }); },
  taiko(delay = 0, vol = 0.5) { this.play('taiko', { delay, vol: vol * 1.6 }); },
};
