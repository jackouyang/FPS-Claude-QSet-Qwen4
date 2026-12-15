// audio.js — BLACK HORIZON audio engine (pre-rendered one-shots + procedural fallback)
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------- DSP helpers (offline, per-sample) ----------
function fillWhite(a) { for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; return a; }

function fillPink(a) {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < a.length; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.96900 * b2 + w * 0.1538520;
    b3 = 0.86650 * b3 + w * 0.3104856;
    b4 = 0.55000 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.0168980;
    a[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.3;
    b6 = w * 0.115926;
  }
  return a;
}

function fillBrown(a) {
  let last = 0;
  for (let i = 0; i < a.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    a[i] = last * 3.5;
  }
  return a;
}

const _bc = new Float64Array(5);
function biquadCoeffs(type, f, q, sr) {
  const w = TAU * clamp(f, 10, sr * 0.45) / sr;
  const cw = Math.cos(w), sw = Math.sin(w), al = sw / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; }
  else if (type === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
  else { b0 = 1; b1 = 0; b2 = 0; }
  const a0 = 1 + al;
  _bc[0] = b0 / a0; _bc[1] = b1 / a0; _bc[2] = b2 / a0;
  _bc[3] = -2 * cw / a0; _bc[4] = (1 - al) / a0;
  return _bc;
}

// time-varying biquad (cutoff exponential sweep f0 -> f1)
function biquadTV(a, type, f0, f1, sr, q) {
  const n = a.length, d = Math.max(1, n - 1);
  const step = Math.max(1, (sr / 2000) | 0);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  for (let i = 0; i < n; i++) {
    if (i % step === 0) {
      const c = biquadCoeffs(type, f0 * Math.pow(f1 / f0, i / d), q, sr);
      b0 = c[0]; b1 = c[1]; b2 = c[2]; a1 = c[3]; a2 = c[4];
    }
    const x = a[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    a[i] = y;
  }
  return a;
}

// one-pole lowpass, fixed cutoff
function lp1(a, f, sr) {
  const al = 1 - Math.exp(-TAU * f / sr);
  let y = 0;
  for (let i = 0; i < a.length; i++) { y += al * (a[i] - y); a[i] = y; }
  return a;
}

function envExp(n, sr, tau, atk) {
  const e = new Float32Array(n);
  const a = Math.max(1, ((atk === undefined ? 0.001 : atk) * sr) | 0);
  for (let i = 0; i < n; i++) {
    let v = Math.exp(-i / sr / tau);
    if (i < a) v *= i / a;
    e[i] = v;
  }
  return e;
}
function applyEnv(a, e) { for (let i = 0; i < a.length; i++) a[i] *= e[i]; return a; }
function drive(a, k) { for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k); return a; }

function sweepSine(n, sr, f0, f1, drop) {
  const o = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = t < drop ? f0 * Math.pow(f1 / f0, t / drop) : f1;
    ph += TAU * f / sr; if (ph >= TAU) ph -= TAU;
    o[i] = Math.sin(ph);
  }
  return o;
}

function fmSine(n, sr, f0, f1, drop, ratio, idx) {
  const o = new Float32Array(n);
  let p = 0, pm = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const f = t < drop ? f0 * Math.pow(f1 / f0, t / drop) : f1;
    p += TAU * f / sr; pm += TAU * f * ratio / sr;
    if (p >= TAU) p -= TAU; if (pm >= TAU) pm -= TAU;
    o[i] = Math.sin(p + idx * Math.sin(pm));
  }
  return o;
}

function noiseBurst(n, sr, type, f0, f1, q) {
  const b = new Float32Array(n);
  fillWhite(b);
  if (type) biquadTV(b, type, f0, f1, sr, q);
  return b;
}

function addPan(L, R, src, off, g, pan) {
  const a = (clamp(pan, -1, 1) + 1) * 0.25 * Math.PI;
  const gl = Math.cos(a) * g, gr = Math.sin(a) * g;
  const n = Math.min(src.length, L.length - off);
  for (let i = 0; i < n; i++) { L[off + i] += src[i] * gl; R[off + i] += src[i] * gr; }
}
function addPair(L, R, sl, sr, off, g) {
  const n = Math.min(sl.length, L.length - off);
  for (let i = 0; i < n; i++) { L[off + i] += sl[i] * g; R[off + i] += sr[i] * g; }
}
function addMono(d, src, off, g) {
  const n = Math.min(src.length, d.length - off);
  for (let i = 0; i < n; i++) d[off + i] += src[i] * g;
}
function normalise(L, R, peak) {
  let m = 0;
  for (let i = 0; i < L.length; i++) {
    const a = Math.abs(L[i]); if (a > m) m = a;
    const b = Math.abs(R[i]); if (b > m) m = b;
  }
  if (m > 0) { const k = peak / m; for (let i = 0; i < L.length; i++) { L[i] *= k; R[i] *= k; } }
}

