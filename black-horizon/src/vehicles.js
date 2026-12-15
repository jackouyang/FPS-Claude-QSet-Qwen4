import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ============================ utils ============================ */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
function smoothstep(e0, e1, x) {
  const d = e1 - e0;
  if (Math.abs(d) < 1e-6) return x < e0 ? 0 : 1;
  const t = clamp((x - e0) / d, 0, 1);
  return t * t * (3 - 2 * t);
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function ihash(x, y, s) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = ihash(xi, yi, s), b = ihash(xi + 1, yi, s), c = ihash(xi, yi + 1, s), d = ihash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct) {
  let t = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 37); n += a; f *= 2.03; a *= 0.5; }
  return t / n;
}

/* ============================ shared materials ============================ */
const PALETTE = [0xd9d7d0, 0x1e4a4c, 0x5c2328, 0xb6a077, 0x3b3e42]; // faded white, dark teal, dull maroon, sand, graphite

let _paintTex = null;
function paintTextures() {
  if (_paintTex) return _paintTex;
  const N = 1024, seed = 1337;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cC = mk(), cR = mk(), cB = mk();
  const xC = cC.getContext('2d'), xR = cR.getContext('2d'), xB = cB.getContext('2d');
  const iC = xC.createImageData(N, N), iR = xR.createImageData(N, N), iB = xB.createImageData(N, N);
  const dC = iC.data, dR = iR.data, dB = iB.data;
  for (let y = 0; y < N; y++) {
    const v = y / (N - 1); // 0 = roof, 1 = sill
    for (let x = 0; x < N; x++) {
      const u = x / (N - 1);
      const n1 = fbm(u * 7, v * 7, seed, 4);
      const n2 = fbm(u * 26 + 11, v * 26 + 5, seed + 7, 3);
      const grime = clamp(smoothstep(0.42, 1.0, v) * 0.78 + (n1 - 0.5) * 0.55 * smoothstep(0.15, 1.0, v), 0, 1);
      const st = clamp(Math.pow(clamp(fbm(u * 80, v * 1.4, seed + 21, 3) * 1.5 - 0.42, 0, 1), 1.6) * 2.3, 0, 1) * 0.22 * (0.35 + 0.65 * (1 - v));
      const dust = clamp(smoothstep(0.38, 0.04, v) * 0.34 * (0.4 + n2), 0, 1);
      const rm = fbm(u * 8 + 3.3, v * 8 + 9.1, seed + 41, 4);
      const rust = clamp(smoothstep(0.60, 0.71, rm + (n2 - 0.5) * 0.15) * (0.35 + 0.65 * smoothstep(0.12, 0.85, v)), 0, 1);
      const sc = Math.abs(Math.sin((u * 13 + v * 61 + fbm(u * 5, v * 5, seed + 61, 2) * 7) * Math.PI));
      const scratch = smoothstep(0.984, 1.0, sc) * 0.85;
      let base = clamp(1 - 0.52 * grime - 0.22 * st - 0.10 * dust + 0.20 * scratch, 0, 1);
      const tint = 0.72 + 0.55 * n2;
      let r = base * 236 * (1 - rust) + 118 * tint * rust;
      let g = base * 232 * (1 - rust) + 62 * tint * rust;
      let b = base * 226 * (1 - rust) + 34 * tint * rust;
      const o = (y * N + x) * 4;
      dC[o] = clamp(r, 0, 255); dC[o + 1] = clamp(g, 0, 255); dC[o + 2] = clamp(b, 0, 255); dC[o + 3] = 255;
      const rough = clamp(0.56 + 0.28 * grime + 0.34 * rust + 0.12 * st - 0.10 * scratch, 0.34, 1);
      dR[o] = dR[o + 1] = dR[o + 2] = rough * 255; dR[o + 3] = 255;
      const h = clamp(0.5 - 0.34 * rust - 0.16 * grime + 0.26 * scratch + 0.10 * (n2 - 0.5), 0, 1);
      dB[o] = dB[o + 1] = dB[o + 2] = h * 255; dB[o + 3] = 255;
    }
  }
  xC.putImageData(iC, 0, 0); xR.putImageData(iR, 0, 0); xB.putImageData(iB, 0, 0);
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); t.anisotropy = 4;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true; return t;
  };
  _paintTex = { map: tex(cC, true), rough: tex(cR, false), bump: tex(cB, false) };
  return _paintTex;
}

const MAT = {
  glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1310, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.72, envMapIntensity: 1.5, side: THREE.DoubleSide }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95, metalness: 0.0 }),
  trim: new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.7, metalness: 0.05 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xb9bdc1, roughness: 0.35, metalness: 0.9 }),
  interior: new THREE.MeshStandardMaterial({ color: 0x272320, roughness: 0.92, metalness: 0.0 }),
  tail: new THREE.MeshStandardMaterial({ color: 0x5c0f0f, roughness: 0.22, metalness: 0.15, emissive: 0x180000 })
};
const bodyProto = new THREE.MeshPhysicalMaterial({ metalness: 0.35, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35 });

/* ============================ geometry helpers ============================ */
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function T(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _v.set(x, y, z); _s.set(sx, sy, sz);
  return _m.compose(_v, _q, _s);
}
function put(list, geo, mat4) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (mat4) g.applyMatrix4(mat4);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  list.push(g);
  return g;
}
function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
function cyl(rt, rb, h, seg, open) { return new THREE.CylinderGeometry(rt, rb, h, seg || 16, 1, !!open); }
function roundedBox(w, h, d, r) {
  r = Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002);
  const sw = w - 2 * r, sh = h - 2 * r, rr = Math.min(r * 0.7, sw / 2, sh / 2);
  const s = new THREE.Shape();
  s.moveTo(-sw / 2 + rr, -sh / 2);
  s.lineTo(sw / 2 - rr, -sh / 2); s.quadraticCurveTo(sw / 2, -sh / 2, sw / 2, -sh / 2 + rr);
  s.lineTo(sw / 2, sh / 2 - rr); s.quadraticCurveTo(sw / 2, sh / 2, sw / 2 - rr, sh / 2);
  s.lineTo(-sw / 2 + rr, sh / 2); s.quadraticCurveTo(-sw / 2, sh / 2, -sw / 2, sh / 2 - rr);
  s.lineTo(-sw / 2, -sh / 2 + rr); s.quadraticCurveTo(-sw / 2, -sh / 2, -sw / 2 + rr, -sh / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -(d - 2 * r) / 2);
  g.computeVertexNormals();
  return g;
}
function innerArch(r, len) {
  let g = new THREE.CylinderGeometry(r, r, len, 16, 1, true, 0, Math.PI).toNonIndexed();
  g.rotateZ(Math.PI / 2);
  const p = g.attributes.position.array, n = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) {
    const a = i + k, b = i + 3 + k;
    let t = p[a]; p[a] = p[b]; p[b] = t; t = n[a]; n[a] = n[b]; n[b] = t;
  }
  return g;
}