export class Audio3D {
  constructor() {
    this.vol = { master: 0.8, sfx: 1, ambient: 0.6 };
    this.ctx = null;
    this._lastListener = { x: 0, y: 0, z: 0 };
    this._indoorWet = 0;
    this._ambienceStarted = false;
    this._dripTimer = null;
    this._clangTimer = null;
    this._shotBufs = [];
    this._expBufs = [];
    this._expFarBufs = [];
    this._expVoices = [];
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();

    // ---- master chain: master -> lowpass -> EQ -> glue -> brickwall -> dest
    this._master = ctx.createGain();
    this._master.gain.value = this.vol.master;

    this._masterLP = ctx.createBiquadFilter();
    this._masterLP.type = 'lowpass';
    this._masterLP.frequency.value = 20000;
    this._masterLP.Q.value = 0.7;

    this._eqLow = ctx.createBiquadFilter();
    this._eqLow.type = 'lowshelf'; this._eqLow.frequency.value = 70; this._eqLow.gain.value = 4;
    this._eqMid = ctx.createBiquadFilter();
    this._eqMid.type = 'peaking'; this._eqMid.frequency.value = 320; this._eqMid.gain.value = -2; this._eqMid.Q.value = 1;
    this._eqHigh = ctx.createBiquadFilter();
    this._eqHigh.type = 'highshelf'; this._eqHigh.frequency.value = 7000; this._eqHigh.gain.value = 1.5;

    this._glue = ctx.createDynamicsCompressor();
    this._glue.threshold.value = -16; this._glue.ratio.value = 3;
    this._glue.attack.value = 0.008; this._glue.release.value = 0.18; this._glue.knee.value = 6;

    this._brick = ctx.createDynamicsCompressor();
    this._brick.threshold.value = -2; this._brick.ratio.value = 20;
    this._brick.attack.value = 0.001; this._brick.release.value = 0.08; this._brick.knee.value = 0;

    this._master.connect(this._masterLP);
    this._masterLP.connect(this._eqLow);
    this._eqLow.connect(this._eqMid);
    this._eqMid.connect(this._eqHigh);
    this._eqHigh.connect(this._glue);
    this._glue.connect(this._brick);
    this._brick.connect(ctx.destination);

    // ---- sub bus: <110 Hz, unpanned, soft clipped
    this._subLP = ctx.createBiquadFilter();
    this._subLP.type = 'lowpass'; this._subLP.frequency.value = 110; this._subLP.Q.value = 0.7;
    this._subGain = ctx.createGain(); this._subGain.gain.value = 1.5;
    this._subShaper = ctx.createWaveShaper();
    const sc = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; sc[i] = Math.tanh(x * 1.6); }
    this._subShaper.curve = sc;
    this._subLP.connect(this._subGain);
    this._subGain.connect(this._subShaper);
    this._subShaper.connect(this._master);

    // ---- buses with sidechain duck gains
    this._sfxDuck = ctx.createGain(); this._sfxDuck.gain.value = 1;
    this._sfx = ctx.createGain(); this._sfx.gain.value = this.vol.sfx;
    this._sfxDuck.connect(this._sfx); this._sfx.connect(this._master);

    this._ambDuck = ctx.createGain(); this._ambDuck.gain.value = 1;
    this._ambient = ctx.createGain(); this._ambient.gain.value = this.vol.ambient;
    this._ambDuck.connect(this._ambient); this._ambient.connect(this._master);

    this._noiseBuffer = this._makeNoiseBuffer(2);

    // ---- reverb sends
    this._send = ctx.createGain(); this._send.gain.value = 1;

    this._convOutdoor = ctx.createConvolver();
    this._convOutdoor.buffer = this._makeImpulse(2.8, 3, true);
    this._wetOutdoor = ctx.createGain(); this._wetOutdoor.gain.value = 0.4;
    this._send.connect(this._convOutdoor);
    this._convOutdoor.connect(this._wetOutdoor);
    this._wetOutdoor.connect(this._sfx);

    this._convIndoor = ctx.createConvolver();
    this._convIndoor.buffer = this._makeImpulse(1.1, 2, false);
    this._wetIndoor = ctx.createGain(); this._wetIndoor.gain.value = 0.0;
    this._send.connect(this._convIndoor);
    this._convIndoor.connect(this._wetIndoor);
    this._wetIndoor.connect(this._sfx);