/* ============================ loft ============================ */
function sampleKeys(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] < t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), s = u * u * (3 - 2 * u);
  const o = [t];
  for (let k = 1; k < a.length; k++) o.push(lerp(a[k], b[k], s));
  return o; // [t, halfW, y0, belt, top, tumble]
}
function buildLoft(L, S, P) {
  const rows = P + 1;
  const pos = new Float32Array(S * rows * 3), uv = new Float32Array(S * rows * 2);
  const idx = [];
  for (let s = 0; s < S; s++) {
    const t = s / (S - 1), z = L.zA + (L.zB - L.zA) * t;
    const k = sampleKeys(L.keys, t);
    const w = k[1], y0 = k[2], hb = k[3], ytop = k[4], tum = k[5];
    const yc = (y0 + ytop) * 0.5, hh = (ytop - y0) * 0.5;
    const beltF = clamp((hb - y0) / Math.max(ytop - y0, 1e-4), 0, 1);
    for (let i = 0; i < rows; i++) {
      const a = (i / P) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const bx = Math.sign(c) * Math.pow(Math.abs(c), 2 / 3.4);
      const by = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / 3.4);
      const y = yc + by * hh;
      const f = clamp((y - y0) / Math.max(ytop - y0, 1e-4), 0, 1);
      let x = bx * w;
      x *= 1 - smoothstep(beltF, 1, f) * tum;
      x *= 1 - 0.13 * smoothstep(0.18, 0.0, f);
      const o = (s * rows + i);
      pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z;
      uv[o * 2] = (i / P) * 2; uv[o * 2 + 1] = f;
    }
  }
  for (let s = 0; s < S - 1; s++) for (let i = 0; i < P; i++) {
    const a0 = s * rows + i, a1 = a0 + 1, b0 = a0 + rows, b1 = b0 + 1;
    idx.push(a0, a1, b1, a0, b1, b0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geo: g, rows, S, P };
}
function zoneAt(zones, cx, cy, cz, w) {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (cz < z.z0 || cz > z.z1 || cy < z.y0 || cy > z.y1) continue;
    if (z.side === 0) { if (Math.abs(cx) > w * 0.995) continue; }
    else { if (Math.sign(cx) !== z.side) continue; if (Math.abs(cx) < w * 0.5) continue; }
    return i;
  }
  return -1;
}
function splitLoft(built, opt) {
  const { geo, rows, S, P } = built;
  const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, uv = geo.attributes.uv.array;
  const bp = [], bu = [], bn = [], gp = [], gu = [], gn = [];
  for (let s = 0; s < S - 1; s++) for (let i = 0; i < P; i++) {
    const ids = [s * rows + i, s * rows + i + 1, (s + 1) * rows + i + 1, (s + 1) * rows + i];
    let cx = 0, cy = 0, cz = 0;
    for (const id of ids) { cx += pos[id * 3]; cy += pos[id * 3 + 1]; cz += pos[id * 3 + 2]; }
    cx *= 0.25; cy *= 0.25; cz *= 0.25;
    let cls = 0;
    for (let k = 0; k < opt.axles.length; k++) {
      const A = opt.axles[k], dz = cz - A.z, dy = cy - A.y;
      if (dz * dz + dy * dy < A.r * A.r && Math.abs(cx) > opt.w * 0.60 && cy > 0.10) { cls = 2; break; }
    }
    if (cls === 0) {
      const z = zoneAt(opt.zones, cx, cy, cz, opt.w);
      if (z >= 0) cls = opt.broken[z] ? 3 : 1;
    }
    if (cls === 2 || cls === 3) continue;
    const isG = cls === 1;
    const P_ = isG ? gp : bp, U_ = isG ? gu : bu, N_ = isG ? gn : bn;
    const off = isG ? -0.012 : 0;
    for (const tri of [[0, 1, 2], [0, 2, 3]]) for (const vi of tri) {
      const id = ids[vi];
      P_.push(pos[id * 3] + nor[id * 3] * off, pos[id * 3 + 1] + nor[id * 3 + 1] * off, pos[id * 3 + 2] + nor[id * 3 + 2] * off);
      U_.push(uv[id * 2], uv[id * 2 + 1]);
      N_.push(nor[id * 3], nor[id * 3 + 1], nor[id * 3 + 2]);
    }
  }
  const mk = (p, u, n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    return g;
  };
  return { body: mk(bp, bu, bn), glass: gp.length ? mk(gp, gu, gn) : null };
}

/* ============================ specs ============================ */
const SPECS = {
  sedan: {
    W: 1.86, H: 1.48, L: 4.60,
    loft: {
      zA: -2.30, zB: 2.30, keys: [
        [0.00, 0.46, 0.44, 0.70, 0.70, 0.00], [0.05, 0.66, 0.35, 0.78, 0.78, 0.00],
        [0.11, 0.79, 0.29, 0.85, 0.85, 0.00], [0.18, 0.85, 0.26, 0.89, 0.89, 0.00],
        [0.26, 0.88, 0.24, 0.92, 0.92, 0.00], [0.31, 0.88, 0.23, 0.95, 0.97, 0.05],
        [0.38, 0.87, 0.22, 0.99, 1.20, 0.13], [0.45, 0.86, 0.22, 1.02, 1.38, 0.19],
        [0.53, 0.85, 0.22, 1.04, 1.45, 0.22], [0.63, 0.85, 0.22, 1.04, 1.45, 0.22],
        [0.71, 0.84, 0.23, 1.02, 1.39, 0.20], [0.79, 0.82, 0.25, 0.98, 1.18, 0.13],
        [0.87, 0.78, 0.28, 0.93, 0.99, 0.06], [0.94, 0.68, 0.34, 0.85, 0.85, 0.00],
        [1.00, 0.46, 0.44, 0.72, 0.72, 0.00]]
    },
    cab: { ws: [-0.87, -0.25], rs: [0.97, 1.45], side: [[-0.70, 0.20], [0.32, 1.05]], zA: -0.87, zB: 1.45, hb: 1.03, w: 0.86 },
    axles: [{ z: -1.40, R: 0.33, tw: 0.22, x: 0.76 }, { z: 1.30, R: 0.33, tw: 0.22, x: 0.76 }],
    det: {
      fb: { z: -2.20, y: 0.44, w: 1.66, h: 0.28, d: 0.26 }, rb: { z: 2.20, y: 0.46, w: 1.60, h: 0.26, d: 0.24 },
      grille: { z: -2.26, y: 0.60, w: 0.92, h: 0.20 },
      head: { z: -2.02, y: 0.70, x: 0.52, w: 0.34, h: 0.15 },
      tail: { z: 2.10, y: 0.74, x: 0.50, w: 0.30, h: 0.13 },
      plateF: { z: -2.34, y: 0.44 }, plateR: { z: 2.34, y: 0.46 },
      exhaust: { z: 1.95, y: 0.24, x: 0.42 },
      shut: [-0.90, -0.72, 0.24, 1.08, 1.50],
      handles: [[-0.05, 0.92], [0.95, 0.90]]
    }
  },
  van: {
    W: 2.02, H: 2.36, L: 5.40,
    loft: {
      zA: -2.70, zB: 2.70, keys: [
        [0.00, 0.58, 0.46, 0.86, 0.86, 0.00], [0.05, 0.80, 0.36, 0.96, 0.96, 0.00],
        [0.10, 0.92, 0.32, 1.02, 1.02, 0.00], [0.16, 0.98, 0.30, 1.06, 1.06, 0.00],
        [0.22, 1.00, 0.29, 1.09, 1.11, 0.02], [0.27, 1.00, 0.28, 1.11, 1.55, 0.10],
        [0.33, 1.00, 0.28, 1.13, 2.05, 0.16], [0.39, 0.99, 0.28, 1.14, 2.28, 0.18],
        [0.55, 0.99, 0.28, 1.14, 2.32, 0.18], [0.70, 0.99, 0.28, 1.14, 2.32, 0.18],
        [0.77, 0.98, 0.29, 1.12, 2.22, 0.16], [0.83, 0.96, 0.31, 1.06, 1.70, 0.10],
        [0.89, 0.90, 0.36, 0.96, 1.05, 0.02], [0.95, 0.78, 0.42, 0.88, 0.90, 0.00],
        [1.00, 0.56, 0.50, 0.80, 0.80, 0.00]]
    },
    cab: { ws: [-1.24, -0.60], rs: [1.08, 1.60], side: [[-0.55, 0.35], [0.45, 1.02]], zA: -1.24, zB: 1.60, hb: 1.13, w: 0.99 },
    axles: [{ z: -1.55, R: 0.36, tw: 0.24, x: 0.84 }, { z: 1.45, R: 0.36, tw: 0.24, x: 0.84 }],
    det: {
      fb: { z: -2.58, y: 0.46, w: 1.80, h: 0.30, d: 0.26 }, rb: { z: 2.58, y: 0.48, w: 1.76, h: 0.30, d: 0.24 },
      grille: { z: -2.66, y: 0.66, w: 1.10, h: 0.26 },
      head: { z: -2.44, y: 0.82, x: 0.62, w: 0.36, h: 0.16 },
      tail: { z: 2.52, y: 1.00, x: 0.74, w: 0.18, h: 0.42 },
      plateF: { z: -2.72, y: 0.46 }, plateR: { z: 2.72, y: 0.48 },
      exhaust: { z: 2.30, y: 0.26, x: 0.50 },
      shut: [-0.60, -0.52, 0.40, 1.06],
      handles: [[0.10, 1.02], [0.78, 1.02]],
      roofRails: true
    }
  },
  truck: {
    W: 2.12, H: 2.78, L: 6.30,
    loft: {
      zA: -3.10, zB: -0.50, keys: [
        [0.00, 0.66, 0.58, 1.05, 1.05, 0.00], [0.06, 0.88, 0.46, 1.16, 1.16, 0.00],
        [0.12, 0.99, 0.42, 1.22, 1.22, 0.00], [0.22, 1.04, 0.40, 1.26, 1.26, 0.00],
        [0.30, 1.05, 0.38, 1.29, 1.33, 0.03], [0.38, 1.05, 0.36, 1.31, 1.95, 0.12],
        [0.46, 1.04, 0.36, 1.33, 2.42, 0.18], [0.54, 1.03, 0.36, 1.34, 2.58, 0.20],
        [0.86, 1.03, 0.36, 1.34, 2.60, 0.20], [0.94, 1.02, 0.38, 1.32, 2.38, 0.16],
        [1.00, 0.98, 0.44, 1.22, 1.32, 0.05]]
    },
    cab: { ws: [-2.11, -1.70], rs: [-0.86, -0.66], side: [[-1.62, -0.95]], zA: -2.11, zB: -0.66, hb: 1.33, w: 1.03 },
    axles: [{ z: -2.20, R: 0.48, tw: 0.32, x: 0.95 }, { z: 1.55, R: 0.48, tw: 0.32, x: 0.95 }],
    det: {
      fb: { z: -3.02, y: 0.58, w: 1.96, h: 0.32, d: 0.28 }, rb: null,
      grille: { z: -3.10, y: 0.92, w: 1.34, h: 0.36 },
      head: { z: -2.92, y: 1.10, x: 0.72, w: 0.34, h: 0.18 },
      tail: { z: 3.06, y: 1.10, x: 0.86, w: 0.16, h: 0.26 },
      plateF: null, plateR: { z: 3.12, y: 0.80 },
      exhaust: { z: 2.60, y: 0.34, x: 0.55 },
      shut: [-1.66, -0.90],
      handles: [[-1.05, 1.22]],
      chassis: true
    }
  }
};