    this._startAmbience();
    this._prerender();
  }

  setVolume(bus, v) {
    if (!this.ctx) return;
    if (bus === 'master') { this.vol.master = v; this._master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
    else if (bus === 'sfx') { this.vol.sfx = v; this._sfx.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
    else if (bus === 'ambient') { this.vol.ambient = v; this._ambient.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  }

  listener(pos, fwd) {
    if (!this.ctx) return;
    this._lastListener.x = pos.x;
    this._lastListener.y = pos.y;
    this._lastListener.z = pos.z;
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02);
      l.positionY.setTargetAtTime(pos.y, t, 0.02);
      l.positionZ.setTargetAtTime(pos.z, t, 0.02);
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
    }
    if (fwd) {
      if (l.forwardX) {
        l.forwardX.setTargetAtTime(fwd.x, t, 0.02);
        l.forwardY.setTargetAtTime(fwd.y, t, 0.02);
        l.forwardZ.setTargetAtTime(fwd.z, t, 0.02);
        l.upX.setTargetAtTime(0, t, 0.02);
        l.upY.setTargetAtTime(1, t, 0.02);
        l.upZ.setTargetAtTime(0, t, 0.02);
      } else {
        l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0);
      }
    }
  }

  setIndoor(k) {
    if (!this.ctx) return;
    this._indoorWet = k;
    const t = this.ctx.currentTime;
    this._wetOutdoor.gain.setTargetAtTime(0.4 * (1 - k), t, 0.05);
    this._wetIndoor.gain.setTargetAtTime(0.5 * k, t, 0.05);
  }

  // ---------- graph helpers ----------
  _makeNoiseBuffer(dur) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * dur;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  _makeImpulse(dur, power, earlyEchoes) {
    const ctx = this.ctx;
    const len = ctx.sampleRate * dur;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    const echoOffsets = earlyEchoes ? [0.012, 0.025, 0.041, 0.063, 0.089] : [0.008, 0.019, 0.033];
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, power);
      }
      for (const off of echoOffsets) {
        const idx = Math.floor(off * ctx.sampleRate);
        if (idx < len) d[idx] += (Math.random() * 2 - 1) * 0.6 * (1 - off / 0.1);
      }
    }
    return buf;
  }

  out(pos, ref = 6, lpHz = 0, subAmt = 0, raw = false) {
    const bus = raw ? this._sfx : this._sfxDuck; // explosions skip the duck they trigger
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.value = 1;
    let tail = g;
    if (lpHz > 0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = lpHz; lp.Q.value = 0.4;
      g.connect(lp); tail = lp;
    }
    if (subAmt > 0) {
      const sg = ctx.createGain(); sg.gain.value = subAmt;
      tail.connect(sg); sg.connect(this._subLP);
    }
    if (pos) {
      const pan = ctx.createPanner();
      pan.panningModel = 'HRTF';
      pan.distanceModel = 'inverse';
      pan.refDistance = ref;
      pan.rolloffFactor = 1.1;
      if (pan.positionX) { pan.positionX.value = pos.x; pan.positionY.value = pos.y; pan.positionZ.value = pos.z; }
      else pan.setPosition(pos.x, pos.y, pos.z);
      tail.connect(pan);
      pan.connect(bus);
      pan.connect(this._send);
      const s = ctx.createGain(); s.gain.value = 0.35;
      pan.connect(s); s.connect(this._send);
    } else {
      tail.connect(bus);
      const s = ctx.createGain(); s.gain.value = 0.35;
      tail.connect(s); s.connect(this._send);
    }
    return g;
  }

  _duck(node, amount, recover) {
    const t = this.ctx.currentTime;
    const g = node.gain;
    const v = clamp(1 - amount, 0.05, 1);
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.0001), t);
    g.linearRampToValueAtTime(v, t + 0.012);
    g.setTargetAtTime(1, t + 0.012, Math.max(0.02, recover / 3));
  }

  noise(dest, t, dur, vol, type, f0, f1, q = 1) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;
    const offset = Math.random() * (this._noiseBuffer.duration - dur - 0.01);
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt); filt.connect(env); env.connect(dest);
    src.start(t + offset);
    src.stop(t + dur + 0.01);
  }

  tone(dest, t, dur, vol, type, f0, f1) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env); env.connect(dest);
    osc.start(t); osc.stop(t + dur + 0.01);
  }

  // ---------- offline one-shot rendering ----------
  _makeBuffer(res) {
    const b = this.ctx.createBuffer(2, res.L.length, this.ctx.sampleRate);
    b.copyToChannel(res.L, 0);
    b.copyToChannel(res.R, 1);
    return b;
  }

  async _prerender() {
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const y = () => new Promise(r => setTimeout(r, 0));
    try {
      for (let i = 0; i < 5; i++) {
        this._shotBufs.push(this._makeBuffer(this._renderShot(sr)));
        await y();
      }
      for (let i = 0; i < 4; i++) {
        this._expBufs.push(this._makeBuffer(await this._renderExplosion(sr, false, y)));
        await y();
      }
      for (let i = 0; i < 2; i++) {
        this._expFarBufs.push(this._makeBuffer(await this._renderExplosion(sr, true, y)));
        await y();
      }
    } catch (e) { /* fall back to live synthesis */ }
  }

  _renderShot(sr) {
    const n = (sr * 0.9) | 0;
    const dry = new Float32Array(n);

    // 1 ms click transient
    const cn = Math.max(2, (sr * 0.001) | 0);
    const click = new Float32Array(cn);
    for (let i = 0; i < cn; i++) { const e = 1 - i / cn; click[i] = (Math.random() * 2 - 1) * e * e; }
    addMono(dry, click, 0, 1.0);

    // bright crack: hp 2.5 kHz, 18 ms
    const kn = (sr * 0.05) | 0;
    const crack = noiseBurst(kn, sr, 'hp', 2500, 2500, 0.7);
    applyEnv(crack, envExp(kn, sr, 0.006));
    addMono(dry, crack, 0, 0.9);

    // body: bp sweep 1400 -> 220, 90 ms, drive 4
    const bn = (sr * 0.2) | 0;
    const body = noiseBurst(bn, sr, 'bp', 1400, 220, 1.2);
    applyEnv(body, envExp(bn, sr, 0.03));
    drive(body, 4);
    addMono(dry, body, 0, 0.8);

    // punch: 190 -> 46 Hz in 70 ms, 170 ms decay, drive 2.5
    const pn = (sr * 0.3) | 0;
    const punch = sweepSine(pn, sr, 190, 46, 0.07);
    applyEnv(punch, envExp(pn, sr, 0.0567));
    drive(punch, 2.5);
    addMono(dry, punch, 0, 0.9);

    // sub: 58 -> 34 Hz, 260 ms
    const sn = (sr * 0.4) | 0;
    const sub = sweepSine(sn, sr, 58, 34, 0.12);
    applyEnv(sub, envExp(sn, sr, 0.0867));
    addMono(dry, sub, 0, 0.7);

    // FM signature 1900 -> 260, ratio 2.7, 110 ms
    const fn = (sr * 0.15) | 0;
    const fm = fmSine(fn, sr, 1900, 260, 0.05, 2.7, 3);
    applyEnv(fm, envExp(fn, sr, 0.037));
    addMono(dry, fm, 0, 0.15);

    // bolt clacks at 55 / 95 ms
    const clacks = [[0.055, 0.5, -0.3], [0.095, 0.4, 0.3]];
    const clackBufs = [];
    for (const [t, amp, pan] of clacks) {
      const dn = (sr * 0.03) | 0;
      const d = new Float32Array(dn);
      for (const f of [2100, 3370, 5120]) {
        const s = sweepSine(dn, sr, f, f * 0.9, 0.03);
        for (let i = 0; i < dn; i++) d[i] += s[i];
      }
      applyEnv(d, envExp(dn, sr, 0.004));
      clackBufs.push({ d, t, amp, pan });
    }

    // slapback echoes
    const echoes = [[0.09, 0.34, 5000, -0.6], [0.16, 0.22, 2600, 0.5], [0.27, 0.14, 1300, -0.25]];
    const L = new Float32Array(n), R = new Float32Array(n);
    L.set(dry); R.set(dry);
    for (const c of clackBufs) addPan(L, R, c.d, (c.t * sr) | 0, c.amp, c.pan);
    for (const [t, g, fc, pan] of echoes) {
      const off = (t * sr) | 0;
      const e = new Float32Array(n);
      for (let i = 0; i + off < n; i++) e[off + i] = dry[i];
      lp1(e, fc, sr);
      addPan(L, R, e, 0, g, pan);
    }
    normalise(L, R, 0.95);
    return { L, R };
  }

  async _renderExplosion(sr, dark, y) {
    const n = (sr * 6) | 0;
    const L = new Float32Array(n), R = new Float32Array(n);

    // 2 ms full-scale pressure click
    const cn = Math.max(2, (sr * 0.002) | 0);
    const ck = new Float32Array(cn);
    for (let i = 0; i < cn; i++) { const e = 1 - i / cn; ck[i] = (Math.random() * 2 - 1) * e; }
    addPan(L, R, ck, 0, dark ? 0.5 : 1.0, 0);

    // 60 ms crack
    const kn = (sr * 0.06) | 0;
    const kr = noiseBurst(kn, sr, 'hp', dark ? 800 : 2200, dark ? 800 : 2200, 0.7);
    applyEnv(kr, envExp(kn, sr, 0.012));
    addPan(L, R, kr, 0, dark ? 0.3 : 0.85, 0);
    await y();

    // main body: decorrelated pink -> lp 5k->90 over 1.8 s, drive 6, crackle AM, 35 ms suck
    const bl = fillPink(new Float32Array(n));
    const br = fillPink(new Float32Array(n));
    biquadTV(bl, 'lp', 5000, 90, sr, 0.9);
    biquadTV(br, 'lp', 5000, 90, sr, 0.9);
    for (const b of [bl, br]) {
      let am = 1, tgt = 1;
      for (let i = 0; i < n; i++) {
        if (Math.random() < 0.0004) tgt = 0.3 + Math.random() * 1.4;
        am += (tgt - am) * 0.002;
        b[i] *= am;
      }
    }
    const env = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let e;
      if (t < 0.035) e = 0;
      else if (t < 0.07) e = 0.3 * (1 - (t - 0.035) / 0.035);
      else { const u = t - 0.07; e = Math.min(1, u / 0.008) * Math.exp(-u / (dark ? 1.4 : 0.9)); }
      env[i] = e;
    }
    for (let i = 0; i < n; i++) {
      bl[i] = Math.tanh(bl[i] * 6) * env[i];
      br[i] = Math.tanh(br[i] * 6) * env[i];
    }
    addPair(L, R, bl, br, 0, 1.0);
    await y();

    // punch 120 -> 28 Hz over 300 ms, drive 3, 700 ms decay
    const pn = (sr * 1.2) | 0;
    const punch = sweepSine(pn, sr, 120, 28, 0.3);
    applyEnv(punch, envExp(pn, sr, 0.233));
    drive(punch, 3);
    addPan(L, R, punch, 0, 1.0, 0);

    // second thud at 110 ms
    const tn = (sr * 0.8) | 0;
    const thud = sweepSine(tn, sr, 95, 24, 0.25);
    applyEnv(thud, envExp(tn, sr, 0.15));
    drive(thud, 2.5);
    addPan(L, R, thud, (sr * 0.11) | 0, 0.6, 0);
    await y();

    // sub layers 42->20 and 31 Hz with 5 Hz wobble, 2.6 s decay
    const sn = (sr * 3.2) | 0;
    const s1 = sweepSine(sn, sr, 42, 20, 0.9);
    const s2 = sweepSine(sn, sr, 31, 31, 1);
    const sEnv = envExp(sn, sr, 0.867);
    for (let i = 0; i < sn; i++) {
      const t = i / sr;
      const w = 1 + 0.28 * Math.sin(TAU * 5 * t) * Math.exp(-t / 1.2) + 0.15 * Math.sin(TAU * 0.7 * t);
      const v = (s1[i] * 0.9 + s2[i] * 0.7) * sEnv[i] * w;
      L[i] += v; R[i] += v;
    }
    await y();

    // rolling rumble: brown noise lp 120 Hz, slow random envelopes
    const rl = fillBrown(new Float32Array(n));
    const rr = fillBrown(new Float32Array(n));
    lp1(rl, 120, sr); lp1(rr, 120, sr);
    for (const b of [rl, rr]) {
      let e = 0.2, tg = 0.5;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        if (Math.random() < 0.0006) tg = 0.15 + Math.random();
        e += (tg - e) * 0.0004;
        b[i] *= e * Math.exp(-t / 2.6) * (dark ? 1.6 : 1.1);
      }
    }
    addPair(L, R, rl, rr, 0, 1.1);
    await y();

    // debris clatter 0.5 - 3.2 s, decreasing density
    const count = dark ? 18 : 40;
    for (let k = 0; k < count; k++) {
      const t = 0.5 + 2.7 * Math.pow(Math.random(), 1.5);
      const off = (t * sr) | 0;
      const pan = Math.random() * 2 - 1;
      const kind = Math.random();
      if (kind < 0.45) {
        const f = 700 + Math.random() * 3500;
        const dn = (sr * (0.05 + Math.random() * 0.18)) | 0;
        const d = new Float32Array(dn);
        for (const m of [1, 1.41, 2.73]) {
          const s = sweepSine(dn, sr, f * m, f * m * 0.85, dn / sr);
          for (let i = 0; i < dn; i++) d[i] += s[i];
        }
        applyEnv(d, envExp(dn, sr, 0.03));
        addPan(L, R, d, off, 0.12 + Math.random() * 0.1, pan);
      } else if (kind < 0.8) {
        const dn = (sr * 0.02) | 0;
        const d = noiseBurst(dn, sr, 'bp', 1200 + Math.random() * 2500, 900, 2);
        applyEnv(d, envExp(dn, sr, 0.004));
        addPan(L, R, d, off, 0.15 + Math.random() * 0.12, pan);
      } else {
        const dn = (sr * 0.12) | 0;
        const d = new Float32Array(dn);
        for (let j = 0; j < 3; j++) {
          const f = 3000 + Math.random() * 4000;
          const s = sweepSine(dn, sr, f, f * 0.9, dn / sr);
          for (let i = 0; i < dn; i++) d[i] += s[i] * 0.4;
        }
        applyEnv(d, envExp(dn, sr, 0.02));
        addPan(L, R, d, off, 0.08 + Math.random() * 0.06, pan);
      }
    }
    await y();

    // distant echoes at 350 / 700 ms
    const echoLen = (sr * 1.6) | 0;
    for (const [et, eg, fc] of [[0.35, 0.28, 900], [0.7, 0.18, 500]]) {
      const off = (et * sr) | 0;
      const len = Math.min(echoLen, n - off);
      if (len <= 0) continue;
      const el = new Float32Array(len), er = new Float32Array(len);
      for (let i = 0; i < len; i++) { el[i] = L[i]; er[i] = R[i]; }
      biquadTV(el, 'lp', fc, fc * 0.4, sr, 0.7);
      biquadTV(er, 'lp', fc, fc * 0.4, sr, 0.7);
      addPair(L, R, el, er, off, eg);
    }

    if (dark) { biquadTV(L, 'lp', 1400, 700, sr, 0.7); biquadTV(R, 'lp', 1400, 700, sr, 0.7); }
    normalise(L, R, 0.95);
    return { L, R };
  }

  _track(src) {
    this._expVoices.push(src);
    src.onended = () => {
      const i = this._expVoices.indexOf(src);
      if (i >= 0) this._expVoices.splice(i, 1);
    };
    while (this._expVoices.length > 16) {
      const old = this._expVoices.shift();
      try { old.onended = null; old.stop(); } catch (e) { /* already stopped */ }
    }
  }

  // ---------- public sounds ----------
  shot() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this._duck(this._ambDuck, 0.25, 0.15);

    if (this._shotBufs.length) {
      const src = ctx.createBufferSource();
      src.buffer = this._shotBufs[(Math.random() * this._shotBufs.length) | 0];
      src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.1;
      const g = ctx.createGain();
      g.gain.value = Math.pow(10, (Math.random() * 2 - 1) * 0.1);
      src.connect(g); g.connect(this.out(null));
      src.start(t);
      return;
    }

    // fallback synthesis
    const dest = this.out(null);
    const r = 1 + (Math.random() - 0.5) * 0.12;
    this.noise(dest, t, 0.04 * r, 0.9, 'highpass', 4000, 6000);
    this.tone(dest, t, 0.12 * r, 0.7, 'sawtooth', 900 * r, 90);
    const ws = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh(((i / 128) - 1) * 2);
    ws.curve = curve;
    const thumpGain = ctx.createGain();
    thumpGain.gain.value = 0.8;
    thumpGain.connect(ws); ws.connect(dest);
    this.tone(thumpGain, t, 0.22 * r, 0.9, 'sine', 150 * r, 38);
    this.noise(dest, t + 0.01, 0.5, 0.3, 'bandpass', 1200, 400, 2);
    this.noise(dest, t + 0.07, 0.008, 0.5, 'highpass', 3000, 8000);
  }

  // power 0..1: 1 = a destroyed machine, adds body that ordinary speakers can play and a long tail
  explosion(pos, power = 0.4) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const dist = pos ? Math.sqrt(
      (pos.x - this._lastListener.x) ** 2 +
      (pos.y - this._lastListener.y) ** 2 +
      (pos.z - this._lastListener.z) ** 2
    ) : 0;
    const delay = dist / 343;
    const t0 = ctx.currentTime + delay;
    const lpHz = Math.max(700, 18000 * Math.exp(-dist / 70));
    const subAmt = 1 / (1 + dist / 35);
    const dest = this.out(pos, 14 + 22 * power, Math.max(lpHz, 2600 * power), subAmt * (1 - 0.35 * power), true);

    const duck = 0.7 * Math.max(0, 1 - dist / 70);
    this._duck(this._ambDuck, duck, 1.2);
    this._duck(this._sfxDuck, duck, 1.2);
    if (dist < 9) this.ringing(Math.min(1, (9 - dist) / 9) * 0.9);

    if (this._expBufs.length) {
      const rate = 1 + (Math.random() - 0.5) * 0.1;
      const g = ctx.createGain();
      g.gain.value = Math.pow(10, (Math.random() * 2 - 1) * 0.1);
      g.connect(dest);
      const src = ctx.createBufferSource();
      src.buffer = this._expBufs[(Math.random() * this._expBufs.length) | 0];
      src.playbackRate.value = rate;
      const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 260; body.Q.value = 0.45; body.gain.value = 3 + 9 * power;
      src.connect(body); body.connect(g);
      this._track(src);
      if (power > 0.5) { // slower second blast: unpanned, saturated, fills the 120-900 Hz range
        const near = power / (1 + dist / 70), b2 = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), sh = ctx.createWaveShaper(), bg = ctx.createGain();
        b2.buffer = this._expBufs[(Math.random() * this._expBufs.length) | 0]; b2.playbackRate.value = 0.62 + Math.random() * 0.08;
        hp.type = 'highpass'; hp.frequency.value = 95; lp.type = 'lowpass'; lp.frequency.value = 1500; sh.curve = this._boomCurve ||= Float32Array.from({ length: 512 }, (_, i) => Math.tanh((i / 255.5 - 1) * 5)); bg.gain.value = 0.55 * near;
        b2.connect(hp); hp.connect(sh); sh.connect(lp); lp.connect(bg); bg.connect(this._sfx); bg.connect(this._send); this._track(b2); b2.start(t0 + 0.03);
      }
      src.start(t0);
      if (dist > 30 && this._expFarBufs.length) {
        const x = Math.min(1, (dist - 30) / 25);
        g.gain.value *= (1 - x);
        const fg = ctx.createGain();
        fg.gain.value = x * Math.pow(10, (Math.random() * 2 - 1) * 0.1);
        fg.connect(dest);
        const fs = ctx.createBufferSource();
        fs.buffer = this._expFarBufs[(Math.random() * this._expFarBufs.length) | 0];
        fs.playbackRate.value = rate;
        fs.connect(fg);
        this._track(fs);
        fs.start(t0);
      }
      return;
    }

    // fallback synthesis
    this.noise(dest, t0, 0.08, 1.0, 'highpass', 3000, 6000);
    const ws = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) curve[i] = Math.tanh(((i / 128) - 1) * 3);
    ws.curve = curve;
    ws.connect(dest);
    this.noise(ws, t0, 2.6, 1.2, 'lowpass', 2400, 60);
    this.tone(dest, t0, 1.6, 0.9, 'sine', 75, 22);
    const rumbleOsc = ctx.createOscillator();
    rumbleOsc.type = 'sawtooth';
    rumbleOsc.frequency.value = 30;
    const rumbleFilt = ctx.createBiquadFilter();
    rumbleFilt.type = 'lowpass';
    rumbleFilt.frequency.value = 80;
    const rumbleLfo = ctx.createOscillator();
    rumbleLfo.type = 'sine';
    rumbleLfo.frequency.value = 3.5;
    const rumbleLfoG = ctx.createGain();
    rumbleLfoG.gain.value = 0.4;
    const rumbleEnv = ctx.createGain();
    rumbleEnv.gain.setValueAtTime(0.0001, t0 + 0.15);
    rumbleEnv.gain.linearRampToValueAtTime(0.7, t0 + 0.3);
    rumbleEnv.gain.setValueAtTime(0.7, t0 + 2);
    rumbleEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.65);
    rumbleLfo.connect(rumbleLfoG);
    rumbleLfoG.connect(rumbleEnv.gain);
    rumbleOsc.connect(rumbleFilt);
    rumbleFilt.connect(rumbleEnv);
    rumbleEnv.connect(dest);
    rumbleOsc.start(t0 + 0.15); rumbleOsc.stop(t0 + 4.65);
    rumbleLfo.start(t0 + 0.15); rumbleLfo.stop(t0 + 4.65);
    for (let i = 0; i < 14; i++) {
      const pt = t0 + 0.5 + Math.random() * 1.9;
      const f1 = 800 + Math.random() * 4000;
      const f2 = f1 * (1.2 + Math.random() * 1.5);
      const dur = 0.05 + Math.random() * 0.15;
      this.tone(dest, pt, dur, 0.15 + Math.random() * 0.15, 'sine', f1, f1 * 0.7);
      this.tone(dest, pt, dur * 0.7, 0.1 + Math.random() * 0.1, 'sine', f2, f2 * 0.5);
    }
  }

  ringing(a) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const dest = this.out(null);
    this.tone(dest, t, 2.5, 0.3 * a, 'sine', 3800, 3700);

    // drop the master lowpass, recover over ~2 s
    const lp = this._masterLP.frequency;
    lp.cancelScheduledValues(t);
    lp.setValueAtTime(Math.max(lp.value, 60), t);
    lp.exponentialRampToValueAtTime(600, t + 0.15);
    lp.setValueAtTime(600, t + 0.5);
    lp.exponentialRampToValueAtTime(20000, t + 2.0);

    // muffled copy through a temporary band-limited bus
    const bus = ctx.createGain();
    const muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.Q.value = 0.7;
    muffle.frequency.setValueAtTime(20000, t);
    muffle.frequency.exponentialRampToValueAtTime(600, t + 0.15);
    muffle.frequency.setValueAtTime(600, t + 0.5);
    muffle.frequency.exponentialRampToValueAtTime(20000, t + 2.0);
    bus.connect(muffle);
    muffle.connect(this._sfxDuck);
    this.tone(bus, t, 2.5, 0.25 * a, 'sine', 3800, 3700);
    this.tone(bus, t + 0.05, 2.0, 0.15 * a, 'triangle', 2000, 1800);
  }

  impact(mat, pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(pos);
    switch (mat) {
      case 'concrete':
        this.noise(dest, t, 0.06, 0.6, 'bandpass', 2000, 800, 1.5);
        this.tone(dest, t, 0.04, 0.3, 'square', 400, 100);
        break;
      case 'ground':
      case 'dirt':
        this.noise(dest, t, 0.08, 0.5, 'lowpass', 1200, 300);
        this.tone(dest, t, 0.03, 0.2, 'sine', 200, 80);
        break;
      case 'metal':
        this.noise(dest, t, 0.03, 0.7, 'highpass', 4000, 6000);
        this.tone(dest, t, 0.15, 0.4, 'sine', 3200, 1600);
        this.tone(dest, t, 0.1, 0.3, 'sine', 4800, 2400);
        break;
      case 'glass':
        this.noise(dest, t, 0.02, 0.8, 'highpass', 5000, 8000);
        this.tone(dest, t, 0.08, 0.5, 'sine', 6000, 3000);
        this.tone(dest, t + 0.01, 0.06, 0.3, 'sine', 8000, 4000);
        break;
      case 'water':
        this.noise(dest, t, 0.12, 0.5, 'bandpass', 800, 400, 0.8);
        this.tone(dest, t, 0.06, 0.2, 'sine', 300, 150);
        break;
      default:
        this.noise(dest, t, 0.05, 0.5, 'bandpass', 1500, 600, 1);
    }
  }

  step(mat, run) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    const vol = run ? 0.35 : 0.2;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.3;
    pan.connect(dest);
    switch (mat) {
      case 'water':
        this.noise(pan, t, 0.1, vol, 'bandpass', 1200, 400, 0.7);
        this.tone(pan, t, 0.04, vol * 0.5, 'sine', 200, 100);
        break;
      case 'metal':
        this.noise(pan, t, 0.03, vol, 'highpass', 3000, 5000);
        this.tone(pan, t, 0.06, vol * 0.6, 'sine', 2000, 1000);
        break;
      case 'dirt':
        this.noise(pan, t, 0.06, vol, 'lowpass', 800, 300);
        break;
      default:
        this.noise(pan, t, 0.04, vol, 'bandpass', 1500, 600, 1);
        this.tone(pan, t, 0.02, vol * 0.3, 'sine', 300, 150);
    }
  }

  land() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    this.noise(dest, t, 0.12, 0.5, 'lowpass', 600, 200);
    this.tone(dest, t, 0.08, 0.4, 'sine', 120, 50);
  }

  reload(stage) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    if (stage === 0) {
      this.noise(dest, t, 0.02, 0.4, 'highpass', 2000, 4000);
      this.tone(dest, t, 0.03, 0.3, 'square', 1200, 800);
    } else if (stage === 1) {
      this.tone(dest, t, 0.6, 0.25, 'sine', 200, 1800);
      this.noise(dest, t, 0.6, 0.15, 'bandpass', 400, 3000, 2);
    } else if (stage === 2) {
      this.noise(dest, t, 0.03, 0.6, 'highpass', 3000, 5000);
      this.tone(dest, t, 0.05, 0.5, 'square', 800, 400);
      this.tone(dest, t + 0.01, 0.04, 0.3, 'sine', 2000, 1000);
    }
  }

  hitmark() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    this.tone(dest, t, 0.06, 0.4, 'sine', 1800, 2200);
    this.tone(dest, t + 0.02, 0.04, 0.3, 'sine', 2400, 2800);
  }

  freeze(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  kill() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    this.tone(dest, t, 0.1, 0.5, 'sine', 1200, 800);
    this.tone(dest, t + 0.05, 0.1, 0.4, 'sine', 1600, 1000);
    this.tone(dest, t + 0.1, 0.15, 0.5, 'sine', 2000, 600);
    this.noise(dest, t, 0.05, 0.3, 'highpass', 4000, 6000);
  }

  hurt() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    this.noise(dest, t, 0.15, 0.5, 'lowpass', 800, 200);
    this.tone(dest, t, 0.1, 0.3, 'sawtooth', 200, 80);
  }

  shieldDown() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    this.tone(dest, t, 0.4, 0.4, 'sine', 1600, 200);
    this.tone(dest, t + 0.05, 0.35, 0.3, 'sawtooth', 1200, 100);
    this.noise(dest, t, 0.3, 0.3, 'bandpass', 2000, 400, 1.5);
  }

  empty() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    this.noise(dest, t, 0.015, 0.4, 'highpass', 3000, 5000);
    this.tone(dest, t, 0.02, 0.2, 'square', 1500, 800);
  }

  ui() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(null);
    this.tone(dest, t, 0.04, 0.2, 'sine', 1000, 1200);
    this.tone(dest, t + 0.03, 0.03, 0.15, 'sine', 1400, 1600);
  }

  enemyShot(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(pos, 8);
    const r = 1 + (Math.random() - 0.5) * 0.1;
    this.noise(dest, t, 0.035 * r, 0.7, 'highpass', 3500, 5500);
    this.tone(dest, t, 0.1 * r, 0.5, 'sawtooth', 700 * r, 80);
    this.tone(dest, t, 0.18 * r, 0.6, 'sine', 120 * r, 35);
    this.noise(dest, t + 0.01, 0.4, 0.2, 'bandpass', 900, 350, 2);
  }

  alert(pos) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dest = this.out(pos, 10);
    this.tone(dest, t, 0.12, 0.5, 'square', 880, 880);
    this.tone(dest, t + 0.15, 0.12, 0.5, 'square', 1320, 1320);
    this.tone(dest, t + 0.35, 0.1, 0.4, 'square', 880, 880);
    this.tone(dest, t + 0.48, 0.15, 0.5, 'square', 1320, 1320);
  }

  // ---------- ambience ----------
  _startAmbience() {
    if (this._ambienceStarted) return;
    this._ambienceStarted = true;
    const ctx = this.ctx;

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this._noiseBuffer;
    windSrc.loop = true;
    const windFilt = ctx.createBiquadFilter();
    windFilt.type = 'lowpass';
    windFilt.frequency.value = 400;
    windFilt.Q.value = 0.7;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.15;

    const lfoFreq = ctx.createOscillator();
    lfoFreq.type = 'sine';
    lfoFreq.frequency.value = 0.07;
    const lfoFreqG = ctx.createGain();
    lfoFreqG.gain.value = 200;
    lfoFreq.connect(lfoFreqG);
    lfoFreqG.connect(windFilt.frequency);
    lfoFreq.start();

    const lfoGain = ctx.createOscillator();
    lfoGain.type = 'sine';
    lfoGain.frequency.value = 0.05;
    const lfoGainG = ctx.createGain();
    lfoGainG.gain.value = 0.08;
    lfoGain.connect(lfoGainG);
    lfoGainG.connect(windGain.gain);
    lfoGain.start();

    windSrc.connect(windFilt);
    windFilt.connect(windGain);
    windGain.connect(this._ambient);
    windSrc.start();

    const hum1 = ctx.createOscillator();
    hum1.type = 'sine';
    hum1.frequency.value = 48;
    const hum1G = ctx.createGain();
    hum1G.gain.value = 0.04;
    hum1.connect(hum1G); hum1G.connect(this._ambient);
    hum1.start();

    const hum2 = ctx.createOscillator();
    hum2.type = 'sine';
    hum2.frequency.value = 72;
    const hum2G = ctx.createGain();
    hum2G.gain.value = 0.03;
    hum2.connect(hum2G); hum2G.connect(this._ambient);
    hum2.start();

    const drip = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = (Math.random() - 0.5) * 1.2;
      pan.connect(this._ambient);
      this.tone(pan, t, 0.06, 0.12, 'sine', 1400, 700);
      this._dripTimer = setTimeout(drip, 400 + Math.random() * 2100);
    };
    this._dripTimer = setTimeout(drip, 1000);

    const clang = () => {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      if (Math.random() < 0.5) {
        const g = this.ctx.createGain();
        g.gain.value = 0.08;
        g.connect(this._send);
        const f = 200 + Math.random() * 600;
        this.tone(g, t, 0.3 + Math.random() * 0.4, 0.15, 'sine', f, f * 0.5);
        this.tone(g, t, 0.2, 0.1, 'sine', f * 1.7, f * 0.8);
        this.noise(g, t, 0.05, 0.1, 'bandpass', f * 2, f, 3);
      } else {
        const g = this.ctx.createGain();
        g.gain.value = 0.06;
        g.connect(this._send);
        this.noise(g, t, 1.5 + Math.random(), 0.12, 'lowpass', 150, 40);
      }
      this._clangTimer = setTimeout(clang, 3000 + Math.random() * 8000);
    };
    this._clangTimer = setTimeout(clang, 2000 + Math.random() * 5000);
  }
}