/* ============================ wheels ============================ */
function addWheel(B, x, y, z, R, tw, flat, missing, rnd) {
  const rimR = R * 0.62, hw = tw / 2;
  if (!missing) {
    const pts = [];
    pts.push(new THREE.Vector2(rimR * 0.97, -hw * 0.90));
    pts.push(new THREE.Vector2(rimR * 1.03, -hw));
    pts.push(new THREE.Vector2(rimR + (R - rimR) * 0.45, -hw * 1.03));
    pts.push(new THREE.Vector2(R - 0.035, -hw * 0.90));
    pts.push(new THREE.Vector2(R, -hw * 0.58));
    for (let i = 0; i <= 8; i++) {
      const yy = -hw * 0.58 + (i / 8) * hw * 1.16;
      pts.push(new THREE.Vector2(R + ((i % 2) ? -0.014 : 0), yy));
    }
    pts.push(new THREE.Vector2(R, hw * 0.58));
    pts.push(new THREE.Vector2(R - 0.035, hw * 0.90));
    pts.push(new THREE.Vector2(rimR + (R - rimR) * 0.45, hw * 1.03));
    pts.push(new THREE.Vector2(rimR * 1.03, hw));
    pts.push(new THREE.Vector2(rimR * 0.97, hw * 0.90));
    const tyre = new THREE.LatheGeometry(pts, 64);
    tyre.rotateZ(Math.PI / 2);
    const sy = flat ? 0.86 : 1, sz = flat ? 1.05 : 1;
    put(B.rubber, tyre, T(x, y - (flat ? 0.045 : 0), z, 0, 0, 0, 1, sy, sz));
  }
  // brake disc + hub always present
  put(B.chrome, cyl(rimR * 0.72, rimR * 0.72, 0.024, 20), T(x, y, z, 0, 0, Math.PI / 2));
  put(B.trim, cyl(rimR * 0.20, rimR * 0.20, 0.10, 12), T(x, y, z, 0, 0, Math.PI / 2));
  if (missing) return;
  const out = x >= 0 ? 1 : -1;
  const faceX = x + out * tw * 0.30;
  put(B.chrome, cyl(rimR * 0.99, rimR * 0.95, 0.022, 24), T(faceX, y, z, 0, 0, Math.PI / 2));
  put(B.chrome, cyl(rimR * 0.96, rimR * 0.96, tw * 0.80, 24, true), T(x, y, z, 0, 0, Math.PI / 2));
  const nSpoke = 5 + Math.floor(rnd() * 6);
  const spoke = box(0.036, rimR * 0.80, 0.058);
  const tmp = new THREE.Matrix4();
  for (let i = 0; i < nSpoke; i++) {
    const a = (i / nSpoke) * Math.PI * 2 + 0.2;
    tmp.makeTranslation(0, rimR * 0.46, 0);
    tmp.premultiply(new THREE.Matrix4().makeRotationX(a));
    tmp.premultiply(new THREE.Matrix4().makeTranslation(faceX - out * 0.035, y, z));
    put(B.chrome, spoke, tmp);
  }
  put(B.chrome, cyl(rimR * 0.26, rimR * 0.30, 0.05, 16), T(faceX + out * 0.02, y, z, 0, 0, Math.PI / 2));
}

/* ============================ main ============================ */
export function buildVehicle(type, seed) {
  const sp = SPECS[type] || SPECS.sedan;
  const rnd = mulberry32(((seed | 0) * 2654435761 % 2147483647) + 17);
  const B = { paint: [], glass: [], rubber: [], trim: [], chrome: [], interior: [], tail: [] };
  const d = sp.det, cab = sp.cab, L = sp.loft;

  const keyAt = (z) => sampleKeys(L.keys, clamp((z - L.zA) / (L.zB - L.zA), 0, 1));
  const halfW = (z) => keyAt(z)[1];

  /* --- zones --- */
  const zones = [];
  const addZone = (side, z0, z1, p0, p1) => {
    const k = keyAt((z0 + z1) * 0.5);
    zones.push({ side, z0, z1, y0: k[3] + p0, y1: k[4] - p1 });
  };
  addZone(0, cab.ws[0], cab.ws[1], 0.02, 0.02);
  addZone(0, cab.rs[0], cab.rs[1], 0.02, 0.02);
  for (const s of cab.side) { addZone(1, s[0], s[1], 0.06, 0.07); addZone(-1, s[0], s[1], 0.06, 0.07); }
  const broken = new Array(zones.length).fill(false);
  const nBroken = 1 + (rnd() < 0.45 ? 1 : 0);
  for (let i = 0; i < nBroken; i++) broken[2 + Math.floor(rnd() * (zones.length - 2))] = true;

  /* --- body loft --- */
  const built = buildLoft(L, 34, 28);
  const arches = sp.axles.map(a => ({ z: a.z, y: a.R * 1.02, r: a.R * 1.30 }));
  const parts = splitLoft(built, { axles: arches, zones, broken, w: cab.w });
  put(B.paint, parts.body, null);
  if (parts.glass) put(B.glass, parts.glass, null);

  /* --- wheel arches: inner half cylinder + flared lip --- */
  for (const a of sp.axles) {
    const r = a.R * 1.30, cy = a.R * 1.02;
    for (const sgn of [1, -1]) {
      const xw = sgn * (cab.w - 0.21);
      put(B.trim, innerArch(r * 0.97, 0.44), T(xw, cy, a.z));
      const lip = new THREE.TorusGeometry(r + 0.012, 0.024, 6, 20, Math.PI);
      lip.rotateY(Math.PI / 2);
      put(B.paint, lip, T(sgn * (halfW(a.z) * 0.985), cy, a.z));
    }
  }

  /* --- underbody --- */
  const ubA = L.zA + 0.35, ubB = (d.rb ? d.rb.z : 3.05) - 0.35;
  put(B.trim, box(cab.w * 1.55, 0.06, ubB - ubA), T(0, keyAt(0)[2] + 0.03, (ubA + ubB) * 0.5));

  /* --- interior --- */
  const floorY = cab.hb - 0.62;
  const cabLen = cab.zB - cab.zA;
  put(B.interior, box(cab.w * 1.5, 0.05, cabLen * 0.85), T(0, floorY, (cab.zA + cab.zB) * 0.5));
  // dashboard
  put(B.trim, box(cab.w * 1.45, 0.20, 0.34), T(0, cab.hb - 0.20, cab.zA + 0.34));
  put(B.trim, box(cab.w * 1.45, 0.10, 0.16), T(0, cab.hb - 0.06, cab.zA + 0.24));
  // steering wheel
  const swZ = cab.zA + 0.62, swX = -cab.w * 0.42;
  const wheel = new THREE.TorusGeometry(0.17, 0.019, 6, 20);
  put(B.trim, wheel, T(swX, cab.hb - 0.30, swZ, -1.15, 0, 0));
  put(B.trim, cyl(0.03, 0.03, 0.10, 8), T(swX, cab.hb - 0.30, swZ + 0.06, Math.PI / 2 - 1.15, 0, 0));
  // seats
  const seatZ = [cab.zA + 1.05, cab.zB - 0.75];
  for (let i = 0; i < seatZ.length; i++) {
    const zz = seatZ[i], wide = i === 1 ? cab.w * 1.35 : cab.w * 0.62;
    const xs = i === 1 ? [0] : [-cab.w * 0.45, cab.w * 0.45];
    for (const xx of xs) {
      put(B.interior, box(wide, 0.14, 0.48), T(xx, floorY + 0.30, zz));
      put(B.interior, box(wide, 0.54, 0.13), T(xx, floorY + 0.60, zz + 0.26, -0.16, 0, 0));
      put(B.interior, box(wide * 0.55, 0.16, 0.12), T(xx, floorY + 0.92, zz + 0.30, -0.16, 0, 0));
    }
  }

  /* --- bumpers --- */
  if (d.fb) put(B.trim, roundedBox(d.fb.w, d.fb.h, d.fb.d, 0.07), T(0, d.fb.y, d.fb.z));
  if (d.rb) put(B.trim, roundedBox(d.rb.w, d.rb.h, d.rb.d, 0.07), T(0, d.rb.y, d.rb.z));

  /* --- grille --- */
  if (d.grille) {
    const g = d.grille;
    put(B.trim, box(g.w, g.h, 0.05), T(0, g.y, g.z));
    const slats = Math.max(3, Math.round(g.h / 0.055));
    for (let i = 0; i < slats; i++) {
      const yy = g.y - g.h / 2 + (i + 0.5) * (g.h / slats);
      put(B.chrome, box(g.w * 0.94, 0.016, 0.05), T(0, yy, g.z - 0.02));
    }
    put(B.chrome, box(g.w + 0.06, 0.03, 0.06), T(0, g.y + g.h / 2 + 0.015, g.z - 0.01));
    put(B.chrome, box(g.w + 0.06, 0.03, 0.06), T(0, g.y - g.h / 2 - 0.015, g.z - 0.01));
  }

  /* --- head lamps --- */
  if (d.head) {
    const h = d.head;
    for (const s of [1, -1]) {
      put(B.trim, box(h.w + 0.04, h.h + 0.04, 0.10), T(s * h.x, h.y, h.z + 0.03));
      const refl = new THREE.LatheGeometry([
        new THREE.Vector2(0.005, 0), new THREE.Vector2(h.w * 0.22, 0.012),
        new THREE.Vector2(h.w * 0.40, 0.045), new THREE.Vector2(h.w * 0.46, 0.075)
      ], 18);
      refl.rotateX(-Math.PI / 2);
      put(B.chrome, refl, T(s * h.x, h.y, h.z + 0.02));
      put(B.glass, box(h.w, h.h, 0.03), T(s * h.x, h.y, h.z - 0.02));
    }
  }

  /* --- tail lamps --- */
  if (d.tail) {
    const t = d.tail;
    for (const s of [1, -1]) {
      put(B.tail, box(t.w, t.h, 0.06), T(s * t.x, t.y, t.z));
      put(B.trim, box(t.w + 0.03, t.h + 0.03, 0.03), T(s * t.x, t.y, t.z - 0.03));
    }
  }

  /* --- number plates --- */
  const plate = (p) => {
    if (!p) return;
    put(B.trim, box(0.36, 0.14, 0.03), T(0, p.y, p.z));
    put(B.chrome, box(0.30, 0.11, 0.02), T(0, p.y, p.z + (p.z < 0 ? -0.02 : 0.02)));
  };
  plate(d.plateF); plate(d.plateR);

  /* --- exhaust --- */
  if (d.exhaust) {
    const e = d.exhaust;
    put(B.chrome, cyl(0.045, 0.05, 0.30, 12), T(e.x, e.y, e.z, Math.PI / 2, 0, 0));
    put(B.trim, cyl(0.035, 0.035, 0.9, 10), T(e.x * 0.6, e.y + 0.03, e.z - 0.6, Math.PI / 2, 0, 0));
  }

  /* --- door shut lines --- */
  for (const z of d.shut) {
    const w = halfW(z);
    const y0 = keyAt(z)[2] + 0.06, y1 = keyAt(z)[3] - 0.03;
    const h = Math.max(0.08, y1 - y0);
    for (const s of [1, -1]) {
      put(B.trim, box(0.014, h, 0.022), T(s * w * 0.985, y0 + h * 0.5, z));
    }
  }

  /* --- door handles --- */
  for (const hd of d.handles) {
    const w = halfW(hd[0]);
    for (const s of [1, -1]) put(B.chrome, box(0.03, 0.035, 0.16), T(s * w * 0.99, hd[1], hd[0]));
  }

  /* --- mirrors --- */
  const mz = cab.ws[1] + 0.06, mw = halfW(mz);
  for (const s of [1, -1]) {
    put(B.trim, box(0.05, 0.11, 0.07), T(s * (mw + 0.09), cab.hb + 0.06, mz));
    put(B.trim, box(0.10, 0.025, 0.025), T(s * (mw + 0.04), cab.hb + 0.02, mz));
  }

  /* --- wipers --- */
  const wz = cab.ws[0] + 0.16, ww = halfW(wz) * 0.7;
  for (const s of [1, -1]) {
    put(B.chrome, box(0.02, 0.02, 0.42), T(s * ww * 0.5, cab.hb + 0.03, wz, 0.22, s * 0.25, 0));
  }

  /* --- van roof rails --- */
  if (d.roofRails) {
    const topY = 2.30;
    for (const s of [1, -1]) {
      put(B.chrome, box(0.05, 0.05, 3.0), T(s * 0.62, topY + 0.05, 0.2));
      for (let i = 0; i < 4; i++) put(B.trim, box(0.06, 0.06, 0.10), T(s * 0.62, topY + 0.02, -1.1 + i * 0.9));
    }
  }

  /* --- truck chassis + cargo bed --- */
  if (d.chassis) {
    for (const s of [1, -1]) put(B.trim, box(0.14, 0.20, 6.0), T(s * 0.44, 0.62, 0.05));
    for (let i = 0; i < 5; i++) put(B.trim, box(1.0, 0.12, 0.12), T(0, 0.62, -2.6 + i * 1.35));
    // bed floor
    put(B.trim, box(2.06, 0.08, 3.45), T(0, 0.98, 1.32));
    // side walls + ribs
    for (const s of [1, -1]) {
      put(B.paint, box(0.06, 0.60, 3.45), T(s * 1.00, 1.32, 1.32));
      for (let i = 0; i < 8; i++) put(B.trim, box(0.05, 0.58, 0.07), T(s * 1.05, 1.32, -0.30 + i * 0.46));
      put(B.chrome, box(0.09, 0.06, 3.45), T(s * 1.00, 1.63, 1.32));
    }
    // front wall + tailgate
    put(B.paint, box(2.06, 0.80, 0.06), T(0, 1.42, -0.38));
    put(B.paint, box(2.06, 0.56, 0.06), T(0, 1.30, 3.06));
    for (let i = 0; i < 4; i++) put(B.trim, box(0.07, 0.54, 0.05), T(-0.75 + i * 0.5, 1.30, 3.10));
    // torn tarp hoops
    for (let i = 0; i < 4; i++) {
      const h = new THREE.TorusGeometry(1.0, 0.028, 6, 18, Math.PI);
      put(B.chrome, h, T(0, 1.62, 0.15 + i * 0.85));
    }
    // ragged tarp strips
    for (let i = 0; i < 7; i++) {
      const w = 0.35 + rnd() * 0.5;
      put(B.interior, box(w, 0.02, 0.55 + rnd() * 0.4), T(-0.8 + rnd() * 1.6, 2.55 - rnd() * 0.15, 0.3 + i * 0.42, 0, 0, (rnd() - 0.5) * 0.5));
    }
  }

  /* --- wheels --- */
  const flatIdx = Math.floor(rnd() * 4);
  const missingIdx = rnd() < 0.3 ? (flatIdx + 2) % 4 : -1;
  let wi = 0;
  for (const a of sp.axles) for (const s of [1, -1]) {
    const flat = wi === flatIdx, missing = wi === missingIdx;
    addWheel(B, s * a.x, a.R, a.z, a.R, a.tw, flat, missing, rnd);
    wi++;
  }

  /* --- assemble --- */
  const group = new THREE.Group();
  group.name = 'vehicle_' + (SPECS[type] ? type : 'sedan');

  const tex = paintTextures();
  const bodyMat = bodyProto.clone();
  bodyMat.map = tex.map; bodyMat.roughnessMap = tex.rough; bodyMat.bumpMap = tex.bump;
  bodyMat.bumpScale = 0.02;
  bodyMat.color.setHex(PALETTE[Math.floor(rnd() * PALETTE.length)]);

  const finish = (list, mat, name) => {
    if (!list.length) return;
    const g = mergeGeometries(list, false);
    if (!g) return;
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.name = name; m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  };
  finish(B.paint, bodyMat, 'body');
  finish(B.glass, MAT.glass, 'glass');
  finish(B.rubber, MAT.rubber, 'tyres');
  finish(B.trim, MAT.trim, 'trim');
  finish(B.chrome, MAT.chrome, 'chrome');
  finish(B.interior, MAT.interior, 'interior');
  finish(B.tail, MAT.tail, 'taillamps');

  // tilt when a wheel is flat or missing
  if (flatIdx >= 0 || missingIdx >= 0) {
    const side = (flatIdx % 2 === 0) ? 1 : -1;
    group.rotation.z = -side * 0.035;
    group.rotation.x = 0.012;
    group.position.y = 0.0;
  }

  return { group, size: { w: sp.W, h: sp.H, l: sp.L } };
}
